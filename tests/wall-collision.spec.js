import { test, expect } from '@playwright/test';
import { saveRoom } from './save-room.js';
import { PerspectiveCamera, Vector3 } from 'three';
import { furnitureFitsWalls } from '../src/room/collision.js';

const room = {
  schemaVersion: 1, id: 'wall-room', name: 'Wall room', width: 6, depth: 6, height: 2.7,
  wallColor: '#e5e9dc', floorColor: '#d4b48c', source: 'Demo layout',
  referenceImage: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',
  planWalls: { aspect: 1, items: [{ a: [0.5, 0], b: [0.5, 1], t: 0.01 }] },
  furniture: [{ id: 'chair', type: 'chair', x: 20, y: 40, rotation: 0 }],
};
async function saved(page) {
  await saveRoom(page, { returnToFurnish: true });
  return page.evaluate(() => JSON.parse(localStorage.getItem('3d-room.spaces'))[0]);
}
test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.addInitScript(value => localStorage.setItem('3d-room.spaces', JSON.stringify([value])), room);
  await page.goto('/#library');
  await page.getByRole('button', { name: 'Open Wall room' }).click();
});

test('2D drag and sliders stop at walls; invalid sizes and rotations keep a valid footprint', async ({ page }) => {
  await page.getByRole('button', { name: '2D', exact: true }).click();
  const chair = page.getByRole('button', { name: 'Select Chair', exact: true });
  const box = await chair.boundingBox();
  const scene = await page.locator('.room-scene').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + scene.width * 0.6, box.y + box.height / 2);
  await page.mouse.up();
  let result = await saved(page);
  expect(result.furniture[0].x).toBeGreaterThan(20);
  expect(result.furniture[0].x).toBeLessThan(42);
  expect(furnitureFitsWalls(result, result.furniture[0])).toBe(true);
  await page.getByRole('slider', { name: /Horizontal/ }).fill('90');
  result = await saved(page);
  expect(result.furniture[0].x).toBeLessThan(42);
  await page.getByRole('button', { name: 'Turn right 45°', exact: true }).click();
  result = await saved(page);
  expect(furnitureFitsWalls(result, result.furniture[0])).toBe(true);
  await page.getByRole('spinbutton', { name: 'Selected object width (m)', exact: true }).fill('6');
  await page.getByRole('button', { name: 'Apply object dimensions', exact: true }).click();
  await expect(page.locator('.dimension-message')).toContainText('crosses a wall');
  result = await saved(page);
  expect(result.furniture[0].width).toBeUndefined();
  expect(furnitureFitsWalls(result, result.furniture[0])).toBe(true);
});

test('3D dragging stops at a hidden wall', async ({ page }, testInfo) => {
  await page.getByRole('button', { name: 'Walls on', exact: true }).click();
  const canvas = page.locator('.room-3d canvas');
  const rect = await canvas.boundingBox();
  const camera = new PerspectiveCamera(45, rect.width / rect.height, 0.1, 300);
  const distance = 6 * Math.max(1.05, 0.8 / camera.aspect);
  camera.position.set(distance, distance * 0.8, distance);
  camera.lookAt(0, 0.9, 0);
  camera.updateMatrixWorld();
  const project = (x, y, z) => {
    const p = new Vector3(x, y, z).project(camera);
    return { x: rect.x + (p.x + 1) * rect.width / 2, y: rect.y + (1 - p.y) * rect.height / 2 };
  };
  const start = project(-1.55, 0.4, -0.35), end = project(2, 0.4, -0.35);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 5 });
  await page.mouse.up();
  const result = await saved(page);
  expect(result.furniture[0].x).toBeGreaterThan(20);
  expect(result.furniture[0].x).toBeLessThan(42);
  expect(furnitureFitsWalls(result, result.furniture[0])).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('stopped-at-hidden-wall.png'), fullPage: true });
});
