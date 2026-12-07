"""Synthetic geometry verifies arithmetic/safeguards, never real-world accuracy."""
import hashlib
import io
import json
import os
from pathlib import Path
import tempfile
import time
import unittest
from unittest.mock import patch

import laspy
import numpy as np
from pyproj import CRS, Transformer
from shapely.geometry import box, mapping

import roof_planes as roof


def cloud(kind="gable", spacing=0.25):
    x, y = np.meshgrid(np.arange(spacing / 2, 20, spacing), np.arange(spacing / 2, 12, spacing))
    edge = np.minimum(x, 20 - x) if kind == "gable" else np.minimum.reduce([x, 20 - x, y, 12 - y])
    z = 10 + 0.5 * edge
    return np.column_stack((x.ravel(), y.ravel(), z.ravel()))


class PlaneTests(unittest.TestCase):
    def test_gable_pitch_and_sloped_area(self):
        result = roof.measure_points(cloud(), box(0, 0, 20, 12))
        self.assertEqual(result["status"], "research_measurement")
        self.assertEqual(len(result["planes"]), 2)
        self.assertAlmostEqual(result["measurement"]["horizontalAreaSqFt"], 240 * roof.SQFT, places=5)
        self.assertAlmostEqual(result["measurement"]["surfaceAreaSqFt"], 240 * np.sqrt(1.25) * roof.SQFT, delta=2)
        for plane in result["planes"]:
            self.assertAlmostEqual(plane["pitchRise"], 6, delta=0.05)

    def test_hip_four_facets(self):
        result = roof.measure_points(cloud("hip"), box(0, 0, 20, 12))
        self.assertEqual(result["status"], "research_measurement")
        self.assertEqual(len(result["planes"]), 4)
        self.assertAlmostEqual(result["measurement"]["surfaceAreaSqFt"], 240 * np.sqrt(1.25) * roof.SQFT, delta=3)

    def test_deterministic_under_input_reordering(self):
        points = cloud()
        expected = roof.measure_points(points, box(0, 0, 20, 12))
        actual = roof.measure_points(points[::-1], box(0, 0, 20, 12))
        self.assertEqual(json.dumps(expected, sort_keys=True), json.dumps(actual, sort_keys=True))

    def test_sparse_points_have_no_measurement(self):
        result = roof.measure_points(cloud()[::500], box(0, 0, 20, 12))
        self.assertEqual(result["status"], "insufficient_data")
        self.assertIsNone(result["measurement"])

    def test_experimental_unclassified_always_rejected_even_on_perfect_roof(self):
        result = roof.experimental_measurement(cloud(), box(0, 0, 20, 12), {"groundPointCount": 100, "groundMedianMeters": 0, "groundP90P10SpanMeters": 0.1})
        self.assertEqual(result["status"], "insufficient_data")
        self.assertIsNone(result["measurement"])
        self.assertEqual(result["planes"], [])
        self.assertIsNotNone(result["diagnostics"]["experimentalUnclassified"]["candidateMeasurement"])

    def test_experimental_ground_absence_disallows_candidates(self):
        result = roof.experimental_measurement(cloud(), box(0, 0, 20, 12), {"groundPointCount": 0, "groundMedianMeters": None})
        self.assertIsNone(result["diagnostics"]["experimentalUnclassified"]["candidateMeasurement"])
        self.assertTrue(any("ground" in reason for reason in result["rejectionReasons"]))

    def test_experimental_tree_contamination_does_not_get_accepted(self):
        points = cloud()
        rng = np.random.default_rng(22)
        points[:, 2] = rng.uniform(4, 25, len(points))
        result = roof.experimental_measurement(points, box(0, 0, 20, 12), {"groundPointCount": 100, "groundMedianMeters": 0, "groundP90P10SpanMeters": 0.1})
        candidate = result["diagnostics"]["experimentalUnclassified"]
        self.assertEqual(candidate["candidateStatus"], "insufficient_data")
        self.assertIsNone(candidate["candidateMeasurement"])
        self.assertIsNone(result["measurement"])

    def test_coverage_hole_is_not_filled_with_convex_hull(self):
        points = cloud()
        points = points[(points[:, 0] < 5) | (points[:, 0] > 15)]
        result = roof.measure_points(points, box(0, 0, 20, 12))
        self.assertEqual(result["status"], "insufficient_data")
        self.assertLess(result["diagnostics"]["planeCoverageRatio"], 0.8)
        self.assertIsNone(result["measurement"])

    def test_neighbor_points_cannot_supply_selected_roof_planes(self):
        points = cloud()
        neighbor = points.copy()
        neighbor[:, 0] += 22
        neighbor[:, 2] += 10
        baseline = roof.measure_points(points, box(0, 0, 20, 12))
        result = roof.measure_points(np.concatenate([points, neighbor]), box(0, 0, 20, 12))
        self.assertEqual(result["status"], "research_measurement")
        self.assertAlmostEqual(result["measurement"]["surfaceAreaSqFt"], baseline["measurement"]["surfaceAreaSqFt"], places=5)
        self.assertEqual(result["diagnostics"]["excludedOutsideFootprintPoints"], len(neighbor))

    def test_vertical_unit_conversions(self):
        self.assertEqual(roof.z_scale("international-foot"), 0.3048)
        self.assertAlmostEqual(roof.z_scale("us-survey-foot"), 0.3048006096012192)
        with self.assertRaises(roof.ResearchError):
            roof.z_scale("unknown")

    def test_unverified_crs_rejected(self):
        with self.assertRaises(roof.ResearchError):
            roof.metric_crs("EPSG:4326")
        with self.assertRaises(roof.ResearchError):
            roof.metric_crs("missing")

    def test_web_mercator_points_are_reprojected_to_metric(self):
        footprint = box(-95.7264, 29.8556, -95.7262, 29.8558)
        polygon = roof.projected_footprint(footprint)
        mercator = roof.transform(Transformer.from_crs(4326, 3857, always_xy=True).transform, footprint)
        self.assertGreater(mercator.area / polygon.area, 1.3)
        with tempfile.TemporaryDirectory() as directory:
            header = laspy.LasHeader(point_format=6, version="1.4")
            header.add_crs(CRS.from_epsg(3857))
            header.scales = np.array([0.001] * 3)
            header.offsets = np.array([mercator.centroid.x, mercator.centroid.y, 0])
            las = laspy.LasData(header)
            xy = np.array([[mercator.centroid.x, mercator.centroid.y]])
            las.x, las.y, las.z = xy[:, 0], xy[:, 1], [30]
            las.classification = [6]
            path = Path(directory) / "test.las"
            las.write(path)
            with laspy.open(path) as reader:
                points, _ = roof.crop_points(reader, polygon, {"horizontalCrs": "EPSG:3857", "zUnits": "metre"})
            self.assertEqual(len(points), 1)
            self.assertAlmostEqual(points[0, 0], polygon.centroid.x, delta=0.02)
            self.assertAlmostEqual(points[0, 1], polygon.centroid.y, delta=0.02)

    def test_hash_protocol_and_arbitrary_url_rejected(self):
        geometry = {"type": "Polygon", "coordinates": [[[-95.7, 29.8], [-95.69, 29.8], [-95.69, 29.81], [-95.7, 29.8]]]}
        expected = '{"coordinates":[[[-95.70000000,29.80000000],[-95.69000000,29.80000000],[-95.69000000,29.81000000],[-95.70000000,29.80000000]]],"type":"Polygon"}'
        self.assertEqual(roof.canonical_footprint(geometry), expected)
        self.assertEqual(roof.footprint_sha256(geometry), hashlib.sha256(expected.encode()).hexdigest())
        for url in ("http://localhost/a.laz", "https://example.org/a.laz", roof.SOURCE_PREFIX + "../../a.laz", roof.SOURCE_PREFIX + "a.tif"):
            with self.assertRaises(roof.ResearchError):
                roof.validate_source_url(url)

    def test_copc_unbounded_read_rejected_before_network(self):
        stream = roof.BoundedRangeReader(roof.SOURCE_PREFIX + "usgs-2024-35cm-hgac_15RTP236305.laz", max_bytes=10)
        with self.assertRaises(roof.ResearchError):
            stream.read()
        with self.assertRaises(roof.ResearchError):
            stream.read(11)

    def test_explicit_tile_does_not_bypass_multi_tile_rejection(self):
        items = [{"title": "USGS LPC TX_Houston_B24", "downloadURL": f"https://example.test/TX_Houston_2_B24/LAZ/USGS_LPC_TX_Houston_B24_{tile}.laz"} for tile in ("15RTP236305", "15RTP236306")]
        with patch.object(roof, "read_small_json", return_value={"items": items}):
            with self.assertRaisesRegex(roof.ResearchError, "tile-edge"):
                roof.discover_source(box(-95.7264, 29.8556, -95.7262, 29.8558), roof.SOURCE_PREFIX + "usgs-2024-35cm-hgac_15RTP236305.laz")

    def test_exact_xml_dates_can_extend_beyond_project_release_year(self):
        url = "https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/LPC/Projects/TX_Houston_B24/TX_Houston_3_B24/metadata/USGS_LPC_TX_Houston_B24_15RTN270294.xml"
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / (hashlib.sha256(url.encode()).hexdigest() + ".xml")
            path.write_text("<metadata><idinfo><timeperd><timeinfo><rngdates><begdate>20240218</begdate><enddate>20250131</enddate></rngdates></timeinfo></timeperd></idinfo></metadata>")
            self.assertEqual(roof.exact_source_dates(url, Path(directory)), ("2024-02-18", "2025-01-31"))

    def test_active_partial_reservations_bound_cache_and_stale_files_removed(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory)
            for index in range(5):
                (path / f"lidar-{index}.download").write_bytes(b"partial")
            with self.assertRaisesRegex(roof.ResearchError, "500MB"):
                roof.reserve_download(path, roof.MAX_DOWNLOAD_BYTES)
            stale = path / "lidar-0.download"
            os.utime(stale, (time.time() - 360, time.time() - 360))
            reserved = roof.reserve_download(path, roof.MAX_DOWNLOAD_BYTES)
            self.assertFalse(stale.exists())
            self.assertTrue(reserved.exists())
            reserved.unlink()


if __name__ == "__main__":
    unittest.main()
