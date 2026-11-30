import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatArea, formatLength, formatSize, looksLikeFeet, readUnit, toMetres, writeUnit, UNIT_STORAGE_KEY } from './units.js';
import { parseDimensions } from './dimensions.js';

test('feet entries are stored as metres and validated against the same 1–30 m range', () => {
  const { dimensions } = parseDimensions({ width: '12', depth: '10', height: '8' }, 'imperial');
  assert.deepEqual(dimensions, { width: 3.6576, depth: 3.048, height: 2.4384 });
  const tooSmall = parseDimensions({ width: '3', depth: '10', height: '8' }, 'imperial');
  assert.equal(tooSmall.dimensions, null);
  assert.equal(tooSmall.errors.width, 'Width must be between 3.3 and 98.4 feet.');
  assert.equal(parseDimensions({ width: '0.5', depth: '4', height: '2.7' }).errors.width, 'Width must be between 1 and 30 metres.');
});

test('lengths and areas display in the chosen unit', () => {
  assert.equal(formatSize(3.6576, 3.048, 'imperial'), '12 × 10 ft');
  assert.equal(formatSize(5, 4, 'metric'), '5 × 4 m');
  assert.equal(formatLength(2.7, 'imperial'), '8.9 ft');
  assert.equal(formatArea(20, 'metric'), '20.0 m²');
  assert.equal(formatArea(3.6576 * 3.048, 'imperial'), '120 sq ft');
  assert.equal(toMetres(5, 'metric'), 5);
});

test('very large metre entries are flagged as possible feet', () => {
  assert.equal(looksLikeFeet({ width: 12, depth: 10, height: 2.7 }), true);
  assert.equal(looksLikeFeet({ width: 5, depth: 4, height: 8 }), true);
  assert.equal(looksLikeFeet({ width: 7, depth: 5, height: 3 }), false);
});

test('the unit choice is remembered and storage failures fall back to metres', () => {
  const data = new Map();
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
  assert.equal(readUnit(storage), 'metric');
  writeUnit(storage, 'imperial');
  assert.equal(data.get(UNIT_STORAGE_KEY), 'imperial');
  assert.equal(readUnit(storage), 'imperial');
  const broken = { getItem: () => { throw new Error('Denied'); }, setItem: () => { throw new Error('Denied'); } };
  assert.equal(readUnit(broken), 'metric');
  assert.doesNotThrow(() => writeUnit(broken, 'imperial'));
});

test('printed lengths are read in feet and inches or metric, and bare numbers use the chosen unit', async () => {
  const { parseLength } = await import('./units.js');
  const feet = (value, expected) => assert.ok(Math.abs(parseLength(value, 'imperial') - expected) < 1e-9, value);
  feet(`8' 10"`, 2.6924); feet(`8'10"`, 2.6924); feet('8 ft 10 in', 2.6924); feet('8’ 10”', 2.6924); feet('8 10', 2.6924);
  feet(`12'`, 3.6576); feet('12', 3.6576); feet('106"', 2.6924);
  assert.ok(Math.abs(parseLength('2.7 m') - 2.7) < 1e-9);
  assert.ok(Math.abs(parseLength('270 cm', 'imperial') - 2.7) < 1e-9);
  assert.ok(Math.abs(parseLength('2700mm') - 2.7) < 1e-9);
  assert.ok(Math.abs(parseLength('2,7') - 2.7) < 1e-9);
  for (const bad of ['', 'abc', '0', `0'`, '-3', '8 10']) assert.equal(parseLength(bad, 'metric'), null, bad);
});
