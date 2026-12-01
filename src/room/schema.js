import { validOutline } from './outline.js';
import { isReferenceImage } from './reference.js';
import { getFurniture, furnitureAsset, dimensionKeys, validFurnitureDimension } from './furniture.js';

export const ROOM_SCHEMA_VERSION = 1;
export const DEFAULT_WALL_HEIGHT = 2.7;

/**
 * @typedef {Object} FurnitureItem
 * @property {string} id Unique instance ID within a room (not the catalog ID).
 * @property {string} type Catalog key, e.g. 'sofa'.
 * @property {number} x Unrotated footprint's left edge, percent of room width.
 * @property {number} y Unrotated footprint's top edge, percent of room depth.
 * @property {number} rotation Clockwise degrees around the footprint center, [0, 360).
 */
/**
 * @typedef {Object} Room
 * @property {1} schemaVersion
 * @property {string} id Stable project ID.
 * @property {string} name Display name, at most 80 characters; may be empty.
 * @property {number} width Metres, [1, 30].
 * @property {number} depth Metres, [1, 30].
 * @property {number} height Metres, [1, 30].
 * @property {string} wallColor Six-digit hex color.
 * @property {string} floorColor Six-digit hex color.
 * @property {string} source Filename or 'Demo layout'; no file contents.
 * @property {string|null} [referenceImage] Compact PNG/JPEG data URL, stored locally.
 * @property {{widthM: number, aspect: number, x: number, y: number}|null} [plan] Where the plan image sits on the floor once a wall has been measured (see plan.js).
 * @property {number} [planOpacity] How strongly the plan shows on the floor, 0 (hidden) to 1.
 * @property {{aspect: number, items: {a: number[], b: number[], t: number}[]}|null} [planWalls] Walls found on the plan, in image fractions (see plan.js).
 * @property {Object<string, "room"|"storage"|"bathroom"|"laundry"|"review">} [roomTypes] Reviewed use of each detected area.
 * @property {Object<string, string>} [roomNames] Custom names keyed by detected room footprint.
 * @property {Object<string, {kind: string, text: string}>} [spaceEvidence] Labels read locally for each enclosure.
 * @property {{id: string, name: string, x: number, y: number}[]} [roomLabels] User-named locations in floor-plan image fractions.
 * @property {Object<string, string>} [roomGroups] User-defined group names keyed by focus-room identity.
 * @property {FurnitureItem[]} furniture
 * @property {string} [updatedAt] UTC ISO timestamp, set when saved.
 */
const inRange = (value, min, max) => typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
const identifier = value => typeof value === 'string' && value.trim().length > 0;
const color = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
export const normalizeRotation = degrees => ((degrees % 360) + 360) % 360;
const isPoint = point => Array.isArray(point) && point.length === 2 && point.every(value => inRange(value, -0.5, 1.5));
const isPlanWalls = walls => walls === null || (typeof walls === 'object' && inRange(walls.aspect, 0.01, 100) && Array.isArray(walls.items) && walls.items.length <= 500 && walls.items.every(item => item && isPoint(item.a) && isPoint(item.b) && inRange(item.t, 0.0001, 0.3)));
const isPlanPlacement = plan => plan === null || (typeof plan === 'object' && inRange(plan.widthM, 0.1, 1000) && inRange(plan.aspect, 0.01, 100) && (plan.imageAspect === undefined || inRange(plan.imageAspect, 0.01, 100)) && inRange(plan.x, -1000, 1000) && inRange(plan.y, -1000, 1000) && (plan.estimated === undefined || typeof plan.estimated === 'boolean'));

const isRoomNames = names => names !== null && typeof names === 'object' && !Array.isArray(names)
  && Object.keys(names).length <= 500 && Object.entries(names).every(([key, name]) => /^region-\d+x\d+-[a-f0-9]+$/.test(key) && typeof name === 'string' && name.length <= 80);

export function isRoom(room) {
  if (!room || room.schemaVersion !== ROOM_SCHEMA_VERSION || !identifier(room.id) || typeof room.name !== 'string' || room.name.length > 80) return false;
  if (![room.width, room.depth, room.height].every(value => inRange(value, 1, 30))) return false;
  if (!color(room.wallColor) || !color(room.floorColor) || typeof room.source !== 'string' || !Array.isArray(room.furniture)) return false;
  if (room.updatedAt !== undefined && (typeof room.updatedAt !== 'string' || !Number.isFinite(Date.parse(room.updatedAt)) || new Date(room.updatedAt).toISOString() !== room.updatedAt)) return false;
  if (room.referenceImage !== undefined && !isReferenceImage(room.referenceImage)) return false;
  if (room.plan !== undefined && !isPlanPlacement(room.plan)) return false;
  if (room.planOpacity !== undefined && !inRange(room.planOpacity, 0, 1)) return false;
  if (room.planWalls !== undefined && !isPlanWalls(room.planWalls)) return false;
  if (room.roomLabels !== undefined && (!Array.isArray(room.roomLabels) || room.roomLabels.length > 200 || new Set(room.roomLabels.map(label => label?.id)).size !== room.roomLabels.length || !room.roomLabels.every(label => label && identifier(label.id) && typeof label.name === 'string' && label.name.trim().length > 0 && label.name.length <= 80 && inRange(label.x, 0, 1) && inRange(label.y, 0, 1) && (label.focus === undefined || typeof label.focus === 'boolean') && (label.aspect === undefined || inRange(label.aspect, 0.01, 100))))) return false;
  if (room.spaceEvidence !== undefined && (!room.spaceEvidence || typeof room.spaceEvidence !== 'object' || Array.isArray(room.spaceEvidence) || Object.keys(room.spaceEvidence).length > 500 || !Object.entries(room.spaceEvidence).every(([key, value]) => /^region-\d+x\d+-[a-f0-9]+$/.test(key) && value && ['room', 'storage', 'bathroom', 'laundry', 'review', 'unknown'].includes(value.kind) && typeof value.text === 'string' && value.text.length <= 300))) return false;
  if (room.roomTypes !== undefined && (!isRoomNames(room.roomTypes) || !Object.values(room.roomTypes).every(kind => ['room', 'storage', 'bathroom', 'laundry', 'review'].includes(kind)))) return false;
  if (room.roomGroups !== undefined && (!room.roomGroups || typeof room.roomGroups !== 'object' || Array.isArray(room.roomGroups) || Object.keys(room.roomGroups).length > 500 || !Object.entries(room.roomGroups).every(([key, value]) => key.length <= 256 && /^(region-\d+x\d+-[a-f0-9]+|label:.+)$/.test(key) && typeof value === 'string' && value.trim().length > 0 && value.length <= 60))) return false;
  if (room.roomNames !== undefined && !isRoomNames(room.roomNames)) return false;
  if (room.outline !== undefined && !validOutline(room.outline)) return false;
  const ids = new Set();
  return room.furniture.every(item => {
    if (!item || !identifier(item.id) || ids.has(item.id) || !getFurniture(item.type)) return false;
    if (!dimensionKeys.every(key => item[key] === undefined || validFurnitureDimension(item[key]))) return false;
    ids.add(item.id);
    return inRange(item.x, 0, 100) && inRange(item.y, 0, 100) && inRange(item.rotation, 0, 360) && item.rotation < 360;
  });
}

// Legacy projects used the same coordinates but omitted version and wall height.
export function normalizeRoom(value) {
  if (!value || typeof value !== 'object') return null;
  const room = value.schemaVersion === undefined
    ? { ...value, schemaVersion: ROOM_SCHEMA_VERSION, height: value.height ?? DEFAULT_WALL_HEIGHT }
    : { ...value };
  if (!isRoom(room)) return null;
  return { ...room, ...(room.roomGroups ? { roomGroups: { ...room.roomGroups } } : {}), ...(room.roomLabels ? { roomLabels: room.roomLabels.map(label => ({ ...label })) } : {}), ...(room.spaceEvidence ? { spaceEvidence: Object.fromEntries(Object.entries(room.spaceEvidence).map(([key, value]) => [key, { ...value }])) } : {}), ...(room.roomTypes ? { roomTypes: { ...room.roomTypes } } : {}), ...(room.roomNames ? { roomNames: { ...room.roomNames } } : {}), ...(room.plan ? { plan: { ...room.plan } } : {}), ...(room.planWalls ? { planWalls: { aspect: room.planWalls.aspect, items: room.planWalls.items.map(item => ({ a: [...item.a], b: [...item.b], t: item.t })) } } : {}), ...(room.outline ? { outline: room.outline.map(point => [...point]) } : {}), furniture: room.furniture.map(item => ({ ...item })) };
}

export function createFurnitureItem(type) {
  if (!getFurniture(type)) throw new Error(`Unknown furniture type: ${type}`);
  return { id: crypto.randomUUID(), type, x: 25, y: 30, rotation: 0 };
}

/** Convert the shared floor-plan coordinates to a centered, Y-up 3D scene. */
export function furnitureTransform(room, item) {
  const asset = furnitureAsset(item);
  if (!asset) throw new Error(`Unknown furniture type: ${item.type}`);
  return {
    x: room.width * (item.x / 100 - 0.5) + asset.width / 2,
    y: 0,
    z: room.depth * (item.y / 100 - 0.5) + asset.depth / 2,
    rotationY: -item.rotation * Math.PI / 180,
  };
}
