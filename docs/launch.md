# Launch and migration

The application is locally runnable. No production deployment, DNS change, email send or live-site replacement has been performed.

## Required before a public launch

1. Configure an HTTPS `LEAD_WEBHOOK_URL` owned by the business and its `LEAD_WEBHOOK_TOKEN` if required. The receiver must durably accept, deduplicate and deliver inquiries to the business. See [lead delivery](lead-delivery.md). Confirm a real inquiry reaches the inbox, and verify failure alerts and retention/access policies.
2. Set `SITE_URL` to the exact final HTTPS origin in both build and runtime environments. Keep secrets server-side. Never commit `.env.local` or credentials.
3. Configure a shared perimeter rate limit for `POST /api/inquiries` when using multiple instances. Ensure the trusted proxy overwrites forwarding headers. The built-in limiter is a bounded single-process safety net.
4. Reconfirm the published phone/email with the business, approve the new typographic brand presentation and editorial images, and supply a master logo if the original SSR mark must be used.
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
