// The rider brain used by rivals, demo laps and tests: follows the racing line, brakes from a grip-based speed profile.
import { forProfile } from './classes.js';
const { min, max, abs, sin, tan, atan2 } = Math,
  clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export class Pilot {
  constructor(bike, { pace = 1, profile, pacing = null } = {}) {
    this.b = bike;
    this.pace = pace;
    this.offset = 0;
    this.offT = 0;
    this.haste = 0; // in the middle of a move
    this.floor = 0; // the speed it takes, and the share of the grip it may use
    this.most = 1;
    this.vt = 0;
    this.limit = 1e9;
    this.d0 = NaN; // last frame's offset, unknown at first
    this.lost = false;
    this.edge = 0; // how far inside the white line to stay, in metres; 0: ride the line as it is
    this.wob = Math.random() * 100;
    this.out = { steer: 0, thr: 0, brk: 0, lean: 0 };
    this.loose = 0;
    this.pacing = pacing; // with this, pace is a share of the corner speed; without, of the whole profile
    this.prof = profile || bike.t.speedProfile({ mu: 1.5 * bike.a.grip * bike.wet, brake: 1.12, ...forProfile(bike.S) });
  }
  // the speed to be doing at a point of the lap
  look(s) {
    return this.pacing ? this.pacing.at(s, this.pace) : this.b.t.lerp(this.prof, s) * this.pace;
  }
  control(dt) {
    const b = this.b,
      t = b.t,
      v = b.vx,
      o = this.out;
    const go = this.haste ? 5 : 2.6; // metres a second across the road
    this.offT += clamp(this.offset - this.offT, -go * dt, go * dt);
    o.lean = b.lineLean(this.offT, 1, this.haste ? 1.9 : 1.35);
    // nobody drops a wheel on the grass on purpose: look most of a second ahead, and bend the path back before the edge
    if (!this.lost && this.edge && v > 12) {
      const T = 0.7,
        run = v * sin(b.hrel + atan2(b.vy, v)),
        then = b.p.d + run * T + 0.5 * (9.81 * tan(o.lean) - v * v * t.lerp(t.k, b.p.s + v * T * 0.5)) * T * T,
        over = abs(then) - t.hw + this.edge;
      if (over > 0) o.lean = clamp(o.lean - (then < 0 ? -1 : 1) * min(0.3, over * 0.16), -1.08, 1.08);
    }
    const err = b.p.d - (t.lerp(t.off, b.p.s) + this.offT);
    const s = b.p.s + v * 0.1 + 1;
    let vt = this.look(s);
    vt *= 1 - clamp((abs(err) - 1.2) * 0.03, 0, 0.15);
    if (this.floor > vt) vt = min(this.floor, max(vt, this.pacing ? this.pacing.at(s, this.most) : vt)); // out-braking somebody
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
    const a = this.lost ? 0 : (this.look(s + 6) ** 2 - this.look(s - 3) ** 2) / 18,
      D = (0.59 * b.S.cda * v * v) / b.S.m;
    const want = a + e * 2.2 + D;
    if (want > 0) {
      const leanRoom = 1 - 0.35 * clamp((abs(b.phi) - 0.45) / 0.5, 0, 1);
      o.thr = clamp(((want * b.S.m * max(v, 14)) / (0.967 * b.S.power) + 0.05 + clamp(e / 4, 0, 0.7)) * leanRoom, 0, 1);
      o.brk = 0;
      // some like to open the gas early and steer with the rear
      if (this.loose && abs(b.phi) > 0.35 && abs(b.phi) < 0.85 && v > 18) o.thr = min(1, o.thr * (1 + this.loose));
    } else {
      o.thr = 0;
      o.brk = clamp(-want / 9.81 / 1.35, 0, min(1, b.best * 1.02));
    }
    if (b.a.greed) o.thr = min(o.thr, b.gasMax);
    return o;
  }
}
