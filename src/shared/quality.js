// Picks a quality level from frame times. Level 0 is the best, `count - 1` the cheapest. No rendering here, so it can be tested.
//  - slow for a second: one level down
//  - smooth for `wait` ms: one level up. Every drop doubles the wait, so a level that is too heavy is retried less and less.
//  - nothing got faster all the way down: the frame rate is capped (e.g. a power saving mode), not the machine slow.
//    Go back to where it started and accept that rate.
const FRAME = 1000 / 60, WINDOW = 60, WAIT = 5000, MAX_WAIT = 300000, SLOWEST_CAP = 40;

export function createQuality({ count, start, top = 0 }) {
  let level = start, budget = FRAME, sum = 0, frames = 0, skip = 30, smooth = 0, wait = WAIT, raised = false;
  let before = null; // { level, mean } when the current run of drops began
  function go(next) { level = next; smooth = 0; skip = 20; return true; }
  return {
    get level() { return level; },
    // Best level worth trying: on a low density screen the sharpest levels look the same.
    setTop(value) { top = value; if (level < top) go(top); },
    // Call once per displayed frame with its duration; true when the level changed.
    frame(ms) {
      if (ms > 250) { skip = 30; sum = frames = 0; return false; } // hidden tab or a hiccup
      if (skip > 0) { skip--; return false; }
      sum += ms;
      if (++frames < WINDOW) return false;
      const time = sum, mean = sum / frames; sum = frames = 0;
      if (mean < budget * 0.8) budget = Math.max(FRAME, mean); // the cap is gone
      if (mean > budget * 1.26) {
        smooth = 0;
        if (level < count - 1) {
          before ??= { level, mean }; wait = Math.min(wait * 2, MAX_WAIT); raised = false;
          return go(level + 1);
        }
        if (before && mean > before.mean * 0.9 && mean < SLOWEST_CAP) {
          const back = before.level; before = null; budget = mean; wait = WAIT;
          return go(back);
        }
        return false;
      }
      before = null;
      if (mean > budget * 1.08) { smooth = 0; return false; }
      smooth += time;
      if (level <= top || smooth < wait) return false;
      if (raised) wait = Math.max(WAIT, wait / 2); // the last step up held
      raised = true;
      return go(level - 1);
    },
  };
}
