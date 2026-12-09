import { expect, test, type Locator, type Page } from '@playwright/test';

async function finish(element: Locator) {
  await element.evaluate((node) => {
    for (const animation of node.getAnimations({ subtree: true })) {
      if (animation.effect?.getTiming().iterations !== Infinity) animation.finish();
    }
  });
}

async function openHome(page: Page, width: number) {
  await page.setViewportSize({ width, height: 844 });
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('[data-preview-mobile-actions]')).toHaveAttribute('data-home', 'true');
}

async function visibleQuoteActions(page: Page) {
  return page.evaluate(
    () =>
      Array.from(document.querySelectorAll<HTMLElement>('a, button')).filter((element) => {
        if (!/^(?:get a free quote|instant free quote)\b/i.test(element.textContent?.trim() ?? ''))
          return false;
        const bounds = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        return (
          !element.closest('[inert], [hidden]') &&
          style.display !== 'none' &&
          style.visibility !== 'hidden' &&
          Number(style.opacity) > 0 &&
          bounds.width > 0 &&
          bounds.height > 0 &&
          bounds.bottom > 0 &&
          bounds.top < innerHeight
        );
      }).length,
  );
}

async function homeGeometry(page: Page) {
  return page.locator('[data-hero-navigation]').evaluate((element) => ({
    heroTop: element.closest('section')!.getBoundingClientRect().top + scrollY,
    menuTop: element.getBoundingClientRect().top + scrollY,
    menuHeight: element.getBoundingClientRect().height,
  }));
}

async function expectCompactOpening(page: Page) {
  const header = page.locator('[data-preview-header]');
  const spacer = page.locator('[data-preview-header-space]');
  const hero = page.locator('section[aria-labelledby="hero-heading"]');
  const navigation = page.locator('[data-hero-navigation]');
  await expect(header).toHaveAttribute('data-home', 'true');
  await expect(header).toHaveAttribute('data-mode', 'hero');
  await expect(header).toHaveAttribute('aria-hidden', 'true');
  await expect(header).toHaveAttribute('inert');
  await expect(header).toBeHidden();
  expect((await spacer.boundingBox())!.height).toBe(0);
  expect(Math.abs((await hero.boundingBox())!.y)).toBeLessThan(1);
  await expect(hero.locator('svg').first()).toBeInViewport({ ratio: 1 });
  const heroQuote = page.locator('[data-hero-quote]');
  const phone = hero.getByRole('link', { name: /^Call / });
  await expect(heroQuote).toBeInViewport({ ratio: 1 });
  await expect(phone).toHaveCSS('border-top-width', '1px');
  await expect(phone).toHaveCSS('border-top-style', 'solid');
  await expect(phone).toHaveCSS('border-top-color', 'rgb(255, 255, 255)');
  if (page.viewportSize()!.width <= 600) {
    await expect(heroQuote).toHaveCSS('justify-content', 'center');
    await expect(phone).toHaveCSS('justify-content', 'center');
  }
  await expect(page.locator('[data-quote-floating]')).toBeHidden();
  await expect(page.locator('.mobile-contact-bar')).toBeHidden();
  expect(await visibleQuoteActions(page)).toBe(1);
  const menu = navigation.locator('.mobile-menu > summary');
  await expect(menu).toBeVisible();
  const bounds = (await menu.boundingBox())!;
  const anchor = (await navigation.boundingBox())!;
  expect(bounds.x).toBeGreaterThan(page.viewportSize()!.width / 2);
  expect(Math.abs(bounds.x + bounds.width - (anchor.x + anchor.width))).toBeLessThan(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()!.width,
  );
}

test('compact preview starts with one brand and quote action and its menu on the right', async ({
  page,
}) => {
  for (const width of [320, 390, 960]) {
    await openHome(page, width);
    await expectCompactOpening(page);
  }
});

test('compact scrolling restores navigation and reveals the instant quote only after the hero action', async ({
  page,
}) => {
  const leadPosts: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST' && new URL(request.url()).pathname.startsWith('/api/'))
      leadPosts.push(new URL(request.url()).pathname);
  });
  for (const width of [390, 960]) {
    await openHome(page, width);
    const before = await homeGeometry(page);
    const header = page.locator('[data-preview-header]');
    const navigation = page.locator('[data-hero-navigation]');
    const marker = page.locator('[data-preview-mobile-actions]');
    const floating = page.locator('[data-quote-floating]');
    const heroQuote = page.locator('[data-hero-quote]');
    await navigation.locator('.mobile-menu > summary').focus();
    await navigation.evaluate((element) =>
      window.scrollTo({
        top: scrollY + element.getBoundingClientRect().bottom - 8,
        behavior: 'instant',
      }),
    );
    await expect(header).toHaveAttribute('data-mode', 'island');
    await finish(header);
    await expect(header).toHaveAttribute('aria-hidden', 'false');
    await expect(header).not.toHaveAttribute('inert');
    await expect(header).toBeVisible();
    await expect(header.locator('.mobile-menu > summary')).toBeFocused();
    expect((await page.locator('[data-preview-header-space]').boundingBox())!.height).toBe(0);
    await expect(marker).toHaveAttribute('data-hero-quote-visible', 'true');
    await expect(heroQuote).toBeInViewport();
    await expect(floating).toBeHidden();
    expect(await visibleQuoteActions(page)).toBe(1);

    await heroQuote.evaluate((element) =>
      window.scrollTo({
        top: scrollY + element.getBoundingClientRect().bottom - 90,
        behavior: 'instant',
      }),
    );
    await expect(marker).toHaveAttribute('data-hero-quote-visible', 'false');
    await expect(floating).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.mobile-contact-bar')).toBeHidden();
    await floating.click();
    const dialog = page.getByRole('dialog', { name: 'Get a free roof estimate', exact: true });
    await expect(dialog).toBeVisible();
    for (const label of ['Full name', 'Email address', 'Phone number']) {
      await expect(dialog.getByLabel(label, { exact: true })).toBeVisible();
      await expect(dialog.getByLabel(label, { exact: true })).toHaveAttribute('required');
    }
    await expect(dialog.getByLabel('Roofing material', { exact: true })).toHaveCount(0);
    await expect(dialog.locator('.maplibregl-map')).toHaveCount(0);
    await expect(floating).toBeHidden();
    await dialog.getByRole('button', { name: 'Close roofing estimator', exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(floating).toBeFocused();
    await header.locator('.mobile-menu > summary').click();
    await expect(
      page.getByRole('navigation', { name: 'Mobile navigation', exact: true }),
    ).toBeVisible();
    await expect(floating).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(header.locator('.mobile-menu')).not.toHaveAttribute('open');
    await expect(floating).toBeVisible();

    await header.locator('.mobile-menu > summary').focus();
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await expectCompactOpening(page);
    await expect(navigation.locator('.mobile-menu > summary')).toBeFocused();
    const after = await homeGeometry(page);
    expect(Math.abs(after.heroTop - before.heroTop)).toBeLessThan(1);
    expect(Math.abs(after.menuTop - before.menuTop)).toBeLessThan(1);
    expect(Math.abs(after.menuHeight - before.menuHeight)).toBeLessThan(1);
  }
  expect(leadPosts).toEqual([]);
});

test('desktop utility header and contact controls survive compact resizing and navigation', async ({
  page,
}) => {
  await openHome(page, 1440);
  const header = page.locator('[data-preview-header]');
  await expect(header).toBeVisible();
  await expect(header).toHaveAttribute('aria-hidden', 'false');
  await expect(header).not.toHaveAttribute('inert');
  await expect(header.locator('.brand')).toBeVisible();
  await expect(header.getByRole('link', { name: 'Get a Free Quote', exact: true })).toBeVisible();
  expect((await page.locator('[data-preview-header-space]').boundingBox())!.height).toBeGreaterThan(
    0,
  );
  await expect(page.locator('[data-quote-floating]')).toBeVisible();
  await header.locator('.brand').focus();
  await page.setViewportSize({ width: 390, height: 844 });
  await expectCompactOpening(page);
  await expect(page.locator('[data-hero-navigation] .mobile-menu > summary')).toBeFocused();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await expect(header).toBeVisible();
  await page.locator('[data-hero-navigation]').evaluate((element) =>
    window.scrollTo({
      top: scrollY + element.getBoundingClientRect().bottom + 100,
      behavior: 'instant',
    }),
  );
  await expect(header).toHaveAttribute('data-mode', 'island');
  await finish(header);
  const islandQuote = header.getByRole('link', { name: 'Get a Free Quote', exact: true });
  await islandQuote.focus();
  await page.setViewportSize({ width: 960, height: 844 });
  await expect(islandQuote).toBeHidden();
  await expect(header.locator('.mobile-menu > summary')).toBeFocused();
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await expectCompactOpening(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await expectCompactOpening(page);
  await page.locator('[data-hero-quote]').click();
  await expect(page).toHaveURL('/contact');
  await expect(page.locator('[data-preview-mobile-actions]')).toHaveAttribute('data-home', 'false');
  await expect(header).toHaveAttribute('data-mode', 'island');
  await expect(header).toHaveAttribute('aria-hidden', 'false');
  await expect(header).not.toHaveAttribute('inert');
  await expect(header.locator('.mobile-menu > summary')).toBeVisible();
  await expect(page.locator('.mobile-contact-bar')).toBeVisible();
  await expect(page.locator('[data-quote-floating]')).toBeVisible();
  expect((await page.locator('[data-preview-header-space]').boundingBox())!.height).toBeGreaterThan(
    0,
  );
  await header.locator('.mobile-menu > summary').click();
  await expect(
    page.getByRole('navigation', { name: 'Mobile navigation', exact: true }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(header.locator('.mobile-menu')).not.toHaveAttribute('open');
  await page.setViewportSize({ width: 1440, height: 1000 });
  await expect(
    page.getByRole('navigation', { name: 'Main navigation', exact: true }),
  ).toBeVisible();
  await expect(page.locator('.mobile-contact-bar')).toBeHidden();
});
