// Time trial coach: compares each lap with the reference, corner by corner, and points at the one place with the most to gain.
import { cornerAt } from './corners.js';
import { loadGhost, ghostKey } from './store.js';
import { spread } from './laps.js';
export class Coach {
  constructor(race) {
    const n = race.track.n;
    this.r = race;
    this.v = new Float32Array(n);
    this.turns = this.windows();
    this.gone = 0; // samples ridden without a fall or a trip off the road
    this.last = -1;
    this.tip = null;
    this.said = true;
  }
  // called every frame while riding
  tick() {
    const r = this.r,
      b = r.me.b,
      n = r.track.n,
      i = b.i;
    if (b.crashed) {
      this.bad = true;
      this.gone = 0;
      return null;
    }
    if (this.last < 0) {
      this.last = i;
      return null;
    }
    let k = this.last,
      c = 0;
    while (k !== i && c++ < 40) {
      k = (k + 1) % n;
      this.v[k] = Math.max(3, b.vx);
      this.gone++;
    }
    if (Math.abs(b.p.d) > r.track.hw + 1) this.gone = 0;
    this.last = i;
    if (this.tip && !this.said) {
      const d = r.track.wrap(this.tip.from - b.p.s);
      if (d < b.vx * 2.6 && d > 5) {
        this.said = true;
        return this.tip.text;
      }
    }
    return null;
  }
  // the stretch of road that belongs to each corner; neighbours that share a name count as one
  windows() {
    const t = this.r.track,
      C = t.data.corners,
      at = s => Math.round(t.wrap(s) / t.ds) % t.n,
      lap = loadGhost(ghostKey(t.id, this.r.level, this.r.wet, this.r.spec.id)),
      old = lap && spread(t, lap).v,
      out = [];
    let i = 0;
    while (i < C.length) {
      let j = i;
      const name = cornerAt(t, C[i].s, 10, 10);
      while (name && j < C.length - 1 && cornerAt(t, C[j + 1].s, 10, 10) === name) j++;
      const p = C[(i - 1 + C.length) % C.length],
        x = C[(j + 1) % C.length],
        a = at(C[i].a - Math.min(110, t.wrap(C[i].a - p.b) * 0.7)),
        b = at(C[j].b + Math.min(70, t.wrap(x.a - C[j].b) * 0.3)),
        m = (b - a + t.n) % t.n;
      if (m * t.ds > 90)
        out.push({
          name: name ? name[0].toUpperCase() + name.slice(1) : `Turn ${i + 1}`,
          a,
          b,
          m,
          best: old ? this.through(old, a, m) : null,
        });
      i = j + 1;
    }
    return out;
  }
  through(v, a, m) {
    let T = 0;
    for (let j = 0; j < m; j++) T += this.r.track.ds / Math.max(3, v[(a + j) % this.r.track.n]);
    return T;
  }
  // just left a corner: how it compares with the best time through it
  turn() {
    const n = this.r.track.n;
    for (const w of this.turns) {
      const past = (this.last - w.b + n) % n;
      if (past < 6 && !w.told && this.gone > w.m + 6) {
        w.told = true;
        const T = this.through(this.v, w.a, w.m),
          d = w.best && T - w.best;
        if (!w.best || T < w.best) w.best = T;
        return d ? [w.name, d] : null;
      }
      if (past > 20) w.told = false;
    }
    return null;
  }
  lap(time) {
    const r = this.r,
      t = r.track,
      n = t.n,
      ref = r.refLap,
      was = this.bad;
    this.bad = false;
    this.tip = null;
    if (was) return null;
    let T = 0;
    for (let i = 0; i < n; i++) T += t.ds / Math.max(8, ref[i]);
    const k = time / T,
      C = t.data.corners,
      helped = r.me.b.a.brake;
    let best = null;
    C.forEach((c, q) => {
      const p = C[(q - 1 + C.length) % C.length],
        x = C[(q + 1) % C.length],
        pre = Math.min(150, t.wrap(c.a - p.b) * 0.7),
        post = Math.min(110, t.wrap(x.a - c.b) * 0.6),
        len = t.wrap(c.b - c.a) + pre + post,
        m = Math.round(len / t.ds),
        i0 = Math.round(t.wrap(c.a - pre) / t.ds) % n;
      if (m < 6 || m > n / 3) return;
      let lo = 0,
        vm = 1e9;
      for (let j = 0; j < m; j++) {
        const w = ref[(i0 + j) % n];
        if (w < vm) {
          vm = w;
          lo = j;
        }
      }
      if (vm > 72) return;
      const part = [0, 0, 0],
        h = 22 / t.ds;
      for (let j = 0; j < m; j++) {
        const i = (i0 + j) % n;
        part[j < lo - h ? 0 : j <= lo + h ? 1 : 2] += t.ds / this.v[i] - (t.ds / Math.max(8, ref[i])) * k;
      }
      if (helped) part[0] = 0;
      const loss = part[0] + part[1] + part[2],
        w = part.indexOf(Math.max(...part));
      if (loss > 0.12 && (!best || loss > best.loss))
        best = {
          loss,
          s: c.s,
          from: t.wrap(c.a - pre),
          text: ['Brake later here', 'Carry more speed here', 'Get on the gas sooner here'][w],
        };
    });
    this.tip = best;
    this.said = false;
    return best;
  }
}
