// Turns the first page of a PDF floor plan into a PNG file, so PDFs follow the same path
// as image uploads. pdf.js is loaded only when someone actually uploads a PDF.
const LONGEST_SIDE = 2000;

export async function pdfToImageFile(file) {
  const [pdfjs, { default: workerUrl }] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  try {
    const pdf = await task.promise;
    const page = await pdf.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: Math.min(4, LONGEST_SIDE / Math.max(base.width, base.height)) });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const context = canvas.getContext('2d');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvas, canvasContext: context, viewport }).promise;
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('empty page');
    return new File([blob], file.name.replace(/\.pdf$/i, '') + '.png', { type: 'image/png' });
  } catch {
    throw new Error('This PDF could not be read. Try another file, or save the plan as a JPG or PNG.');
  } finally {
    task.destroy();
  }
}
