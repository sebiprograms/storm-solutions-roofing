import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createInquiryHandler, createRateLimiter } from '../src/lib/inquiries';

const time = 1_800_000_000_000;
const origin = 'https://storm.example';
const propertyAddress = '123 Example Street, Unit 2, Houston, TX 77001';
const valid = {
  name: 'Test Homeowner',
  phone: '(713) 555-0123',
  email: 'HOMEOWNER@example.test',
  service: 'standing-seam-metal-roofing',
  address: `  ${propertyAddress}  `,
  details: 'A metal roof assessment.',
  consent: true,
  website: '',
  startedAt: time - 10_000,
};
const env = {
  NODE_ENV: 'production',
  SITE_URL: origin,
  LEAD_WEBHOOK_URL: 'https://inbox.example/roofing',
  LEAD_WEBHOOK_TOKEN: 'test-token',
};
const request = (body: unknown = valid, headers: Record<string, string> = {}) =>
  new Request(`${origin}/api/inquiries`, {
    method: 'POST',
    headers: {
      origin,
      'content-type': 'application/json',
      'x-forwarded-for': '192.0.2.1',
      ...headers,
    },
    body: JSON.stringify(body),
  });
const neverDeliver: typeof fetch = async () => {
  throw new Error('Unexpected external request');
};
const handler = (options: Partial<Parameters<typeof createInquiryHandler>[0]> = {}) =>
  createInquiryHandler({ env, now: () => time, fetchImpl: neverDeliver, ...options });

// Test the HTTP boundary and delivery contract rather than duplicating schema internals.
test('accepts only after the webhook confirms; sends normalized JSON without spam fields', async () => {
  let calls = 0;
  const submit = handler({
    makeId: () => 'test-inquiry-id',
    fetchImpl: async (url, options) => {
      calls++;
      assert.equal(url, env.LEAD_WEBHOOK_URL);
      assert.equal(options?.method, 'POST');
      assert.equal(options?.redirect, 'error');
      const headers = new Headers(options?.headers);
      assert.equal(headers.get('authorization'), 'Bearer test-token');
      assert.equal(headers.get('idempotency-key'), 'test-inquiry-id');
      assert.ok(options?.signal instanceof AbortSignal);
      const sent = JSON.parse(String(options?.body));
      assert.equal(sent.inquiry.email, 'homeowner@example.test');
      assert.equal(sent.inquiry.consent, true);
      assert.equal(sent.inquiry.address, propertyAddress);
      assert.equal(sent.inquiry.zip, undefined);
      assert.equal(sent.inquiryId, 'test-inquiry-id');
      assert.equal(sent.submittedAt, new Date(time).toISOString());
      assert.equal(sent.inquiry.website, undefined);
      assert.equal(sent.inquiry.startedAt, undefined);
      return new Response(null, { status: 202 });
    },
  });
  const response = await submit(request());
  assert.equal(response.status, 202);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const result = await response.json();
  assert.equal(result.ok, true);
  assert.match(result.message, /not an appointment confirmation/);
  assert.equal(calls, 1);
});

test('rejects invalid fields together, including missing consent, without echoing personal data', async () => {
  const response = await handler()(
    request({
      ...valid,
      name: 'x',
      email: 'private-bad-email',
      phone: 'private-bad-phone',
      address: '   ',
      service: 'invented-service',
      consent: false,
    }),
  );
  assert.equal(response.status, 400);
  const result = await response.json();
  for (const field of ['name', 'email', 'phone', 'address', 'service', 'consent'])
    assert.equal(typeof result.errors[field], 'string');
  const output = JSON.stringify(result);
  assert.doesNotMatch(output, /private-bad|invented-service/);
  assert.equal(result.ok, false);
});

test('property roofing enquiries preserve their category through webhook delivery', async () => {
  for (const service of ['residential-roofing', 'multi-family-roofing', 'commercial-roofing']) {
    let deliveredService: string | undefined;
    const submit = handler({
      fetchImpl: async (_url, options) => {
        deliveredService = JSON.parse(String(options?.body)).inquiry.service;
        return new Response(null, { status: 202 });
      },
    });
    const response = await submit(request({ ...valid, service }));
    assert.equal(response.status, 202);
    assert.equal(deliveredService, service);
  }
});

test('rejects unknown request fields instead of forwarding unvalidated data', async () => {
  for (const extra of [{ admin: true }, { zip: '77001' }]) {
    const response = await handler()(request({ ...valid, ...extra }));
    assert.equal(response.status, 400);
  }
});

test('invalid property addresses never reach delivery or local capture', async () => {
  for (const deliveryEnv of [env, { NODE_ENV: 'development', LEAD_DELIVERY_MODE: 'local' }]) {
    let deliveries = 0;
    let captures = 0;
    const submit = handler({
      env: deliveryEnv,
      fetchImpl: async () => {
        deliveries++;
        return new Response(null, { status: 202 });
      },
      captureLocal: async () => {
        captures++;
      },
    });
    for (const address of [undefined, '   ', '1234', 'private-address-'.repeat(21)]) {
      const response = await submit(request({ ...valid, address }));
      assert.equal(response.status, 400);
      const result = await response.json();
      assert.equal(typeof result.errors.address, 'string');
      assert.doesNotMatch(JSON.stringify(result), /private-address-/);
    }
    assert.equal(deliveries, 0);
    assert.equal(captures, 0);
  }
});

test('rejects wrong or missing origin before any delivery', async () => {
  assert.equal(
    (await handler()(request(valid, { origin: 'https://attacker.example' }))).status,
    403,
  );
  const noOrigin = request();
  noOrigin.headers.delete('origin');
  assert.equal((await handler()(noOrigin)).status, 403);
  assert.equal((await handler()(request(valid, { origin: 'null' }))).status, 403);
});

test('configured public origin supports an internal reverse-proxy request URL', async () => {
  const submit = handler({ fetchImpl: async () => new Response(null, { status: 204 }) });
  const incoming = new Request('http://internal:3000/api/inquiries', {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json' },
    body: JSON.stringify(valid),
  });
  assert.equal((await submit(incoming)).status, 202);
});

test('unconfigured development origin falls back to the request URL origin', async () => {
  const response = await handler({ env: { NODE_ENV: 'development' } })(request());
  assert.equal(response.status, 503); // origin accepted; missing delivery correctly fails
});

test('rejects malformed JSON and unsupported media types', async () => {
  const malformed = new Request(`${origin}/api/inquiries`, {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json' },
    body: '{',
  });
  assert.equal((await handler()(malformed)).status, 400);
  assert.equal((await handler()(request(valid, { 'content-type': 'text/plain' }))).status, 415);
});

test('rejects large request bodies, including a stream with no content-length', async () => {
  const announced = request(valid, { 'content-length': '17000' });
  assert.equal((await handler()(announced)).status, 413);
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode('x'.repeat(17_000)));
      controller.close();
    },
  });
  const incoming = new Request(`${origin}/api/inquiries`, {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json' },
    body: stream,
    duplex: 'half',
  } as RequestInit & { duplex: 'half' });
  assert.equal((await handler()(incoming)).status, 413);
});

test('rejects honeypot input and implausible form timing without claiming success', async () => {
  for (const body of [
    { ...valid, website: 'https://spam.example' },
    { ...valid, startedAt: time - 100 },
    { ...valid, startedAt: time + 100_000 },
    { ...valid, startedAt: time - 86_400_001 },
  ]) {
    const response = await handler()(request(body));
    assert.equal(response.status, 400);
    assert.equal((await response.json()).ok, false);
  }
});

test('refuses delivery when production endpoint is missing or insecure', async () => {
  for (const endpoint of [
    undefined,
    '',
    'http://inbox.example',
    'not-a-url',
    'https://user:secret@inbox.example',
  ]) {
    const response = await handler({ env: { ...env, LEAD_WEBHOOK_URL: endpoint } })(request());
    assert.equal(response.status, 503);
    assert.equal((await response.json()).ok, false);
  }
});

test('webhook rejection, network failure and timeout are truthful retryable failures', async () => {
  for (const fetchImpl of [
    async () => new Response('recipient internal diagnostics', { status: 500 }),
    async () => {
      throw new TypeError('sensitive network diagnostic');
    },
    async () => {
      throw new DOMException('timeout', 'TimeoutError');
    },
  ]) {
    const response = await handler({ fetchImpl })(request());
    assert.equal(response.status, 503);
    const result = await response.json();
    assert.equal(result.ok, false);
    assert.doesNotMatch(JSON.stringify(result), /diagnostic|recipient|sensitive/);
  }
});

test('local capture is explicit, truthful, and impossible to activate in production', async () => {
  let captured = false;
  const captureLocal = async (_id: string, payload: object) => {
    captured = true;
    assert.ok('inquiry' in payload);
    const inquiry = payload.inquiry as Record<string, unknown>;
    assert.equal(inquiry.address, propertyAddress);
    assert.equal(inquiry.zip, undefined);
  };
  const local = handler({
    env: { NODE_ENV: 'development', LEAD_DELIVERY_MODE: 'local' },
    captureLocal,
  });
  const response = await local(request());
  assert.equal(response.status, 202);
  assert.match((await response.json()).message, /has not been sent to Storm Solutions/);
  assert.equal(captured, true);
  captured = false;
  const production = handler({
    env: { NODE_ENV: 'production', LEAD_DELIVERY_MODE: 'local' },
    captureLocal,
  });
  assert.equal((await production(request())).status, 503);
  assert.equal(captured, false);
});

test('local storage failure never reports successful delivery', async () => {
  const response = await handler({
    env: { NODE_ENV: 'development', LEAD_DELIVERY_MODE: 'local' },
    captureLocal: async () => {
      throw new Error('disk unavailable');
    },
  })(request());
  assert.equal(response.status, 503);
});

test('rate limit returns Retry-After, recovers after expiry, and does not block a different client', async () => {
  let clock = time;
  const submit = handler({
    now: () => clock,
    rateLimiter: createRateLimiter({ limit: 2, windowMs: 60_000 }),
    fetchImpl: async () => new Response(null, { status: 202 }),
  });
  assert.equal((await submit(request())).status, 202);
  assert.equal((await submit(request())).status, 202);
  const blocked = await submit(request());
  assert.equal(blocked.status, 429);
  assert.equal(blocked.headers.get('retry-after'), '60');
  assert.equal((await submit(request(valid, { 'x-forwarded-for': '192.0.2.2' }))).status, 202);
  clock += 60_000;
  assert.equal((await submit(request())).status, 202);
});

test('rate limiter bounds memory without evicting an active client limit', () => {
  const limit = createRateLimiter({ limit: 1, maxEntries: 1, windowMs: 1_000 });
  assert.equal(limit('first', time).allowed, true);
  assert.equal(limit('second', time).allowed, false);
  assert.equal(limit('first', time).allowed, false);
  assert.equal(limit('second', time + 1_000).allowed, true);
});

test('Next development accepts equivalent loopback hosts but keeps production and configured origins strict', async () => {
  const incoming = () =>
    new Request('http://localhost:3000/api/inquiries', {
      method: 'POST',
      headers: { origin: 'http://127.0.0.1:3000', 'content-type': 'application/json' },
      body: JSON.stringify(valid),
    });
  assert.equal((await handler({ env: { NODE_ENV: 'development' } })(incoming())).status, 503);
  assert.equal((await handler({ env: { NODE_ENV: 'production' } })(incoming())).status, 403);
  assert.equal(
    (
      await handler({ env: { NODE_ENV: 'development', SITE_URL: 'http://localhost:3000' } })(
        incoming(),
      )
    ).status,
    403,
  );
  const wrongPort = incoming();
  wrongPort.headers.set('origin', 'http://127.0.0.1:4000');
  assert.equal((await handler({ env: { NODE_ENV: 'development' } })(wrongPort)).status, 403);
  const external = incoming();
  external.headers.set('origin', 'https://attacker.example');
  assert.equal((await handler({ env: { NODE_ENV: 'development' } })(external)).status, 403);
});
