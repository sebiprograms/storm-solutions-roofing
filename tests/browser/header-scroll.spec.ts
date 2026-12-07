import { expect, test, type Page } from '@playwright/test';

async function scrollTo(page: Page, top: number) {
  await page.evaluate((position) => window.scrollTo({ top: position, behavior: 'instant' }), top);
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
}

async function pauseAnimationClock(page: Page) {
  await page.clock.install({ time: new Date('2026-12-07T12:00:00Z') });
  await page.clock.pauseAt(new Date('2026-12-07T12:00:01Z'));
}

async function wheel(page: Page, deltaY: number) {
  const received = page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        window.addEventListener('wheel', () => resolve(), { once: true, passive: true });
      }),
  );
  await page.mouse.wheel(0, deltaY);
  await received;
}

async function advanceScroll(page: Page, milliseconds: number) {
  await page.clock.runFor(milliseconds);
  return page.evaluate(() => window.scrollY);
}

for (const width of [390, 1440]) {
  test(`the homepage continues directly below the hero without the truck at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
    await page.goto('/');
    await expect(page.locator('[data-truck-journey], [data-truck-vehicle]')).toHaveCount(0);
    const gap = await page.locator('.hero').evaluate((hero) => {
      const next = hero.nextElementSibling!;
      return next.getBoundingClientRect().top - hero.getBoundingClientRect().bottom;
    });
    expect(Math.abs(gap)).toBeLessThanOrEqual(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
  });

  test(`the full-width sticky header lightly frosts on scroll and resets at the top at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
    await page.goto('/');
    const header = page.locator('.site-header');
    await expect(header).toHaveAttribute('data-scrolled', 'false');
    const startingBounds = (await header.boundingBox())!;
    const startingBackground = await header.evaluate(
      (element) => getComputedStyle(element).backgroundColor,
    );

    await scrollTo(page, 300);
    await expect(header).toHaveAttribute('data-scrolled', 'true');
    await expect
      .poll(() => header.evaluate((element) => getComputedStyle(element).backgroundColor))
      .not.toBe(startingBackground);
    await expect(header).toHaveCSS('backdrop-filter', /blur\(10px\)/);
    await expect
      .poll(() => header.evaluate((element) => element.getBoundingClientRect().top))
      .toBeCloseTo(0, 1);
    await expect(header).toHaveCSS('border-radius', '0px');
    await expect(header).toHaveCSS('transform', 'none');
    const scrolledBounds = (await header.boundingBox())!;
    expect(scrolledBounds.x).toBeCloseTo(0, 1);
    expect(scrolledBounds.width).toBeCloseTo(width, 1);
    expect(scrolledBounds.height).toBe(startingBounds.height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
    await expect
      .poll(() =>
        header.evaluate((element) => {
          const channels = getComputedStyle(element)
            .backgroundColor.match(/[\d.]+/g)
            ?.map(Number);
          return (
            channels?.length === 4 &&
            channels.slice(0, 3).every((channel) => channel === 255) &&
            channels[3] >= 0.64 &&
            channels[3] <= 0.68
          );
        }),
      )
      .toBe(true);

    if (width === 390) {
      const menu = page.locator('.mobile-menu');
      await menu.locator(':scope > summary').click();
      await expect(
        page
          .getByRole('navigation', { name: 'Mobile navigation' })
          .getByRole('link', { name: 'Our services', exact: true }),
      ).toBeVisible();
      await menu.locator(':scope > summary').click();
    }

    await scrollTo(page, 0);
    await expect(header).toHaveAttribute('data-scrolled', 'false');
    await expect(header).toHaveCSS('background-color', startingBackground);
    await expect(header).toHaveCSS('border-radius', '0px');
    const resetBounds = (await header.boundingBox())!;
    expect(resetBounds.x).toBeCloseTo(0, 1);
    expect(resetBounds.y).toBeCloseTo(0, 1);
    expect(resetBounds.width).toBeCloseTo(width, 1);
    expect(resetBounds.height).toBe(startingBounds.height);
  });
}

test('desktop wheel scrolling eases to the top and yields to native position changes', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await expect(page.locator('html')).toHaveClass(/\blenis\b/);
  await pauseAnimationClock(page);
  await page.mouse.move(720, 450);

  await wheel(page, 720);
  const first = await advanceScroll(page, 100);
  const second = await advanceScroll(page, 100);
  expect(first).toBeGreaterThan(20);
  expect(first).toBeLessThan(650);
  expect(second).toBeGreaterThan(first + 30);
  expect(second).toBeLessThan(720);
  const settled = await advanceScroll(page, 2200);
  expect(settled).toBeCloseTo(720, 0);

  await wheel(page, -5000);
  const nearTop = await advanceScroll(page, 100);
  const nearerTop = await advanceScroll(page, 100);
  const finalApproach = await advanceScroll(page, 100);
  expect(nearTop).toBeGreaterThan(20);
  expect(nearTop).toBeLessThan(settled - 30);
  expect(nearerTop).toBeGreaterThan(0);
  expect(nearerTop).toBeLessThan(nearTop - 15);
  expect(finalApproach).toBeGreaterThanOrEqual(0);
  expect(finalApproach).toBeLessThan(nearerTop);
  expect(nearTop - nearerTop).toBeGreaterThan(nearerTop - finalApproach);
  expect(await advanceScroll(page, 2200)).toBe(0);

  const header = page.locator('.site-header');
  await expect(header).toHaveAttribute('data-scrolled', 'false');
  expect((await header.boundingBox())!.y).toBeCloseTo(0, 1);
  await expect(page.locator('body')).toHaveCSS('transform', 'none');

  await wheel(page, 720);
  expect(await advanceScroll(page, 100)).toBeGreaterThan(20);
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        window.addEventListener('scroll', () => resolve(), { once: true, passive: true });
        window.scrollTo({ top: 0, behavior: 'instant' });
      }),
  );
  expect(await advanceScroll(page, 500)).toBe(0);
  await expect(header).toHaveAttribute('data-scrolled', 'false');
});

test('reduced motion keeps wheel scrolling native without a settling animation', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await pauseAnimationClock(page);
  await page.mouse.move(720, 450);
  await wheel(page, 720);
  const position = await advanceScroll(page, 100);
  expect(position).toBeCloseTo(720, 0);
  expect(await advanceScroll(page, 500)).toBe(position);
  await wheel(page, -5000);
  expect(await advanceScroll(page, 100)).toBe(0);
});

test('opening the quote drawer stops page momentum while the drawer scrolls independently', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 700 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await expect(page.locator('html')).toHaveClass(/\blenis\b/);
  await pauseAnimationClock(page);
  await page.mouse.move(720, 450);
  await wheel(page, 900);
  const movingPosition = await advanceScroll(page, 100);
  expect(movingPosition).toBeGreaterThan(20);
  expect(movingPosition).toBeLessThan(850);

  const trigger = page.getByRole('button', { name: 'Instant free quote', exact: true });
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Get a free roof estimate', exact: true });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel('Full name', { exact: true })).toBeVisible();
  await expect(page.locator('html')).toHaveCSS('overflow', 'hidden');
  const lockedPosition = await page.evaluate(() => window.scrollY);
  expect(await advanceScroll(page, 600)).toBeCloseTo(lockedPosition, 0);

  const bounds = (await dialog.boundingBox())!;
  const drawerPosition = await dialog.evaluate((element) => element.scrollTop);
  await expect
    .poll(() => dialog.evaluate((element) => element.scrollHeight - element.clientHeight))
    .toBeGreaterThan(100);
  await page.mouse.move(bounds.x + bounds.width / 2, 600);
  await wheel(page, 360);
  await advanceScroll(page, 100);
  await expect
    .poll(() => dialog.evaluate((element) => element.scrollTop))
    .toBeGreaterThan(drawerPosition + 100);
  expect(await page.evaluate(() => window.scrollY)).toBeCloseTo(lockedPosition, 0);

  await dialog.getByRole('button', { name: 'Close roofing estimator', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  expect(await advanceScroll(page, 100)).toBeCloseTo(lockedPosition, 0);
  await expect(trigger).toBeFocused();
  await page.mouse.move(500, 450);
  await wheel(page, 300);
  expect(await advanceScroll(page, 150)).toBeGreaterThan(lockedPosition + 30);
});

test.describe('native touchscreen scrolling', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('phone swipes scroll the page without desktop smoothing', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/');
    const touch = await page.context().newCDPSession(page);
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: 180, y: 700 }],
    });
    for (const y of [660, 620, 580, 540, 500]) {
      await touch.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: 180, y }],
      });
    }
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(80);
    await expect(page.locator('html')).not.toHaveClass(/\blenis\b/);
    expect(await page.evaluate(() => window.scrollX)).toBe(0);
    await touch.detach();
  });
});

test('the homepage free quote action keeps the contact inquiry flow', async ({ page }) => {
  await page.goto('/');
  const action = page.locator('.hero').getByRole('link', { name: 'Get a Free Quote', exact: true });
  await expect(action).toHaveAttribute('href', '/contact');
  await action.click();
  await expect(page).toHaveURL('/contact');
  await expect(page.getByRole('heading', { name: 'Book Your FREE inspection Now' })).toBeVisible();
  await expect(page.getByLabel('Your name', { exact: true })).toBeVisible();
});
