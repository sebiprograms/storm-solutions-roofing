# Locally indexed StratMap addresses

The estimator can require selection of a complete address from a private PostgreSQL index. It uses the pinned **2026** TxGIO archive, not the mutable “most recent” REST layer, which was still labeled 2025 during the audit. Search does not call a commercial geocoder or an LLM. The existing Census fallback, independent parcel/building matching, imagery, contact gate, pricing and delivery queue remain in place.

## Release and source rights

- Collection: `be6d5f05-2f5f-4bb6-9717-1165de96e6cb`.
- Catalog acquisition: March 18, 2026; publication: July 28, 2026.
- Archive feature acquisition: July 14, 2026. Original feature update strings are retained without interpreting ambiguous dates.
- Counties: Harris, Fort Bend, Montgomery, Brazoria, Galveston, Waller, Liberty and Chambers.
- [TxGIO catalog](https://api.tnris.org/api/v1/collections/be6d5f05-2f5f-4bb6-9717-1165de96e6cb) labels the collection CC0-1.0. Each downloaded archive also contains an H-GAC notice requiring written consent for reproduction. These conflicting original notices are preserved in the import metadata.
- On December 7, 2026, the owner confirmed having updated terms or written clarification permitting public address search. This is the owner's confirmation, not an independently obtained permission document. Record it in `ADDRESS_DATA_RIGHTS_CONFIRMATION`; do not delete the original restrictions or describe all contributing records as unconditionally CC0.

The points are supplied as-is for cartographic use. A selected address point is **not a verified rooftop location or roof measurement**. Automatic building selection still requires consistent independent parcel/building evidence. Conflicting point locations, units, missing parcel coverage and ambiguous structures retain customer selection. HCAD coverage is Harris County only; the index's wider county coverage does not imply that every county has automatic parcel matching.

## Measured storage and search results

Local PostgreSQL 17 test on December 7, 2026:

| Item                                                   |                    Measured result |
| ------------------------------------------------------ | ---------------------------------: |
| Eight compressed Shapefile archives                    |                  108,909,703 bytes |
| Expanded archive contents                              |                2,514,522,256 bytes |
| Original source rows                                   |                          2,580,834 |
| Exact duplicates removed                               |                              1,907 |
| Rejected invalid/range house numbers                   |                                143 |
| Indexed point records                                  |                          2,578,784 |
| Source street groups                                   |                            112,393 |
| SQL street groups after decomposition merges           |                            112,298 |
| Prepared JSONL                                         |                  132,898,339 bytes |
| Address tables, TOAST and indexes after first import   |                  184,483,840 bytes |
| Whole disposable local database                        |                  193,107,635 bytes |
| Search benchmark                                       | 132/132 queries found and resolved |
| Sample properties                                      |       33 across all eight counties |
| Median / 95th percentile / maximum local query latency |            4.75 / 10.47 / 29.76 ms |

The benchmark tests full addresses, omitted suffixes, minor street-name deletions and partial names. It includes `21434 Wellsford Glen Dr, Katy, TX 77449`, with `Wellsford Glen`, `Welsford Glen` and a partial street. A direction by itself is insufficient input. House-number typos are not silently repaired. These are development-machine timings, not hosted performance promises or roof accuracy claims.

The 95 source group collisions came from different structured street decompositions sharing the same display name/locality. They were merged without dropping points or source references; a complete audit found no additional exact duplicates across them. 8,003 source addresses have multiple coordinate locations and remain flagged as conflicting. This is not the number of ambiguous roof matches.

**The target Supabase project's actual storage usage has not been verified. No hosted import or production enablement has occurred.** The connected account did not grant access to `freequotes` (`lxknfdnpfcxxfrlwxhff`). Local fit is not evidence of live headroom. Supabase documents separate database and physical disk accounting; verify both the current project's plan allowance and its actual database/disk usage before import. See [Supabase database size](https://supabase.com/docs/guides/platform/database-size).

## Prepare and import

Preparation uses Python's standard library and streams ZIP/DBF/SHP data. It verifies UTF-8 and WGS84, hashes the archives, validates counties/coordinates/house numbers, deduplicates exact address/point tuples and retains conflicts. It writes temporary output and publishes `manifest.json` only after the complete output checksum is ready.

```sh
npm run addresses:prepare -- --output .local/address-index/prepared
# Reuse downloaded archives without network requests:
npm run addresses:prepare -- --offline --output .local/address-index/prepared
```

For future releases, provide `--release-prefix LCD/collection/stratmap-2027-address-points --collection-id <new-collection-uuid>`. `--counties` accepts names or FIPS codes. A complete public rollout requires all eight intended counties; subset imports are useful for development and capacity trials.

Set these only through a secure shell/environment manager, not a command argument, client bundle or committed `.env` file:

- `ADDRESS_IMPORT_DATABASE_URL`: separate owner connection with verified TLS for hosted PostgreSQL. The runtime role remains read-only for address data.
- `ADDRESS_IMPORT_PROJECT_REF`: required for hosted Supabase; the host/user must identify this project.
- `ADDRESS_DATA_RIGHTS_CONFIRMATION`: the owner's authorization and date, retaining the original notices.
- `DATABASE_SSL_CA`: optional provider CA, with certificate verification enabled.

```sh
# Default is read-only capacity preflight; prints no credentials.
npm run addresses:import -- --prepared .local/address-index/prepared
# After actual target capacity/rights verification, explicit schema + data application:
npm run addresses:import -- --prepared .local/address-index/prepared --migrate --apply
npm run addresses:benchmark
```

The preflight reads `pg_database_size` and address relation sizes, checks the project identity, validates the prepared checksum and estimates added storage. Defaults reserve **100,000,000 bytes** within a conservative **500,000,000-byte** budget. It refuses an import that exceeds headroom and provisions nothing. `--capacity-bytes`, `--reserve-bytes` (minimum 50 MB) and `--estimated-index-bytes` allow a documented measured budget. Do not increase the allowance to bypass a real free-plan limit. WAL, other schemas, table bloat and future leads need headroom too. All-county replacement may need more temporary capacity than the initial import; update counties separately or wait for safe headroom. A matching active checksum is skipped without charging an extra estimated data copy.

Imports serialize each county with a PostgreSQL advisory transaction lock. New provenance, point arrays, deleted source groups and the active county pointer change atomically. Readers cannot observe a half-written county. Orphaned streets are removed, and search filters current source groups before its candidate limit so older releases cannot hide valid suggestions. Older source metadata is retained for audit. A changed archive creates a new county-file ID, invalidating old public selections. Saved leads keep their original validated-address source snapshot for session continuity. Blank feature acquisition dates remain unknown rather than blocking a future release or acquiring an invented date.

## Runtime and security

The migration is `supabase/migrations/20261207184638_stratmap_address_index.sql`; the test/local SQL helper mirrors it. `storm_addresses` is private, with RLS and SELECT-only access for `storm_leads_app`; it is not exposed to anonymous Supabase clients. `pg_trgm` is qualified in `extensions`. The import refuses to move an existing extension from another schema automatically.

Packed, aligned number/coordinate/provenance arrays avoid millions of repeated street/locality rows. Prefix `text_pattern_ops` and GIN trigram indexes support bounded candidate searches. Each search is limited to 96 street candidates, 64 matches and 8 distinct suggestions, with a 750 ms statement timeout. Public responses contain complete address labels and opaque references, **no coordinates or source rows**. Reference contents are three integer indexes, never encoded coordinates. Queries are parameterized, same-origin checked and rate-limited.

Set `ADDRESS_AUTOCOMPLETE_ENABLED=true` only after a verified complete import. Missing, stale, tampered or changed address selections cannot create an estimator lead. The server re-resolves the selection, compares canonical fields and persists canonical address/provenance in the same transaction as contact/session/outbox creation, before any property lookup. No browser coordinate hint is accepted. Ordinary contact requests are unaffected.

The combobox invalidates a selection on edit, ignores stale responses and supports touch scrolling, keyboard selection, VoiceOver ARIA semantics, VisualViewport resizing and Escape within the quote dialog. If the enabled index fails, submission pauses with retry/call options rather than silently accepting an unvalidated address. With the flag disabled, the existing form continues unchanged.

## Verification commands

```sh
npm run check
npm run build
# Stops/starts its own development server on port 3100; no other Next dev server:
STORM_ADDRESS_E2E_DATABASE_URL=<disposable-local-postgres-url> npm run test:e2e:addresses
```

The dedicated browser suite refuses hosted database URLs and covers desktop Chromium, touch Chromium and iPhone WebKit. It checks omitted suffixes, typographical errors, selection invalidation, mandatory server validation, accessibility, Escape behavior and real local contact/source persistence before the fallback assessment.

Verified locally: **6/6** dedicated address browser checks and **23/23** existing estimator/property-matching browser checks passed. The latter cover the disabled-index legacy form, lead/session persistence, pricing and confirmation/selection in ArcGIS and MapLibre at desktop and phone widths. The API/unit tests also cover missing/tampered/stale selections, private read-only runtime grants, no coordinates before lead capture and retired-release candidate crowding.
