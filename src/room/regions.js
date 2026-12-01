import { floorPolygon, pointInPolygon } from './outline.js';
import { openingsInRoom, wallsInRoom } from './plan.js';

// Doorways close only for finding room areas; the actual room geometry stays intact.
export function roomRegions(room) {
  const step = Math.max(room.width, room.depth) / 240;
  const cols = Math.ceil(room.width / step), rows = Math.ceil(room.depth / step);
  const labels = new Int32Array(cols * rows).fill(-1);
  const polygon = floorPolygon(room);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    if (!pointInPolygon({ x: (x + 0.5) * step, y: (y + 0.5) * step }, polygon)) labels[y * cols + x] = -2;
  }
  const walls = wallsInRoom(room);
  for (const wall of [...walls, ...openingsInRoom(room)]) {
    const [a, b] = [wall.a, wall.b];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const length2 = dx * dx + dy * dy;
    const radius = wall.thickness / 2 + step * 0.7;
    for (let y = Math.max(0, Math.floor((Math.min(a[1], b[1]) - radius) / step)); y < Math.min(rows, Math.ceil((Math.max(a[1], b[1]) + radius) / step)); y++) {
      for (let x = Math.max(0, Math.floor((Math.min(a[0], b[0]) - radius) / step)); x < Math.min(cols, Math.ceil((Math.max(a[0], b[0]) + radius) / step)); x++) {
        const px = (x + 0.5) * step, py = (y + 0.5) * step;
        const t = length2 ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / length2)) : 0;
        if (Math.hypot(px - a[0] - t * dx, py - a[1] - t * dy) <= radius) labels[y * cols + x] = -2;
      }
    }
  }
  const regions = [];
  for (let start = 0; start < labels.length; start++) {
    if (labels[start] !== -1) continue;
    const id = regions.length, cells = [start];
    labels[start] = id;
    let left = cols, right = 0, top = rows, bottom = 0;
    for (let index = 0; index < cells.length; index++) {
      const cell = cells[index], x = cell % cols, y = Math.floor(cell / cols);
      left = Math.min(left, x); right = Math.max(right, x + 1);
      top = Math.min(top, y); bottom = Math.max(bottom, y + 1);
      for (const next of [x > 0 ? cell - 1 : -1, x + 1 < cols ? cell + 1 : -1, y > 0 ? cell - cols : -1, y + 1 < rows ? cell + cols : -1]) {
        if (next >= 0 && labels[next] === -1) { labels[next] = id; cells.push(next); }
      }
    }
    const edges = [];
    for (const cell of cells) {
      const x = cell % cols, y = Math.floor(cell / cols);
      for (const [outside, a, b] of [
        [y === 0 || labels[cell - cols] !== id, [x, y], [x + 1, y]],
        [y + 1 === rows || labels[cell + cols] !== id, [x, y + 1], [x + 1, y + 1]],
        [x === 0 || labels[cell - 1] !== id, [x, y], [x, y + 1]],
        [x + 1 === cols || labels[cell + 1] !== id, [x + 1, y], [x + 1, y + 1]],
      ]) if (outside) edges.push(a.map(v => v * step), b.map(v => v * step));
    }
    // Key names by the area's footprint, not its order among detected rooms.
    let fingerprint = 2166136261;
    for (const cell of cells) fingerprint = Math.imul(fingerprint ^ cell, 16777619) >>> 0;
    const key = `region-${cols}x${rows}-${fingerprint.toString(16)}`;
    const ordered = [...cells].sort((a, b) => a - b);
    const strips = [];
    for (let i = 0; i < ordered.length;) {
      const first = ordered[i], y = Math.floor(first / cols), x = first % cols;
      let last = first;
      while (++i < ordered.length && ordered[i] === last + 1 && Math.floor(ordered[i] / cols) === y) last = ordered[i];
      const left = x * step / room.width, top = y * step / room.depth;
      const right = Math.min(1, (last % cols + 1) * step / room.width), bottom = Math.min(1, (y + 1) * step / room.depth);
      strips.push(`M${left},${top}H${right}V${bottom}H${left}Z`);
    }
    const contains = ({ x, y }) => x >= 0 && y >= 0 && x < room.width && y < room.depth && labels[Math.floor(y / step) * cols + Math.floor(x / step)] === id;
    regions.push({ id, key, clipPath: strips.join(''), contains, touchesEdge: left === 0 || top === 0 || right === cols || bottom === rows, left: left * step, right: Math.min(room.width, right * step), top: top * step, bottom: Math.min(room.depth, bottom * step), area: cells.length * step * step, edges });
  }
  // Ignore tiny wall slivers and annotation gaps.
  const substantial = regions.filter(region => region.area >= 0.5);
  const enclosed = substantial.filter(region => !region.touchesEdge);
  const usable = walls.length && enclosed.length ? enclosed : substantial;
  usable.forEach((region, index) => { region.name = `Room ${index + 1}`; });
  return { regions: usable, at: ({ x, y }) => {
    if (x < 0 || y < 0 || x >= room.width || y >= room.depth) return null;
    return usable.find(region => region.id === labels[Math.floor(y / step) * cols + Math.floor(x / step)]) ?? null;
  } };
}

export const regionName = (room, region) => room.roomNames?.[region.key]?.trim() || region.name;
