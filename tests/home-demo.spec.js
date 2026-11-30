import { test, expect } from '@playwright/test';

const hero = page => page.getByRole('region', { name: 'Sample room in 3D' });

test('home 3D room builds, turns, pauses and replays without changing the draft', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(hero(page)).toHaveAttribute('data-phase', 'building');
  await expect(hero(page).locator('canvas')).toBeVisible();
  await expect(hero(page)).toHaveAttribute('data-phase', 'turning', { timeout: 15000 });
  await expect(hero(page).locator('.hero-3d-chip').first()).toHaveText(/^\d+(\.\d+)? m$/);
  await page.getByRole('button', { name: 'Pause animation' }).click();
  await expect(hero(page)).toHaveAttribute('data-phase', 'paused');
  await expect(page.getByRole('button', { name: 'Play animation', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Replay animation' }).click();
  await expect(hero(page)).toHaveAttribute('data-phase', 'building');
  await page.screenshot({ path: testInfo.outputPath('home-3d.png') });
  await page.locator('main').getByRole('button', { name: /Create a space/ }).click();
  await page.getByRole('button', { name: 'Continue to check walls' }).click();
  await page.getByRole('button', { name: 'Continue to furnish' }).click();
  await expect(page.getByRole('heading', { name: 'In your room · 0' })).toBeVisible();
});

test('reduced motion shows the finished room without motion controls, and mobile stays in the viewport', async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(hero(page)).toHaveAttribute('data-phase', 'still');
  await expect(page.getByRole('button', { name: /Pause animation|Replay animation/ })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Three steps. That’s it.' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await hero(page).screenshot({ path: testInfo.outputPath('home-3d-mobile.png') });
});

test('the three steps, feature tiles and questions describe the app, and the units example switches', async ({ page }) => {
  await page.goto('/');
  const steps = page.getByRole('list').filter({ hasText: 'Step 1' });
  await expect(steps.getByRole('listitem')).toHaveCount(3);
  await expect(steps).toContainText('Add your plan.');
  await expect(steps).toContainText('Furnish at real size.');
  await expect(steps).toContainText('Style it and save.');
  const example = page.locator('.feature-tile').filter({ hasText: 'Feet or metres.' });
  await expect(example).toContainText('6 × 5 m');
  await example.getByRole('button', { name: 'Feet' }).click();
  await expect(example).toContainText('19.7 × 16.4 ft');
  const question = page.locator('details').filter({ hasText: 'Do I need an account?' });
  await question.locator('summary').click();
  await expect(question).toContainText('Rooms are saved in this browser.');
  await page.getByRole('button', { name: 'See your saved spaces' }).click();
  await expect(page).toHaveURL(/#library$/);
});

test('without WebGL the home page shows a still preview of the sample room', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) { return /webgl/.test(type) ? null : original.call(this, type, ...rest); };
  });
  await page.goto('/');
  await expect(hero(page)).toHaveAttribute('data-phase', 'still');
  await expect(hero(page).getByRole('img', { name: /room preview/ })).toBeVisible();
});
