// A demonstration: an expert rides a lesson or a challenge while the gauges show what the thumbs are doing.
import { Pilot } from './pilot.js';
const { min, max, abs } = Math,
  clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export class Show {
  constructor(race) {
    this.race = race;
    this.b = race.me.b;
    const d = (this.d = race.dare);
    this.pilot = new Pilot(this.b, {
      profile: race.refLap,
      pace: { lean: 0.86, drive: 0.96, link: 0.86, trail: 0.88, slide: 0.75 }[d.lesson] || (d.id === 'maze' ? 0.92 : 0.95),
    });
    this.steer = this.gas = 0;
    this.out = { steer: 0, thr: 0, brk: 0 };
  }
  ride(dt) {
    const { b, d, out } = this,
      st = this.race.stretch,
      s = st.s ?? st.base,
      L = d.lesson,
      c = this.pilot.control(dt);
    let thr = c.thr,
      brk = c.brk;
    if (L === 'brake') {
      thr = st.t === null ? 1 : 0;
      brk = 1 - thr;
    } else if (L === 'trail' && s > 560 && s < 730 && abs(b.phi) < 0.95 && brk < 0.3) {
      brk = max(brk, 0.3 * (1 - abs(b.phi) / 1.1));
      thr = 0;
    } else if (L === 'slide' && s > 4470 && s < 4760) {
      // add gas until the rear steps out, hold it, and let it go bit by bit when there are metres enough
      brk = 0;
      if (st.x > st.marks[2] * 1.05) this.gas = max(0.05, this.gas - 0.8 * dt);
      else
        this.gas += (clamp(0.45 - (abs(b.vy) / b.vx - 0.1) * 3 - (b.usedR - 1.4) * 0.25, 0.06, 1) - this.gas) * min(1, dt * 12);
      thr = this.gas;
    } else this.gas = thr;
    out.steer = clamp(b.lineLean() / (b.most || 1), -1, 1);
    // everything but the slide is ridden like a rival rides: by the lean itself
    out.lean = L === 'slide' || L === 'trail' ? undefined : c.lean;
    out.thr = thr;
    out.brk = min(brk, b.best) / (b.a.deep || 1);
    return out;
  }
}
