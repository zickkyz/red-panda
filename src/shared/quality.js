// Picks a quality level from frame times. Level 0 is the best, `count - 1` the cheapest. No rendering here, so it can be tested.
//  - slow, or more than 1 frame in 10 late: one level down
//  - smooth for `wait` ms: one level up, on trial. If that stutters it goes back within half a second, and the next try
//    comes after a minute, then two, ... so a level that is too heavy is hardly ever seen.
//  - nothing got better all the way down: the frame rate is capped (e.g. a power saving mode) or something else is
//    in the way, not the picture. Go back to where it started and accept that rate.
const FRAME = 1000 / 60, WINDOW = 60, TRIAL = 20, WAIT = 5000, FAILED_WAIT = 60000, MAX_WAIT = 300000, SLOWEST_CAP = 40;

export function createQuality({ count, start, top = 0 }) {
  let level = start, budget = FRAME, allowed = 0.1, sum = 0, frames = 0, late = 0, skip = 30, smooth = 0, wait = WAIT, trial = 0;
  let before = null; // { level, mean, missed } when the current run of drops began
  const clear = () => { sum = frames = late = 0; };
  function go(next, pause = 20) { level = next; smooth = 0; skip = pause; clear(); return true; }
  return {
    get level() { return level; },
    // Best level worth trying: on a low density screen the sharpest level looks the same.
    setTop(value) { top = value; if (level < top) go(top); },
    // Call once per displayed frame with its duration; true when the level changed.
    frame(ms) {
      if (ms > 250) { skip = 30; clear(); return false; } // hidden tab or a hiccup
      if (skip > 0) { skip--; return false; }
      sum += ms; if (ms > budget * 1.5) late++;
      if (++frames < (trial ? TRIAL : WINDOW)) return false;
      const time = sum, mean = sum / frames, missed = late / frames; clear();
      if (mean < budget * 0.8) { budget = Math.max(FRAME, mean); allowed = 0.1; } // the cap is gone
      if (mean > budget * 1.26 || missed > allowed) {
        smooth = 0;
        if (level < count - 1) {
          // only a level on trial is to blame for its own stutter; other drops may recover sooner
          wait = Math.min(Math.max(wait * 2, trial ? FAILED_WAIT : 0), MAX_WAIT);
          if (!trial) before ??= { level, mean, missed };
          trial = 0;
          return go(level + 1);
        }
        if (before && mean > before.mean * 0.9 && mean < SLOWEST_CAP) {
          const back = before.level; before = null; wait = FAILED_WAIT;
          if (mean > budget * 1.26) budget = mean; else allowed = Math.min(1, missed * 1.5);
          return go(back);
        }
        return false;
      }
      before = null;
      if (trial && --trial === 0) wait = Math.max(WAIT, wait / 2); // the step up held
      if (mean > budget * 1.08 || missed > allowed / 2) { smooth = 0; return false; }
      smooth += time;
      if (level <= top || smooth < wait || trial) return false;
      trial = 9; // windows, about 3 s
      return go(level - 1, 4);
    },
  };
}
