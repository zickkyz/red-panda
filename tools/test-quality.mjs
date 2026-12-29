// node tools/test-quality.mjs   Quality level against simulated machines.
import assert from 'node:assert/strict';
import { createQuality } from '../src/shared/quality.js';
const make = (top = 0) => createQuality({ count: 7, start: 2, top });
// Runs `seconds` with cost(level) ms per frame; returns every level change.
const run = (q, seconds, cost) => { const log = []; for (let t = 0; t < seconds * 1000;) { const ms = cost(q.level); t += ms; if (q.frame(ms)) log.push(q.level); } return log; };
const vsync = (gpu) => (l) => Math.ceil(gpu[l] / 16.7) * 16.7;
const test = (name, fn) => { fn(); console.log('ok  ', name); };

test('fast phone climbs to the sharpest level and stays', () => assert.deepEqual(run(make(), 600, () => 16.7), [1, 0]));
test('120 Hz works too', () => assert.deepEqual(run(make(), 600, () => 8.3), [1, 0]));
test('low density screen never leaves the start level', () => assert.deepEqual(run(make(2), 600, () => 16.7), []));
test('slow machine drops until smooth', () => {
  const q = make(); run(q, 15, vsync([90, 70, 50, 40, 30, 14, 10])); assert.equal(q.level, 5);
});
test('hot for a while: drops, then recovers fully', () => {
  const q = make(); run(q, 30, () => 16.7); assert.equal(q.level, 0);
  run(q, 20, vsync([40, 38, 30, 20, 14, 10, 8])); assert.ok(q.level >= 3);
  run(q, 240, () => 16.7); assert.equal(q.level, 0);
});
test('a level that is too heavy is retried rarely', () => {
  const q = make(), n = run(q, 1800, vsync([30, 14, 12, 10, 9, 8, 7])).length; assert.ok(n < 30, `${n} changes in 30 min`);
});
test('30 fps cap: goes back to full quality, stays there, and survives the cap ending', () => {
  const q = make(); run(q, 30, () => 16.7); run(q, 40, () => 33.3); assert.equal(q.level, 0);
  assert.deepEqual(run(q, 300, () => 33.3), []);
  assert.deepEqual(run(q, 300, () => 16.7), []);
  run(q, 5, () => 25); assert.ok(q.level > 0, 'normal target again');
});
test('hidden tab is not slowness', () => { const q = make(); q.frame(60000); assert.equal(q.level, 2); });
