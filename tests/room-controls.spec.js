import { test, expect } from '@playwright/test';
import { saveRoom } from './save-room.js';
import { PerspectiveCamera, Vector3 } from 'three';

const canvas = page => page.locator('.room-3d canvas');
const piece = page => page.getByRole('group', { name: 'Selected piece' });
async function savedRoom(page) {
  await saveRoom(page, { returnToFurnish: true });
  return page.evaluate(() => JSON.parse(localStorage.getItem('3d-room.spaces'))[0]);
}
async function addCouch(page) {
  await page.getByRole('button', { name: 'Add couch to room' }).click();
  await expect(page.getByRole('heading', { name: 'In your room · 1' })).toBeVisible();
}
async function centerPoint(page) {
  // The 3D view rebuilds its canvas after a step change, so retry if it is replaced mid-scroll.
  await expect(async () => canvas(page).scrollIntoViewIfNeeded({ timeout: 1000 })).toPass();
  const rect = await canvas(page).boundingBox();
  const camera = new PerspectiveCamera(45, rect.width / rect.height, 0.1, 300);
  // Mirrors the reset view in Room3D.jsx.
  const distance = 5 * Math.max(1.05, 0.8 / camera.aspect);
  camera.position.set(distance, distance * 0.8, distance);
  camera.lookAt(0, 0.9, 0);
  camera.updateMatrixWorld();
  const point = new Vector3(0, 0.5, 0).project(camera);
  return { x: rect.x + (point.x + 1) * rect.width / 2, y: rect.y + (1 - point.y) * rect.height / 2 };
}
async function drag(page, start, dx, dy, button = 'left') {
  await page.mouse.move(start.x, start.y);
  await page.mouse.down({ button });
  await page.mouse.move(start.x + dx, start.y + dy, { steps: 10 });
  await page.mouse.up({ button });
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.goto('/#furnish');
  await expect(canvas(page)).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('3D orbit, pan, wheel, zoom buttons and reset change the view without changing furniture', async ({ page }, testInfo) => {
  await addCouch(page);
  const original = (await savedRoom(page)).furniture;
  // Click empty space to deselect, then orbit by dragging empty space.
  const rect = await canvas(page).boundingBox();
  const empty = { x: rect.x + 40, y: rect.y + 40 };
  await page.mouse.click(empty.x, empty.y);
  await expect(piece(page)).toHaveCount(0);
  const point = await centerPoint(page);
  const initial = await canvas(page).screenshot();
  await drag(page, empty, 75, 15);
  expect((await canvas(page).screenshot()).equals(initial)).toBe(false);
  await page.getByRole('button', { name: 'Reset view' }).click();
  expect(await imageDifference(page, initial, await canvas(page).screenshot())).toBeLessThan(0.01);
  await drag(page, point, 50, 20, 'right');
  expect((await canvas(page).screenshot()).equals(initial)).toBe(false);
  await page.getByRole('button', { name: 'Reset view' }).click();
  await page.mouse.move(point.x, point.y);
  await page.mouse.wheel(0, -200);
  await expect.poll(async () => (await canvas(page).screenshot()).equals(initial)).toBe(false);
  await page.getByRole('button', { name: 'Reset view' }).click();
  await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
  expect((await canvas(page).screenshot()).equals(initial)).toBe(false);
  await page.getByRole('button', { name: 'Zoom out', exact: true }).click();
  expect(await imageDifference(page, initial, await canvas(page).screenshot())).toBeLessThan(0.01);
  expect((await savedRoom(page)).furniture).toEqual(original);
  await page.screenshot({ path: testInfo.outputPath('room-controls.png'), fullPage: true });
});

test('3D furniture dragging moves a piece, and the handle above it turns it in place', async ({ page }) => {
  await addCouch(page);
  const before = (await savedRoom(page)).furniture[0];
  await drag(page, await centerPoint(page), 65, 15);
  const moved = (await savedRoom(page)).furniture[0];
  expect(Math.abs(moved.x - before.x) + Math.abs(moved.y - before.y)).toBeGreaterThan(1);
  // Return the piece to the center using the accessible position controls.
  await page.getByRole('slider', { name: /Horizontal/ }).fill(String(before.x));
  await page.getByRole('slider', { name: /Vertical/ }).fill(String(before.y));
  const centered = (await savedRoom(page)).furniture[0];
  const handle = piece(page);
  await handle.getByRole('button', { name: 'Turn right 45°' }).click();
  await handle.getByRole('button', { name: /Drag to rotate/ }).press('ArrowLeft');
  const rotated = (await savedRoom(page)).furniture[0];
  expect(rotated.rotation).toBe(30);
  expect(rotated.x).toBe(centered.x);
  expect(rotated.y).toBe(centered.y);
  await page.getByRole('button', { name: '2D', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Select Couch', exact: true })).toHaveCSS('transform', /matrix/);
  await expect(page.getByRole('slider', { name: /Rotation/ })).toHaveValue('30');
});

test('placement, independent selection, rotation, deletion and undo persist across reload', async ({ page }) => {
  await addCouch(page);
  await page.getByRole('button', { name: 'Add couch to room' }).click();
  // Keep the second couch inside the walls with room to turn it 45°.
  await page.getByRole('slider', { name: /Horizontal/ }).fill('45');
  await page.getByRole('slider', { name: /Vertical/ }).fill('50');
  await piece(page).getByRole('button', { name: 'Turn right 45°' }).click();
  let room = await savedRoom(page);
  expect(room.furniture).toHaveLength(2);
  expect(room.furniture[0].rotation).toBe(0);
  expect(room.furniture[1]).toMatchObject({ x: 45, y: 50, rotation: 45 });
  await piece(page).getByRole('button', { name: 'Delete piece' }).click();
  expect((await savedRoom(page)).furniture).toEqual([room.furniture[0]]);
  await page.getByRole('button', { name: 'Undo delete' }).click();
  expect((await savedRoom(page)).furniture).toEqual(room.furniture);
  await page.reload();
  await page.getByRole('link', { name: 'My Spaces', exact: true }).click();
  await page.getByRole('button', { name: 'Open My living room' }).click();
  await expect(page.getByRole('heading', { name: 'In your room · 2' })).toBeVisible();
  await page.locator('.placed-items button').nth(1).click();
  await expect(page.getByRole('slider', { name: /Rotation/ })).toHaveValue('45');
  await expect(page.getByRole('slider', { name: /Horizontal/ })).toHaveValue('45');
});

test('canceled 3D drag restores the transform', async ({ page }) => {
  await addCouch(page);
  const original = (await savedRoom(page)).furniture;

  const point = await centerPoint(page);
  await page.mouse.move(point.x, point.y);
  await page.mouse.down();
  await page.mouse.move(point.x + 60, point.y + 20, { steps: 5 });
  // The application stops propagation on down, so the mouse's standard pointer ID is used.
  await canvas(page).dispatchEvent('pointercancel', { pointerId: 1 });
  await page.mouse.up();
  expect((await savedRoom(page)).furniture).toEqual(original);
  await expect(page.getByRole('slider', { name: /Horizontal/ })).toBeVisible();
});

// Allow tiny rasterization differences after a camera round trip.
async function imageDifference(page, first, second) {
  return page.evaluate(async sources => {
    const images = await Promise.all(sources.map(async source => {
      const image = new Image();
      image.src = source;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext('2d');
      context.drawImage(image, 0, 0);
      return context.getImageData(0, 0, canvas.width, canvas.height).data;
    }));
    let different = 0;
    for (let i = 0; i < images[0].length; i += 4) {
      if ([0, 1, 2].some(channel => Math.abs(images[0][i + channel] - images[1][i + channel]) > 10)) different++;
    }
    return different / (images[0].length / 4);
  }, [first, second].map(buffer => 'data:image/png;base64,' + buffer.toString('base64')));
}

test('all furniture types render and repeated edits keep the 3D view available', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (/Too many active WebGL contexts/i.test(message.text())) errors.push(message.text());
  });
  test.setTimeout(120000);
  const names = ['Couch', 'Sectional', 'Loveseat', 'Armchair', 'Coffee table', 'Side table', 'TV stand with TV', 'Bookshelf', 'Queen bed', 'Twin bed', 'Full bed', 'King bed', 'Nightstand', 'Dresser', 'Wardrobe', 'Table', 'Dining table for 6', 'Round table', 'Chair', 'Counter stool', 'Kitchen island', 'Refrigerator', 'Rug 8 x 10 ft', 'Floor lamp', 'Potted plant'];
  for (const name of names) {
    await page.getByRole('button', { name: `Add ${name.toLowerCase()} to room`, exact: true }).click();
  }
  expect((await savedRoom(page)).furniture).toHaveLength(names.length);
  for (let i = 0; i < 20; i++) {
    await piece(page).getByRole('button', { name: 'Turn right 45°' }).click();
  }
  await expect(canvas(page)).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  const image = await canvas(page).screenshot();
  expect(image.length).toBeGreaterThan(5000);
  expect(errors).toEqual([]);
});

test('2D drag ignores a second pointer and restores the item if capture is lost', async ({ page }) => {
  await addCouch(page);
  const original = (await savedRoom(page)).furniture;
  await page.getByRole('button', { name: '2D', exact: true }).click();
  const item = page.getByRole('button', { name: 'Select Couch', exact: true });
  await item.scrollIntoViewIfNeeded();
  const rect = await item.boundingBox();
  await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
  await page.mouse.down();
  await page.mouse.move(rect.x + rect.width / 2 + 30, rect.y + rect.height / 2 + 20, { steps: 5 });
  const moved = await page.getByRole('slider', { name: /Horizontal/ }).inputValue();
  await item.dispatchEvent('pointermove', { pointerId: 99, clientX: 0, clientY: 0 });
  await expect(page.getByRole('slider', { name: /Horizontal/ })).toHaveValue(moved);
  await item.evaluate(element => element.releasePointerCapture(1));
  await page.mouse.move(rect.x, rect.y);
  await page.mouse.up();
  expect((await savedRoom(page)).furniture).toEqual(original);
});

test('a two-finger swipe slides the 3D view sideways and forward, and pinching zooms', async ({ page }) => {
  await addCouch(page);
  const anchor = page.locator('.rotate-handle-anchor');
  await expect(anchor).toBeVisible();
  const at = async () => anchor.evaluate(element => ({ x: parseFloat(element.style.left), y: parseFloat(element.style.top) }));
  const start = await at();
  const point = await centerPoint(page);
  await page.mouse.move(point.x, point.y);
  // A trackpad swipe to the right: the view moves right, so the couch slides left on screen.
  await canvas(page).dispatchEvent('wheel', { deltaX: 120, deltaY: 0, deltaMode: 0 });
  await expect.poll(async () => (await at()).x).toBeLessThan(start.x - 40);
  const sideways = await at();
  expect(Math.abs(sideways.y - start.y)).toBeLessThan(25);
  // Swiping down moves the view back toward you, so the couch slides up on screen. Trackpads send
  // many small steps; a mouse wheel's big 120 notches zoom instead (checked below).
  for (let i = 0; i < 3; i++) await canvas(page).dispatchEvent('wheel', { deltaX: 0, deltaY: 40, deltaMode: 0 });
  await expect.poll(async () => (await at()).y).toBeLessThan(sideways.y - 20);
  // A pinch (a wheel event with Ctrl) zooms instead, toward the view's center, where the couch's
  // handle sits, so the picture changes but the handle stays put.
  await page.getByRole('button', { name: 'Reset view' }).click();
  await expect.poll(async () => (await at()).x).toBeCloseTo(start.x, 0);
  const reset = await canvas(page).screenshot();
  await canvas(page).dispatchEvent('wheel', { deltaX: 0, deltaY: -60, deltaMode: 0, ctrlKey: true });
  await expect.poll(async () => (await canvas(page).screenshot()).equals(reset)).toBe(false);
  expect(Math.abs((await at()).x - start.x)).toBeLessThan(5);
  // A mouse wheel notch zooms too.
  await page.getByRole('button', { name: 'Reset view' }).click();
  await canvas(page).dispatchEvent('wheel', { deltaX: 0, deltaY: -120, deltaMode: 0 });
  await expect.poll(async () => (await canvas(page).screenshot()).equals(reset)).toBe(false);
  expect(Math.abs((await at()).x - start.x)).toBeLessThan(5);
});

test('the handle above a selected piece turns it 45° or by dragging, edits its size and deletes it, in 3D and 2D', async ({ page }) => {
  await addCouch(page);
  const handle = piece(page);
  const rotation = page.getByRole('slider', { name: /Rotation/ });
  await expect(handle).toBeVisible();
  await handle.getByRole('button', { name: 'Turn right 45°' }).click();
  await expect(rotation).toHaveValue('45');
  await handle.getByRole('button', { name: 'Turn left 45°' }).click();
  await handle.getByRole('button', { name: 'Turn left 45°' }).click();
  await expect(rotation).toHaveValue('315');
  // Press and drag the handle a quarter turn around the piece, with Shift to snap.
  const grip = handle.getByRole('button', { name: /Drag to rotate/ });
  const box = await grip.boundingBox();
  const centre = await page.locator('.rotate-handle-anchor').evaluate(element => element.getBoundingClientRect());
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.keyboard.down('Shift');
  const middleX = centre.x + centre.width / 2;
  const below = box.y + box.height / 2 + 200;
  await page.mouse.move(middleX + 200, below, { steps: 12 });
  await page.mouse.up();
  await page.keyboard.up('Shift');
  await expect(rotation).not.toHaveValue('315');
  expect(Number(await rotation.inputValue()) % 15).toBe(0);
  expect((await savedRoom(page)).furniture[0].rotation % 15).toBe(0);
  // The same handle floats above the piece in 2D.
  await page.getByRole('button', { name: '2D', exact: true }).click();
  await expect(handle).toBeVisible();
  const before = (await savedRoom(page)).furniture[0].rotation;
  await handle.getByRole('button', { name: 'Turn right 45°' }).click();
  expect((await savedRoom(page)).furniture[0].rotation).toBe((before + 45) % 360);
  // Arrow keys on the handle turn by 15°.
  await handle.getByRole('button', { name: /Drag to rotate/ }).press('ArrowRight');
  expect((await savedRoom(page)).furniture[0].rotation).toBe((before + 60) % 360);
  // Edit size jumps to the piece's size fields; delete removes it, and it can be undone.
  await handle.getByRole('button', { name: 'Edit size' }).click();
  await expect(page.getByLabel('Selected object width (m)', { exact: true })).toBeFocused();
  await handle.getByRole('button', { name: 'Delete piece' }).click();
  await expect(page.getByRole('heading', { name: 'In your room · 0' })).toBeVisible();
  await expect(handle).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo delete' }).click();
  await expect(page.getByRole('heading', { name: 'In your room · 1' })).toBeVisible();
});
