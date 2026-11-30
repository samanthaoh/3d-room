import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectWalls } from './wallDetect.js';

// A small drawing surface for test plans: white paper, black ink.
function paper(width, height) {
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  const ink = (x0, y0, x1, y1, shade = 0) => {
    for (let y = Math.max(0, y0); y < Math.min(height, y1); y++) for (let x = Math.max(0, x0); x < Math.min(width, x1); x++) {
      const i = (y * width + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = shade;
    }
  };
  return { image: { width, height, data }, ink };
}
const near = (actual, expected, tolerance = 0.006) => Math.abs(actual - expected) <= tolerance;
const horizontal = walls => walls.filter(wall => wall.a[1] === wall.b[1]);
const vertical = walls => walls.filter(wall => wall.a[0] === wall.b[0]);

test('finds the four outer walls of a solid-wall plan, exactly on their centerlines', () => {
  const { image, ink } = paper(400, 300);
  ink(40, 40, 360, 50); ink(40, 250, 360, 260); ink(40, 40, 50, 260); ink(350, 40, 360, 260);
  const walls = detectWalls(image);
  assert.equal(walls.length, 4);
  const top = horizontal(walls).find(wall => wall.a[1] < 0.5);
  assert.ok(near(top.a[0], 40 / 400) && near(top.b[0], 360 / 400) && near(top.a[1], 45 / 300));
  assert.ok(near(top.t, 10 / 400, 0.001));
  const left = vertical(walls).find(wall => wall.a[0] < 0.5);
  assert.ok(near(left.a[0], 45 / 400) && near(left.a[1], 40 / 300) && near(left.b[1], 260 / 300));
});

test('a break in a wall becomes an opening, while text and thin lines are ignored', () => {
  const { image, ink } = paper(400, 300);
  ink(40, 40, 360, 50); ink(40, 250, 360, 260); ink(40, 40, 50, 260); ink(350, 40, 360, 260);
  // An inside wall with a 60 px doorway, from x = 200 down to y = 120 and again from 180.
  ink(195, 50, 205, 120); ink(195, 180, 205, 250);
  // Room label "text", a thin dimension line, and a door arc's straight leaf.
  for (let x = 90; x < 150; x += 8) ink(x, 140, x + 5, 152);
  ink(40, 280, 360, 281);
  ink(205, 120, 206, 180);
  const walls = detectWalls(image);
  const inside = vertical(walls).filter(wall => near(wall.a[0], 200 / 400));
  assert.equal(inside.length, 2, 'the inside wall is split by the doorway');
  assert.ok(inside.every(wall => wall.b[1] - wall.a[1] < 0.3));
  assert.ok(!walls.some(wall => near(wall.a[1], 280 / 300)), 'thin dimension line ignored');
  assert.equal(walls.length, 6);
});

test('CAD walls drawn as two thin parallel lines are joined into one wall', () => {
  const { image, ink } = paper(400, 300);
  for (const [x0, y0, x1, y1] of [[40, 40, 360, 42], [40, 50, 360, 52]]) ink(x0, y0, x1, y1);
  const walls = detectWalls(image);
  assert.equal(walls.length, 1);
  assert.ok(near(walls[0].a[1], 46 / 300) && near(walls[0].t, 12 / 400, 0.001));
});

test('large filled areas and a blank page give no walls', () => {
  const { image, ink } = paper(300, 300);
  assert.deepEqual(detectWalls(image), []);
  ink(50, 50, 250, 250);
  assert.deepEqual(detectWalls(image), []);
});
