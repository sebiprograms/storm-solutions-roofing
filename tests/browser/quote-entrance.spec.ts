import { expect, test, type BrowserContext, type Page } from '@playwright/test';

type EntranceSample = {
  opacity: number;
  lift: number;
  scaleX: number;
  scaleY: number;
  layoutHeight: number;
  visualHeight: number;
  animations: number;
  entered: boolean;
};

declare global {
  interface Window {
    __quoteEntranceSamples: Record<string, EntranceSample[]>;
    __quoteDocumentId: string;
  }
}

const blockedWrites = new WeakMap<BrowserContext, string[]>();

async function protectFromWrites(context: BrowserContext, baseURL?: string) {
  const writes: string[] = [];
  blockedWrites.set(context, writes);
  const protectedOrigin = process.env.QUOTE_MOTION_PROTECTED_ORIGIN;
  const token = process.env.VERCEL_OIDC_TOKEN;
  if (protectedOrigin) {
    if (new URL(baseURL ?? '').origin !== protectedOrigin)
      throw new Error('The protected test origin must exactly match its configured base URL.');
    if (!token) throw new Error('Protected preview checks require authenticated CLI execution.');
  }
  await context.route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (!['GET', 'HEAD'].includes(request.method())) {
      // Vercel's preview toolbar can attempt its own login/OPTIONS calls. They
      // are still blocked; they are not application form submissions.
      const toolbar =
        Boolean(protectedOrigin) &&
        (url.hostname === 'vercel.live' ||
          (request.method() === 'OPTIONS' &&
            (await request.allHeaders()).origin === 'https://vercel.live'));
      if (!toolbar) writes.push(`${request.method()} ${url.pathname}`);
      await route.abort('blockedbyclient');
      return;
    }
    const headers = { ...request.headers() };
    delete headers['x-vercel-trusted-oidc-idp-token'];
    if (protectedOrigin && token && url.origin === protectedOrigin) {
      headers['x-vercel-trusted-oidc-idp-token'] = token;
      try {
        // The token is sent out of band for this exact origin only. Refusing
        // automatic redirects prevents it reaching an authentication/provider URL.
        const response = await route.fetch({ headers, maxRedirects: 0 });
        await route.fulfill({ response });
      } catch {
        // Do not surface a transport error's request headers in reporter output.
        await route.abort('failed').catch(() => {});
      }
    } else await route.continue({ headers });
  });
  return writes;
}

test.beforeEach(async ({ context, page, baseURL }, testInfo) => {
  if (process.env.QUOTE_MOTION_PROTECTED_ORIGIN && testInfo.project.use.trace !== 'off')
    throw new Error('Protected deployment checks must disable traces to avoid recording headers.');
  await protectFromWrites(context, baseURL);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
});

test.afterEach(async ({ context }) => {
  expect(blockedWrites.get(context) ?? []).toEqual([]);
});

/** Observe actual first styled frames, before React hydration can change them. */
async function captureEntrance(page: Page) {
  await page.addInitScript(() => {
    window.__quoteEntranceSamples = {};
    window.__quoteDocumentId = `${Date.now()}-${Math.random()}`;
    const elements = new Map<string, Element>();
    const finished = new Set<string>();
    const deadline = performance.now() + 20_000;
    const sample = () => {
      const section = document.querySelector('[data-quote-entry]');
      // The page's grid rule confirms its render-blocking CSS is applied.
      if (section && getComputedStyle(section).display === 'grid') {
        for (const target of section.querySelectorAll<HTMLElement>('[data-quote-reveal]')) {
          const name = target.dataset.quoteReveal!;
          if (elements.get(name) !== target) {
            elements.set(name, target);
            finished.delete(name);
            window.__quoteEntranceSamples[name] = [];
          }
          if (finished.has(name)) continue;
          const style = getComputedStyle(target);
          const bounds = target.getBoundingClientRect();
          // Offscreen preparation may safely rewind a finished CSS entrance.
          // Only visible frames can constitute a user-visible hydration blink.
          if (bounds.bottom <= 0 || bounds.top >= window.innerHeight) continue;
          const matrix = new DOMMatrixReadOnly(
            style.transform === 'none' ? undefined : style.transform,
          );
          const animations = target.getAnimations().length;
          const record: EntranceSample = {
            opacity: Number(style.opacity),
            lift: matrix.m42,
            scaleX: matrix.m11,
            scaleY: matrix.m22,
            layoutHeight: target.offsetHeight,
            visualHeight: bounds.height,
            animations,
            entered: target.dataset.quoteEntered === 'true',
          };
          const samples = window.__quoteEntranceSamples[name];
          if (samples.length < 500) samples.push(record);
          if (record.entered && record.opacity === 1 && animations === 0) finished.add(name);
        }
      }
      if (performance.now() < deadline) requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
}

async function expectSettled(page: Page, name: string) {
  const target = page.locator(`[data-quote-reveal="${name}"]`);
  await expect(target).toHaveCSS('opacity', '1');
  await expect(target).toHaveCSS('transform', 'none');
  await expect.poll(() => target.evaluate((element) => element.getAnimations().length)).toBe(0);
  return target;
}

async function expectActualEntrance(page: Page, name: string) {
  await expectSettled(page, name);
  const samples = await page.evaluate(
    (target) => window.__quoteEntranceSamples[target] ?? [],
    name,
  );
  expect(samples.length).toBeGreaterThan(2);
  expect(samples.some((sample) => sample.opacity > 0.01 && sample.opacity < 0.99)).toBe(true);
  expect(samples.some((sample) => sample.lift > 0.1 && sample.lift <= 20)).toBe(true);
  for (let index = 0; index < samples.length; index++) {
    const sample = samples[index];
    expect(sample.scaleX).toBeCloseTo(1, 4);
    expect(sample.scaleY).toBeCloseTo(1, 4);
    expect(Math.abs(sample.visualHeight - sample.layoutHeight)).toBeLessThanOrEqual(1);
    if (index > 0)
      expect(sample.opacity + 0.002).toBeGreaterThanOrEqual(samples[index - 1].opacity);
  }
  expect(samples.at(-1)?.opacity).toBe(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()!.width,
  );
}

test('direct load and refresh fade and rise once without a hydration blink', async ({ page }) => {
  await captureEntrance(page);
  // The CSS entrance must remain correct when client hydration arrives later.
  await page.route('**/_next/**', async (route) => {
    if (route.request().resourceType() === 'script')
      await new Promise((resolve) => setTimeout(resolve, 900));
    await route.fallback();
  });
  await page.goto('/contact', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('.mobile-menu[data-animated="true"]')).toHaveCount(1);
  await expectActualEntrance(page, 'intro');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('.mobile-menu[data-animated="true"]')).toHaveCount(1);
  await expectActualEntrance(page, 'intro');
});

test('the homepage quote link performs client navigation and shows the same entrance', async ({
  page,
}) => {
  await captureEntrance(page);
  await page.goto('/');
  await expect(page.locator('.mobile-menu[data-animated="true"]')).toHaveCount(1);
  const documentId = await page.evaluate(() => window.__quoteDocumentId);
  await page.locator('.hero-actions a[href="/contact"]').click();
  await expect(page).toHaveURL('/contact');
  expect(await page.evaluate(() => window.__quoteDocumentId)).toBe(documentId);
  await expectActualEntrance(page, 'intro');
});

test('the form enters once and focus keeps it visible after blur and scrolling', async ({
  page,
  isMobile,
}) => {
  await captureEntrance(page);
  await page.goto('/contact');
  const form = page.locator('[data-quote-reveal="form"]');
  if (isMobile) {
    await expect
      .poll(() => form.evaluate((element) => element.getAnimations()[0]?.playState))
      .toBe('paused');
    await form.evaluate((element) =>
      element.scrollIntoView({ behavior: 'instant', block: 'center' }),
    );
  }
  await expectActualEntrance(page, 'form');
  const input = page.locator('#inquiry-name');
  await input.fill('Motion browser fixture');
  await input.blur();
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await form.scrollIntoViewIfNeeded();
  await expectSettled(page, 'form');

  // Focus must also immediately reveal a newly prepared below-fold target.
  await page.reload();
  await expect(page.locator('#inquiry-name')).toBeVisible();
  await page
    .locator('#inquiry-name')
    .evaluate((element: HTMLInputElement) => element.focus({ preventScroll: true }));
  await expectSettled(page, 'form');
  await page.locator('#inquiry-name').blur();
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  await expectSettled(page, 'form');
});

test('reduced motion shows every section immediately and preserves service preselection', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/contact?service=asphalt-shingle-roofing');
  await expect(page.locator('#inquiry-service')).toHaveValue('asphalt-shingle-roofing');
  const targets = page.locator('[data-quote-reveal]');
  await expect(targets).toHaveCount(7);
  for (const target of await targets.all()) {
    await expect(target).toHaveCSS('opacity', '1');
    await expect(target).toHaveCSS('transform', 'none');
    expect(await target.evaluate((element) => element.getAnimations().length)).toBe(0);
  }
});

test('contact information and the no-JavaScript inquiry fallback stay readable', async ({
  browser,
  baseURL,
  isMobile,
}) => {
  const context = await browser.newContext({
    baseURL,
    javaScriptEnabled: false,
    viewport: isMobile ? { width: 390, height: 844 } : { width: 1440, height: 1000 },
  });
  const writes = await protectFromWrites(context, baseURL);
  try {
    const page = await context.newPage();
    await page.goto('/contact');
    await expect(page.locator('[data-quote-reveal="intro"]')).toHaveCSS('opacity', '1');
    await expect(page.locator('.contact-phone')).toBeVisible();
    await expect(page.locator('.contact-email')).toBeVisible();
    await expect(page.getByText(/Online inquiries need JavaScript/)).toBeVisible();
    await expect(page.locator('[data-quote-reveal="form"]')).toHaveCSS('opacity', '1');
    expect(writes).toEqual([]);
  } finally {
    await context.close();
  }
});

test('hash entry and browser restoration leave the inspection form visible and usable', async ({
  page,
}) => {
  await page.goto('/contact?service=asphalt-shingle-roofing#inspection');
  const input = page.locator('#inquiry-name');
  await input.fill('Restoration motion fixture');
  await expectSettled(page, 'form');
  await expect(page.locator('#inquiry-service')).toHaveValue('asphalt-shingle-roofing');
  await page.goto('/');
  await page.goBack({ waitUntil: 'domcontentloaded' });
  await expect(page).toHaveURL(/\/contact\?service=asphalt-shingle-roofing#inspection$/);
  await page.locator('#inquiry-name').focus();
  await expectSettled(page, 'form');
  await expect(page.locator('#inquiry-name')).toBeEditable();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()!.width,
  );
});
