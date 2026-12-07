# Launch and migration

The application can be run locally and previewed on Vercel. Migrating the company's existing domain or changing DNS requires explicit authorization.

## Required before a public launch

1. Verify persistent PostgreSQL, the reviewed lead migration, a restricted runtime database account and independent administrative/rate-limit/job secrets on the intended deployment. The **freequotes** Supabase database and authenticated five-minute worker are configured for the isolated estimator preview. Before a public release, update and verify the scheduler's target origin, configure the still-pending CRM and business notification endpoints, and confirm their deduplication and sequence-ordering contract. See [lead storage and delivery](lead-delivery.md). Confirm one authorized business test reaches its intended destination and verify failure alerts and retention/access policies. A saved Supabase lead with `awaiting_configuration` delivery is not a delivered JobNimbus or staff notification.
2. Set `SITE_URL` to the exact final HTTPS origin in both build and runtime environments. Keep secrets server-side. Never commit `.env.local` or credentials.
3. Verify shared database rate limits and perimeter abuse controls for all submission/estimator endpoints. Ensure the trusted proxy overwrites forwarding headers. The in-memory prefilter alone is not a shared production limit.
4. Verify the default public-data estimator from the intended origin: Census address location, TxGIO/H-GAC outline selection or manual tracing, USDA NAIP imagery and source attribution. No paid per-property provider or API key is required. Require the visitor to confirm each roof outline and choose flat 0/12, shallow 4/12, medium 7/12 or steep 10/12; these slopes are representative assumptions, not measured roof planes. Confirm the server rejects overlapping or invalid outlines and calculates each structure separately. See [roof data](roof-data.md) for source rights, coverage and limitations.

   For preferred ArcGIS identification, use the company's own Location Platform account with **pay-as-you-go disabled**, a restricted Basemap styles browser key in Preview, dynamic Esri/imagery attribution and accessible `/terms` and `/privacy` notices. The key was configured in Preview on 7 December; account PAYG status still requires owner verification. Keep ArcGIS read-only; manual changes use the independent NAIP view with the existing geometry/session retained. Missing credentials, quota exhaustion and failed loads must automatically preserve the NAIP flow. The protected feature preview does not itself publish public legal pages. Complete ordinary visual acceptance at ten representative properties across Houston, Katy, Cypress, Sugar Land and nearby service areas before claiming clarity or useful zoom improvements. See the separate [verification](verification.md), [quality record](imagery-quality.md) and [ArcGIS setup and licensing](arcgis-imagery.md); synthetic style fixtures are not imagery-quality evidence. Do not activate paid billing or replace production as part of that preview check.

5. Verify the owner-approved versioned server schedule is configured: architectural asphalt shingles **$4.50–$8.50 per roof sq ft**, standing-seam metal **$9–$17 per roof sq ft**, with zero additional waste allowance. Flat roofing has a separate **$6–$12 installed** provisional preview range, pending contractor approval. Verify the unapproved flat entry cannot run in production even when the preview override is set; contractor approval and a reviewed production schedule are required. Complex flat roofs, uncertain geometry, missing/unapproved pricing or unavailable data must retain the lead and offer inspection. Preliminary estimates require onsite confirmation and carry no validated accuracy guarantee. See the [flat pricing rules](roof-data.md#provisional-flat-roof-review).
6. Confirm the actual service area before adding location content or `areaServed` schema. No city-targeted pages have been fabricated.
7. Establish the business's delivery provider, inquiry retention/deletion policy and operational privacy details before publishing the final privacy information.
8. Set `SITE_INDEXABLE=true` only for the authorized production release, then rebuild. Both metadata and robots are generated at build time. Preview builds intentionally use `noindex, nofollow` and `Disallow: /`.
9. Run the documented checks on the target hosting platform, confirm HTTPS, test phone/email and form delivery from its real public origin, inspect mobile rendering and collect field performance after launch.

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
