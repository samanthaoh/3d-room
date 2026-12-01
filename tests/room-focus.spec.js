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

test('floor clicks focus rooms in 3D while 2D remains a full-layout preview', async ({ page }, testInfo) => {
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
  await expect(picker).toHaveCount(0);
  await expect(page.locator('.preview-caption')).toContainText('Layout preview');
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


test('2D always shows the full layout without room selection and preserves 3D focus', async ({ page }) => {
  const furnished = { ...room, furniture: [
    { id: 'left', type: 'chair', x: 20, y: 40, rotation: 0 },
    { id: 'right', type: 'bed', x: 65, y: 40, rotation: 0 },
  ] };
  await page.addInitScript(value => localStorage.setItem('3d-room.spaces', JSON.stringify([value])), furnished);
  await page.goto('/#library');
  await page.getByRole('button', { name: 'Open Two rooms' }).click();
  const picker = page.getByRole('combobox', { name: 'Focus on room' });
  await picker.selectOption({ label: 'Room 1' });
  await page.getByRole('button', { name: '2D', exact: true }).click();
  await expect(picker).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Select Chair', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Select Queen bed', exact: true })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Space name', exact: true })).toBeVisible();
  const bounds = await page.locator('.room-scene').boundingBox();
  await page.mouse.click(bounds.x + bounds.width * 0.75, bounds.y + bounds.height * 0.2);
  await expect(page.locator('.room-3d canvas')).toHaveCount(0);
  await expect(picker).toHaveCount(0);
  await page.getByRole('button', { name: '3D', exact: true }).click();
  await expect(page.locator('.room-3d-help')).toContainText('Room 1 focused');
});

test('reviewing room use removes bathrooms from focus and saves that choice', async ({ page }) => {
  await page.addInitScript(value => {
    if (!localStorage.getItem('3d-room.spaces')) localStorage.setItem('3d-room.spaces', JSON.stringify([value]));
  }, room);
  await page.goto('/#library');
  await page.getByRole('button', { name: 'Open Two rooms' }).click();
  const picker = page.getByRole('combobox', { name: 'Focus on room' });
  await picker.selectOption({ label: 'Room 1' });
  await expect(page.locator('.room-detail-size')).toContainText('m²');
  await page.getByText('Review space types', { exact: true }).click();
  await page.getByRole('combobox', { name: 'Space type for Room 1', exact: true }).selectOption('bathroom');
  await expect(picker.locator('option')).toHaveCount(2);
  await expect(picker).toHaveValue('');
  await expect(page.getByRole('combobox', { name: 'Space type for Bathroom 1', exact: true })).toHaveValue('bathroom');
  await page.getByRole('button', { name: 'Save space', exact: true }).click();
  await page.reload();
  await page.getByRole('link', { name: 'My spaces', exact: true }).click();
  await page.getByRole('button', { name: 'Open Two rooms' }).click();
  await expect(picker.locator('option')).toHaveCount(2);
  await page.getByText('Review space types', { exact: true }).click();
  await page.getByRole('combobox', { name: 'Space type for Bathroom 1', exact: true }).selectOption('room');
  await expect(picker.locator('option')).toHaveCount(3);
});

test('local OCR excludes labeled bathrooms and laundry even when saved as rooms', async ({ page }) => {
  await page.goto('/');
  const image = await page.evaluate(() => {
    const canvas = document.createElement('canvas'); canvas.width = 900; canvas.height = 600;
    const context = canvas.getContext('2d'); context.fillStyle = 'white'; context.fillRect(0, 0, 900, 600);
    context.fillStyle = 'black'; context.font = 'bold 28px Arial'; context.textAlign = 'center';
    context.fillText('BEDROOM', 150, 270); context.fillText('BATH', 450, 270);
    context.fillText('W', 710, 270); context.fillText('D', 790, 270);
    return canvas.toDataURL();
  });
  const fixture = { ...room, width: 9, depth: 6, name: 'Label check', referenceImage: image, planWalls: { aspect: 2 / 3, items: [
    wall([0, 0], [1, 0]), wall([1, 0], [1, 1]), wall([1, 1], [0, 1]), wall([0, 1], [0, 0]),
    wall([1 / 3, 0], [1 / 3, 1]), wall([2 / 3, 0], [2 / 3, 1]),
  ] } };
  const { roomRegions } = await import('../src/room/regions.js');
  fixture.roomTypes = Object.fromEntries(roomRegions(fixture).spaces.map(area => [area.key, 'room']));
  await page.evaluate(value => localStorage.setItem('3d-room.spaces', JSON.stringify([value])), fixture);
  await page.goto('/#library');
  await page.getByRole('button', { name: 'Open Label check' }).click();
  await page.getByText('Review space types', { exact: true }).click();
  await expect(page.getByText('Plan labels: W D', { exact: true })).toBeVisible({ timeout: 20000 });
  await expect(page.getByText('Plan labels: BATH', { exact: true })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Focus on room' }).locator('option')).toHaveCount(2);
  await expect(page.getByRole('combobox', { name: 'Space type for Bathroom 1', exact: true })).toHaveValue('bathroom');
  await expect(page.getByRole('combobox', { name: 'Space type for Laundry 1', exact: true })).toHaveValue('laundry');
  await page.getByRole('button', { name: 'Save space', exact: true }).click();
  const evidence = await page.evaluate(() => JSON.parse(localStorage.getItem('3d-room.spaces'))[0].spaceEvidence);
  expect(Object.values(evidence).map(item => item.kind).sort()).toEqual(['bathroom', 'laundry', 'room']);
});

test('clicking the original plan creates editable room names that survive reopening', async ({ page }) => {
  await page.addInitScript(value => {
    if (!localStorage.getItem('3d-room.spaces')) localStorage.setItem('3d-room.spaces', JSON.stringify([value]));
  }, room);
  await page.goto('/#library');
  await page.getByRole('button', { name: 'Open Two rooms' }).click();
  await page.getByRole('button', { name: 'Name rooms on plan', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Name rooms on your plan' });
  await expect(dialog).toBeVisible();
  const map = dialog.locator('.room-naming-map');
  const rect = await map.boundingBox();
  await page.mouse.click(rect.x + rect.width * 0.25, rect.y + rect.height * 0.3);
  const input = dialog.getByRole('textbox', { name: 'Room name', exact: true });
  await expect(input).toBeFocused();
  await input.fill('Bedroom A');
  await dialog.getByRole('button', { name: 'Apply name', exact: true }).click();
  await expect(dialog.getByRole('button', { name: 'Rename Bedroom A', exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Rename Bedroom A', exact: true }).click();
  await input.fill('Guest bedroom');
  await input.press('Enter');
  await dialog.getByRole('button', { name: 'Close room naming', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: 'Focus on room' }).locator('option')).toContainText(['All rooms', 'Guest bedroom']);
  await page.getByRole('button', { name: 'Save space', exact: true }).click();
  await page.reload();
  await page.getByRole('link', { name: 'My spaces', exact: true }).click();
  await page.getByRole('button', { name: 'Open Two rooms' }).click();
  await page.getByRole('button', { name: 'Name rooms on plan', exact: true }).click();
  await expect(dialog.getByRole('button', { name: 'Rename Guest bedroom', exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Rename Guest bedroom', exact: true }).click();
  await dialog.getByRole('button', { name: 'Remove label', exact: true }).click();
  await expect(dialog.getByRole('button', { name: 'Rename Guest bedroom', exact: true })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});

test('named rooms become distinct persistent focus spots despite merged detection', async ({ page }) => {
  const { roomRegions } = await import('../src/room/regions.js');
  const fixture = { ...room, id: 'merged', name: 'Merged plan', planWalls: { ...room.planWalls, items: room.planWalls.items.slice(0, 4) } };
  const area = roomRegions(fixture).spaces[0];
  fixture.spaceEvidence = { [area.key]: { kind: 'review', text: 'BEDROOM CLOSET' } };
  await page.addInitScript(value => {
    if (!localStorage.getItem('3d-room.spaces')) localStorage.setItem('3d-room.spaces', JSON.stringify([value]));
  }, fixture);
  await page.goto('/#library');
  await page.getByRole('button', { name: 'Open Merged plan' }).click();
  const picker = page.getByRole('combobox', { name: 'Focus on room' });
  await expect(picker.locator('option')).toHaveCount(1);
  await page.getByRole('button', { name: 'Name rooms on plan', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Name rooms on your plan' });
  const bounds = await dialog.locator('.room-naming-map').boundingBox();
  for (const [x, name] of [[0.25, 'Bedroom A'], [0.75, 'Bedroom B']]) {
    await page.mouse.click(bounds.x + bounds.width * x, bounds.y + bounds.height * 0.35);
    await dialog.getByRole('textbox', { name: 'Room name', exact: true }).fill(name);
    await expect(dialog.getByRole('checkbox', { name: 'Use as room focus' })).toBeChecked();
    await dialog.getByRole('button', { name: 'Apply name', exact: true }).click();
  }
  await dialog.getByRole('button', { name: 'Close room naming', exact: true }).click();
  await expect(picker.locator('option')).toHaveText(['All rooms', 'Bedroom A', 'Bedroom B']);
  await picker.selectOption({ label: 'Bedroom A' });
  await expect(page.locator('.room-detail-size')).toContainText('room boundary not confirmed');
  await expect(page.locator('.room-3d-help')).toContainText('Bedroom A focused');
  const first = await page.locator('.room-3d canvas').screenshot();
  await picker.selectOption({ label: 'Bedroom B' });
  await expect(page.locator('.room-3d-help')).toContainText('Bedroom B focused');
  expect((await page.locator('.room-3d canvas').screenshot()).equals(first)).toBe(false);
  await page.getByRole('textbox', { name: 'Focused room name' }).fill('Office');
  await expect(picker.locator('option')).toHaveText(['All rooms', 'Bedroom A', 'Office']);
  await page.getByRole('button', { name: 'Save space', exact: true }).click();
  await page.reload();
  await page.getByRole('link', { name: 'My spaces', exact: true }).click();
  await page.getByRole('button', { name: 'Open Merged plan' }).click();
  await picker.selectOption({ label: 'Office' });
  await expect(page.locator('.room-3d-help')).toContainText('Office focused');
  await page.getByRole('button', { name: 'Name rooms on plan', exact: true }).click();
  await dialog.getByRole('button', { name: 'Rename Office', exact: true }).click();
  await dialog.getByRole('checkbox', { name: 'Use as room focus' }).uncheck();
  await dialog.getByRole('button', { name: 'Apply name', exact: true }).click();
  await dialog.getByRole('button', { name: 'Close room naming', exact: true }).click();
  await expect(picker.locator('option')).toHaveText(['All rooms', 'Bedroom A']);
});
