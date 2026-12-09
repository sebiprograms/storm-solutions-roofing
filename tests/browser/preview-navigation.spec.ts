import { expect, test, type Page } from '@playwright/test';

async function crossHeroMenu(page: Page) {
  await page.locator('[data-hero-navigation]').evaluate((element) => {
    const space = document.querySelector('[data-preview-header-space]')!;
    window.scrollTo({
      top:
        window.scrollY +
        element.getBoundingClientRect().bottom -
        space.getBoundingClientRect().height -
        8,
      behavior: 'instant',
    });
  });
}

async function finishHeader(page: Page) {
  await page.locator('[data-preview-header]').evaluate((element) => {
    for (const animation of element.getAnimations({ subtree: true })) animation.finish();
  });
}

async function sampleNativeScroll(page: Page, initial: number) {
  return page.evaluate(async (initial) => {
    let maximumDelta = Math.abs(scrollY - initial);
    const started = performance.now();
    await new Promise<void>((resolve) => {
      function frame(now: number) {
        maximumDelta = Math.max(maximumDelta, Math.abs(scrollY - initial));
        if (now - started >= 700) resolve();
        else requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    });
    return maximumDelta;
  }, initial);
}

test('native focus and Tab do not scroll the floating island back to the hero', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const header = page.locator('[data-preview-header]');
  await crossHeroMenu(page);
  await expect(header).toHaveAttribute('data-mode', 'island');
  await finishHeader(page);
  const initial = await page.evaluate(() => scrollY);
  const summary = header.locator('.mobile-menu > summary');
  await summary.evaluate((element: HTMLElement) => {
    element.blur();
    element.focus();
  });
  expect(await sampleNativeScroll(page, initial)).toBeLessThanOrEqual(1);
  await expect(header).toHaveAttribute('data-mode', 'island');
  await header
    .locator('.brand')
    .evaluate((element: HTMLElement) => element.focus({ preventScroll: true }));
  await page.keyboard.press('Tab');
  await expect(summary).toBeFocused();
  expect(await sampleNativeScroll(page, initial)).toBeLessThanOrEqual(1);
  await expect(header).toHaveAttribute('data-mode', 'island');
});

test('preview navigation forms an inset island without moving the page and reverses at the hero', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  const header = page.locator('[data-preview-header]');
  const heroMenu = page.locator('[data-hero-navigation]');
  await expect(header).toHaveAttribute('data-mode', 'hero');
  await expect(heroMenu).toHaveAttribute('data-active', 'true');
  await expect(
    page.getByRole('navigation', { name: 'Hero navigation', exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Main navigation', exact: true })).toHaveCount(
    0,
  );
  const original = await heroMenu.evaluate(
    (element) => element.closest('section')!.getBoundingClientRect().top + scrollY,
  );
  const reserved = (await heroMenu.boundingBox())!.height;
  await heroMenu.locator('.desktop-nav summary').first().focus();
  await crossHeroMenu(page);
  await expect(header).toHaveAttribute('data-mode', 'island');
  await finishHeader(page);
  await expect(heroMenu).toHaveAttribute('inert');
  await expect(
    page.getByRole('navigation', { name: 'Main navigation', exact: true }),
  ).toBeVisible();
  await expect(header.locator('.desktop-nav summary').first()).toBeFocused();
  const bounds = (await header.boundingBox())!;
  expect(bounds.x).toBeGreaterThan(0);
  expect(bounds.y).toBeGreaterThan(0);
  expect(bounds.width).toBeLessThan(1440);
  await expect(header).toHaveCSS('border-radius', '14px');
  expect(await heroMenu.evaluate((element) => element.getBoundingClientRect().height)).toBeCloseTo(
    reserved,
    1,
  );
  const after = await heroMenu.evaluate(
    (element) => element.closest('section')!.getBoundingClientRect().top + scrollY,
  );
  expect(Math.abs(after - original)).toBeLessThan(1);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await expect(header).toHaveAttribute('data-mode', 'hero');
  await finishHeader(page);
  await expect(heroMenu).not.toHaveAttribute('inert');
  expect((await header.boundingBox())!.width).toBeCloseTo(1440, 1);
});

for (const width of [390, 960]) {
  test(`preview mobile menus stay inside the viewport and hand off to the island at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    const hero = page.locator('[data-hero-navigation]');
    await hero.locator('.mobile-menu > summary').click();
    const nav = page.getByRole('navigation', { name: 'Hero mobile navigation', exact: true });
    await expect(nav).toBeVisible();
    await nav.locator('details').first().locator('summary').click();
    await expect(nav.locator('details').first()).toHaveAttribute('data-disclosure-state', 'open');
    const boundary = await page.locator('.mobile-contact-bar').evaluate((element) => {
      const rect = element.getBoundingClientRect();
      return rect.height ? rect.top : innerHeight;
    });
    const initial = (await nav.boundingBox())!;
    expect(initial.y + initial.height).toBeLessThanOrEqual(boundary);
    await crossHeroMenu(page);
    const header = page.locator('[data-preview-header]');
    await expect(header).toHaveAttribute('data-mode', 'island');
    await finishHeader(page);
    await expect(hero.locator('.mobile-menu')).not.toHaveAttribute('open');
    await header.locator('.mobile-menu > summary').click();
    const islandNav = page.getByRole('navigation', { name: 'Mobile navigation', exact: true });
    await expect(islandNav).toBeVisible();
    await expect(header.locator('.mobile-menu')).toHaveAttribute('data-disclosure-state', 'open');
    const final = (await islandNav.boundingBox())!;
    expect(final.x).toBeGreaterThan(0);
    expect(final.x + final.width).toBeLessThan(width);
    expect(final.y + final.height).toBeLessThanOrEqual(boundary);
    await page.keyboard.press('Escape');
    await expect(header.locator('.mobile-menu')).not.toHaveAttribute('open');
    await expect(header.locator('.mobile-menu > summary')).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
  });
}

test('preview strip links to Instagram with the local ownership label', async ({ page }) => {
  await page.goto('/');
  const headline = page.getByRole('heading', { level: 1 });
  await expect(headline).toHaveText(
    'Roofing, repairs and storm damage inspections in Houston, Texas',
  );
  await expect(headline.locator('..').locator(':scope > p')).toHaveCount(0);
  const instagram = page
    .locator('main')
    .getByRole('link', { name: 'Storm Solutions on Instagram', exact: true });
  await expect(instagram).toHaveAttribute(
    'href',
    'https://www.instagram.com/stormsolutions_roofing/',
  );
  await expect(instagram.locator('svg')).toBeVisible();
  await expect(instagram.locator('..')).toContainText('Locally owned in Houston');
  await expect(page.getByText('Roofing systems', { exact: true })).toHaveCount(0);
});

test('other preview pages show navigation immediately and reduced motion does not tween the island', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/contact');
  const header = page.locator('[data-preview-header]');
  await expect(header).toHaveAttribute('data-mode', 'island');
  const navigation = page.getByRole('navigation', { name: 'Main navigation', exact: true });
  await expect(navigation).toBeVisible();
  await navigation.getByRole('link', { name: 'About', exact: true }).hover();
  await navigation.getByRole('link', { name: 'Reviews', exact: true }).click();
  await expect(page).toHaveURL('/#approach');
  await expect(header).toHaveAttribute('data-mode', 'island');
  await page.goto('/');
  await expect(header).toHaveAttribute('data-mode', 'hero');
  await crossHeroMenu(page);
  await expect(header).toHaveAttribute('data-mode', 'island');
  expect(await header.evaluate((element) => element.getAnimations({ subtree: true }).length)).toBe(
    0,
  );
});
