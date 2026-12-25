// From the state of a bike to what its sound needs to know. Kept apart from the sound itself, so both can be tried without a browser.
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
// a gear change cuts every spark, the limiter most of them
const cutOf = b => (b.shiftT > 0 && b.shiftDir > 0 ? 1 : b.limiter ? 0.8 : 0);
let up = 0;
export function params(b, env = {}) {
  const v = b.vx,
    // launch control holds the revs on the grid with the gas wide open; traction control drops some of the sparks, which stutters
    held = v < 4 && b.thr > 0.7 && !b.crashed ? 0.62 : 0,
    cut = cutOf(b) || held || (b.tcCut > 0.12 ? Math.min(0.85, b.tcCut * 1.4) : 0),
    // going down a gear, the gas is stabbed open for a moment to bring the revs up
    blip = b.shiftT > 0.035 && b.shiftDir < 0 && !b.crashed ? 1 : 0,
    tow = clamp((1 - (b.drag ?? 1)) * 3, 0, 1),
    brk = v > 1 && !b.crashed ? b.brk : 0;
  // the rider sits up as the brakes go on, and tucks in again more slowly
  const sit = clamp(brk * 2.2, 0, 1) * clamp(v / 30, 0, 1);
  up += (sit - up) * (sit > up ? 0.12 : 0.04);
  return {
    engine: [b.rpm, b.crashed ? 0.02 : Math.max(b.thr, 0.85 * blip), cut, 380 + v * 21, 1, env.kind || 0, env.face ?? -0.5, blip],
    // in the order of RIDE in ride-core.js
    ride: [
      b.crashed ? b.cv || 0 : v,
      brk,
      brk > 0.05 ? brk / (b.best || 1) : 0,
      b.snatch || 0,
      b.slipF || 0,
      b.slipR || 0,
      b.usedF || 0,
      b.usedR || 0,
      clamp(Math.abs(b.phi || 0), 0, 1.1),
      b.surf || 0,
      env.wet || 0,
      up,
      env.onboard ? 1 : 0,
      b.crashed ? 1 : 0,
      env.steel ? 1 : 0,
      env.rain || 0,
      tow + (env.wash || 0),
      clamp(b.phi || 0, -1.1, 1.1),
      b.crashed ? 0 : b.thr,
      env.mist || 0,
    ],
  };
}
