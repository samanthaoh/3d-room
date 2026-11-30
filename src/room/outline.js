// Outline coordinates are fractions of the room's overall width and length.
export const outlines = {
  rectangle: [[0, 0], [1, 0], [1, 1], [0, 1]],
  l: [[0, 0], [1, 0], [1, 0.5], [0.5, 0.5], [0.5, 1], [0, 1]],
  u: [[0, 0], [1, 0], [1, 1], [0.7, 1], [0.7, 0.4], [0.3, 0.4], [0.3, 1], [0, 1]],
};
export const roomOutline = room => room.outline ?? outlines.rectangle;
export const floorPolygon = room => roomOutline(room).map(([x, y]) => ({ x: x * room.width, y: y * room.depth }));
export function signedArea(points) {
  return points.reduce((sum, a, i) => { const b = points[(i + 1) % points.length]; return sum + a.x * b.y - b.x * a.y; }, 0) / 2;
}
export const floorArea = room => Math.abs(signedArea(floorPolygon(room)));
const EPS = 1e-8;
const cross = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
const onSegment = (p, a, b) => Math.abs(cross(a, b, p)) < EPS && p.x >= Math.min(a.x, b.x) - EPS && p.x <= Math.max(a.x, b.x) + EPS && p.y >= Math.min(a.y, b.y) - EPS && p.y <= Math.max(a.y, b.y) + EPS;
function intersects(a, b, c, d) {
  return (cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0) || onSegment(a, c, d) || onSegment(b, c, d) || onSegment(c, a, b) || onSegment(d, a, b);
}
export function validOutline(outline) {
  if (!Array.isArray(outline) || outline.length < 3 || outline.length > 24 || !outline.every(p => Array.isArray(p) && p.length === 2 && p.every(v => Number.isFinite(v) && v >= 0 && v <= 1))) return false;
  // Keep width/length meaningful as the bounding dimensions.
  if (![0, 1].every(axis => Math.min(...outline.map(p => p[axis])) === 0 && Math.max(...outline.map(p => p[axis])) === 1)) return false;
  const p = outline.map(([x, y]) => ({ x, y }));
  if (Math.abs(signedArea(p)) < EPS) return false;
  for (let i = 0; i < p.length; i++) {
    const next = (i + 1) % p.length;
    if (Math.hypot(p[i].x - p[next].x, p[i].y - p[next].y) < EPS) return false;
    // Adjacent edges may share a corner, but cannot double back along each other.
    const prev = p[(i + p.length - 1) % p.length];
    if (onSegment(p[next], prev, p[i]) || onSegment(prev, p[i], p[next])) return false;
    for (let j = i + 1; j < p.length; j++) {
      if (j === next || (j + 1) % p.length === i) continue;
      if (intersects(p[i], p[next], p[j], p[(j + 1) % p.length])) return false;
    }
  }
  return true;
}
export function pointInPolygon(point, polygon) {
  let inside = false;
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i], b = polygon[(i + 1) % polygon.length];
    if (onSegment(point, a, b)) return true;
    if ((a.y > point.y) !== (b.y > point.y) && point.x < (b.x - a.x) * (point.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}
// Test every interval along each edge: corners alone miss bridges across concave notches.
export function footprintInside(footprint, polygon) {
  if (!footprint.every(p => pointInPolygon(p, polygon))) return false;
  return footprint.every((a, i) => {
    const b = footprint[(i + 1) % footprint.length];
    const dx = b.x - a.x, dy = b.y - a.y;
    const cuts = [0, 1];
    for (let j = 0; j < polygon.length; j++) {
      const c = polygon[j], d = polygon[(j + 1) % polygon.length];
      const ex = d.x - c.x, ey = d.y - c.y;
      const denominator = dx * ey - dy * ex;
      if (Math.abs(denominator) > EPS) {
        const t = ((c.x - a.x) * ey - (c.y - a.y) * ex) / denominator;
        const u = ((c.x - a.x) * dy - (c.y - a.y) * dx) / denominator;
        if (t > 0 && t < 1 && u >= 0 && u <= 1) cuts.push(t);
      } else if (Math.abs(cross(a, b, c)) < EPS) {
        for (const p of [c, d]) { const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy); if (t > 0 && t < 1) cuts.push(t); }
      }
    }
    cuts.sort((x, y) => x - y);
    return cuts.slice(1).every((t, j) => { const mid = (t + cuts[j]) / 2; return pointInPolygon({ x: a.x + dx * mid, y: a.y + dy * mid }, polygon); });
  });
}
