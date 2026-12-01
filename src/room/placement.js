import { furnitureFitsWalls } from './collision.js';
import { floorPolygon, footprintInside } from './outline.js';
import { getFurniture, furnitureAsset, dimensionKeys, validFurnitureDimension } from './furniture.js';
import { createFurnitureItem } from './schema.js';
import { furnitureFootprint, overlaps } from './fit.js';
import { wallFootprint, wallsInRoom } from './plan.js';

// Leave a little walking room between a new piece and existing furniture.
const CLEARANCE = 0.1;
const STEP = 0.1;

export function canPlaceFurniture(room, type, dimensions = {}) {
  const asset = furnitureAsset({ type, ...dimensions });
  return Boolean(asset && dimensionKeys.every(key => validFurnitureDimension(asset[key])) && asset.width <= room.width && asset.depth <= room.depth && asset.height <= room.height && (!(room.outline || wallsInRoom(room).length) || findOpenSpot({ ...room, furniture: [] }, type, dimensions)));
}

/** The open spot (unrotated, in metres) closest to the room's center, or null when none is left. */
export function findOpenSpot(room, type, dimensions = {}, contains) {
  const asset = furnitureAsset({ type, ...dimensions });
  if (!asset || !dimensionKeys.every(key => validFurnitureDimension(asset[key])) || asset.width > room.width || asset.depth > room.depth || asset.height > room.height) return null;
  // Existing furniture and the plan's walls are both in the way; rugs lie flat, so nothing is
  // in a rug's way but walls, and a rug is in nobody's way.
  const standing = asset.flat ? [] : room.furniture.filter(item => getFurniture(item.type) && !furnitureAsset(item).flat);
  const existing = [...standing.map(item => furnitureFootprint(room, item)), ...wallsInRoom(room).map(wallFootprint)];
  const maxX = room.width - asset.width;
  const maxY = room.depth - asset.depth;
  const candidates = [{ x: maxX / 2, y: maxY / 2 }];
  for (let i = 0; i * STEP <= maxX + 1e-9; i++) {
    for (let j = 0; j * STEP <= maxY + 1e-9; j++) candidates.push({ x: Math.min(i * STEP, maxX), y: Math.min(j * STEP, maxY) });
  }
  const distance = ({ x, y }) => Math.hypot(x - maxX / 2, y - maxY / 2);
  candidates.sort((a, b) => distance(a) - distance(b));
  const polygon = floorPolygon(room);
  return candidates.find(({ x, y }) => {
    if (contains && ![{ x, y }, { x: x + asset.width, y }, { x: x + asset.width, y: y + asset.depth }, { x, y: y + asset.depth }, { x: x + asset.width / 2, y: y + asset.depth / 2 }].every(contains)) return false;
    if (!footprintInside([{ x, y }, { x: x + asset.width, y }, { x: x + asset.width, y: y + asset.depth }, { x, y: y + asset.depth }], polygon)) return false;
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
  const item = { ...createFurnitureItem(type), x: clamp(center.x - spanX / 2, 100 - spanX), y: clamp(center.y - spanY / 2, 100 - spanY) };
  return furnitureFitsWalls(room, item) ? item : null;
}

// New pieces go in the open spot nearest the center; a full room falls back to the center.
export function placeFurniture(room, type, dimensions = {}) {
  if (!canPlaceFurniture(room, type, dimensions)) throw new Error('Furniture does not fit in this room.');
  const asset = furnitureAsset({ type, ...dimensions });
  const spot = findOpenSpot(room, type, dimensions) ?? (room.outline || wallsInRoom(room).length ? findOpenSpot({ ...room, furniture: [] }, type, dimensions) : null) ?? { x: (room.width - asset.width) / 2, y: (room.depth - asset.depth) / 2 };
  const percent = (metres, size) => Math.min(100, Math.max(0, metres / size * 100));
  const item = {
    ...createFurnitureItem(type),
    ...Object.fromEntries(dimensionKeys.filter(key => dimensions[key] !== undefined).map(key => [key, dimensions[key]])),
    x: percent(spot.x, room.width),
    y: percent(spot.y, room.depth),
  };
  return furnitureFitsWalls(room, item) ? item : null;
}
