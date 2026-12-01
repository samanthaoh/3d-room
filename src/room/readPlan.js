import { classifySpaceWords } from './spaceEvidence.js';
import { containRect } from './plan.js';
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

// The same worker serves scale and room-use reading; serialize requests and parameters.
let queue = Promise.resolve();
function withReader(task) {
  const job = queue.then(async () => task(await reader()));
  queue = job.catch(() => {});
  return job;
}

/** Room-size labels ({ text, x, y, options }) read off a plan image, in its pixels. */
export async function readRoomLabels(image) {
  return withReader(async worker => {
    await worker.setParameters({ tessedit_pageseg_mode: '11' });
    const { data } = await worker.recognize(image);
    return labelsFromText(data.lines);
  });
}

// Read cropped enclosures, which reveals labels hidden among walls in a whole-plan pass.
export async function readSpaceEvidence(room, spaces) {
  const image = new Image();
  image.src = room.referenceImage;
  await image.decode();
  if (image.naturalWidth < 64 || image.naturalHeight < 64) return {};
  const box = room.plan ? { left: room.plan.x, top: room.plan.y, width: room.plan.widthM, height: room.plan.widthM * room.plan.aspect }
    : containRect(room.width, room.depth, room.planWalls.aspect);
  return withReader(async worker => {
    await worker.setParameters({ tessedit_pageseg_mode: '11', user_defined_dpi: '150' });
    const evidence = {};
    for (const area of spaces) {
      const left = Math.max(0, Math.floor((area.left - box.left) / box.width * image.naturalWidth));
      const top = Math.max(0, Math.floor((area.top - box.top) / box.height * image.naturalHeight));
      const right = Math.min(image.naturalWidth, Math.ceil((area.right - box.left) / box.width * image.naturalWidth));
      const bottom = Math.min(image.naturalHeight, Math.ceil((area.bottom - box.top) / box.height * image.naturalHeight));
      if (right <= left || bottom <= top) continue;
      const { data } = await worker.recognize(room.referenceImage, { rectangle: { left, top, width: right - left, height: bottom - top } });
      const words = data.words.filter(word => area.contains({
        x: box.left + (word.bbox.x0 + word.bbox.x1) / 2 / image.naturalWidth * box.width,
        y: box.top + (word.bbox.y0 + word.bbox.y1) / 2 / image.naturalHeight * box.height,
      }));
      evidence[area.key] = classifySpaceWords(words);
    }
    return evidence;
  });
}
