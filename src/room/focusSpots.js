import { containRect } from './plan.js';
import { floorPolygon, pointInPolygon } from './outline.js';
import { classifySpaceWords } from './spaceEvidence.js';

export function labelIsFocus(label) {
  if (label.focus !== undefined) return label.focus;
  const kind = classifySpaceWords(label.name.split(/\s+/).map(text => ({ text }))).kind;
  return !['bathroom', 'storage', 'laundry', 'review'].includes(kind);
}

export function labelPoint(room, label) {
  const box = room.plan ? { left: room.plan.x, top: room.plan.y, width: room.plan.widthM, height: room.plan.widthM * room.plan.aspect }
    : containRect(room.width, room.depth, label.aspect ?? room.planWalls?.aspect ?? room.depth / room.width);
  return { x: box.left + label.x * box.width, y: box.top + label.y * box.height };
}

// User labels are independent seeds. They guide camera focus without inventing new walls.
export function roomFocusSpots(room, areas) {
  const polygon = floorPolygon(room);
  const labels = (room.roomLabels ?? []).map(label => ({ label, point: labelPoint(room, label) }))
    .filter(({ point }) => pointInPolygon(point, polygon));
  const seeds = labels.filter(({ label }) => labelIsFocus(label));
  const spots = seeds.map(({ label, point }) => {
    const area = areas.spaces.find(area => area.contains(point));
    const sharesArea = area && labels.filter(seed => area.contains(seed.point)).length > 1;
    const confirmed = area?.kind === 'room' && !sharesArea;
    const nearest = Math.min(Infinity, ...seeds.filter(seed => seed.label.id !== label.id).map(seed => Math.hypot(seed.point.x - point.x, seed.point.y - point.y)));
    const radius = Math.min(1.8, nearest / 2);
    const bounds = confirmed ? area : { left: Math.max(0, point.x - radius), right: Math.min(room.width, point.x + radius), top: Math.max(0, point.y - radius), bottom: Math.min(room.depth, point.y + radius) };
    const ring = Array.from({ length: 32 }, (_, index) => [point.x + Math.cos(index / 16 * Math.PI) * 0.18, point.y + Math.sin(index / 16 * Math.PI) * 0.18]);
    const contains = candidate => pointInPolygon(candidate, polygon) && (confirmed ? area.contains(candidate) :
      candidate.x >= bounds.left && candidate.x <= bounds.right && candidate.y >= bounds.top && candidate.y <= bounds.bottom &&
      (!area || area.contains(candidate)) && seeds.every(seed => seed.label.id === label.id || Math.hypot(candidate.x - point.x, candidate.y - point.y) <= Math.hypot(candidate.x - seed.point.x, candidate.y - seed.point.y)));
    return { ...bounds, id: `label:${label.id}`, key: `label:${label.id}`, sourceLabelId: label.id, name: label.name, focusPoint: point,
      approximate: !confirmed, area: confirmed ? area.area : null, contains,
      edges: confirmed ? area.edges : ring.flatMap((point, index) => [point, ring[(index + 1) % ring.length]]) };
  });
  // A user-named area replaces its generic entry, including when marked as a service space.
  const automatic = areas.regions.filter(area => !labels.some(seed => area.contains(seed.point)));
  const regions = [...spots, ...automatic];
  return { regions, at: point => regions.find(area => area.contains(point)) ?? null };
}
