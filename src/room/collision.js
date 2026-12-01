import { furnitureAsset } from './furniture.js';
import { furnitureFootprint, overlaps } from './fit.js';
import { floorPolygon, footprintInside } from './outline.js';
import { DOOR_HEIGHT, openingsInRoom, wallFootprint, wallsInRoom } from './plan.js';
import { normalizeRotation } from './schema.js';

function wallFitCheck(room) {
  const polygon = floorPolygon(room);
  const walls = wallsInRoom(room).map(wallFootprint);
  const openings = openingsInRoom(room).map(opening => ({ kind: opening.kind, footprint: wallFootprint(opening) }));
  return item => {
    const asset = furnitureAsset(item);
    if (!asset || asset.height > room.height + 1e-7) return false;
    const footprint = furnitureFootprint(room, item);
    return footprintInside(footprint, polygon) && !walls.some(wall => overlaps(footprint, wall)) &&
      !openings.some(opening => (opening.kind === 'window' || asset.height > Math.min(DOOR_HEIGHT, room.height - 0.1)) && overlaps(footprint, opening.footprint));
  };
}

export function furnitureFitsWalls(room, item) {
  return wallFitCheck(room)(item);
}

// Check the whole motion, so a large pointer jump cannot teleport a piece through a wall.
// The 1 cm travel limit is smaller than the minimum detected wall thickness (4 cm).
export function constrainFurniture(room, item, patch) {
  const target = { ...item, ...patch };
  const before = furnitureAsset(item), after = furnitureAsset(target);
  if (!before || !after) return {};
  const fits = wallFitCheck(room);
  // Older layouts can contain overlaps. Allow a valid placement to repair those pieces.
  if (!fits(item)) return fits(target) ? patch : {};
  const angle = ((target.rotation - item.rotation + 540) % 360) - 180;
  const travel = Math.hypot((target.x - item.x) * room.width / 100, (target.y - item.y) * room.depth / 100)
    + Math.abs(angle) * Math.PI / 180 * Math.max(Math.hypot(before.width, before.depth), Math.hypot(after.width, after.depth)) / 2
    + Math.abs(after.width - before.width) + Math.abs(after.depth - before.depth) + Math.abs(after.height - before.height);
  const steps = Math.max(1, Math.ceil(travel / 0.01));
  const at = t => ({ ...item, x: item.x + (target.x - item.x) * t, y: item.y + (target.y - item.y) * t,
    rotation: normalizeRotation(item.rotation + angle * t), width: before.width + (after.width - before.width) * t,
    depth: before.depth + (after.depth - before.depth) * t, height: before.height + (after.height - before.height) * t });
  for (let step = 1; step <= steps; step++) {
    if (fits(at(step / steps))) continue;
    // Dimension edits are atomic; retain the old size if the requested size hits a wall.
    if (['width', 'depth', 'height'].some(key => patch[key] !== undefined)) return {};
    let low = (step - 1) / steps, high = step / steps;
    for (let i = 0; i < 16; i++) {
      const mid = (low + high) / 2;
      if (fits(at(mid))) low = mid; else high = mid;
    }
    const safe = at(low);
    return Object.fromEntries(Object.keys(patch).map(key => [key, safe[key]]));
  }
  return patch;
}
