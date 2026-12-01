// Finds the walls in a floor plan image so they can be built in 3D.
//
// Tuned for clean plans (listing and CAD drawings): walls are long, thick, dark, straight
// lines running across or down the page. Short marks (text), thin lines (dimensions, door
// arcs, window marks) and big filled areas are ignored. Breaks in a wall line are kept, so
// doorways become openings. Walls drawn as two thin parallel lines (common in CAD) are
// joined into one. Diagonal and curved walls are not detected; people can draw those.
//
// Input: { width, height, data } like the browser's ImageData (RGBA bytes).
// Output: walls in image fractions: a and b are [x / width, y / height] at the two ends of the
// wall's centerline, and t is the wall's thickness as a fraction of the image width.

// Brightness of each pixel, with coloured ink counted as white paper: walls are drawn in black
// or grey, so coloured headers, logos, carpets and tiles never read as walls.
const NEUTRAL_SPREAD = 48;
export function wallBrightness({ width, height, data }) {
  const count = width * height;
  const brightness = new Uint8Array(count);
  for (let i = 0; i < count; i++) {
    const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
    const alpha = data[i * 4 + 3] / 255;
    // Transparent pixels count as white paper.
    const neutral = Math.max(r, g, b) - Math.min(r, g, b) <= NEUTRAL_SPREAD;
    brightness[i] = neutral ? Math.round((0.299 * r + 0.587 * g + 0.114 * b) * alpha + 255 * (1 - alpha)) : 255;
  }
  return brightness;
}

/** Otsu's threshold on brightness: the level that best splits dark ink from light paper. */
export function otsuThreshold(brightness) {
  const histogram = new Array(256).fill(0);
  for (const value of brightness) histogram[value] += 1;
  const count = brightness.length;
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * histogram[i];
  let below = 0;
  let belowSum = 0;
  let best = 0;
  let threshold = 128;
  for (let i = 0; i < 256; i++) {
    below += histogram[i];
    if (!below || below === count) continue;
    belowSum += i * histogram[i];
    const meanBelow = belowSum / below;
    const meanAbove = (sum - belowSum) / (count - below);
    const between = below * (count - below) * (meanBelow - meanAbove) ** 2;
    if (between > best) { best = between; threshold = i; }
  }
  return threshold;
}

/** Dark pixels (1) at or below a brightness threshold (Otsu's, kept in a sensible range, by default). */
export function darkMask(image, threshold) {
  const brightness = wallBrightness(image);
  const level = threshold ?? Math.min(160, Math.max(60, otsuThreshold(brightness)));
  const mask = new Uint8Array(brightness.length);
  for (let i = 0; i < brightness.length; i++) mask[i] = brightness[i] <= level ? 1 : 0;
  return mask;
}

// Pixels that belong to a run of dark pixels at least `length` long along the axis.
function longRuns(mask, width, height, length, horizontal) {
  const out = new Uint8Array(mask.length);
  const lines = horizontal ? height : width;
  const span = horizontal ? width : height;
  const index = (line, step) => horizontal ? line * width + step : step * width + line;
  for (let line = 0; line < lines; line++) {
    let start = -1;
    for (let step = 0; step <= span; step++) {
      const dark = step < span && mask[index(line, step)];
      if (dark && start < 0) start = step;
      if (!dark && start >= 0) {
        if (step - start >= length) for (let s = start; s < step; s++) out[index(line, s)] = 1;
        start = -1;
      }
    }
  }
  return out;
}

// Fills small gaps across the wall (perpendicular to its direction), joining double-line walls.
function closeAcross(mask, width, height, gap, horizontal) {
  const out = mask.slice();
  const lines = horizontal ? width : height;
  const span = horizontal ? height : width;
  const index = (line, step) => horizontal ? step * width + line : line * width + step;
  for (let line = 0; line < lines; line++) {
    let last = -1;
    for (let step = 0; step < span; step++) {
      if (!mask[index(line, step)]) continue;
      if (last >= 0 && step - last > 1 && step - last <= gap + 1) for (let s = last + 1; s < step; s++) out[index(line, s)] = 1;
      last = step;
    }
  }
  return out;
}

// Bounding boxes and pixel counts of 4-connected groups of pixels.
function components(mask, width, height) {
  const seen = new Uint8Array(mask.length);
  const stack = new Int32Array(mask.length);
  const found = [];
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || seen[start]) continue;
    let top = 0;
    stack[top++] = start;
    seen[start] = 1;
    let minX = width, minY = height, maxX = 0, maxY = 0, pixels = 0;
    while (top) {
      const at = stack[--top];
      const x = at % width;
      const y = (at - x) / width;
      pixels += 1;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      for (const next of [x > 0 ? at - 1 : -1, x < width - 1 ? at + 1 : -1, y > 0 ? at - width : -1, y < height - 1 ? at + width : -1]) {
        if (next >= 0 && mask[next] && !seen[next]) { seen[next] = 1; stack[top++] = next; }
      }
    }
    found.push({ minX, minY, maxX, maxY, pixels });
  }
  return found;
}

// Joins pieces of the same wall split by a tiny break (noise), but keeps doorway-sized gaps.
function mergeCollinear(walls, horizontal) {
  const along = horizontal ? 0 : 1;
  const across = horizontal ? 1 : 0;
  const sorted = [...walls].sort((p, q) => p.a[across] - q.a[across] || p.a[along] - q.a[along]);
  const merged = [];
  for (const wall of sorted) {
    const previous = merged.findLast(other => Math.abs(other.a[across] - wall.a[across]) <= Math.max(other.thickness, wall.thickness) / 2);
    if (previous && wall.a[along] - previous.b[along] <= Math.max(2, 0.6 * Math.min(previous.thickness, wall.thickness)) && wall.a[along] >= previous.a[along]) {
      previous.b[along] = Math.max(previous.b[along], wall.b[along]);
      previous.thickness = Math.max(previous.thickness, wall.thickness);
    } else merged.push({ a: [...wall.a], b: [...wall.b], thickness: wall.thickness });
  }
  return merged;
}

// Keeps pixels whose run across the wall direction is wall-thick: a counter, a closet or a
// piece of furniture touching a wall is trimmed away instead of making the wall too thick.
function wallThick(mask, width, height, minThickness, maxThickness, horizontal) {
  const out = new Uint8Array(mask.length);
  const lines = horizontal ? width : height;
  const span = horizontal ? height : width;
  const index = (line, step) => horizontal ? step * width + line : line * width + step;
  for (let line = 0; line < lines; line++) {
    let start = -1;
    for (let step = 0; step <= span; step++) {
      const dark = step < span && mask[index(line, step)];
      if (dark && start < 0) start = step;
      if (!dark && start >= 0) {
        const run = step - start;
        if (run >= minThickness && run <= maxThickness) for (let s = start; s < step; s++) out[index(line, s)] = 1;
        start = -1;
      }
    }
  }
  return out;
}

// Walls (in pixels) drawn in a dark mask.
export function wallsInMask(mask, width, height, { gapFactor = 0.025 } = {}) {
  const size = Math.max(width, height);
  const minLength = Math.max(16, Math.round(size * 0.025));
  const minThickness = Math.max(3, Math.round(size * 0.004));
  const maxThickness = Math.max(minThickness + 2, Math.round(Math.min(width, height) * 0.06));
  const gap = Math.max(4, Math.round(size * gapFactor));
  const walls = [];
  for (const horizontal of [true, false]) {
    const closed = closeAcross(longRuns(mask, width, height, minLength, horizontal), width, height, gap, horizontal);
    const runs = longRuns(wallThick(closed, width, height, minThickness, maxThickness, horizontal), width, height, minLength, horizontal);
    const found = [];
    for (const box of components(runs, width, height)) {
      const length = (horizontal ? box.maxX - box.minX : box.maxY - box.minY) + 1;
      const thickness = (horizontal ? box.maxY - box.minY : box.maxX - box.minX) + 1;
      const fill = box.pixels / (length * thickness);
      if (length < minLength || thickness < minThickness || thickness > maxThickness || fill < 0.5) continue;
      // Bars running nearly the whole page are page decoration (headers, footers, borders).
      if (length > 0.92 * (horizontal ? width : height)) continue;
      if (horizontal) {
        const y = (box.minY + box.maxY + 1) / 2;
        found.push({ a: [box.minX, y], b: [box.maxX + 1, y], thickness });
      } else {
        const x = (box.minX + box.maxX + 1) / 2;
        found.push({ a: [x, box.minY], b: [x, box.maxY + 1], thickness });
      }
    }
    walls.push(...mergeCollinear(found, horizontal));
  }
  return walls;
}

const wallLength = wall => Math.hypot(wall.b[0] - wall.a[0], wall.b[1] - wall.a[1]);

/**
 * The walls of the home itself: the biggest group of walls that touch or nearly touch. Marks
 * elsewhere on the page (a logo, a key, a north arrow, a site plan) are dropped.
 */
export function mainWallGroup(walls, reach, openingReach = reach) {
  const box = wall => ({ left: Math.min(wall.a[0], wall.b[0]) - wall.thickness / 2, right: Math.max(wall.a[0], wall.b[0]) + wall.thickness / 2, top: Math.min(wall.a[1], wall.b[1]) - wall.thickness / 2, bottom: Math.max(wall.a[1], wall.b[1]) + wall.thickness / 2 });
  const boxes = walls.map(box);
  const touching = (p, q) => p.left - reach <= q.right && q.left - reach <= p.right && p.top - reach <= q.bottom && q.top - reach <= p.bottom;
  // Two pieces of one wall line are joined across a window or doorway between them.
  const inLine = (i, j) => {
    const [p, q] = [walls[i], walls[j]];
    for (const along of [0, 1]) {
      const across = 1 - along;
      const straight = wall => Math.abs(wall.a[across] - wall.b[across]) < 1;
      if (!straight(p) || !straight(q) || Math.abs(p.a[across] - q.a[across]) > Math.max(p.thickness, q.thickness) / 2) continue;
      const gap = Math.max(Math.min(p.a[along], p.b[along]), Math.min(q.a[along], q.b[along])) - Math.min(Math.max(p.a[along], p.b[along]), Math.max(q.a[along], q.b[along]));
      if (gap <= openingReach) return true;
    }
    return false;
  };
  const near = (i, j) => touching(boxes[i], boxes[j]) || inLine(i, j);
  const group = new Array(walls.length).fill(-1);
  const groups = [];
  for (let start = 0; start < walls.length; start++) {
    if (group[start] >= 0) continue;
    const members = [start];
    group[start] = groups.length;
    for (let i = 0; i < members.length; i++) {
      for (let other = 0; other < walls.length; other++) {
        if (group[other] < 0 && near(members[i], other)) { group[other] = groups.length; members.push(other); }
      }
    }
    groups.push(members);
  }
  const total = members => members.reduce((sum, index) => sum + wallLength(walls[index]), 0);
  const best = groups.sort((p, q) => total(q) - total(p))[0] ?? [];
  return best.sort((p, q) => p - q).map(index => walls[index]);
}

// Darkness levels and gap sizes to try. Plans draw walls anywhere from solid black to light-grey
// fills, and as one thick line or two thin ones.
const LEVELS = [50, 80, 110, 140, 170, 200];
const GAPS = [0.006, 0.012, 0.025];

export function detectWalls(image) {
  const { width, height } = image;
  const size = Math.max(width, height);
  const brightness = wallBrightness(image);
  const otsu = Math.min(160, Math.max(60, otsuThreshold(brightness)));
  // Try each combination and keep the one that draws the most long wall. Too light a level
  // turns floors into solid blocks (rejected as too thick); too dark a level misses grey walls.
  // Short pieces don't count toward the score, so furniture outlines can't win it.
  const longEnough = size * 0.05;
  let best = { walls: [], score: 0 };
  for (const level of [...new Set([otsu, ...LEVELS])]) {
    const mask = new Uint8Array(brightness.length);
    for (let i = 0; i < brightness.length; i++) mask[i] = brightness[i] <= level ? 1 : 0;
    for (const gapFactor of GAPS) {
      const walls = mainWallGroup(wallsInMask(mask, width, height, { gapFactor }), Math.max(4, Math.round(size * 0.02)), Math.round(size * 0.2));
      const score = walls.reduce((sum, wall) => sum + (wallLength(wall) >= longEnough ? wallLength(wall) : 0), 0);
      if (score > best.score * 1.03) best = { walls, score };
    }
  }
  const round = value => Math.round(value * 1e5) / 1e5;
  return best.walls.map(wall => ({ a: [round(wall.a[0] / width), round(wall.a[1] / height)], b: [round(wall.b[0] / width), round(wall.b[1] / height)], t: round(wall.thickness / width) }));
}
