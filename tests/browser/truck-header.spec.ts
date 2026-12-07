import { expect, test, type Locator, type Page } from '@playwright/test';

async function scrollTo(page: Page, top: number) {
  await page.evaluate((position) => window.scrollTo({ top: position, behavior: 'instant' }), top);
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
}

async function wheelRotation(wheel: Locator) {
  return wheel.evaluate((element) => {
    const style = getComputedStyle(element);
    return `${style.transform} ${style.rotate}`;
  });
}

for (const width of [390, 1440]) {
  test(`the SSR truck follows and reverses scrolling without overflow at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/');

    const band = page.locator('[data-truck-journey]');
    const vehicle = band.locator('[data-truck-vehicle]');
    const wheels = vehicle.locator('[data-truck-wheel]');
    await expect(band).toHaveAttribute('aria-hidden', 'true');
    await expect(wheels).toHaveCount(2);
    expect(
      await band.evaluate((element) => element.previousElementSibling?.classList.contains('hero')),
    ).toBe(true);

    const bandTop = await band.evaluate(
      (element) => element.getBoundingClientRect().top + window.scrollY,
    );
    const height = page.viewportSize()!.height;
    const firstScroll = Math.max(0, bandTop - height * 0.7);
    const laterScroll = Math.max(firstScroll + height * 0.4, bandTop - height * 0.2);
    await scrollTo(page, firstScroll);
    await expect(vehicle).toBeInViewport();
    const firstX = (await vehicle.boundingBox())!.x;
    const firstWheel = await wheelRotation(wheels.first());

    await scrollTo(page, laterScroll);
    await expect.poll(async () => (await vehicle.boundingBox())!.x).toBeGreaterThan(firstX + 30);
    await expect.poll(() => wheelRotation(wheels.first())).not.toBe(firstWheel);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
    expect(await page.evaluate(() => window.scrollX)).toBe(0);

    await scrollTo(page, firstScroll);
    await expect
      .poll(async () => Math.abs((await vehicle.boundingBox())!.x - firstX))
      .toBeLessThan(2);
    await expect.poll(() => wheelRotation(wheels.first())).toBe(firstWheel);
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

test('reduced motion keeps the SSR truck centred and its wheels still', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const band = page.locator('[data-truck-journey]');
  const vehicle = band.locator('[data-truck-vehicle]');
  const wheel = vehicle.locator('[data-truck-wheel]').first();
  await band.scrollIntoViewIfNeeded();
  await expect(vehicle).toBeInViewport();
  const first = (await vehicle.boundingBox())!;
  const bandBounds = (await band.boundingBox())!;
  expect(Math.abs(first.x + first.width / 2 - (bandBounds.x + bandBounds.width / 2))).toBeLessThan(
    2,
  );
  const rotation = await wheelRotation(wheel);
  await page.evaluate(() => window.scrollBy({ top: 150, behavior: 'instant' }));
  await expect.poll(async () => (await vehicle.boundingBox())!.x).toBe(first.x);
  await expect.poll(() => wheelRotation(wheel)).toBe(rotation);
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
