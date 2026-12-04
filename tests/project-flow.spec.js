import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

async function uploadPlan(page) {
  const data = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = 100;
    const context = canvas.getContext('2d');
    context.fillStyle = 'white';
    context.fillRect(0, 0, 160, 100);
    context.strokeRect(10, 10, 140, 80);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  await page.getByLabel('Choose a floor plan').setInputFiles({ name: 'studio-plan.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') });
}
const reference = page => page.getByRole('img', { name: 'Uploaded floor plan: studio-plan.png', exact: true });
const floorPlan = page => page.locator('.floor-plan img');
async function checkStep(page, route, label) {
  await expect(page).toHaveURL(new RegExp('#' + route + '$'));
  await expect(page.getByRole('navigation', { name: 'Room design steps' }).getByRole('link', { name: label })).toHaveAttribute('aria-current', 'step');
}

for (const width of [1440, 390]) {
  test(`complete project journey keeps the plan and arrangement at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto('/');
    await page.locator('main').getByRole('button', { name: /Create a space/ }).click();
    await checkStep(page, 'upload', 'Your room');
    await uploadPlan(page);
    await expect(reference(page)).toBeVisible();
    const imageData = await reference(page).getAttribute('src');
    await page.getByLabel('Space name').fill('My complete project');
    await page.getByRole('button', { name: 'Room size', exact: true }).click();
    await page.getByLabel('Width (m)', { exact: true }).fill('6');
    await page.getByLabel('Length (m)', { exact: true }).fill('5');
    await page.getByRole('button', { name: 'Apply dimensions' }).click();
    await page.getByRole('button', { name: 'Continue to furnish & style' }).click();
    await checkStep(page, 'furnish', 'Furnish & style');
    await page.getByRole('button', { name: 'Add couch to room' }).click();
    await page.getByRole('slider', { name: /Horizontal/ }).fill('20');
    await page.getByRole('slider', { name: /Vertical/ }).fill('35');
    await page.getByRole('slider', { name: /Rotation/ }).fill('90');
    await page.getByRole('button', { name: 'Add table to room' }).click();
    await page.getByRole('slider', { name: /Horizontal/ }).fill('65');
    await page.getByRole('slider', { name: /Vertical/ }).fill('60');
    await page.getByRole('slider', { name: /Rotation/ }).fill('30');
    await page.getByRole('tab', { name: 'Colors' }).click();
    await page.getByLabel('Wall color').fill('#ccddee');
    await page.getByLabel('Floor color').fill('#bbaacc');
    await page.getByRole('button', { name: '2D', exact: true }).click();
    await expect(floorPlan(page)).toHaveAttribute('src', imageData);
    await page.getByRole('button', { name: 'Continue to save & share' }).click();
    await checkStep(page, 'share', 'Save & share');
    await page.goBack();
    await checkStep(page, 'furnish', 'Furnish & style');
    // The editor keeps its open tab between steps, so switch back from Colors to see the furniture.
    await page.getByRole('tab', { name: 'Furniture' }).click();
    await expect(page.getByRole('heading', { name: 'In your room · 2' })).toBeVisible();
    await page.goForward();
    await checkStep(page, 'share', 'Save & share');
    await page.getByRole('button', { name: 'Save to My Spaces' }).click();
    await expect(page.getByRole('status')).toContainText('saved. Reopen it from My Spaces.');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('3d-room.spaces'))[0]);
    expect(saved).toMatchObject({ name: 'My complete project', source: 'studio-plan.png', referenceImage: imageData, width: 6, depth: 5, wallColor: '#ccddee', floorColor: '#bbaacc' });
    expect(saved.furniture.map(({ type, x, y, rotation }) => ({ type, x, y, rotation }))).toEqual([
      { type: 'sofa', x: 20, y: 35, rotation: 90 }, { type: 'table', x: 65, y: 60, rotation: 30 },
    ]);
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download room JSON' }).click();
    const download = await downloadPromise;
    expect(JSON.parse(await readFile(await download.path(), 'utf8'))).toEqual(saved);
    await page.getByRole('button', { name: 'View saved spaces' }).click();
    await expect(page).toHaveURL(/#library$/);
    await page.reload();
    await expect(page.locator('.project-card')).toHaveCount(1);
    await page.screenshot({ path: testInfo.outputPath('saved-project.png'), fullPage: true });
    await page.getByRole('button', { name: 'Open My complete project' }).click();
    await checkStep(page, 'furnish', 'Furnish & style');
    await page.getByRole('button', { name: '2D', exact: true }).click();
    await expect(floorPlan(page)).toHaveAttribute('src', imageData);
    for (const [index, item] of saved.furniture.entries()) {
      await page.locator('.placed-items button').nth(index).click();
      await expect(page.getByRole('slider', { name: /Horizontal/ })).toHaveValue(String(item.x));
      await expect(page.getByRole('slider', { name: /Vertical/ })).toHaveValue(String(item.y));
      await expect(page.getByRole('slider', { name: /Rotation/ })).toHaveValue(String(item.rotation));
    }
    await page.getByRole('link', { name: 'Home', exact: true }).click();
    await page.locator('main').getByRole('button', { name: /Create a space/ }).click();
    await expect(page).toHaveURL(/#upload$/);
    await expect(reference(page)).toHaveCount(0);
    await expect(page.getByText('Drop your floor plan here')).toBeVisible();
    await expect(page.getByLabel('Space name')).toHaveValue('My living room');
    await page.getByRole('button', { name: 'Room size', exact: true }).click();
    await expect(page.getByLabel('Width (m)', { exact: true })).toHaveValue('5');
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('3d-room.spaces')))).toEqual([saved]);
  });
}

test('measuring one wall sizes the room around the walls found on the plan and puts it to scale', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1600 });
  await page.goto('/#upload');
  // A 1000 x 800 px plan whose outer walls run from (100,100) to (900,700); its top wall is 400 px for 4 m.
  const data = await page.evaluate(() => {
    const canvas = document.createElement('canvas'); canvas.width = 1000; canvas.height = 800;
    const context = canvas.getContext('2d');
    context.fillStyle = 'white'; context.fillRect(0, 0, 1000, 800);
    context.lineWidth = 10; context.strokeRect(100, 100, 800, 600);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  await page.getByLabel('Choose a floor plan').setInputFiles({ name: 'flat.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') });
  const plan = page.getByRole('img', { name: 'Uploaded floor plan: flat.png' });
  await expect(plan).toBeVisible();
  await expect.poll(() => plan.evaluate(img => img.naturalWidth)).toBe(1000);
  // With no inside walls to size it from, the plan asks for the home's floor area instead.
  await expect(page.getByText('We couldn’t size this plan automatically.')).toBeVisible();
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Type your home’s floor area, like 60 m².');
  // The box around the outer walls is taken as about 1.2 times the listed floor area, so
  // 41.18 m² gives the 810 x 610 px outline (on the outer faces of the walls) 8.1 x 6.1 m.
  await page.getByLabel('Floor area, from the listing').fill('41.18 m²');
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(page.locator('.size-result')).toContainText('From the floor area you entered');
  await expect(page.locator('.outline-size')).toContainText('8.1 × 6.1 m');
  // Only the floor area can be typed: there is no width option, and no outline or wall editors.
  await page.getByRole('button', { name: 'Edit floor area' }).click();
  await expect(page.getByRole('button', { name: 'Width', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Edit walls' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Adjust outline' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: 'Continue to furnish', exact: true }).click();
  await expect(page.locator('.canvas-foot')).toContainText('8.1 × 6.1 m');
  await page.getByRole('button', { name: '2D', exact: true }).click();
  // The plan sits 0.95 m left of the room's outer wall face, at 10 m wide, and its walls are drawn.
  const style = await page.locator('.floor-plan img').evaluate(img => ({ left: parseFloat(img.style.left), width: parseFloat(img.style.width) }));
  expect(style.left).toBeCloseTo(-95 / 8.1, 1);
  expect(style.width).toBeCloseTo(1000 / 8.1, 1);
  await expect(page.locator('.plan-walls polygon')).toHaveCount(4);
  await page.getByRole('tab', { name: 'Plan' }).click();
  await expect(page.getByText('Its size is set from the floor area you entered.')).toBeVisible();
  await page.getByLabel('Show the plan picture on the floor').uncheck();
  await expect(page.locator('.floor-plan')).toHaveCount(0);
  await page.getByLabel('Show the plan picture on the floor').check();
  await expect(page.locator('.floor-plan img')).toBeVisible();
  await page.getByRole('button', { name: '3D', exact: true }).click();
  await expect(page.locator('.room-3d canvas')).toBeVisible();
});

test('starting another project during image preparation cannot attach the previous project reference', async ({ page }) => {
  await page.goto('/#upload');
  await page.evaluate(() => {
    const decode = HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode = async function () {
      await new Promise(resolve => setTimeout(resolve, 600));
      return decode.call(this);
    };
  });
  await uploadPlan(page);
  await expect(page.getByRole('button', { name: 'Continue to furnish & style' })).toBeDisabled();
  await page.getByRole('link', { name: 'Home', exact: true }).click();
  await page.locator('main').getByRole('button', { name: /Create a space/ }).click();
  await expect(page.getByRole('button', { name: 'Continue to furnish & style' })).toBeEnabled();
  await page.waitForTimeout(800);
  await expect(reference(page)).toHaveCount(0);
  await expect(page.getByText('Drop your floor plan here')).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'Preparing' })).toHaveCount(0);
});

test('walls found on a listing plan are built in the room and block furniture', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1600 });
  await page.goto('/#upload');
  // Thick outer walls, a bedroom wall and a kitchen wall each with a doorway, plus a door arc,
  // a thin dimension line and room labels that must not become walls.
  const data = await page.evaluate(() => {
    const canvas = document.createElement('canvas'); canvas.width = 1000; canvas.height = 800;
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff'; context.fillRect(0, 0, 1000, 800); context.fillStyle = '#222';
    for (const [x0, y0, x1, y1] of [[100, 100, 900, 112], [100, 688, 900, 700], [100, 100, 112, 700], [888, 100, 900, 700], [495, 112, 505, 330], [495, 410, 505, 688], [112, 445, 300, 455], [380, 445, 495, 455]]) context.fillRect(x0, y0, x1 - x0, y1 - y0);
    context.strokeStyle = '#222'; context.lineWidth = 1.5;
    context.beginPath(); context.arc(505, 330, 80, 0, Math.PI / 2); context.stroke();
    context.beginPath(); context.moveTo(100, 740); context.lineTo(900, 740); context.stroke();
    context.font = '26px sans-serif'; context.fillText('Living', 230, 290); context.fillText('Bedroom', 640, 290);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  await page.getByLabel('Choose a floor plan').setInputFiles({ name: 'listing.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') });
  const status = page.locator('.found-walls polygon');
  await expect(status).toHaveCount(8);
  // Its doorways and inside walls size it automatically.
  await expect(page.locator('.size-result')).toContainText('Estimated from the plan');
  // A listed 40 m² makes the 800 x 600 px box around the outer walls 8 x 6 m (it is about 1.2 times the listing).
  await page.getByRole('button', { name: 'Edit floor area' }).click();
  await page.getByLabel('Floor area, from the listing').fill('40 m²');
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(page.locator('.outline-size')).toContainText('8 × 6 m');
  await page.getByRole('button', { name: 'Continue to furnish & style' }).click();
  await expect(page.locator('.room-3d canvas')).toBeVisible();
  // A new couch goes to an open spot clear of the plan's walls.
  await page.getByRole('button', { name: 'Add couch to room' }).click();
  await expect(page.getByText('Couch added.')).toBeVisible();
  await page.getByRole('button', { name: '2D', exact: true }).click();
  await expect(page.locator('.plan-walls polygon')).toHaveCount(8);
});

test('a listing plan starts near true size from its doorways, and the listed square footage makes it exact', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1600 });
  await page.goto('/#upload');
  await page.evaluate(() => localStorage.setItem('3d-room.units', 'imperial'));
  await page.reload();
  // Like a listing plan: grey walls, a kitchen printed as 8' 10" × 8' 2" (230 × 212 px inside), door arcs,
  // and a 100 px window in the right-hand outside wall.
  const data = await page.evaluate(() => {
    const canvas = document.createElement('canvas'); canvas.width = 900; canvas.height = 700;
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff'; context.fillRect(0, 0, 900, 700); context.fillStyle = '#6b6b6b';
    for (const [x0, y0, x1, y1] of [[60, 60, 840, 74], [60, 626, 840, 640], [60, 60, 74, 640], [826, 60, 840, 250], [826, 350, 840, 640], [304, 74, 314, 226], [304, 306, 314, 626], [74, 286, 150, 296], [230, 286, 304, 296]]) context.fillRect(x0, y0, x1 - x0, y1 - y0);
    context.strokeStyle = '#999'; context.lineWidth = 1.5;
    for (const [x, y, start, end] of [[314, 226, 0, Math.PI / 2], [150, 296, -Math.PI / 2, 0]]) { context.beginPath(); context.arc(x, y, 80, start, end); context.stroke(); }
    context.fillStyle = '#444'; context.font = '20px sans-serif';
    context.fillText('Kitchen', 140, 150); context.font = '14px sans-serif'; context.fillText(`8' 10" x 8' 2"`, 140, 172);
    context.font = '20px sans-serif'; context.fillText('Living', 520, 330); context.fillText('Bedroom', 130, 460);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  await page.getByLabel('Choose a floor plan').setInputFiles({ name: 'listing.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') });
  await expect(page.locator('.found-walls polygon')).toHaveCount(9);
  // The plan is sized automatically (from its doorways or its printed room sizes), so Furnish & style shows no warning.
  await expect(page.locator('.size-result')).toContainText(/Estimated from the plan|printed on the plan/);
  await page.getByRole('button', { name: 'Continue to furnish & style' }).click();
  await expect(page.locator('.scale-banner')).toHaveCount(0);
  // If the estimate looks off, the listed square footage makes it exact: 557.7 sq ft is about
  // 1/1.2 of the 780 x 580 px box around the outer walls, so that box is 30 x 22.3 ft.
  await page.getByRole('link', { name: /Your room/ }).click();
  await page.getByRole('button', { name: 'Edit square footage' }).click();
  await page.getByLabel('Square footage, from the listing').fill('557.7 sq ft');
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(page.locator('.size-result')).toContainText('From the square footage you entered');
  await expect(page.locator('.outline-size')).toContainText('30 × 22.3 ft');
  await page.getByRole('button', { name: 'Continue to furnish & style' }).click();
  // A queen-size bed can be placed in the bedroom.
  await page.getByRole('button', { name: 'Add queen bed to room' }).click();
  await page.getByRole('slider', { name: /Horizontal/ }).fill('8');
  await page.getByRole('slider', { name: /Vertical/ }).fill('45');
  // The break in the outside wall is a window (about 1.2 m); the inside doorways are not.
  await page.getByRole('button', { name: '2D', exact: true }).click();
  await expect(page.locator('.plan-window')).toHaveCount(1);
});
