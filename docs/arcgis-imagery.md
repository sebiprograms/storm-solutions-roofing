# ArcGIS imagery configuration and permitted use

Reviewed 7 December 2026 against the official sources linked below. ArcGIS supplies the property-identification basemap only. Existing Census geocoding, public building footprints, server validation, area arithmetic, pitch assumptions, pricing, lead storage and CRM delivery remain independent. See [roof-data.md](roof-data.md) for their provenance and limitations.

## Provider and account

The intended configuration is:

```dotenv
ROOF_MAP_PROVIDER=auto
ARCGIS_BROWSER_API_KEY=your-own-restricted-browser-key
```

`auto` prefers authenticated ArcGIS imagery when a key is configured and otherwise uses MapLibre with USDA NAIP. `arcgis` requests the same preferred provider with the same NAIP failure fallback. `maplibre` forces the NAIP path. These names select the imagery source; both providers use MapLibre. Do not use a Google credential, a key copied from a tutorial, or an anonymous `World_Imagery/MapServer` URL as a credential substitute.

The requested style is `arcgis/imagery`, served through the authenticated [Basemap Styles API](https://developers.arcgis.com/rest/basemap-styles/):

```text
https://basemapstyles-api.arcgis.com/arcgis/rest/services/styles/v2/styles/arcgis/imagery
```

The official [MapLibre ArcGIS plugin](https://developers.arcgis.com/maplibre-gl-js/maplibre-arcgis-plugin/) is `@esri/maplibre-arcgis`. It applies ArcGIS styles and manages Esri/source attribution without replacing MapLibre's GeoJSON layers. Its open-source software license does not replace the separate basemap-service/data license. Use the installed package's current API and pinned version; old snippets use different helper names. Use the API-key **tile usage model**, rather than creating `BasemapSession` tokens.

The owner-supplied project key was configured as a **Vercel Preview-only Secret on 7 December 2026** and the feature preview was redeployed. No credential value belongs in this document or QA logs. This does not verify the account's dashboard billing state: this work did not enable PAYG, add a payment method or buy a subscription; the owner must confirm PAYG remains disabled. Authenticated visual acceptance is recorded separately in [verification.md](verification.md) and [imagery-quality.md](imagery-quality.md).

A valid replacement project credential now displays real authenticated imagery. The [live visual acceptance record](imagery-quality.md#authenticated-arcgis-visual-acceptance) covers ten locations: one authorized Katy backend/quote/phone journey and nine read-only civic provider views using previously retrieved, validated public spatial data. All ArcGIS style and image requests were real and session-gated; the civic views created no additional leads or form POSTs. Desktop provider pairs and ArcGIS phone views were inspected, with the residential phone NAIP journey checked separately. Earlier rejected-credential diagnostics remain historical in [verification.md](verification.md).

## Free account and restricted key setup

1. Open the official [Location Platform getting-started page](https://location.arcgis.com/help/get-started/) and choose its free-account link. Use **ArcGIS Location Platform**, rather than assuming an ArcGIS Online public account has equivalent commercial/API rights. Complete the account activation prompts.
2. Leave **pay-as-you-go disabled**. No payment method or paid measurement product is required for the basemap free tier. In the account dashboard, verify Billing still shows PAYG disabled.
3. Sign in at [location.arcgis.com](https://location.arcgis.com/), open **My portal**, then **Content → My content → New item → Developer credentials → API key credentials**.
4. Choose **Public application** and **No item access**. Grant only **Basemaps → Basemap styles service**, privilege `premium:user:basemaps`. This estimator does not need ArcGIS geocoding, routing, image analysis, private items or administrator privileges.
5. Set an expiry/rotation reminder. Restrict referrers to the exact allowed local and preview origins, for example `http://127.0.0.1:3100`, `http://localhost:3100` and the project's actual preview hostname. Add an actual production hostname only when that environment is authorized. Do not allow all `*.vercel.app` sites. Avoid path-only rules because browser referrer policies can omit paths.
6. Save the credential, generate its key, and add it privately as `ARCGIS_BROWSER_API_KEY` to the intended local/Preview environment. Do not commit it, paste it into chat or include it in screenshots/logs. A deployment needs the updated environment to take effect.

The [key-creation tutorial](https://developers.arcgis.com/documentation/security-and-authentication/api-key-authentication/tutorials/create-an-api-key/location-platform/) documents the public-app privilege. The [credential settings reference](https://developers.arcgis.com/documentation/security-and-authentication/api-key-authentication/api-key-credentials/location-platform/) documents referrers and regeneration: changing referrer rules requires generating a replacement token and updating the app. Browser keys are visible in browser requests; referrer restrictions, narrow privileges and expiry limit their exposure. They are not Supabase credentials and must never authorize access to leads.

## Usage and cost controls

The [Basemap Styles pricing table](https://developers.arcgis.com/rest/basemap-styles/) currently includes **2,000,000 basemap tiles per month**, then **$0.15 per 1,000 tiles** if paid overage is enabled. Sessions have a separate allowance and price, so the 2-million figure must not be applied to session-token integrations.

[Location Platform billing](https://location.arcgis.com/help/billing/) states that PAYG is off for new accounts and requires a valid payment method to enable. Without it, services with an exhausted free tier stop working until the next billing-cycle reset. Keep it off for this project and fall back to NAIP on authorization, quota, network or imagery-load failure. Existing account charges or hosted-storage overages are separate; this integration creates no ArcGIS hosted storage. Check the dashboard's billing cycle, since reset dates follow signup rather than necessarily the first of a calendar month.

Initialize the map only after the backend has saved the lead and authorized its estimator session. Reuse the map when customers select another existing building; avoid style resets and remounts during polygon selection. A map view is not one tile: viewport size, device pixel ratio, zooming, panning and retries affect consumption. As planning examples, 20 uncached tiles per completed identification allows about 100,000 such visits within 2 million tiles; 50 allows about 40,000. These are arithmetic scenarios, not measured traffic forecasts. Account use by other apps shares the allowance. Monitor the [usage dashboard](https://location.arcgis.com/help/usage/); do not claim the app itself enforces the account-wide allowance.

Esri's [deployment guidance](https://location.arcgis.com/help/deployment-considerations/) recommends PAYG for uninterrupted service beyond free limits. This implementation instead accepts the free-cap interruption and uses the permitted NAIP fallback. No paid activation is authorized.

## Licensing boundary

Authenticated commercial display with MapLibre is supported by [Location Platform licensing guidance](https://location.arcgis.com/help/licensing-and-attribution/). The same page distinguishes publicly accessible Living Atlas layers: access alone does not grant the custom license needed to use those layers in a Location Platform app. Use the documented authenticated Basemap Styles route.

The [ArcGIS Location Platform Agreement, revised 21 November 2025](https://www.esri.com/content/dam/esrisites/en-us/media/legal/platform/platform-legal.pdf), §3.1(d)(3), limits service output to visualization within customer applications. §3.1(d)(6) restricts extraction/download/storage, with exceptions including HTTP-cache-header-compliant caching and unalterable static output. §3.2 also incorporates third-party data terms. Accordingly, this application:

- Displays independently sourced green polygons and lets customers select/confirm an existing building over ArcGIS.
- Does not trace, edit vertices, move roof edges, derive pitch, extract imagery or generate geometry/measurements from ArcGIS imagery.
- Uses the existing appropriately licensed USDA NAIP view for manual digitization. A view change must retain the selected public geometry and session; its measurements remain attributed to the original public source or NAIP tracing.
- Does not store ArcGIS tiles in Supabase, proxy them into a shared persistent cache, feed them to image analysis, or offer imagery downloads.

Existing independent polygon-area calculations are not ArcGIS-image measurements. A visually attractive basemap does not improve the independent footprint's age, positional accuracy or roof-versus-wall classification. Preserve acquisition metadata and uncertainty; never infer survey accuracy or current shingle condition from the visual provider.

## Attribution and acceptance checks

Keep the plugin's **Powered by Esri** and viewport-dependent imagery-provider credits visible, including on narrow screens. Do not replace them with a static Esri-only label, hide them beneath the mobile controls, or retain NAIP attribution while ArcGIS is active. Keep TxGIO/H-GAC source attribution for the independent overlay separately. See [Esri's attribution requirements](https://developers.arcgis.com/documentation/mapping-apis-and-services/deployment/basemap-attribution/).

The ten-location [visual acceptance record](imagery-quality.md#authenticated-arcgis-visual-acceptance) assesses distinguishable structures, framing, independent overlays, phone usability and readable attribution. It found clearer identification context in the sampled ArcGIS views, while retaining uncertainty from trees, shadows, street-range geocodes, missing public outlines and viewport edges. It does not establish roof ownership, source GSD, a uniform image date or surveyed area accuracy.

Live requests also exposed a local upper-LOD gap: XYZ 18/19 returned imagery while XYZ 20/21 could return 404 despite an advertised maximum 23. The implementation therefore caps raster sources at **XYZ 19**, equivalent to **camera zoom 18 for the actual 256 px source**. The deployed cap passed at Katy and Heights on desktop and DPR-3 phone: every requested imagery tile remained at XYZ 19 or below and returned 200, without ArcGIS failures. Attribution and selected independent geometry remained intact; no additional form POSTs or leads were created. This is a conservative tested-area display cap, not a native-resolution or surveyed-accuracy guarantee. See the bounded result in [verification.md](verification.md).

For private visual QA, the agreement's §3.1(d)(6)(B) permits static, unalterable output. Keep whole-application JPEG screenshots immutable and private in ignored operations storage, preserving all Esri/source attribution. Do not harvest tiles, crop imagery into a dataset, process screenshots for measurements or publish them as comparative benchmarks. Viewing the rendered application without saving an image is also sufficient for ordinary visual inspection.

The agreement's §3.1(c)(6)(F) restricts benchmarking ArcGIS availability, performance or functionality without prior written permission; §3.1(b)(6) restricts publishing benchmark results. Ordinary visual fit checks do not authorize automated load tests or public comparative benchmark claims. Use the separate authenticated acceptance record for observed imagery quality; a mocked style response verifies application behavior, not live detail. Do not substitute public demo keys or raw anonymous imagery requests if this project's credential becomes unavailable.
