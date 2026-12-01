import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifySpaceWords } from './spaceEvidence.js';
import { roomRegions } from './regions.js';
import { createRoom, saveSpace, loadSpace } from './model.js';

const words = text => text.split(' ').map(text => ({ text, confidence: 90 }));
test('bathroom and laundry labels override size guesses, including separate washer/dryer letters', () => {
  for (const text of ['BATH', 'BATHROOM', 'WC', 'POWDER']) assert.equal(classifySpaceWords(words(text)).kind, 'bathroom');
  for (const text of ['LAUNDRY', 'UTILITY', 'WASHER DRYER', 'W/D', 'W D']) assert.equal(classifySpaceWords(words(text)).kind, 'laundry');
  for (const text of ['CLOSET', 'LOSET', 'WIC', 'LINEN']) assert.equal(classifySpaceWords(words(text)).kind, 'storage');
  assert.equal(classifySpaceWords(words('BEDROOM D')).kind, 'room');
  assert.equal(classifySpaceWords(words('BEDROOM B LOSET')).kind, 'review');
  assert.equal(classifySpaceWords([{ text: 'BATH', confidence: 10 }]).kind, 'unknown');
});

test('printed bathroom and laundry evidence cannot be overridden by a stale saved room type', () => {
  const room = createRoom();
  const area = roomRegions(room).regions[0];
  const data = new Map();
  const storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
  for (const text of ['BATH', 'W D', 'BEDROOM CLOSET']) {
    const annotated = { ...room, roomTypes: { [area.key]: 'room' }, spaceEvidence: { [area.key]: classifySpaceWords(words(text)) } };
    saveSpace(storage, annotated);
    const restored = loadSpace(storage, room.id);
    assert.equal(roomRegions(restored).regions.length, 0);
    assert.equal(roomRegions(restored).at({ x: 2, y: 2 }), null);
  }
});
