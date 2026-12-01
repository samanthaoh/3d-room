import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chooseScale, parseRoomSize, roomAround, scaleFromRoomLabels } from './printedSizes.js';
import { labelsFromText, readRoomSize, readSide } from './planText.js';

const FT = 0.3048;
const IN = 0.0254;
const close = (actual, expected, tolerance = 1e-3) => assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} is not ${expected}`);

test('printed room sizes are read in the usual plan styles', () => {
  for (const [text, a, b] of [[`14' 8" x 9' 1"`, 14 * FT + 8 * IN, 9 * FT + IN], [`12' x 14'4"`, 12 * FT, 14 * FT + 4 * IN], [`9’4” X 15’`, 9 * FT + 4 * IN, 15 * FT], [`13'2"x12'3"`, 13 * FT + 2 * IN, 12 * FT + 3 * IN], ['12 x 14', 12 * FT, 14 * FT], ['4.2 x 3.6 m', 4.2, 3.6]]) {
    const sizes = parseRoomSize(text);
    close(sizes[0], a);
    close(sizes[1], b);
  }
  assert.equal(parseRoomSize('Bedroom'), null);
  assert.equal(parseRoomSize('883 square feet'), null);
});

test('text read off a plan keeps every likely reading when the foot mark is lost', () => {
  close(readSide(`12'4"`)[0], 12 * FT + 4 * IN);
  close(readSide('10°')[0], 10 * FT);
  // 94" is 9' 4" with the foot mark lost; 12" is 12' with the wrong mark.
  assert.deepEqual(readSide('94"').map(value => Math.round(value / IN)), [112]);
  assert.ok(readSide('12"').some(value => Math.abs(value - 12 * FT) < 1e-3));
  assert.ok(readSide('111"').some(value => Math.abs(value - (11 * FT + IN)) < 1e-3));
  close(readSide(`12"10"`)[0], 12 * FT + 10 * IN);
  assert.ok(readRoomSize('94" X 15').some(([a, b]) => Math.abs(a - (9 * FT + 4 * IN)) < 1e-3 && Math.abs(b - 15 * FT) < 1e-3));
  assert.deepEqual(readRoomSize('Living Room'), []);
  const [label] = labelsFromText([{ text: `12'1"x12'3"`, bbox: { x0: 100, y0: 50, x1: 200, y1: 70 } }, { text: 'Kitchen', bbox: { x0: 0, y0: 0, x1: 9, y1: 9 } }], 2);
  assert.deepEqual([label.x, label.y], [300, 120]);
});

// Two rooms side by side, 10 px walls: the left room is 300 x 200 px inside, the right 200 x 200.
const walls = [
  { a: [0, 0], b: [520, 0], thickness: 10 }, { a: [0, 210], b: [520, 210], thickness: 10 },
  { a: [0, 0], b: [0, 210], thickness: 10 }, { a: [310, 0], b: [310, 210], thickness: 10 }, { a: [520, 0], b: [520, 210], thickness: 10 },
];

test('the room around a label runs to the inside faces of its walls', () => {
  assert.deepEqual(roomAround({ x: 150, y: 100 }, walls), { left: 5, right: 305, top: 5, bottom: 205 });
  assert.equal(roomAround({ x: 600, y: 100 }, walls), null);
});

test('rooms agreeing on a scale set it, in either printed order', () => {
  // 1 px = 2 cm: the left room is 6 x 4 m, the right 4 x 4 m.
  const result = scaleFromRoomLabels([{ x: 150, y: 100, sizes: [4, 6] }, { x: 415, y: 100, sizes: [4, 4] }], walls);
  close(result.metresPerPixel, 0.02, 1e-6);
  assert.equal(result.rooms.length, 2);
  // A label whose numbers fit nothing is left out.
  const outvoted = scaleFromRoomLabels([{ x: 150, y: 100, sizes: [6, 4] }, { x: 415, y: 100, sizes: [4, 4] }, { x: 160, y: 120, sizes: [9, 2] }], walls);
  close(outvoted.metresPerPixel, 0.02, 1e-6);
  // One room alone counts only when both of its sides fit.
  assert.ok(scaleFromRoomLabels([{ x: 150, y: 100, sizes: [6, 4] }], walls));
  assert.equal(scaleFromRoomLabels([{ x: 150, y: 100, sizes: [6, 5] }], walls), null);
  // A door gap in a wall is bridged, so the ray stops at the wall line.
  const withDoor = [...walls.filter(wall => wall.a[0] !== 310), { a: [310, 0], b: [310, 80], thickness: 10 }, { a: [310, 130], b: [310, 210], thickness: 10 }];
  close(scaleFromRoomLabels([{ x: 150, y: 100, sizes: [6, 4] }, { x: 415, y: 100, sizes: [4, 4] }], withDoor).metresPerPixel, 0.02, 1e-6);
});

test('a reading is trusted when a room fits it on both sides, blended or dropped otherwise', () => {
  const both = { metresPerPixel: 0.02, rooms: [{ both: true }] };
  assert.deepEqual(chooseScale(both, 0.025), { metresPerPixel: 0.02, from: 'labels' });
  const single = { metresPerPixel: 0.021, rooms: [{ both: false }, { both: false }] };
  const blended = chooseScale(single, 0.02);
  assert.equal(blended.from, 'labels');
  close(blended.metresPerPixel, Math.sqrt(0.021 * 0.02), 1e-9);
  assert.deepEqual(chooseScale({ metresPerPixel: 0.03, rooms: [{ both: false }] }, 0.02), { metresPerPixel: 0.02, from: 'estimate' });
  assert.equal(chooseScale(null, null), null);
});
