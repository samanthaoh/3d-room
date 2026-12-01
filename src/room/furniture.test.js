import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Box3 } from 'three';
import { furnitureCatalog, furnitureLabels } from './furniture.js';
import { createFurnitureModel } from '../assets/furniture.js';
import { createRoom, saveSpace, readSpaces } from './model.js';

test('every model rests on the floor and matches its catalog dimensions', () => {
  assert.equal(furnitureCatalog.length, 25);
  assert.equal(new Set(furnitureCatalog.map(asset => asset.type)).size, furnitureCatalog.length);
  for (const asset of furnitureCatalog) {
    const model = createFurnitureModel(asset.type);
    const bounds = new Box3().setFromObject(model);
    assert.ok(Math.abs(bounds.min.y) < 0.0001, asset.type);
    for (const [axis, dimension] of [['x', 'width'], ['y', 'height'], ['z', 'depth']]) {
      assert.ok(Math.abs(bounds.max[axis] - bounds.min[axis] - asset[dimension]) < 0.0001, `${asset.type} ${dimension}`);
    }
    assert.notEqual(model, createFurnitureModel(asset.type));
  }
});

test('every catalog item survives save and reopen with its position and rotation', () => {
  const data = new Map();
  const storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
  const room = createRoom();
  room.furniture = furnitureCatalog.map(({ type }, i) => ({ id: String(i), type, x: 20, y: 35, rotation: 90 }));
  saveSpace(storage, room);
  assert.deepEqual(readSpaces(storage)[0].furniture, room.furniture);
});

test('furniture labels are numbered separately for each type', () => {
  const labels = furnitureLabels([{ id: 'a', type: 'bed' }, { id: 'b', type: 'dresser' }, { id: 'c', type: 'chair' }, { id: 'd', type: 'chair' }, { id: 'e', type: 'sofa' }]);
  assert.deepEqual([...labels.values()], ['Queen bed 1', 'Dresser 1', 'Chair 1', 'Chair 2', 'Couch 1']);
});

test('detailed models are built from many parts and every copy is identical', () => {
  for (const { type } of furnitureCatalog) {
    const count = model => { let meshes = 0; model.traverse(object => { if (object.isMesh) meshes += 1; }); return meshes; };
    const first = createFurnitureModel(type);
    // The original seven are richly detailed; simple pieces (a rug, a lamp, a round table) need fewer parts.
    const detailed = ['sofa', 'bed', 'table', 'chair', 'dresser', 'bookshelf', 'plant'].includes(type);
    assert.ok(count(first) >= (detailed ? 9 : 3), `${type} has ${count(first)} parts`);
    assert.equal(count(first), count(createFurnitureModel(type)));
  }
});
