import { test, expect } from '@playwright/test';
import { saveRoom } from './save-room.js';

const room = {
  schemaVersion: 1, id: 'grouped-plan', name: 'Grouped plan', width: 10, depth: 8, height: 2.7,
  wallColor: '#e5e9dc', floorColor: '#d4b48c', source: 'Demo layout', furniture: [],
  roomLabels: [
    { id: 'a', name: 'Bedroom A', x: 0.2, y: 0.3, focus: true },
    { id: 'b', name: 'Bedroom B', x: 0.7, y: 0.3, focus: true },
    { id: 'c', name: 'Kitchen', x: 0.5, y: 0.8, focus: true },
  ],
};

test('room list focuses named rooms without search or grouping controls', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.addInitScript(value => {
    if (!localStorage.getItem('3d-room.spaces')) localStorage.setItem('3d-room.spaces', JSON.stringify([value]));
  }, room);
  await page.goto('/#library');
  await page.getByRole('button', { name: 'Open Grouped plan' }).click();
  const nav = page.getByRole('region', { name: 'Find rooms' });
  await expect(nav.getByRole('searchbox')).toHaveCount(0);
  await expect(nav.getByRole('combobox')).toHaveCount(1);
  await expect(nav.getByRole('checkbox')).toHaveCount(0);
  await expect(nav.locator('.room-navigator-row')).toHaveCount(3);
  await expect(nav.getByRole('button', { name: 'Bedroom A', exact: true })).toBeVisible();
  await expect(nav.getByRole('button', { name: 'Bedroom B', exact: true })).toBeVisible();
  await expect(nav.getByRole('button', { name: 'Kitchen', exact: true })).toBeVisible();
  await nav.getByRole('button', { name: 'Bedroom B', exact: true }).click();
  await expect(page.locator('.room-3d-help')).toContainText('Bedroom B focused');
  await expect(nav.getByRole('button', { name: 'Bedroom B', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await nav.getByRole('combobox', { name: 'Focus on room' }).selectOption({ label: 'Kitchen' });
  await expect(page.locator('.room-3d-help')).toContainText('Kitchen focused');
  await saveRoom(page);
  await page.reload();
  await page.getByRole('link', { name: 'My spaces', exact: true }).click();
  await page.getByRole('button', { name: 'Open Grouped plan' }).click();
  await expect(nav.locator('.room-navigator-row')).toHaveCount(3);
  await nav.getByRole('button', { name: 'Kitchen', exact: true }).click();
  await expect(page.locator('.room-3d-help')).toContainText('Kitchen focused');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(nav.getByRole('combobox', { name: 'Focus on room' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
