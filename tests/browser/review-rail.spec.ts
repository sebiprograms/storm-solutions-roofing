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

async function reviewOffset(rail: Locator) {
  return rail.evaluate((element) => {
    const first = element.querySelector('figure')!;
    return first.getBoundingClientRect().top - element.getBoundingClientRect().top;
  });
}

async function installPausedClock(page: Page) {
  await page.clock.install({ time: new Date('2026-12-07T12:00:00Z') });
  await page.clock.pauseAt(new Date('2026-12-07T12:01:00Z'));
}

async function openReviews(page: Page, width = 1440, height = 1200) {
  await page.setViewportSize({ width, height });
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  const feed = page.locator('[data-review-feed]');
  const rail = page.getByRole('region', { name: 'More customer reviews', exact: true });
  await rail.scrollIntoViewIfNeeded();
  await expect(rail.locator('figure')).toHaveCount(7);
  return { feed, rail };
}

for (const width of [1024, 1440]) {
  test(`desktop reviews keep two rows, original sources and an opaque fading pane at ${width}px`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await installPausedClock(page);
    const { feed, rail } = await openReviews(page, width);
    const reviews = page.getByRole('group', { name: 'Customer reviews', exact: true });
    await expect(reviews.locator('figure')).toHaveCount(8);
    await expect(reviews.locator('figure').first().locator('figcaption strong')).toHaveText(
      'Lloyd E.',
    );
    await expect(reviews.locator('figcaption time')).toHaveCount(8);
    for (const [name, month, label] of [
      ['Lloyd E.', '2026-10', 'October 2026'],
      ['Chris M.', '2026-11', 'November 2026'],
      ['Lynn S.', '2026-09', 'September 2026'],
      ['Tom M.', '2026-11', 'November 2026'],
      ['AnthonyFrances G.', '2026-10', 'October 2026'],
      ['Kyle', '2026-10', 'October 2026'],
      ['Steven C.', '2026-11', 'November 2026'],
      ['Kevin H.', '2026-09', 'September 2026'],
    ]) {
      const caption = reviews.locator('figcaption').filter({ hasText: name });
      await expect(caption.locator('time')).toHaveAttribute('datetime', month);
      await expect(caption.locator('time')).toHaveText(label);
      await expect(caption.getByRole('link')).toHaveText('View Google profile');
      expect(
        await caption.evaluate((element) => Array.from(element.children, (child) => child.tagName)),
      ).toEqual(['STRONG', 'TIME', 'CITE']);
    }
    await expect(
      reviews.locator('figure').filter({ hasText: 'Kevin H.' }).getByRole('img'),
    ).toHaveCount(0);
    await expect.poll(() => visibleReviewNames(rail)).toEqual(['Chris M.', 'Lynn S.']);
    await expect(feed).toHaveAttribute('data-review-motion', 'playing');
    await expect(rail).toHaveCSS('overflow-y', 'clip');
    await expect(rail).not.toHaveAttribute('tabindex', '0');
    await expect(feed.getByRole('button', { name: 'Next reviews', exact: true })).toHaveCount(0);
    await expect(feed.getByRole('button', { name: 'Previous reviews', exact: true })).toHaveCount(
      0,
    );
    await expect(rail.locator('figure').last().getByRole('link')).toHaveAttribute('tabindex', '-1');
    const mask = await rail.evaluate((element) => getComputedStyle(element).maskImage);
    expect(mask).toContain('linear-gradient');
    const paper = await page.evaluate(() => {
      const sample = document.createElement('span');
      sample.style.backgroundColor = 'var(--paper)';
      document.body.append(sample);
      const background = getComputedStyle(sample).backgroundColor;
      sample.remove();
      return background;
    });
    await expect(page.locator('#approach')).toHaveCSS('background-color', paper);
    expect(await rail.evaluate((element) => element.scrollTop)).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
  });
}

test('wheel and keyboard scroll the page while hovered reviews keep their position', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const { feed, rail } = await openReviews(page);
  await rail.hover();
  await expect(feed).toHaveAttribute('data-review-motion', 'paused');
  const pageTop = await page.evaluate(() => window.scrollY);
  const position = await reviewOffset(rail);
  await page.mouse.wheel(0, 120);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(pageTop + 20);
  expect(await reviewOffset(rail)).toBeCloseTo(position, 1);
  expect(await rail.evaluate((element) => element.scrollTop)).toBe(0);

  const source = rail.getByRole('link', { name: 'Google review by Chris M.', exact: true });
  await source.focus();
  await expect(source).toBeFocused();
  await expect(feed).toHaveAttribute('data-review-motion', 'paused');
  const focusedPosition = await reviewOffset(rail);
  await page.keyboard.press('End');
  await page.keyboard.press('Home');
  expect(await reviewOffset(rail)).toBeCloseTo(focusedPosition, 1);
  expect(await rail.evaluate((element) => element.scrollTop)).toBe(0);
});

test('reviews move upward slowly and pause for hover, focus, explicit pause and reduced motion', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await installPausedClock(page);
  const { feed, rail } = await openReviews(page);
  await expect(feed).toHaveAttribute('data-review-motion', 'playing');
  const initialPosition = await reviewOffset(rail);
  await page.clock.runFor(2000);
  const firstPosition = await reviewOffset(rail);
  expect(initialPosition - firstPosition).toBeGreaterThan(30);
  expect(initialPosition - firstPosition).toBeLessThan(45);
  await page.clock.runFor(2000);
  const secondPosition = await reviewOffset(rail);
  expect(firstPosition - secondPosition).toBeGreaterThan(30);
  expect(firstPosition - secondPosition).toBeLessThan(45);
  expect(await rail.evaluate((element) => element.scrollTop)).toBe(0);

  await rail.hover();
  await expect(feed).toHaveAttribute('data-review-motion', 'paused');
  const hoveredPosition = await reviewOffset(rail);
  await page.clock.runFor(3000);
  expect(await reviewOffset(rail)).toBeCloseTo(hoveredPosition, 1);
  await page.mouse.move(0, 0);
  await expect(feed).toHaveAttribute('data-review-motion', 'playing');

  const source = rail.getByRole('link', { name: 'Google review by Chris M.', exact: true });
  await source.focus();
  await expect(source).toBeFocused();
  await expect(source).toBeInViewport({ ratio: 1 });
  await expect(feed).toHaveAttribute('data-review-motion', 'paused');
  const focusedPosition = await reviewOffset(rail);
  await page.clock.runFor(3000);
  expect(await reviewOffset(rail)).toBeCloseTo(focusedPosition, 1);
  await source.evaluate((element) => (element as HTMLElement).blur());
  await expect(feed).toHaveAttribute('data-review-motion', 'playing');

  await page.getByRole('button', { name: 'Pause review carousel', exact: true }).click();
  await page.mouse.move(0, 0);
  await expect(feed).toHaveAttribute('data-review-motion', 'paused');
  const pausedPosition = await reviewOffset(rail);
  await page.clock.runFor(3000);
  expect(await reviewOffset(rail)).toBeCloseTo(pausedPosition, 1);

  await page.getByRole('button', { name: 'Play review carousel', exact: true }).click();
  await page.mouse.move(0, 0);
  await expect(
    feed.getByRole('button', { name: 'Pause review carousel', exact: true }),
  ).toBeFocused();
  await expect(feed).toHaveAttribute('data-review-motion', 'playing');
  await page.clock.runFor(2000);
  const resumedPosition = await reviewOffset(rail);
  expect(pausedPosition - resumedPosition).toBeGreaterThan(30);
  expect(pausedPosition - resumedPosition).toBeLessThan(45);

  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await expect(feed).toHaveAttribute('data-review-motion', 'paused');
  const offscreenPosition = await reviewOffset(rail);
  await page.clock.runFor(3000);
  expect(await reviewOffset(rail)).toBeCloseTo(offscreenPosition, 1);
  await rail.scrollIntoViewIfNeeded();
  await expect(feed).toHaveAttribute('data-review-motion', 'playing');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(feed).toHaveAttribute('data-review-motion', 'paused');
  const reducedPosition = await reviewOffset(rail);
  await page.clock.runFor(3000);
  expect(await reviewOffset(rail)).toBeCloseTo(reducedPosition, 1);
});

test('continuous reviews loop upward without duplicate nodes, jumps or a taller section', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await installPausedClock(page);
  const { feed, rail } = await openReviews(page);
  await expect(feed).toHaveAttribute('data-review-motion', 'playing');
  const section = page.locator('#approach');
  await section.evaluate(async (element) => {
    await Promise.all(
      Array.from(element.querySelectorAll('[data-review-reveal]')).flatMap((target) =>
        target
          .getAnimations()
          .filter((animation) => animation.playState === 'running')
          .map((animation) => animation.finished.catch(() => {})),
      ),
    );
  });
  const reviews = page.getByRole('group', { name: 'Customer reviews', exact: true });
  const featured = reviews.locator('figure').first();
  const lynn = rail.locator('figure').filter({ hasText: 'Lynn S.' });
  const originals = await rail.evaluateHandle((element) =>
    Array.from(element.querySelectorAll('figure')),
  );
  const rowHeight = (await rail.locator('[data-review-slot]').first().boundingBox())!.height;
  const before = {
    sectionHeight: (await section.boundingBox())!.height,
    viewportHeight: (await rail.boundingBox())!.height,
    featuredTop: (await featured.boundingBox())!.y,
  };
  await page.clock.runFor(Math.ceil(((rowHeight - 24) / 18) * 1000));
  let previousTop = (await lynn.boundingBox())!.y;
  const startTop = previousTop;
  for (let step = 0; step < 10; step++) {
    await page.clock.runFor(250);
    const top = (await lynn.boundingBox())!.y;
    expect(top - previousTop).toBeLessThanOrEqual(0.75);
    expect(top - previousTop).toBeGreaterThanOrEqual(-7);
    previousTop = top;
  }
  expect(startTop - previousTop).toBeGreaterThan(35);
  await expect(rail.locator('[data-review-slot]').first().locator('figcaption strong')).toHaveText(
    'Lynn S.',
  );
  expect(await originals.evaluate((nodes) => nodes.every((node) => node.isConnected))).toBe(true);
  await originals.dispose();
  const names = await reviews.locator('figcaption strong').allTextContents();
  expect(names).toHaveLength(8);
  expect(new Set(names).size).toBe(8);
  expect(names).toEqual(
    expect.arrayContaining([
      'Lloyd E.',
      'Chris M.',
      'Lynn S.',
      'Tom M.',
      'AnthonyFrances G.',
      'Kevin H.',
      'Kyle',
      'Steven C.',
    ]),
  );
  expect((await section.boundingBox())!.height).toBeCloseTo(before.sectionHeight, 1);
  expect((await rail.boundingBox())!.height).toBeCloseTo(before.viewportHeight, 1);
  expect((await featured.boundingBox())!.y).toBeCloseTo(before.featuredTop, 1);
  expect(await rail.evaluate((element) => element.scrollTop)).toBe(0);
});

test('reduced motion exposes a static full review list with every source link reachable', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { feed, rail } = await openReviews(page);
  await expect(feed).toHaveAttribute('data-review-motion', 'paused');
  await expect(rail).toHaveCSS('mask-image', 'none');
  const links = rail.getByRole('link');
  await expect(links).toHaveCount(7);
  for (const link of await links.all()) {
    await expect(link).not.toHaveAttribute('tabindex', '-1');
  }
  await links.last().scrollIntoViewIfNeeded();
  await expect(links.last()).toBeInViewport({ ratio: 1 });
  expect(await rail.evaluate((element) => element.scrollTop)).toBe(0);
});

test.describe('touchscreen phone reviews', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('phone reviews move upward automatically while touch gestures scroll the page', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await installPausedClock(page);
    const { feed, rail } = await openReviews(page, 390, 844);
    await expect(feed).toHaveAttribute('data-review-motion', 'playing');
    await expect.poll(() => visibleReviewNames(rail)).toEqual(['Chris M.']);
    const initialPosition = await reviewOffset(rail);
    await page.clock.runFor(2000);
    const position = await reviewOffset(rail);
    expect(initialPosition - position).toBeGreaterThan(30);
    expect(initialPosition - position).toBeLessThan(45);

    const pageTop = await page.evaluate(() => window.scrollY);
    const bounds = (await rail.boundingBox())!;
    const x = bounds.x + bounds.width / 2;
    const y = bounds.y + bounds.height / 2;
    const touch = await page.context().newCDPSession(page);
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x, y: y + 60 }],
    });
    for (const distance of [30, 60, 90, 120]) {
      await touch.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x, y: y + 60 - distance }],
      });
    }
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(pageTop + 20);
    expect(await reviewOffset(rail)).toBeCloseTo(position, 1);
    expect(await rail.evaluate((element) => element.scrollTop)).toBe(0);
    expect(await rail.evaluate((element) => element.scrollLeft)).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      390,
    );
    await touch.detach();
  });
});
