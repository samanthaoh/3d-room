// Room sizes printed on a plan ("Bedroom 14' 8" x 9' 1"") give its exact scale: find the room
// around each label using the walls found on the plan, pair the two printed numbers with the
// room's two sides, and keep the scale the rooms agree on.
//
// Walls are in image pixels ({ a: [x, y], b: [x, y], thickness }), like plan.js uses them.
import { parseLength } from './units.js';

/**
 * The two lengths in a printed room size, in metres, or null. Reads 14' 8" x 9' 1", 14'8"X9'1",
 * 12' x 14'4", 9'4" × 15', 13'2"x12'3" and 4.2 x 3.6 m. Bare numbers are feet (12 x 14).
 */
export function parseRoomSize(text) {
  const value = String(text ?? '').trim()
    .replace(/[’′‘`´]/g, "'").replace(/[”″“]/g, '"').replace(/''/g, '"')
    .replace(/\s+/g, ' ');
  const parts = value.split(/\s*[x×X*]\s*/);
  if (parts.length !== 2) return null;
  // Feet unless the size is written in metres (4.2 x 3.6 m).
  const unit = !/['"]/.test(value) && /\d\s*m$/i.test(value) ? 'metric' : 'imperial';
  const sizes = parts.map(part => parseLength(part.replace(/\s*m$/i, ''), unit));
  // Rooms run from about 2 ft (a closet) to 60 ft.
  return sizes.every(size => size >= 0.6 && size <= 18) ? sizes : null;
}

// Distance from a point to the nearest wall face along one direction, or null when no wall
// crosses that line. `along` is 0 for a horizontal ray (x changes) and 1 for a vertical one.
function rayToWall(point, walls, along, sign) {
  const across = 1 - along;
  let best = null;
  for (const wall of walls) {
    // Only walls running across the ray: a vertical wall stops a horizontal ray.
    if (Math.abs(wall.a[along] - wall.b[along]) > wall.thickness) continue;
    const low = Math.min(wall.a[across], wall.b[across]) - wall.thickness / 2;
    const high = Math.max(wall.a[across], wall.b[across]) + wall.thickness / 2;
    const at = across === 0 ? point.x : point.y;
    if (at < low || at > high) continue;
    const line = (wall.a[along] + wall.b[along]) / 2;
    const face = line - sign * wall.thickness / 2;
    const from = along === 0 ? point.x : point.y;
    const distance = (face - from) * sign;
    if (distance > 0 && (best === null || distance < best)) best = distance;
  }
  return best;
}

/**
 * Walls with the windows and doorways between pieces of the same wall line filled in, so a ray
 * from a label stops at the room's edge instead of escaping through an opening.
 */
export function bridgeOpenings(walls, maxGap) {
  const out = walls.map(wall => ({ a: [...wall.a], b: [...wall.b], thickness: wall.thickness }));
  for (const along of [0, 1]) {
    const across = 1 - along;
    const straight = out.filter(wall => Math.abs(wall.a[across] - wall.b[across]) < 1).sort((p, q) => p.a[across] - q.a[across] || Math.min(p.a[along], p.b[along]) - Math.min(q.a[along], q.b[along]));
    for (let i = 0; i < straight.length; i++) {
      for (let j = i + 1; j < straight.length; j++) {
        const [p, q] = [straight[i], straight[j]];
        if (Math.abs(p.a[across] - q.a[across]) > Math.max(p.thickness, q.thickness) / 2) continue;
        const pEnd = Math.max(p.a[along], p.b[along]);
        const qStart = Math.min(q.a[along], q.b[along]);
        if (qStart > pEnd && qStart - pEnd <= maxGap) {
          const bridge = { a: [0, 0], b: [0, 0], thickness: Math.min(p.thickness, q.thickness) };
          bridge.a[along] = pEnd; bridge.b[along] = qStart;
          bridge.a[across] = bridge.b[across] = (p.a[across] + q.a[across]) / 2;
          out.push(bridge);
        }
      }
    }
  }
  return out;
}

const median = values => { const sorted = [...values].sort((p, q) => p - q); const middle = sorted.length / 2; return sorted.length % 2 ? sorted[Math.floor(middle)] : (sorted[middle - 1] + sorted[middle]) / 2; };

/**
 * The inside of the room around a point: its left, right, top and bottom wall faces, in pixels,
 * or null when it isn't closed in on all four sides. Several parallel rays are cast and their
 * middle value kept, so a doorway or a closet corner beside the label doesn't throw it off.
 */
export function roomAround(point, walls, spread = 12) {
  const offsets = [-2, -1, 0, 1, 2].map(step => step * spread);
  const side = (along, sign) => {
    const hits = offsets.map(offset => rayToWall(along === 0 ? { x: point.x, y: point.y + offset } : { x: point.x + offset, y: point.y }, walls, along, sign)).filter(hit => hit !== null);
    return hits.length >= 3 ? median(hits) : null;
  };
  const [right, left, down, up] = [side(0, 1), side(0, -1), side(1, 1), side(1, -1)];
  if ([right, left, down, up].some(hit => hit === null)) return null;
  return { left: point.x - left, right: point.x + right, top: point.y - up, bottom: point.y + down };
}

/**
 * Metres per pixel from printed room sizes. Each label is { x, y, sizes: [metres, metres] } (or
 * { x, y, options: [[metres, metres], ...] } for text read off the plan) at the label's position
 * in pixels. Each side of each room votes for a scale, since often only
 * one side is closed in (the other runs out through an open-plan opening); the scale most rooms
 * vote for wins, and `prior` (a rough estimate) breaks ties. Returns { metresPerPixel, rooms },
 * or null when no scale has enough support.
 */
export function scaleFromRoomLabels(labels, walls, { spread = 12, prior = null } = {}) {
  if (!walls.length) return null;
  // Openings up to 30% of the home's size are bridged (doorways, windows, wide archways).
  const xs = walls.flatMap(wall => [wall.a[0], wall.b[0]]);
  const ys = walls.flatMap(wall => [wall.a[1], wall.b[1]]);
  const closed = bridgeOpenings(walls, 0.3 * Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)));
  const rooms = [];
  for (const label of labels) {
    const box = roomAround(label, closed, spread);
    if (!box) continue;
    const width = box.right - box.left;
    const height = box.bottom - box.top;
    if (width < 4 || height < 4) continue;
    // Plans print sizes in either order, so both pairings vote, for every likely reading.
    const options = label.options ?? [label.sizes];
    rooms.push({ ...label, box, pairings: options.flatMap(([first, second]) => [[first / width, second / height], [second / width, first / height]]) });
  }
  if (!rooms.length) return null;
  const close = (a, b) => Math.abs(a / b - 1) <= 0.04;
  // Support for a scale: rooms with a side that matches it, plus half again for rooms whose
  // other side (in the same pairing) matches too.
  const support = scale => {
    let score = 0;
    const used = [];
    for (const room of rooms) {
      let best = null;
      for (const [x, y] of room.pairings) {
        const both = close(x, scale) && close(y, scale);
        const one = close(x, scale) ? x : close(y, scale) ? y : null;
        if (one === null) continue;
        const value = both ? 1.5 : 1;
        if (!best || value > best.value) best = { value, scale: both ? Math.sqrt(x * y) : one };
      }
      if (best) { score += best.value; used.push({ ...room, scale: best.scale, both: best.value > 1 }); }
    }
    return { score, used };
  };
  const candidates = rooms.flatMap(room => room.pairings.flat());
  let best = null;
  for (const candidate of candidates) {
    const result = support(candidate);
    const distance = prior ? Math.abs(Math.log(candidate / prior)) : 0;
    if (!best || result.score > best.score + 1e-9 || (Math.abs(result.score - best.score) < 1e-9 && distance < best.distance)) best = { ...result, distance };
  }
  // Two rooms that agree, or a single room whose two sides agree with each other.
  if (best.used.length < 2 && !(best.used.length === 1 && best.used[0].both)) return null;
  return { metresPerPixel: median(best.used.map(room => room.scale)), rooms: best.used };
}

/**
 * The scale to use from sizes read off the plan and the doors-and-walls estimate. A reading is
 * trusted outright when a room's two sides both fit it; one that rests on single sides only is
 * blended with the estimate when the two roughly agree, and dropped when they don't.
 * Returns { metresPerPixel, from: 'labels' | 'estimate' } or null.
 */
export function chooseScale(fromLabels, estimate) {
  if (fromLabels && fromLabels.rooms.some(room => room.both)) return { metresPerPixel: fromLabels.metresPerPixel, from: 'labels' };
  if (fromLabels && estimate && Math.abs(Math.log(fromLabels.metresPerPixel / estimate)) <= Math.log(1.1)) return { metresPerPixel: Math.sqrt(fromLabels.metresPerPixel * estimate), from: 'labels' };
  return estimate ? { metresPerPixel: estimate, from: 'estimate' } : null;
}
