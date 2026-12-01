import { containRect } from './plan.js';

// Keep the same portion of the drawing on the floor when its width/length changes.
// Image fractions (wall endpoints and named focus labels) do not need to be rewritten.
export function resizeRoom(room, dimensions, imageAspect) {
  const patch = { ...dimensions };
  if (!room.referenceImage || (dimensions.width === room.width && dimensions.depth === room.depth)) return patch;
  const sx = dimensions.width / room.width, sy = dimensions.depth / room.depth;
  let plan = room.plan;
  if (!plan) {
    const aspect = imageAspect ?? room.planWalls?.aspect ?? room.roomLabels?.find(label => label.aspect)?.aspect;
    if (!(aspect > 0)) throw new Error('The floor plan must finish loading before its size can change.');
    const box = containRect(room.width, room.depth, aspect);
    plan = { widthM: box.width, aspect, x: box.left, y: box.top };
  }
  patch.plan = {
    ...plan, widthM: plan.widthM * sx, aspect: plan.aspect * sy / sx,
    imageAspect: plan.imageAspect ?? plan.aspect, x: plan.x * sx, y: plan.y * sy,
    estimated: false, from: 'dimensions',
  };
  return patch;
}
