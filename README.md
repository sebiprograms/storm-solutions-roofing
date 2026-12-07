# Storm Solutions Roofing & Construction

The Storm Solutions Roofing & Construction website uses Next.js App Router, React, TypeScript and CSS. It includes roofing services, company project galleries, inspection inquiries and a lead-first roof estimator backed by a shared lead database.

## Run locally

Requires Node.js 22 or newer and npm.

```sh
npm ci
cp .env.example .env.local
npm run dev
```

Open **http://127.0.0.1:3000**. Submissions require a configured database. To exercise local inquiries and estimator sessions without contacting the business, uncomment `LEAD_STORAGE_MODE=local` in `.env.local`. Real PostgreSQL via PGlite persists in the ignored `.local/lead-db` directory; local confirmations clearly state that nothing was sent. Use synthetic details only. Property-data and approved-pricing settings are documented separately; missing data offers a saved manual assessment.

For a production database, set a secure PostgreSQL `DATABASE_URL`, run `npm run leads:migrate` using a migration account, then configure a restricted runtime account. See [lead storage and delivery](docs/lead-delivery.md).

For a production-mode local preview:

```sh
npm run build
npm run start
```

Use the same exact `SITE_URL` as the preview origin. Keep `SITE_INDEXABLE=false` for previews.

## Vercel preview

Import the repository root, which contains `package.json`. `vercel.json` selects the Next.js framework, runs `npm run build` and uses the framework's default output directory. This overrides stale static-site settings from an import made before the application files were pushed. Do not select `public` as the output directory: it contains images and fonts, not the application pages.

After pushing a change, wait for its deployment to finish and open the project's current domain. A previous deployment URL continues to show that previous build.

The branded sharing image uses the public Vercel project domain so messaging apps can fetch it without deployment authentication. Outside Vercel it uses `SITE_URL`. To regenerate the card from the existing mark, local fonts and company information, run `npm run social:render`; this uses installed Google Chrome or Playwright Chromium.

## Checks

```sh
npm run check          # TypeScript, ESLint and API tests
npm run test:e2e       # Chromium browser, axe accessibility and real local lead capture
npm run format:check
npm run build
```

The browser suite starts its own development server on port 3100 with an isolated, ignored local PostgreSQL directory. It explicitly clears production database and CRM credentials, disables external property lookup and uses synthetic details. The map interaction test supplies an explicit imagery fixture; hosted checks separately exercise real public sources. Stop any other Next development server first. macOS automatically uses installed Google Chrome. Elsewhere, run `npx playwright install chromium`, or set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to a supported Chromium binary. Test traces and screenshots are ignored.

## Pages and interactions

Home; services overview; standing seam metal; asphalt shingles; inspections and storm damage; maintenance and repairs; about; project gallery; contact; privacy; custom 404. Legacy Squarespace product and appointment routes have permanent redirects.

The homepage work showcase uses company photos and a controllable background video. The estimator opens from a fixed green desktop tab or the mobile contact bar, saves contact details first and requires a valid server session before geographic lookup or pricing. Exact StratMap address and HCAD parcel matches can preselect the primary residential roof for confirmation. Ambiguous cases retain manual selection; permitted tracing remains secondary. Customers choose Flat, Shallow, Medium or Steep. Area and pricing calculations are deterministic and use no LLM inference or paid per-property service. The mobile/tablet menu uses a native disclosure enhanced with link-close and Escape behavior.

ArcGIS World Imagery is the preferred visual provider when `ARCGIS_BROWSER_API_KEY` is configured. It uses the official MapLibre ArcGIS plugin and authenticated `arcgis/imagery` style after lead capture. Customers select independent green building outlines; manual edits use the separate USDA NAIP view and preserve the same geometry/session. A missing key or imagery failure retains the NAIP estimator. The project's key was configured for **Vercel Preview only on 7 December 2026**. No paid billing or subscription was activated by this work; account PAYG status still requires owner verification and must remain disabled. See [ArcGIS setup, licensing and costs](docs/arcgis-imagery.md). Consult [verification](docs/verification.md) and the [imagery quality record](docs/imagery-quality.md) for the authenticated ten-property visual review; key configuration alone does not establish image quality.

A valid replacement credential now displays real ArcGIS imagery. The [ten-location visual review](docs/imagery-quality.md) inspected desktop ArcGIS/NAIP pairs and ArcGIS phone views. One authorized Katy lead exercised the real backend, quote and phone journey; nine read-only civic views reused validated public spatial data without creating more leads. The review supports clearer property-identification context, not roof ownership, source GSD or measurement accuracy. Observed missing XYZ 20/21 tiles led to a conservative XYZ 19 raster cap and camera maximum 18 for the 256 px source. The deployed cap passed desktop and DPR-3 phone checks at Katy and Heights: all requested imagery tiles stayed at XYZ 19 or below and returned 200, with attribution and selected geometry intact. See [verification](docs/verification.md) for that bounded result and earlier credential diagnostics.

## Architecture

- `src/lib/site.ts` — verified business contact information and canonical origin.
- `src/lib/services.ts` — service content, material context and FAQs.
- `src/components/` — server-rendered presentation with client components for navigation, forms, the work showcase and estimator drawer.
- `src/lib/leads/` — shared PostgreSQL storage, session authorization, lead lifecycle, delivery outbox and restricted management service.
- `src/app/api/inquiries/` and `src/app/api/estimator/` — validated, bounded, spam-protected lead and estimate endpoints.
- `src/lib/public-roof-data.ts` and `public-roof-property.ts` — bounded public footprint, aerial imagery and address lookup.
- `src/components/roof-picker.tsx` — visual provider selection, persistent map lifecycle and licensed editor separation.
- `src/components/arcgis-roof-map.tsx` and `measurement-roof-map.tsx` — ArcGIS identification and the independent NAIP editor.
- `src/lib/confirmed-roof.ts` and `roof-estimate.ts` — confirmed geometry, slope, overlap validation and approved pricing calculations.
- `src/lib/roof-benchmark.ts` — comparison with independently verified roof areas, with separate calibration and validation sets.
- `db/` — reviewed database migration and setup tooling.
- `public/fonts/` — self-hosted licensed fonts and OFL licenses.
- `public/images/` — optimized local images.

## Handoff

- [Research and art direction](docs/design-research.md)
- [Asset documentation](docs/assets.md)
- [Lead delivery contract and configuration](docs/lead-delivery.md)
- [Public roof data, licensing and approved preliminary pricing](docs/roof-data.md)
- [ArcGIS imagery setup, licensing and verification limits](docs/arcgis-imagery.md)
- [Quote implementation report and remaining dependencies](docs/quote-system.md)
- [Verification and measured performance](docs/verification.md)
- [Launch dependencies and migration](docs/launch.md)

Deployment and inquiry delivery require the documented production configuration and business review. Run production previews with `npm run build` followed by `npm run start`. Project documentation, tests and source files belong outside the public asset directory.
