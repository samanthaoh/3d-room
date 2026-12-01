import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRoom } from './model.js';
import { furnitureCatalog } from './furniture.js';
import { furnitureTransform, isRoom } from './schema.js';
import { canPlaceFurniture, placeFurniture, placeFurnitureAt } from './placement.js';
import { checkFurnitureFit } from './fit.js';

test('each catalog piece starts centered, has a unique instance ID, and matches the shared schema', () => {
  const room = createRoom();
  for (const { type } of furnitureCatalog) {
    const item = placeFurniture(room, type);
    const transform = furnitureTransform(room, item);
    assert.ok(Math.abs(transform.x) < 1e-10);
    assert.ok(Math.abs(transform.z) < 1e-10);
    assert.equal(item.rotation, 0);
    assert.notEqual(item.id, placeFurniture(room, type).id);
    assert.ok(isRoom({ ...room, furniture: [item] }));
  }
  assert.deepEqual(room.furniture, []);
});

test('new pieces go to an open spot instead of on top of existing furniture', () => {
  const room = createRoom();
  for (const type of ['sofa', 'sofa', 'table', 'chair', 'plant', 'bookshelf']) room.furniture.push(placeFurniture(room, type));
  assert.deepEqual(checkFurnitureFit(room), []);
});

test('a room with no open spot still places the piece, at the center', () => {
  const room = { ...createRoom(), width: 2.2, depth: 2.2 };
  room.furniture.push(placeFurniture(room, 'bed'));
  const second = placeFurniture(room, 'bed');
  const transform = furnitureTransform(room, second);
  assert.ok(Math.abs(transform.x) < 1e-10 && Math.abs(transform.z) < 1e-10);
});

test('a dropped piece is centered on the drop point and kept inside the room', () => {
  const room = createRoom();
  const centered = placeFurnitureAt(room, 'chair', { x: 50, y: 50 });
  const transform = furnitureTransform(room, centered);
  assert.ok(Math.abs(transform.x) < 1e-10 && Math.abs(transform.z) < 1e-10);
  const corner = placeFurnitureAt(room, 'sofa', { x: 99, y: -20 });
  assert.equal(corner.x, 60);
  assert.equal(corner.y, 0);
  assert.deepEqual(checkFurnitureFit({ ...room, furniture: [corner] }), []);
  assert.throws(() => placeFurnitureAt({ ...room, width: 1, depth: 1, height: 1 }, 'bed', { x: 50, y: 50 }));
});

test('placement rejects unknown and oversized pieces including height', () => {
  const room = { ...createRoom(), width: 1, depth: 1, height: 1 };
  assert.equal(canPlaceFurniture(room, 'chair'), true);
  for (const type of ['bed', 'bookshelf', 'unknown']) {
    assert.equal(canPlaceFurniture(room, type), false);
    assert.throws(() => placeFurniture(room, type));
  }
});

test('a rug lies flat: furniture can stand on it without overlap warnings', () => {
  const room = createRoom();
  room.furniture.push(placeFurniture(room, 'rug'));
  // The couch still goes to the center, on the rug, and nothing is flagged.
  const couch = placeFurniture(room, 'sofa');
  const transform = furnitureTransform(room, couch);
  assert.ok(Math.abs(transform.x) < 1e-10 && Math.abs(transform.z) < 1e-10);
  room.furniture.push(couch);
  assert.deepEqual(checkFurnitureFit(room), []);
  // Two couches in the same place still overlap.
  room.furniture.push({ ...couch, id: 'second' });
  assert.equal(checkFurnitureFit(room).filter(warning => warning.type === 'overlap').length, 1);
});
