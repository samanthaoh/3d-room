import { test, expect } from '@playwright/test';

test('the furniture catalog filters by room type', async ({ page }) => {
  await page.goto('/#furnish');
  const roomFilter = page.getByLabel('Filter by room type');
  await expect(roomFilter).toHaveValue('all');
  await expect(page.getByRole('button', { name: 'Add couch to room' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add queen bed to room' })).toBeVisible();

  await roomFilter.selectOption('Living room');
  await expect(page.getByRole('button', { name: 'Add couch to room' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add queen bed to room' })).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Bedroom' })).toHaveCount(0);

  // The room filter narrows the search too.
  await page.locator('#furniture-search').fill('bed');
  await expect(page.getByText('No furniture matches “bed”.')).toBeVisible();
  await page.getByRole('button', { name: 'Clear search' }).click();
  await expect(page.getByRole('button', { name: 'Add couch to room' })).toBeVisible();

  await roomFilter.selectOption('all');
  await expect(page.getByRole('button', { name: 'Add queen bed to room' })).toBeVisible();
});
