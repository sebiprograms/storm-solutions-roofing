# Launch and migration

The application can be run locally and previewed on Vercel. Migrating the company's existing domain or changing DNS requires explicit authorization.

## Required before a public launch

1. Configure persistent PostgreSQL, apply the reviewed lead migration, use a restricted runtime database account and set independent administrative/rate-limit/job secrets. Configure the CRM and notification endpoints, verify their deduplication contract, and enable a recurring authenticated retry/expiry worker. See [lead storage and delivery](lead-delivery.md). Confirm one authorized business test reaches its intended destination and verify failure alerts and retention/access policies.
2. Set `SITE_URL` to the exact final HTTPS origin in both build and runtime environments. Keep secrets server-side. Never commit `.env.local` or credentials.
3. Verify shared database rate limits and perimeter abuse controls for all submission/estimator endpoints. Ensure the trusted proxy overwrites forwarding headers. The in-memory prefilter alone is not a shared production limit.
4. Confirm the licensed roof-data provider, display/storage rights and address/roof coverage. Approve or replace the inactive market-pricing draft in [roof data](roof-data.md), including scope, rate basis and assumptions, before showing customer dollar ranges. Uncertain data or missing rates must retain the lead for manual assessment.
5. Confirm the actual service area before adding location content or `areaServed` schema. No city-targeted pages have been fabricated.
6. Establish the business's delivery provider, inquiry retention/deletion policy and operational privacy details before publishing the final privacy information.
7. Set `SITE_INDEXABLE=true` only for the authorized production release, then rebuild. Both metadata and robots are generated at build time. Preview builds intentionally use `noindex, nofollow` and `Disallow: /`.
8. Run the documented checks on the target hosting platform, confirm HTTPS, test phone/email and form delivery from its real public origin, inspect mobile rendering and collect field performance after launch.

The 24–48 hour visit and free-inspection claims on the old website have not been copied. No license, insurance, years-in-business, warranty, review, project count or manufacturer claim has been invented. Add these only with evidence and business approval. Company aerial images require ownership/use permission and genuine project descriptions before a real portfolio is added.

## Redirect mapping

The application uses permanent HTTP 308 redirects. Existing home, `/services`, `/about` and `/contact` remain available.

| Old route                              | New route                                 |
| -------------------------------------- | ----------------------------------------- |
| `/home`                                | `/`                                       |
| `/quote`                               | `/contact`                                |
| `/appointments`                        | `/contact`                                |
| `/services/p/basic-service-pee5z`      | `/services/standing-seam-metal-roofing`   |
| `/services/p/asphalt-shingles`         | `/services/asphalt-shingle-roofing`       |
| `/services/p/advanced-service-fray9`   | `/services/roof-inspections-storm-damage` |
| `/services/p/advanced-service-1-cx64e` | `/services/roof-maintenance-repairs`      |

Source: [existing sitemap](https://www.stormsolutionsroofing.net/sitemap.xml), service links and contact pages inspected on 1 December 2026. The old `/appointments` returned 404; `/quote` contained appointment prose but no functioning scheduling UI. The new contact route records an inquiry, never a booked appointment.
