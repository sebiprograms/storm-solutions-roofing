#!/usr/bin/env python3
"""Prepare county StratMap address archives for the compact PostgreSQL address index.

Uses only Python's standard library. No records are sent to a database by this
script. Run --help for cache, county and future-release options.
"""

from __future__ import annotations

import argparse
import collections
import datetime as dt
import hashlib
import json
import math
import os
from pathlib import Path, PurePosixPath
import re
import struct
import sys
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
import zipfile


HOST = "tnris-data-warehouse.s3.us-east-1.amazonaws.com"
BUCKET = "https://" + HOST
DEFAULT_PREFIX = "LCD/collection/stratmap-2026-address-points"
COLLECTION_2026 = "be6d5f05-2f5f-4bb6-9717-1165de96e6cb"
COUNTIES = {
    "brazoria": (48039, "Brazoria"),
    "chambers": (48071, "Chambers"),
    "fortbend": (48157, "Fort Bend"),
    "galveston": (48167, "Galveston"),
    "harris": (48201, "Harris"),
    "liberty": (48291, "Liberty"),
    "montgomery": (48339, "Montgomery"),
    "waller": (48473, "Waller"),
}
FIELDS = (
    "DateUpdate", "Add_Number", "AddNum_Suf", "St_PreMod", "St_PreDir",
    "St_PreTyp", "St_PreSep", "St_Name", "St_PosTyp", "St_PosDir",
    "St_PosMod", "Full_Addr", "Building", "Floor", "Unit", "Post_Comm",
    "Post_Code", "State", "Country", "County", "FIPS", "Source", "Date_Acq",
)
STREET_FIELDS = (
    "St_PreMod", "St_PreDir", "St_PreTyp", "St_PreSep", "St_Name",
    "St_PosTyp", "St_PosDir", "St_PosMod",
)
FORMAT_VERSION = 1
MAX_ARCHIVE_BYTES = 250_000_000
MAX_COUNTY_BYTES = 5_000_000_000
MAX_COUNTY_RECORDS = 5_000_000
MAX_METADATA_BYTES = 2_000_000
INVALID_TEXT = {"", "NULL", "NONE", "N/A", "UNKNOWN", "UNASSIGNED"}
RIGHTS_PATTERN = re.compile(
    r"strictly prohibited|written consent|all rights reserved|reserves all rights|non.transferable",
    re.IGNORECASE,
)


def clean(value: str) -> str:
    return " ".join(unicodedata.normalize("NFC", value).split())


def json_compact(value) -> str:
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def read_exact(stream, count: int) -> bytes:
    result = stream.read(count)
    if len(result) != count:
        raise ValueError("Unexpected end of source file")
    return result


class SafeRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, request, fp, code, msg, headers, newurl):
        host = urllib.parse.urlsplit(newurl).hostname
        if host not in {HOST, "api.tnris.org"}:
            raise ValueError("Refusing a redirect outside the official source hosts")
        return super().redirect_request(request, fp, code, msg, headers, newurl)


OPENER = urllib.request.build_opener(SafeRedirect)


def open_url(url: str, headers=None):
    parsed = urllib.parse.urlsplit(url)
    if parsed.scheme != "https" or parsed.hostname not in {HOST, "api.tnris.org"}:
        raise ValueError("Only official HTTPS source URLs are permitted")
    return OPENER.open(urllib.request.Request(url, headers=headers or {}), timeout=45)


def list_objects(prefix: str) -> list[dict]:
    token = None
    result = []
    for _ in range(10):
        params = {"list-type": "2", "prefix": prefix + "/items/shp/", "max-keys": "1000"}
        if token:
            params["continuation-token"] = token
        with open_url(BUCKET + "/?" + urllib.parse.urlencode(params)) as response:
            body = response.read(MAX_METADATA_BYTES + 1)
        if len(body) > MAX_METADATA_BYTES:
            raise ValueError("Source listing exceeds the metadata limit")
        root = ET.fromstring(body)
        ns = {"s": "http://s3.amazonaws.com/doc/2006-03-01/"}
        for item in root.findall("s:Contents", ns):
            result.append({
                "key": item.findtext("s:Key", namespaces=ns),
                "bytes": int(item.findtext("s:Size", namespaces=ns)),
                "etag": item.findtext("s:ETag", namespaces=ns),
                "lastModified": item.findtext("s:LastModified", namespaces=ns),
            })
        if root.findtext("s:IsTruncated", namespaces=ns) != "true":
            return result
        token = root.findtext("s:NextContinuationToken", namespaces=ns)
        if not token:
            raise ValueError("Truncated source listing has no continuation token")
    raise ValueError("Source listing exceeded the bounded page limit")


def archive_object(prefix: str, county: str, listing: list[dict] | None, cache: Path) -> dict:
    fips = COUNTIES[county][0]
    year = re.search(r"stratmap-(\d{4})-", prefix).group(1)
    if listing is None:
        names = list(cache.glob(f"stratmap-{year}-address-point*-{county}_{fips}_shp.zip"))
        if len(names) != 1:
            raise ValueError(f"Expected one cached archive for {county}")
        return {"key": prefix + "/items/shp/" + names[0].name, "bytes": names[0].stat().st_size}
    matches = [
        item for item in listing
        if item["key"].endswith(f"-{county}_{fips}_shp.zip")
        and PurePosixPath(item["key"]).name.startswith(f"stratmap-{year}-address-point")
    ]
    if len(matches) != 1:
        raise ValueError(f"Expected one official Shapefile archive for {county}; found {len(matches)}")
    return matches[0]


def download(item: dict, cache: Path, offline: bool) -> tuple[Path, str]:
    filename = PurePosixPath(item["key"]).name
    path = cache / filename
    metadata_path = cache / (filename + ".http.json")
    url = BUCKET + "/" + urllib.parse.quote(item["key"], safe="/")
    if item["bytes"] <= 0 or item["bytes"] > MAX_ARCHIVE_BYTES:
        raise ValueError("County archive is outside the permitted size bounds")
    metadata = {}
    if metadata_path.exists():
        metadata = json.loads(metadata_path.read_text())
    if path.exists() and path.stat().st_size == item["bytes"]:
        digest = sha256_file(path)
        if offline or (
            metadata.get("etag") == item.get("etag")
            and metadata.get("sha256") == digest
            and metadata.get("url") == url
        ):
            return path, digest
    if offline:
        raise ValueError(f"Missing or invalid cached archive: {filename}")
    temporary = path.with_name(path.name + f".{os.getpid()}.part")
    digest = hashlib.sha256()
    try:
        with open_url(url) as response, temporary.open("wb") as output:
            total = 0
            for chunk in iter(lambda: response.read(1024 * 1024), b""):
                total += len(chunk)
                if total > item["bytes"] or total > MAX_ARCHIVE_BYTES:
                    raise ValueError("Download exceeded the declared county archive size")
                digest.update(chunk)
                output.write(chunk)
            if total != item["bytes"]:
                raise ValueError("Download size does not match the official source listing")
        temporary.replace(path)
        checksum = digest.hexdigest()
        metadata_path.write_text(json.dumps({**item, "url": url, "sha256": checksum}, indent=2))
        return path, checksum
    finally:
        temporary.unlink(missing_ok=True)


def collection_metadata(collection_id: str | None, cache: Path, offline: bool):
    if not collection_id:
        return None
    if not re.fullmatch(r"[a-f0-9-]{36}", collection_id):
        raise ValueError("Invalid collection ID")
    path = cache / ("collection-" + collection_id + ".json")
    if offline:
        return json.loads(path.read_text()) if path.exists() else None
    with open_url("https://api.tnris.org/api/v1/collections/" + collection_id) as response:
        body = response.read(MAX_METADATA_BYTES + 1)
    if len(body) > MAX_METADATA_BYTES:
        raise ValueError("Collection metadata exceeds the size limit")
    value = json.loads(body)
    if value.get("collection_id") != collection_id:
        raise ValueError("Collection metadata ID does not match the request")
    path.write_text(json.dumps(value, indent=2))
    return value


def archive_parts(archive: zipfile.ZipFile) -> tuple[dict, dict]:
    infos = archive.infolist()
    if len(infos) > 64 or sum(item.file_size for item in infos) > MAX_COUNTY_BYTES:
        raise ValueError("Archive exceeds the bounded member or uncompressed size limit")
    for item in infos:
        if item.flag_bits & 1 or ".." in PurePosixPath(item.filename).parts or item.filename.startswith("/"):
            raise ValueError("Encrypted or unsafe archive members are not permitted")
    parts = {}
    for extension in (".dbf", ".shp", ".prj", ".cpg", ".shp.xml"):
        matches = [item for item in infos if item.filename.lower().endswith(extension)]
        if len(matches) != 1:
            raise ValueError(f"Expected one {extension} member")
        parts[extension] = matches[0]
    if parts[".prj"].file_size > MAX_METADATA_BYTES or parts[".cpg"].file_size > 100:
        raise ValueError("Projection or encoding metadata exceeds the size limit")
    projection = archive.read(parts[".prj"]).decode("utf-8-sig").strip()
    if not (
        projection.upper().startswith("GEOGCS[")
        and "WGS_1984" in projection.upper()
        and 'UNIT["DEGREE"' in projection.upper()
    ):
        raise ValueError("Only WGS84 geographic degree coordinates (EPSG:4326) are supported")
    encoding = archive.read(parts[".cpg"]).decode("ascii").strip().upper().replace("-", "")
    if encoding not in {"UTF8", "65001"}:
        raise ValueError("Only explicitly declared UTF-8 source attributes are supported")
    if parts[".shp.xml"].file_size > MAX_METADATA_BYTES:
        raise ValueError("Source XML metadata exceeds the size limit")
    root = ET.fromstring(archive.read(parts[".shp.xml"]))
    metadata = {
        "projection": projection, "encoding": "UTF-8",
        "uncompressedBytes": sum(item.file_size for item in infos),
    }
    for name, tags in {
        "credits": {"idCredit"}, "purpose": {"idPurp"}, "abstract": {"idAbs"},
        "useLimitations": {"useLimit"},
    }.items():
        metadata[name] = [
            clean(re.sub(r"<[^>]*>", " ", "".join(node.itertext())))
            for node in root.iter() if node.tag.split("}")[-1] in tags
        ]
    metadata["rightsReviewRequired"] = any(
        RIGHTS_PATTERN.search(text) for key in ("credits", "useLimitations") for text in metadata[key]
    )
    return parts, metadata


def dbf_header(stream) -> tuple[int, int, list[tuple[str, int, int]]]:
    header = read_exact(stream, 32)
    count = struct.unpack_from("<I", header, 4)[0]
    header_size, record_size = struct.unpack_from("<HH", header, 8)
    if count > MAX_COUNTY_RECORDS or not 33 <= header_size <= 8192 or not 2 <= record_size <= 8192:
        raise ValueError("DBF header exceeds the bounded schema or record limits")
    descriptors = read_exact(stream, header_size - 32)
    fields = []
    offset = 1
    for position in range(0, len(descriptors), 32):
        descriptor = descriptors[position:position + 32]
        if descriptor[0] == 13:
            break
        if len(descriptor) != 32:
            raise ValueError("Malformed DBF field descriptor")
        name = descriptor[:11].split(b"\0")[0].decode("ascii")
        length = descriptor[16]
        if length == 0 or chr(descriptor[11]) not in {"C", "N", "D"}:
            raise ValueError("Unsupported DBF field type or length")
        fields.append((name, offset, length))
        offset += length
    if len(fields) != len(FIELDS) or set(name for name, _, _ in fields) != set(FIELDS) or offset != record_size:
        raise ValueError("DBF schema differs from the expected StratMap address schema")
    return count, record_size, fields


def parse_number(number: str, suffix: str) -> tuple[int, str] | None:
    # Ranges are not one validated address. Letter/fraction suffixes remain explicit.
    match = re.fullmatch(r"([0-9]{1,9})([A-Za-z]{1,8}|\s+[A-Za-z]{1,8}|\s+[0-9]+/[0-9]+)?", number)
    if not match or not 1 <= int(match[1]) <= 999_999_999:
        return None
    tail = clean(match[2] or "")
    if tail and tail.casefold() != suffix.casefold():
        suffix = clean(tail + " " + suffix)
    return int(match[1]), suffix


def prepare_county(path: Path, county: str, source_groups: list, source_lookup: dict):
    fips, county_name = COUNTIES[county]
    counters = collections.Counter({
        "sourceRows": 0, "acceptedPoints": 0, "duplicatesRemoved": 0,
        "rejectedRows": 0, "streetGroups": 0,
    })
    rejected = collections.Counter()
    samples = collections.defaultdict(list)
    groups = {}
    acquisition_dates = {}

    def reject(reason, row, attributes=None):
        rejected[reason] += 1
        if len(samples[reason]) < 10:
            samples[reason].append({"sourceRow": row, **(attributes or {})})

    with zipfile.ZipFile(path) as archive:
        parts, metadata = archive_parts(archive)
        with archive.open(parts[".dbf"]) as dbf, archive.open(parts[".shp"]) as shp:
            count, record_size, fields = dbf_header(dbf)
            header = read_exact(shp, 100)
            if (
                struct.unpack_from(">I", header, 0)[0] != 9994
                or struct.unpack_from("<I", header, 28)[0] != 1000
                or struct.unpack_from("<I", header, 32)[0] != 1
                or struct.unpack_from(">I", header, 24)[0] * 2 != parts[".shp"].file_size
            ):
                raise ValueError("Expected a valid Point Shapefile header")
            for row in range(1, count + 1):
                counters["sourceRows"] += 1
                raw = read_exact(dbf, record_size)
                shape_header = read_exact(shp, 8)
                record_number, words = struct.unpack(">II", shape_header)
                if record_number != row or words not in {2, 10}:
                    raise ValueError("Shapefile records are not aligned Point/null records")
                shape = read_exact(shp, words * 2)
                kind = struct.unpack_from("<I", shape, 0)[0]
                if raw[0] == 42:
                    reject("deleted_source_record", row)
                    continue
                if raw[0] != 32:
                    raise ValueError("Unknown DBF deletion marker")
                if kind != 1 or len(shape) != 20:
                    reject("null_or_unsupported_geometry", row)
                    continue
                longitude, latitude = struct.unpack_from("<dd", shape, 4)
                if not (
                    math.isfinite(longitude) and math.isfinite(latitude)
                    and -107 <= longitude <= -93 and 25 <= latitude <= 37
                ):
                    reject("invalid_texas_coordinate", row)
                    continue
                attributes = {
                    name: clean(raw[offset:offset + length].decode("utf-8", errors="strict"))
                    for name, offset, length in fields
                }
                if attributes["State"].upper() != "TX":
                    reject("invalid_state", row)
                    continue
                if attributes["Country"] and attributes["Country"].upper() != "US":
                    reject("invalid_country", row)
                    continue
                if attributes["FIPS"] != str(fips) or clean(attributes["County"]).casefold() != county_name.casefold():
                    reject("county_mismatch", row)
                    continue
                parsed_number = parse_number(attributes["Add_Number"], attributes["AddNum_Suf"])
                if parsed_number is None:
                    reject("invalid_or_range_house_number", row, {"number": attributes["Add_Number"]})
                    continue
                number, number_suffix = parsed_number
                if attributes["St_Name"].upper() in INVALID_TEXT:
                    reject("missing_street", row)
                    continue
                city = attributes["Post_Comm"]
                if city.upper() in INVALID_TEXT:
                    reject("missing_city", row)
                    continue
                postal_code = attributes["Post_Code"]
                if not re.fullmatch(r"[0-9]{5}", postal_code) or postal_code == "00000":
                    reject("invalid_postal_code", row, {"postalCode": postal_code})
                    continue
                acquired = attributes["Date_Acq"]
                if acquired:
                    try:
                        if acquired not in acquisition_dates:
                            acquisition_dates[acquired] = dt.datetime.strptime(acquired, "%Y%m%d").date().isoformat()
                        acquired = acquisition_dates[acquired]
                    except ValueError:
                        reject("invalid_acquisition_date", row)
                        continue
                source_identity = (fips, attributes["Source"], acquired or None, attributes["DateUpdate"])
                source_key = source_lookup.get(source_identity)
                if source_key is None:
                    source_key = len(source_groups)
                    source_lookup[source_identity] = source_key
                    source_groups.append({
                        "key": source_key, "countyFips": fips, "source": attributes["Source"],
                        "dateAcquired": acquired or None, "dateUpdatedRaw": attributes["DateUpdate"],
                    })
                street = clean(" ".join(attributes[name] for name in STREET_FIELDS))
                base = clean(" ".join(attributes[name] for name in STREET_FIELDS if name != "St_PosTyp"))
                extra_values = [number_suffix, attributes["Building"], attributes["Floor"], attributes["Unit"]]
                extra = json_compact(extra_values) if any(extra_values) else ""
                # A canonical address at conflicting point locations remains separate.
                key = (number, int(round(latitude * 10_000_000)), int(round(longitude * 10_000_000)), extra)
                group = groups.setdefault(
                    (street.casefold(), base.casefold(), city.casefold(), postal_code),
                    {"street": street, "streetBase": base, "city": city, "entries": {}, "duplicates": {}},
                )
                if key in group["entries"]:
                    group["duplicates"].setdefault(key, []).append([source_key, row])
                    counters["duplicatesRemoved"] += 1
                else:
                    group["entries"][key] = (row, source_key)
                    counters["acceptedPoints"] += 1
            if shp.read(1):
                raise ValueError("Shapefile has more records than the DBF")
            remainder = dbf.read(2)
            if remainder not in {b"", b"\x1a"}:
                raise ValueError("DBF has trailing records or malformed termination")
    counters["rejectedRows"] = sum(rejected.values())
    counters["streetGroups"] = len(groups)
    if counters["sourceRows"] != counters["acceptedPoints"] + counters["duplicatesRemoved"] + counters["rejectedRows"]:
        raise ValueError("Source row accounting did not balance")
    return groups, dict(counters), dict(rejected), dict(samples), metadata


def group_rows(groups: dict, county_fips: int):
    for (_, _, _, postal_code), group in sorted(groups.items()):
        result = {
            "countyFips": county_fips, "street": group["street"], "streetBase": group["streetBase"],
            "city": group["city"], "postalCode": postal_code,
            "numbers": [], "latitudesE7": [], "longitudesE7": [],
            "sourceRows": [], "sourceKeys": [], "extras": [],
        }
        duplicate_refs = {}
        address_counts = collections.Counter()
        for index, key in enumerate(sorted(group["entries"], key=lambda value: (value[0], value[3], value[1], value[2]))):
            number, latitude, longitude, extra = key
            source_row, source_key = group["entries"][key]
            for name, value in (
                ("numbers", number), ("latitudesE7", latitude), ("longitudesE7", longitude),
                ("sourceRows", source_row), ("sourceKeys", source_key), ("extras", extra),
            ):
                result[name].append(value)
            if key in group["duplicates"]:
                duplicate_refs[str(index)] = group["duplicates"][key]
            address_counts[(number, extra)] += 1
        if duplicate_refs:
            result["duplicateRefs"] = duplicate_refs
        yield result, sum(1 for value in address_counts.values() if value > 1)


def arguments():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--release-prefix", "--s3-prefix", default=DEFAULT_PREFIX,
                        help="Official LCD/collection/stratmap-YYYY-address-points prefix or S3 URI")
    parser.add_argument("--collection-id", help="Optional DataHub collection UUID for release/license metadata")
    parser.add_argument("--counties", nargs="+", default=list(COUNTIES),
                        help="County names or FIPS codes; separate with spaces or commas")
    parser.add_argument("--cache", type=Path, default=Path(".local/address-index/downloads"))
    parser.add_argument("--output", type=Path, default=Path(".local/address-index/prepared"))
    parser.add_argument("--offline", action="store_true", help="Use already cached source files without network requests")
    return parser.parse_args()


def main():
    args = arguments()
    prefix = args.release_prefix.removeprefix("s3://tnris-data-warehouse/").strip("/")
    if not re.fullmatch(r"LCD/collection/stratmap-[0-9]{4}-address-points", prefix):
        raise ValueError("Release prefix must name the official StratMap address-points collection")
    selected = set()
    aliases = {str(value[0]): key for key, value in COUNTIES.items()}
    for argument in args.counties:
        for name in argument.split(","):
            normalized = re.sub(r"[\s_-]", "", name).lower()
            normalized = aliases.get(normalized, normalized)
            if normalized not in COUNTIES:
                raise ValueError(f"Unsupported service county: {name}")
            selected.add(normalized)
    counties = sorted(selected, key=lambda county: COUNTIES[county][0])
    if not counties:
        raise ValueError("Select at least one supported service county")
    args.cache.mkdir(parents=True, exist_ok=True)
    args.output.mkdir(parents=True, exist_ok=True)
    collection_id = args.collection_id or (COLLECTION_2026 if prefix == DEFAULT_PREFIX else None)
    collection = collection_metadata(collection_id, args.cache, args.offline)
    if collection and collection.get("s_three_key") != prefix.rsplit("/", 1)[-1]:
        raise ValueError("Collection metadata belongs to a different release prefix")
    listing = None if args.offline else list_objects(prefix)
    source_groups, source_lookup, county_reports = [], {}, []
    totals = collections.Counter()
    output_hash = hashlib.sha256()
    maximum_line_bytes = 0
    temporary = args.output / (f"groups.{os.getpid()}.jsonl.tmp")
    started = dt.datetime.now(dt.timezone.utc).isoformat()
    try:
        with temporary.open("wb") as output:
            for county in counties:
                print(f"Preparing {COUNTIES[county][1]}", file=sys.stderr, flush=True)
                item = archive_object(prefix, county, listing, args.cache)
                path, checksum = download(item, args.cache, args.offline)
                groups, counters, rejected, rejection_samples, metadata = prepare_county(
                    path, county, source_groups, source_lookup,
                )
                counters["conflictingAddressLocations"] = 0
                for group, conflicts in group_rows(groups, COUNTIES[county][0]):
                    encoded = (json_compact(group) + "\n").encode("utf-8")
                    maximum_line_bytes = max(maximum_line_bytes, len(encoded))
                    output_hash.update(encoded)
                    output.write(encoded)
                    counters["conflictingAddressLocations"] += conflicts
                del groups
                totals.update(counters)
                county_reports.append({
                    "county": COUNTIES[county][1],
                    "countySlug": county, "countyFips": COUNTIES[county][0],
                    "sourceObject": item, "sourceUrl": BUCKET + "/" + item["key"],
                    "archiveSha256": checksum, "compressedBytes": path.stat().st_size,
                    "uncompressedBytes": metadata["uncompressedBytes"],
                    "counters": counters, "rejections": rejected, "rejectionSamples": rejection_samples,
                    "sourceMetadata": metadata,
                })
                print(json_compact({"county": county, **counters}), file=sys.stderr, flush=True)
        fingerprint = hashlib.sha256(json_compact({
            "formatVersion": FORMAT_VERSION, "prefix": prefix,
            "archives": [(entry["countyFips"], entry["archiveSha256"]) for entry in county_reports],
        }).encode("utf-8")).hexdigest()
        manifest = {
            "formatVersion": FORMAT_VERSION, "releasePrefix": prefix, "releaseFingerprint": fingerprint,
            "preparedAt": started, "collectionId": collection_id, "collectionMetadata": collection,
            "coordinateSystem": "EPSG:4326", "coordinateScale": 10_000_000,
            "coordinateMeaning": "Unverified source address-point placement; not a rooftop coordinate",
            "groupsFile": "groups.jsonl", "groupsSha256": output_hash.hexdigest(),
            "groupsBytes": temporary.stat().st_size, "maximumLineBytes": maximum_line_bytes,
            "sourceGroups": source_groups, "counties": county_reports, "totals": dict(totals),
            "rightsReviewRequired": any(entry["sourceMetadata"]["rightsReviewRequired"] for entry in county_reports),
            "duplicateRefsMeaning": "Zero-based tuple index maps to additional [sourceKey, one-based sourceRow] pairs; primary provenance remains in sourceKeys/sourceRows",
        }
        report = {key: manifest[key] for key in (
            "formatVersion", "releasePrefix", "releaseFingerprint", "preparedAt", "groupsSha256",
            "groupsBytes", "maximumLineBytes", "totals", "rightsReviewRequired",
        )}
        report["sourceGroupCount"] = len(source_groups)
        report["compressedBytes"] = sum(entry["compressedBytes"] for entry in county_reports)
        report["uncompressedBytes"] = sum(entry["uncompressedBytes"] for entry in county_reports)
        temporary.replace(args.output / "groups.jsonl")
        (args.output / "report.json").write_text(json.dumps(report, indent=2) + "\n")
        manifest_temporary = args.output / (f"manifest.{os.getpid()}.json.tmp")
        manifest_temporary.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")
        manifest_temporary.replace(args.output / "manifest.json")
        print(json.dumps(report, indent=2))
    finally:
        temporary.unlink(missing_ok=True)


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, urllib.error.URLError, zipfile.BadZipFile, ET.ParseError) as error:
        print(f"Preparation failed: {error}", file=sys.stderr)
        sys.exit(1)
