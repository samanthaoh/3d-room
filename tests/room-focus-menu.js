import { expect } from '@playwright/test';

// The room focus menu in the 3D view's title ("My space › Bedroom ▾").
export function roomFocus(page) {
  const nav = page.getByRole('navigation', { name: 'Room focus' });
  const toggle = nav.locator('.focus-crumb-current');
  const items = nav.getByRole('menuitemradio');
  const open = async () => { if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click(); };
  const close = async () => { if (await toggle.getAttribute('aria-expanded') === 'true') await toggle.click(); };
  const item = name => items.filter({ has: page.getByText(name, { exact: true }) });
  return {
    nav, toggle, item,
    /** Focus a room (or 'All rooms') from the menu. */
    async pick(name) { await open(); await item(name).click(); },
    /** The menu lists exactly these rooms, 'All rooms' first. */
    async expectRooms(names) { await open(); await expect(items.locator('span')).toHaveText(names); await close(); },
    /** The menu includes this room. */
    async expectRoom(name) { await open(); await expect(item(name)).toHaveCount(1); await close(); },
    async expectCount(count) { await open(); await expect(items).toHaveCount(count); await close(); },
    /** The room shown in the title. */
    async expectCurrent(name) { await expect(toggle).toHaveText(name); },
  };
}
