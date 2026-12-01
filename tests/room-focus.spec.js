import { test, expect } from '@playwright/test';
import { PerspectiveCamera, Vector3 } from 'three';

const wall = (a, b) => ({ a, b, t: 0.015 });
const room = {
  schemaVersion: 1, id: 'two-rooms', name: 'Two rooms', width: 10, depth: 8, height: 2.7,
  wallColor: '#e5e9dc', floorColor: '#d4b48c', furniture: [], source: 'Demo layout',
  referenceImage: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',
  planWalls: { aspect: 0.8, items: [
    wall([0.05, 0.05], [0.95, 0.05]), wall([0.95, 0.05], [0.95, 0.95]),
    wall([0.95, 0.95], [0.05, 0.95]), wall([0.05, 0.95], [0.05, 0.05]),
    wall([0.5, 0.05], [0.5, 0.4]), wall([0.5, 0.55], [0.5, 0.95]),
  ] },
};

test('floor clicks focus separate rooms in 3D and 2D, with a keyboard picker and return to all rooms', async ({ page }, testInfo) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.addInitScript(value => localStorage.setItem('3d-room.spaces', JSON.stringify([value])), room);
  await page.goto('/#library');
  await page.getByRole('button', { name: 'Open Two rooms' }).click();
  const canvas = page.locator('.room-3d canvas');
  await expect(canvas).toBeVisible();
  const picker = page.getByRole('combobox', { name: 'Focus on room' });
  await expect(picker.locator('option')).toHaveCount(3);
  await page.getByRole('button', { name: 'Walls on', exact: true }).click();
  const rect = await canvas.boundingBox();
  const camera = new PerspectiveCamera(45, rect.width / rect.height, 0.1, 300);
  const distance = 10 * Math.max(1.05, 0.8 / camera.aspect);
  camera.position.set(distance, distance * 0.8, distance);
  camera.lookAt(0, 0.9, 0);
  camera.updateMatrixWorld();
  const point = new Vector3(-3, 0, 0).project(camera);
  await page.mouse.click(rect.x + (point.x + 1) / 2 * rect.width, rect.y + (1 - point.y) / 2 * rect.height);
  await expect(page.locator('.room-3d-help')).toContainText('Room 1 focused');
  await expect(page.getByRole('button', { name: 'Walls off', exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('focused-room.png'), fullPage: true });
  await page.getByRole('button', { name: 'All rooms', exact: true }).click();
  await expect(picker).toHaveValue('');
  await page.getByRole('button', { name: '2D', exact: true }).click();
  const plan = page.locator('.room-scene');
  const bounds = await plan.boundingBox();
  await page.mouse.click(bounds.x + bounds.width * 0.75, bounds.y + bounds.height * 0.5);
  await expect(canvas).toHaveCount(0);
  await expect(page.locator('.preview-caption')).toContainText('Room 2');
  await page.getByRole('button', { name: '3D', exact: true }).click();
  await picker.selectOption({ label: 'Room 1' });
  await expect(page.locator('.room-3d-help')).toContainText('Room 1 focused');
  await page.getByRole('button', { name: 'Reset view' }).click();
  await expect(picker).toHaveValue('');
  await page.getByRole('button', { name: 'Save space', exact: true }).click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('3d-room.spaces'))[0]);
  expect(saved.planWalls).toEqual(room.planWalls);
  expect(saved.furniture).toEqual([]);
  expect(errors).toEqual([]);
});

test('room names update independently without replacing the canvas and survive reopening', async ({ page }) => {
  await page.addInitScript(value => {
    if (!localStorage.getItem('3d-room.spaces')) localStorage.setItem('3d-room.spaces', JSON.stringify([value]));
  }, room);
  await page.goto('/#library');
  await page.getByRole('button', { name: 'Open Two rooms' }).click();
  const picker = page.getByRole('combobox', { name: 'Focus on room' });
  await picker.selectOption({ label: 'Room 1' });
  const canvas = page.locator('.room-3d canvas');
  await canvas.evaluate(element => { element.dataset.renameCheck = 'original'; });
  const name = page.getByRole('textbox', { name: 'Focused room name' });
  await name.fill('Kitchen');
  await expect(canvas).toHaveAttribute('data-rename-check', 'original');
  await expect(page.locator('.room-3d-help')).toContainText('Kitchen focused');
  await picker.selectOption({ label: 'Room 2' });
  await name.fill('Bedroom');
  await name.press('Tab');
  await picker.selectOption({ label: 'Kitchen' });
  await expect(name).toHaveValue('Kitchen');
  await name.fill('   ');
  await name.press('Tab');
  await expect(name).toHaveValue('Room 1');
  await name.fill('Kitchen');
  await page.getByRole('button', { name: 'Save space', exact: true }).click();
  await page.reload();
  await page.getByRole('link', { name: 'My spaces', exact: true }).click();
  await page.getByRole('button', { name: 'Open Two rooms' }).click();
  await picker.selectOption({ label: 'Bedroom' });
  await expect(name).toHaveValue('Bedroom');
  await picker.selectOption({ label: 'Kitchen' });
  await expect(name).toHaveValue('Kitchen');
});


test('focused 2D shows only its room and furniture, and preserves coordinates when dragging', async ({ page }, testInfo) => {
  const furnished = { ...room, furniture: [
    { id: 'left', type: 'chair', x: 20, y: 40, rotation: 0 },
    { id: 'right', type: 'bed', x: 65, y: 40, rotation: 0 },
  ] };
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.addInitScript(value => localStorage.setItem('3d-room.spaces', JSON.stringify([value])), furnished);
  await page.goto('/#library');
  await page.getByRole('button', { name: 'Open Two rooms' }).click();
  await page.getByRole('button', { name: '2D', exact: true }).click();
  const picker = page.getByRole('combobox', { name: 'Focus on room' });
  await picker.selectOption({ label: 'Room 1' });
  await expect(page.locator('.room-3d canvas')).toHaveCount(0);
  await expect(page.locator('.room-focus-crop')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Select Queen bed', exact: true })).toHaveCount(0);
  const chair = page.getByRole('button', { name: 'Select Chair', exact: true });
  await expect(chair).toBeVisible();
  const scene = await page.locator('.room-scene').boundingBox();
  const bounds = await chair.boundingBox();
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width / 2 + scene.width * 0.03, bounds.y + bounds.height / 2, { steps: 5 });
  await page.mouse.up();
  await page.getByRole('button', { name: 'Save space', exact: true }).click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('3d-room.spaces'))[0]);
  expect(saved.furniture.find(item => item.id === 'left').x).toBeCloseTo(23, 0);
  expect(saved.furniture.find(item => item.id === 'right')).toEqual(furnished.furniture[1]);
  await page.getByRole('button', { name: 'Add potted plant to room', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Select Potted plant', exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('focused-2d.png'), fullPage: true });
  await picker.selectOption({ label: 'Room 2' });
  await expect(chair).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Select Queen bed', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'All rooms', exact: true }).click();
  await expect(page.locator('.room-focus-crop')).toHaveCount(0);
  await expect(chair).toBeVisible();
  await expect(page.getByRole('button', { name: 'Select Queen bed', exact: true })).toBeVisible();
});
