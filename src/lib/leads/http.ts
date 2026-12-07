import { timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { estimateSelectionSchema } from '../estimator-contract';
import { createRateLimiter } from '../inquiries';
import { getRoofMapConfiguration } from '../roof-map-provider';
import { createAddressSearch } from '../address-search';
import { getLeadDatabase } from './database';
import {
  getLeadService,
  LeadServiceError,
  ESTIMATOR_ABSOLUTE_MS,
  type LeadService,
} from './service';
import { estimatorLeadSchema, fieldErrors } from './validation';
import type { LeadEnvironment, LeadStatus } from './types';

export const ESTIMATOR_COOKIE = 'ssr_estimation';
const MAX_BODY_BYTES = 16_384;
const prelimit = createRateLimiter({ limit: 90, windowMs: 60_000 });

export function leadReply(status: number, body: object, headers?: HeadersInit) {
  const responseHeaders = new Headers({
    'Cache-Control': 'no-store, private',
    'X-Content-Type-Options': 'nosniff',
    Vary: 'Cookie',
  });
  new Headers(headers).forEach((value, name) => responseHeaders.set(name, value));
  return Response.json(body, {
    status,
    headers: responseHeaders,
  });
}

export function leadOriginAllowed(request: Request, env: LeadEnvironment) {
  try {
    const origin = request.headers.get('origin');
    if (!origin || origin === 'null') return false;
    const parsed = new URL(origin);
    if (parsed.origin !== origin) return false;
    const expected = new URL(env.SITE_URL || request.url);
    if (parsed.origin === expected.origin) return true;
    const loopback = new Set(['localhost', '127.0.0.1', '[::1]']);
    return (
      env.NODE_ENV === 'development' &&
      !env.SITE_URL &&
      loopback.has(parsed.hostname) &&
      loopback.has(expected.hostname) &&
      parsed.protocol === expected.protocol &&
      parsed.port === expected.port
    );
  } catch {
    return false;
  }
}

function clientKey(request: Request) {
  return request.headers.get('x-forwarded-for')?.split(',')[0].trim().slice(0, 128) || 'unknown';
}

export async function readLeadJson(request: Request, maxBytes = MAX_BODY_BYTES): Promise<unknown> {
  if (Number(request.headers.get('content-length')) > maxBytes) throw new RangeError();
  if (!request.body) throw new SyntaxError();
  const reader = request.body.getReader();
  let size = 0;
  const chunks: Uint8Array[] = [];
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        throw new RangeError();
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
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    throw new SyntaxError();
  }
}

function failure(error: unknown): Response {
  if (error instanceof LeadServiceError)
    return leadReply(
      error.status,
      { ok: false, message: error.message, ...(error.errors ? { errors: error.errors } : {}) },
      error.status === 409 ? { 'Retry-After': '2' } : undefined,
    );
  if (error instanceof RangeError)
    return leadReply(413, { ok: false, message: 'Please shorten this request and try again.' });
  if (error instanceof SyntaxError)
    return leadReply(400, {
      ok: false,
      message: 'We could not read this request. Please try again.',
    });
  return leadReply(503, {
    ok: false,
    message: 'We could not save your request. Please try again or call (713) 909-4794.',
  });
}

function cookieToken(request: Request) {
  const value = request.headers
    .get('cookie')
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${ESTIMATOR_COOKIE}=`))
    ?.slice(ESTIMATOR_COOKIE.length + 1);
  return value && /^[A-Za-z0-9_-]{43}$/.test(value) ? value : null;
}

function cookie(value: string, env: LeadEnvironment, clear = false) {
  return `${ESTIMATOR_COOKIE}=${value}; Path=/api/estimator; HttpOnly; SameSite=Strict; Max-Age=${clear ? 0 : Math.floor(ESTIMATOR_ABSOLUTE_MS / 1000)}${env.NODE_ENV === 'production' ? '; Secure' : ''}`;
}

type HandlerDependencies = {
  env: LeadEnvironment;
  getService?: () => Promise<LeadService>;
  now?: () => number;
  schedule?: (work: () => Promise<void>) => void;
  getAddressSearch?: () => Promise<ReturnType<typeof createAddressSearch>>;
};

export function createEstimatorHandlers({
  env,
  getService = () => getLeadService(env),
  now = Date.now,
  schedule,
  getAddressSearch = async () => createAddressSearch(await getLeadDatabase(env)),
}: HandlerDependencies) {
  function dispatch(service: LeadService) {
    try {
      schedule?.(async () => {
        try {
          await service.processOutbox(2);
        } catch {
          /* The durable outbox is retried by the protected worker. */
        }
      });
    } catch {
      // The committed lead and outbox remain accepted if scheduling is unavailable.
    }
  }

  function preflight(request: Request, write = true) {
    const rate = prelimit(clientKey(request), now());
    if (!rate.allowed)
      return leadReply(
        429,
        { ok: false, message: 'Please wait before trying again.' },
        { 'Retry-After': String(rate.retryAfter) },
      );
    if (write && !leadOriginAllowed(request, env))
      return leadReply(403, {
        ok: false,
        message: 'Please use the Storm Solutions website to submit your request.',
      });
    if (!write) {
      const origin = request.headers.get('origin');
      if (
        request.headers.get('sec-fetch-site') === 'cross-site' ||
        (origin && !leadOriginAllowed(request, env))
      )
        return leadReply(403, { ok: false, message: 'Please use the Storm Solutions website.' });
    }
    if (
      write &&
      request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json'
    )
      return leadReply(415, { ok: false, message: 'Send this request as JSON.' });
    return null;
  }

  async function sharedLimit(
    service: LeadService,
    request: Request,
    action: string,
    limit: number,
    windowMs = 15 * 60_000,
  ) {
    const result = await service.consumeRateLimit(clientKey(request), action, { limit, windowMs });
    return result.allowed
      ? null
      : leadReply(
          429,
          { ok: false, message: 'Please wait before trying again, or call us.' },
          { 'Retry-After': String(result.retryAfter) },
        );
  }

  async function protectedAction(request: Request, action: 'property' | 'estimate' | 'manual') {
    const blocked = preflight(request);
    if (blocked) return blocked;
    const token = cookieToken(request);
    if (!token)
      return leadReply(401, {
        ok: false,
        message: 'Please share your contact and property details before starting an estimate.',
      });
    try {
      const service = await getService();
      const limited = await sharedLimit(
        service,
        request,
        `estimator-${action}`,
        action === 'estimate' ? 20 : 10,
      );
      if (limited) return limited;
      if (!(await service.getSession(token)))
        return leadReply(
          401,
          {
            ok: false,
            message: 'Your estimate session has expired. Please share your details to start again.',
          },
          { 'Set-Cookie': cookie('', env, true) },
        );
      const input = await readLeadJson(request, action === 'estimate' ? 131_072 : MAX_BODY_BYTES);
      const parsed =
        action === 'estimate'
          ? estimateSelectionSchema.safeParse(input)
          : action === 'property'
            ? z.object({ retry: z.boolean().optional() }).strict().safeParse(input)
            : z.object({}).strict().safeParse(input);
      if (!parsed.success)
        return leadReply(400, {
          ok: false,
          message: 'Please check the highlighted fields.',
          errors: fieldErrors(parsed.error),
        });
      const estimation =
        action === 'property'
          ? await service.locateProperty(
              token,
              'retry' in parsed.data && parsed.data.retry === true,
            )
          : action === 'manual'
            ? await service.requestManualAssessment(token)
            : await service.completeEstimate(token, estimateSelectionSchema.parse(parsed.data));
      dispatch(service);
      return leadReply(200, { ok: true, active: true, estimation });
    } catch (error) {
      return failure(error);
    }
  }

  return {
    async addresses(request: Request) {
      const blocked = preflight(request, false);
      if (blocked) return blocked;
      const enabled = env.ADDRESS_AUTOCOMPLETE_ENABLED === 'true';
      if (!enabled)
        return leadReply(200, { ok: true, enabled: false, available: false, suggestions: [] });
      const query = new URL(request.url).searchParams.get('q') ?? '';
      if (query.length > 160)
        return leadReply(400, {
          ok: false,
          enabled: true,
          available: true,
          suggestions: [],
          message: 'Use a shorter address to search.',
        });
      try {
        const service = await getService();
        const limited = await sharedLimit(service, request, 'address-search', 90, 60_000);
        if (limited) return limited;
        const search = await getAddressSearch();
        const available = await search.status();
        if (!available)
          return leadReply(query ? 503 : 200, {
            ok: !query,
            enabled: true,
            available: false,
            suggestions: [],
            message: 'Address search is temporarily unavailable. Please try again or call us.',
          });
        return leadReply(200, {
          ok: true,
          enabled: true,
          available: true,
          suggestions: query ? await search.search(query) : [],
        });
      } catch {
        return leadReply(503, {
          ok: false,
          enabled: true,
          available: false,
          suggestions: [],
          message: 'Address search is temporarily unavailable. Please try again or call us.',
        });
      }
    },
    async leads(request: Request) {
      const blocked = preflight(request);
      if (blocked) return blocked;
      try {
        const input = await readLeadJson(request);
        const parsed = estimatorLeadSchema.safeParse(input);
        if (!parsed.success)
          return leadReply(400, {
            ok: false,
            message: 'Please check the highlighted fields.',
            errors: fieldErrors(parsed.error),
          });
        const { website, startedAt, ...lead } = parsed.data;
        if (website || now() - startedAt < 1_000 || now() - startedAt > ESTIMATOR_ABSOLUTE_MS)
          return leadReply(400, {
            ok: false,
            message: 'We could not verify this request. Please refresh and try again.',
          });
        const service = await getService();
        const limited = await sharedLimit(service, request, 'estimator-create', 5);
        if (limited) return limited;
        const result = await service.startEstimator({
          ...lead,
          source: 'instant_estimate',
          service: 'roofing-estimate',
        });
        dispatch(service);
        return leadReply(
          201,
          { ok: true, active: true, estimation: result.estimation },
          { 'Set-Cookie': cookie(result.token, env) },
        );
      } catch (error) {
        return failure(error);
      }
    },
    async session(request: Request) {
      const blocked = preflight(request, false);
      if (blocked) return blocked;
      const token = cookieToken(request);
      if (!token) return leadReply(200, { ok: true, active: false });
      try {
        const service = await getService();
        const limited = await sharedLimit(service, request, 'estimator-session', 90, 60_000);
        if (limited) return limited;
        const estimation = await service.getSession(token);
        return estimation
          ? leadReply(200, { ok: true, active: true, estimation })
          : leadReply(200, { ok: true, active: false }, { 'Set-Cookie': cookie('', env, true) });
      } catch (error) {
        return failure(error);
      }
    },
    async mapConfiguration(request: Request) {
      const blocked = preflight(request, false);
      if (blocked) return blocked;
      if (request.headers.get('sec-fetch-site') === 'same-site')
        return leadReply(403, { ok: false, message: 'Please use the Storm Solutions website.' });
      const token = cookieToken(request);
      if (!token)
        return leadReply(401, {
          ok: false,
          message: 'Please share your contact and property details before starting an estimate.',
        });
      const contentLength = request.headers.get('content-length');
      if (
        request.body ||
        (contentLength !== null && contentLength.trim() !== '0') ||
        request.headers.has('transfer-encoding')
      )
        return leadReply(400, { ok: false, message: 'This request does not accept a body.' });
      try {
        const service = await getService();
        const limited = await sharedLimit(service, request, 'estimator-map-config', 30, 60_000);
        if (limited) return limited;
        if (!(await service.getSession(token)))
          return leadReply(
            401,
            {
              ok: false,
              message:
                'Your estimate session has expired. Please share your details to start again.',
            },
            { 'Set-Cookie': cookie('', env, true) },
          );
        return leadReply(200, { ok: true, configuration: getRoofMapConfiguration(env) });
      } catch (error) {
        return failure(error);
      }
    },
    property: (request: Request) => protectedAction(request, 'property'),
    estimate: (request: Request) => protectedAction(request, 'estimate'),
    manual: (request: Request) => protectedAction(request, 'manual'),
  };
}

export function authorizedLeadJob(request: Request, configured?: string) {
  if (!configured || configured.length < 32) return false;
  const supplied = request.headers.get('authorization')?.replace(/^Bearer /, '') ?? '';
  const expected = Buffer.from(configured);
  const candidate = Buffer.from(supplied);
  return expected.length === candidate.length && timingSafeEqual(expected, candidate);
}

export function createInternalLeadHandlers({
  env,
  getService = () => getLeadService(env),
}: HandlerDependencies) {
  const denied = () => leadReply(404, { ok: false, message: 'Not found.' });
  return {
    async jobs(request: Request) {
      if (!authorizedLeadJob(request, env.LEAD_JOBS_TOKEN || env.CRON_SECRET)) return denied();
      try {
        const service = await getService();
        const abandoned = await service.expireSessions();
        const outbox = await service.processOutbox(5);
        return leadReply(200, { ok: true, abandoned, outbox });
      } catch (error) {
        return failure(error);
      }
    },
    async manage(request: Request) {
      if (!authorizedLeadJob(request, env.LEAD_ADMIN_TOKEN)) return denied();
      try {
        const service = await getService();
        if (request.method === 'PATCH') {
          const parsed = z
            .object({
              leadId: z.uuid(),
              status: z.enum([
                'new_lead',
                'estimator_started',
                'property_located',
                'estimate_completed',
                'estimator_abandoned',
                'contacted',
                'inspection_scheduled',
                'quote_provided',
                'won',
                'lost',
              ]),
            })
            .strict()
            .safeParse(await readLeadJson(request));
          if (!parsed.success)
            return leadReply(400, { ok: false, message: 'Choose a valid lead and status.' });
          const lead = await service.setLeadStatus(parsed.data.leadId, parsed.data.status);
          return leadReply(200, { ok: true, lead });
        }
        const url = new URL(request.url);
        await service.expireSessions();
        const leadId = url.searchParams.get('leadId');
        if (leadId) {
          const lead = await service.findLead(leadId);
          return lead ? leadReply(200, { ok: true, lead }) : denied();
        }
        const limit = Number(url.searchParams.get('limit') || 50);
        if (!Number.isInteger(limit) || limit < 1 || limit > 100)
          return leadReply(400, { ok: false, message: 'Choose a limit between 1 and 100.' });
        const status = url.searchParams.get('status') || undefined;
        const statuses = [
          'new_lead',
          'estimator_started',
          'property_located',
          'estimate_completed',
          'estimator_abandoned',
          'contacted',
          'inspection_scheduled',
          'quote_provided',
          'won',
          'lost',
        ];
        if (status && !statuses.includes(status))
          return leadReply(400, { ok: false, message: 'Choose a valid lead status.' });
        const result = await service.listLeads({
          limit,
          status: status as LeadStatus | undefined,
          cursor: url.searchParams.get('cursor') || undefined,
        });
        return leadReply(200, { ok: true, ...result });
      } catch (error) {
        return failure(error);
      }
    },
  };
}
