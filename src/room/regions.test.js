import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roomRegions } from './regions.js';

const base = { width: 10, depth: 8 };
const segment = (a, b) => ({ a, b, t: 0.015 });
const divided = {
  ...base, referenceImage: 'plan', planWalls: { aspect: 0.8, items: [
    segment([0.05, 0.05], [0.95, 0.05]), segment([0.95, 0.05], [0.95, 0.95]),
    segment([0.95, 0.95], [0.05, 0.95]), segment([0.05, 0.95], [0.05, 0.05]),
    segment([0.5, 0.05], [0.5, 0.4]), segment([0.5, 0.55], [0.5, 0.95]),
  ] },
};

test('doorway-connected rooms focus separately without selecting the exterior or walls', () => {
  const areas = roomRegions(divided);
  assert.equal(areas.regions.length, 2);
  assert.notEqual(areas.at({ x: 2, y: 4 }).id, areas.at({ x: 8, y: 4 }).id);
  assert.equal(areas.at({ x: 0.1, y: 0.1 }), null);
  assert.equal(areas.at({ x: 5, y: 2 }), null);
  assert.equal(areas.at({ x: -1, y: 4 }), null);
  assert.ok(areas.at({ x: 2, y: 4 }).right < 5);
});

test('a shaped room stays connected and excludes its cutout', () => {
  const areas = roomRegions({ ...base, outline: [[0, 0], [1, 0], [1, 0.5], [0.5, 0.5], [0.5, 1], [0, 1]] });
  assert.equal(areas.regions.length, 1);
  assert.equal(areas.at({ x: 8, y: 6 }), null);
  assert.equal(areas.at({ x: 2, y: 6 }).id, areas.at({ x: 8, y: 2 }).id);
});

test('a room without detected walls remains one focusable space', () => {
  const areas = roomRegions(base);
  assert.equal(areas.regions.length, 1);
  assert.equal(areas.at({ x: 2, y: 2 }).id, areas.at({ x: 9, y: 7 }).id);
});

test('room names persist independently through saving and do not change detection', async () => {
  const { regionName } = await import('./regions.js');
  const { createRoom, saveSpace, loadSpace } = await import('./model.js');
  const { normalizeRoom } = await import('./schema.js');
  const room = { ...createRoom(), ...divided, referenceImage: 'data:image/png;base64,AAAA' };
  const [first, second] = roomRegions(room).regions;
  room.roomNames = { [first.key]: 'Kitchen', [second.key]: 'Bedroom' };
  const data = new Map();
  const storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
  saveSpace(storage, room);
  const restored = loadSpace(storage, room.id);
  assert.deepEqual(roomRegions(restored).regions.map(area => regionName(restored, area)), ['Kitchen', 'Bedroom']);
  const copy = normalizeRoom(restored);
  copy.roomNames[first.key] = 'Office';
  assert.equal(restored.roomNames[first.key], 'Kitchen');
  assert.equal(regionName({ ...room, roomNames: { [first.key]: '  ' } }, first), 'Room 1');
  assert.equal(normalizeRoom({ ...room, roomNames: { [first.key]: 'x'.repeat(81) } }), null);
  assert.equal(normalizeRoom({ ...room, roomNames: [] }), null);
});

test('closets and likely bathrooms are excluded from focus, with saved review overrides', async () => {
  const box = (left, top, right, bottom) => [segment([left, top], [right, top]), segment([right, top], [right, bottom]), segment([right, bottom], [left, bottom]), segment([left, bottom], [left, top])];
  const plan = { ...base, referenceImage: 'data:image/png;base64,AAAA', planWalls: { aspect: 0.8, items: [
    ...box(0.05, 0.05, 0.45, 0.6), ...box(0.5, 0.05, 0.65, 0.15), ...box(0.7, 0.05, 0.85, 0.4),
  ] } };
  const detected = roomRegions(plan);
  assert.equal(detected.spaces.length, 3);
  assert.equal(detected.regions.length, 1);
  assert.equal(detected.at({ x: 5.75, y: 0.8 }), null);
  assert.equal(detected.at({ x: 7.75, y: 1.5 }), null);
  const bathroom = detected.spaces.find(area => area.kind === 'bathroom');
  assert.ok(bathroom);
  const closet = detected.spaces.find(area => area.kind === 'storage');
  const corrected = { ...plan, roomTypes: { [closet.key]: 'room', [bathroom.key]: 'room' } };
  assert.equal(roomRegions(corrected).regions.length, 3);
  assert.ok(roomRegions(corrected).at({ x: 5.75, y: 0.8 }));
  const { createRoom, saveSpace, loadSpace } = await import('./model.js');
  const { normalizeRoom } = await import('./schema.js');
  const room = { ...createRoom(), ...corrected };
  const data = new Map();
  const storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
  saveSpace(storage, room);
  const loaded = loadSpace(storage, room.id);
  assert.equal(roomRegions(loaded).regions.length, 3);
  assert.notEqual(normalizeRoom(loaded).roomTypes, loaded.roomTypes);
  const reviewed = { ...room, roomTypes: { [bathroom.key]: 'bathroom' } };
  saveSpace(storage, reviewed);
  assert.equal(roomRegions(loadSpace(storage, room.id)).at({ x: 7.75, y: 1.5 }), null);
  assert.equal(normalizeRoom({ ...room, roomTypes: { [closet.key]: 'invalid' } }), null);
});

test('manual floor-plan names preserve their positions through saving and reject invalid labels', async () => {
  const { createRoom, saveSpace, loadSpace } = await import('./model.js');
  const { normalizeRoom } = await import('./schema.js');
  const room = { ...createRoom(), roomLabels: [{ id: 'label-1', name: 'Bedroom A', x: 0.2, y: 0.3 }] };
  const data = new Map();
  const storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
  saveSpace(storage, room);
  const saved = loadSpace(storage, room.id);
  assert.deepEqual(saved.roomLabels, room.roomLabels);
  assert.notEqual(normalizeRoom(saved).roomLabels[0], saved.roomLabels[0]);
  for (const label of [{ ...room.roomLabels[0], x: -1 }, { ...room.roomLabels[0], name: ' ' }, { ...room.roomLabels[0], name: 'x'.repeat(81) }]) {
    assert.equal(normalizeRoom({ ...room, roomLabels: [label] }), null);
  }
  assert.equal(normalizeRoom({ ...room, roomLabels: [room.roomLabels[0], room.roomLabels[0]] }), null);
});
