# Storm Solutions Roofing & Construction

The Storm Solutions Roofing & Construction website uses Next.js App Router, React, TypeScript and CSS. It includes roofing services, an interactive roof assembly, contact information and an inquiry form.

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
- `public/images/` — optimized local images.

## Handoff

- [Research and art direction](docs/design-research.md)
- [Asset documentation](docs/assets.md)
- [Lead delivery contract and configuration](docs/lead-delivery.md)
- [Verification and measured performance](docs/verification.md)
- [Launch dependencies and migration](docs/launch.md)

Deployment and inquiry delivery require the documented production configuration and business review. Run production previews with `npm run build` followed by `npm run start`. Project documentation, tests and source files belong outside the public asset directory.
