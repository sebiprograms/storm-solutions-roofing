import { expect, test } from '@playwright/test';

for (const width of [390, 1440]) {
  test(`What to expect fades and rises once after refresh at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/');
    await page.reload();
    const section = page.locator('#process[data-section-entry]');
    const heading = section.locator('.process-heading');
    await expect(heading).toHaveCSS('opacity', '0');
    expect(await heading.evaluate((element) => element.getAnimations().length)).toBe(1);
    await heading.evaluate((element) => {
      window.scrollTo({
        top: element.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.6,
        behavior: 'instant',
      });
    });
    await expect
      .poll(() => heading.evaluate((element) => element.getAnimations()[0]?.playState))
      .toBe('running');
    const incoming = await heading.evaluate((element) => {
      const animation = element.getAnimations()[0];
      animation.pause();
      animation.currentTime = 155;
      const style = getComputedStyle(element);
      const matrix = new DOMMatrixReadOnly(style.transform);
      return { opacity: Number(style.opacity), rise: matrix.m42, scale: matrix.m11 };
    });
    expect(incoming.opacity).toBeGreaterThan(0);
    expect(incoming.opacity).toBeLessThan(1);
    expect(incoming.rise).toBeGreaterThan(0);
    expect(incoming.rise).toBeLessThan(20);
    expect(incoming.scale).toBe(1);
    await heading.evaluate((element) => element.getAnimations()[0].finish());
    await expect(heading).toHaveCSS('opacity', '1');
    await expect(heading).toHaveCSS('transform', 'none');
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await heading.evaluate((element) =>
      window.scrollTo({
        top: element.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.6,
        behavior: 'instant',
      }),
    );
    expect(await heading.evaluate((element) => element.getAnimations().length)).toBe(0);
    await expect(heading).toHaveCSS('opacity', '1');
    expect(await section.locator('ol li').count()).toBe(3);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
  });
}

test('direct fragment entry leaves What to expect readable while the page settles', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/#process');
  await expect(page.locator('.mobile-menu')).toHaveAttribute('data-animated', 'true');
  await expect(page.locator('#process h2')).toBeInViewport();
  for (const target of await page.locator('#process [data-section-reveal]').all()) {
    await expect(target).toHaveCSS('opacity', '1');
    await expect(target).toHaveCSS('transform', 'none');
    expect(await target.evaluate((element) => element.getAnimations().length)).toBe(0);
  }
});

test('What to expect remains visible when motion is reduced and after the preference changes', async ({
  page,
}) => {
  await page.goto('/');
  const targets = page.locator('#process [data-section-reveal]');
  await expect(targets).toHaveCount(4);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const target of await targets.all()) {
    await expect(target).toHaveCSS('opacity', '1');
    await expect(target).toHaveCSS('transform', 'none');
    expect(await target.evaluate((element) => element.getAnimations().length)).toBe(0);
  }
  await page.goto('/#process');
  await expect(page.locator('#process h2')).toBeInViewport();
  for (const target of await targets.all()) {
    await expect(target).toHaveCSS('opacity', '1');
    expect(await target.evaluate((element) => element.getAnimations().length)).toBe(0);
  }
});

test('What to expect stays visible and readable without JavaScript', async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    baseURL,
    javaScriptEnabled: false,
    viewport: { width: 390, height: 1000 },
  });
  try {
    const page = await context.newPage();
    await page.goto('/#process');
    const section = page.locator('#process');
    await expect(
      section.getByRole('heading', { name: 'What to expect', exact: true }),
    ).toBeVisible();
    for (const target of await section.locator('[data-section-reveal]').all()) {
      await expect(target).toHaveCSS('opacity', '1');
      await expect(target).toHaveCSS('transform', 'none');
    }
    await expect(section.locator('ol li')).toHaveCount(3);
  } finally {
    await context.close();
  }
});
