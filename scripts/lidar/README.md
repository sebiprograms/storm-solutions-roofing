# Local LiDAR roof research

This opt-in Python pipeline reconstructs candidate roof planes from point clouds. Every artifact has `researchOnly: true`; it cannot approve pricing or enable production measurements. The existing estimator keeps its footprint-and-selected-slope fallback.

Use Python 3.12 or later and install the pinned dependencies inside the ignored local environment:

```sh
python3 -m venv .local/lidar/venv
.local/lidar/venv/bin/python -m pip install --only-binary=:all: -r scripts/lidar/requirements.txt
.local/lidar/venv/bin/python -m unittest discover -s scripts/lidar -p 'test_*.py' -v
.local/lidar/venv/bin/python scripts/lidar/roof_planes.py \
  --request .local/lidar/request.json \
  --output .local/lidar/artifact.json \
  --cache-dir .local/lidar/cache
```

`--local-tile path.laz` reuses an already downloaded classified LAS/LAZ or COPC file. Source metadata discovery and verification still run. `--experimental-unclassified` is a separate research experiment described below; it is never enabled implicitly.

## Request and artifact binding

Only the server should create a request after mandatory lead capture and reliable authoritative address, parcel and independent-building matching. An address point by itself does not establish a roof location. The CLI is an operator research tool, not an unauthenticated API.

```json
{
  "binding": {
    "propertyId": "opaque-research-id",
    "candidateId": "independent-building-id",
    "parcelId": "matched-parcel-id",
    "footprintSha256": "sha256-of-canonical-footprint"
  },
  "footprint": {"type": "Polygon", "coordinates": [[[-95.7, 29.8], [-95.6999, 29.8], [-95.6999, 29.8001], [-95.7, 29.8]]]},
  "source": {
    "project": "TX_Houston_B24",
    "horizontalCrs": "EPSG:6344",
    "verticalDatum": "NAVD88 (GEOID18)",
    "zUnits": "metre"
  }
}
```

The source URL may be omitted. A bounded USGS TNM metadata query identifies the exact intersecting Houston B24 tile and work unit. Multiple intersecting tiles require review rather than accepting a partial roof. A supplied URL must match the fixed official TxGIO Houston 2024 LPC prefix and a safe tile identifier, then also match TNM coverage. Exact tile XML acquisition dates replace any request dates; the release/project year is not an acquisition date. Some B24 tile metadata extends into January 2025.

The optional `parcelGeometry` GeoJSON polygon adds a second containment check. Without it, the caller must have already validated the saved parcel match. The CLI never treats parcel area, living area or lot size as roof area. `validatedAddress` provenance may accompany the request, but no customer contact fields are needed or forwarded.

Canonical footprint SHA256 uses ASCII GeoJSON with coordinates before the type key, no spaces and every longitude/latitude formatted to **exactly eight decimals**, retaining ring order and closure:

```text
{"coordinates":[[[-95.70000000,29.80000000],...]],"type":"Polygon"}
```

Schema version 1 artifacts include the binding, source/acquisition metadata, deterministic algorithm version, plane normal/pitch/area/residual metrics, coverage diagnostics and limitations. `measurement` is populated only when strict classified-building research safeguards pass. That still does not authorize customer use. Operational source/coverage failures return `insufficient_data`, no measurement and exit code 0; malformed requests exit 2. Keep artifacts private and strip them from customer snapshots.

## Source retrieval and limits

The verified source is the public TxGIO Houston 2024 classified LAS 1.4/LAZ catalog. Exact Wellsford source provenance and metadata are documented in the main project LiDAR investigation. Bare-earth DEMs, imagery, paid APIs and LLMs are not read.

Ordinary LAZ has no efficient arbitrary spatial HTTP subset. The present source requires downloading **one capped 1 km tile**, then streaming and cropping it locally. The default cap is 100 MB, at most 20 million file points and one million cropped candidate points. Download and decode each have a 90-second budget. The opt-in local raw-tile cache is capped at approximately 500 MB; nothing is uploaded to Supabase. A source larger than these limits falls back rather than quietly raising them. The Woodlands tile investigated during this work exceeds the default byte cap.

COPC is supported for local files. A bounded HTTP range transport is implemented with 20 MB, 100-request and 90-second limits; it refuses full-body responses and redirects. No verified public Houston 2024 COPC endpoint was found, so its remote catalog allowlist is deliberately empty. Add an exact official endpoint only after validating its point classification, source terms and acquisition metadata. EPT/PDAL are evaluated in the project investigation, not mandatory dependencies here.

## Geometry and safeguards

Header/EVLR horizontal CRS must agree with declared source metadata. Vertical units are explicit and checked against compound CRS metadata when present. Coordinates are transformed into NAD83(2011) / UTM 15N metres and centered locally before fitting. Web Mercator is never used for area or slope arithmetic.

Strict mode uses non-withheld LAS class 6 building points. A two-metre surrounding ring provides retrieval and ground context; only points inside the independent building outline can fit planes, preventing neighboring roofs from supplying a selected property's measurement. Fixed point ordering, deterministic voxel sampling, seeded fixed-budget hypotheses and least-squares refinement make results reproducible. Support cells are assigned from nearby observed points, clipped to the outline and counted once. A global convex hull never bridges a large missing roof region.

Each plane `z = ax + by + c` has pitch rise `12 * sqrt(a²+b²)` and surface area `horizontal area * sqrt(1+a²+b²)`. Areas are summed per plane. The reported area-weighted pitch is a diagnostic summary, not a replacement for those per-plane calculations. Coverage, density, residual and unexplained-point thresholds are provisional engineering safeguards, not calibrated accuracy guarantees.

## Unclassified experiment and actual Wellsford result

The actual 2024 Wellsford tile contains **no class 6 building points** anywhere; its dominant classes are unclassified class 1 and ground class 2. QL1 does not establish roof classification. Strict mode therefore returns `insufficient_data` and preserves the existing estimator fallback.

The explicit `--experimental-unclassified` option investigates class 1 points inside the independent footprint only after requiring sufficient local classified ground, a consistent ground reference and a 2–40 m height filter. It applies the same segmentation/support checks. Trees and other objects can still resemble planes, so all resulting candidate measurements stay inside diagnostics. The top-level result remains `insufficient_data`, `measurement: null`, `planes: []`, with a professional-validation rejection even for perfect synthetic geometry.

On the saved Wellsford footprint, this experiment produced about 2,139 sq ft horizontal support and 2,455 sq ft candidate surface area, with nine candidate planes and an area-weighted pitch near 6.66/12. These are unverified research findings, not a corrected customer measurement or benchmark. No professionally verified reference report has been supplied. Synthetic gable/hip tests verify arithmetic and rejection behavior only.

Before customer LiDAR estimates can be enabled, collect independently verified professional roof reports, preserve property-disjoint calibration and held-out validation, evaluate area and pitch errors, review failure cohorts and explicitly approve a version-bound production benchmark. No CLI option bypasses that requirement.
