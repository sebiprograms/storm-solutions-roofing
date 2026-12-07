import { expect, test, type Locator, type Page } from '@playwright/test';

async function reviewLanding(page: Page) {
  return page.locator('#approach').evaluate((section) => {
    const padding = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
    return Math.max(0, section.getBoundingClientRect().top + window.scrollY - padding);
  });
}

async function setPosition(page: Page, top: number) {
  await page.evaluate(
    (position) =>
      new Promise<void>((resolve) => {
        if (Math.abs(window.scrollY - position) < 1) return resolve();
        window.addEventListener('scroll', () => resolve(), { once: true, passive: true });
        window.scrollTo({ top: position, behavior: 'instant' });
      }),
    top,
  );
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

async function openDesktopGuide(page: Page, offset = 120, freezeClock = true) {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await expect(page.locator('html')).toHaveClass(/\blenis\b/);
  await page.evaluate(() => document.fonts.ready);
  const landing = await reviewLanding(page);
  await setPosition(page, landing - offset);
  if (freezeClock) {
    await page.clock.install({ time: new Date('2026-12-07T12:00:00Z') });
    await page.clock.pauseAt(new Date('2026-12-07T12:00:01Z'));
  }
  await page.mouse.move(700, 350);
  return landing;
}

async function advanceScroll(page: Page, milliseconds: number) {
  await page.clock.runFor(milliseconds);
  return page.evaluate(() => window.scrollY);
}

async function sampleEntrance(target: Locator) {
  await expect
    .poll(() =>
      target.evaluate((element) =>
        element.getAnimations().some((animation) => animation.playState === 'running'),
      ),
    )
    .toBe(true);
  return target.evaluate((element) => {
    const animation = element.getAnimations()[0];
    const timing = animation.effect!.getTiming();
    animation.pause();
    // Sample an animation caused by entering the viewport, without triggering one manually.
    animation.currentTime = Number(timing.delay) + Number(timing.duration) * 0.25;
    const style = getComputedStyle(element);
    const matrix = new DOMMatrixReadOnly(style.transform === 'none' ? undefined : style.transform);
    return {
      opacity: Number(style.opacity),
      lift: matrix.m42,
      scale: [matrix.m11, matrix.m22],
      height: element.getBoundingClientRect().height,
      layoutHeight: (element as HTMLElement).offsetHeight,
    };
  });
}

test('a small downward wheel landing gently settles into the client section after input ends', async ({
  page,
}) => {
  const landing = await openDesktopGuide(page);
  await wheel(page, 60);
  const beforeAssist = await advanceScroll(page, 320);
  expect(beforeAssist).toBeGreaterThan(landing - 110);
  expect(beforeAssist).toBeLessThan(landing - 35);
  const afterAssist = await advanceScroll(page, 1400);
  expect(afterAssist).toBeCloseTo(landing, 0);
  expect(afterAssist - beforeAssist).toBeLessThanOrEqual(90);
  expect(await advanceScroll(page, 1200)).toBe(afterAssist);
  expect(await page.evaluate(() => window.scrollX)).toBe(0);
});

test('a fast fling and an upward wheel retain their chosen position near the client section', async ({
  page,
}) => {
  const landing = await openDesktopGuide(page, 300);
  await wheel(page, 240);
  expect(await advanceScroll(page, 1800)).toBeCloseTo(landing - 60, 0);

  await setPosition(page, landing);
  await wheel(page, -60);
  expect(await advanceScroll(page, 1800)).toBeCloseTo(landing - 60, 0);
});

test('an upward wheel interrupts an active client-section assist without losing the new input', async ({
  page,
}) => {
  await openDesktopGuide(page);
  await wheel(page, 60);
  const duringAssist = await advanceScroll(page, 450);
  await wheel(page, -90);
  const reversed = await advanceScroll(page, 1400);
  expect(reversed).toBeLessThan(duringAssist - 70);
  expect(reversed).toBeGreaterThan(duringAssist - 110);
  expect(await advanceScroll(page, 1200)).toBeCloseTo(reversed, 0);
});

test('activating the services anchor cancels a pending client-section assist', async ({ page }) => {
  await openDesktopGuide(page, 120, false);
  await wheel(page, 60);
  const link = page.locator('.hero-explore');
  await link.evaluate((element: HTMLElement) => element.focus({ preventScroll: true }));
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/#services');
  await expect
    .poll(() =>
      page.locator('#services').evaluate((section) => {
        const header = document.querySelector('.site-header')!;
        const clearance =
          section.getBoundingClientRect().top - header.getBoundingClientRect().bottom;
        return clearance >= 0 && clearance <= 24;
      }),
    )
    .toBe(true);
});

test('opening and closing the quote drawer cancels a pending client-section assist', async ({
  page,
}) => {
  await openDesktopGuide(page);
  await wheel(page, 60);
  await advanceScroll(page, 160);
  await page.getByRole('button', { name: 'Instant free quote', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Get a free roof estimate', exact: true });
  await expect(dialog).toBeVisible();
  await expect(page.locator('html')).toHaveCSS('overflow', 'hidden');
  const locked = await page.evaluate(() => window.scrollY);
  expect(await advanceScroll(page, 1600)).toBeCloseTo(locked, 0);
  await dialog.getByRole('button', { name: 'Close roofing estimator', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  expect(await advanceScroll(page, 1600)).toBeCloseTo(locked, 0);
});

for (const mobile of [false, true]) {
  test.describe(mobile ? 'phone review entrance' : 'desktop review entrance', () => {
    test.use({
      viewport: { width: mobile ? 390 : 1440, height: mobile ? 844 : 1000 },
      isMobile: mobile,
      hasTouch: mobile,
    });

    test('refreshing then entering the review section reveals it once without a visible flash', async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await page.goto('/');
      await page.reload();
      await page.evaluate(() => document.fonts.ready);
      const heading = page.locator('[data-review-entry] #clients-heading');
      await expect(heading).toHaveCSS('opacity', '0');
      const prepared = await heading.evaluate((element) => ({
        top: element.getBoundingClientRect().top,
        viewport: window.innerHeight,
        count: element.getAnimations().length,
        state: element.getAnimations()[0]?.playState,
      }));
      expect(prepared.top).toBeGreaterThan(prepared.viewport);
      expect(prepared.count).toBe(1);
      expect(prepared.state).toBe('paused');

      const entry = await heading.evaluate(async (element) => {
        const animation = element.getAnimations()[0];
        const top = element.getBoundingClientRect().top + window.scrollY;
        const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

        // Expose only the bottom strip, before the observer's inset entry threshold.
        window.scrollTo({ top: top - window.innerHeight + 24, behavior: 'instant' });
        await frame();
        await frame();
        const strip = {
          visible: window.innerHeight - element.getBoundingClientRect().top,
          opacity: Number(getComputedStyle(element).opacity),
          state: animation.playState,
          sameAnimation: element.getAnimations()[0] === animation,
        };

        const samples: { opacity: number; sameAnimation: boolean; running: boolean }[] = [];
        const started = performance.now();
        let running = false;
        window.scrollTo({ top: top - window.innerHeight * 0.55, behavior: 'instant' });
        await new Promise<void>((resolve) => {
          const sample = (now: number) => {
            const active = element.getAnimations();
            const current = active[0];
            running ||= animation.playState === 'running';
            const opacity = Number(getComputedStyle(element).opacity);
            samples.push({
              opacity,
              sameAnimation: active.length === 0 || (active.length === 1 && current === animation),
              running: animation.playState === 'running',
            });
            if ((running && active.length === 0 && opacity === 1) || now - started > 2000) {
              resolve();
            } else requestAnimationFrame(sample);
          };
          requestAnimationFrame(sample);
        });
        return { strip, samples };
      });
      expect(entry.strip.visible).toBeGreaterThan(0);
      expect(entry.strip.visible).toBeLessThan(30);
      expect(entry.strip.opacity).toBe(0);
      expect(entry.strip.state).toBe('paused');
      expect(entry.strip.sameAnimation).toBe(true);
      expect(entry.samples.filter((sample) => sample.running).length).toBeGreaterThan(2);
      expect(entry.samples.some((sample) => sample.opacity > 0 && sample.opacity < 1)).toBe(true);
      for (let index = 0; index < entry.samples.length; index += 1) {
        expect(entry.samples[index].sameAnimation).toBe(true);
        if (index > 0) {
          expect(entry.samples[index].opacity + 0.000001).toBeGreaterThanOrEqual(
            entry.samples[index - 1].opacity,
          );
        }
      }
      expect(entry.samples.at(-1)?.opacity).toBe(1);
      expect(await heading.evaluate((element) => element.getAnimations().length)).toBe(0);

      const top = await heading.evaluate(
        (element) => element.getBoundingClientRect().top + window.scrollY,
      );
      await setPosition(page, 0);
      await setPosition(page, top - (mobile ? 600 : 450));
      await heading.evaluate(
        () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      );
      await expect(heading).toHaveCSS('opacity', '1');
      expect(await heading.evaluate((element) => element.getAnimations().length)).toBe(0);
    });

    test('reviews fade and rise without changing layout, while focus and reduced motion reveal content', async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await page.goto('/');
      await page.evaluate(() => document.fonts.ready);
      const section = page.locator('[data-review-entry]');
      await expect(section).toHaveCount(1);
      if (mobile) await expect(page.locator('html')).not.toHaveClass(/\blenis\b/);

      const heading = section.locator('#clients-heading');
      // Wait for hydration to prepare the offscreen entrance before scrolling its SSR content.
      await expect
        .poll(() => heading.evaluate((element) => element.getAnimations()[0]?.playState))
        .toBe('paused');
      const top = await heading.evaluate(
        (element) => element.getBoundingClientRect().top + window.scrollY,
      );
      await setPosition(page, Math.max(0, top - (mobile ? 600 : 450)));
      const incoming = await sampleEntrance(heading);
      expect(incoming.opacity).toBeGreaterThan(0);
      expect(incoming.opacity).toBeLessThan(1);
      expect(incoming.lift).toBeGreaterThan(0);
      expect(incoming.lift).toBeLessThanOrEqual(24);
      expect(incoming.scale).toEqual([1, 1]);
      expect(incoming.height).toBeCloseTo(incoming.layoutHeight, 0);

      const feed = section.locator('[data-review-feed]');
      const feedTop = await feed.evaluate(
        (element) => element.getBoundingClientRect().top + window.scrollY,
      );
      await setPosition(page, Math.max(0, feedTop - (mobile ? 600 : 450)));
      const feedIncoming = await sampleEntrance(feed);
      expect(feedIncoming.opacity).toBeGreaterThan(0);
      expect(feedIncoming.opacity).toBeLessThan(1);
      expect(feedIncoming.scale).toEqual([1, 1]);
      expect(feedIncoming.height).toBeCloseTo(feedIncoming.layoutHeight, 0);

      const source = feed.getByRole('link', { name: 'Google review by Chris M.', exact: true });
      await source.focus();
      await expect(source).toBeFocused();
      await expect(feed).toHaveCSS('opacity', '1');
      await expect(feed).toHaveCSS('transform', 'none');
      await page.emulateMedia({ reducedMotion: 'reduce' });
      for (const target of await section.locator('[data-review-reveal]').all()) {
        await expect(target).toHaveCSS('opacity', '1');
        await expect(target).toHaveCSS('transform', 'none');
        expect(await target.evaluate((element) => element.getAnimations().length)).toBe(0);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        mobile ? 390 : 1440,
      );
    });
  });
}

test('reduced-motion visitors see the client section immediately without entrance effects', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#approach');
  const section = page.locator('[data-review-entry]');
  await expect(
    section.getByRole('heading', { name: 'Hear from our clients', exact: true }),
  ).toBeVisible();
  for (const target of await section.locator('[data-review-reveal]').all()) {
    await expect(target).toHaveCSS('opacity', '1');
    await expect(target).toHaveCSS('transform', 'none');
    expect(await target.evaluate((element) => element.getAnimations().length)).toBe(0);
  }
  await expect(section.locator('figcaption time')).toHaveCount(8);
});

test('the review heading, dates and source links remain visible without JavaScript', async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    baseURL,
    javaScriptEnabled: false,
    viewport: { width: 390, height: 844 },
  });
  try {
    const page = await context.newPage();
    await page.goto('/#approach');
    const section = page.locator('[data-review-entry]');
    await expect(section.locator('#clients-heading')).toBeVisible();
    await expect(section.locator('#clients-heading')).toHaveCSS('opacity', '1');
    await expect(section.locator('figure')).toHaveCount(8);
    await expect(section.locator('figcaption time')).toHaveCount(8);
    const lastSource = section.getByRole('link', {
      name: 'Google review by Kevin H.',
      exact: true,
    });
    await lastSource.scrollIntoViewIfNeeded();
    await expect(lastSource).toBeInViewport({ ratio: 1 });
    await expect(lastSource).toHaveCSS('opacity', '1');
  } finally {
    await context.close();
  }
});
