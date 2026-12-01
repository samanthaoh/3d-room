import { test, expect } from '@playwright/test';

const fixture = {
  schemaVersion: 1, id: 'resize-plan', name: 'Resize plan', width: 6, depth: 4, height: 2.7,
  wallColor: '#e5e9dc', floorColor: '#d4b48c', source: 'plan.png', furniture: [],
  plan: { widthM: 8, aspect: 0.75, x: -1, y: -1, estimated: false },
  planWalls: { aspect: 0.75, items: [
    { a: [0.125, 1 / 6], b: [0.875, 1 / 6], t: 0.01 },
    { a: [0.125, 1 / 6], b: [0.125, 5 / 6], t: 0.01 },
    { a: [0.875, 1 / 6], b: [0.875, 5 / 6], t: 0.01 },
    { a: [0.125, 5 / 6], b: [0.875, 5 / 6], t: 0.01 },
  ] },
  roomLabels: [{ id: 'named', name: 'Studio', x: 0.5, y: 0.5, focus: true, aspect: 0.75 }],
};

test('manual dimensions stretch the floor plan in 2D and 3D and persist its placement', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.goto('/');
  const image = await page.evaluate(() => {
    const canvas = document.createElement('canvas'); canvas.width = 400; canvas.height = 300;
    const c = canvas.getContext('2d'); c.fillStyle = 'white'; c.fillRect(0, 0, 400, 300);
    c.fillStyle = '#f3d0a0'; c.fillRect(50, 50, 150, 200); c.fillStyle = '#b0cfdd'; c.fillRect(200, 50, 150, 200);
    c.strokeStyle = '#333'; c.lineWidth = 4; c.strokeRect(50, 50, 300, 200);
    return canvas.toDataURL();
  });
  await page.evaluate(value => localStorage.setItem('3d-room.spaces', JSON.stringify([value])), { ...fixture, referenceImage: image });
  await page.goto('/#library');
  await page.getByRole('button', { name: 'Open Resize plan' }).click();
  await page.getByRole('button', { name: '2D', exact: true }).click();
  const beforeStyle = await page.locator('.floor-plan img').getAttribute('style');
  await page.getByRole('link', { name: /Your room/ }).click();
  await page.getByRole('button', { name: 'Room size', exact: true }).click();
  await page.locator('#room-width').fill('9');
  await page.locator('#room-depth').fill('8');
  await page.getByRole('button', { name: 'Apply dimensions', exact: true }).click();
  await expect(page.locator('.floor-plan img')).toHaveAttribute('style', beforeStyle);
  await expect.poll(async () => { const bounds = await page.locator('.room-scene').boundingBox(); return bounds.width / bounds.height; }).toBeCloseTo(9 / 8, 2);
  await page.getByRole('button', { name: 'Continue to furnish & style' }).click();
  await expect(page.locator('.room-3d canvas')).toBeVisible();
  await page.getByRole('button', { name: 'Save space', exact: true }).click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('3d-room.spaces'))[0]);
  expect(saved.plan.widthM).toBe(12);
  expect(saved.plan.aspect).toBe(1);
  expect(saved.plan.imageAspect).toBe(0.75);
  expect(saved.plan.x).toBe(-1.5);
  expect(saved.plan.y).toBe(-2);
  expect(saved.roomLabels).toEqual(fixture.roomLabels);
  const texture = await page.evaluate(async value => {
    const { floorPlanTexture } = await import('/src/components/floorPlanTexture.js');
    const texture = await floorPlanTexture(value);
    const result = { width: texture.image.width, height: texture.image.height };
    texture.dispose(); return result;
  }, saved);
  expect(texture.width / texture.height).toBeCloseTo(9 / 8, 2);
  await page.screenshot({ path: testInfo.outputPath('resized-plan-3d.png'), fullPage: true });
  await page.reload();
  await page.getByRole('link', { name: 'My spaces', exact: true }).click();
  await page.getByRole('button', { name: 'Open Resize plan' }).click();
  await page.getByRole('button', { name: '2D', exact: true }).click();
  await expect(page.locator('.floor-plan img')).toHaveAttribute('style', beforeStyle);
  await expect(page.locator('.canvas-foot')).toContainText('9 × 8 m');
});
