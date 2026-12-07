import { expect, test, type Locator, type Page } from '@playwright/test';

async function visibleReviewNames(rail: Locator) {
  return rail.evaluate((element) => {
    const viewport = element.getBoundingClientRect();
    return Array.from(element.querySelectorAll('figure'))
      .filter((review) => {
        const bounds = review.getBoundingClientRect();
        const visible = Math.max(
          0,
          Math.min(bounds.bottom, viewport.bottom) - Math.max(bounds.top, viewport.top),
        );
        return visible / bounds.height >= 0.98;
      })
      .map((review) => review.querySelector('figcaption strong')?.textContent);
  });
}

async function openReviews(page: Page, width = 1440) {
  await page.setViewportSize({ width, height: 1200 });
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  const feed = page.locator('[data-review-feed]');
  const rail = page.getByRole('region', { name: 'More customer reviews', exact: true });
  await rail.scrollIntoViewIfNeeded();
  await expect.poll(() => visibleReviewNames(rail)).toEqual(['Chris M.', 'Lynn S.']);
  return { feed, rail };
}

for (const width of [1024, 1440]) {
  test(`desktop reviews reveal two at a time without extending the section at ${width}px`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const { feed, rail } = await openReviews(page, width);
    const section = page.locator('#approach');
    const reviews = page.getByRole('group', { name: 'Customer reviews', exact: true });
    const featured = reviews.locator('figure').first();
    const next = page.getByRole('button', { name: 'Next reviews', exact: true });
    await expect(reviews.locator('figure')).toHaveCount(4);
    await expect(featured.locator('figcaption strong')).toHaveText('Lloyd E.');
    await expect(feed).toHaveAttribute('data-review-motion', 'paused');
    expect(await rail.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(
      true,
    );
    await next.scrollIntoViewIfNeeded();
    const before = {
      height: (await section.boundingBox())!.height,
      featuredTop: (await featured.boundingBox())!.y,
    };

    await next.click();
    await expect.poll(() => visibleReviewNames(rail)).toEqual(['Lynn S.', 'Tom M.']);
    expect((await section.boundingBox())!.height).toBeCloseTo(before.height, 1);
    expect((await featured.boundingBox())!.y).toBeCloseTo(before.featuredTop, 1);
    await expect(
      rail.getByRole('link', { name: 'Google review by Tom M.', exact: true }),
    ).toHaveAttribute(
      'href',
      'https://www.google.com/maps/contrib/104112330279972281751/reviews?hl=en-US',
    );

    await page.getByRole('button', { name: 'Previous reviews', exact: true }).click();
    await expect.poll(() => visibleReviewNames(rail)).toEqual(['Chris M.', 'Lynn S.']);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
  });
}

test('desktop review rail supports wheel and keyboard navigation without scrolling the page', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const { feed, rail } = await openReviews(page);
  await rail.hover();
  const pageTop = await page.evaluate(() => window.scrollY);
  await page.mouse.wheel(0, 2000);
  await expect.poll(() => visibleReviewNames(rail)).toEqual(['Lynn S.', 'Tom M.']);
  expect(await page.evaluate(() => window.scrollY)).toBeCloseTo(pageTop, 1);
  await page.mouse.move(0, 0);
  await expect(feed).toHaveAttribute('data-review-motion', 'paused');

  await rail.focus();
  await page.keyboard.press('Home');
  await expect.poll(() => visibleReviewNames(rail)).toEqual(['Chris M.', 'Lynn S.']);
  await page.keyboard.press('End');
  await expect.poll(() => visibleReviewNames(rail)).toEqual(['Lynn S.', 'Tom M.']);
  await rail.evaluate((element) => (element as HTMLElement).blur());
  await expect(feed).toHaveAttribute('data-review-motion', 'paused');
  expect(await page.evaluate(() => window.scrollY)).toBeCloseTo(pageTop, 1);
});

test('automatic review scrolling pauses for reading, explicit pause and reduced motion', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.clock.install({ time: new Date('2026-12-07T12:00:00Z') });
  await page.clock.pauseAt(new Date('2026-12-07T12:01:00Z'));
  const { feed, rail } = await openReviews(page);
  await expect(feed).toHaveAttribute('data-review-motion', 'playing');
  await page.clock.fastForward(8500);
  await expect.poll(() => visibleReviewNames(rail)).toEqual(['Lynn S.', 'Tom M.']);

  await rail.hover();
  await expect(feed).toHaveAttribute('data-review-motion', 'paused');
  const hoveredTop = await rail.evaluate((element) => element.scrollTop);
  await page.clock.fastForward(17_000);
  expect(await rail.evaluate((element) => element.scrollTop)).toBeCloseTo(hoveredTop, 1);
  await page.mouse.move(0, 0);
  await expect(feed).toHaveAttribute('data-review-motion', 'playing');

  const source = rail.getByRole('link', { name: 'Google review by Chris M.', exact: true });
  await source.focus();
  await expect(feed).toHaveAttribute('data-review-motion', 'paused');
  await expect.poll(() => visibleReviewNames(rail)).toEqual(['Chris M.', 'Lynn S.']);
  const focusedTop = await rail.evaluate((element) => element.scrollTop);
  await page.clock.fastForward(17_000);
  expect(await rail.evaluate((element) => element.scrollTop)).toBeCloseTo(focusedTop, 1);
  await source.evaluate((element) => (element as HTMLElement).blur());
  await expect(feed).toHaveAttribute('data-review-motion', 'playing');

  const pause = page.getByRole('button', { name: 'Pause review scrolling', exact: true });
  await pause.click();
  await page.mouse.move(0, 0);
  await page
    .getByRole('button', { name: 'Play review scrolling', exact: true })
    .evaluate((element) => (element as HTMLElement).blur());
  await expect(feed).toHaveAttribute('data-review-motion', 'paused');
  const pausedTop = await rail.evaluate((element) => element.scrollTop);
  await page.clock.fastForward(17_000);
  expect(await rail.evaluate((element) => element.scrollTop)).toBeCloseTo(pausedTop, 1);

  const play = page.getByRole('button', { name: 'Play review scrolling', exact: true });
  await play.click();
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.mouse.move(0, 0);
  await expect(feed).toHaveAttribute('data-review-motion', 'playing');
  await page.clock.fastForward(8500);
  await expect.poll(() => visibleReviewNames(rail)).toEqual(['Lynn S.', 'Tom M.']);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(feed).toHaveAttribute('data-review-motion', 'paused');
  const reducedTop = await rail.evaluate((element) => element.scrollTop);
  await page.clock.fastForward(17_000);
  expect(await rail.evaluate((element) => element.scrollTop)).toBeCloseTo(reducedTop, 1);
});
