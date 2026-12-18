// OWNER: builder-4. Names and signatures are FROZEN; numbers and saving are yours. Placeholder: no saving yet.
// Stats run 0 (bad) .. 100 (good): food, joy, energy, clean.
const PER_HOUR = { food: -9, joy: -7, energy: -6, clean: -4 }; // awake

// live = false (?t= screenshots): never read the clock or storage.
export function createState({ live, preset }) {
  const stats = { food: 70, joy: 70, energy: 70, clean: 80, ...preset };
  return {
    stats, name: 'แพนด้าแดง',
    add(key, amount) { stats[key] = Math.min(100, Math.max(0, stats[key] + amount)); },
    // Pure passage of time; also used for the time away.
    advance(seconds, asleep) {
      for (const k in PER_HOUR) this.add(k, (k === 'energy' && asleep ? 35 : PER_HOUR[k]) * seconds / 3600);
    },
    tick(asleep) {},   // called about once a second in live mode: advance by the real clock, then save
    rename(name) { this.name = name; },
  };
}
