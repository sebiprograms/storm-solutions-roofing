import { test, expect, type Locator, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readdir, readFile, unlink } from 'node:fs/promises';
const paths = [
  '/',
  '/services',
  '/services/standing-seam-metal-roofing',
  '/services/asphalt-shingle-roofing',
  '/services/roof-inspections-storm-damage',
  '/services/roof-maintenance-repairs',
  '/about',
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

test('phone reviews scroll sideways while the page stays within the viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const reviews = page.getByRole('group', { name: 'Customer reviews' });
  const cards = reviews.locator('figure');
  await reviews.scrollIntoViewIfNeeded();
  await expect(cards).toHaveCount(4);
  await expect(cards.first()).toBeInViewport({ ratio: 1 });
  await expect(cards.last()).not.toBeInViewport();
  await reviews.hover();
  await page.mouse.wheel(1400, 0);
  await expect(cards.last()).toBeInViewport({ ratio: 0.95 });
  await expect(cards.first()).not.toBeInViewport();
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
  await expect(inspection).toHaveAccessibleName('Request inspection');
  await expect(inspection).toHaveAttribute('href', '/contact#inspection');
  expect((await call.boundingBox())!.x).toBeLessThan((await inspection.boundingBox())!.x);

  await page.evaluate(() => window.scrollTo({ top: window.innerHeight, behavior: 'instant' }));
  await expect
    .poll(() => header.evaluate((el) => el.getBoundingClientRect().top))
    .toBeCloseTo(0, 1);
  await expect(headerPhone).toBeHidden();
  await expect(contactBar).toBeInViewport({ ratio: 1 });

  const menu = page.locator('.mobile-menu');
  await menu.locator('summary').click();
  await expect(menu).toHaveAttribute('open');
  await inspection.click();
  await expect(page).toHaveURL('/contact#inspection');
  await expect(menu).not.toHaveAttribute('open');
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
    const icon = element.querySelector('summary > span')!;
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
    const summary = menu.locator('summary');
    const navigation = menu.locator('nav');
    const opacity = () =>
      menu.evaluate((el) => Number(getComputedStyle(el, '::details-content').opacity));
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
    await expect.poll(opacity).toBe(0);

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
    await menu.locator('summary').click();
    const opened = await sampleMenuMotion(menu);
    expect(opened.animations).toBe(0);
    expect(opened.angle).toBeCloseTo(45, 2);
    expect(opened.offset).toBe(0);
    await page.keyboard.press('Escape');
    await expect(menu).not.toHaveAttribute('open');
    expect((await sampleMenuMotion(menu)).animations).toBe(0);
    await expect(menu.locator('summary')).toBeFocused();
  }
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

test('project photos appear on About and roof systems navigation reaches completed work', async ({
  page,
}) => {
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
      await page.locator('.mobile-menu summary').click();
      await page
        .getByRole('navigation', { name: 'Mobile navigation' })
        .getByRole('link', { name: 'Roof systems', exact: true })
        .click();
    } else {
      await page
        .getByRole('navigation', { name: 'Main navigation' })
        .getByRole('link', { name: 'Roof systems', exact: true })
        .click();
    }
    await expect(page).toHaveURL('/#projects');
    const portfolio = page.getByRole('region', { name: 'Completed roofs', exact: true });
    await expect(portfolio.getByRole('figure')).toHaveCount(6);
    for (const photo of await portfolio.getByRole('img').all()) {
      await photo.scrollIntoViewIfNeeded();
      await expect
        .poll(() => photo.evaluate((el: HTMLImageElement) => el.naturalWidth))
        .toBeGreaterThan(0);
    }
    const sourceLinks = portfolio.getByRole('link', { name: /^View .* on Instagram$/ });
    await expect(sourceLinks).toHaveCount(6);
    for (const link of await sourceLinks.all()) {
      await expect(link).toHaveAttribute(
        'href',
        /^https:\/\/www\.instagram\.com\/stormsolutions_roofing\/p\/[\w-]+\/$/,
      );
    }
    expect(
      await portfolio.evaluate((el) => Boolean(el.nextElementSibling?.matches('#materials'))),
    ).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
  }
});

test('roof assembly remains interactive with reduced motion and a keyboard', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const toggle = page.locator('.system-open');
  await expect(toggle).toHaveAccessibleName('Look beneath the surface');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await toggle.focus();
  await page.keyboard.press('Enter');
  await expect(toggle).toHaveAccessibleName('Bring it together');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Enter');
  await expect(toggle).toHaveAccessibleName('Look beneath the surface');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  const barrier = page.getByRole('button', { name: 'Weather barrier', exact: true });
  await barrier.focus();
  await page.keyboard.press('Enter');
  await expect(barrier).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.layer-description h3')).toHaveText('Protection beneath the finish');
  await expect(page.locator('.roof-system')).toHaveClass(/is-open/);
  await expect(page.locator('.roof-system')).toHaveAttribute('data-manual', 'true');
  expect(
    await page.locator('.layer-surface').evaluate((el) => getComputedStyle(el).transitionDuration),
  ).toBe('0s');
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
  const before = new Set(await readdir('.local/leads').catch(() => [] as string[]));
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
  expect((await response).status()).toBe(202);
  await expect(page.locator('.form-status')).toContainText(
    'It has not been sent to Storm Solutions.',
  );
  await expect(page.locator('.form-status')).toBeFocused();
  await expect(page.locator('form')).toHaveCount(0);
  const created = (await readdir('.local/leads')).filter((file) => !before.has(file));
  expect(created).toHaveLength(1);
  const localFile = `.local/leads/${created[0]}`;
  try {
    const saved = JSON.parse(await readFile(localFile, 'utf8'));
    expect(saved.inquiry.email).toBe('browser-test@example.invalid');
    expect(saved.inquiry.service).toBe('standing-seam-metal-roofing');
    expect(saved.inquiry.address).toBe(propertyAddress);
    expect(saved.inquiry).not.toHaveProperty('zip');
  } finally {
    await unlink(localFile);
  }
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
  await menu.locator('summary').click();
  await expect(menu).toHaveAttribute('open');
  await expect(menu.locator('nav')).not.toHaveAttribute('inert');
  await menu.getByRole('link', { name: 'Our services', exact: true }).click();
  await expect(page).toHaveURL('http://127.0.0.1:3100/services');
  await page.goto('http://127.0.0.1:3100/contact');
  await expect(page.locator('.contact-phone')).toBeVisible();
  await expect(page.locator('.contact-email')).toBeVisible();
  await expect(page.locator('form')).toBeHidden();
  await expect(page.locator('.contact-phone')).toHaveAttribute('href', 'tel:+17139094794');
  await context.close();
});

test('roof toggle follows scroll and restored reload state before manual takeover', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');
  test.skip(
    !(await page.evaluate(() => CSS.supports('animation-timeline', 'view()'))),
    'Native scroll animation is unavailable; manual controls are covered separately.',
  );
  await page
    .locator('#materials')
    .evaluate((el) => window.scrollTo({ top: (el as HTMLElement).offsetTop, behavior: 'instant' }));
  const surfaceY = () =>
    page
      .locator('.layer-surface')
      .evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m42);
  await expect.poll(surfaceY).toBeLessThan(-40);
  const toggle = page.locator('.system-open');
  await expect(toggle).toHaveAccessibleName('Bring it together');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  // A reload restores the scroll position and the CSS-open assembly, before any manual input.
  await page.reload();
  await expect.poll(surfaceY).toBeLessThan(-40);
  await expect(toggle).toHaveAccessibleName('Bring it together');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  const firstCollapse = await toggle.evaluate(async (button) => {
    const elements = Array.from(document.querySelectorAll('.roof-layer'));
    const positions = elements.map((el) => new DOMMatrix(getComputedStyle(el).transform).m42);
    (button as HTMLButtonElement).click();
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
    return elements.map((el, index) => {
      const transition = el
        .getAnimations()
        .find(
          (animation) =>
            animation instanceof CSSTransition && animation.transitionProperty === 'transform',
        );
      const effect = transition?.effect;
      const firstFrame =
        effect instanceof KeyframeEffect ? effect.getKeyframes()[0].transform : null;
      return {
        start: positions[index],
        from: firstFrame ? new DOMMatrix(String(firstFrame)).m42 : null,
        duration: effect?.getComputedTiming().duration,
      };
    });
  });
  for (const layer of firstCollapse) {
    expect(layer.duration).toBe(1100);
    expect(layer.from).toBeCloseTo(layer.start, 2);
  }
  await expect(page.locator('#materials')).toHaveAttribute('data-manual', 'true');
  await expect.poll(surfaceY).toBe(0);
  await expect(toggle).toHaveAccessibleName('Look beneath the surface');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await toggle.click();
  await expect.poll(surfaceY).toBeLessThan(-40);
  await expect(toggle).toHaveAccessibleName('Bring it together');
  await page.getByRole('button', { name: 'Roof deck', exact: true }).click();
  await expect(page.locator('#materials')).toHaveAttribute('data-manual', 'true');
  await page.getByRole('button', { name: 'Bring it together', exact: true }).click();
  await expect.poll(surfaceY).toBe(0);
  await page
    .locator('#materials')
    .evaluate((el) =>
      window.scrollTo({ top: (el as HTMLElement).offsetTop + 200, behavior: 'instant' }),
    );
  await expect.poll(surfaceY).toBe(0);
});

test('automatic roof toggle follows reduced-motion and mobile layout changes', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');
  test.skip(
    !(await page.evaluate(() => CSS.supports('animation-timeline', 'view()'))),
    'Native scroll animation is unavailable; manual controls are covered separately.',
  );
  await page
    .locator('#materials')
    .evaluate((el) => window.scrollTo({ top: (el as HTMLElement).offsetTop, behavior: 'instant' }));
  const toggle = page.locator('.system-open');
  const surfaceY = () =>
    page
      .locator('.layer-surface')
      .evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m42);
  await expect.poll(surfaceY).toBeLessThan(-40);
  await expect(toggle).toHaveAccessibleName('Bring it together');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(surfaceY).toBe(0);
  await expect(toggle).toHaveAccessibleName('Look beneath the surface');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect.poll(surfaceY).toBeLessThan(-40);
  await expect(toggle).toHaveAccessibleName('Bring it together');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(surfaceY).toBe(0);
  await expect(toggle).toHaveAccessibleName('Look beneath the surface');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await toggle.click();
  await expect(toggle).toHaveAccessibleName('Bring it together');
  await expect.poll(surfaceY).toBeLessThan(-40);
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
