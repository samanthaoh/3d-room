import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRoom, saveSpace, loadSpace } from './model.js';
import { normalizeRoom } from './schema.js';
import { outlines, validOutline, floorArea, floorPolygon, footprintInside } from './outline.js';
import { canPlaceFurniture, placeFurniture } from './placement.js';
import { checkFurnitureFit } from './fit.js';

test('legacy rectangles and concave shapes calculate actual area and scale with dimensions', () => {
  const room = createRoom();
  assert.equal(floorArea(room), 20);
  assert.equal(floorArea({ ...room, outline: outlines.l }), 15);
  assert.ok(Math.abs(floorArea({ ...room, outline: outlines.u }) - 15.2) < 1e-9);
  assert.equal(floorArea({ ...room, width: 10, outline: outlines.l }), 30);
  for (const outline of Object.values(outlines)) {
    assert.ok(validOutline(outline));
    assert.ok(validOutline([...outline].reverse()));
  }
  assert.ok(validOutline([[0, 0], [1, 0.3], [0.8, 1], [0, 1]]));
});

test('invalid boundaries are rejected before persistence', () => {
  for (const outline of [null, [], [[0, 0], [1, 1], [1, 0], [0, 1]], [[0, 0], [1, 0], [1, 0], [0, 1]], [[0, 0], [2, 0], [0, 1]], [[0, 0], [NaN, 0], [1, 1]], [[0, 0], [0.5, 0], [0, 1]], [[0, 0], [1, 0], [0.5, 0], [1, 1], [0, 1]]]) {
    assert.equal(validOutline(outline), false);
    assert.equal(normalizeRoom({ ...createRoom(), outline }), null);
  }
});

test('outline round trips through saving with independent corner arrays', () => {
  let raw = null;
  const storage = { getItem: () => raw, setItem: (_, value) => { raw = value; } };
  const room = { ...createRoom(), outline: outlines.l.map(p => [...p]) };
  saveSpace(storage, room);
  const loaded = loadSpace(storage, room.id);
  assert.deepEqual(loaded.outline, room.outline);
  const copy = normalizeRoom(room);
  copy.outline[0][0] = 0.1;
  assert.equal(room.outline[0][0], 0);
});

test('containment catches a footprint spanning a notch even when all corners are inside', () => {
  const polygon = floorPolygon({ ...createRoom(), width: 10, depth: 10, outline: outlines.u });
  const bridge = [{ x: 2, y: 5 }, { x: 8, y: 5 }, { x: 8, y: 7 }, { x: 2, y: 7 }];
  assert.equal(footprintInside(bridge, polygon), false);
  assert.equal(footprintInside([{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 10 }, { x: 0, y: 10 }], polygon), true);
  assert.equal(footprintInside([{ x: 3, y: 5 }, { x: 7, y: 5 }, { x: 7, y: 7 }, { x: 3, y: 7 }], polygon), false);
});

test('placement avoids cutouts and fit warnings follow the actual walls', () => {
  const room = { ...createRoom(), outline: outlines.l };
  room.furniture.push(placeFurniture(room, 'chair'));
  assert.deepEqual(checkFurnitureFit(room), []);
  room.furniture[0] = { ...room.furniture[0], x: 75, y: 75 };
  assert.equal(checkFurnitureFit(room)[0].type, 'boundary');
  assert.equal(canPlaceFurniture({ ...room, width: 2, depth: 2, outline: outlines.u }, 'bed'), false);
});
