import { test, expect } from '@playwright/test';

// Generate real PNG/JPEG bytes with the browser's encoder.
async function imageFile(page, type = 'image/png') {
  const bytes = await page.evaluate(type => {
    const canvas = document.createElement('canvas');
    canvas.width = 80;
    canvas.height = 40;
    canvas.getContext('2d').fillRect(10, 10, 60, 20);
    return Array.from(atob(canvas.toDataURL(type).split(',')[1]), c => c.charCodeAt(0));
  }, type);
  return { name: type === 'image/png' ? 'plan.png' : 'plan.jpg', mimeType: type, buffer: Buffer.from(bytes) };
}

// A small but valid one-page PDF: a room outline with an inside wall.
function pdfFile(name = 'plan.pdf') {
  const content = '4 w 50 50 m 550 50 l 550 400 l 50 400 l h S 300 50 m 300 250 l S';
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 450] /Contents 4 0 R >>', `<< /Length ${content.length} >>\nstream\n${content}\nendstream`];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((body, index) => { const offset = pdf.length; pdf += `${index + 1} 0 obj\n${body}\nendobj\n`; return offset; });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return { name, mimeType: 'application/pdf', buffer: Buffer.from(pdf, 'latin1') };
}

const picker = page => page.getByLabel('Choose a floor plan');
const preview = page => page.getByRole('img', { name: /Uploaded floor plan:/ });

test.beforeEach(async ({ page }) => { await page.goto('/#upload'); });

test('PNG and JPEG selection previews, continues to the editor, and permits same-file reselection', async ({ page }) => {
  for (const type of ['image/png', 'image/jpeg']) {
    const file = await imageFile(page, type);
    await picker(page).setInputFiles(file);
    await expect(preview(page)).toBeVisible();
    await expect(preview(page)).toHaveAttribute('alt', `Uploaded floor plan: ${file.name}`);
    expect(await preview(page).evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);
    await page.getByRole('button', { name: 'Remove plan' }).click();
    await expect(preview(page)).toHaveCount(0);
    await picker(page).setInputFiles(file);
    await expect(preview(page)).toBeVisible();
  }
  await page.getByRole('button', { name: 'Continue to furnish & style' }).click();
  await expect(page).toHaveURL(/#furnish$/);
  await expect(page.getByRole('tab', { name: 'Plan' })).toBeVisible();
  await page.getByRole('button', { name: '2D', exact: true }).click();
  await expect(page.locator('.floor-plan img')).toHaveAttribute('src', /^data:image\//);
});

test('unsupported, empty, oversized, and corrupt images preserve a previous valid preview', async ({ page }) => {
  await picker(page).setInputFiles(await imageFile(page));
  await expect(preview(page)).toBeVisible();
  for (const [file, message] of [
    [{ name: 'plan.txt', mimeType: 'text/plain', buffer: Buffer.from('text') }, /JPG, PNG, or PDF/],
    [{ name: 'empty.png', mimeType: 'image/png', buffer: Buffer.alloc(0) }, /empty or unreadable/],
    [{ name: 'large.png', mimeType: 'image/png', buffer: Buffer.alloc(10 * 1024 * 1024 + 1) }, /10 MB or smaller/],
    [{ name: 'corrupt.png', mimeType: 'image/png', buffer: Buffer.from('not an image') }, /could not be read/],
    [{ name: 'broken.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF') }, /This PDF could not be read/],
  ]) {
    await picker(page).setInputFiles(file);
    await expect(page.getByRole('alert')).toContainText(message);
    await expect(preview(page)).toHaveAttribute('alt', 'Uploaded floor plan: plan.png');
  }
  await picker(page).setInputFiles(await imageFile(page, 'image/jpeg'));
  await expect(preview(page)).toHaveAttribute('alt', 'Uploaded floor plan: plan.jpg');
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('a PDF plan is turned into an image of its first page and can be removed', async ({ page }) => {
  await picker(page).setInputFiles(await imageFile(page));
  await expect(preview(page)).toBeVisible();
  await picker(page).setInputFiles(pdfFile());
  await expect(preview(page)).toHaveAttribute('alt', 'Uploaded floor plan: plan.pdf');
  await expect(page.getByText('Plan: plan.pdf', { exact: true })).toBeVisible();
  expect(await preview(page).evaluate(img => img.complete && img.naturalWidth > 0 && img.src.startsWith('data:image/png'))).toBe(true);
  await page.getByRole('button', { name: 'Remove plan' }).click();
  await expect(page.getByText('Drop your floor plan here')).toBeVisible();
});

test('drop accepts one plan and rejects multiple or unsupported files', async ({ page }) => {
  const file = await imageFile(page);
  async function drop(files) {
    const dataTransfer = await page.evaluateHandle(files => {
      const transfer = new DataTransfer();
      for (const file of files) transfer.items.add(new File([new Uint8Array(file.bytes)], file.name, { type: file.type }));
      return transfer;
    }, files);
    await page.locator('.setup-panel').dispatchEvent('drop', { dataTransfer });
    await dataTransfer.dispose();
  }
  const png = { name: file.name, type: file.mimeType, bytes: [...file.buffer] };
  await drop([png]);
  await expect(preview(page)).toBeVisible();
  await drop([png, png]);
  await expect(page.getByRole('alert')).toHaveText('Choose one floor plan at a time.');
  await drop([{ name: 'plan.svg', type: 'image/svg+xml', bytes: [60, 62] }]);
  await expect(page.getByRole('alert')).toContainText('JPG, PNG, or PDF');
  await expect(preview(page)).toBeVisible();
});

test('a slower previous selection cannot overwrite a newer file', async ({ page }) => {
  await page.evaluate(() => {
    const decode = HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode = async function () {
      await new Promise(resolve => setTimeout(resolve, 500));
      return decode.call(this);
    };
  });
  await picker(page).setInputFiles(await imageFile(page));
  await expect(page.getByRole('button', { name: 'Continue to furnish & style' })).toBeDisabled();
  await picker(page).setInputFiles(pdfFile('new.pdf'));
  await expect(preview(page)).toHaveAttribute('alt', 'Uploaded floor plan: new.pdf', { timeout: 10000 });
  await page.waitForTimeout(700);
  await expect(preview(page)).toHaveAttribute('alt', 'Uploaded floor plan: new.pdf');
  await expect(page.getByRole('button', { name: 'Continue to furnish & style' })).toBeEnabled();
});

test('mobile upload supports keyboard file selection and shows the measuring steps', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await picker(page).focus();
  const chooserPromise = page.waitForEvent('filechooser');
  await page.keyboard.press('Enter');
  const chooser = await chooserPromise;
  await chooser.setFiles(await imageFile(page));
  await expect(preview(page)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Measure one room' })).toBeVisible();
  await expect(page.getByLabel('Type the bigger printed number')).toBeVisible();
  await picker(page).setInputFiles([]);
  await expect(preview(page)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('upload-mobile.png'), fullPage: true });
});
