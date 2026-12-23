// Time trial coach: compares each lap with the reference, corner by corner, and points at the one place with the most to gain.
export class Coach {
  constructor(race) {
    const n = race.track.n;
    this.r = race;
    this.v = new Float32Array(n);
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
    }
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
