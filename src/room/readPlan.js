// Reads the room sizes printed on a floor plan, in the browser. The text reader (Tesseract,
// Apache-2.0) and its English data are served from the app itself (public/tesseract), so a
// plan never leaves the computer. It loads only when a plan is uploaded, then stays ready.
import { labelsFromText } from './planText.js';

let ready = null;

function reader() {
  ready ??= (async () => {
    const module = await import('tesseract.js');
    const { createWorker, PSM } = module.default ?? module;
    const base = `${import.meta.env.BASE_URL}tesseract`;
    const worker = await createWorker('eng', 1, { workerPath: `${base}/worker.min.js`, corePath: base, langPath: base, workerBlobURL: false });
    // Sparse text: labels scattered over a drawing, not paragraphs.
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
    return worker;
  })().catch(error => { ready = null; throw error; });
  return ready;
}

/** Room-size labels ({ text, x, y, options }) read off a plan image, in its pixels. */
export async function readRoomLabels(image) {
  const worker = await reader();
  const { data } = await worker.recognize(image);
  return labelsFromText(data.lines);
}
