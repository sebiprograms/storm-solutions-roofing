# Roof quote implementation report

Reviewed 6 December 2026. Work is isolated on `feat/roofing-estimator` and draft pull request [#2](https://github.com/sebiprograms/storm-solutions-roofing/pull/2). The [stable owner preview](https://storm-solutions-roofing-estimator-sebiprograms.vercel.app/) retains Vercel authentication. The existing main website and DNS have not been replaced.

## Operational scope

The quote drawer saves name, email, phone, property address and consent in the existing centralized Supabase lead service before property lookup. The same lead and private session retain map selections, edited boundaries, slope assumptions, material, areas, price range, source metadata and completion or follow-up state. Existing website inquiries use the same storage and delivery infrastructure. Closing the drawer or a public-data failure does not discard the saved contact record.

The map uses MapLibre and Terra Draw, loaded only when needed. Customers select a real nearby building outline or trace their roof over permitted aerial imagery. The map provides green selected outlines, roof labels, zoom, reset, vertex adjustment and additional structures. There is no automatic selection of the nearest building to a Census street-range point. A customer must confirm the outline before requesting a price.

The optional Google Maps JavaScript visual adapter now provides overhead satellite identification with immutable independent polygons. Its restricted key is obtained through a post-capture session-protected endpoint; one SDK loader and a persistent map instance avoid reconstructing Google maps on input changes, results or drawer reopening. It has no drawing, vertex editing, Google geocoding, image extraction or Google-derived measurement path. Missing configuration preserves MapLibre. Direct editor switching is disabled without applicable Google permission; failures after an initialized Google view use inspection follow-up unless that permission exists. No live Google key is configured, so clarity, alignment, maximum useful zoom and Google load timing remain unverified. Public legal notices, Cloud setup, costs and release constraints are documented in [google-maps.md](google-maps.md).

The main choices are Flat, Shallow, Medium (Suggested), and Steep. Medium is an explicit starting assumption, not an inferred measurement. Pitched roofs retain the existing shingle or standing-seam material choice; Flat uses its own roofing system. Extra outline controls are behind an adjustment control. Customers can request an inspection at any point.

## Functional external data

| Data                    | Operational source                                      | Evidence and limits                                                                                                                                  |
| ----------------------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Address location        | U.S. Census batch geocoder                              | A real Katy 77449 regression address matched. The returned point is interpolated along a street range.                                               |
| Building outlines       | TxGIO CC0 footprints, with H-GAC/Harris County fallback | The regression location had no TxGIO outlines; the fallback returned 87 valid candidates. H-GAC and Esri acknowledgment is preserved.                |
| Aerial imagery          | Official USGS NAIP Plus, filtered to USDA               | The location resolved to USDA imagery acquired 13 September 2022 at 0.6 m. Export is locked to the validated raster. Unknown metadata stays unknown. |
| Elevation investigation | Anonymous public USGS 3DEP EPT metadata                 | Local coverage and a bounded chunk's availability were checked. Point processing and roof reconstruction are not operational.                        |

Requests use fixed public endpoints and bounded coordinates, timeouts, response sizes and geometry limits. Names, phone numbers and email addresses are never sent to geographic providers. Image requests expose the viewport to the imagery service. Source rights, exact endpoints, attribution and acquisition limitations are documented in [roof-data.md](roof-data.md).

The implemented Houston-area sources prioritize the requested region; they do not establish complete coverage of every Greater Houston address. Harris County fallback coverage does not include every surrounding county. Missing outlines allow tracing; missing usable imagery or ambiguous identification require inspection. There is no new automatic business-service-area claim or county-wide coverage guarantee.

## Operational measurement and pricing

Phase 1 is functional independently of LiDAR. Horizontal area is calculated from a closed, validated latitude/longitude polygon using a local metric projection and converted to square feet. Surface area is then calculated separately for each structure:

`surface area = horizontal area × sqrt(1 + (rise / 12)²)`

The representative rises are 0, 4, 7 and 10. Flat uses 1.0. Each roof has its own slope. Up to six structures can be retained; duplicates, crossing rings, out-of-bounds vertices and overlapping areas are rejected. Client-supplied area or price fields are not trusted. No overhang allowance is silently added to an outline with unknown wall/roof provenance; customers confirm the visible roof edges instead.

The server-only versioned installed schedule retains the approved **$4.50–$8.50/sq ft shingles** and **$9–$17/sq ft standing-seam metal** ranges. Totals round outward to $100. These rates include the installation allowance with no additional waste, labor or disposal charge. A future approved pitched-material schedule can explicitly change the allowance; the current one is zero.

Flat roofing has a separate **$6–$12/sq ft installed** provisional review range with zero added waste. Contractor approval is pending. An explicit preview/local flag permits review; production refuses an unapproved flat rate even if that flag is set. Restored quotes also pass the current approval gate: a provisional or legacy flat price cannot reappear in production through session resume. The saved audit and geometry remain intact until an approved recalculation. The production configuration remains unchanged. Complex/mixed flat roofs, multiple flat structures, more than 20 outline corners, areas exceeding the configured ceiling (initially 10,000 sq ft), invalid geometry and unavailable rates retain the inspection fallback. These are screening rules, not accuracy validation. Unusual systems and drainage still need professional assessment.

All outputs are preliminary replacement estimates subject to inspection. The feature does not calculate repair scope or promise that an inspection appointment is booked. Phase 1 does not infer individual roof planes, actual pitch, decking condition, tear-off layers or drainage from imagery. Flat material, rate approval, thresholds and version are configuration fields suitable for a future authorized administration interface; no employee dashboard existed and none is claimed in this pass.

## Accuracy and benchmarking

No independently verified roof area dataset was supplied. There is no established percentage-accuracy result, high-confidence LiDAR result or calibrated statistical uncertainty interval. The 5–10% target in the brief remains a target. Arithmetic and geometry tests validate calculations; a real public-data lookup validates availability, not agreement with an onsite survey.

`npm run roofs:benchmark -- <verified.json-or-csv> --output <new-report.json>` compares pseudonymous reference observations using MAPE, median percentage error, RMSE, maximum error, signed bias and percentages within 5%, 10% and 15%. Reports separate calibration from held-out validation and group by method, source, region, roof type, size and complexity. Duplicate observations, inconsistent reference areas and properties shared across both splits are rejected. No fabricated production benchmark rows or vendor reports are included. See [benchmark usage](roof-data.md#internal-accuracy-benchmarking).

## Persistence, delivery and operations

The existing **freequotes** Supabase project holds the private lead schema. Runtime access uses a restricted role, pooled verified TLS, row-level security and opaque expiring estimator sessions. Requests enforce origin checks, body limits, schema validation, idempotency and durable rate limits. Geographic responses and customer labels are treated as untrusted input. The map worker is served from the installed pinned package; no geographic API key is needed.

The authenticated five-minute Supabase worker retries the durable delivery outbox and expires inactive sessions. CRM and business notification destinations remain unconfigured because JobNimbus setup is not final. Events are retained as `awaiting_configuration`; this is not a claim that JobNimbus or staff received a notification. The protected management API supports authorized lead review/export and follow-up updates, with audited operations. Staff login, a visual pricing dashboard, JobNimbus's final adapter and retention policy approval remain operational work. See [delivery configuration](lead-delivery.md).

A Postgres JSON wire-encoding fix prevents structured values from being stored as JSON strings. A reviewed, idempotent data-only repair decodes existing values only when the expected object/array type is recovered; SQL null, JSON null and unrelated scalar/malformed values are preserved.

## Performance and verification

The hosted browser observed **0.67 seconds to save the lead, 10.93 seconds for real public-property lookup, 0.41 seconds for a mobile session read, 0.84 seconds for the confirmed shingle calculation and 0.81 seconds for the Flat calculation**. A recovered, hydrated reload session read took 0.37 seconds. These timings include the authorized preview-access proxy and network, not only server computation. The isolated real-data footprint check returned 87 candidates in **3.89 seconds**. A separate metadata-plus-locked-imagery check took **12.88 seconds**, including a roughly 9.57-second imagery catalog lookup. These are single observations, not latency guarantees. Census and public services can be slow or unavailable. Footprint requests time out after eight seconds per source; imagery metadata after twelve seconds. A failed metadata request can retain permitted imagery with an unknown date. The application deduplicates an active lookup and retains completed lookup results on the lead; it does not yet implement a shared cross-customer spatial cache.

The full local suite passed before hosted review: TypeScript, ESLint, **96 unit/API tests passed with one explicitly optional credentialed test skipped**, a production build and **40 browser checks**. Formatting and deployment input checks passed. The map interaction browser fixture is clearly synthetic; real-source hosted verification is recorded separately in [verification.md](verification.md). A prior isolated real Postgres wire-protocol probe passed; the optional probe is not silently represented as a default-suite pass.

## Costs and configuration

No paid measurement provider, mandatory measurement subscription, per-property report purchase, LLM request or AI token consumption was added. The optional Google visual provider requires an authorized billing-enabled account and can incur Dynamic Maps charges; it remains unconfigured and no live Google map has been requested during implementation. Existing Vercel and Supabase resources are reused; no additional paid infrastructure was provisioned. Their existing plan quotas and resource usage still apply. Public source availability has no application SLA.

Required server settings remain the database URL/CA, independent session-administration/job/rate-limit secrets, intended site origin and approved pricing JSON. Optional CRM and notification credentials are pending. `ROOF_PUBLIC_DATA_ENABLED=false` preserves lead capture while disabling external lookup. `ROOF_ESTIMATE_ALLOW_PROVISIONAL_FLAT` is a restricted review override, not production approval. All environment fields are described in [.env.example](../.env.example). No secrets are committed, sent to the browser or included in deployment inputs.

## Release decision and remaining work

The implementation is suitable for controlled owner/contractor preview. Unrestricted public estimates should wait for representative held-out Houston roof measurements, contractor review of assumptions and rate applicability, business delivery configuration and the operational checks in [launch.md](launch.md). Unapproved flat pricing must remain disabled in production.

Automatic LiDAR slope detection, roof-plane reconstruction, a dedicated bounded processing service, cross-customer spatial caching, employee dashboard and expanded coverage are not delivered. Public 3DEP availability was investigated, but no Docker backend or paid host was provisioned. These limitations do not prevent the operational confirmed-outline estimator from running.
