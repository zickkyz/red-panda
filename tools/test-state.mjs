// node tools/test-state.mjs   Pet stats, time away and saving, with a fake clock and fake storage.
import assert from 'node:assert/strict';
import { createState } from '../src/pet/state.js';
const KEY = 'red-panda-pet', H = 3600e3;
let now = new Date(2026, 0, 10, 12).getTime(), box = {}, broken = false;
Date.now = () => now;
globalThis.localStorage = {
  getItem: (k) => { if (broken) throw new Error('blocked'); return box[k] ?? null; },
  setItem: (k, v) => { if (broken) throw new Error('full'); box[k] = String(v); },
};
const open = () => createState({ live: true, preset: {} });
const sane = (s) => { for (const v of Object.values(s.stats)) assert.ok(Number.isFinite(v) && v >= 0 && v <= 100, JSON.stringify(s.stats)); };
const test = (name, fn) => { box = {}; broken = false; fn(); console.log('ok  ', name); };

test('not live: ignores storage and clock', () => {
  box[KEY] = '{"v":1}'; const s = createState({ live: false, preset: { food: 10 } }); s.tick(false);
  assert.equal(s.stats.food, 10); assert.equal(box[KEY], '{"v":1}');
});
test('0 s changes nothing; negative and NaN are ignored', () => {
  const s = createState({ live: false, preset: {} }), a = { ...s.stats }; for (const x of [0, -5, NaN]) s.advance(x, false); assert.deepEqual(s.stats, a);
});
test('one hour awake lowers all; asleep restores energy', () => {
  const s = createState({ live: false, preset: { food: 50, joy: 50, energy: 50, clean: 50 } });
  s.advance(3600, false); for (const v of Object.values(s.stats)) assert.ok(v < 50 && v > 35);
  const e = s.stats.energy; s.advance(3600, true); assert.ok(s.stats.energy > e);
});
test('three days away: low but alive, name kept, reported', () => {
  let s = open(); s.rename('โมจิ'); s.tick(false); now += 72 * H; s = open(); sane(s);
  assert.equal(s.name, 'โมจิ'); assert.ok(s.stats.food >= 5 && s.stats.food < 20); assert.ok(s.away.seconds >= 72 * 3600 - 1);
});
test('clock set backwards: no change, then keeps working', () => {
  let s = open(); s.tick(false); const a = s.stats.food; now -= 48 * H; s = open(); sane(s); assert.ok(Math.abs(s.stats.food - a) < 1e-6);
  now += H; s.tick(false); assert.ok(s.stats.food < a);
});
test('corrupt saves start fresh', () => {
  for (const bad of ['', '{', 'null', '[]', '{"stats":5}', '{"v":1,"at":"x","stats":{}}', `{"v":1,"at":${now},"stats":{"food":"a","joy":-9,"energy":1e9}}`]) { box[KEY] = bad; const s = open(); s.tick(false); sane(s); }
});
test('blocked or full storage: plays on', () => { broken = true; const s = open(); s.add('food', 10); s.tick(false); sane(s); assert.equal(s.saving, false); });
test('two tabs: feeding in one is kept, and time is counted once', () => {
  const a = open(); a.tick(false); const b = open(); b.tick(false); const start = a.stats.food;
  a.add('food', 20); now += 1000; a.tick(false); b.tick(false); now += 1000; a.tick(false); b.tick(false);
  for (const s of [a, b]) assert.ok(Math.abs(s.stats.food - start - 20) < 0.1, `${s.stats.food} from ${start}`);
});
test('names: trimmed, limited, never empty', () => {
  const s = open(); s.rename('   '); assert.ok(s.name.length); s.rename('ก'.repeat(500)); assert.ok([...s.name].length <= 40); s.rename('<b>x</b>\n'); assert.ok(!s.name.includes('\n'));
});
