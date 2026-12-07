# Public roof data and estimator pricing

Reviewed 7 December 2026. The current measurement path uses public geographic data, customer-confirmed roof boundaries and slope, and deterministic arithmetic. No LLM or paid per-property measurement service is called. EagleView, ROOFLE and GEOSPAN are not part of this path.

The preferred [ArcGIS identification view](arcgis-imagery.md) displays independently sourced polygons over authenticated `arcgis/imagery`. Both visual providers use MapLibre. ArcGIS supplies no measurement geometry and has no tracing or vertex editing. The separate NAIP measurement view retains the same independent geometry and session when correcting outlines. Missing ArcGIS configuration or a failed imagery request falls back to NAIP; neither provider changes the server's area or pricing arithmetic.

## Public building outlines

`src/lib/public-roof-data.ts` queries two fixed public ArcGIS endpoints after the backend has saved the lead and authorized its session. Only a bounded location envelope is sent; contact information is never sent to the geographic services. The adapter returns nearby candidate polygons. An exact address/parcel match can suggest one primary residential structure for confirmation; ambiguous cases retain manual selection. It never identifies the nearest building to a Census street point as the customer's home.

| Source                                                                                                                                       | Rights and provenance                                                                                                                                                                                                                                             | Coverage and limitations                                                                                                                                                                                                                                    |
| -------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [TxGIO 2026 building footprints](https://feature.geographic.texas.gov/arcgis/rest/services/Buidlings/TxGIO_Building_Footprints/MapServer/0)  | The [official collection record](https://api.tnris.org/api/v1/collections/f60f199e-055e-4c8e-954e-7bf11f493c24) explicitly declares **CC0-1.0**. Commercial use, modification and retention do not require a per-property license. Source credit remains visible. | Derived from StratMap Class 6 lidar building points, generally for structures at least 400 sq ft. The 2026 release date is not each building's acquisition date: retain `sourceyear` when supplied. Coverage is incomplete and outlines may be generalized. |
| [H-GAC / Harris County 2018 lidar footprints](https://www.gis.hctx.net/arcgishcpid/rest/services/HCFCD/Building_Footprints_2018/MapServer/0) | The publisher's layer description permits use/reproduction subject to acknowledging **Houston-Galveston Area Council**; its copyright credit also includes Esri. The returned attribution preserves that credit and link. This is not represented as CC0.         | Public fallback for Harris County, derived from 2018 lidar and delivered in 2019. Misclassified objects and outdated geometry are possible. It is not a surveyed boundary or a guarantee of current roof conditions.                                        |

The adapter requests WGS84 GeoJSON with `outSR=4326` and `returnZ=false`. Native source projections are not assumed to be latitude/longitude. It retains every supported ring vertex, computes projected horizontal area using the existing geometry validator, and rejects open, intersecting, excessively large, distant or unsupported polygons. Polygon holes are rejected rather than silently filled; supported multipart geometry becomes separately selectable parts. Source object IDs, acquisition years where known, source URLs and credit remain with the candidates.

Neither dataset gives a universally verified distinction between a surveyed wall outline and a current roof edge. The candidates therefore record `outlineKind: unknown`; no automatic overhang enlargement is applied. TxGIO's `Slope_HL` describes adjacent-ground grade, and `ChkPolyV` describes HAG/LAG checks. **Neither is roof pitch or roof-area confidence.** No pitch is inferred from ground grades, building height or the source's `GeomType` category.

Queries cover a 150 m radius by default, with an allowed 50–200 m radius, at most 200 candidates and 500 vertices per ring. Each response is limited to 2 MB and eight seconds. The endpoints, SQL predicate and requested field lists are fixed. Redirects and arbitrary target URLs are refused. A truncated collection is not presented as a complete neighborhood result. If outlines are unavailable, the existing lead remains saved and the aerial interface can offer manual tracing or a professional inspection.

## Public aerial imagery

`PUBLIC_ROOF_IMAGERY` now prefers the official [USDA current CONUS NAIP ImageServer](https://apps.geo.fpac.usda.gov/geo-imagery/rest/services/naip/conus_naip/ImageServer). The mosaic accepts only dated Texas NAIP raster records, ordered toward the latest acquisition date. `LEGACY_PUBLIC_ROOF_IMAGERY` retains the older [USGS NAIP Plus ImageServer](https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPPlus/ImageServer) with a mandatory **agency = USDA** filter, so its commercial/partner imagery cannot silently enter the measurement view. Failed current-source requests use that USDA-only fallback. Attribution follows the active source: **USDA Farm Production and Conservation — NAIP**, or **USDA, USGS The National Map: Orthoimagery**.

USGS identifies CONUS NAIP as [public domain](https://www.usgs.gov/programs/national-geospatial-program/supporting-themes), supporting commercial display and digitization without an imagery subscription. This permission applies to the selected public NAIP sources, not Esri World Imagery/Maxar or every image exposed by a government endpoint. The ArcGIS identification basemap is separate and read-only; NAIP acquisition dates and resolution never describe an ArcGIS image.

Both public services use dynamic Web Mercator exports with the exact requested tile bounding box, **512 × 512 JPEG, quality 90**, RGB bands and bilinear interpolation. The MapLibre source declares `tileSize: 512` to match. Native source zoom is derived from validated local meter resolution and latitude; 0.6 m imagery around Houston uses source zoom 17. The camera permits 1.5 levels of enlargement for selection, capped at zoom 19, so that example stops at camera zoom 18.5. This does not create additional ground detail. Older saved 256 px descriptors retain the matching tile-size offset. The [imagery quality audit](imagery-quality.md) records the export-density, compression and excessive-overzoom diagnosis, ten public reference locations and newer 2024 NAIP observations.

`publicRoofImagery` gives the current USDA point-catalog lookup and raster-info request one shared **eight-second** budget. Catalog metadata must have a valid Texas raster, year and consistent acquisition date. Resolution is accepted only from recognized meter-based UTM systems with consistent pixel sizes; unidentified units remain unknown. A failed info lookup retains dated USDA imagery with a conservative native zoom and unknown resolution. If the current catalog fails, the USDA-only legacy catalog has a separate **four-second** deadline. Each response is bounded to 2 MB. Failed metadata can leave a permitted fallback with an unknown date rather than inventing one.

Exports use a latest-date mosaic rather than locking every viewport tile to the address-point raster. Recorded acquisition date, year and validated GSD therefore describe the **approximate address point only**. Other viewport tiles and a later rendering fallback can have different dates/resolutions. The UI must preserve that distinction and must not imply current imagery or resolvable shingle condition. Trees, shadows, acquisition quality and limited source resolution can still prevent reliable identification or tracing.

## Address location and live verification

`src/lib/authoritative-property-match.ts` first normalizes the complete submitted address and queries public Texas StratMap address points and HCAD parcels. A consistent exact address, active single-family parcel and unique primary building can produce a preselected green outline. The source IDs, parcel identifier and geometric reasons remain with the lead. Identification confidence is separate from roof-measurement confidence; surface area and pitch remain unmeasured until the customer confirms and selects a slope. Parcel area and living area never enter roof-area arithmetic. Source terms, conservative ranking rules and the 21-property investigation are documented in [property-matching-data.md](property-matching-data.md).

The [Census batch geocoder](https://geocoding.geo.census.gov/geocoder/Geocoding_Services_API.html) remains a fallback and accepts the complete property address in a single-row POST. Its interpolated street-range point can center the search but cannot automatically select a building. Customer confirmation of the actual building is always required, including when an authoritative match is suggested.

On 6 December 2026, a real Katy 77449 test address returned an exact Census address match. TxGIO returned no local candidates, while the integrated H-GAC fallback returned **87 valid nearby outlines in 3.89 seconds** at the default search radius. The then-current USGS path identified **13 September 2022, 0.6 m** NAIP and returned a nonempty locked-raster JPEG. These historical checks establish endpoint functionality and local availability for that implementation, not the current source's acquisition date or any selected roof's agreement with onsite measurements. The count and latency are single observations, not coverage or performance guarantees. The 7 December [quality audit](imagery-quality.md) documents newer permitted NAIP and the separate authenticated ten-location ArcGIS visual review; final deployed zoom-cap verification is recorded in [verification.md](verification.md).

On 7 December, the authorized Katy regression lookup through the replacement USDA path returned **13 October 2024** acquisition metadata and **0.6 m** local GSD. This verifies that point's newer source, not all surrounding viewport tiles or roof measurement accuracy. The ten public audit references likewise returned 2024 NAIP. These source checks are distinct from the authenticated ArcGIS visual review and do not establish ArcGIS source GSD or roof accuracy.

## Slope, accuracy and remaining work

Phase 1 calculates horizontal polygon area and applies the customer's confirmed slope category: flat 0/12, shallow 4/12, medium 7/12 or steep 10/12. The multiplier is `sqrt(1 + (rise / 12)^2)`. These are representative assumptions, not measurements of the roof's individual planes. A suggested medium category is a starting selection, not a lidar result. Each structure needs its own confirmed outline and slope; overlapping areas must not be counted twice.

No automatic lidar plane reconstruction is claimed by this public-outline adapter. The source data may originate from lidar, but a 2D outline, average height or coarse DEM is not a reconstructed roof. Spatially bounded 3DEP point retrieval, roof-plane fitting and comparison against independently verified measurements remain separate enhancements. There is no validated 5–10% accuracy claim or statistical confidence interval. Until held-out onsite/reference measurements establish accuracy, results are assumption-based preliminary estimates.

## Authorized preliminary pricing

On 6 December 2026, the site owner authorized the preliminary ranges below for online estimates: **$4.50–$8.50 per roof square foot for architectural asphalt shingles and $9–$17 for standing-seam metal**. These are planning ranges based on the published market references below, not a final onsite quote or a commitment to perform work at that price. The runtime reads this schedule only from server-only configuration; no rates are hardcoded as a fallback.

| Published source                                                                                      | Architectural asphalt shingles, installed per roof sq ft | Standing-seam metal, installed per roof sq ft |
| ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------- | --------------------------------------------- |
| [Houston New Roof, October 2026](https://houstonnewroof.com/blog/roof-replacement-cost-houston-2026/) | $4.50–$6.50                                              | $9–$14                                        |
| [Houston Strong Roofing, 2026 guide](https://houstonstrongroofing.com/roof-replacement-cost-houston/) | $4.50–$8.50                                              | $9–$17                                        |
| [3D Roofs, Houston guide updated July 2026](https://www.3droofs.com/roof-replacement-cost/houston-tx) | $6.25 Class 3; $7.25 Class 4                             | $16                                           |

The authorized ranges apply to roof surface area, not living area or lot size. An onsite inspection must establish the actual measurements, materials, scope and final price. Decking damage, tear-off layers, access, roof complexity, permits and regional/service availability can change the final quote. Supplier/report charges are business costs, not a customer payment step.

Installed market rates often already include material waste. The authorized preliminary schedule therefore uses zero additional waste rather than counting it twice. The software supports an explicit 0–30% allowance for pitched materials if a future approved rate basis requires one. Pitch is separate: a confirmed horizontal outline is multiplied by `sqrt(1 + (pitchRise / 12)^2)`. That model assumes a uniform slope within each structure and does not measure individual facets, overhangs or repairs. A visitor-supplied slope remains an assumption. A calculated uniform-slope estimate is not labeled high confidence.

The estimator rounds the low end down and high end up to the nearest $100. It requires a confirmed, reliably identified outline and an available slope before generating a price. The same lead retains its measurements, selections, assumptions and pricing version. A final scope and price still require professional inspection; submitting the form or viewing an estimate does not book one.

### Authorized server configuration

Set this JSON in `ROOF_ESTIMATE_PRICING_JSON` on the intended deployment to enable the preliminary schedule. A configuration example in this document does not itself change deployment settings.

```json
{
  "approved": true,
  "version": "houston-preliminary-2026-12-06",
  "currency": "USD",
  "materials": {
    "asphalt-shingles": {
      "lowPerSqFt": 4.5,
      "highPerSqFt": 8.5,
      "wastePercent": 0
    },
    "standing-seam-metal": {
      "lowPerSqFt": 9,
      "highPerSqFt": 17,
      "wastePercent": 0
    }
  }
}
```

Only a reviewed schedule with `approved: true` is accepted in server-only `ROOF_ESTIMATE_PRICING_JSON`. Missing, malformed, inverted or unapproved rates produce a saved manual-pricing request with no invented dollar amount. Never put the schedule's configuration credentials or geographic-service tokens in `NEXT_PUBLIC_` variables.

### Provisional flat-roof review

The owner requested a separate **$6–$12 per roof square foot installed** flat-roof range for review on 6 December 2026. Contractor approval is pending. The preview schedule adds the entry below without changing the authorized shingle or metal rates:

```json
"flat-roofing": {
  "lowPerSqFt": 6,
  "highPerSqFt": 12,
  "wastePercent": 0,
  "contractorApproved": false,
  "maxAreaSqFt": 10000
}
```

Unapproved flat pricing also requires server-only `ROOF_ESTIMATE_ALLOW_PROVISIONAL_FLAT=true` in a Vercel preview or explicit local test/development environment. That override never enables an unapproved flat rate in Vercel production. The production schedule has not been given a flat rate. Restored estimates are checked too: `pricingApproval` records whether a flat result was provisional or approved, and production withholds provisional or older unmarked cached prices until an approved recalculation. The stored measurements and audit remain intact. After contractor approval, an authorized operator can publish a separately reviewed schedule with `contractorApproved:true`; merely changing the preview flag is insufficient.

Flat roofing is independent of shingle and standing-seam materials. A 0/12 selected slope uses a 1.0 multiplier, so its estimated surface area equals its confirmed horizontal area. The all-inclusive flat rate requires zero added waste, labor or material charges. Standard single-structure flat roofs can receive the provisional preview range; mixed pitched/flat structures, multiple flat structures, more than 20 outline corners, areas above the configured ceiling, invalid geometry or missing approved configuration retain a professional-assessment fallback. The default 10,000 sq ft ceiling and corner limit are conservative screening rules, not measured accuracy thresholds or proof that every smaller roof is standard. Unusual systems, drainage, concealed damage and actual scope still require professional inspection. All selections, assumptions, measurements and results stay on the captured lead.

Pricing is presently managed through restricted server configuration. No employee dashboard existed to extend, and this pass does not claim to deliver a pricing dashboard or JobNimbus settings screen.

## Internal accuracy benchmarking

`npm run roofs:benchmark -- /path/to/verified-roofs.json --output .local/roof-benchmark.json` reads verified reference observations and produces aggregate JSON. CSV input is also supported. Existing output files are never overwritten; without `--output`, aggregate JSON is printed to stdout. `--help` describes the command. Input is limited to 10 MiB and 10,000 observations.

JSON input is an array of records with exactly these fields; CSV uses the same nine headers in any order:

```csv
propertyId,split,roofType,method,provider,region,complexity,estimatedAreaSqFt,verifiedAreaSqFt
```

Use opaque property IDs, not addresses, customer names or contact details. `split` is `calibration` or `validation`. Area units are square feet; verified area must be positive and finite. A zero estimate remains a 100% error, not a successful result silently dropped from the sample. Repeated observations for the same property/method/provider are rejected, and one property's reference area must agree across methods. A property cannot appear in both splits. No reference measurements, vendor reports or production benchmark rows are supplied with this utility.

The report keeps calibration and held-out validation separate. Within each split it reports overall observations and unique property counts, groups by method/provider/roof type/region/complexity/property size, and combined cohorts. Property-size cohorts use only verified area, with static square-foot ranges below 2,000; 2,000 to below 5,000; 5,000 to below 10,000; and 10,000 or more. Estimated area never determines a property's size cohort. Metrics include mean absolute percentage error (MAPE), median absolute percentage error, root mean squared error in square feet, maximum absolute percentage error, mean signed area error, mean signed percentage error, and percentages within inclusive 5%, 10% and 15% error thresholds. Positive signed error indicates overestimation. Overall metrics count observations; comparing methods on the same roofs does not create additional independent properties.

Empty inputs produce no accuracy statistics. Synthetic arithmetic fixtures exist only in automated tests. The utility has not been run against a representative set of independently verified Houston roofs, so it establishes no achieved area accuracy, statistical interval, geographic coverage or unrestricted-release approval. Tune assumptions on calibration properties, freeze the method, then evaluate a separate representative validation set covering roof forms, sizes and complexity before making accuracy claims.

## Phase 2: actual 3DEP availability and processing status

The [AWS 3DEP registry](https://registry.opendata.aws/usgs-lidar/) identifies the anonymous **`usgs-lidar-public` EPT bucket** as public access and US Government Public Domain. Its separate raw **`usgs-lidar` bucket is requester pays** and is not used. The [USGS 3DEP program](https://www.usgs.gov/3d-elevation-program) states that its products are available without use restrictions.

Read-only checks on 6 December 2026 confirmed that the Katy test neighborhood intersects [TX_Coastal_B1_2018 EPT metadata](https://usgs-lidar-public.s3.us-west-2.amazonaws.com/TX_Coastal_B1_2018/ept.json). Its declared horizontal CRS is EPSG:3857 and its point schema includes classification/return fields. The local hierarchy cell `11-714-456-1022` reports 41,356 points; an anonymous HEAD request to its [206,930-byte LAZ chunk](https://usgs-lidar-public.s3.us-west-2.amazonaws.com/TX_Coastal_B1_2018/ept-data/11-714-456-1022.laz) returned HTTP 200 with byte-range support. The hierarchy cell is roughly 95 m wide in the dataset projection. This demonstrates local point-cloud availability, not verified roof point density, classification quality, complete roof coverage or reconstructed roof planes. No LAZ point cloud was downloaded or fitted during this check.

The local Python interpreter is 3.14.4. PDAL and the inspected processing modules (NumPy, SciPy, Open3D, Shapely, PyProj, Laspy, Rasterio and FastAPI) are not installed. No container, processing service or paid infrastructure was provisioned. **Automatic lidar slope/plane reconstruction is not operational**; the public footprint-and-confirmed-slope path operates independently.

A reproducible bounded enhancement should:

1. Start from the customer's confirmed building polygon, not the interpolated street point. Cache the public EPT metadata and intersecting hierarchy pages from the fixed dataset URL above.
2. Transform a small buffered roof window to the EPT CRS and read only intersecting chunks using PDAL's documented [EPT reader `bounds` option](https://pdal.io/en/stable/stages/readers.ept.html). Cap the window, chunk count, download bytes, point count and processing time. Do not fetch the regional dataset or access requester-pays resources.
3. Confirm source vertical units/datum from authoritative acquisition metadata before combining horizontal distances and Z. Reproject horizontal coordinates to a suitable local metric CRS, such as UTM zone 15N around Katy, rather than measuring roof slope directly in Web Mercator.
4. Within the selected polygon, exclude ground, vegetation, noise and adjacent structures, then fit roof planes using PDAL/NumPy/SciPy and polygon tools. Record actual retained point density, plane residuals, vegetation gaps, reconstruction completeness and data age. A generic ground DEM is insufficient.
5. Sum independently reconstructed plane surfaces only when those checks support a result. Otherwise retain the confirmed-footprint method. Run queued CPU/memory-bounded processing outside Next.js serverless requests, cache by geometry/dataset/version, and evaluate held-out reference properties with the benchmarking utility before exposing inferred slopes or claiming accuracy.

These steps are an implementation plan, not a claim that the roof reconstruction pipeline has been run successfully.
