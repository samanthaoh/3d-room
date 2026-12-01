import { test, expect } from '@playwright/test';

const room = {
  schemaVersion: 1, id: 'grouped-plan', name: 'Grouped plan', width: 10, depth: 8, height: 2.7,
  wallColor: '#e5e9dc', floorColor: '#d4b48c', source: 'Demo layout', furniture: [],
  roomLabels: [
    { id: 'a', name: 'Bedroom A', x: 0.2, y: 0.3, focus: true },
    { id: 'b', name: 'Bedroom B', x: 0.7, y: 0.3, focus: true },
    { id: 'c', name: 'Kitchen', x: 0.5, y: 0.8, focus: true },
  ],
};

test('search, bulk group, ungroup, focus and reopen named rooms', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.addInitScript(value => {
    if (!localStorage.getItem('3d-room.spaces')) localStorage.setItem('3d-room.spaces', JSON.stringify([value]));
  }, room);
  await page.goto('/#library');
  await page.getByRole('button', { name: 'Open Grouped plan' }).click();
  const nav = page.getByRole('region', { name: 'Find and group rooms' });
  const search = nav.getByRole('searchbox', { name: 'Search rooms' });
  await search.fill('bedroom');
  await expect(nav.locator('.room-navigator-row')).toHaveCount(2);
  await nav.getByRole('checkbox', { name: 'Select visible rooms' }).check();
  await nav.getByRole('combobox', { name: 'Group name' }).fill('Upstairs');
  await nav.getByRole('button', { name: 'Group selected', exact: true }).click();
  await expect(nav.getByRole('combobox', { name: 'Group by' })).toHaveValue('custom');
  await expect(nav.getByRole('heading', { name: 'Upstairs 2', exact: true })).toBeVisible();
  await search.fill('upstairs');
  await expect(nav.locator('.room-navigator-row')).toHaveCount(2);
  await nav.getByRole('button', { name: 'Bedroom B', exact: true }).click();
  await expect(page.locator('.room-3d-help')).toContainText('Bedroom B focused');
  await search.fill('nothing matches');
  await expect(nav.getByText('No rooms match “nothing matches”.', { exact: false })).toBeVisible();
  await nav.getByRole('button', { name: 'Clear search', exact: true }).click();
  await expect(nav.locator('.room-navigator-row')).toHaveCount(3);
  await page.screenshot({ path: testInfo.outputPath('room-search-groups.png'), fullPage: true });
  await page.getByRole('button', { name: 'Save space', exact: true }).click();
  await page.reload();
  await page.getByRole('link', { name: 'My spaces', exact: true }).click();
  await page.getByRole('button', { name: 'Open Grouped plan' }).click();
  await nav.getByRole('combobox', { name: 'Group by' }).selectOption('custom');
  await expect(nav.getByRole('heading', { name: 'Upstairs 2', exact: true })).toBeVisible();
  await nav.getByRole('checkbox', { name: 'Select Bedroom A for grouping', exact: true }).check();
  await nav.getByRole('button', { name: 'Remove from group', exact: true }).click();
  await expect(nav.getByRole('heading', { name: 'Upstairs 1', exact: true })).toBeVisible();
  await expect(nav.getByRole('heading', { name: 'Ungrouped 2', exact: true })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(search).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
