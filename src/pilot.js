// The rider brain used by rivals, demo laps and tests: follows the racing line, brakes from a grip-based speed profile.
import { forProfile } from './classes.js';
const { min, max, abs } = Math,
  clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export class Pilot {
  constructor(bike, { pace = 1, profile } = {}) {
    this.b = bike;
    this.pace = pace;
    this.offset = 0;
    this.offT = 0;
    this.vt = 0;
    this.limit = 1e9;
    this.d0 = NaN; // last frame's offset, unknown at first
    this.lost = false;
    this.wob = Math.random() * 100;
    this.out = { steer: 0, thr: 0, brk: 0, lean: 0 };
    this.prof = profile || bike.t.speedProfile({ mu: 1.5 * bike.a.grip * bike.wet, brake: 1.12, ...forProfile(bike.S) });
  }
  control(dt) {
    const b = this.b,
      t = b.t,
      v = b.vx,
      o = this.out;
    this.offT += clamp(this.offset - this.offT, -2.6 * dt, 2.6 * dt);
    o.lean = b.lineLean(this.offT);
    const err = b.p.d - (t.lerp(t.off, b.p.s) + this.offT);
    const s = b.p.s + v * 0.1 + 1;
    let vt = t.lerp(this.prof, s) * this.pace;
    vt *= 1 - clamp((abs(err) - 1.2) * 0.03, 0, 0.15);
    vt = min(vt, this.limit);
    // after running wide: slow right down on the grass or gravel, then rejoin gently instead of charging across the road
    const lat = (b.p.d - (this.d0 === this.d0 ? this.d0 : b.p.d)) / max(dt, 0.001);
    this.d0 = b.p.d;
    if (b.surf >= 3 && abs(b.p.d) > t.hw + 2.5) this.lost = true;
    else if ((this.lost && abs(err) < 2 && abs(lat) < 3) || b.crashed) this.lost = false;
    if (this.lost) vt = min(vt, abs(b.p.d) > t.hw ? 17 : 26);
    this.vt = vt;
    const e = vt - v;
    // feed-forward from the profile slope + error feedback
    const a = this.lost ? 0 : ((t.lerp(this.prof, s + 6) ** 2 - t.lerp(this.prof, s - 3) ** 2) / 18) * this.pace * this.pace,
      D = (0.59 * b.S.cda * v * v) / b.S.m;
    const want = a + e * 2.2 + D;
    if (want > 0) {
      o.thr = clamp((want * b.S.m * max(v, 14)) / (0.967 * b.S.power) + 0.05 + (e > 2 ? 1 : 0), 0, 1);
      o.brk = 0;
    } else {
      o.thr = 0;
      o.brk = clamp(-want / 9.81 / 1.35, 0, 1);
    }
    return o;
  }
}
