import { getFurniture } from './furniture.js';
import { createFurnitureItem } from './schema.js';
import { furnitureFootprint, overlaps } from './fit.js';
import { wallFootprint, wallsInRoom } from './plan.js';

// Leave a little walking room between a new piece and existing furniture.
const CLEARANCE = 0.1;
const STEP = 0.1;

export function canPlaceFurniture(room, type) {
  const asset = getFurniture(type);
  return Boolean(asset && asset.width <= room.width && asset.depth <= room.depth && asset.height <= room.height);
}

/** The open spot (unrotated, in metres) closest to the room's center, or null when none is left. */
export function findOpenSpot(room, type) {
  const asset = getFurniture(type);
  // Existing furniture and the plan's walls are both in the way.
  const existing = [...room.furniture.filter(item => getFurniture(item.type)).map(item => furnitureFootprint(room, item)), ...wallsInRoom(room).map(wallFootprint)];
  const maxX = room.width - asset.width;
  const maxY = room.depth - asset.depth;
  const candidates = [{ x: maxX / 2, y: maxY / 2 }];
  for (let i = 0; i * STEP <= maxX + 1e-9; i++) {
    for (let j = 0; j * STEP <= maxY + 1e-9; j++) candidates.push({ x: Math.min(i * STEP, maxX), y: Math.min(j * STEP, maxY) });
  }
  const distance = ({ x, y }) => Math.hypot(x - maxX / 2, y - maxY / 2);
  candidates.sort((a, b) => distance(a) - distance(b));
  return candidates.find(({ x, y }) => {
    const padded = [
      { x: x - CLEARANCE, y: y - CLEARANCE },
      { x: x + asset.width + CLEARANCE, y: y - CLEARANCE },
      { x: x + asset.width + CLEARANCE, y: y + asset.depth + CLEARANCE },
      { x: x - CLEARANCE, y: y + asset.depth + CLEARANCE },
    ];
    return existing.every(footprint => !overlaps(padded, footprint));
  }) ?? null;
}

/**
 * A piece dropped onto the room: centered on the drop point (in floor-plan percent),
 * then nudged so its unrotated footprint stays inside the room.
 */
export function placeFurnitureAt(room, type, center) {
  if (!canPlaceFurniture(room, type)) throw new Error('Furniture does not fit in this room.');
  const asset = getFurniture(type);
  const spanX = asset.width / room.width * 100;
  const spanY = asset.depth / room.depth * 100;
  const clamp = (value, max) => Math.min(Math.max(Number.isFinite(value) ? value : max / 2, 0), max);
  return { ...createFurnitureItem(type), x: clamp(center.x - spanX / 2, 100 - spanX), y: clamp(center.y - spanY / 2, 100 - spanY) };
}

// New pieces go in the open spot nearest the center; a full room falls back to the center.
export function placeFurniture(room, type) {
  if (!canPlaceFurniture(room, type)) throw new Error('Furniture does not fit in this room.');
  const asset = getFurniture(type);
  const spot = findOpenSpot(room, type) ?? { x: (room.width - asset.width) / 2, y: (room.depth - asset.depth) / 2 };
  const percent = (metres, size) => Math.min(100, Math.max(0, metres / size * 100));
  return {
    ...createFurnitureItem(type),
    x: percent(spot.x, room.width),
    y: percent(spot.y, room.depth),
  };
}
