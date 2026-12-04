import { test, expect } from '@playwright/test';

const room = {
  schemaVersion: 1, id: 'picture-room', name: 'Picture room', width: 6, depth: 5, height: 2.7,
  wallColor: '#f9f5ed', floorColor: '#d4b48c', source: 'Demo layout', updatedAt: '2026-12-01T10:00:00.000Z',
  furniture: [{ id: 'sofa', type: 'sofa', x: 30, y: 40, rotation: 0 }, { id: 'bed', type: 'bed', x: 70, y: 60, rotation: 90 }],
};

test('each saved space shows a still 3D picture of the room as saved', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(value => localStorage.setItem('3d-room.spaces', JSON.stringify([value, { ...value, id: 'second', name: 'Second room', furniture: [] }])), room);
  await page.goto('/#library');
  const first = page.getByRole('img', { name: 'Picture room in 3D: 6 × 5 m with 2 pieces' });
  await expect(first).toBeVisible();
  await expect(first).toHaveAttribute('src', /^data:image\/png/);
  await expect(page.getByRole('img', { name: 'Second room in 3D: 6 × 5 m with 0 pieces' })).toBeVisible();
  // A still picture: no live 3D view per card.
  await expect(page.locator('.library-grid canvas')).toHaveCount(0);
  // The picture reflects the room: different furniture, different picture.
  const sources = await page.locator('.room-picture img').evaluateAll(images => images.map(image => image.src));
  expect(new Set(sources).size).toBe(2);
  expect(errors).toEqual([]);
});
