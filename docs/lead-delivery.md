# Inquiry delivery

`POST /api/inquiries` accepts JSON with `name`, `phone`, `email`, `service`, `address`, optional `details`, `consent: true`, `website: ""` (honeypot), and `startedAt` (form mount time in Unix milliseconds). The required property address is trimmed and accepts 5–300 characters. Service values are `standing-seam-metal-roofing`, `asphalt-shingle-roofing`, `roof-inspections-storm-damage`, `roof-maintenance-repairs`, or `unsure`.

The form must be submitted between two seconds and 24 hours after mounting. The body is limited to 16 KiB, including streaming/chunked requests. Validation occurs on the server regardless of browser validation. Missing consent, unknown fields, invalid contact details, honeypot input, and mismatched/missing Origin headers are rejected. Native browser JSON requests send Origin automatically. If configured, `SITE_URL` is the only allowed origin; otherwise the request URL origin is used.

Responses have `{ ok, message, errors? }`, with field messages under `errors`. Success is HTTP 202 **only after the delivery endpoint accepts the inquiry**. No appointment is booked. HTTP 400 covers invalid input/spam checks, 403 bad origin, 413 oversized body, 415 unsupported content type, 429 rate limiting (`Retry-After` included), and 503 unavailable delivery. Error responses never echo submitted personal data. The visitor's entered form values should remain available after any delivery error.

## Production configuration

Copy `.env.example` to `.env.local` for local use. Set server-only environment variables in the production runtime's secret manager; never add `NEXT_PUBLIC_` prefixes to delivery settings.

- `SITE_URL`: exact public origin, e.g. the verified company domain at migration. A reverse proxy may use an internal request URL; the explicit origin keeps public form submissions working.
- `LEAD_WEBHOOK_URL`: HTTPS endpoint controlled by the business that durably records the inquiry and delivers a notification to the verified business mailbox/CRM. The integration is provider-neutral; no account, key, paid service, or existing delivery infrastructure was supplied.
- `LEAD_WEBHOOK_TOKEN`: optional bearer credential expected by that endpoint. Set it for any endpoint that is not independently authenticated.

Webhook JSON contains `event: "roofing.inquiry"`, a UUID `inquiryId`, ISO `submittedAt`, and `inquiry` with the validated contact/service/address/details/consent fields. Receivers should read `inquiry.address`; the previous `zip` field is no longer sent. The same UUID is sent as `Idempotency-Key`. The receiver must accept/deduplicate by this key and return a 2xx response **only after durable acceptance**. It should apply its own message retention, access controls, delivery retries, and alerts. The site intentionally does not blindly retry failed POSTs; a timeout may be ambiguous, so inspect the receiver when investigating duplicates. The site does not claim exactly-once delivery.

Delivery times out after eight seconds, refuses HTTP endpoints and redirects, and fails truthfully with HTTP 503 when not configured or rejected. There is no fallback to logging personal data. The handler does not log payloads, credentials, or recipient response bodies.

## Spam and rate limiting

The built-in in-memory limiter permits five attempts per client key per 15 minutes. Expired entries are removed; memory is bounded to 5,000 entries and fails closed when full. It is a single-process safety net, resets on restart, and is **not a shared production limit**. Before deploying multiple instances, configure a shared hosting/perimeter rate limit for `POST /api/inquiries`. Ensure the trusted proxy overwrites `X-Forwarded-For`; do not let callers supply their own client key. Without a trusted header all requests share a conservative `unknown` bucket. Honeypot and timing checks reduce basic automation but are not a CAPTCHA or a guarantee against abuse.

## Local delivery verification

Set `LEAD_DELIVERY_MODE=local` in `.env.local`, run `npm run dev`, then submit the real form. This mode works only with `NODE_ENV=development`; it cannot activate a fake production delivery path. The handler writes a unique JSON file to `.local/leads/` with restrictive file permissions. Its response explicitly says that the request was saved for local testing and **has not been sent to Storm Solutions**. The directory must be ignored by Git. Delete local test submissions when finished; avoid using real customer information in tests.

Unit/handler tests inject the delivery function and clock to verify actual failure/success semantics without sending inquiries to a third party. Before launch, separately confirm a real inquiry reaches the business's durable inbox and notification destination, including delivery failure alerts. Missing production delivery credentials remain a launch dependency, while phone/email contact and the visual website remain usable.
