import { expect } from '@playwright/test';

// Saving is only offered on the Save & share step, so tests move there first.
export async function saveRoom(page, { returnToFurnish = false } = {}) {
  const save = page.getByRole('button', { name: 'Save to My Spaces', exact: true });
  const next = page.getByRole('button', { name: 'Continue to save & share' });
  // Wait for the editor to render before checking which step we are on; count() does not wait.
  await expect(save.or(next).first()).toBeVisible();
  if (await save.count() === 0) await next.click();
  await save.click();
  if (!returnToFurnish) return;
  await page.getByRole('button', { name: '← Furnish & style' }).click();
  await expect(page.getByRole('navigation', { name: 'Room design steps' }).getByRole('link', { name: 'Furnish & style' })).toHaveAttribute('aria-current', 'step');
}
