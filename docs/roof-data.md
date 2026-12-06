# Roof data and estimator pricing

Reviewed 6 December 2026. The estimator runs deterministic geometry and arithmetic. It does not call an LLM or consume GPT tokens.

## Data paths

The backend must persist the lead and authorize its estimation session before calling `locateProperty`. The submitted structured address is reused; no address, contact detail, provider credential or session token belongs in a customer URL.

1. **A licensed measurement service** can be connected through `ROOF_PROPERTY_PROVIDER_URL`. The server sends one JSON POST containing only the property address and validates the normalized response. Enable this path only after confirming the provider contract permits this website to display the outline and retain the measurements, source and derived estimate in the CRM. Set `ROOF_PROPERTY_PROVIDER_LICENSE_CONFIRMED=true`, a source name and a public source/license URL after that review. The optional bearer token remains server-only.
2. **Open geographic data** uses the U.S. Census Bureau's single-row batch POST geocoder and an explicitly configured owned or contracted Overpass endpoint. The Census point is interpolated along a street address range. It is used to search the area, never treated as a roof measurement or as evidence that the nearest building is correct. An OSM building is accepted only when its address tags match, or a matching address node lies inside exactly one building polygon. Missing, ambiguous, open, self-intersecting or unsupported geometry produces a manual assessment.
3. **Manual assessment** retains the saved lead when either service is unavailable or the result is unreliable. No building or price is fabricated. If geocoding succeeds but outline lookup fails, its approximate location and the interpolation assumption remain available to the team.

The public Overpass instances are not the production backend. Their [resource-use guidance](https://dev.overpass-api.de/overpass-doc/en/preface/commons.html) specifically identifies depending on public instances as an app backend as problematic. Configure an owned or contracted endpoint in `ROOF_FOOTPRINT_OVERPASS_URL`. Do not silently rotate public mirrors when a query is rejected.

[Census geocoder documentation](https://geocoding.geo.census.gov/geocoder/Geocoding_Services_API.html) describes both interpolation and the batch POST format. A live request using the Census Bureau's published headquarters example returned an exact address match during implementation. That proves endpoint availability, not coverage or accuracy for every Houston roof.

[OpenStreetMap data is licensed under ODbL](https://www.openstreetmap.org/copyright). The customer interface must show the returned attribution link whenever it displays an OSM outline, and any future export of the data must preserve its source/license information. Customer contact information is separate from the geographic source data. Review ODbL obligations before publicly redistributing a database of outlines.

### Normalized licensed-service response

The configured adapter accepts the following JSON response. Coordinates are decimal degrees; the footprint is a closed ring of 4–500 latitude/longitude objects, with the last point equal to the first. The server calculates its area from the polygon rather than trusting a supplied bounding box or client-entered area. Optional roof surface area and slope must come from data the provider is permitted to supply and retain.

```ts
{
  address: { line1, city, state, postalCode },
  coordinates: { latitude, longitude },
  footprint: [
    { latitude, longitude },
    // Remaining ring vertices, ending at the first vertex.
  ],
  roofAreaSqFt?: number,
  pitchRise?: number, // Rise in inches per 12 inches of horizontal run.
  confidence: 'high' | 'medium',
  assumptions?: string[]
}
```

The echoed address must match the submitted street, city, state and ZIP after conservative normalization. Geometry has to be local to the returned coordinates, within supported size limits and consistent with any measured roof area. The adapter rejects redirects and non-HTTPS/private destinations, bounds response size, uses a timeout and never sends credentials to the browser. It is an operator-configured server integration; customers cannot choose its URL.

### Practical production choices

| Option                                                                                                                    | Current commercial context                                                                                                                                                                                                                                                                                       | Integration decision                                                                                                                                                                                                                                     |
| ------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Eagleview API](https://company.eagleview.com/developer/)                                                                 | Official developer tools support aerial measurements and estimating integrations. [Published pricing](https://www.eagleview.com/pricing/) lists Bid Perfect residential reports at $18, and Premium small-roof reports from $24.25–$32.75 depending on account tier. Larger roofs and account agreements differ. | A realistic provider to evaluate for a JobNimbus-connected workflow. Confirm API entitlement, delivery latency, usage cost and CRM retention/display rights, then normalize the licensed response. A report price does not establish instant API access. |
| [Roofr reports](https://roofr.com/measurement-reports)                                                                    | The official measurements page advertises reports from $13 and delivery as fast as two hours; [plan details](https://roofr.com/pricing) affect report cost.                                                                                                                                                      | Useful for a team-reviewed estimate, not proof of a synchronous instant-measurement API. Verify account/API access and rights before building an adapter.                                                                                                |
| [Google Solar API](https://developers.google.com/maps/documentation/solar/reference/rest/v1/buildingInsights/findClosest) | The API supplies building/roof statistics with a billed Google Cloud project. Its [current policies](https://developers.google.com/maps/documentation/solar/policies) restrict storing and deriving content and impose attribution requirements.                                                                 | Not enabled by default. Indefinite CRM storage of coordinates, outlines and derived estimates needs a contract/use-case review. A successful API call alone is not permission for the requested historical CRM workflow.                                 |
| Owned or contracted regional OSM service                                                                                  | Open data has licensing obligations; operating or contracting a reliable query endpoint has its own infrastructure/service cost. Mapped-address and roof-slope coverage varies.                                                                                                                                  | Supported through the Overpass path. It has conservative fallbacks and is not a promise of complete residential roof coverage.                                                                                                                           |

No provider account, billable report order or paid resource was created by the measurement code.

## Authorized preliminary pricing

On 6 December 2026, the site owner authorized the preliminary ranges below for online estimates: **$4.50–$8.50 per roof square foot for architectural asphalt shingles and $9–$17 for standing-seam metal**. These are planning ranges based on the published market references below, not a final onsite quote or a commitment to perform work at that price. The runtime reads this schedule only from server-only configuration; no rates are hardcoded as a fallback.

| Published source                                                                                      | Architectural asphalt shingles, installed per roof sq ft | Standing-seam metal, installed per roof sq ft |
| ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------- | --------------------------------------------- |
| [Houston New Roof, October 2026](https://houstonnewroof.com/blog/roof-replacement-cost-houston-2026/) | $4.50–$6.50                                              | $9–$14                                        |
| [Houston Strong Roofing, 2026 guide](https://houstonstrongroofing.com/roof-replacement-cost-houston/) | $4.50–$8.50                                              | $9–$17                                        |
| [3D Roofs, Houston guide updated July 2026](https://www.3droofs.com/roof-replacement-cost/houston-tx) | $6.25 Class 3; $7.25 Class 4                             | $16                                           |

The authorized ranges apply to roof surface area, not living area or lot size. An onsite inspection must establish the actual measurements, materials, scope and final price. Decking damage, tear-off layers, access, roof complexity, permits and regional/service availability can change the final quote. Supplier/report charges are business costs, not a customer payment step.

Installed market rates often already include material waste. The authorized preliminary schedule therefore uses zero additional waste rather than counting it twice. The software supports an explicit 0–30% allowance if a future approved rate basis requires one. Pitch is separate: footprint area is multiplied by `sqrt(1 + (pitchRise / 12)^2)` when roof surface area is not supplied by the licensed measurement. That model assumes a uniform slope and does not measure individual facets, overhangs or repairs. A visitor-supplied slope remains an assumption. A calculated uniform-slope estimate is not labeled high confidence.

The estimator rounds the low end down and high end up to the nearest $100. It requires a confirmed, reliably identified outline and an available slope before generating a price. The same lead retains its measurements, selections, assumptions and pricing version. A final scope and price still require professional inspection; submitting the form or viewing an estimate does not book one.

### Authorized server configuration

Set this JSON in `ROOF_ESTIMATE_PRICING_JSON` on the intended deployment to enable the preliminary schedule. A configuration example in this document does not itself change deployment settings.

```json
{
  "approved": true,
  "version": "houston-preliminary-2026-12-06",
  "currency": "USD",
  "materials": {
    "asphalt-shingles": {
      "lowPerSqFt": 4.5,
      "highPerSqFt": 8.5,
      "wastePercent": 0
    },
    "standing-seam-metal": {
      "lowPerSqFt": 9,
      "highPerSqFt": 17,
      "wastePercent": 0
    }
  }
}
```

Only a reviewed schedule with `approved: true` is accepted in server-only `ROOF_ESTIMATE_PRICING_JSON`. Missing, malformed, inverted or unapproved rates produce a saved manual-pricing request with no invented dollar amount. Never put the schedule's configuration credentials or geographic-service tokens in `NEXT_PUBLIC_` variables.
