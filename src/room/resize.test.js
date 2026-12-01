import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resizeRoom } from './resize.js';
import { createRoom, saveSpace, loadSpace } from './model.js';
import { outlineFromRoom, planLayout, roomFromOutline, wallsInRoom } from './plan.js';
import { labelPoint } from './focusSpots.js';

const room = { ...createRoom(), width: 6, depth: 5, referenceImage: 'data:image/png;base64,AAAA',
  plan: { widthM: 10, aspect: 0.8, x: -1, y: -0.5, estimated: true },
  planWalls: { aspect: 0.8, items: [ { a: [0.2, 0.2], b: [0.7, 0.2], t: 0.02 }, { a: [0.2, 0.2], b: [0.2, 0.7], t: 0.02 } ] },
  roomLabels: [{ id: 'bedroom', name: 'Bedroom', x: 0.4, y: 0.5, focus: true }],
  furniture: [{ id: 'chair', type: 'chair', x: 30, y: 30, width: 0.5, depth: 0.5, height: 0.9, rotation: 0 }],
};
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} ≠ ${b}`);

test('manual width and length resize the plan, walls and focus locations together without resizing furniture', () => {
  const resized = { ...room, ...resizeRoom(room, { width: 12, depth: 2.5, height: 3 }) };
  assert.deepEqual(planLayout(resized), planLayout(room));
  near(resized.plan.widthM, 20); near(resized.plan.aspect, 0.2);
  near(resized.plan.x, -2); near(resized.plan.y, -0.25);
  assert.equal(resized.plan.imageAspect, 0.8);
  assert.equal(resized.plan.estimated, false);
  assert.equal(resized.plan.from, 'dimensions');
  const before = wallsInRoom(room), after = wallsInRoom(resized);
  after.forEach((wall, i) => {
    for (const end of ['a', 'b']) { near(wall[end][0], before[i][end][0] * 2); near(wall[end][1], before[i][end][1] * 0.5); }
  });
  near(after[0].thickness, before[0].thickness * 0.5);
  near(after[1].thickness, before[1].thickness * 2);
  const oldPoint = labelPoint(room, room.roomLabels[0]), newPoint = labelPoint(resized, resized.roomLabels[0]);
  near(newPoint.x, oldPoint.x * 2); near(newPoint.y, oldPoint.y * 0.5);
  assert.deepEqual(resized.furniture, room.furniture);
  assert.equal(room.plan.widthM, 10);
});

test('resized plans keep the same image crop when reopened in plan setup or saved', () => {
  const resized = { ...room, ...resizeRoom(room, { width: 12, depth: 2.5, height: 2.7 }) };
  const old = outlineFromRoom(room, 1000), current = outlineFromRoom(resized, 1000);
  for (const key of ['left', 'top', 'right', 'bottom']) near(current.outline[key], old.outline[key]);
  const recovered = roomFromOutline({ imageWidth: 1000, imageHeight: 800, ...current });
  near(recovered.width, resized.width); near(recovered.depth, resized.depth);
  const data = new Map(), storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
  saveSpace(storage, resized);
  assert.deepEqual(loadSpace(storage, room.id).plan, resized.plan);
});

test('unsized plans keep their fitted placement and repeated resizing does not accumulate scale errors', () => {
  const unmeasured = { ...room, plan: undefined };
  const patch = resizeRoom(unmeasured, { width: 12, depth: 10, height: 2.7 }, 0.8);
  near(patch.plan.widthM, 12); near(patch.plan.aspect, 0.8); near(patch.plan.y, 0.2);
  const original = { ...room, ...resizeRoom(room, { width: 12, depth: 2.5, height: 2.7 }) };
  const restored = { ...original, ...resizeRoom(original, { width: 6, depth: 5, height: 2.7 }) };
  for (const key of ['widthM', 'aspect', 'x', 'y']) near(restored.plan[key], room.plan[key]);
});

test('height-only changes and rooms without a plan do not alter floor placement', () => {
  assert.deepEqual(resizeRoom(room, { width: 6, depth: 5, height: 3 }), { width: 6, depth: 5, height: 3 });
  assert.deepEqual(resizeRoom(createRoom(), { width: 7, depth: 8, height: 3 }), { width: 7, depth: 8, height: 3 });
});
