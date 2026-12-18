// LEAD-OWNED. Read-only for builders: ask on the board if a value must change.
// Units: 1 unit = 1 m. Y up. Head faces +Z, tail points to -Z, wings along +/-X.
// The manta stays near the origin; the water flows past it towards -Z.
export const HALF_SPAN = 3.0;      // centre to wing tip
export const SEAM_U = 0.26;        // |x| / HALF_SPAN where body ends and wing begins
export const CHORD_SEGMENTS = 64;  // v segments on BOTH sides of the seam (must match)
export const SWIM_SPEED = 0.9;     // water flow, units/s towards -Z
export const FIXED_DT = 1 / 60;    // update() always receives this step

export const COLORS = {
  deep: 0x020b1c, water: 0x06304f, sun: 0x9fe8ff,
  shell: 0x2fa8d8, rim: 0x8ff6ff, core: 0xff7ad9, accent: 0x9a7bff,
};

// Transparent draw order, back to front.
export const ORDER = {
  background: 0, particlesFar: 1, core: 2, tentacles: 3, tail: 3,
  shellBack: 4, shellFront: 5, particlesNear: 6,
};
