# Houston LiDAR source verification

Verified December 7, 2026. Use classified point clouds from **USGS `TX_Houston_B24`**, mirrored by TxGIO, for roof experiments. Keep the existing footprint and pitch engine available when coverage or confidence is insufficient. Public coverage and a good plane fit do not establish roofing measurement accuracy; production automation requires independent professional benchmarks.

## Collection and dates

The [USGS FY24 project listing](https://www.usgs.gov/3d-national-topography-model/fy24-3dep-data-collaboration-announcement-dca-selected-projects) identifies Houston Metro as QL1. The [H-GAC acquisition briefing](https://www.h-gac.com/getmedia/75f7e915-545d-4994-993a-643250e1d85b/NV5G_TX_Houston_B24_HGAC_Briefing_04032024v2_1) specifies eight pulses per square metre. Nominal pulse spacing is 0.35 m; pulse spacing is neither a raster pixel size nor a roof accuracy guarantee.

The TxGIO collection is **`200dbb23-2355-46b3-aad6-e75f2a3592eb`**, named Houston Galveston Area Lidar, with S3 key `usgs-2024-35cm-hgac`. Its catalog acquisition field is March 24, 2024, and publication field is November 17, 2026. The description gives January 31 through March 29, 2024, but this summary does not describe every work unit's full date range. Use the [exact TxGIO collection API endpoint](https://api.tnris.org/api/v1/collections/200dbb23-2355-46b3-aad6-e75f2a3592eb); unsupported list query filters can return unrelated collections.

USGS separates the project into `TX_Houston_1_B24` through `TX_Houston_4_B24`. [NOAA project metadata](https://www.fisheries.noaa.gov/inport/item/79717/full-list) records work unit acquisition periods of February 17 through March 29, 2024, for units 1 and 2; February 18, 2024, through January 31, 2025, for unit 3; and February 18 through March 24, 2024, for unit 4. Preserve the selected tile's source dates rather than assigning one date to all points. NOAA item 79717 distributes a ground DEM: it supplies corroborating project metadata here and is **not** a roof reconstruction input.

The [USGS metadata directory](https://prd-tnm.s3.amazonaws.com/index.html?prefix=StagedProducts/Elevation/metadata/TX_Houston_B24/) contains the individual NV5 work unit reports and spatial metadata. Unit 1 is described as work unit 300808 in the NOAA record, while its linked report filename contains 300804; do not silently resolve that discrepancy into a new identifier.

## Classification and licensing

The TxGIO catalog explicitly lists classes 1 unclassified, 2 ground, 3/4/5 vegetation, 6 building, 7 low noise, 9 water, 17 bridge decks, 18 high noise, and 20 ignored ground. This is not a guarantee that each tile populates those classes. An independent full scan of Wellsford tile `15RTP236305` found class 1: **8,858,193**, class 2: **5,826,787**, class 7: **1,089**, and class 18: **216**. It contains **no class 6 building points**. Roof returns may therefore remain unclassified, and the conservative class 6 roof pipeline correctly returns insufficient data for this tile. Classification counts are saved in ignored `.local/lidar/audit/wellsford-fulltile-classification.json`.

This is compatible with the [USGS 2024 Rev A specification](https://www.usgs.gov/media/files/lidar-base-specification-2024-rev-a): its minimum classification table does not require class 6. USGS lists building classification as an [additional data upgrade](https://www.usgs.gov/ngp-standards-and-specifications/lidar-base-specification-appendix-7-common-data-upgrades). QL1 therefore does not guarantee separately classified roofs.

Filter actual point classes and LAS flags, and retain classification and source provenance. A future method deriving roof candidates from class 1 would need explicit vegetation/height/plane controls and separate professional validation. It must not silently treat every unclassified point as a roof. Even where class 6 exists, it does not imply that every return is a usable roof plane.

The TxGIO collection license is **CC0 1.0**. [USGS National Map terms](https://www.usgs.gov/faqs/what-are-terms-uselicensing-map-services-and-data-national-map) identify downloaded data as free and public domain. The tile metadata requests credit, disclosure of modifications, and no implication of USGS endorsement. Use the requested attribution, “Map services and data available from U.S. Geological Survey, National Geospatial Program.” Cache the permitted public point data separately from Esri imagery and customer information.

## Verified Wellsford tile

The validated address coordinate for 21434 Wellsford Glen Dr, Katy, TX 77449 falls within **`15RTP236305`**, unit `TX_Houston_2_B24`. [The bounded TNM LPC query](https://tnmaccess.nationalmap.gov/api/v1/products?bbox=-95.727,29.855,-95.726,29.856&datasets=Lidar%20Point%20Cloud%20%28LPC%29&max=50&outputFormat=JSON) returns both this project and an older 2018 coastal project. Require the exact `TX_Houston_B24` project label; never present the 2018 data as a 2024 measurement.

- [Official tile metadata](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/LPC/Projects/TX_Houston_B24/TX_Houston_2_B24/metadata/USGS_LPC_TX_Houston_B24_15RTP236305.xml): acquisition February 18 through March 29, 2024; publication April 15, 2026.
- [Individual TxGIO LAZ tile](https://tnris-data-warehouse.s3.us-east-1.amazonaws.com/LCD/collection/usgs-2024-35cm-hgac/items/lpc/usgs-2024-35cm-hgac_15RTP236305.laz): **90,068,766 bytes**, **14,686,285 points**, LAS 1.4, compressed point format 6, 0.01 m XYZ storage scales. One download took 3.96 seconds in this environment; this is a single observation, not a service guarantee.
- The embedded projection EVLR confirms **NAD83(2011) / UTM zone 15N, EPSG:6344**, with **NAVD88 height using GEOID18, EPSG:5703**. XYZ units are metres. Tile bounds are X 236000 through 236999.99 and Y 3305000 through 3305999.99. Transform WGS84 geometry before clipping; do not interpret coordinates or slopes as feet.
- File creation day 175 of 2025 records processing, not acquisition. SHA-256: `82ea8e574e0123cf42a6a0bb1dd91502e28a183f4d4cab910d31b646826433f3`.

The binary is retained only under ignored `.local/lidar/audit/`. The downloaded tile has an ordinary LASzip VLR and a projection EVLR, **not COPC**. HTTP byte ranges work, but that alone does not make compressed point retrieval spatially selective.

## Regional availability checks

These are small coordinate coverage checks, not verified roof benchmarks or precise property matches. TNM records and a 375-byte LAS header range were checked for each. All use LAS 1.4 point format 6 and the same individual TxGIO URL pattern as the Wellsford tile.

| Area and approximate coordinate  | Tile          | Unit |  Tile bytes | TNM publication  |
| -------------------------------- | ------------- | ---- | ----------: | ---------------- |
| Houston, −95.3698, 29.7604       | `15RTN270294` | 3    |  75,933,725 | April 28, 2026   |
| Cypress, −95.6972, 29.9691       | `15RTP239318` | 2    |  74,626,388 | April 15, 2026   |
| Sugar Land, −95.6349, 29.6197    | `15RTN244279` | 2    |  75,239,344 | April 15, 2026   |
| The Woodlands, −95.4613, 30.1658 | `15RTP262339` | 1    | 101,514,558 | January 29, 2026 |

The Houston tile metadata extends acquisition to January 31, 2025. The other three tile XML records give February 18 through March 29, 2024. Exact query responses, XML and HTTP metadata are retained in ignored `.local/lidar/audit/`. The public TxGIO `Lidar_Index_Public` layer returned no 2024 feature at Wellsford despite the verified tile, so it cannot be the only coverage detector.

## Retrieval and library choices

Query TNM using the validated footprint's bounded geographic extent, collect every intersecting `TX_Houston_B24` tile, validate the tile IDs and trusted hosts, and fetch only the required tiles within explicit byte, tile-count and time limits. Decode ordinary LAZ in chunks, immediately clip to the validated parcel/footprint, and cache tiles or small derived clips with source and algorithm versions. Do not download the metro collection. TxGIO's quarter-quadrangle LPC ZIP for Addicks NW is 4,472,109,064 bytes; use the individual raw tile instead.

[PDAL COPC](https://pdal.io/en/stable/stages/readers.copc.html) and [EPT](https://pdal.io/en/stable/stages/readers.ept.html) readers support spatial bounds and polygons. [laspy CopcReader](https://laspy.readthedocs.io/en/latest/api/laspy.copc.html) supports HTTP spatial reads with `requests` and `lazrs`, but rejects ordinary LAS/LAZ; [laspy chunked reading](https://laspy.readthedocs.io/en/latest/basic.html#chunked-reading) supports bounded-memory decoding of the present source. A locally generated COPC cache could reduce repeat spatial reads without changing source geometry.

The [AWS dataset registry](https://registry.opendata.aws/usgs-lidar/) distinguishes free public EPT from the original raw LAZ requester-pays bucket. A complete `TX_` prefix listing in `usgs-lidar-public` on the verification date contained 49 project prefixes and no Houston B24 project. A future EPT mirror may appear, but availability is not established now. Do not require AWS requester-pays credentials or billing. The USGS Rockyweb raw URL returned HTTP 429 during this audit; the verified free TxGIO mirror returned HTTP 206 and the complete tile successfully.

PDAL is [BSD licensed](https://pdal.io/en/stable/copyright.html), laspy uses a [BSD license](https://github.com/laspy/laspy/blob/master/LICENSE.txt), NumPy uses a [BSD license](https://numpy.org/doc/stable/license.html), and Open3D uses [MIT](https://github.com/isl-org/Open3D/blob/main/LICENSE). None requires a measurement subscription. PDAL adds native deployment dependencies; laspy, lazrs, NumPy and projection/geometry libraries provide a smaller initial worker. Open3D offers [RANSAC and planar patch detection](https://www.open3d.org/docs/release/tutorial/geometry/pointcloud.html#Plane-segmentation); reproducible roof segmentation still requires controlled sampling/seeding, stable preprocessing, geometric support checks and independent benchmarks. Runtime, storage and egress consumption still need bounds even when the data and software are free.
