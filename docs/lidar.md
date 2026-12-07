# Classified LiDAR research integration

This implementation runs deterministic roof-plane research against the public Houston Metro QL1 point cloud. **It does not enable LiDAR-based customer estimates.** No professionally verified reference reports have been supplied or benchmarked. Existing contact capture, address validation, parcel matching, building confirmation, representative pitch selection, approved pricing and CRM delivery remain the customer path.

See [source verification](lidar-sources.md) for the exact collection, tile-level acquisition dates, licenses, projection and download evidence. The input is classified LAS/LAZ, never Esri imagery, a surface inferred from imagery, a bare-earth DEM, living area or parcel area.

## Local setup and execution

The pinned Python dependencies are separate from the Next.js deployment. No additional cloud service, subscription, AWS requester-pays access, API billing or AI inference is required. Local disk, CPU and network use are still bounded.

```sh
python3 -m venv .local/lidar/venv
.local/lidar/venv/bin/python -m pip install -r scripts/lidar/requirements.txt
.local/lidar/venv/bin/python -m unittest discover -s scripts/lidar -p 'test_*.py'
```

For the optional local estimator hook, set these server-only values in the uncommitted `.env.local`:

```dotenv
ROOF_LIDAR_MODE=research
ROOF_LIDAR_PYTHON=/absolute/path/to/repo/.local/lidar/venv/bin/python
```

After successful lead capture and lookup, `attachLidarResearch` runs only if the saved validated address is unambiguous and a high-confidence parcel match identifies an unchanged independent building. A Census street coordinate alone cannot start this work. The job includes opaque lead/candidate IDs, parcel ID, address-source provenance and a hash of the exact WGS84 building ring. The matcher has already checked parcel containment; the ring supplies the bounded point retrieval area. Changed or multiple structures require the existing fallback.

The local child process has a maximum 30-second deadline, reduced to the remaining lookup-lease budget with five seconds reserved for saving and cleanup. It has no shell, receives no customer contact details and writes temporary JSON with restricted file permissions. Failures leave the existing lookup usable. Artifacts are stored within the existing private `property_result` JSON, with the lead/outbox transaction unchanged; they are omitted from public estimator snapshots. They never replace `roofAreaSqFt`, `pitchRise`, confidence or customer prices. Changing the selected geometry invalidates its artifact.

On **Vercel or `NODE_ENV=production`**, research execution is disabled even if the environment requests it. `LIDAR_PRODUCTION_APPROVED` is false and there is no environment override. Python packages and point-cloud tiles are not part of the Next.js deployment. No database migration or new cloud storage is needed for LiDAR research.

A batch/research operator can also run the CLI against an already saved, matched property's request:

```sh
.local/lidar/venv/bin/python scripts/lidar/roof_planes.py \
  --request .local/lidar/property-request.json \
  --output .local/lidar/property-result.json \
  --cache-dir .local/lidar/cache
```

`prepareLidarResearchJob` constructs requests from server-saved evidence. Do not construct them from an unverified geocoder coordinate or accept arbitrary requests from browsers. The standalone CLI is an operator research tool, not a public HTTP endpoint. `--local-tile` can reuse an already downloaded classified tile for audit runs; the embedded projection must match its declared source.

## Retrieval, projection and segmentation

- Discover intersecting `TX_Houston_B24` tiles with a bounded TNM LPC query. Validate exact tile IDs and trusted catalog URLs. Do not silently substitute the 2018 coastal project.
- The currently verified mirror distributes ordinary LAZ. Its compressed chunks are not spatially indexed: HTTP ranges alone cannot retrieve an arbitrary roof. Download at most the required capped tile, then decode in chunks and retain the buffered property points. A crossing of multiple tiles safely rejects until combined retrieval is supported. Cache permitted tiles locally; never download the metro collection or the multi-gigabyte quarter-quad ZIPs.
- COPC supports bounded range retrieval when a verified source is available; EPT via PDAL is a future option. No Houston B24 public COPC/EPT endpoint has been established. PDAL and Open3D were evaluated but are not required runtime dependencies; laspy/lazrs plus NumPy, Shapely and PyProj keep the local pipeline smaller.
- Verify LAS projection and vertical units, transform XY into NAD83(2011)/UTM 15N metres and scale Z correctly before fitting. Do not fit roof slopes in raw Web Mercator. Centre coordinates for stable least-squares calculations.
- Filter class 6 building returns and noise/withheld flags, crop to the independently identified roof, use deterministic sampling and least-squares refinement, and reject insufficient support. Ground returns may assist height checks; ground models never provide roof planes.
- Partition supported projected area without overlapping plane cells. Clip support to the independent footprint, avoiding convex hulls spanning missing regions. For `z=ax+by+c`, pitch rise is `12√(a²+b²)` and each plane's surface is its horizontal area multiplied by `√(1+a²+b²)`. Sum the individual surfaces rather than applying an averaged pitch to the whole building.

Source files, algorithm version, geometry hash, point counts/density, supported coverage, residuals, unexplained points, acquisition dates and rejection reasons remain in the artifact. Thresholds are engineering safeguards; they are not a validated accuracy percentage or confidence interval. Eaves, small facets, vegetation occlusion, multiple storeys and changes since acquisition remain limitations. The support grid deliberately does not invent missing roof edges or fill unsupported gaps.

## Actual Wellsford investigation

The verified 2024 Wellsford tile contains no class 6 building points. Its class 1 returns include unclassified structures, so strict processing correctly produces `insufficient_data` and no roof measurement. The optional CLI flag `--experimental-unclassified` uses local classified ground and a height filter to investigate candidate surfaces. Even when that fit passes its engineering checks, the top-level artifact still rejects it; candidate areas and planes remain diagnostics only.

Using the independently matched HCAD parcel `1227130010043` and H-GAC building `hgac-2018:569968:0`, this experiment found approximately 2,139 sq ft horizontal support, 2,455 sq ft candidate surface and an area-weighted pitch of 6.66/12. Those are unverified research results, not professional measurements or a replacement customer estimate. No accuracy percentage is claimed. The previous uniform 7/12 fallback for that matched footprint is about 2,477 sq ft; living area is not used for either calculation.

A full local saved-lead smoke test resolved the indexed address, persisted its provenance before lookup, ran strict processing, saved the insufficient-data artifact privately and completed the existing quote without changing its result. The run took about 4.2 seconds with a cached tile. This is one local timing observation, not deployed performance evidence. Regional metadata checks confirm coverage at additional Houston, Cypress, Sugar Land and Woodlands locations; those are not professional measurement benchmarks.

## Professional benchmark gate

Use independent professional roofing reports or surveyed measurements of the **same roof scope**, not online living area. Preserve the original report IDs, provider, date and reviewer privately. Separate calibration properties from held-out validation properties, covering gable/hip/complex, single/two-storey, vegetation, close neighbours and detached structures. Review signed bias, median/max error, MAPE/RMSE, cohort errors and rejection rate. Choosing tolerances after viewing held-out results requires a fresh held-out set.

Create a private manifest under ignored `.local/`; the following is a format example with placeholder values, not reference evidence:

```json
{
  "schemaVersion": 1,
  "references": [
    {
      "propertyId": "opaque-property-id",
      "artifactPath": "property-result.json",
      "split": "validation",
      "roofType": "hip",
      "region": "Katy",
      "complexity": "two-storey",
      "verifiedAreaSqFt": 2500,
      "verification": {
        "kind": "professional-roof-report",
        "reportId": "replace-with-report-reference",
        "provider": "replace-with-professional-provider",
        "verifiedBy": "replace-with-reviewer",
        "reportDate": "2026-12-07",
        "sameRoofScopeConfirmed": true
      }
    }
  ]
}
```

```sh
npx tsx scripts/benchmark-lidar.ts .local/lidar/references.json \
  --output .local/lidar/verified-benchmark.json
```

The runner binds each report to its artifact, rejects duplicate properties and split leakage, records rejected measurements as well as accepted ones, and uses the existing `roof-benchmark.ts` metrics. Provenance fields require human review of the actual report; filling in fields is not verification. Synthetic tests validate arithmetic and safety only. No benchmark output automatically enables production; reviewed, version-specific evidence and a deliberate implementation change are required first.

An optional `verifiedAreaWeightedPitchRise` field supports pitch error comparisons only when the professional reference uses the same area-weighted definition. Do not substitute a report's single dominant pitch for a multi-plane roof. Review individual plane orientations and pitches against the professional report separately.

Before enabling customer automation, also benchmark cold/warm processing under the deployment's actual memory/time/bandwidth limits, choose an approved worker/cache location without assuming paid infrastructure, and add a separately validated branch ahead of `estimateConfirmedRoof`. That branch must preserve server-side geometry checks and all existing pricing approval gates. Until then, fallback calculations continue to use the customer's confirmed representative slope.
