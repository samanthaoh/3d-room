import { test, expect } from '@playwright/test';
import { saveRoom } from './save-room.js';
import { roomFocus } from './room-focus-menu.js';

const room = {
  schemaVersion: 1, id: 'grouped-plan', name: 'Grouped plan', width: 10, depth: 8, height: 2.7,
  wallColor: '#e5e9dc', floorColor: '#d4b48c', source: 'Demo layout', furniture: [],
  roomLabels: [
    { id: 'a', name: 'Bedroom A', x: 0.2, y: 0.3, focus: true },
    { id: 'b', name: 'Bedroom B', x: 0.7, y: 0.3, focus: true },
    { id: 'c', name: 'Kitchen', x: 0.5, y: 0.8, focus: true },
  ],
};

test('the title menu focuses named rooms and shows which room you are in', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.addInitScript(value => {
    if (!localStorage.getItem('3d-room.spaces')) localStorage.setItem('3d-room.spaces', JSON.stringify([value]));
  }, room);
  await page.goto('/#library');
  await page.getByRole('button', { name: 'Open Grouped plan' }).click();
  const focus = roomFocus(page);
  // The focus control lives in the title row, so it adds no rows above the 3D view.
  await expect(page.locator('.canvas-toolbar').getByRole('navigation', { name: 'Room focus' })).toBeVisible();
  await focus.expectCurrent('All rooms');
  await focus.expectRooms(['All rooms', 'Bedroom A', 'Bedroom B', 'Kitchen']);
  await focus.pick('Bedroom B');
  await expect(page.locator('.room-3d-help')).toContainText('Bedroom B focused');
  await focus.expectCurrent('Bedroom B');
  await focus.toggle.click();
  await expect(focus.item('Bedroom B')).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Escape');
  await expect(focus.item('Bedroom B')).toHaveCount(0);
  await focus.pick('Kitchen');
  await expect(page.locator('.room-3d-help')).toContainText('Kitchen focused');
  // The space name in the path goes back to all rooms.
  await focus.nav.getByRole('button', { name: 'Grouped plan', exact: true }).click();
  await focus.expectCurrent('All rooms');
  await focus.pick('Kitchen');
  await saveRoom(page);
  await page.reload();
  await page.getByRole('link', { name: 'My Spaces', exact: true }).click();
  await page.getByRole('button', { name: 'Open Grouped plan' }).click();
  await focus.expectCount(4);
  await focus.pick('Kitchen');
  await expect(page.locator('.room-3d-help')).toContainText('Kitchen focused');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(focus.toggle).toBeVisible();
  await focus.toggle.click();
  const menu = await focus.nav.getByRole('menu').boundingBox();
  expect(menu.x + menu.width).toBeLessThanOrEqual(390);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
