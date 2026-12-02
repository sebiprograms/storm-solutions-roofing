# Storm Solutions Roofing & Construction

A bespoke architectural website built with Next.js App Router, React, TypeScript and custom CSS. The design retains the existing purple brand family with a new typographic presentation, cinematic editorial imagery, an interactive service index and a roof assembly that separates with scrolling or direct controls.

## Run locally

Requires Node.js 22 or newer and npm.

```sh
npm ci
cp .env.example .env.local
npm run dev
```

Open **http://127.0.0.1:3000**. Form delivery is intentionally unavailable until configured. Phone and email links work. To exercise the complete local inquiry flow without contacting the business, uncomment `LEAD_DELIVERY_MODE=local` in `.env.local`; the confirmation clearly states that nothing was sent. Use synthetic details only.

For a production-mode local preview:

```sh
npm run build
npm run start
```

Use the same exact `SITE_URL` as the preview origin. Keep `SITE_INDEXABLE=false` for previews.

## Checks

```sh
npm run check          # TypeScript, ESLint and API tests
npm run test:e2e       # Chromium browser, axe accessibility and real local lead capture
npm run format:check
npm run build
```

The browser suite starts its own development server on port 3100, enables development-only local capture and removes its synthetic capture file afterward. Stop any other Next development server first. macOS automatically uses installed Google Chrome. Elsewhere, run `npx playwright install chromium`, or set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to a supported Chromium binary. Test traces and screenshots are ignored.

## Pages and interactions

Home; services overview; standing seam metal; asphalt shingles; inspections and storm damage; maintenance and repairs; about; contact; privacy; custom 404. Legacy Squarespace product and appointment routes have permanent redirects. No store, cart, invented portfolio or unverifiable business credentials are included.

The roof assembly uses native CSS scroll timelines on supported desktop browsers. Direct buttons take over from scrolling. Touch devices, older browsers and reduced-motion users have the same manual controls. The service index supports keyboard buttons and photographic crossfades. The mobile/tablet menu uses a native disclosure enhanced with link-close and Escape behavior.

## Architecture

- `src/lib/site.ts` — verified business contact information and canonical origin.
- `src/lib/services.ts` — service content, material context and FAQs.
- `src/components/` — mostly server-rendered presentation; small client components for the index, roof system, menu and form.
- `src/app/api/inquiries/route.ts` and `src/lib/inquiries.ts` — validated, bounded, spam-protected inquiry delivery.
- `public/fonts/` — self-hosted licensed fonts and OFL licenses.
- `public/images/` — optimized local editorial images, clearly distinguished from company projects.

## Handoff

- [Research and art direction](docs/design-research.md)
- [Asset provenance and generation prompts](docs/assets.md)
- [Lead delivery contract and configuration](docs/lead-delivery.md)
- [Verification and measured performance](docs/verification.md)
- [Launch dependencies and migration](docs/launch.md)

The original live website and DNS have not been changed. Deployment and real lead delivery require the documented production configuration and business review. Commits preserve the actual incremental development sequence and real timestamps.
