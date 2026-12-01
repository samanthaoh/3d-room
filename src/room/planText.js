// Turns text read off a floor plan (by the text reader in readPlan.js) into room-size labels
// for printedSizes.js. Text reading often loses or garbles the foot mark, so 9'4" can come back
// as 94" and 8' 2" as 82"; each likely reading is kept, and the room-size vote picks the one
// that fits the walls.

const FOOT = 0.3048;
const INCH = 0.0254;

/** Likely lengths, in metres, for one side of a size as read: 12'4", 12', 124", 12°4, 12. */
export function readSide(text) {
  // A double mark between digits is a misread foot mark (12"10" for 12'10").
  const clean = String(text).replace(/[°’′‘`´]/g, "'").replace(/[”″“]/g, '"').replace(/\s+/g, '').replace(/^(\d{1,2})"(\d)/, "$1'$2");
  const withFeet = clean.match(/^(\d{1,2})'(\d{1,2})?"?$/);
  if (withFeet) {
    const inches = Number(withFeet[2] ?? 0);
    return inches <= 11 ? [Number(withFeet[1]) * FOOT + inches * INCH] : [];
  }
  const digits = clean.match(/^(\d{1,4})"?'?$/);
  if (!digits) return [];
  const value = digits[1];
  const options = [];
  // All feet (12" or 12 for 12'), or feet then inches with the mark lost (94 for 9'4").
  if (Number(value) >= 2 && Number(value) <= 40) options.push(Number(value) * FOOT);
  for (const split of [1, 2]) {
    if (value.length <= split || value.length - split > 2) continue;
    const feet = Number(value.slice(0, split));
    const inches = Number(value.slice(split));
    if (feet >= 2 && inches <= 11) options.push(feet * FOOT + inches * INCH);
  }
  return [...new Set(options.map(metres => Math.round(metres * 1e4) / 1e4))];
}

/** Likely [metres, metres] pairs for a room size as read, like 12'1"x12'3" or 94" X 15. */
export function readRoomSize(text) {
  const sizes = String(text).match(/(\d[\d'"°’′”″“\s]{0,7})\s*[xX×*]\s*(\d[\d'"°’′”″“]{0,6})/);
  if (!sizes) return [];
  const [first, second] = [readSide(sizes[1].trim()), readSide(sizes[2].trim())];
  const pairs = [];
  for (const a of first) for (const b of second) {
    // Rooms run from about 2 ft (a closet) to 60 ft.
    if (a >= 0.6 && a <= 18 && b >= 0.6 && b <= 18) pairs.push([a, b]);
  }
  return pairs;
}

/**
 * Room-size labels from lines of read text: { text, bbox: { x0, y0, x1, y1 } } in image pixels.
 * `scale` maps the reader's pixels back to the plan's (when the image was enlarged to read it).
 */
export function labelsFromText(lines, scale = 1) {
  const labels = [];
  for (const line of lines) {
    const options = readRoomSize(line.text);
    if (!options.length) continue;
    const { x0, y0, x1, y1 } = line.bbox;
    labels.push({ text: line.text.trim(), x: (x0 + x1) / 2 * scale, y: (y0 + y1) / 2 * scale, options });
  }
  return labels;
}
