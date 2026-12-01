import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRoom, saveSpace, loadSpace } from './model.js';
import { roomRegions, regionName } from './regions.js';
import { labelIsFocus, labelPoint, roomFocusSpots } from './focusSpots.js';

const room = { ...createRoom(), width: 10, depth: 8 };
const label = (id, name, x, y, extra = {}) => ({ id, name, x, y, ...extra });

test('user labels create distinct focus spots inside a merged region and replace its generic entry', () => {
  const named = { ...room, roomLabels: [label('a', 'Bedroom A', 0.2, 0.3), label('b', 'Bedroom B', 0.75, 0.3)] };
  const areas = roomFocusSpots(named, roomRegions(named));
  assert.equal(areas.regions.length, 2);
  assert.equal(areas.at({ x: 2, y: 2.4 }).sourceLabelId, 'a');
  assert.equal(areas.at({ x: 7.5, y: 2.4 }).sourceLabelId, 'b');
  assert.ok(areas.regions.every(area => area.approximate && area.area === null));
});

test('a manually confirmed room remains focusable despite mixed OCR evidence', () => {
  const region = roomRegions(room).regions[0];
  const named = { ...room, spaceEvidence: { [region.key]: { kind: 'review', text: 'BEDROOM CLOSET' } }, roomLabels: [label('a', 'Bedroom A', 0.3, 0.3, { focus: true })] };
  assert.equal(roomRegions(named).regions.length, 0);
  const spots = roomFocusSpots(named, roomRegions(named));
  assert.equal(spots.regions.length, 1);
  assert.equal(spots.regions[0].name, 'Bedroom A');
  assert.equal(spots.regions[0].approximate, true);
});

test('bathroom and laundry labels default to excluded, with explicit user control', () => {
  for (const name of ['Bath', 'Bathroom 2', 'Laundry', 'Closet', 'W/D']) assert.equal(labelIsFocus(label('a', name, 0.5, 0.5)), false);
  assert.equal(labelIsFocus(label('a', 'Office', 0.5, 0.5, { focus: false })), false);
  const named = { ...room, roomLabels: [label('a', 'Bathroom', 0.5, 0.5)] };
  assert.equal(roomFocusSpots(named, roomRegions(named)).regions.length, 0);
});

test('plan placement and aspect map label positions to the correct floor coordinates', () => {
  assert.deepEqual(labelPoint({ ...room, plan: { widthM: 12, aspect: 0.5, x: -1, y: 1 } }, label('a', 'Room', 0.5, 0.5)), { x: 5, y: 4 });
  assert.deepEqual(labelPoint(room, label('a', 'Room', 0.5, 0.25, { aspect: 1 })), { x: 5, y: 2 });
});

test('saved focus labels restore and renaming resolves from the current label without stale generic names', () => {
  const named = { ...room, roomLabels: [label('a', 'Office', 0.5, 0.5, { focus: true, aspect: 0.8 })] };
  const data = new Map();
  const storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
  saveSpace(storage, named);
  const restored = loadSpace(storage, named.id);
  const spot = roomFocusSpots(restored, roomRegions(restored)).regions[0];
  assert.equal(spot.sourceLabelId, 'a');
  assert.equal(spot.approximate, false);
  assert.equal(regionName({ ...restored, roomLabels: [{ ...restored.roomLabels[0], name: 'Study' }] }, spot), 'Study');
  assert.equal(roomFocusSpots({ ...restored, roomLabels: [] }, roomRegions(restored)).regions[0].sourceLabelId, undefined);
});
