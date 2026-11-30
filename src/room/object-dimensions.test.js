import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Vector3 } from 'three';
import { createRoom, saveSpace, loadSpace } from './model.js';
import { furnitureAsset, getFurniture } from './furniture.js';
import { isRoom, furnitureTransform } from './schema.js';
import { placeFurniture, canPlaceFurniture } from './placement.js';
import { checkFurnitureFit, furnitureFootprint } from './fit.js';
import { createFurnitureModel } from '../assets/furniture.js';

const size = { width: 1.25, depth: 0.65, height: 1.4 };
test('instance sizes drive placement, footprints, 3D models and persistence independently', () => {
  const room = createRoom();
  const item = placeFurniture(room, 'sofa', size);
  room.furniture = [item, placeFurniture(room, 'sofa')];
  assert.equal(furnitureAsset(room.furniture[1]).width, 2);
  assert.equal(getFurniture('sofa').width, 2);
  const transform = furnitureTransform(room, item);
  assert.ok(Math.abs(transform.x) < 1e-10 && Math.abs(transform.z) < 1e-10);
  const footprint = furnitureFootprint(room, item);
  assert.ok(Math.abs(footprint[1].x - footprint[0].x - size.width) < 1e-10);
  const model = createFurnitureModel('sofa', item);
  const actual = new Box3().setFromObject(model).getSize(new Vector3());
  for (const [axis, key] of [['x', 'width'], ['y', 'height'], ['z', 'depth']]) assert.ok(Math.abs(actual[axis] - size[key]) < 1e-6);
  model.traverse(mesh => { mesh.geometry?.dispose(); mesh.material?.dispose(); });
  let raw = null;
  const storage = { getItem: () => raw, setItem: (_, value) => { raw = value; } };
  saveSpace(storage, room);
  assert.deepEqual(loadSpace(storage, room.id).furniture, room.furniture);
});

test('custom sizes allow smaller pieces and reject invalid saved dimensions', () => {
  const room = { ...createRoom(), width: 1, depth: 1 };
  assert.equal(canPlaceFurniture(room, 'sofa'), false);
  assert.equal(canPlaceFurniture(room, 'sofa', { width: 0.8, depth: 0.5, height: 0.7 }), true);
  for (const width of [0, -1, 0.049, 30.1, NaN, Infinity, '2', null]) {
    const item = { id: 'bad', type: 'sofa', x: 0, y: 0, rotation: 0, width };
    assert.equal(isRoom({ ...room, furniture: [item] }), false);
  }
});

test('resizing triggers overlap, boundary and height checks using instance sizes', () => {
  const room = createRoom();
  room.furniture = [{ id: 'one', type: 'chair', x: 0, y: 0, rotation: 0 }, { id: 'two', type: 'chair', x: 30, y: 0, rotation: 0 }];
  assert.deepEqual(checkFurnitureFit(room), []);
  room.furniture[0] = { ...room.furniture[0], width: 6, depth: 1, height: 3 };
  assert.deepEqual(new Set(checkFurnitureFit(room).map(w => w.type)), new Set(['boundary', 'height', 'overlap']));
});
