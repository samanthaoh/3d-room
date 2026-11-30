import { test, expect } from '@playwright/test';

const savedRooms = page => page.evaluate(() => JSON.parse(localStorage.getItem('3d-room.spaces') || '[]'));

test('feet typed into metre fields can be switched to feet, and the unit is remembered', async ({ page }) => {
  await page.goto('/#walls');
  await page.getByLabel('Width (m)', { exact: true }).fill('12');
  await page.getByLabel('Length (m)', { exact: true }).fill('10');
  await page.getByRole('button', { name: 'Apply dimensions' }).click();
  await expect(page.getByText('Did you measure in feet?')).toBeVisible();
  await page.getByRole('button', { name: 'Use 12 × 10 ft instead' }).click();
  await expect(page.getByLabel('Width (ft)', { exact: true })).toHaveValue('12');
  await expect(page.getByLabel('Length (ft)', { exact: true })).toHaveValue('10');
  await expect(page.getByLabel('Wall height (ft)', { exact: true })).toHaveValue('8.9');
  await expect(page.getByText('Measurements have not been applied yet.')).toHaveCount(0);
  await expect(page.locator('.canvas-foot')).toContainText('12 × 10 ft');
  await expect(page.locator('.room-area')).toContainText('120 sq ft');
  await page.getByRole('button', { name: 'Save space', exact: true }).click();
  expect((await savedRooms(page))[0]).toMatchObject({ width: 3.6576, depth: 3.048, height: 2.7 });
  await page.reload();
  await page.goto('/#walls');
  await expect(page.getByLabel('Width (ft)', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Metres', exact: true }).click();
  await expect(page.getByLabel('Width (m)', { exact: true })).toBeVisible();
});

test('a second piece of furniture lands in an open spot', async ({ page }) => {
  await page.goto('/#furnish');
  await page.getByRole('button', { name: 'Add couch to room' }).click();
  await page.locator('#furniture-catalog').getByRole('button', { name: /^Table/ }).click();
  await page.getByRole('button', { name: 'Add table to room' }).click();
  await expect(page.getByRole('region', { name: 'Furniture fit checks' })).toContainText('No boundary or overlap issues found.');
  await expect(page.getByText('Table added in an open spot.')).toBeVisible();
});

test('the floor plan starts collapsed on Furnish so the editor is on the first screen', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/#upload');
  const data = await page.evaluate(() => {
    const canvas = document.createElement('canvas'); canvas.width = 1200; canvas.height = 900;
    const context = canvas.getContext('2d'); context.fillStyle = 'white'; context.fillRect(0, 0, 1200, 900); context.strokeRect(100, 100, 1000, 700);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  await page.getByLabel('Choose a floor plan').setInputFiles({ name: 'plan.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') });
  await page.getByRole('button', { name: 'Continue to check walls' }).click();
  await expect(page.getByRole('img', { name: 'Uploaded floor plan: plan.png' })).toBeVisible();
  await page.getByRole('button', { name: 'Continue to furnish' }).click();
  await expect(page.getByRole('button', { name: 'Show reference' })).toBeVisible();
  const top = await page.locator('.room-3d canvas').evaluate(element => element.getBoundingClientRect().top);
  expect(top).toBeLessThan(900);
});

test('saved spaces can be duplicated and deleted after confirming', async ({ page }) => {
  await page.goto('/#walls');
  await page.getByLabel('Space name').fill('Guest room');
  await page.getByRole('button', { name: 'Save & return to library' }).click();
  await page.getByRole('button', { name: 'Duplicate Guest room' }).click();
  await expect(page.getByRole('heading', { name: 'Guest room (copy)' })).toBeVisible();
  expect(await savedRooms(page)).toHaveLength(2);
  await page.getByRole('button', { name: 'Delete Guest room', exact: true }).click();
  await page.getByRole('button', { name: 'Cancel' }).click();
  expect(await savedRooms(page)).toHaveLength(2);
  await page.getByRole('button', { name: 'Delete Guest room', exact: true }).click();
  await page.getByRole('group', { name: 'Confirm deleting Guest room' }).getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('“Guest room” deleted.')).toBeVisible();
  const remaining = await savedRooms(page);
  expect(remaining.map(room => room.name)).toEqual(['Guest room (copy)']);
});

test('skip link moves keyboard focus to the main content without leaving the page', async ({ page }) => {
  await page.goto('/#library');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#library$/);
  await expect(page.locator('main')).toBeFocused();
});
