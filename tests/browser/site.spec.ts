import { test, expect, type Locator, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readLead } from './test-settings';
const paths = [
  '/',
  '/services',
  '/services/standing-seam-metal-roofing',
  '/services/asphalt-shingle-roofing',
  '/services/roof-inspections-storm-damage',
  '/services/roof-maintenance-repairs',
  '/services/roof-replacement',
  '/services/roof-repair',
  '/services/commercial-roofing',
  '/services/multi-family-roofing',
  '/about',
  '/about/our-process',
  '/gallery',
  '/contact',
  '/privacy',
];

test('hero photo has a visible preview before its image loads, including on reload', async ({
  page,
}) => {
  let imageGate = Promise.resolve();
  let heldRequests = 0;
  await page.route('**/_next/image?**', async (route) => {
    const source = new URL(route.request().url()).searchParams.get('url') ?? '';
    if (source.includes('residential-roofing-hero')) {
      heldRequests++;
      await imageGate;
    }
    await route.continue();
  });

  for (let round = 0; round < 2; round++) {
    let releaseImage!: () => void;
    imageGate = new Promise<void>((resolve) => {
      releaseImage = resolve;
    });
    try {
      if (round === 0) await page.goto('/', { waitUntil: 'domcontentloaded' });
      else await page.reload({ waitUntil: 'domcontentloaded' });
      await expect.poll(() => heldRequests).toBe(round + 1);
      const image = page.locator('.hero-photo');
      await expect(image).toBeVisible();
      await expect(image).toHaveCSS('animation-name', 'none');
      await expect(image).toHaveCSS('opacity', '1');
      await expect
        .poll(() => image.evaluate((el) => getComputedStyle(el).backgroundImage))
        .toContain('data:image/webp;base64,');
      await expect(image).toHaveCSS('background-size', 'cover');
      expect(await image.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBe(0);
      await expect(page.locator('link[rel="preload"][as="image"]')).toHaveCount(1);
      releaseImage();
      await expect
        .poll(() =>
          image.evaluate(
            (el) => (el as HTMLImageElement).complete && (el as HTMLImageElement).naturalWidth > 0,
          ),
        )
        .toBe(true);
    } finally {
      releaseImage();
    }
  }
});

for (const width of [375, 390, 430, 768, 1024, 1440, 1920]) {
  test(`homepage fits the viewport at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width < 768 ? 844 : 1000 });
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
    await expect(page.locator('.hero .button')).toBeVisible();
    await expect(page.locator('.hero .button')).toBeInViewport({ ratio: 1 });
  });
}

for (const width of [390, 1440]) {
  test(`hero services link scrolls on repeated clicks and keyboard activation at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
    await page.goto('/');
    const link = page.locator('.hero-explore');
    const services = page.locator('#services');
    const header = page.locator('.site-header');

    for (const activation of ['click', 'repeat click', 'keyboard']) {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      if (activation === 'keyboard') {
        await link.focus();
        await page.keyboard.press('Enter');
      } else {
        await link.click();
      }
      await expect(page).toHaveURL('/#services');
      await expect
        .poll(async () => {
          const [sectionBounds, headerBounds] = await Promise.all([
            services.boundingBox(),
            header.boundingBox(),
          ]);
          const clearance = sectionBounds!.y - (headerBounds!.y + headerBounds!.height);
          return clearance >= 0 && clearance <= 24;
        })
        .toBe(true);
    }
  });
}

test('phone reviews show one vertical review without a manually scrollable carousel', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.clock.install({ time: new Date('2026-12-07T12:00:00Z') });
  await page.clock.pauseAt(new Date('2026-12-07T12:01:00Z'));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  const reviews = page.getByRole('group', { name: 'Customer reviews' });
  const rail = reviews.getByRole('region', { name: 'More customer reviews', exact: true });
  const cards = rail.locator('figure');
  await rail.scrollIntoViewIfNeeded();
  await expect(reviews.locator('figure')).toHaveCount(8);
  await expect(cards).toHaveCount(7);
  await expect(cards.first()).toBeInViewport({ ratio: 0.98 });
  await expect(cards.nth(1)).not.toBeInViewport({ ratio: 0.02 });
  const before = await cards
    .first()
    .evaluate(
      (element) =>
        element.getBoundingClientRect().left - element.parentElement!.getBoundingClientRect().left,
    );
  await rail.hover();
  await page.mouse.wheel(1400, 0);
  expect(await rail.evaluate((element) => element.scrollLeft)).toBe(0);
  expect(await rail.evaluate((element) => element.scrollTop)).toBe(0);
  expect(
    await cards
      .first()
      .evaluate(
        (element) =>
          element.getBoundingClientRect().left -
          element.parentElement!.getBoundingClientRect().left,
      ),
  ).toBeCloseTo(before, 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  expect(await page.evaluate(() => window.scrollX)).toBe(0);
  await cards.first().getByRole('link').focus();
  await expect(cards.first().getByRole('link')).toBeInViewport({ ratio: 1 });
});

test('mobile contact controls stay available without covering the inquiry or footer', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const header = page.locator('.site-header');
  const headerPhone = header.locator('.header-phone');
  const contactBar = page.locator('.mobile-contact-bar');
  const call = contactBar.locator('.mobile-call');
  const inspection = contactBar.locator('.mobile-inspection');

  await expect(headerPhone).toBeHidden();
  await expect(call).toBeInViewport({ ratio: 1 });
  await expect(call).toContainText('(713) 909-4794');
  await expect(call).toHaveAttribute('href', 'tel:+17139094794');
  await expect(call.locator('svg')).toBeVisible();
  await expect(inspection).toBeInViewport({ ratio: 1 });
  await expect(inspection).toHaveAccessibleName('Get a free quote');
  await expect(inspection).toHaveAttribute('aria-haspopup', 'dialog');
  expect((await call.boundingBox())!.x).toBeLessThan((await inspection.boundingBox())!.x);

  await page.evaluate(() => window.scrollTo({ top: window.innerHeight, behavior: 'instant' }));
  await expect
    .poll(() => header.evaluate((el) => el.getBoundingClientRect().top))
    .toBeCloseTo(0, 1);
  await expect(headerPhone).toBeHidden();
  await expect(contactBar).toBeInViewport({ ratio: 1 });

  const menu = page.locator('.mobile-menu');
  await menu.locator(':scope > summary').click();
  await expect(menu).toHaveAttribute('open');
  const navigation = menu.getByRole('navigation', { name: 'Mobile navigation' });
  await navigation.locator('details > summary').first().click();
  await expect(menu).toHaveAttribute('data-disclosure-state', 'open');
  await expect(navigation.locator('details[data-expanded="true"]')).toHaveAttribute(
    'data-disclosure-state',
    'open',
  );
  await expect
    .poll(async () => {
      const [navBounds, headerBounds, barBounds] = await Promise.all([
        navigation.boundingBox(),
        header.boundingBox(),
        contactBar.boundingBox(),
      ]);
      return (
        navBounds!.x >= 0 &&
        navBounds!.x + navBounds!.width <= 390 &&
        navBounds!.y >= headerBounds!.y + headerBounds!.height - 1 &&
        navBounds!.y + navBounds!.height <= barBounds!.y
      );
    })
    .toBe(true);
  await expect
    .poll(() => navigation.evaluate((element) => element.scrollHeight > element.clientHeight))
    .toBe(true);
  const menuPhone = navigation.getByRole('link', { name: '(713) 909-4794', exact: true });
  await menuPhone.scrollIntoViewIfNeeded();
  await expect(menuPhone).toBeInViewport({ ratio: 1 });
  await inspection.click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(menu).not.toHaveAttribute('open');
  await page.getByRole('button', { name: 'Close roofing estimator', exact: true }).click();
  await page.goto('/contact#inspection');
  const firstField = page.getByLabel('Your name', { exact: true });
  await expect(firstField).toBeInViewport({ ratio: 1 });
  await expect
    .poll(async () => {
      const [fieldBounds, headerBounds] = await Promise.all([
        firstField.boundingBox(),
        header.boundingBox(),
      ]);
      return fieldBounds!.y - (headerBounds!.y + headerBounds!.height);
    })
    .toBeGreaterThanOrEqual(0);

  await firstField.focus();
  await expect(firstField).toBeFocused();
  await expect(contactBar).toBeHidden();
  await firstField.evaluate((el: HTMLInputElement) => el.blur());
  await expect(contactBar).toBeVisible();

  await page.evaluate(() =>
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }),
  );
  const backToTop = page.locator('.footer-bottom a[href="#main"]');
  await expect(backToTop).toBeInViewport({ ratio: 1 });
  await expect
    .poll(async () => {
      const [linkBounds, barBounds] = await Promise.all([
        backToTop.boundingBox(),
        contactBar.boundingBox(),
      ]);
      return linkBounds!.y + linkBounds!.height - barBounds!.y;
    })
    .toBeLessThanOrEqual(0);
});

test('desktop header keeps its phone link visible while scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');
  const header = page.locator('.site-header');
  const phone = header.locator('.header-phone');
  await expect(phone).toBeVisible();
  await expect(phone).toContainText('(713) 909-4794');
  await expect(phone).toHaveAttribute('href', 'tel:+17139094794');
  await expect(page.locator('.mobile-contact-bar')).toBeHidden();
  await page.evaluate(() => window.scrollTo({ top: window.innerHeight, behavior: 'instant' }));
  await expect
    .poll(() => header.evaluate((el) => el.getBoundingClientRect().top))
    .toBeCloseTo(0, 1);
  await expect(phone).toBeInViewport({ ratio: 1 });
});

test('every page is accessible, crawlable and free of horizontal overflow', async ({ page }) => {
  test.slow();
  for (const path of paths) {
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page.locator('main h1')).toHaveCount(1);
    for (const width of [1440, 1920, 768, 390]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
        `${path} at ${width}px`,
      ).toBeLessThanOrEqual(width);
    }
    const result = await new AxeBuilder({ page })
      .exclude('nextjs-portal')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze();
    expect(
      result.violations,
      `${path}: ${JSON.stringify(result.violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })))}`,
    ).toEqual([]);
  }
});

async function sampleMenuMotion(menu: Locator, finish = false) {
  return menu.evaluate(async (element, finish) => {
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    const animations = element.getAnimations({ subtree: true });
    for (const animation of animations) {
      if (finish) animation.finish();
      else {
        animation.pause();
        animation.currentTime = 100;
      }
    }
    const icon = element.querySelector(':scope > summary > span')!;
    const navigation = element.querySelector('nav')!;
    const iconMatrix = new DOMMatrix(getComputedStyle(icon).transform);
    return {
      animations: animations.length,
      angle: (Math.atan2(iconMatrix.b, iconMatrix.a) * 180) / Math.PI,
      offset: new DOMMatrix(getComputedStyle(navigation).transform).m42,
    };
  }, finish);
}

for (const menuWidth of [390, 768]) {
  test(`navigation motion and disclosure work at ${menuWidth}px`, async ({ page }) => {
    await page.setViewportSize({ width: menuWidth, height: 844 });
    await page.goto('/');
    const menu = page.locator('.mobile-menu');
    const summary = menu.locator(':scope > summary');
    const navigation = menu.locator('nav');
    const opacity = () => navigation.evaluate((el) => Number(getComputedStyle(el).opacity));
    await expect(menu).toHaveAttribute('data-animated', 'true');
    await summary.click();
    const opening = await sampleMenuMotion(menu);
    expect(opening.animations).toBeGreaterThanOrEqual(2);
    expect(opening.angle).toBeGreaterThan(0);
    expect(opening.angle).toBeLessThan(45);
    expect(opening.offset).toBeGreaterThan(-12);
    expect(opening.offset).toBeLessThan(0);
    expect(await navigation.evaluate((el: HTMLElement) => el.inert)).toBe(false);
    const opened = await sampleMenuMotion(menu, true);
    expect(opened.angle).toBeCloseTo(45, 2);
    expect(opened.offset).toBe(0);
    await expect.poll(opacity).toBe(1);

    await summary.click();
    expect(await navigation.evaluate((el: HTMLElement) => el.inert)).toBe(true);
    const closing = await sampleMenuMotion(menu);
    expect(closing.angle).toBeGreaterThan(0);
    expect(closing.angle).toBeLessThan(45);
    expect(closing.offset).toBeGreaterThan(-12);
    expect(closing.offset).toBeLessThan(0);
    await page.keyboard.press('Tab');
    await expect(menu.locator('nav a:focus')).toHaveCount(0);
    await sampleMenuMotion(menu, true);
    await expect(menu).not.toHaveAttribute('open');
    expect(await navigation.evaluate((el) => el.getBoundingClientRect().height)).toBe(0);

    // Reverse the opening twice before it finishes; native state and focusability must agree.
    await summary.click();
    await summary.evaluate((element: HTMLElement) => {
      element.click();
      element.click();
    });
    await expect(menu).toHaveAttribute('open');
    expect(await navigation.evaluate((el: HTMLElement) => el.inert)).toBe(false);
    await sampleMenuMotion(menu, true);
    await menu.getByRole('link', { name: 'Our services', exact: true }).click();
    await expect(page).toHaveURL('/services');
    await expect(menu).not.toHaveAttribute('open');
    await summary.click();
    await page.keyboard.press('Escape');
    await expect(menu).not.toHaveAttribute('open');
    await expect(summary).toBeFocused();
    expect(await navigation.evaluate((el: HTMLElement) => el.inert)).toBe(true);
  });
}

test('navigation opens and closes immediately with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const width of [390, 768]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    const menu = page.locator('.mobile-menu');
    await expect(menu).toHaveAttribute('data-animated', 'true');
    await menu.locator(':scope > summary').click();
    const opened = await sampleMenuMotion(menu);
    expect(opened.animations).toBe(0);
    expect(opened.angle).toBeCloseTo(45, 2);
    expect(opened.offset).toBe(0);
    await page.keyboard.press('Escape');
    await expect(menu).not.toHaveAttribute('open');
    expect((await sampleMenuMotion(menu)).animations).toBe(0);
    await expect(menu.locator(':scope > summary')).toBeFocused();
  }
});

test('desktop roofing and About dropdowns open on hover and lead to child pages', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  for (const [menu, path] of [
    ['Roof Replacement', '/services/asphalt-shingle-roofing'],
    ['Roof Repair', '/services/hail-damage'],
    ['Commercial Roofing', '/services/commercial-roof-maintenance'],
    ['Multi-Family Roofing', '/services/multi-family-roof-replacement'],
    ['Roof Insurance Claims', '/contact?service=roof-insurance-claims'],
    ['About', '/about/our-process'],
  ]) {
    const trigger = nav.getByRole('link', { name: menu, exact: true });
    const child = trigger.locator('..').locator(`a[href="${path}"]`);
    await expect(child).toBeHidden();
    await trigger.hover();
    await expect(child).toBeVisible();
  }
  await nav.locator('a[href="/about/our-process"]').click();
  await expect(page).toHaveURL('/about/our-process');
});

test('desktop roofing dropdowns work with the keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  const toggle = nav.locator('summary[aria-label="Roof Replacement submenu"]');
  const asphalt = nav.getByRole('link', { name: 'Asphalt Shingle Roofing', exact: true });
  await toggle.focus();
  await page.keyboard.press('Enter');
  await expect(asphalt).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(asphalt).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(asphalt).toBeHidden();
  await expect(toggle).toBeFocused();
  await page.keyboard.press('Space');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/services/asphalt-shingle-roofing');
});

test.describe('touch navigation', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test('mobile roofing dropdowns reveal child pages on tap', async ({ page }) => {
    await page.goto('/');
    const menu = page.locator('.mobile-menu');
    await menu.locator(':scope > summary').tap();
    const asphalt = page.locator('a[href="/services/asphalt-shingle-roofing"]');
    const replacement = menu.locator('nav details').filter({ has: asphalt });
    const child = replacement.getByRole('link', { name: 'Asphalt Shingle Roofing', exact: true });
    await expect(child).toBeHidden();
    await replacement.locator(':scope > summary').tap();
    await expect(child).toBeVisible();
    await child.tap();
    await expect(page).toHaveURL('/services/asphalt-shingle-roofing');
    await expect(menu).not.toHaveAttribute('open');
  });
});

test('services page shows property types and opens the matching inquiries and material details', async ({
  page,
}) => {
  await page.goto('/services');
  const section = page.getByRole('region', { name: 'Roofing & construction services' });
  await expect(section.getByRole('heading', { level: 1 })).toHaveText(
    'Roofing & construction services',
  );
  await expect(section.getByRole('article')).toHaveCount(3);
  const choices = [
    { name: 'Residential Roofing', slug: 'residential-roofing', image: 'residential-roofing.webp' },
    { name: 'Multi-Family Roofing', slug: 'multi-family-roofing', image: 'townhome-roofing.webp' },
    {
      name: 'Commercial Roofing',
      slug: 'commercial-roofing',
      image: 'commercial-building-roof.webp',
    },
  ];
  for (const choice of choices) {
    const heading = page.getByRole('heading', { name: choice.name, level: 2, exact: true });
    const card = section.getByRole('article').filter({ has: heading });
    await expect(card.getByRole('img')).toHaveAttribute('src', new RegExp(choice.image));
    await card.getByRole('link', { name: `Ask about ${choice.name.toLowerCase()}` }).click();
    await expect(page).toHaveURL(`/contact?service=${choice.slug}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(choice.name);
    await expect(page.getByLabel('How can we help?', { exact: true })).toHaveValue(choice.slug);
    await page.goBack();
    await expect(heading).toBeVisible();
  }
  await section.getByRole('link', { name: 'Asphalt shingles', exact: true }).click();
  await expect(page).toHaveURL('/services/asphalt-shingle-roofing');
  await page.locator('.faq-list summary').first().click();
  await expect(page.locator('.faq-list details').first()).toHaveAttribute('open');
  await page.goBack();
  await section.getByRole('link', { name: 'Metal roofing', exact: true }).click();
  await expect(page).toHaveURL('/services/standing-seam-metal-roofing');
});

test('services overview links to the main roofing pages', async ({ page }) => {
  await page.goto('/services');
  const main = page.locator('main');
  for (const slug of [
    'roof-replacement',
    'roof-repair',
    'commercial-roofing',
    'multi-family-roofing',
  ]) {
    await expect(main.locator(`a[href="/services/${slug}"]`).first()).toBeVisible();
  }
});

test('About photos and work navigation lead to the complete project gallery', async ({ page }) => {
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
    await page.goto('/about');
    const approachPhotos = page.locator('main img');
    await expect(approachPhotos).toHaveCount(3);
    for (const photo of await approachPhotos.all()) {
      await photo.scrollIntoViewIfNeeded();
      await expect(photo).toHaveAttribute('src', /%2Fimages%2Fprojects%2F/);
      await expect
        .poll(() => photo.evaluate((el: HTMLImageElement) => el.naturalWidth))
        .toBeGreaterThan(0);
    }
    if (width === 390) {
      await page.locator('.mobile-menu > summary').click();
      await page
        .getByRole('navigation', { name: 'Mobile navigation' })
        .getByRole('link', { name: 'Our work', exact: true })
        .click();
    } else {
      await page
        .getByRole('navigation', { name: 'Main navigation' })
        .getByRole('link', { name: 'Our work', exact: true })
        .click();
    }
    await expect(page).toHaveURL('/gallery');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Our work');
    const gallery = page.getByRole('region', { name: 'Completed roofing projects', exact: true });
    await expect(gallery.getByRole('figure')).toHaveCount(6);
    for (const photo of await gallery.getByRole('img').all()) {
      await photo.scrollIntoViewIfNeeded();
      await expect
        .poll(() => photo.evaluate((el: HTMLImageElement) => el.naturalWidth))
        .toBeGreaterThan(0);
    }
    const sourceLinks = gallery.getByRole('link', { name: /^View .* on Instagram$/ });
    await expect(sourceLinks).toHaveCount(6);
    for (const link of await sourceLinks.all()) {
      await expect(link).toHaveAttribute(
        'href',
        /^https:\/\/www\.instagram\.com\/stormsolutions_roofing\/p\/[\w-]+\/$/,
      );
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
  }
});

test('work showcase plays inline, pauses motion and opens the selected gallery photo', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');
  const work = page.getByRole('region', { name: 'Explore our work', exact: true });
  const video = work.locator('video');
  await expect(page.locator('#materials')).toHaveCount(0);
  await expect(video).not.toHaveAttribute('src');
  await work.scrollIntoViewIfNeeded();
  await expect
    .poll(() => video.evaluate((el: HTMLVideoElement) => !el.paused && el.readyState >= 2))
    .toBe(true);
  expect(await video.evaluate((el: HTMLVideoElement) => el.muted && el.playsInline)).toBe(true);
  await work.getByRole('button', { name: 'Pause motion', exact: true }).click();
  await expect(work).toHaveAttribute('data-motion', 'paused');
  expect(await video.evaluate((el: HTMLVideoElement) => el.paused)).toBe(true);
  const previews = work.getByRole('group', { name: 'Project previews' });
  const before = await previews.evaluate((el) => el.scrollLeft);
  await page.waitForTimeout(4500);
  expect(await previews.evaluate((el) => el.scrollLeft)).toBeCloseTo(before, 0);
  await work.getByRole('button', { name: 'Play motion', exact: true }).click();
  await expect.poll(() => video.evaluate((el: HTMLVideoElement) => !el.paused)).toBe(true);
  await work.getByRole('button', { name: 'Next project photos', exact: true }).click();
  await expect.poll(() => previews.evaluate((el) => el.scrollLeft)).toBeGreaterThan(20);
  await expect.poll(() => video.evaluate((el: HTMLVideoElement) => !el.paused)).toBe(true);
  const selected = previews.getByRole('link').last();
  await selected.click();
  await expect(page).toHaveURL('/gallery#spring-overhead-roof');
  const target = page.locator('#spring-overhead-roof');
  await expect(target).toBeInViewport();
  const header = page.locator('.site-header');
  await expect
    .poll(async () => {
      const [targetBounds, headerBounds] = await Promise.all([
        target.boundingBox(),
        header.boundingBox(),
      ]);
      return targetBounds!.y - (headerBounds!.y + headerBounds!.height);
    })
    .toBeGreaterThanOrEqual(0);
});

test('background video recovers from browser interruptions while respecting explicit pause', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');
  const work = page.getByRole('region', { name: 'Explore our work', exact: true });
  const video = work.locator('video');
  await work.scrollIntoViewIfNeeded();
  const playing = () => video.evaluate((el: HTMLVideoElement) => !el.paused && el.readyState >= 2);
  await expect.poll(playing).toBe(true);

  await video.evaluate((el: HTMLVideoElement) => el.pause());
  await expect(work).toHaveAttribute('data-motion', 'playing');
  await expect.poll(playing).toBe(true);

  await video.evaluate((el: HTMLVideoElement) => el.pause());
  await page.mouse.wheel(0, 40);
  await expect.poll(playing).toBe(true);

  await work.getByRole('button', { name: 'Pause motion', exact: true }).click();
  await page.mouse.wheel(0, -40);
  await page.waitForTimeout(500);
  expect(await video.evaluate((el: HTMLVideoElement) => el.paused)).toBe(true);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await work.scrollIntoViewIfNeeded();
  expect(await video.evaluate((el: HTMLVideoElement) => el.paused)).toBe(true);
  await work.getByRole('button', { name: 'Play motion', exact: true }).click();
  await expect.poll(playing).toBe(true);

  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await expect(work).toHaveAttribute('data-motion', 'paused');
  expect(await video.evaluate((el: HTMLVideoElement) => el.paused)).toBe(true);
  await work.scrollIntoViewIfNeeded();
  await expect.poll(playing).toBe(true);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(video).not.toHaveAttribute('src');
  expect(await video.evaluate((el: HTMLVideoElement) => el.paused)).toBe(true);
});

test('touching and focusing project photos does not pause the mobile background video', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const work = page.getByRole('region', { name: 'Explore our work', exact: true });
  const video = work.locator('video');
  await work.scrollIntoViewIfNeeded();
  await expect
    .poll(() => video.evaluate((el: HTMLVideoElement) => !el.paused && el.readyState >= 2))
    .toBe(true);
  const previews = work.getByRole('group', { name: 'Project previews' });
  await previews.dispatchEvent('touchstart');
  await expect(work).toHaveAttribute('data-photo-motion', 'paused');
  await expect(work).toHaveAttribute('data-motion', 'playing');
  expect(await video.evaluate((el: HTMLVideoElement) => el.paused)).toBe(false);
  await previews.getByRole('link').last().focus();
  await expect(previews.getByRole('link').last()).toBeInViewport();
  await expect.poll(() => video.evaluate((el: HTMLVideoElement) => !el.paused)).toBe(true);
  await page.mouse.move(0, 0);
  await work.getByRole('button', { name: 'Pause motion', exact: true }).click();
  await expect.poll(() => video.evaluate((el: HTMLVideoElement) => el.paused)).toBe(true);
  await work.getByRole('button', { name: 'Play motion', exact: true }).click();
  await expect(work).toHaveAttribute('data-photo-motion', 'playing');
  await expect.poll(() => video.evaluate((el: HTMLVideoElement) => !el.paused)).toBe(true);
});

test('homepage service cards and storm inspection copy match the approved layout', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');
  const cards = page.locator('#services article');
  await expect(cards).toHaveCount(3);
  const boxes = await cards.evaluateAll((elements) =>
    elements.map((el) => {
      const box = el.getBoundingClientRect();
      return { x: box.x, y: box.y };
    }),
  );
  expect(boxes[0].y).toBe(boxes[1].y);
  expect(boxes[1].y).toBe(boxes[2].y);
  expect(boxes[0].x).toBeLessThan(boxes[1].x);
  await expect(page.locator('.contact-banner')).toHaveCount(0);
  await expect(page.locator('#storm-heading')).toHaveText(
    'Are you suffering from storm damage? Start with an inspection',
  );
  await expect(page.locator('.storm-copy small')).toHaveCount(0);
});

test('reduced-motion visitors get a still work backdrop and a manually scrollable photo strip', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const work = page.getByRole('region', { name: 'Explore our work', exact: true });
  await work.scrollIntoViewIfNeeded();
  await expect(work).toHaveAttribute('data-motion', 'paused');
  await expect(work.locator('video')).not.toHaveAttribute('src');
  await expect(work.getByRole('button', { name: 'Pause motion' })).toHaveCount(0);
  const previews = work.getByRole('group', { name: 'Project previews' });
  await previews.hover();
  await page.mouse.wheel(10000, 0);
  await expect(previews.getByRole('link').last()).toBeInViewport({ ratio: 0.9 });
  const first = previews.getByRole('link').first();
  await first.focus();
  await expect(first).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => window.scrollX)).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/gallery#cypress-roof-replacement');
});

const propertyAddress = '123 Example Street, Unit 2, Houston, TX 77001';

async function fillInquiry(page: Page) {
  await page.getByLabel('Your name', { exact: true }).fill('Browser Test Homeowner');
  await page.getByLabel('Phone number', { exact: true }).fill('7135550123');
  await page.getByLabel('Email address', { exact: true }).fill('browser-test@example.invalid');
  await page.getByLabel('Property address', { exact: true }).fill(propertyAddress);
  await page.getByRole('checkbox').check();
}

test('service enquiries keep the matching selection and show contact options without photos', async ({
  page,
}) => {
  for (const service of [
    { name: 'Residential Roofing', slug: 'residential-roofing' },
    { name: 'Multi-Family Roofing', slug: 'multi-family-roofing' },
    { name: 'Commercial Roofing', slug: 'commercial-roofing' },
  ]) {
    await page.goto('/');
    await page.locator('#services').getByRole('link', { name: service.name, exact: true }).click();
    await expect(page).toHaveURL(`/contact?service=${service.slug}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(service.name);
    await expect(page.getByLabel('How can we help?', { exact: true })).toHaveValue(service.slug);
    await expect(page.locator('main img')).toHaveCount(0);
    await expect(
      page.locator('main').getByRole('link', { name: 'Storm Solutions on Instagram', exact: true }),
    ).toHaveAttribute('href', 'https://www.instagram.com/stormsolutions_roofing/');
    await expect(
      page.getByRole('link', { name: 'Storm Solutions on Google', exact: true }),
    ).toHaveAttribute('href', 'https://www.google.com/maps?cid=13712813624426170649');
    await expect(
      page.getByRole('heading', { name: 'Book Your FREE inspection Now', exact: true }),
    ).toBeVisible();
  }

  await page.locator('.header-cta').click();
  await expect(page).toHaveURL('/contact');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Get a free quote');
  await expect(page.getByLabel('How can we help?', { exact: true })).toHaveValue('unsure');

  await page.goto('/services/roof-maintenance-repairs');
  await page.getByRole('link', { name: 'Discuss your roof', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Roof repairs');
  await expect(page.getByLabel('How can we help?', { exact: true })).toHaveValue(
    'roof-maintenance-repairs',
  );
  await expect(page.locator('main img')).toHaveCount(0);

  await page.goto('/contact?service=unknown-service');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Get a free quote');
  await expect(page.getByLabel('How can we help?', { exact: true })).toHaveValue('unsure');
});

test('inquiry preselection, native validation and real local capture are truthful', async ({
  page,
}) => {
  await page.goto('/contact?service=standing-seam-metal-roofing');
  await expect(page.getByLabel('How can we help?', { exact: true })).toHaveValue(
    'standing-seam-metal-roofing',
  );
  await page.getByRole('button', { name: 'Send inquiry', exact: true }).click();
  await expect(page.getByLabel('Your name', { exact: true })).toBeFocused();
  await fillInquiry(page);
  const address = page.getByLabel('Property address', { exact: true });
  await address.fill('');
  await page.getByRole('button', { name: 'Send inquiry', exact: true }).click();
  await expect(address).toBeFocused();
  await address.fill(propertyAddress);
  await page.waitForTimeout(2100); // the real server intentionally rejects implausibly fast submissions
  const response = page.waitForResponse(
    (r) => r.url().includes('/api/inquiries') && r.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Send inquiry', exact: true }).click();
  const accepted = await response;
  expect(accepted.status()).toBe(202);
  const receipt = await accepted.json();
  await expect(page.locator('.form-status')).toContainText(
    'It has not been sent to Storm Solutions.',
  );
  await expect(page.locator('.form-status')).toBeFocused();
  await expect(page.locator('form')).toHaveCount(0);
  const saved = await readLead(page.request, receipt.leadId);
  expect(saved.email).toBe('browser-test@example.invalid');
  expect(saved.service).toBe('standing-seam-metal-roofing');
  expect(saved.address).toBe(propertyAddress);
  expect(saved.source).toBe('website_inquiry');
  expect(saved).not.toHaveProperty('zip');
});

test('delivery errors retain input and never show a success confirmation', async ({ page }) => {
  await page.route('**/api/inquiries', (route) =>
    route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({
        ok: false,
        message: 'We could not send your inquiry. Please try again or call (713) 909-4794.',
      }),
    }),
  );
  await page.goto('/contact');
  await fillInquiry(page);
  await page.getByRole('button', { name: 'Send inquiry', exact: true }).click();
  await expect(page.locator('.form-status')).toContainText('We could not send your inquiry.');
  await expect(page.getByLabel('Your name', { exact: true })).toHaveValue('Browser Test Homeowner');
  await expect(page.getByLabel('Property address', { exact: true })).toHaveValue(propertyAddress);
  await expect(page.getByRole('button', { name: 'Send inquiry', exact: true })).toBeEnabled();
  await expect(page.locator('.form-status')).toBeFocused();
});

test('address validation errors identify and focus the property address field', async ({
  page,
}) => {
  await page.route('**/api/inquiries', (route) =>
    route.fulfill({
      status: 400,
      contentType: 'application/json',
      body: JSON.stringify({
        ok: false,
        message: 'Please check the highlighted fields.',
        errors: { address: 'Enter the property address.' },
      }),
    }),
  );
  await page.goto('/contact');
  await fillInquiry(page);
  await page.getByRole('button', { name: 'Send inquiry', exact: true }).click();
  const address = page.getByLabel('Property address', { exact: true });
  await expect(address).toBeFocused();
  await expect(address).toHaveAttribute('aria-invalid', 'true');
  await expect(address).toHaveAccessibleDescription('Enter the property address.');
  await expect(address).toHaveValue(propertyAddress);
});

test('metadata, legacy redirects and custom 404 respond correctly', async ({ page, request }) => {
  await page.goto('/');
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute(
    'href',
    /^http:\/\/127\.0\.0\.1:3100\/?$/,
  );
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
    'content',
    'Storm Solutions Roofing & Construction',
  );
  await expect(page.locator('meta[property="og:description"]')).toHaveAttribute(
    'content',
    /Houston, Texas/,
  );
  const imageUrl = await page.locator('meta[property="og:image"]').getAttribute('content');
  expect(imageUrl).toMatch(/^https?:\/\//);
  await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute('content', imageUrl!);
  await expect(page.locator('meta[property="og:image:width"]')).toHaveAttribute('content', '1200');
  await expect(page.locator('meta[property="og:image:height"]')).toHaveAttribute('content', '630');
  const image = await request.get(imageUrl!);
  expect(image.status()).toBe(200);
  expect(image.headers()['content-type']).toContain('image/png');
  for (const [oldPath, destination] of [
    ['/home', '/'],
    ['/appointments', '/contact'],
    ['/quote', '/contact'],
    ['/services/p/basic-service-pee5z', '/services/standing-seam-metal-roofing'],
    ['/services/p/asphalt-shingles', '/services/asphalt-shingle-roofing'],
    ['/services/p/advanced-service-fray9', '/services/roof-inspections-storm-damage'],
    ['/services/p/advanced-service-1-cx64e', '/services/roof-maintenance-repairs'],
  ]) {
    const response = await request.get(oldPath, { maxRedirects: 0 });
    expect(response.status()).toBe(308);
    expect(response.headers().location).toBe(destination);
  }
  const missing = await page.goto('/does-not-exist');
  expect(missing?.status()).toBe(404);
  await expect(page.locator('main h1')).toContainText('right roof');
  expect((await request.get('/sitemap.xml')).status()).toBe(200);
  expect(await (await request.get('/robots.txt')).text()).toContain('Disallow: /');
});

test('new service and About pages have unique metadata, images, and inspection links', async ({
  page,
  request,
  baseURL,
}) => {
  test.slow();
  const servicePages = {
    'roof-replacement': 'roof-replacement',
    'roof-repair': 'roof-maintenance-repairs',
    'hail-damage': 'roof-inspections-storm-damage',
    'commercial-roofing': 'commercial-roofing',
    'commercial-roof-replacement': 'commercial-roofing',
    'commercial-roof-repair': 'commercial-roofing',
    'commercial-roof-maintenance': 'commercial-roofing',
    'multi-family-roofing': 'multi-family-roofing',
    'multi-family-roof-replacement': 'multi-family-roofing',
    'multi-family-roof-repair': 'multi-family-roofing',
    'multi-family-roof-maintenance': 'multi-family-roofing',
    'roof-insurance-claims': 'roof-insurance-claims',
  };
  const pages = [
    ...Object.entries(servicePages).map(([slug, service]) => ({
      path: `/services/${slug}`,
      inquiry: `/contact?service=${service}`,
    })),
    { path: '/about/our-process', inquiry: '/contact' },
  ];
  const titles = new Set<string>();
  const descriptions = new Set<string>();
  const sitemap = await request.get('/sitemap.xml');
  expect(sitemap.status()).toBe(200);
  const xml = await sitemap.text();

  for (const { path, inquiry } of pages) {
    const canonical = new URL(path, baseURL).href;
    expect(xml).toContain(`<loc>${canonical}</loc>`);
    expect((await page.goto(path))?.status()).toBe(200);
    await expect(page.locator('main h1')).toHaveCount(1);
    await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', canonical);
    const description = page.locator('meta[name=description]');
    await expect(description).toHaveAttribute('content', /\S/);
    descriptions.add((await description.getAttribute('content'))!);
    const title = await page.title();
    expect(title).toMatch(/\| Storm Solutions$/);
    titles.add(title);

    const main = page.locator('main');
    const photo = main.getByRole('img').first();
    await expect(photo).toHaveAttribute('alt', /\S/);
    await photo.scrollIntoViewIfNeeded();
    await expect
      .poll(() => photo.evaluate((el: HTMLImageElement) => el.naturalWidth), { message: path })
      .toBeGreaterThan(0);
    await expect(
      main.getByRole('link', { name: 'Get a Free Quote', exact: true }).first(),
    ).toHaveAttribute('href', inquiry);
  }
  expect(titles.size).toBe(pages.length);
  expect(descriptions.size).toBe(pages.length);
});

test('new service inspection links preselect the matching lead category', async ({ page }) => {
  for (const [slug, service] of [
    ['roof-replacement', 'roof-replacement'],
    ['roof-repair', 'roof-maintenance-repairs'],
    ['commercial-roof-maintenance', 'commercial-roofing'],
    ['multi-family-roof-replacement', 'multi-family-roofing'],
    ['roof-insurance-claims', 'roof-insurance-claims'],
  ]) {
    await page.goto(`/services/${slug}`);
    await page
      .locator('main')
      .getByRole('link', { name: 'Get a Free Quote', exact: true })
      .first()
      .click();
    await expect(page).toHaveURL(`/contact?service=${service}`);
    await expect(page.getByLabel('How can we help?', { exact: true })).toHaveValue(service);
  }
});

test('core content and contact alternatives remain available without JavaScript', async ({
  browser,
}) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    viewport: { width: 390, height: 844 },
  });
  const page = await context.newPage();
  await page.goto('http://127.0.0.1:3100/');
  await expect(page.locator('main h1')).toContainText(
    'Roofing, repairs and storm damage inspections in',
  );
  const menu = page.locator('.mobile-menu');
  await expect(menu).not.toHaveAttribute('data-animated');
  await menu.locator(':scope > summary').click();
  await expect(menu).toHaveAttribute('open');
  await expect(menu.locator('nav')).not.toHaveAttribute('inert');
  await menu.getByRole('link', { name: 'Our services', exact: true }).click();
  await expect(page).toHaveURL('http://127.0.0.1:3100/services');
  await menu.locator(':scope > summary').click();
  const asphalt = page.locator('a[href="/services/asphalt-shingle-roofing"]');
  const replacement = menu.locator('nav details').filter({ has: asphalt });
  await replacement.locator(':scope > summary').click();
  await replacement.getByRole('link', { name: 'Asphalt Shingle Roofing', exact: true }).click();
  await expect(page).toHaveURL('http://127.0.0.1:3100/services/asphalt-shingle-roofing');
  await page.goto('http://127.0.0.1:3100/contact');
  await expect(page.locator('.contact-phone')).toBeVisible();
  await expect(page.locator('.contact-email')).toBeVisible();
  await expect(page.locator('form')).toBeHidden();
  await expect(page.locator('.contact-phone')).toHaveAttribute('href', 'tel:+17139094794');
  await context.close();
});

test('keyboard visitors can reveal the skip link and reach main content', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Skip to content', exact: true });
  await expect(skip).toBeFocused();
  expect(await skip.evaluate((el) => getComputedStyle(el).clipPath)).toBe('none');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#main$/);
});
