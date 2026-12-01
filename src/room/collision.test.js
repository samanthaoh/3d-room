import { test } from 'node:test';
import assert from 'node:assert/strict';
import { constrainFurniture, furnitureFitsWalls } from './collision.js';
import { createRoom } from './model.js';
import { placeFurnitureAt, placeFurniture } from './placement.js';

const room = { ...createRoom(), width: 6, depth: 6 };
const chair = { id: 'chair', type: 'chair', x: 20, y: 40, rotation: 0 };
const partition = { ...room, referenceImage: 'data:image/png;base64,AAAA', planWalls: { aspect: 1, items: [{ a: [0.5, 0], b: [0.5, 1], t: 0.01 }] } };

test('movement clamps the entire rotated footprint to the room boundary', () => {
  const item = { ...chair, rotation: 45 };
  const safe = constrainFurniture(room, item, { x: 100, y: 100 });
  assert.ok(safe.x < 95 && safe.y < 95);
  assert.ok(furnitureFitsWalls(room, { ...item, ...safe }));
});

test('one large drag or slider jump cannot pass through an interior wall', () => {
  const target = { x: 80, y: chair.y };
  assert.ok(furnitureFitsWalls(partition, { ...chair, ...target }));
  const safe = constrainFurniture(partition, chair, target);
  assert.ok(safe.x > chair.x && safe.x < 42);
  assert.ok(furnitureFitsWalls(partition, { ...chair, ...safe }));
  assert.ok(!furnitureFitsWalls(partition, { ...chair, ...safe, x: safe.x + 0.01 }));
});

test('concave cutouts block a drag even if its end is inside another arm', () => {
  const uRoom = { ...room, outline: [[0, 0], [1, 0], [1, 1], [0.7, 1], [0.7, 0.4], [0.3, 0.4], [0.3, 1], [0, 1]] };
  const item = { ...chair, x: 10, y: 60 };
  const safe = constrainFurniture(uRoom, item, { x: 80 });
  assert.ok(safe.x < 30);
  assert.ok(furnitureFitsWalls(uRoom, { ...item, ...safe }));
});

test('rotation stops before a corner crosses a wall and invalid resizing stays unchanged', () => {
  const item = { ...chair, type: 'sofa', x: 30, y: 0 };
  const safe = constrainFurniture(room, item, { rotation: 90 });
  assert.ok(safe.rotation < 90);
  assert.ok(furnitureFitsWalls(room, { ...item, ...safe }));
  assert.deepEqual(constrainFurniture(room, chair, { width: 6 }), {});
  assert.deepEqual(constrainFurniture(room, chair, { height: 4 }), {});
});

test('wall visibility does not affect collisions and drops on a wall are rejected', () => {
  assert.equal(placeFurnitureAt(partition, 'chair', { x: 50, y: 50 }), null);
  assert.ok(furnitureFitsWalls(partition, placeFurniture(partition, 'chair')));
});

test('furniture may pass through a doorway when its width and height fit', () => {
  const doorRoom = { ...partition, planWalls: { aspect: 1, items: [
    { a: [0.5, 0], b: [0.5, 0.35], t: 0.01 },
    { a: [0.5, 0.65], b: [0.5, 1], t: 0.01 },
    { a: [0, 0], b: [0, 1], t: 0.01 }, { a: [1, 0], b: [1, 1], t: 0.01 },
  ] } };
  assert.equal(constrainFurniture(doorRoom, chair, { x: 80 }).x, 80);
  assert.ok(constrainFurniture(doorRoom, { ...chair, height: 2.5 }, { x: 80 }).x < 50);
});
