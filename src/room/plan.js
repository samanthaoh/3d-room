// The uploaded floor plan, laid on the room's floor in 2D and 3D.
//
// room.plan (optional) places the plan image once a wall has been measured:
//   widthM  the image's full width in metres
//   aspect  the placed plan's height divided by its width
//   imageAspect  original image aspect, when manual resizing stretches the two axes differently
//   x, y    the image's top-left corner, in metres from the room's back-left corner
//   estimated  true while the scale is only a guess from the plan's doorways
// Without it the plan is fitted inside the room and keeps its shape.
// room.planOpacity (optional, 0 to 1) sets how strongly the plan shows; 0 hides it.

export const DEFAULT_PLAN_OPACITY = 0.8;
// Once the plan has 3D walls, the picture under them is only a faint guide.
export const WALLED_PLAN_OPACITY = 0.3;
export const planOpacity = room => room.planOpacity ?? (room.planWalls?.items?.length ? WALLED_PLAN_OPACITY : DEFAULT_PLAN_OPACITY);
export const showsPlan = room => Boolean(room.referenceImage) && planOpacity(room) > 0;

/** Where the plan image sits on the floor, in percent of the room. Unmeasured plans use fit 'contain'. */
export function planLayout(room) {
  if (!room.referenceImage) return null;
  if (!room.plan) return { left: 0, top: 0, width: 100, height: 100, fit: 'contain' };
  const { widthM, aspect, x, y } = room.plan;
  return { left: x / room.width * 100, top: y / room.depth * 100, width: widthM / room.width * 100, height: widthM * aspect / room.depth * 100, fit: 'fill' };
}

/** The rectangle (in the same units as the box) an image of this aspect fills inside a box, keeping its shape. */
export function containRect(boxWidth, boxHeight, imageAspect) {
  const width = Math.min(boxWidth, boxHeight / imageAspect);
  const height = width * imageAspect;
  return { left: (boxWidth - width) / 2, top: (boxHeight - height) / 2, width, height };
}

/** Metres per image pixel from one wall whose real length is known. */
export function scaleFromWall(start, end, metres) {
  const pixels = Math.hypot(end.x - start.x, end.y - start.y);
  if (!(pixels > 0) || !(metres > 0)) return null;
  return metres / pixels;
}

/** Room width, length and plan placement from an outline drawn over the plan, in image pixels. */
export function roomFromOutline({ imageWidth, imageHeight, metresPerPixel, metresPerPixelY = metresPerPixel, outline, estimated = false }) {
  const centimetres = value => Math.round(value * 100) / 100;
  return {
    width: centimetres((outline.right - outline.left) * metresPerPixel),
    depth: centimetres((outline.bottom - outline.top) * metresPerPixelY),
    plan: { widthM: imageWidth * metresPerPixel, aspect: imageHeight / imageWidth * metresPerPixelY / metresPerPixel, ...(metresPerPixelY !== metresPerPixel ? { imageAspect: imageHeight / imageWidth } : {}), x: -outline.left * metresPerPixel, y: -outline.top * metresPerPixelY, ...(estimated ? { estimated: true } : {}) },
  };
}

/** The outline of the current room over its plan, in image pixels, or null when the plan isn't measured. */
export function outlineFromRoom(room, imageWidth) {
  if (!room.plan || !imageWidth) return null;
  const metresPerPixel = room.plan.widthM / imageWidth;
  const metresPerPixelY = metresPerPixel * room.plan.aspect / (room.plan.imageAspect ?? room.plan.aspect);
  const left = -room.plan.x / metresPerPixel;
  const top = -room.plan.y / metresPerPixelY;
  return { metresPerPixel, metresPerPixelY, outline: { left, top, right: left + room.width / metresPerPixel, bottom: top + room.depth / metresPerPixelY } };
}

/** A starting outline once the scale is known: the whole plan when it is a sensible room size, otherwise a centered 5 × 4 m. */
export function defaultOutline(imageWidth, imageHeight, metresPerPixel) {
  const fits = metres => metres >= 1 && metres <= 30;
  if (fits(imageWidth * metresPerPixel) && fits(imageHeight * metresPerPixel)) return { left: 0, top: 0, right: imageWidth, bottom: imageHeight };
  const width = Math.min(imageWidth, 5 / metresPerPixel);
  const height = Math.min(imageHeight, 4 / metresPerPixel);
  const left = (imageWidth - width) / 2;
  const top = (imageHeight - height) / 2;
  return { left, top, right: left + width, bottom: top + height };
}

// Walls found on the plan (see wallDetect.js) are stored with it as room.planWalls:
// { aspect: image height ÷ width, items: [{ a: [u, v], b: [u, v], t }] } in image fractions,
// so they follow the plan when it is measured or the outline moves.

/** Where the plan image sits on the floor, in metres from the room's back-left corner. */
function planBox(room) {
  if (room.plan) return { left: room.plan.x, top: room.plan.y, width: room.plan.widthM, height: room.plan.widthM * room.plan.aspect };
  return containRect(room.width, room.depth, room.planWalls.aspect);
}

/** The plan's walls in metres, room coordinates (x to the right, y toward the front), or [] without any. */
export function wallsInRoom(room) {
  if (!room.referenceImage || !room.planWalls?.items?.length) return [];
  const box = planBox(room);
  return room.planWalls.items.map(({ a, b, t }) => ({
    a: [box.left + a[0] * box.width, box.top + a[1] * box.height],
    b: [box.left + b[0] * box.width, box.top + b[1] * box.height],
    thickness: (() => {
      const dx = b[0] - a[0], dy = (b[1] - a[1]) * room.planWalls.aspect;
      const stretchY = box.height / (box.width * room.planWalls.aspect);
      // Perpendicular thickness under independent horizontal/vertical scaling.
      return Math.max(0.04, t * box.width * stretchY * (Math.hypot(dx, dy) / (Math.hypot(dx, dy * stretchY) || 1)));
    })(),
  }));
}

/** A wall's footprint as four corners. Its ends are the wall's outer ends, so walls meet at corners. */
export function wallFootprint({ a, b, thickness }) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const nx = -(b[1] - a[1]) / length * thickness / 2;
  const ny = (b[0] - a[0]) / length * thickness / 2;
  return [[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]].map(([x, y]) => ({ x, y }));
}

/** The outline (in image pixels) that hugs the outer faces of the plan's walls, or null without walls. */
export function outlineAroundWalls(planWalls, imageWidth, imageHeight) {
  if (!planWalls?.items?.length) return null;
  const corners = planWalls.items.flatMap(({ a, b, t }) => wallFootprint({ a: [a[0] * imageWidth, a[1] * imageHeight], b: [b[0] * imageWidth, b[1] * imageHeight], thickness: t * imageWidth }));
  const xs = corners.map(point => point.x);
  const ys = corners.map(point => point.y);
  return { left: Math.max(0, Math.min(...xs)), top: Math.max(0, Math.min(...ys)), right: Math.min(imageWidth, Math.max(...xs)), bottom: Math.min(imageHeight, Math.max(...ys)) };
}

// Two clues give the plan's true size before anyone types one:
// - Doorways in inside walls. On real US apartment plans the drawn doorway gap is mostly
//   30-32 in, so the narrower typical gap (the lower quartile) is taken as 0.775 m (30.5 in).
//   Wider breaks are double closet doors and archways, so they don't set the scale. Gaps in
//   outside walls are skipped, because those are usually windows.
// - Inside-wall thickness, about 4.5 in (0.11 m). Plans draw walls anywhere from 2 to 6 in
//   thick, so this is used only when a plan shows no doorways.
// Checked against six real plans with printed room sizes (see docs/room-data.md).
export const DOORWAY_METRES = 0.775;
export const INTERIOR_WALL_METRES = 0.11;

const median = values => { const sorted = [...values].sort((p, q) => p - q); return sorted[Math.floor(sorted.length / 2)]; };

/** The clues an estimate is made from: doorway gaps and the thinnest inside walls, in pixels. */
export function scaleClues(planWalls, imageWidth, imageHeight) {
  const walls = (planWalls?.items ?? []).map(item => ({ a: [item.a[0] * imageWidth, item.a[1] * imageHeight], b: [item.b[0] * imageWidth, item.b[1] * imageHeight], thickness: item.t * imageWidth }));
  if (walls.length < 2) return null;
  const outline = outlineAroundWalls(planWalls, imageWidth, imageHeight);
  // Outside walls run along the edge of the outline.
  const outside = wall => {
    const corners = wallFootprint(wall);
    const near = wall.thickness * 1.5 + 1;
    return corners.every(point => point.y - outline.top <= near) || corners.every(point => outline.bottom - point.y <= near)
      || corners.every(point => point.x - outline.left <= near) || corners.every(point => outline.right - point.x <= near);
  };
  const inside = walls.filter(wall => !outside(wall));
  if (!inside.length) return null;
  const sortedThickness = inside.map(wall => wall.thickness).sort((p, q) => p - q);
  const thin = sortedThickness[Math.floor((sortedThickness.length - 1) / 4)];
  const gaps = [];
  for (const horizontal of [true, false]) {
    const along = horizontal ? 0 : 1;
    const across = horizontal ? 1 : 0;
    const line = inside
      .filter(wall => Math.abs(wall.a[across] - wall.b[across]) < 0.5)
      .map(wall => ({ at: wall.a[across], from: Math.min(wall.a[along], wall.b[along]), to: Math.max(wall.a[along], wall.b[along]), thickness: wall.thickness }))
      .sort((p, q) => p.at - q.at || p.from - q.from);
    for (let i = 1; i < line.length; i++) {
      const [previous, next] = [line[i - 1], line[i]];
      if (Math.abs(previous.at - next.at) > Math.max(previous.thickness, next.thickness) / 2) continue;
      const gap = next.from - previous.to;
      // A doorway is several wall-thicknesses wide; smaller breaks are noise, bigger ones open plan.
      if (gap >= 3 * thin && gap <= 15 * thin) gaps.push(gap);
    }
  }
  return { gaps, thin, outline };
}

/** Metres per image pixel estimated from the plan's doorways and inside walls, or null. */
export function estimateScale(planWalls, imageWidth, imageHeight) {
  const clues = scaleClues(planWalls, imageWidth, imageHeight);
  if (!clues) return null;
  const { gaps, thin, outline } = clues;
  const sortedGaps = [...gaps].sort((p, q) => p - q);
  const fromDoors = gaps.length ? DOORWAY_METRES / sortedGaps[Math.floor((sortedGaps.length - 1) / 4)] : null;
  const fromWalls = thin >= 2 ? INTERIOR_WALL_METRES / thin : null;
  const metresPerPixel = fromDoors ?? fromWalls;
  if (!metresPerPixel) return null;
  const fits = pixels => pixels * metresPerPixel >= 1 && pixels * metresPerPixel <= 30;
  return fits(outline.right - outline.left) && fits(outline.bottom - outline.top) ? metresPerPixel : null;
}

// Breaks between two pieces of the same wall are openings. In outside walls, breaks at least
// 1.1 m wide are windows (sill below, glass, wall above); everything else is a doorway with
// wall above the door height. Breaks wider than 3.2 m are left fully open (open-plan rooms).
export const DOOR_HEIGHT = 2.1;
export const SILL_HEIGHT = 0.9;
const WINDOW_MIN_WIDTH = 1.1;
const OPEN_PLAN_WIDTH = 3.2;

/** Doorways and windows between the plan's walls, in metres, room coordinates. */
export function openingsInRoom(room) {
  const walls = wallsInRoom(room);
  if (walls.length < 2) return [];
  const corners = walls.flatMap(wallFootprint);
  const bounds = { left: Math.min(...corners.map(point => point.x)), right: Math.max(...corners.map(point => point.x)), top: Math.min(...corners.map(point => point.y)), bottom: Math.max(...corners.map(point => point.y)) };
  const openings = [];
  for (const horizontal of [true, false]) {
    const along = horizontal ? 0 : 1;
    const across = horizontal ? 1 : 0;
    const line = walls
      .filter(wall => Math.abs(wall.a[across] - wall.b[across]) < 1e-6)
      .map(wall => ({ at: wall.a[across], from: Math.min(wall.a[along], wall.b[along]), to: Math.max(wall.a[along], wall.b[along]), thickness: wall.thickness }))
      .sort((p, q) => p.at - q.at || p.from - q.from);
    for (let i = 1; i < line.length; i++) {
      const [previous, next] = [line[i - 1], line[i]];
      if (Math.abs(previous.at - next.at) > Math.max(previous.thickness, next.thickness) / 2) continue;
      const width = next.from - previous.to;
      if (width < 0.25 || width > OPEN_PLAN_WIDTH) continue;
      const at = (previous.at + next.at) / 2;
      const thickness = Math.max(previous.thickness, next.thickness);
      const [low, high] = horizontal ? [bounds.top, bounds.bottom] : [bounds.left, bounds.right];
      const outside = at - low <= thickness * 1.5 + 0.02 || high - at <= thickness * 1.5 + 0.02;
      const point = value => horizontal ? [value, at] : [at, value];
      openings.push({ a: point(previous.to), b: point(next.from), thickness, kind: outside && width >= WINDOW_MIN_WIDTH ? 'window' : 'door' });
    }
  }
  return openings;
}

// Distance from a point to a wall's footprint (0 when the point is on the wall). `extend` lets
// the wall run on past its ends, across a window or doorway gap.
function distanceToWall(point, wall, extend = 0) {
  const [a, b] = [wall.a, wall.b];
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const length = Math.hypot(dx, dy) || 1;
  const along = Math.max(-extend, Math.min(length + extend, ((point.x - a[0]) * dx + (point.y - a[1]) * dy) / length));
  const nearest = [a[0] + dx / length * along, a[1] + dy / length * along];
  return Math.max(0, Math.hypot(point.x - nearest[0], point.y - nearest[1]) - wall.thickness / 2);
}

/**
 * The wall a click at this point snaps to: the nearest one within `reach` of its footprint. A click
 * in a window or doorway gap snaps to the wall on either side of it, as if the wall ran across.
 * Returns { wall, index, distance }, or undefined when no wall is that close.
 */
export function nearestWall(point, walls, reach) {
  const closest = extend => walls
    .map((wall, index) => ({ wall, index, distance: distanceToWall(point, wall, extend) }))
    .filter(candidate => candidate.distance <= reach)
    .sort((p, q) => p.distance - q.distance)[0];
  return closest(0) ?? closest(reach * 6);
}

/**
 * The length people mean when they click across a room. Clicks near two parallel walls snap to
 * the walls' inside faces, so a rough click still measures the room's true inside width; other
 * clicks measure straight between the two points. Points and walls are in the same units (image
 * pixels); `reach` is how far from a wall a click still counts as on it.
 */
export function measureAcross(start, end, walls, reach) {
  const first = nearestWall(start, walls, reach);
  const second = nearestWall(end, walls, reach);
  const vertical = wall => Math.abs(wall.a[0] - wall.b[0]) < 1e-6;
  const horizontal = wall => Math.abs(wall.a[1] - wall.b[1]) < 1e-6;
  if (first && second && first.index !== second.index) {
    for (const [isAxis, across, along] of [[vertical, 0, 1], [horizontal, 1, 0]]) {
      if (!isAxis(first.wall) || !isAxis(second.wall)) continue;
      const [near, far] = first.wall.a[across] <= second.wall.a[across] ? [first.wall, second.wall] : [second.wall, first.wall];
      const from = near.a[across] + near.thickness / 2;
      const to = far.a[across] - far.thickness / 2;
      if (to - from <= 0) break;
      const at = ((across === 0 ? start.y + end.y : start.x + end.x)) / 2;
      const point = value => across === 0 ? { x: value, y: at } : { x: at, y: value };
      return { pixels: to - from, from: point(from), to: point(to), snapped: true };
    }
  }
  return { pixels: Math.hypot(end.x - start.x, end.y - start.y), from: start, to: end, snapped: false };
}
