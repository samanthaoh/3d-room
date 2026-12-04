import { test, expect } from '@playwright/test';
import { saveRoom } from './save-room.js';
const editSize = page => page.getByRole('form', { name: 'Selected object dimensions', exact: true });
const saved = async page => {
  await saveRoom(page, { returnToFurnish: true });
  return page.evaluate(() => JSON.parse(localStorage.getItem('3d-room.spaces'))[0]);
};

test('search, add in one click, resize beneath the room, undo and reopen independent objects', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.goto('/#furnish');
  await page.locator('#furniture-search').fill('unknown');
  await expect(page.getByText('No furniture matches')).toBeVisible();
  await page.getByRole('button', { name: 'Clear search' }).click();
  await page.locator('#furniture-search').fill('couch');
  await expect(page.locator('#furniture-catalog button')).toHaveCount(1);
  // A click adds the couch at its standard size; its settings open beneath the room.
  await page.getByRole('button', { name: 'Add couch to room' }).click();
  await expect(page.getByRole('region', { name: 'Couch 1 settings' })).toBeVisible();
  await editSize(page).getByLabel('Selected object width (m)', { exact: true }).fill('1.5');
  await editSize(page).getByRole('button', { name: 'Apply object dimensions' }).click();
  await expect(editSize(page).getByLabel('Selected object width (m)', { exact: true })).toHaveValue('1.5');
  await page.getByRole('button', { name: 'Add couch to room' }).click();
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'In your room · 1' })).toBeVisible();
  await page.locator('.placed-items button').first().click();
  await editSize(page).getByLabel('Selected object width (m)', { exact: true }).fill('3');
  // Pieces must fit under the ceiling, so the new height stays below the default 2.7 m walls.
  await editSize(page).getByLabel('Selected object height (m)', { exact: true }).fill('1.2');
  await editSize(page).getByRole('button', { name: 'Apply object dimensions' }).click();
  await page.getByRole('button', { name: '2D', exact: true }).click();
  expect(await page.locator('.furniture.sofa').evaluate(el => el.style.width)).toBe('60%');
  const room = await saved(page);
  expect(room.furniture[0]).toMatchObject({ width: 3, height: 1.2, depth: 0.9 });
  await page.screenshot({ path: testInfo.outputPath('object-dimensions-desktop.png'), fullPage: true });
  await page.reload();
  await page.getByRole('link', { name: 'My Spaces', exact: true }).click();
  await page.getByRole('button', { name: 'Open My living room' }).click();
  await page.locator('.placed-items button').first().click();
  await expect(editSize(page).getByLabel('Selected object width (m)', { exact: true })).toHaveValue('3');
});

test('mobile dimensions validate atomically, support feet, and restore defaults', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#furnish');
  await page.getByRole('button', { name: 'Add couch to room' }).click();
  await editSize(page).getByLabel('Selected object width (m)', { exact: true }).fill('');
  await editSize(page).getByRole('button', { name: 'Apply object dimensions' }).click();
  await expect(editSize(page).locator('[aria-invalid=true]')).toHaveCount(1);
  // Nothing was applied, so the couch keeps its standard size (no size of its own is stored).
  expect((await saved(page)).furniture[0].width).toBeUndefined();
  await editSize(page).getByRole('button', { name: 'Use default size' }).click();
  await editSize(page).getByRole('button', { name: 'Feet', exact: true }).click();
  await editSize(page).getByLabel('Selected object width (ft)', { exact: true }).fill('5');
  await editSize(page).getByRole('button', { name: 'Apply object dimensions' }).click();
  expect((await saved(page)).furniture[0].width).toBeCloseTo(1.524);
  await editSize(page).getByLabel('Selected object depth (ft)', { exact: true }).fill('-1');
  await editSize(page).getByRole('button', { name: 'Apply object dimensions' }).click();
  expect((await saved(page)).furniture[0].depth).toBe(0.9);
  await editSize(page).getByRole('button', { name: 'Use default size' }).click();
  await editSize(page).getByRole('button', { name: 'Apply object dimensions' }).click();
  expect((await saved(page)).furniture[0].width).toBe(2);
  await page.screenshot({ path: testInfo.outputPath('object-dimensions-mobile.png'), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
