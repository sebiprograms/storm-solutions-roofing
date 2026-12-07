import { z } from 'zod';
import { inquiryServiceSlugs } from './services';
import { leadAttributionSchema } from './lead-attribution';
import { getLeadService, type LeadService } from './leads/service';
import type { LeadEnvironment } from './leads/types';

const MAX_BODY_BYTES = 16_384;
const MIN_FILL_TIME_MS = 2_000;
const MAX_FILL_TIME_MS = 86_400_000;
const DELIVERY_ERROR = 'We could not send your inquiry. Please try again or call (713) 909-4794.';

export const inquirySchema = z
  .object({
    name: z.string().trim().min(2, 'Enter your name.').max(100, 'Use 100 characters or fewer.'),
    phone: z
      .string()
      .trim()
      .max(30, 'Enter a valid phone number.')
      .refine(
        (value) =>
          /^[+\d\s().-]+$/.test(value) &&
          value.replace(/\D/g, '').length >= 10 &&
          value.replace(/\D/g, '').length <= 15,
        'Enter a phone number with 10 to 15 digits.',
      ),
    email: z
      .email('Enter a valid email address.')
      .max(254, 'Enter a valid email address.')
      .transform((value) => value.toLowerCase()),
    service: z.enum(inquiryServiceSlugs, { error: 'Choose a service.' }),
    address: z
      .string()
      .trim()
      .min(5, 'Enter the property address.')
      .max(300, 'Use 300 characters or fewer.'),
    details: z.string().trim().max(3000, 'Use 3,000 characters or fewer.').optional().default(''),
    consent: z.literal(true, { error: 'Please agree to be contacted about your inquiry.' }),
    website: z.string().max(200).optional().default(''),
    startedAt: z.number().int().positive(),
    requestId: z.uuid().optional(),
    attribution: leadAttributionSchema.optional(),
  })
  .strict();

export type Inquiry = Pick<
  z.infer<typeof inquirySchema>,
  'name' | 'phone' | 'email' | 'service' | 'address' | 'details' | 'consent'
>;

type Environment = LeadEnvironment;
type InquiryLeadService = Pick<LeadService, 'createLead' | 'consumeRateLimit'>;

type RateLimitResult = { allowed: boolean; retryAfter: number };
type RateLimiter = (key: string, now: number) => RateLimitResult;

/** Local safety net. A shared perimeter limit is required for multi-instance production. */
export function createRateLimiter({
  limit = 5,
  windowMs = 15 * 60_000,
  maxEntries = 5_000,
} = {}): RateLimiter {
  const entries = new Map<string, { count: number; resetAt: number }>();
  return (key, now) => {
    for (const [entryKey, entry] of entries) {
      if (entry.resetAt <= now) entries.delete(entryKey);
    }
    const entry = entries.get(key);
    if (entry) {
      if (entry.count >= limit)
        return { allowed: false, retryAfter: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)) };
      entry.count += 1;
      return { allowed: true, retryAfter: 0 };
    }
    // Do not evict live limits: fail closed at the fixed memory bound.
    if (entries.size >= maxEntries) return { allowed: false, retryAfter: 60 };
    entries.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfter: 0 };
  };
}

function reply(
  status: number,
  message: string,
  errors?: Record<string, string>,
  headers?: HeadersInit,
  leadId?: string,
) {
  return Response.json(
    { ok: status === 202, message, ...(errors ? { errors } : {}), ...(leadId ? { leadId } : {}) },
    {
      status,
      headers: { 'Cache-Control': 'no-store', ...headers },
    },
  );
}

async function readBoundedJson(request: Request) {
  if (Number(request.headers.get('content-length')) > MAX_BODY_BYTES)
    throw new RangeError('body too large');
  if (!request.body) throw new SyntaxError('empty body');
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY_BYTES) {
        await reader.cancel();
        throw new RangeError('body too large');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as unknown;
}

function originAllowed(request: Request, siteUrl?: string, development = false) {
  try {
    const origin = request.headers.get('origin');
    if (!origin || origin === 'null') return false;
    // An explicit public origin also works behind a reverse proxy with an internal request URL.
    const expected = siteUrl ? new URL(siteUrl).origin : new URL(request.url).origin;
    const incoming = new URL(origin);
    if (incoming.origin !== origin) return false;
    if (origin === expected) return true;
    // Next dev normalizes the internal URL to localhost even on a 127.0.0.1 listener.
    const internal = new URL(expected);
    const loopback = new Set(['localhost', '127.0.0.1', '[::1]']);
    return (
      development &&
      !siteUrl &&
      loopback.has(internal.hostname) &&
      loopback.has(incoming.hostname) &&
      incoming.protocol === internal.protocol &&
      incoming.port === internal.port
    );
  } catch {
    return false;
  }
}

type HandlerOptions = {
  env: Environment;
  now?: () => number;
  rateLimiter?: RateLimiter;
  getService?: () => Promise<InquiryLeadService>;
  onSaved?: () => void;
};

export function createInquiryHandler({
  env,
  now = Date.now,
  rateLimiter = createRateLimiter(),
  getService = () => getLeadService(env),
  onSaved,
}: HandlerOptions) {
  return async (request: Request): Promise<Response> => {
    if (!originAllowed(request, env.SITE_URL, env.NODE_ENV === 'development'))
      return reply(403, 'Please submit this form from the Storm Solutions website.');
    if (
      request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json'
    )
      return reply(415, 'Send the inquiry as JSON.');

    // The hosting proxy must overwrite this header; never trust client-supplied forwarding headers at the perimeter.
    const clientKey =
      request.headers.get('x-forwarded-for')?.split(',')[0].trim().slice(0, 128) || 'unknown';
    const time = now();
    const rate = rateLimiter(clientKey, time);
    if (!rate.allowed)
      return reply(
        429,
        'Too many attempts. Please wait before trying again, or call us.',
        undefined,
        { 'Retry-After': String(rate.retryAfter) },
      );

    let input: unknown;
    try {
      input = await readBoundedJson(request);
    } catch (error) {
      return error instanceof RangeError
        ? reply(413, 'Your inquiry is too large. Please shorten your message.')
        : reply(400, 'We could not read your inquiry. Please try again.');
    }
    const parsed = inquirySchema.safeParse(input);
    if (!parsed.success) {
      const errors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const field = String(issue.path[0] ?? 'form');
        // Schema failures must never echo submitted personal information.
        errors[field] ??= ['website', 'startedAt', 'form'].includes(field)
          ? 'Please refresh the page and try again.'
          : issue.message;
      }
      return reply(400, 'Please check the highlighted fields.', errors);
    }
    const { website, startedAt, requestId, attribution, ...inquiry } = parsed.data;
    if (website || time - startedAt < MIN_FILL_TIME_MS || time - startedAt > MAX_FILL_TIME_MS) {
      return reply(
        400,
        'We could not verify this submission. Please refresh the page and try again.',
      );
    }

    try {
      const service = await getService();
      const sharedRate = await service.consumeRateLimit(clientKey, 'inquiry-create');
      if (!sharedRate.allowed)
        return reply(
          429,
          'Too many attempts. Please wait before trying again, or call us.',
          undefined,
          {
            'Retry-After': String(sharedRate.retryAfter),
          },
        );
      const receipt = await service.createLead({
        name: inquiry.name,
        email: inquiry.email,
        phone: inquiry.phone,
        address: inquiry.address,
        service: inquiry.service,
        notes: inquiry.details,
        consent: inquiry.consent,
        source: 'website_inquiry',
        requestId,
        attribution,
      });
      try {
        onSaved?.();
      } catch {}
      return reply(
        202,
        receipt.localOnly
          ? 'Your request was saved for local testing. It has not been sent to Storm Solutions.'
          : 'Your inquiry has been received. Storm Solutions will follow up to discuss next steps. This is not an appointment confirmation.',
        undefined,
        undefined,
        receipt.leadId,
      );
    } catch (error) {
      if (error instanceof Error && 'status' in error && error.status === 409)
        return reply(409, 'This submission has changed. Start a new inquiry and try again.');
      return reply(503, DELIVERY_ERROR);
    }
  };
}
