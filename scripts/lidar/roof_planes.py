#!/usr/bin/env python3
"""Bounded, local, research-only classified-point roof measurements.

No imagery or DEM is read. This program cannot authorize customer pricing.
All tolerances are provisional engineering safeguards, not accuracy claims.
"""
from __future__ import annotations

import argparse
from dataclasses import dataclass
from datetime import date
import fcntl
import hashlib
import io
import json
import math
from pathlib import Path
import re
import sys
import tempfile
import time
import xml.etree.ElementTree as ET
from urllib.parse import urlencode, urlsplit
import urllib.request

import laspy
import numpy as np
from pyproj import CRS, Transformer
import shapely
from shapely.geometry import Polygon, box, shape

VERSION = "ssr-lidar-planes-1"
SQFT = 10.76391041671
MAX_DOWNLOAD_BYTES = 100_000_000
MAX_POINTS = 1_000_000
MAX_FILE_POINTS = 20_000_000
SOURCE_PREFIX = "https://tnris-data-warehouse.s3.us-east-1.amazonaws.com/LCD/collection/usgs-2024-35cm-hgac/items/lpc/"
SOURCE_PATTERN = re.compile(re.escape(SOURCE_PREFIX) + r"usgs-2024-35cm-hgac_(15R[A-Z]{2}[0-9]{6})\.laz$")
# No verified Houston2024 COPC endpoint is currently cataloged. The bounded range reader
# is implemented and tested, but remote COPC stays closed until an official source exists.
COPC_URLS: frozenset[str] = frozenset()
TNM_URL = "https://tnmaccess.nationalmap.gov/api/v1/products"
ID_PATTERN = re.compile(r"[A-Za-z0-9._:-]{1,120}$")
BASE_LIMITATIONS = [
    "Research only. Not benchmarked against professionally verified roof measurements and never authorized for customer pricing.",
    "Classified aerial lidar may omit eaves, small facets, dormers or areas hidden by vegetation; acquisition predates current roof conditions.",
    "Horizontal support is estimated on a 0.5 metre grid clipped to the independently sourced outline. It is not a surveyed roof perimeter.",
    "Quality thresholds are provisional safeguards, not a calibrated uncertainty interval or accuracy percentage.",
]


class ResearchError(ValueError):
    pass


def transform(function, geometry):
    return shapely.transform(geometry, function, interleaved=False)


@dataclass(frozen=True)
class Settings:
    grid: float = 0.5
    support_radius: float = 1.0
    residual: float = 0.16
    min_points: int = 80
    min_plane_points: int = 30
    min_density: float = 2.0
    min_coverage: float = 0.88
    max_unexplained: float = 0.20
    max_planes: int = 12
    hypotheses: int = 600


def canonical_footprint(geometry: dict) -> str:
    """Cross-language canonical GeoJSON: keys fixed; every number has eight decimals."""
    polygon = validated_polygon(geometry)
    ring = list(polygon.exterior.coords)
    pairs = ["[" + format(float(x), ".8f") + "," + format(float(y), ".8f") + "]" for x, y in ring]
    return '{"coordinates":[[' + ",".join(pairs) + ']],"type":"Polygon"}'


def footprint_sha256(geometry: dict) -> str:
    return hashlib.sha256(canonical_footprint(geometry).encode("ascii")).hexdigest()


def validated_polygon(geometry: dict) -> Polygon:
    if not isinstance(geometry, dict) or geometry.get("type") != "Polygon":
        raise ResearchError("A GeoJSON Polygon footprint is required.")
    coordinates = geometry.get("coordinates")
    if not isinstance(coordinates, list) or len(coordinates) != 1:
        raise ResearchError("Only one exterior ring is supported; holes require professional review.")
    ring = coordinates[0]
    if not isinstance(ring, list) or not 4 <= len(ring) <= 500 or ring[0] != ring[-1]:
        raise ResearchError("The footprint must be a closed ring of 4 to 500 coordinates.")
    for point in ring:
        if not isinstance(point, (list, tuple)) or len(point) != 2:
            raise ResearchError("Coordinates must be longitude, latitude pairs.")
        if any(isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v) for v in point):
            raise ResearchError("Coordinates must be finite numbers.")
        if not (-98 <= point[0] <= -93 and 28 <= point[1] <= 32):
            raise ResearchError("The footprint is outside the bounded Greater Houston research region.")
    polygon = shape(geometry)
    if not polygon.is_valid or polygon.is_empty:
        raise ResearchError("The footprint must be a valid non-crossing polygon.")
    return polygon


def validate_request(request: dict) -> tuple[dict, Polygon, dict]:
    binding = request.get("binding", {})
    for field in ("propertyId", "candidateId", "parcelId"):
        if not isinstance(binding.get(field), str) or not ID_PATTERN.fullmatch(binding[field]):
            raise ResearchError(f"An opaque {field} binding is required.")
    footprint = validated_polygon(request.get("footprint", {}))
    digest = footprint_sha256(request["footprint"])
    if binding.get("footprintSha256") != digest:
        raise ResearchError("The footprint SHA256 does not match the request binding.")
    source = dict(request.get("source", {}))
    if not re.fullmatch(r"TX_Houston(?:_[1-4])?_B24", source.get("project", "TX_Houston_B24")):
        raise ResearchError("Only the verified 2024 Houston classified-point catalog is supported.")
    source.setdefault("project", "TX_Houston_B24")
    source.setdefault("horizontalCrs", "EPSG:6344")
    source.setdefault("verticalDatum", "NAVD88 (GEOID18)")
    source.setdefault("zUnits", "metre")
    for field in ("acquisitionStart", "acquisitionEnd"):
        if field not in source:
            continue
        try:
            if date.fromisoformat(source[field]).year not in (2024, 2025):
                raise ValueError()
        except (TypeError, ValueError):
            raise ResearchError("The catalog requires verified acquisition dates.")
    if source.get("acquisitionStart", "") > source.get("acquisitionEnd", "9999"):
        raise ResearchError("Invalid acquisition date range.")
    return dict(binding), footprint, source


def metric_crs(value: str) -> CRS:
    try:
        crs = CRS.from_user_input(value)
    except Exception as error:
        raise ResearchError("Missing or unsupported horizontal CRS.") from error
    # Explicitly support verified Houston projected systems; never measure in Web Mercator.
    if crs.to_epsg() not in (6344, 26915, 32615, 3857):
        raise ResearchError("Unsupported horizontal CRS; verify its units and transformation first.")
    return crs


def projected_footprint(footprint: Polygon) -> Polygon:
    project = Transformer.from_crs(4326, 6344, always_xy=True)
    polygon = transform(project.transform, footprint)
    if not 18 <= polygon.area <= 18_600 or max(polygon.bounds[2] - polygon.bounds[0], polygon.bounds[3] - polygon.bounds[1]) > 400:
        raise ResearchError("The property exceeds the bounded residential research area.")
    return polygon


def validate_source_url(url: str) -> str:
    if not isinstance(url, str) or not (SOURCE_PATTERN.fullmatch(url) or url in COPC_URLS):
        raise ResearchError("Source URL must be an exact tile in the fixed official 2024 Houston catalog.")
    return url


def read_small_json(url: str, maximum: int = 1_000_000) -> dict:
    with urllib.request.build_opener(NoRedirect()).open(url, timeout=20) as response:
        payload = response.read(maximum + 1)
        if len(payload) > maximum:
            raise ResearchError("Discovery metadata exceeded the response limit.")
        return json.loads(payload)


def discover_source(footprint: Polygon, requested_url: str | None = None) -> tuple[str, str]:
    minx, miny, maxx, maxy = footprint.bounds
    query = urlencode({"datasets": "Lidar Point Cloud (LPC)", "bbox": f"{minx},{miny},{maxx},{maxy}", "max": 50, "outputFormat": "JSON"})
    data = read_small_json(TNM_URL + "?" + query)
    candidates = {}
    for item in data.get("items", []):
        encoded = json.dumps(item)
        if not re.search(r"TX_Houston(?:_[1-4])?_B24", encoded, re.IGNORECASE):
            continue
        units = re.findall(r"/TX_Houston_([1-4])_B24/", encoded, re.IGNORECASE)
        if len(set(units)) != 1:
            continue
        identifiers = re.findall(r"(?<![A-Z0-9])(15R[A-Z]{2}[0-9]{6})(?![0-9])", encoded, re.IGNORECASE)
        for identifier in identifiers:
            tile = identifier.upper()
            url = SOURCE_PREFIX + "usgs-2024-35cm-hgac_" + tile + ".laz"
            metadata_url = f"https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/LPC/Projects/TX_Houston_B24/TX_Houston_{units[0]}_B24/metadata/USGS_LPC_TX_Houston_B24_{tile}.xml"
            candidates[url] = metadata_url
    if len(candidates) != 1:
        raise ResearchError("No unique 2024 classified tile was discovered; tile-edge or unavailable properties need explicit review.")
    if requested_url:
        if requested_url not in candidates:
            raise ResearchError("The supplied source tile does not match authoritative catalog coverage.")
        return requested_url, candidates[requested_url]
    return next(iter(candidates.items()))


def exact_source_dates(metadata_url: str, cache_directory: Path) -> tuple[str, str]:
    if not re.fullmatch(r"https://prd-tnm\.s3\.amazonaws\.com/StagedProducts/Elevation/LPC/Projects/TX_Houston_B24/TX_Houston_[1-4]_B24/metadata/USGS_LPC_TX_Houston_B24_15R[A-Z]{2}[0-9]{6}\.xml", metadata_url):
        raise ResearchError("Unsupported source metadata URL.")
    cache_directory.mkdir(parents=True, exist_ok=True)
    cache_path = cache_directory / (hashlib.sha256(metadata_url.encode()).hexdigest() + ".xml")
    if cache_path.exists() and time.time() - cache_path.stat().st_mtime < 30 * 86400 and cache_path.stat().st_size <= 500_000:
        payload = cache_path.read_bytes()
    else:
        with urllib.request.build_opener(NoRedirect()).open(metadata_url, timeout=20) as response:
            payload = response.read(500_001)
        if len(payload) > 500_000:
            raise ResearchError("Source metadata exceeds the byte limit.")
        cache_path.write_bytes(payload)
    root = ET.fromstring(payload)
    begin = root.findtext(".//idinfo/timeperd/timeinfo/rngdates/begdate")
    end = root.findtext(".//idinfo/timeperd/timeinfo/rngdates/enddate")
    if not begin or not end or not re.fullmatch(r"20[0-9]{6}", begin + "") or not re.fullmatch(r"20[0-9]{6}", end + ""):
        raise ResearchError("Exact acquisition dates are absent from source metadata.")
    dates = tuple(date(int(value[:4]), int(value[4:6]), int(value[6:])).isoformat() for value in (begin, end))
    if dates[0] > dates[1]:
        raise ResearchError("Source metadata acquisition dates conflict.")
    return dates


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, request, fp, code, msg, headers, newurl):
        raise ResearchError("Tile redirects are not allowed.")


class BoundedRangeReader(io.RawIOBase):
    """Seekable COPC transport with strict range/byte/time limits; never accepts full bodies."""
    def __init__(self, url: str, max_bytes: int = 20_000_000):
        validate_source_url(url)
        self.url, self.position, self.bytes_read = url, 0, 0
        self.max_bytes, self.started, self.requests = max_bytes, time.monotonic(), 0
        self.opener = urllib.request.build_opener(NoRedirect())

    def readable(self):
        return True

    def seekable(self):
        return True

    def tell(self):
        return self.position

    def seek(self, offset, whence=io.SEEK_SET):
        if whence == io.SEEK_CUR:
            offset += self.position
        elif whence != io.SEEK_SET:
            raise ResearchError("Unbounded COPC end-relative seek is disabled.")
        if offset < 0 or offset > 100_000_000_000:
            raise ResearchError("Invalid COPC range offset.")
        self.position = offset
        return offset

    def read(self, size=-1):
        if size == 0:
            return b""
        if size < 0 or self.bytes_read + size > self.max_bytes or self.requests >= 100 or time.monotonic() - self.started > 90:
            raise ResearchError("COPC exceeded bounded byte/request/time limits.")
        request = urllib.request.Request(self.url, headers={"Range": f"bytes={self.position}-{self.position + size - 1}"})
        with self.opener.open(request, timeout=20) as response:
            if response.status != 206 or not response.headers.get("Content-Range", "").startswith(f"bytes {self.position}-"):
                raise ResearchError("COPC server did not honor the bounded byte range.")
            payload = response.read(size + 1)
        if len(payload) != size:
            raise ResearchError("Incomplete or oversized COPC range.")
        self.requests += 1
        self.bytes_read += size
        self.position += size
        return payload


def download_tile(url: str, directory: Path, max_bytes: int = MAX_DOWNLOAD_BYTES) -> tuple[Path, dict]:
    validate_source_url(url)
    directory.mkdir(parents=True, exist_ok=True)
    destination = directory / Path(urlsplit(url).path).name
    opener = urllib.request.build_opener(NoRedirect())
    # Ordinary LAZ cannot be cropped by HTTP bounds. Download at most one capped 1km tile.
    if destination.exists():
        if destination.stat().st_size > max_bytes:
            raise ResearchError("Cached tile exceeds the configured byte limit.")
        return destination, {"cacheHit": True, "downloadBytes": 0, "ordinaryLazWholeTile": True}
    temporary = reserve_download(directory, max_bytes)
    started = time.monotonic()
    size = 0
    digest = hashlib.sha256()
    try:
        with opener.open(url, timeout=25) as response, temporary.open("wb") as output:
            length = response.headers.get("Content-Length")
            if not length or int(length) > max_bytes:
                raise ResearchError("Tile size is missing or exceeds the configured byte limit.")
            while block := response.read(256 * 1024):
                size += len(block)
                if size > max_bytes or time.monotonic() - started > 90:
                    raise ResearchError("Tile exceeded the download byte or time limit.")
                digest.update(block)
                output.write(block)
            if size != int(length):
                raise ResearchError("Incomplete tile download.")
        temporary.replace(destination)
    except Exception:
        temporary.unlink(missing_ok=True)
        raise
    return destination, {"cacheHit": False, "downloadBytes": size, "tileSha256": digest.hexdigest(), "ordinaryLazWholeTile": True}


def reserve_download(directory: Path, max_bytes: int) -> Path:
    """Bound all cache files and reserve full budgets for in-progress local downloads."""
    directory.mkdir(parents=True, exist_ok=True)
    with (directory / ".download.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        now = time.time()
        for partial in directory.glob("lidar-*.download"):
            # Parent runtime may terminate the process before its finally/except cleanup.
            if now - partial.stat().st_mtime > 300:
                partial.unlink(missing_ok=True)
        partials = list(directory.glob("lidar-*.download"))
        active_budget = sum(max(max_bytes, path.stat().st_size) for path in partials)
        retained = [path for path in directory.iterdir() if path.is_file() and path.name != ".download.lock" and path not in partials]
        retained_bytes = sum(path.stat().st_size for path in retained)
        removable = sorted((path for path in retained if path.suffix == ".laz"), key=lambda path: path.stat().st_mtime)
        while removable and retained_bytes + active_budget + max_bytes > 500_000_000:
            oldest = removable.pop(0)
            retained_bytes -= oldest.stat().st_size
            oldest.unlink(missing_ok=True)
        if retained_bytes + active_budget + max_bytes > 500_000_000:
            raise ResearchError("Local cache and active download reservations exceed the 500MB research budget.")
        with tempfile.NamedTemporaryFile(prefix="lidar-", suffix=".download", dir=directory, delete=False) as file:
            return Path(file.name)


def z_scale(units: str) -> float:
    factors = {"metre": 1.0, "meter": 1.0, "international-foot": 0.3048, "us-survey-foot": 1200 / 3937}
    if units not in factors:
        raise ResearchError("Explicit verified vertical units are required.")
    return factors[units]


def crop_points(reader, polygon: Polygon, source: dict, experimental_unclassified: bool = False) -> tuple[np.ndarray, dict]:
    declared = metric_crs(source["horizontalCrs"])
    header_crs = reader.header.parse_crs()
    if header_crs is None:
        raise ResearchError("The LAS header/EVLR contains no verifiable CRS; verify and convert the file before use.")
    horizontal = header_crs.sub_crs_list[0] if header_crs.is_compound else header_crs
    if not horizontal.equals(declared, ignore_axis_order=True):
        raise ResearchError("The LAS horizontal CRS conflicts with the catalog metadata.")
    if header_crs.is_compound:
        vertical = header_crs.sub_crs_list[-1]
        if vertical.axis_info and abs(vertical.axis_info[0].unit_conversion_factor - z_scale(source["zUnits"])) > 1e-8:
            raise ResearchError("The LAS vertical units conflict with the catalog metadata.")
    if reader.header.point_count > MAX_FILE_POINTS:
        raise ResearchError("Tile point count exceeds the bounded reader limit.")
    to_source = Transformer.from_crs(6344, declared, always_xy=True)
    to_metric = Transformer.from_crs(declared, 6344, always_xy=True)
    source_mask = transform(to_source.transform, polygon.buffer(2))
    minx, miny, maxx, maxy = source_mask.bounds
    kept = []
    counts: dict[str, int] = {}
    total = 0
    ground = []
    started = time.monotonic()
    if isinstance(reader, laspy.CopcReader):
        batches = [reader.query(laspy.copc.Bounds(np.array([minx, miny]), np.array([maxx, maxy])))]
    else:
        batches = reader.chunk_iterator(250_000)
    for batch in batches:
        if time.monotonic() - started > 90:
            raise ResearchError("Point decoding exceeded its time budget.")
        x, y = np.asarray(batch.x), np.asarray(batch.y)
        near = (x >= minx) & (x <= maxx) & (y >= miny) & (y <= maxy)
        indices = np.flatnonzero(near)
        if len(indices) == 0:
            continue
        indices = indices[shapely.contains_xy(source_mask, x[indices], y[indices])]
        classifications = np.asarray(batch.classification)[indices]
        for code, count in zip(*np.unique(classifications, return_counts=True)):
            counts[str(int(code))] = counts.get(str(int(code)), 0) + int(count)
        valid = ~np.asarray(batch.withheld, dtype=bool)[indices]
        building = indices[(classifications == (1 if experimental_unclassified else 6)) & valid]
        if len(building):
            mx, my = to_metric.transform(x[building], y[building])
            points = np.column_stack((mx, my, np.asarray(batch.z)[building] * z_scale(source["zUnits"])))
            points = points[np.isfinite(points).all(axis=1)]
            total += len(points)
            if total > MAX_POINTS:
                raise ResearchError("Property point count exceeds the bounded research limit.")
            kept.append(points)
        ground_indices = indices[(classifications == 2) & valid]
        if len(ground_indices):
            ground.extend((np.asarray(batch.z)[ground_indices] * z_scale(source["zUnits"])).tolist())
    points = np.concatenate(kept) if kept else np.empty((0, 3))
    return points, {"classificationCounts": counts, "propertyBuildingPoints": 0 if experimental_unclassified else len(points), "experimentalUnclassifiedPointCount": len(points) if experimental_unclassified else 0, "tilePointCount": reader.header.point_count, "groundPointCount": len(ground), "groundMedianMeters": float(np.median(ground)) if ground else None, "groundP90P10SpanMeters": float(np.percentile(ground, 90) - np.percentile(ground, 10)) if ground else None, "headerCrs": header_crs.to_string(), "horizontalMeasurementCrs": "EPSG:6344"}


def fitted_plane(points: np.ndarray) -> np.ndarray | None:
    design = np.column_stack((points[:, :2], np.ones(len(points))))
    coefficient, _, rank, _ = np.linalg.lstsq(design, points[:, 2], rcond=None)
    if rank != 3 or not np.isfinite(coefficient).all() or np.linalg.norm(coefficient[:2]) > 1.5:
        return None
    return coefficient


def segment(points: np.ndarray, settings: Settings) -> tuple[list[dict], np.ndarray]:
    # Lexical order, deterministic voxel sampling, fixed RNG/iteration budget and stable ties.
    points = np.unique(points, axis=0)
    labels = np.full(len(points), -1, dtype=int)
    remaining = np.arange(len(points))
    rng = np.random.default_rng(20241207)
    planes = []
    started = time.monotonic()
    for plane_index in range(settings.max_planes):
        if time.monotonic() - started > 90:
            raise ResearchError("Plane segmentation exceeded its research time budget.")
        if len(remaining) < settings.min_plane_points:
            break
        candidate_points = points[remaining]
        voxel = np.floor(candidate_points[:, :2] / 0.25).astype(np.int64)
        _, chosen = np.unique(voxel, axis=0, return_index=True)
        sample = candidate_points[np.sort(chosen)]
        if len(sample) < 3:
            break
        if len(sample) > 20_000:
            sample = sample[np.linspace(0, len(sample) - 1, 20_000, dtype=int)]
        best = None
        best_score = None
        for _ in range(settings.hypotheses):
            triple = sample[rng.choice(len(sample), 3, replace=False)]
            vector = np.cross(triple[1] - triple[0], triple[2] - triple[0])
            if abs(vector[2]) < 1e-8:
                continue
            a, b = -vector[:2] / vector[2]
            if a * a + b * b > 2.25:
                continue
            coefficient = np.array([a, b, triple[0, 2] - a * triple[0, 0] - b * triple[0, 1]])
            residual = np.abs(sample[:, 2] - (sample[:, :2] @ coefficient[:2] + coefficient[2])) / math.sqrt(1 + a * a + b * b)
            inside = residual <= settings.residual
            count = int(inside.sum())
            score = (count, -float(np.mean(residual[inside])) if count else -math.inf)
            if best_score is None or score > best_score:
                best, best_score = coefficient, score
        if best is None or best_score[0] < settings.min_plane_points:
            break
        inside = None
        for _ in range(3):
            distance = np.abs(candidate_points[:, 2] - (candidate_points[:, :2] @ best[:2] + best[2])) / math.sqrt(1 + float(best[:2] @ best[:2]))
            inside = distance <= settings.residual
            if inside.sum() < settings.min_plane_points:
                break
            refined = fitted_plane(candidate_points[inside])
            if refined is None:
                break
            best = refined
        if inside is None or inside.sum() < settings.min_plane_points:
            break
        indices = remaining[inside]
        labels[indices] = plane_index
        residuals = (points[indices, 2] - (points[indices, :2] @ best[:2] + best[2])) / math.sqrt(1 + float(best[:2] @ best[:2]))
        planes.append({"coefficient": best, "pointCount": len(indices), "rmseMeters": float(np.sqrt(np.mean(residuals ** 2)))})
        remaining = remaining[~inside]
    return planes, np.column_stack((points, labels))


def support_areas(polygon: Polygon, labeled: np.ndarray, plane_count: int, settings: Settings) -> tuple[list[float], float]:
    # Assign local cells from observed supports only, never a global convex hull across missing roof.
    observed = labeled[labeled[:, 3] >= 0]
    occupied: dict[tuple[int, int], dict[int, int]] = {}
    for x, y, _, label in observed:
        key = (math.floor(x / settings.grid), math.floor(y / settings.grid))
        counts = occupied.setdefault(key, {})
        counts[int(label)] = counts.get(int(label), 0) + 1
    areas = [0.0] * plane_count
    if not occupied:
        return areas, 0.0
    minx, miny, maxx, maxy = polygon.bounds
    radius = math.ceil(settings.support_radius / settings.grid)
    neighbors = sorted((dx * dx + dy * dy, dx, dy) for dx in range(-radius, radius + 1) for dy in range(-radius, radius + 1) if math.hypot(dx, dy) * settings.grid <= settings.support_radius + 1e-9)
    for ix in range(math.floor(minx / settings.grid), math.ceil(maxx / settings.grid)):
        for iy in range(math.floor(miny / settings.grid), math.ceil(maxy / settings.grid)):
            area = polygon.intersection(box(ix * settings.grid, iy * settings.grid, (ix + 1) * settings.grid, (iy + 1) * settings.grid)).area
            if not area:
                continue
            for _, dx, dy in neighbors:
                votes = occupied.get((ix + dx, iy + dy))
                if votes:
                    label = min(votes, key=lambda key: (-votes[key], key))
                    areas[label] += area
                    break
    return areas, min(1.0, sum(areas) / polygon.area)


def measure_points(points: np.ndarray, polygon: Polygon, settings: Settings = Settings()) -> dict:
    origin = np.array([polygon.centroid.x, polygon.centroid.y, float(np.median(points[:, 2])) if len(points) else 0])
    local = points - origin
    local_polygon = transform(lambda x, y, z=None: (np.asarray(x) - origin[0], np.asarray(y) - origin[1]), polygon)
    inside = shapely.contains_xy(local_polygon, local[:, 0], local[:, 1]) if len(local) else np.array([], dtype=bool)
    density = int(inside.sum()) / polygon.area
    diagnostics = {"buildingPointCount": len(points), "insideFootprintPointCount": int(inside.sum()), "excludedOutsideFootprintPoints": int((~inside).sum()), "pointsPerSquareMeter": density, "footprintAreaSqFt": polygon.area * SQFT, "engineeringThresholds": {"minBuildingPoints": settings.min_points, "minDensity": settings.min_density, "minCoverage": settings.min_coverage, "maxUnexplainedFraction": settings.max_unexplained, "planeResidualMeters": settings.residual}}
    # The surrounding ring is retrieval/ground context only. Do not fit a neighbor's roof.
    local = local[inside]
    if len(local) < settings.min_points or density < settings.min_density:
        return {"status": "insufficient_data", "planes": [], "measurement": None, "diagnostics": diagnostics, "rejectionReasons": ["Insufficient classified building-point count or density."]}
    planes, labeled = segment(local, settings)
    areas, coverage = support_areas(local_polygon, labeled, len(planes), settings)
    unexplained = float(np.mean(labeled[:, 3] < 0)) if len(labeled) else 1.0
    diagnostics.update({"planeCoverageRatio": coverage, "unexplainedPointFraction": unexplained, "fittedPlaneCount": len(planes), "uncoveredFootprintSqFt": max(0, polygon.area - sum(areas)) * SQFT, "localOriginMeters": origin.tolist()})
    output = []
    for index, (plane, area) in enumerate(zip(planes, areas)):
        if area == 0:
            continue
        coefficient = plane["coefficient"]
        gradient = float(np.linalg.norm(coefficient[:2]))
        normal = np.array([-coefficient[0], -coefficient[1], 1.0]) / math.sqrt(1 + gradient ** 2)
        output.append({"id": f"plane-{index + 1}", "projectedAreaSqFt": area * SQFT, "surfaceAreaSqFt": area * math.sqrt(1 + gradient ** 2) * SQFT, "pitchRise": 12 * gradient, "pitchDegrees": math.degrees(math.atan(gradient)), "normal": normal.tolist(), "rmseMeters": plane["rmseMeters"], "pointCount": plane["pointCount"]})
    reasons = []
    if not output:
        reasons.append("No supported roof planes were reconstructed.")
    if coverage < settings.min_coverage:
        reasons.append("Classified point support does not cover enough of the selected independent outline.")
    if unexplained > settings.max_unexplained:
        reasons.append("Too many classified building points remain unexplained by the roof planes.")
    if len(planes) == settings.max_planes and unexplained > 0.05:
        reasons.append("The roof is too complex for the bounded plane budget.")
    area = sum(p["projectedAreaSqFt"] for p in output)
    measurement = None if reasons else {"horizontalAreaSqFt": area, "surfaceAreaSqFt": sum(p["surfaceAreaSqFt"] for p in output), "areaWeightedPitchRise": sum(p["projectedAreaSqFt"] * p["pitchRise"] for p in output) / area}
    return {"status": "insufficient_data" if reasons else "research_measurement", "planes": output, "measurement": measurement, "diagnostics": diagnostics, "rejectionReasons": reasons}


def experimental_measurement(points: np.ndarray, polygon: Polygon, read_diagnostics: dict) -> dict:
    diagnostics = {"experimentalUnclassified": {"enabled": True, "classification": "Unclassified LAS class 1; not verified roof classification", "candidateMeasurement": None, "candidatePlanes": []}}
    count, ground, span = (read_diagnostics.get(key) for key in ("groundPointCount", "groundMedianMeters", "groundP90P10SpanMeters"))
    reasons = ["Unclassified roof candidates require professional validation."]
    if not count or count < 20 or ground is None or span is None or span > 1.5:
        reasons.append("Insufficient or inconsistent local classified-ground points for the unclassified experiment.")
    else:
        selected = points[(points[:, 2] > ground + 2) & (points[:, 2] < ground + 40)]
        candidate = measure_points(selected, polygon)
        diagnostics["experimentalUnclassified"].update({"heightFilterMetersAboveGround": [2, 40], "groundReferenceMeters": ground, "candidateStatus": candidate["status"], "candidateMeasurement": candidate["measurement"], "candidatePlanes": candidate["planes"], "candidateDiagnostics": candidate["diagnostics"], "candidateRejectionReasons": candidate["rejectionReasons"]})
    return {"status": "insufficient_data", "measurement": None, "planes": [], "diagnostics": diagnostics, "rejectionReasons": reasons}


def run(request: dict, local_tile: Path | None = None, cache_directory: Path | None = None, experimental_unclassified: bool = False) -> dict:
    binding, footprint, source = validate_request(request)
    result = {"schemaVersion": 1, "algorithmVersion": VERSION, "researchOnly": True, "binding": binding, "source": source, "status": "insufficient_data", "planes": [], "measurement": None, "diagnostics": {}, "limitations": list(BASE_LIMITATIONS), "rejectionReasons": []}
    try:
        polygon = projected_footprint(footprint)
        if request.get("parcelGeometry"):
            parcel = projected_footprint(validated_polygon(request["parcelGeometry"]))
            if polygon.intersection(parcel).area / polygon.area < 0.98:
                raise ResearchError("Independent footprint conflicts with the supplied matched parcel.")
        if source.get("url"):
            validate_source_url(source["url"])
        catalog_cache = cache_directory or Path(".local/lidar/cache")
        source["url"], metadata_url = discover_source(footprint, source.get("url"))
        source["acquisitionStart"], source["acquisitionEnd"] = exact_source_dates(metadata_url, catalog_cache)
        fetch_diagnostics = {"localTile": local_tile is not None, "downloadBytes": 0}
        fetch_diagnostics["sourceMetadataUrl"] = metadata_url
        if "acquisitionStart" not in source or "acquisitionEnd" not in source:
            raise ResearchError("Exact source acquisition dates are unavailable; do not substitute the release year.")
        if local_tile is None and source["url"] in COPC_URLS:
            with BoundedRangeReader(source["url"]) as stream:
                with laspy.CopcReader(stream) as reader:
                    points, read_diagnostics = crop_points(reader, polygon, source, experimental_unclassified)
                fetch_diagnostics.update({"copcSpatialQuery": True, "downloadBytes": stream.bytes_read, "rangeRequests": stream.requests})
            outcome = experimental_measurement(points, polygon, read_diagnostics) if experimental_unclassified else measure_points(points, polygon)
            result.update(outcome)
            result["diagnostics"].update(read_diagnostics | fetch_diagnostics)
            return result
        if local_tile is None:
            local_tile, fetch_diagnostics = download_tile(source["url"], cache_directory or Path(".local/lidar/cache"))
        if local_tile.stat().st_size > MAX_DOWNLOAD_BYTES:
            raise ResearchError("Local tile exceeds the bounded file byte limit.")
        with laspy.open(local_tile, read_evlrs=True) as probe:
            is_copc = any(vlr.user_id == "copc" and vlr.record_id == 1 for vlr in probe.header.vlrs)
        if is_copc:
            with laspy.CopcReader.open(str(local_tile)) as reader:
                points, read_diagnostics = crop_points(reader, polygon, source, experimental_unclassified)
                fetch_diagnostics["copcSpatialQuery"] = True
        else:
            with laspy.open(local_tile, read_evlrs=True) as reader:
                points, read_diagnostics = crop_points(reader, polygon, source, experimental_unclassified)
        outcome = experimental_measurement(points, polygon, read_diagnostics) if experimental_unclassified else measure_points(points, polygon)
        result.update(outcome)
        result["diagnostics"].update(read_diagnostics | fetch_diagnostics)
        if not is_copc:
            result["limitations"].append("The selected source is ordinary LAZ. On first access its entire capped 1km tile is downloaded, then locally cropped; it is not a property-only byte-range retrieval.")
    except Exception as error:
        # Operational absence must preserve the estimator fallback, never manufacture area.
        result["rejectionReasons"] = [str(error)[:300] if isinstance(error, ResearchError) else f"Point processing unavailable ({type(error).__name__})."]
    return result


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--request", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--local-tile", type=Path)
    parser.add_argument("--experimental-unclassified", action="store_true", help="Research diagnostic only: class1+localground candidates, always insufficient_data and no measurement.")
    parser.add_argument("--cache-directory", "--cache-dir", type=Path, default=Path(".local/lidar/cache"))
    args = parser.parse_args()
    try:
        if args.request.stat().st_size > 100_000:
            raise ResearchError("Request exceeds the bounded JSON size.")
        request = json.loads(args.request.read_text())
        result = run(request, args.local_tile, args.cache_directory, args.experimental_unclassified)
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(json.dumps(result, sort_keys=True, indent=2, allow_nan=False) + "\n")
        print(json.dumps({"status": result["status"], "researchOnly": True, "output": str(args.output), "planeCount": len(result["planes"])}))
        return 0
    except Exception as error:
        print(json.dumps({"error": str(error)[:300] if isinstance(error, ResearchError) else f"Invalid research request ({type(error).__name__}).", "researchOnly": True}), file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
