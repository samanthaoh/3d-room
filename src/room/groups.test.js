import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assignRoomGroup, groupedRooms } from './groups.js';
import { createRoom, saveSpace, loadSpace } from './model.js';
import { normalizeRoom } from './schema.js';

const rooms = [
  { id: 'label:a', key: 'label:a', sourceLabelId: 'a', name: 'Bedroom A' },
  { id: 'label:b', key: 'label:b', sourceLabelId: 'b', name: 'Bedroom B' },
  { id: 'label:c', key: 'label:c', sourceLabelId: 'c', name: 'Kitchen' },
];
const room = { ...createRoom(), roomLabels: rooms.map((area, index) => ({ id: area.sourceLabelId, name: area.name, x: 0.2 + index * 0.2, y: 0.5 })) };

test('search finds room and group names without changing membership', () => {
  const grouped = { ...room, roomGroups: { 'label:a': 'Upstairs', 'label:b': 'Upstairs' } };
  assert.equal(groupedRooms(grouped, rooms, ' BEDROOM ').flatMap(group => group.items).length, 2);
  assert.equal(groupedRooms(grouped, rooms, 'upSTAIRS').flatMap(group => group.items).length, 2);
  assert.equal(groupedRooms(grouped, rooms, 'missing').length, 0);
  assert.deepEqual(groupedRooms(grouped, rooms, '', 'custom').map(group => [group.name, group.items.length]), [['Upstairs', 2], ['', 1]]);
});

test('bulk grouping, moving, and removing members preserve unrelated assignments', () => {
  const first = assignRoomGroup(room, ['label:a', 'label:b'], ' Upstairs ');
  const moved = assignRoomGroup({ ...room, roomGroups: first }, ['label:c'], 'upstairs');
  assert.deepEqual(moved, { 'label:a': 'Upstairs', 'label:b': 'Upstairs', 'label:c': 'Upstairs' });
  assert.equal(first['label:c'], undefined);
  const removed = assignRoomGroup({ ...room, roomGroups: moved }, ['label:a'], '');
  assert.equal(removed['label:a'], undefined);
  assert.equal(removed['label:b'], 'Upstairs');
});

test('groups survive saving and room renaming, with independent data and validation', () => {
  const grouped = { ...room, roomGroups: { 'label:a': 'Upstairs' } };
  const data = new Map(), storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
  saveSpace(storage, grouped);
  const restored = loadSpace(storage, room.id);
  assert.deepEqual(restored.roomGroups, grouped.roomGroups);
  assert.notEqual(normalizeRoom(restored).roomGroups, restored.roomGroups);
  restored.roomLabels[0].name = 'Guest bedroom';
  assert.equal(groupedRooms(restored, rooms, 'guest', 'custom')[0].name, 'Upstairs');
  for (const roomGroups of [[], null, { invalid: 'Group' }, { 'label:a': '' }, { 'label:a': 'x'.repeat(61) }]) assert.equal(normalizeRoom({ ...room, roomGroups }), null);
});
