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

/** Dark pixels (1) using Otsu's threshold on brightness, kept within a sensible range. */
export function darkMask({ width, height, data }) {
  const count = width * height;
  const brightness = new Uint8Array(count);
  const histogram = new Array(256).fill(0);
  for (let i = 0; i < count; i++) {
    const alpha = data[i * 4 + 3] / 255;
    // Transparent pixels count as white paper.
    const value = Math.round((0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]) * alpha + 255 * (1 - alpha));
    brightness[i] = value;
    histogram[value] += 1;
  }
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
  threshold = Math.min(160, Math.max(60, threshold));
  const mask = new Uint8Array(count);
  for (let i = 0; i < count; i++) mask[i] = brightness[i] <= threshold ? 1 : 0;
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

export function detectWalls(image) {
  const { width, height } = image;
  const size = Math.max(width, height);
  const minLength = Math.max(16, Math.round(size * 0.025));
  const minThickness = Math.max(3, Math.round(size * 0.004));
  const maxThickness = Math.max(minThickness + 2, Math.round(Math.min(width, height) * 0.06));
  const gap = Math.max(4, Math.round(size * 0.025));
  const mask = darkMask(image);
  const walls = [];
  for (const horizontal of [true, false]) {
    const runs = closeAcross(longRuns(mask, width, height, minLength, horizontal), width, height, gap, horizontal);
    const found = [];
    for (const box of components(runs, width, height)) {
      const length = (horizontal ? box.maxX - box.minX : box.maxY - box.minY) + 1;
      const thickness = (horizontal ? box.maxY - box.minY : box.maxX - box.minX) + 1;
      const fill = box.pixels / (length * thickness);
      if (length < minLength || thickness < minThickness || thickness > maxThickness || fill < 0.5) continue;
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
  const round = value => Math.round(value * 1e5) / 1e5;
  return walls.map(wall => ({ a: [round(wall.a[0] / width), round(wall.a[1] / height)], b: [round(wall.b[0] / width), round(wall.b[1] / height)], t: round(wall.thickness / width) }));
}
