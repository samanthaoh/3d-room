import { test } from 'node:test';
import assert from 'node:assert/strict';
import { containRect, defaultOutline, outlineFromRoom, planLayout, planOpacity, roomFromOutline, scaleFromWall, showsPlan } from './plan.js';
import { createRoom, loadSpace, saveSpace } from './model.js';
import { isRoom } from './schema.js';

const image = 'data:image/png;base64,AAAA';

test('one measured wall gives the plan its scale', () => {
  // A wall drawn 300 px long that is 12 ft (3.6576 m) in real life.
  const metresPerPixel = scaleFromWall({ x: 100, y: 50 }, { x: 400, y: 50 }, 3.6576);
  assert.ok(Math.abs(metresPerPixel - 0.012192) < 1e-9);
  assert.equal(scaleFromWall({ x: 1, y: 1 }, { x: 1, y: 1 }, 3), null);
  assert.equal(scaleFromWall({ x: 0, y: 0 }, { x: 10, y: 0 }, 0), null);
});

test('an outline over the plan sets the room size and where the plan sits on its floor', () => {
  const result = roomFromOutline({ imageWidth: 1000, imageHeight: 800, metresPerPixel: 0.01, outline: { left: 100, top: 50, right: 700, bottom: 550 } });
  assert.deepEqual(result, { width: 6, depth: 5, plan: { widthM: 10, aspect: 0.8, x: -1, y: -0.5 } });
  const room = { ...createRoom(), referenceImage: image, width: result.width, depth: result.depth, plan: result.plan };
  assert.ok(isRoom(room));
  // The plan is 10 m wide on a 6 m room and starts 1 m to the left of it.
  const layout = planLayout(room);
  assert.equal(layout.fit, 'fill');
  assert.ok(Math.abs(layout.left + 100 / 6) < 1e-9 && Math.abs(layout.width - 1000 / 6) < 1e-9);
  assert.ok(Math.abs(layout.top + 10) < 1e-9 && Math.abs(layout.height - 160) < 1e-9);
  // And the outline can be recovered from the saved room.
  const recovered = outlineFromRoom(room, 1000);
  assert.ok(Math.abs(recovered.metresPerPixel - 0.01) < 1e-12);
  for (const [key, value] of Object.entries({ left: 100, top: 50, right: 700, bottom: 550 })) assert.ok(Math.abs(recovered.outline[key] - value) < 1e-9, key);
});

test('unmeasured plans are fitted inside the room, and the plan can be faded or hidden', () => {
  const room = { ...createRoom(), referenceImage: image };
  assert.deepEqual(planLayout(room), { left: 0, top: 0, width: 100, height: 100, fit: 'contain' });
  assert.equal(planLayout(createRoom()), null);
  assert.equal(planOpacity(room), 0.8);
  assert.equal(showsPlan({ ...room, planOpacity: 0 }), false);
  assert.equal(showsPlan(room), true);
  assert.deepEqual(containRect(400, 300, 0.5), { left: 0, top: 50, width: 400, height: 200 });
});

test('the starting outline is the whole plan when it is room-sized, otherwise a centered 5 × 4 m', () => {
  assert.deepEqual(defaultOutline(800, 600, 0.01), { left: 0, top: 0, right: 800, bottom: 600 });
  const big = defaultOutline(4000, 3000, 0.02);
  assert.ok(Math.abs((big.right - big.left) * 0.02 - 5) < 1e-9 && Math.abs((big.bottom - big.top) * 0.02 - 4) < 1e-9);
});

test('saved rooms keep their plan placement and fade, and bad values are rejected', () => {
  const data = new Map();
  const storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
  const room = { ...createRoom(), referenceImage: image, plan: { widthM: 8, aspect: 0.75, x: -0.5, y: -0.25 }, planOpacity: 0.4 };
  saveSpace(storage, room);
  const reopened = loadSpace(storage, room.id);
  assert.deepEqual(reopened.plan, room.plan);
  assert.equal(reopened.planOpacity, 0.4);
  assert.notEqual(reopened.plan, room.plan);
  assert.equal(isRoom({ ...room, plan: { widthM: 0, aspect: 1, x: 0, y: 0 } }), false);
  assert.equal(isRoom({ ...room, planOpacity: 2 }), false);
  assert.equal(isRoom({ ...room, plan: null }), true);
});

test('detected walls follow the plan onto the room floor, and the outline hugs them', async () => {
  const { wallsInRoom, outlineAroundWalls, wallFootprint } = await import('./plan.js');
  // A 1000 x 800 px plan with one horizontal wall from (100,105) to (900,105), 10 px thick.
  const planWalls = { aspect: 0.8, items: [{ a: [0.1, 105 / 800], b: [0.9, 105 / 800], t: 0.01 }, { a: [0.105, 0.125], b: [0.105, 0.875], t: 0.01 }] };
  const outline = outlineAroundWalls(planWalls, 1000, 800);
  assert.deepEqual(outline, { left: 100, top: 100, right: 900, bottom: 700 });
  // Measured at 1 cm per pixel, with the room outline on those walls.
  const placed = roomFromOutline({ imageWidth: 1000, imageHeight: 800, metresPerPixel: 0.01, outline });
  const room = { ...createRoom(), referenceImage: image, width: placed.width, depth: placed.depth, plan: placed.plan, planWalls };
  assert.ok(isRoom(room));
  const [top, left] = wallsInRoom(room);
  assert.ok(Math.abs(top.a[0]) < 1e-9 && Math.abs(top.b[0] - 8) < 1e-9 && Math.abs(top.a[1] - 0.05) < 1e-9 && Math.abs(top.thickness - 0.1) < 1e-9);
  assert.ok(Math.abs(left.a[0] - 0.05) < 1e-9 && Math.abs(left.b[1] - 6) < 1e-9);
  assert.deepEqual(wallFootprint(top).map(({ x, y }) => [Math.round(x * 100) / 100, Math.round(y * 100) / 100]), [[0, 0.1], [8, 0.1], [8, 0], [0, 0]]);
  assert.equal(planOpacity(room), 0.3);
  assert.equal(isRoom({ ...room, planWalls: { aspect: 0.8, items: [{ a: [0, 0], b: [9, 0], t: 0.01 }] } }), false);
  assert.deepEqual(wallsInRoom({ ...room, referenceImage: null }), []);
});

test('doorways in inside walls and inside-wall thickness give a first estimate of the plan scale', async () => {
  const { estimateScale, DOORWAY_METRES, INTERIOR_WALL_METRES } = await import('./plan.js');
  const px = (x0, y0, x1, y1, t) => ({ a: [x0 / 1000, y0 / 800], b: [x1 / 1000, y1 / 800], t: t / 1000 });
  // 14 px outside walls (with an 80 px window gap on the right, which must be ignored) and
  // 5 px inside walls with a 32 px doorway: like a real listing plan.
  const outer = [px(100, 107, 900, 107, 14), px(100, 693, 900, 693, 14), px(107, 100, 107, 700, 14), px(893, 100, 893, 300, 14), px(893, 380, 893, 700, 14)];
  const inner = [px(500, 114, 500, 330, 5), px(500, 362, 500, 686, 5)];
  const scale = estimateScale({ aspect: 0.8, items: [...outer, ...inner] }, 1000, 800);
  // Doorways set the scale; drawn wall thickness varies too much between plans to blend in.
  assert.ok(Math.abs(scale - DOORWAY_METRES / 32) < 1e-9);
  // The narrower typical doorway counts, so a wide archway or double closet door doesn't
  // shrink the home: three 32 px doorways and one 80 px opening still give 32 px.
  const row = y => [px(114, y, 200, y, 5), px(232, y, 300, y, 5)];
  const archway = [px(114, 600, 300, 600, 5), px(380, 600, 500, 600, 5)];
  const doors = [...row(200), ...row(300), ...row(400), ...archway];
  const wide = estimateScale({ aspect: 0.8, items: [...outer, ...doors] }, 1000, 800);
  assert.ok(Math.abs(wide - DOORWAY_METRES / 32) < 1e-9);
  // Without any doorway, the inside-wall thickness alone gives the estimate.
  const solid = estimateScale({ aspect: 0.8, items: [...outer, px(500, 114, 500, 686, 5)] }, 1000, 800);
  assert.ok(Math.abs(solid - INTERIOR_WALL_METRES / 5) < 1e-9);
  // Outside walls alone give nothing to go on.
  assert.equal(estimateScale({ aspect: 0.8, items: outer }, 1000, 800), null);
  const measured = roomFromOutline({ imageWidth: 1000, imageHeight: 800, metresPerPixel: scale, outline: { left: 100, top: 100, right: 900, bottom: 700 }, estimated: true });
  assert.equal(measured.plan.estimated, true);
  assert.ok(isRoom({ ...createRoom(), referenceImage: image, width: measured.width, depth: measured.depth, plan: measured.plan }));
});

test('breaks in outside walls wide enough are windows, the rest are doorways, and huge gaps stay open', async () => {
  const { openingsInRoom } = await import('./plan.js');
  // A 10 x 8 m plan placed 1:1 on a 10 x 8 m room, 0.2 m outside walls and 0.1 m inside walls.
  const u = metres => metres / 10;
  const v = metres => metres / 8;
  const wall = (x0, y0, x1, y1, t) => ({ a: [u(x0), v(y0)], b: [u(x1), v(y1)], t: t / 10 });
  const planWalls = { aspect: 0.8, items: [
    wall(0, 0.1, 10, 0.1, 0.2), wall(0, 7.9, 10, 7.9, 0.2), wall(0.1, 0, 0.1, 8, 0.2),
    wall(9.9, 0, 9.9, 2, 0.2), wall(9.9, 3.5, 9.9, 8, 0.2),            // a 1.5 m window on the right
    wall(5, 0.2, 5, 3, 0.1), wall(5, 3.8, 5, 7.8, 0.1),                  // a 0.8 m doorway inside
    wall(0.2, 4, 1, 4, 0.1), wall(5, 4, 4.4, 4, 0.1),
  ] };
  const room = { ...createRoom(), width: 10, depth: 8, referenceImage: image, plan: { widthM: 10, aspect: 0.8, x: 0, y: 0 }, planWalls };
  const openings = openingsInRoom(room);
  const window = openings.find(opening => opening.kind === 'window');
  assert.ok(window && Math.abs(window.a[1] - 2) < 1e-9 && Math.abs(window.b[1] - 3.5) < 1e-9 && Math.abs(window.a[0] - 9.9) < 1e-9);
  const door = openings.find(opening => opening.kind === 'door' && Math.abs(opening.a[0] - 5) < 1e-9);
  assert.ok(door && Math.abs(door.b[1] - door.a[1] - 0.8) < 1e-9);
  assert.equal(openings.length, 2, 'the 3.4 m gap in the short inside wall is left open');
  assert.deepEqual(openingsInRoom(createRoom()), []);
});

test('clicks near two parallel walls measure between their inside faces, others measure point to point', async () => {
  const { measureAcross } = await import('./plan.js');
  // A left wall centred on x = 100 and a right wall on x = 310, both 10 px thick: 200 px inside.
  const walls = [{ a: [100, 0], b: [100, 300], thickness: 10 }, { a: [310, 0], b: [310, 300], thickness: 10 }, { a: [100, 0], b: [310, 0], thickness: 10 }];
  const snapped = measureAcross({ x: 98, y: 140 }, { x: 318, y: 152 }, walls, 12);
  assert.equal(snapped.pixels, 200);
  assert.deepEqual([snapped.from, snapped.to], [{ x: 105, y: 146 }, { x: 305, y: 146 }]);
  assert.equal(snapped.snapped, true);
  // Far from any wall, or both clicks on the same wall: straight distance.
  assert.equal(measureAcross({ x: 150, y: 100 }, { x: 250, y: 100 }, walls, 12).pixels, 100);
  assert.equal(measureAcross({ x: 100, y: 50 }, { x: 100, y: 250 }, walls, 12).snapped, false);
});

test('a click in a window gap snaps to the wall on either side of it', async () => {
  const { measureAcross, nearestWall } = await import('./plan.js');
  // The right wall has a 40 px window between y = 120 and y = 160.
  const walls = [{ a: [100, 0], b: [100, 300], thickness: 10 }, { a: [310, 0], b: [310, 120], thickness: 10 }, { a: [310, 160], b: [310, 300], thickness: 10 }];
  assert.equal(nearestWall({ x: 312, y: 140 }, walls, 12).wall.a[0], 310);
  const across = measureAcross({ x: 98, y: 140 }, { x: 312, y: 140 }, walls, 12);
  assert.equal(across.snapped, true);
  assert.equal(across.pixels, 200);
  // Well past a wall's end is still not on it.
  assert.equal(nearestWall({ x: 310, y: 450 }, walls, 12), undefined);
});
