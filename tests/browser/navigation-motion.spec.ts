import { expect, test, type Locator } from '@playwright/test';

async function frame(panel: Locator, progress: number) {
  return panel.evaluate((element, progress) => {
    const animation = element.getAnimations().find((item) => item.effect instanceof KeyframeEffect);
    if (!animation || !(animation.effect instanceof KeyframeEffect))
      throw new Error('Expected a measured disclosure animation.');
    animation.pause();
    animation.currentTime = Number(animation.effect.getTiming().duration) * progress;
    const style = getComputedStyle(element);
    return {
      height: element.getBoundingClientRect().height,
      target: Number.parseFloat(String(animation.effect.getKeyframes().at(-1)?.height)),
      opacity: Number(style.opacity),
      offset: new DOMMatrix(style.transform).m42,
      inert: (element as HTMLElement).inert,
    };
  }, progress);
}

async function finish(menu: Locator) {
  await menu.evaluate((element) => {
    for (const animation of element.getAnimations({ subtree: true })) animation.finish();
  });
}

for (const width of [390, 960]) {
  test(`menu height reverses continuously and disables closing links at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/contact');
    const menu = page.locator('.mobile-menu');
    const summary = menu.locator(':scope > summary');
    const panel = menu.locator(':scope > nav');
    await expect(menu).toHaveAttribute('data-animated', 'true');
    expect(await menu.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
    await summary.click();
    const opening = await frame(panel, 0.2);
    expect(opening.height).toBeGreaterThan(0);
    expect(opening.height).toBeLessThan(opening.target - 1);
    expect(opening.opacity).toBeGreaterThan(0);
    expect(opening.opacity).toBeLessThan(1);
    expect(opening.offset).toBeGreaterThan(-10);
    expect(opening.offset).toBeLessThan(0);
    await summary.evaluate((el: HTMLElement) => el.click());
    const reversal = await frame(panel, 0);
    expect(reversal.height).toBeCloseTo(opening.height, 0);
    expect(reversal.inert).toBe(true);
    await expect(summary).toHaveAttribute('aria-expanded', 'false');
    const closing = await frame(panel, 0.4);
    expect(closing.height).toBeLessThan(opening.height);
    await summary.evaluate((el: HTMLElement) => el.click());
    expect((await frame(panel, 0)).height).toBeCloseTo(closing.height, 0);
    await finish(menu);
    await expect(menu).toHaveAttribute('data-disclosure-state', 'open');
    expect(await panel.evaluate((el: HTMLElement) => el.style.height)).toBe('');
    expect(await panel.evaluate((el: HTMLElement) => el.inert)).toBe(false);
    await page.keyboard.press('Escape');
    expect(await panel.evaluate((el: HTMLElement) => el.inert)).toBe(true);
    await expect(summary).toBeFocused();
    await expect(menu).not.toHaveAttribute('open');
  });

  test(`submenus resize an opening parent and move following links fluidly at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto('/contact');
    const menu = page.locator('.mobile-menu');
    await expect(menu).toHaveAttribute('data-animated', 'true');
    const groups = menu.locator('nav details');
    await menu.locator(':scope > summary').click();
    await groups
      .nth(0)
      .locator('summary')
      .evaluate((el: HTMLElement) => el.click());
    await groups
      .nth(1)
      .locator('summary')
      .evaluate((el: HTMLElement) => el.click());
    await expect(groups.nth(0)).toHaveAttribute('data-expanded', 'false');
    expect(
      await groups
        .nth(0)
        .locator(':scope > div')
        .evaluate((el: HTMLElement) => el.inert),
    ).toBe(true);
    await expect(menu.locator('nav details[data-expanded="true"]')).toHaveCount(1);
    await expect(menu).toHaveAttribute('data-disclosure-state', 'open');
    await expect(groups.nth(1)).toHaveAttribute('data-disclosure-state', 'open');
    await expect(groups.nth(0)).not.toHaveAttribute('open');
    expect(
      await menu.locator(':scope > nav').evaluate((element: HTMLElement) => {
        const natural = (element.firstElementChild as HTMLElement).getBoundingClientRect().height;
        const max = Number.parseFloat(getComputedStyle(element).maxHeight);
        return Math.abs(element.getBoundingClientRect().height - Math.min(natural, max));
      }),
    ).toBeLessThan(2);
    const panel = groups.nth(1).locator(':scope > div');
    const height = (await panel.boundingBox())!.height;
    const following = groups.nth(2).locator('summary');
    const before = (await following.boundingBox())!.y;
    await groups
      .nth(1)
      .locator('summary')
      .evaluate((el: HTMLElement) => el.click());
    const closing = await frame(panel, 0.4);
    expect(closing.height).toBeGreaterThan(0);
    expect(closing.height).toBeLessThan(height);
    expect((await following.boundingBox())!.y).toBeLessThan(before);
    await finish(menu);
    await expect(groups.nth(1)).not.toHaveAttribute('open');
    expect((await following.boundingBox())!.y).toBeLessThan(before - closing.height);
  });
}

test('desktop dropdowns reveal real height and disable links when dismissed', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/contact');
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  const group = nav.locator('details').first();
  await expect(group).toHaveAttribute('data-animated', 'true');
  await nav.getByRole('link', { name: 'Roof Replacement', exact: true }).hover();
  const panel = group.locator(':scope > div');
  const opening = await frame(panel, 0.2);
  expect(opening.height).toBeGreaterThan(0);
  expect(opening.height).toBeLessThan(opening.target);
  await finish(group);
  await expect(group).toHaveAttribute('data-disclosure-state', 'open');
  await page.locator('h1').click();
  expect(await panel.evaluate((el: HTMLElement) => el.inert)).toBe(true);
  expect((await frame(panel, 0.4)).height).toBeGreaterThan(0);
  await finish(group);
  await expect(group).not.toHaveAttribute('open');
});

test('reduced motion settles all disclosures immediately', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const width of [390, 960, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto('/contact');
    const menu = width <= 1024 ? page.locator('.mobile-menu') : page.locator('.desktop-nav');
    if (width <= 1024) {
      await expect(menu).toHaveAttribute('data-animated', 'true');
      await menu.locator(':scope > summary').click();
    }
    const group = menu.locator('details').first();
    await expect(group).toHaveAttribute('data-animated', 'true');
    await group.locator('summary').focus();
    await page.keyboard.press('Enter');
    await expect(group).toHaveAttribute('data-disclosure-state', 'open');
    expect(await menu.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
    await page.keyboard.press('Escape');
    await expect(group).not.toHaveAttribute('open');
  }
});
