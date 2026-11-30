import { test, expect } from '@playwright/test';

test('custom concave outline updates both views and survives resize and save/reopen', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 1100 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/#walls');
  await page.getByRole('button', { name: 'L-shaped', exact: true }).click();
  await expect(page.locator('.room-area')).toContainText('15.00 m²');
  await expect(page.locator('.outline-floor polygon')).toHaveAttribute('points', '0,0 100,0 100,50 50,50 50,100 0,100');
  await page.getByText('Wall lengths', { exact: true }).click();
  await expect(page.locator('.outline-lengths li')).toHaveCount(6);
  await page.getByText('Customize corners', { exact: true }).click();
  await page.getByRole('spinbutton', { name: 'Corner 4 X (m)', exact: true }).fill('3');
  await page.getByRole('spinbutton', { name: 'Corner 5 X (m)', exact: true }).fill('3');
  await page.getByRole('button', { name: 'Apply outline', exact: true }).click();
  await expect(page.locator('.room-area')).toContainText('16.00 m²');
  await page.getByRole('spinbutton', { name: 'Corner 4 X (m)', exact: true }).fill('9');
  await page.getByRole('button', { name: 'Apply outline', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('boundary order');
  await expect(page.locator('.room-area')).toContainText('16.00 m²');
  await page.locator('#room-width').fill('10');
  await page.getByRole('button', { name: 'Apply dimensions', exact: true }).click();
  await expect(page.locator('.room-area')).toContainText('32.00 m²');
  // Saving happens on Furnish & style in the three-step flow.
  await page.getByRole('button', { name: 'Continue to furnish & style' }).click();
  await page.getByRole('button', { name: 'Save space', exact: true }).click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('3d-room.spaces'))[0]);
  expect(saved.outline[3]).toEqual([0.6, 0.5]);
  await page.screenshot({ path: testInfo.outputPath('custom-outline-2d.png'), fullPage: true });
  await page.getByRole('button', { name: '3D', exact: true }).click();
  await expect(page.locator('.room-3d canvas')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('custom-outline-3d.png'), fullPage: true });
  await page.reload();
  await page.getByRole('link', { name: 'My spaces', exact: true }).click();
  await page.getByRole('button', { name: 'Open My living room' }).click();
  await page.getByRole('link', { name: /Your room/ }).click();
  await page.getByRole('button', { name: 'Room size', exact: true }).click();
  await expect(page.locator('.room-area')).toContainText('32.00 m²');
  expect(errors).toEqual([]);
});

test('shape controls work on mobile and feet conversion preserves an unapplied corner', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#walls');
  await page.getByRole('button', { name: 'U-shaped', exact: true }).click();
  await page.getByText('Customize corners', { exact: true }).click();
  await page.getByRole('spinbutton', { name: 'Corner 5 Y (m)', exact: true }).fill('2');
  await page.getByRole('button', { name: 'Feet', exact: true }).click();
  await page.getByRole('button', { name: 'Apply outline', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  // Saving happens on Furnish & style in the three-step flow.
  await page.getByRole('button', { name: 'Continue to furnish & style' }).click();
  await page.getByRole('button', { name: 'Save space', exact: true }).click();
  const outline = await page.evaluate(() => JSON.parse(localStorage.getItem('3d-room.spaces'))[0].outline);
  expect(outline[4][1]).toBeCloseTo(0.5);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
