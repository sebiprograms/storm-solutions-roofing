# Verification and implementation report

Verified locally on 1 December 2026 (America/Chicago). This report records actual checks and observed limits, not a claim of field performance or a production launch.

## Delivered experience

The visual direction treats a roof as architecture: large condensed typography, chalk and graphite, a restrained violet brand accent, architectural photography and contrasting editorial scales. The homepage moves through the opening, brand introduction, interactive services, roof assembly, material gallery, storm guidance, process and contact invitation.

Implemented pages: home, services overview, standing seam metal, asphalt shingles, inspections/storm damage, maintenance/repairs, about, contact and privacy. A custom 404, sitemap, robots, social sharing image, canonical metadata, business structured data and seven legacy redirects are included. No fabricated company portfolio or credentials are used.

Next.js App Router, React, TypeScript and custom CSS provide the application. Fonts and images are self-hosted. Server-rendered pages limit client JavaScript to the service index, roof assembly, navigation disclosure and inquiry form. No heavy animation or 3D dependency is used.

## Signature interaction and refinement

The roof assembly separates into surface, weather barrier and deck as desktop visitors scroll. Selecting a layer takes control from the scroll animation and explains that layer in plain language. A direct open/close control and keyboard/touch layer buttons provide the lightweight alternative. Reduced-motion and older-browser visitors keep manual access.

Desktop and mobile browser captures informed more than two refinement passes:

1. Established the cinematic opening and adjusted responsive type scale and photographic crops before expanding the site.
2. Increased body copy to readable sizes, tightened the mobile assembly composition, improved image labels and strengthened control contrast after an axe finding.
3. Added a close material photograph to vary visual scale, refined the editorial gallery and contact composition, and replaced cramped tablet navigation with the tested disclosure.
4. Improved LCP image priority and mobile rendering, eliminated unnecessary source upscaling, added responsive image sizes and deferred the inactive service photo until requested. Its predecessor remains visible while the replacement loads.

A final engineering review also fixed strict loopback-origin handling in development, skip-link clipping, accessible brand spacing, Next scroll restoration and the JavaScript-disabled form path.

## Checks

| Check                          | Result                                                                                                                      |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| TypeScript                     | Pass                                                                                                                        |
| ESLint                         | Pass                                                                                                                        |
| Production build               | Pass; nine content routes plus metadata/API/404 routes generated                                                            |
| API/handler tests              | 16 pass                                                                                                                     |
| Chromium browser tests         | 18 pass                                                                                                                     |
| axe WCAG 2 A/AA + 2.1 AA rules | No violations across all nine content pages at 390px                                                                        |
| Responsive layout              | No horizontal overflow at 375, 390, 430, 768, 1024, 1440 and 1920px                                                         |
| Mobile/tablet disclosure       | Navigation, close-after-link and Escape tested at 390 and 768px                                                             |
| Service interaction            | Deferred image loading, service selection, matching detail link and FAQ tested                                              |
| Motion                         | Actual scroll separation and manual takeover tested; keyboard/reduced-motion controls tested                                |
| Inquiry flow                   | Preselection, native validation, real API/local file write, truthful unsent confirmation, errors and preserved input tested |
| No JavaScript                  | Core content and phone/email alternatives visible; online form hidden to avoid an unsupported native submission             |
| Metadata/migration             | Canonical, sitemap, preview robots, seven 308 redirects and custom 404 tested                                               |
| Dependency audit               | Zero known vulnerabilities in the installed dependency set                                                                  |

API coverage includes malformed/oversized requests, consent and field errors, honeypot/timing checks, origin rejection, bounded rate limits, production configuration failure, webhook failure/timeout/success and production refusal of local capture. The browser local-capture test uses synthetic details and removes its file. No third-party inquiry or email was sent.

Automated accessibility checks supplement manual visual and keyboard inspection. They do not establish full accessibility conformance. Chromium was tested; physical devices, VoiceOver/NVDA and full WebKit/Firefox coverage remain external verification opportunities.

## Performance measurements

Lighthouse 13.6.0 audited the local production server. Mobile uses simulated throttling: 150ms RTT, 1,638.4 Kbps throughput and 4× CPU slowdown at a 412 × 823 viewport. Desktop uses the desktop preset. These are lab snapshots; local image cache and host scheduling can affect results.

The first mobile run scored 68 with LCP 2.958s, CLS 0 and TBT 1,781ms. After image priority and mobile-motion changes it scored 95 with LCP 2.828s, CLS 0 and TBT 68ms. The initial long task was unattributed in the report; its exact cause was not established. The application interaction bundle did not exceed the audit's 50ms bootup reporting threshold. A final run after deferring the unused service image is recorded below.

| Latest production lab result         | Mobile | Desktop |
| ------------------------------------ | -----: | ------: |
| Performance score                    |     96 |     100 |
| Accessibility score                  |    100 |     100 |
| Best practices score                 |    100 |     100 |
| SEO score (preview indexing blocked) |     69 |      69 |
| LCP                                  | 2.706s |  0.607s |
| CLS                                  |      0 |       0 |
| TBT                                  |   56ms |     0ms |
| FCP                                  | 0.796s |  0.214s |
| Speed Index                          | 0.796s |  0.278s |

The final mobile initial load makes no inactive shingle-image request, saving another 58.4KB compared with the preceding pass (328,450 versus 386,859 bytes; 18 versus 20 requests). Neither final audit recorded a raw main-thread task over 50ms. Mobile simulated LCP remains **206ms above the 2.5-second target**; this is an outstanding performance margin to verify under real hosting conditions, not a passing claim. CLS meets the stated target. No further low-risk image improvement was indicated for LCP; the remaining audit opportunity concerns framework JavaScript.

Full local reports and traces were retained outside the repository as `/tmp/storm-research/lighthouse-mobile-final.json` and `/tmp/storm-research/lighthouse-desktop-final.json` (plus the baseline/refined runs). Raw generated audit bundles are not committed. The final snapshots below are the documentation artifacts.

Real-user INP has not been measured. TBT is a lab responsiveness indicator and must not be reported as INP. Field Core Web Vitals require the production site and representative traffic. Preview SEO is deliberately reduced by `noindex` and robots disallow; enable indexing only for an authorized production build.

## Screenshots

Captured from the actual production render, then stored as compact WebP documentation images:

- [Desktop opening](screenshots/home-desktop.webp)
- [Mobile opening](screenshots/home-mobile.webp)
- [Photographic service index](screenshots/service-explorer.webp)
- [Mobile roof assembly, opened](screenshots/roof-system-mobile.webp)
- [Desktop contact page](screenshots/contact-desktop.webp)

## Outstanding launch dependencies

Production delivery credentials, a durable business inbox/notification receiver, a shared perimeter limiter where multiple instances are used, final business branding approval, actual service-area confirmation and operational privacy details are still required. See [launch and migration](launch.md) and [lead delivery](lead-delivery.md). Authentic company project imagery needs documented permission before it can replace the clearly labelled editorial studies.

The existing live site and DNS remain unchanged. Search indexing is off by default. The code never claims an appointment is booked or an inquiry delivered when the integration is unavailable.

## Second creative refinement — 4 December 2026

This pass retains the App Router architecture, local fonts, service accordion, explorable roof assembly, native scroll choreography, navigation and inquiry pipeline. It replaces the repeated architectural slogans with direct roofing information and brings the homepage to seven purposeful sections: hero, introduction, services, combined materials/assembly, storm assessments, process and contact.

The original site and both design references were inspected again in Chromium. [Santalarch](https://santalarch.com/) informed alignment, negative space and contrast in scale; [Motive](https://motiveone.com/) informed photographic emphasis and accessible commercial actions. Neither reference's text, project imagery or layout was copied. The refined site keeps its condensed display typography, violet accent, material compositions and motion while reducing their dominance.

### Measured visual changes

Measurements use rendered `main.innerText` at 1440 × 1000, with default accordion/FAQ states. They count visible headings, controls and supporting text rather than hidden FAQ answers or metadata; counts vary slightly across mobile line breaks. Footer copy is excluded from these word counts.

| Page                      | Before words | After words | Reduction |
| ------------------------- | -----------: | ----------: | --------: |
| Home                      |          484 |         265 |       45% |
| About                     |          177 |         118 |       33% |
| Contact                   |          174 |         119 |       32% |
| Services overview         |          159 |          75 |       53% |
| Standing seam metal       |          232 |         139 |       40% |
| Asphalt shingles          |          228 |         140 |       39% |
| Inspections/storm damage  |          244 |         153 |       37% |
| Maintenance/repairs       |          226 |         140 |       38% |
| Combined commercial pages |        1,924 |       1,149 |       40% |

Technical material guidance, FAQs, consent, privacy disclosures and SEO metadata remain. Privacy body text is unchanged; its decorative opening headings were replaced with direct titles.

At 1440px, the hero headline changed from 204px to 119px. At 1920px it is capped at 144px; at 390px it is 68px. The homepage changed from approximately 7,921px to 5,291px tall at 1440 × 1000, with the footer reduced from 631px to 295px. Mobile remains independently composed, with the primary CTA inside the initial viewport.

Three new generated editorial images add residential, craft and weather contexts. The previous metal roof photograph appears once in the homepage materials composition. Each service selection now shows a distinct appropriate image, loading new photos only after selection and retaining the previous image until its replacement loads. A shared footer disclosure identifies the photographs as AI-generated editorial imagery rather than company projects; alt text and `docs/assets.md` retain provenance. No new company credentials, service boundaries, testimonials or completed-work claims were added.

### Visual review

Before screenshots and both refinement passes cover all nine content routes at 1440px, 1920px, 768px and 390px. The first pass recomposed the homepage, paired the material photographs with the assembly, simplified interior pages and replaced the oversized footer. The second pass tightened the contact heading, removed residual hero annotations, corrected mobile text spacing, added breathing room in About copy, stacked its photograph at tablet width and prevented compact CTA buttons from wrapping.

Browser captures and temporary audit data remain outside Git at `/tmp/storm-refinement/`: `before/`, `pass-one/`, `pass-two/` and `final/`. The final directory contains 36 full-page production-build captures plus four hero viewport captures and rendered measurements. These are local review artifacts and are not production assets or published company work.

### Engineering verification

`npm run check` passes TypeScript, ESLint and all 16 inquiry handler tests. `npm run build` passes. All 18 Chromium end-to-end tests pass, including:

- All nine routes at 1440px, 1920px, 768px and 390px without horizontal overflow; additional homepage widths of 375px, 430px and 1024px.
- No axe WCAG 2 A/AA or 2.1 AA violations across the nine content pages at 390px.
- Primary hero CTA entirely inside the initial viewport at every tested homepage width.
- All four distinct service images, deferred requests, loaded-image reuse and retaining the shingle photograph during a deliberately delayed storm-image request.
- Desktop scroll separation and manual takeover of the roof layers, plus reduced-motion and keyboard controls.
- Mobile/tablet navigation, skip link, service links and FAQs.
- Service preselection, native form validation, real local capture with a truthful unsent confirmation, retryable delivery errors with preserved input, consent and direct contact with JavaScript disabled.
- Canonical metadata, seven legacy redirects, sitemap, preview robots and custom 404.

A final stylesheet cleanup removed 632 lines of unused rules and overridden declarations. All 40 before/after computed-style and layout snapshots are identical, including normal-motion open/closed roof states. TypeScript, ESLint, inquiry tests, formatting and the production build were checked again after cleanup. The About photograph loads eagerly and uses a full-width image size at tablet widths; the 1200 × 630 social preview now matches the refined hero.

The final production server was inspected across all nine routes at all four requested viewport widths: 36 successful responses, one H1 per route, no horizontal overflow, no broken images and no browser console or JavaScript errors. Final screenshots were visually reviewed for hero scale, photography and contact layout. Local preview servers were stopped after verification.

Synthetic local lead captures are removed by the test. No inquiry was sent to the business. The live website, DNS, production delivery configuration and indexing state were not changed. Production activation remains subject to the existing launch checklist. These checks cover Chromium and automated accessibility; they do not establish physical-device, assistive-technology or cross-browser conformance.

## Lead capture and estimator — 6 December 2026

The estimator feature is isolated on `feat/roofing-estimator`, with a [hosted preview](https://storm-solutions-roofing-nk6mg83dg-sebiprograms-projects.vercel.app/). It adds a persistent green quote entry, mandatory contact capture before lookup, resumable server sessions and a shared persistent lead service for the existing inquiry form. No change was promoted to the main site or its DNS.

- `npm run check`: TypeScript, ESLint and all 54 unit/integration tests pass.
- `npm run build`: passes without warnings. Twenty trace manifests were audited; no local databases, environment files, Git metadata or Vercel credentials were included.
- `npm run test:e2e`: clean full run, 39/39 passing. Coverage includes native-dialog focus and accessibility, invalid submissions, saved-lead-before-lookup ordering, session resume, duplicate protection, manual fallback, route navigation and existing layouts. Completed-estimate UI presentation uses an explicit browser fixture; separate deterministic backend tests verify the actual calculations and persistence.
- Hosted API verification saved a synthetic lead in **freequotes** before lookup, rejected unauthorized measurement requests and invalid capture, resumed the same lead, reused the original ID on retry and retained unavailable property data for manual assessment. The synthetic lead and its dependent records were then removed. No business notification was sent.
- The hosted database uses a dedicated restricted runtime login through Supabase's transaction pooler, with verified TLS and the official CA. Browser roles cannot use the private lead schema; neither browser nor application roles can read Vault or execute the private scheduler function.
- Supabase Cron invokes the protected worker every five minutes through synchronous HTTP `HEAD`. Direct invocation returned HTTP 200, and the scheduled run at **13:30 CST on 6 December 2026** succeeded. Authentication headers are read privately from Vault and are not stored in a network request queue.
- The Vercel deployment input audit excluded all `.local`, environment, provider-cache and browser-output files before uploading. The final upload contains only application/source assets and supporting project files.

The user authorized preliminary installed ranges for shingles and standing-seam metal; the versioned server configuration was enabled. That earlier preview lacked a measurement source and therefore offered manual assessment. The public-data implementation below supersedes that dependency. JobNimbus setup and business notification endpoints remain pending; the durable outbox retains those updates for later configuration. See [roof data](roof-data.md) and [lead delivery](lead-delivery.md).

## Public-data quote engine — 6 December 2026

The [current protected owner preview](https://storm-solutions-roofing-f8yns62l2-sebiprograms-projects.vercel.app/) runs code through `e751024` on `feat/roofing-estimator`. It uses Census geocoding, fixed public TxGIO/H-GAC footprint queries, USDA-filtered USGS aerial imagery and customer-confirmed geometry with Flat/Shallow/Medium/Steep slope assumptions. No paid measurement provider, LLM request or new paid infrastructure is used. Main and DNS are unchanged.

- `npm run check`: TypeScript and ESLint passed; **96 unit/API tests passed, one optional credentialed wire-protocol probe skipped, zero failed**. A separate real hosted wire-protocol probe passed earlier and its temporary role was removed. New regressions cover independent flat pricing, unchanged pitched rates, production approval on both fresh and restored estimates, mixed/complex fallback, real local PostgreSQL persistence, overlap prevention and verified-area benchmark cohorts.
- `npm run build`: passed with the self-hosted MapLibre worker regenerated from the exact pinned package. Final trace audit found **5,040 file references with no private environment, local database, provider cache or Vercel/Git credential path**.
- `npm run test:e2e`: **40/40 passed** in a clean full run, including mobile controls, four slope SVG/radio choices, automatic Flat material, confirmation reset, actual durable local lead/session tests, roof editing and legacy site behavior. The aerial interaction fixture is explicitly mocked; it is separate from real-source hosted checks. The last server-only approval change has a dedicated real-database regression and does not alter the browser UI.
- `npm run format:check` and `git diff --check`: passed. The final deployment input audit found **152 files, approximately 11.6 MB and zero forbidden files**. Generated map workers are rebuilt remotely rather than uploading local output.
- The reviewed `db/002_jsonb_encoding.sql` repair was applied to **freequotes** after deploying the corrected codec. A metadata-only check confirmed existing address/property JSONB are objects; the original user lead was preserved. Security advisors reported no issues.
- The authenticated Supabase worker was pointed at this preview in Vault and a database-to-worker invocation returned **HTTP 200**. The five-minute schedule remains active. CRM and notification jobs remain durable and awaiting configuration.

The public-source regression location returned **87 real nearby outlines** and metadata-backed **13 September 2022 USDA imagery at 0.6 m**. Desktop and touch/mobile screenshots show actual textured aerial imagery, the selected green roof outline and Main Roof label. A synthetic shingle estimate was verified in hosted PostgreSQL on the same saved lead, with structured JSON and no fabricated source data. Selection of a candidate in this integration test is not proof that it belongs to the supplied address and is not an accuracy benchmark.

The hosted continuation verified an actual reload/session read and a completed Flat estimate on that same lead. A 2,950 sq ft selected candidate retained identical horizontal/surface area, 0/12 slope, zero additional waste, the separate $6–$12 installed range and `pricingApproval:provisional`. PostgreSQL verification confirmed the saved contact/property/estimate objects, material, measurements, prices, one synthetic lead and durable completion events. No business delivery destination was configured.

The first hosted automation clicked immediately after `DOMContentLoaded` and missed the resume request; it was recorded as failed rather than called a pass. A separate bounded continuation reused the original idempotency UUID to recover the same lead, waited for the actual React click handler, then verified reload GET/session HTTP 200 and the Flat calculation with zero console/runtime errors. The original failure and recovery evidence remain separate ignored private artifacts. This recovery did not create another lead and is not presented as an uninterrupted first-run test.

After verification, a guarded transaction removed only the synthetic lead and its dependent sessions, submission key, events and outbox jobs. The query confirmed zero remaining rows for that test ID. The original user lead was preserved. Screenshots and private evidence remain ignored locally; no business notification was sent.

Flat roofing is separately configured at **$6–$12 installed per sq ft for preview review only**, with a 1.0 area multiplier and zero additional waste. The shingle and metal rates are unchanged. Production configuration has not received a flat rate or provisional override; code also refuses restored unapproved flat prices. Contractor approval and held-out roof measurements remain required before unrestricted public release. See the [implementation report](quote-system.md).

## Optional Google satellite identification — 6 December 2026

The Google adapter and authenticated configuration route are implemented on the existing feature branch. The [stable preview](https://storm-solutions-roofing-estimator-sebiprograms.vercel.app/) is the exact hostname to restrict in the Google browser key. Main and DNS remain unchanged. Google is currently unconfigured, so this preview retains the independent public-imagery estimator; no live Google image quality or cost result is claimed.

- `npm run check`: TypeScript and ESLint pass; **102 unit/API tests pass, one optional credentialed probe is skipped, zero fail**. New real-PGlite tests cover map configuration access after durable capture, expired/invalid sessions, origin checks, body rejection, private/no-store responses, key validation and shared rate limits.
- `npm run build`: passes. The verified estimator snapshot is `53a8384`; a clean separate checkout excluded concurrent navigation/service work in the shared workspace. Browser checks used a temporary test-origin substitution to port 3181, restored before deployment. No application logic was changed for that substitution.
- `npm run test:e2e`: **48/48 pass** in the isolated full run, including the existing 40 checks and eight new Google API-contract checks. These use an explicitly labeled SDK fixture with no Google imagery or billing. They establish immutable polygon selection, address presentation, overhead map options, mobile state preservation in an explicitly licensed editor fixture, no pre-capture SDK initialization, one constructor across input/result/close/reopen, and separate pre/post-construction failure handling. The first focused run caught and corrected a constructor duplication on reopen; the retained-map regression awaits actual session revalidation before counting constructors.
- Deployment-input audit: **161 files, 11,715,341 bytes, zero forbidden files**. Build tracing inspected **5,486 references with zero private-path matches**. Environment files, local lead data, browser artifacts and credentials are excluded; map workers regenerate from the pinned package.

User direction keeps linked Google/non-Google editing disabled pending licensing clearance. Preview explicitly sets the linked-editor flag to false. Google's standard terms restrict linked non-Google maps; default Google mode only identifies existing independent polygons. Boundary corrections use inspection follow-up unless applicable custom permission is configured. No pricing schedules, measurement formulas, Census/footprint providers, Supabase schema, CRM queue or LiDAR contract were replaced.

The `/terms` page and updated `/privacy` page incorporate Google's terms/privacy links; native Google attribution is left intact. Those pages must be publicly accessible before customer-facing Google use; the protected preview alone does not fulfill that publication step. Actual Google clarity, maximum useful zoom, alignment, representative Houston comparisons, mobile imagery quality and map load timing remain pending the company's restricted billing-enabled Preview key. API-contract fixtures and prior real NAIP checks are not represented as that live comparison. See [configuration, costs and comparison protocol](google-maps.md).

The verified snapshot was deployed as Vercel preview `dpl_4KT1MBDFg9nAKNc7ZAvL7w7YpWvg` and assigned to the stable estimator hostname above. Protected-owner HTTP checks returned 200 for the homepage, `/terms` and `/privacy`. The new map-config endpoint returned 401 without an estimator session, with private/no-store headers and no browser key in its response. The initial page contained no Google SDK script. No hosted test lead or Google imagery request was needed for those checks. Final Preview environment inspection still found no Google browser key; linked editing was explicitly set false as requested.

## ArcGIS identification and newer NAIP fallback — 7 December 2026

Application work remains on `feat/roofing-estimator`: `4b72d02` refreshes public imagery and limits enlargement; `c4b3115` replaces the Google runtime with the official Esri MapLibre adapter. Production and DNS were not changed. The [protected estimator preview](https://storm-solutions-roofing-estimator-sebiprograms.vercel.app/) was used for the preview milestones below; the final deployment is recorded in the completed acceptance section.

- `npm run check` passed: TypeScript, ESLint, **108 unit/API tests passed and one explicitly credential-dependent probe skipped**. ESLint reported three pre-existing unused-function warnings in ignored local operations scripts, with no errors.
- `npm run build` passed for the complete current feature branch, including the separately committed service/navigation changes.
- `npm run test:e2e` passed **56/56**. Two subsequently added native canvas interaction checks also passed: desktop click and a real DPR-3 touchscreen phone tap both select a rendered green polygon and submit the exact independent coordinates. The total covered set is **58 browser checks**; this is not a claim that all 58 ran in one full-suite invocation.
- ArcGIS browser tests use the actual installed `@esri/maplibre-arcgis` package and MapLibre renderer, with explicitly synthetic style/tile responses. They cover the saved-lead gate, attribution, immutable source geometry, retained map instances, slope/material changes, session recovery, separate licensed editing, missing configuration, pre-initialization authorization/quota/network failures, post-initialization tile failure, and the current-USDA-to-legacy-USGS raster fallback. They provide no real imagery-quality evidence.
- Formatting and diff checks passed. Deployment input inspection found **170 regular files and no blocked credential, local-data, dependency, build or browser-output files**. Ignored empty directory entries contained no uploaded files.

### Real public imagery and hosted fallback

The ten-location source investigation found 2024 USDA NAIP at every sampled civic reference, compared with 2022 records from the prior USGS source. Actual raster metadata reports 0.6 m ground resolution. Equal-area 256/512 JPEG and PNG exports were inspected, along with independent public outlines. Newer imagery improved visible identification conditions in those samples, but larger exports cannot manufacture finer ground detail. The current dated mosaic also removed a no-data strip observed with a single-raster lock at Cypress. Source/camera zoom, compression, regional licensing and the full location table are in [imagery-quality.md](imagery-quality.md).

One real, explicitly synthetic lead was saved through the protected hosted website for the authorized Katy residential regression. Census/public-footprint lookup returned 87 candidates and current USDA imagery dated 13 October 2024 at the approximate address point. Supabase SQL confirmed the property result and new imagery metadata were stored as JSON objects.

After the real ArcGIS authorization failure below, the application automatically loaded the new USDA imagery successfully. A separate continuation forced only the visual configuration to NAIP, avoiding further rejected ArcGIS requests while exercising the real hosted session, public tiles, estimate API and database. A manually reviewed visible existing outline was selected solely for this synthetic pipeline check. Neither address ownership, surveyed roof area nor roof condition was verified. Approved shingle/medium and standing-seam/steep calculations both returned 200, retained the exact independent ring and saved the latest result on the same lead. Desktop close/reopen and reload, and a separate DPR-3 phone context and reload, resumed that same completed estimate.

A direct Supabase metadata query confirmed the completed material, pitch, stored price endpoints and object-shaped property/estimate results. Guarded cleanup matched the one recorded UUID together with the fixed reserved test identity. Subsequent SQL verified zero remaining rows for that UUID across leads, sessions, submission keys, events and outbox. No customer record was targeted. CRM and notification URLs remain unconfigured; no business delivery is claimed.

### Initial credential failures

The supplied browser credential was installed only as a Vercel Preview secret. The actual official Basemap Styles request reached Esri and returned **HTTP 401, error 498, “Token Invalid.”** Read-only diagnosis confirmed that the outgoing token matched the configured value and that the request origin and referrer matched the stable preview. No Vercel protection credential was forwarded to Esri. No ArcGIS image was displayed, exported or used for a measurement. The batch stopped after the single saved lead; there was no second capture.

At that milestone, **the required ten-property ArcGIS-versus-NAIP visual acceptance had not been completed**. Clarity, useful local imagery detail, real supplier attribution, alignment and mobile identification with a valid ArcGIS credential had not passed live acceptance. The completed NAIP source comparison and synthetic integration tests did not substitute for it. A replacement restricted Location Platform key was required before continuing. No pay-as-you-go setting, payment method, paid measurement report or AI service was activated; account billing settings could not be inspected through the supplied token.

After the owner reported updated key settings, a fresh Preview deployment was tested with a fresh saved synthetic lead and no reused session. Esri again returned HTTP 401/error 498 before any imagery tile loaded. The batch stopped immediately, and the original matched-token/referrer checks still passed. Vercel environment metadata retained the original key-entry modification time. This second QA lead was independently guarded and removed; SQL again verified zero remaining rows across the five lead/dependent tables. Across both attempts, two synthetic leads were created and both were cleaned. That retry still required a valid replacement Preview key; the successful replacement and completed comparison are recorded below.

### Completed live ArcGIS visual and quote acceptance

The replacement credential was saved privately as a Preview-only Secret and accepted by the official Basemap Styles API. Actual ArcGIS imagery subsequently loaded in the production map component for **ten representative locations on desktop and DPR-3 touch-phone emulation**: Houston Heights, downtown Houston, a Katy civic reference, the authorized Katy residential regression, two Cypress references, two Sugar Land references, Pearland and Clear Lake. ArcGIS and current USDA NAIP views were visually inspected, with native Esri/supplier attribution present. The location observations and source limitations are in [imagery-quality.md](imagery-quality.md).

This was **one actual hosted contact/address/backend journey plus nine read-only provider-view fixtures**, rather than ten new customer submissions. The nine fixtures use actual previously retrieved Census locations and independently sourced public geometry normalized by the repository's validators. They reuse the real captured session and protected map configuration; every ArcGIS/NAIP style and imagery request remains real. Civic POSTs, new captures and estimate submissions were blocked, so those fixtures could not overwrite the real Katy lead. This preserves the lead gate and existing rate limits without manufacturing contacts. Different framing makes the captures ordinary visual acceptance evidence, not a matched-pixel image benchmark.

The real Katy journey exercised captured contact persistence, Census/public geometry lookup, immutable building selection, ArcGIS → NAIP → ArcGIS switching, approved shingle/medium and metal/steep calculations, retained canvas/selection state, closing/reopening, desktop reload and a separate DPR-3 phone context/reload. The same saved lead and exact public ring survived those actions. No ArcGIS vertex adjustment, tracing, imagery extraction or image-derived measurement was used. Selection of the reviewed existing outline tests the pipeline; it does not certify the street address, ownership, surveyed roof area or condition.

Direct Supabase SQL confirmed the current lead's object-shaped property and estimate, 2024 public imagery metadata, completed metal/steep result and expected stored price endpoints. After all visual checks, a UUID-plus-reserved-identity cleanup removed that lead and dependent records. SQL verified zero remaining rows across leads, sessions, submission keys, events and outbox. Together with the two earlier rejected-key attempts, **all three synthetic leads were cleaned**; no customer row was targeted.

### Coverage-derived zoom correction

Real selection and optional zoom checks found that the service advertises XYZ 23 globally but local Houston/Katy XYZ 20/21 requests can return 404. MapLibre retained valid parent imagery; the failures were not authentication errors. The old selected-roof framing could itself request unavailable XYZ 20. The correction caps raster sources at verified XYZ 19, converts the actual 256 px source convention to camera maximum 18 and makes framing respect that maximum. Service-provided attribution and other style sources are preserved. This is a conservative regional display limit, not a native-ground-resolution claim.

After deployment, four read-only checks (Katy and Heights, each desktop and touch phone) confirmed actual camera maximum 18, source maximum 19, every imagery request at XYZ ≤19 returning 200, no ArcGIS failure responses, visible attribution and unchanged selected GeoJSON. They made no POSTs or new captures. The ten earlier base views remained valid because their framing was within the corrected range.

After this functional fix, `npm run check` passed with **109 unit/API tests and one explicitly optional credentialed probe skipped**, and `npm run build` passed. ESLint produced no errors; ignored local QA/operations scripts emitted unused-function warnings. The focused ArcGIS browser suite passed **12/12**, including a deliberately over-advertised source fixture that verifies selected-roof framing cannot request XYZ 20/21. The earlier full 56-case run and two added native click/tap cases remain separately recorded above.

### Map controls while scrolling

The final live screenshots exposed a separate layout issue: MapLibre control z-indexes could escape their map and paint above the sticky estimator header. Both map shells now create their own stacking context, keeping zoom/scale controls below the header and its close button. Four added regressions cover ArcGIS and NAIP on desktop and DPR-3 touch phone. Each physically scrolls a map control under the close button, verifies that the screen hit target belongs to the close button, and closes the drawer with an actual click or tap. The final focused map suite passed **16/16**, and the production build and repository formatting check passed afterward. Together with the earlier non-map baseline, the covered browser set is now 62 cases; the individual full and targeted invocations above describe what actually ran.

The completed preview is deployment `dpl_5vamMy8LCx8HUXWQCUJ9dCZBiaYt` (`storm-solutions-roofing-it44p4t1z-sebiprograms-projects.vercel.app`), built from application commit `8aab6e7` and assigned to the protected stable estimator hostname above. The current feature branch is published through draft PR #2. Main/production and DNS remain unchanged. No PAYG or paid service was activated.

## SSR truck, quote actions and frosted navigation — 7 December 2026

Inspection call-to-action labels now read **Get a Free Quote**, including both desktop and mobile dropdown entries. Existing contact destinations and service preselection remain intact. The contact form's inspection heading and estimator fallback status messages retain their existing meaning.

The homepage adds a decorative SSR truck immediately below the hero. A locally served transparent body and two separate vector wheels move with page-scroll progress, reversing when scrolling back. Animation uses passive listeners, a coalesced animation frame and visibility gating rather than a continuous loop or React renders on each scroll. Reduced-motion visitors receive a stationary centred truck. No 3D library or runtime image-generation service was added. Asset provenance and the final prompt are in [assets.md](assets.md#ssr-truck-animation--7-december-2026).

The sticky header changes to translucent grey with an 18 px backdrop blur after scrolling and returns to its original surface at the top. The small client wrapper preserves server-rendered navigation, dropdown readability, mobile phone placement and estimator dialog layering.

- `npm run check` passed: TypeScript, ESLint with no errors, **109 unit/API tests passed and one explicitly optional credentialed probe skipped**. Four pre-existing warnings remain in ignored local operations scripts.
- `npm run build` passed, including all **38 generated pages/routes**. `npm run format:check` and `git diff --check` passed.
- The full browser run passed **67/68**. Its only failure was the existing showcase video's initial five-second autoplay deadline. The unchanged isolated test passed on retry; no expectations or player code were loosened. Subsequent existing video recovery and mobile playback checks passed in the full run. The original failure trace remains in ignored local QA storage.
- All **six new browser checks passed**, covering desktop and phone scroll travel/reversal, proportional wheel rotation, page overflow, reduced motion, header blur/alpha/reset, usable mobile navigation and the unchanged hero contact journey. Existing estimator, all sixteen map cases, form delivery, accessibility and responsive checks were also covered by the full run.
- Whole-page desktop (1440 × 1000) and touch-phone emulation (390 × 844 at DPR 3) were visually inspected for the truck, wheel placement and frosted header. No browser page errors or horizontal overflow were observed. This is Chrome phone emulation, not a physical iPhone or Safari device check.

These changes remain on `feat/roofing-estimator`. No production website, DNS, backend schema, pricing schedule or hosted customer record was changed for this milestone.

## Authoritative property matching and confirmation — 7 December 2026

The public property locator now queries exact Texas StratMap address and HCAD parcel records before using Census as a fallback. It ranks existing independent building rings within the matched residential parcel. Reliable matches preselect one main roof for customer confirmation; missing or conflicting data retain manual selection. Esri stays a visualization provider and supplies no measured geometry. The data sources, usage review, conservative matching rules and real-property outcomes are in [property-matching-data.md](property-matching-data.md).

A read-only query restricted to the user-supplied Katy address confirmed that the saved 3,207.8 sq ft result at 7/12 used `hgac-2018:570557:0`. A separate parcel join places that building on neighboring parcel `1227130010044`. The requested address matches parcel `1227130010043` and ring `hgac-2018:569968:0`, with 2,139.9 sq ft horizontal area and 2,477.4 sq ft under the same 7/12 assumption. The integrated public locator returned that correct suggested ring, required confirmation, and left measured pitch and surface area unset. Original customer rows were not modified by this investigation.

- **21 real residential properties** were evaluated with live public records, covering single/two-story homes, close spacing, corners and detached garages: 14 suggestions and seven manual outcomes. Twenty completed resolver/discovery/ranking pipelines; the additional full-locator fallback case safely returned manual assessment. These were read-only geographic investigations, not 21 captured customers or independent roof-area measurements.
- `npm run check` passed: TypeScript, ESLint without errors or warnings, **124 unit/API tests passed and one optional credentialed probe skipped**. Eleven new source/geometry tests cover normalization, query bounds, uncertainty and caching; two integrated public-locator tests verify exact preselection and the absence of Census nearest-building selection. The real local PostgreSQL/session API tests preserve separate match/measurement confidence, consent/session gates, stored geometry, CRM payloads and same-lead legacy rechecking.
- The final full browser run passed **79/80**. All twelve new property confirmation and legacy-recheck cases passed, alongside the existing estimator, map, accessibility and mobile cases. The same pre-existing showcase video's initial five-second activation check timed out, then passed unchanged in isolation. No video code or test expectation was changed. An earlier development run was intentionally stopped to add the legacy recheck path; it is not counted as final acceptance.
- `npm run build` passed for all 38 generated pages/routes; formatting and diff checks passed. Private research artifacts are explicitly excluded from ESLint, Git and deployment inputs.

The legacy recheck uses the existing captured lead and session, clears stale current prices under a lookup lease, preserves historical event snapshots and advanced CRM status, and requires fresh customer confirmation. API regression tests verify that concurrent stale pricing cannot overwrite the lookup. Completed quotes are unchanged on ordinary reloads; licensed measurements do not enter this public-data recheck path. No schema migration, new paid provider, LLM inference or pricing-schedule change was introduced.
