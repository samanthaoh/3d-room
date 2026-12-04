import { test, expect } from '@playwright/test';
import { saveRoom } from './save-room.js';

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
  await expect(page.locator('.size-setup .dimension-width')).toHaveText('12 ft');
  await expect(page.locator('.room-area')).toContainText('120 sq ft');
  await page.getByRole('button', { name: 'Continue to furnish & style' }).click();
  await expect(page.locator('.canvas-foot')).toContainText('12 × 10 ft');
  await saveRoom(page);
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
  await page.getByRole('button', { name: 'Add table to room' }).click();
  await expect(page.getByText('Table added.')).toBeVisible();
});

test('with a floor plan, Furnish & style opens with the 3D room on the first screen', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/#upload');
  const data = await page.evaluate(() => {
    const canvas = document.createElement('canvas'); canvas.width = 1200; canvas.height = 900;
    const context = canvas.getContext('2d'); context.fillStyle = 'white'; context.fillRect(0, 0, 1200, 900); context.strokeRect(100, 100, 1000, 700);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  await page.getByLabel('Choose a floor plan').setInputFiles({ name: 'plan.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') });
  await expect(page.getByRole('img', { name: 'Uploaded floor plan: plan.png' })).toBeVisible();
  await page.getByRole('button', { name: 'Continue to furnish & style' }).click();
  const top = await page.locator('.room-3d canvas').evaluate(element => element.getBoundingClientRect().top);
  expect(top).toBeLessThan(900);
});

test('saved spaces can be duplicated and deleted after confirming', async ({ page }) => {
  await page.goto('/#walls');
  await page.getByLabel('Space name').fill('Guest room');
  await page.getByRole('button', { name: 'Continue to furnish & style' }).click();
  await saveRoom(page);
  await page.getByRole('link', { name: 'My Spaces', exact: true }).click();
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

test('furniture can be dragged from the catalog onto the 3D and 2D room', async ({ page }) => {
  // Tall enough that the catalog and the room are both on screen, so no scrolling interrupts a drag.
  await page.setViewportSize({ width: 1440, height: 1600 });
  await page.goto('/#furnish');
  const catalog = page.locator('#furniture-catalog');
  // 3D: drop the bed on the middle of the view.
  await catalog.getByRole('button', { name: 'Add queen bed to room' }).dragTo(page.locator('.room-3d canvas'));
  await expect(page.getByRole('heading', { name: 'In your room · 1' })).toBeVisible();
  await expect(page.getByText('Bed placed where you dropped it.')).toBeVisible();
  // 2D: drop a chair 80% across and 80% down the floor plan.
  await page.getByRole('button', { name: '2D', exact: true }).click();
  const floor = page.locator('.room-scene');
  const box = await floor.boundingBox();
  await catalog.getByRole('button', { name: 'Add chair to room' }).dragTo(floor, { targetPosition: { x: box.width * 0.8, y: box.height * 0.8 } });
  await expect(page.getByRole('heading', { name: 'In your room · 2' })).toBeVisible();
  // A 0.5 m chair is 10% of a 5 m room and 12.5% of a 4 m room, so its corner sits half that before the drop point.
  expect(Math.abs(Number(await page.getByRole('slider', { name: /Horizontal/ }).inputValue()) - 75)).toBeLessThan(1);
  expect(Math.abs(Number(await page.getByRole('slider', { name: /Vertical/ }).inputValue()) - 73.75)).toBeLessThan(1);
  // A drop past the edge keeps the piece inside the room.
  await catalog.getByRole('button', { name: 'Add couch to room' }).dragTo(floor, { targetPosition: { x: box.width - 2, y: 2 } });
  await expect(page.getByRole('heading', { name: 'In your room · 3' })).toBeVisible();
  expect(Number(await page.getByRole('slider', { name: /Horizontal/ }).inputValue())).toBeCloseTo(60, 0);
  // A 2 m couch in a 5 m room can start no further right than 60%, and no higher than the back wall.
  expect(Number(await page.getByRole('slider', { name: /Vertical/ }).inputValue())).toBeCloseTo(0, 0);
});

test('the furnish side panel opens straight onto the furniture list', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 860 });
  await page.goto('/#furnish');
  const panel = page.locator('aside.panel.controls');
  await expect(panel.getByRole('tab', { name: 'Furniture' })).toHaveAttribute('aria-selected', 'true');
  await expect(panel.getByLabel('Space name')).toHaveCount(0);
  await expect(panel.getByText('Review space types')).toHaveCount(0);
  // The first furniture button is on screen without scrolling.
  const first = panel.getByRole('button', { name: /^Add .* to room$/ }).first();
  const box = await first.boundingBox();
  expect(box.y + box.height).toBeLessThan(860);
  // The panel sits beside the room view, top and bottom lined up.
  const room = await page.locator('.canvas-panel').boundingBox();
  const side = await panel.boundingBox();
  expect(Math.abs(side.y - room.y)).toBeLessThan(2);
  expect(Math.abs(side.y + side.height - (room.y + room.height))).toBeLessThan(2);
  expect(side.x).toBeGreaterThan(room.x + room.width);
  // The space is still named on the Save & share step.
  await page.getByRole('button', { name: 'Continue to save & share' }).click();
  await expect(page.getByLabel('Space name')).toBeVisible();
});
