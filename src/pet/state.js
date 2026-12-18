// OWNER: builder-4. Names and signatures are FROZEN; numbers and saving are yours.
// Stats run 0 (bad) .. 100 (good): food, joy, energy, clean.
// Pacing: from full, food needs care after about 8 hours awake, so two or three visits a day keep it content.
const AWAKE = { food: -8, joy: -6, energy: -5, clean: -3 };      // per hour
const ASLEEP = { food: -3, joy: -1, energy: 14, clean: -1 };
const START = { food: 55, joy: 65, energy: 80, clean: 80 };
const FLOOR = 8;              // time alone never takes a stat below this: the panda waits, it never dies
const LONGEST_SLEEP = 10 * 3600, AWAY = 600; // seconds
const KEY = 'red-panda-pet', VERSION = 1;
const DEFAULT_NAME = 'แพนด้าแดง';

// Plain text, one line, at most 20 visible characters.
function cleanName(name) {
  const text = String(name ?? '').slice(0, 400).normalize('NFC').replace(/[\p{Cc}\p{Cs}\p{Co}\u200b\u200e\u200f\u2028-\u202e\u2060-\u206f\ufeff]/gu, ' ').replace(/\s+/g, ' ').trim();
  const signs = globalThis.Intl?.Segmenter ? Array.from(new Intl.Segmenter('th', { granularity: 'grapheme' }).segment(text), (s) => s.segment) : Array.from(text);
  return signs.slice(0, 20).map((s) => Array.from(s).slice(0, 8).join('')).join('').trim() || DEFAULT_NAME;
}
const clamp = (x) => Math.min(100, Math.max(0, x));
const isObject = (x) => typeof x === 'object' && x !== null && !Array.isArray(x);

// null = nothing usable. { future: true } = written by a newer version of the page: leave it alone.
function parse(raw) {
  try {
    const d = JSON.parse(raw);
    if (!isObject(d) || !isObject(d.stats) || !Number.isFinite(d.at)) return null;
    if (d.v > VERSION) return { future: true };
    const stats = {};
    for (const k in START) stats[k] = Number.isFinite(d.stats[k]) ? clamp(d.stats[k]) : START[k];
    const tips = {}; if (isObject(d.tips)) for (const k of ['ate', 'pet', 'swat']) if (d.tips[k] === true) tips[k] = true;
    return { stats, at: d.at, name: cleanName(d.name), asleep: d.asleep === true, tips, stayUp: typeof d.stayUp === 'string' ? d.stayUp : '' };
  } catch { return null; }
}

// live = false (?t= screenshots): never read the clock or storage.
export function createState({ live, preset }) {
  const stats = { ...START };
  for (const k in START) if (Number.isFinite(preset?.[k])) stats[k] = clamp(preset[k]);
  const pending = { food: 0, joy: 0, energy: 0, clean: 0 }; // changes by the player since the last save
  let last = 0, seen = null, readOnly = false, nameChanged = false, named = DEFAULT_NAME, asleepNow = false;

  const state = {
    stats, live,
    get name() { return named; },
    tips: {},          // which hints are done; saved
    stayUp: '',        // the night on which the player chose to keep the light on; saved
    isNew: true,       // no earlier save was found
    asleep: false,     // asleep at the moment the page opened
    away: null,        // { seconds, asleep } after a long gap; a new object each time
    nightId: null,     // a date string between 21:00 and 06:00, else null. Always null when not live
    lightsWanted: null, // true/false when another tab switched the light; ui.js applies it
    saving: live,      // false when the browser refuses to store anything
    add(key, amount) {
      if (!Number.isFinite(amount)) return;
      const before = stats[key]; stats[key] = clamp(before + amount); pending[key] += stats[key] - before;
    },
    // Pure passage of time; also used for the time away.
    advance(seconds, asleep) {
      if (!(seconds > 0)) return;
      const rates = asleep ? ASLEEP : AWAKE, hours = Math.min(seconds, 30 * 86400) / 3600;
      for (const k in rates) {
        const next = stats[k] + rates[k] * hours;
        stats[k] = rates[k] > 0 ? clamp(next) : Math.max(next, Math.min(stats[k], FLOOR));
      }
    },
    // Called about once a second in live mode: advance by the real clock, then save.
    tick(asleep) {
      if (!live) return;
      const raw = read();
      if (raw !== null && raw !== seen) adopt(raw);          // another tab has saved since we looked
      if (state.lightsWanted !== null) asleep = !state.lightsWanted;
      asleepNow = asleep;
      pass(asleep); save();
    },
    rename(name) { named = cleanName(name); nameChanged = true; if (live) save(); },
  };

  function read() { try { return localStorage.getItem(KEY); } catch { state.saving = false; return null; } }
  function save() {
    if (readOnly) return;
    const raw = JSON.stringify({ v: VERSION, at: last, name: named, asleep: asleepNow, tips: state.tips, stayUp: state.stayUp, stats });
    try { localStorage.setItem(KEY, raw); seen = raw; state.saving = true; nameChanged = false; for (const k in pending) pending[k] = 0; }
    catch { state.saving = false; } // full or blocked: play on without saving
  }
  function adopt(raw) {
    seen = raw;
    const d = parse(raw);
    if (!d) return;                                           // corrupt: our own copy replaces it
    if (d.future) { readOnly = true; state.saving = false; return; }
    for (const k in stats) stats[k] = clamp(d.stats[k] + pending[k]);
    if (!nameChanged) named = d.name;
    Object.assign(state.tips, d.tips); state.stayUp = d.stayUp || state.stayUp;
    if (d.asleep !== asleepNow) state.lightsWanted = !d.asleep;
    last = d.at;
  }
  function pass(asleep) {
    const now = Date.now(), seconds = Math.max(0, (now - last) / 1000); // clock set backwards: no time has passed
    last = now;
    const hour = new Date(now).getHours();
    state.nightId = hour >= 21 || hour < 6 ? new Date(now - 6 * 3600e3).toDateString() : null;
    const slept = asleep ? Math.min(seconds, LONGEST_SLEEP) : 0;
    state.advance(slept, true); state.advance(seconds - slept, false);
    if (seconds > AWAY) state.away = { seconds, asleep };
    return seconds;
  }

  if (live) {
    last = Date.now();
    const raw = read(), d = raw === null ? null : parse(raw); seen = raw;
    if (d?.future) { readOnly = true; state.saving = false; }
    else if (d) {
      Object.assign(stats, d.stats); Object.assign(state.tips, d.tips);
      named = d.name; state.stayUp = d.stayUp; state.isNew = false; last = d.at;
    }
    const asleep = d?.asleep === true, gone = pass(asleep);
    // It wakes by itself after a long sleep, or rested in the daytime.
    asleepNow = state.asleep = asleep && (gone < AWAY || (gone < LONGEST_SLEEP && (state.nightId !== null || stats.energy < 95)));
    globalThis.addEventListener?.('pagehide', () => state.tick(asleepNow));
  }
  return state;
}
