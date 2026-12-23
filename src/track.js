// Track runtime: turns the compact track data into typed arrays and answers "where am I, what is under me".
// Convention: ground plane is (x,z), y is up. Tangent t=(cos h, sin h), right-hand normal r=(-sin h, cos h). Right-positive everywhere.
export const SURF = { ROAD: 0, KERB: 1, RUNOFF: 2, GRASS: 3, GRAVEL: 4 };
const G = 9.81;
// how bumpy the tarmac is: some circuits stand on soft ground or carry heavy traffic, others were laid last year
const ROUGH = {
  cota: 1.6,
  interlagos: 1.45,
  rio: 1.4,
  zandvoort: 1.15,
  watkinsglen: 1.2,
  montreal: 1.2,
  sepang: 1.1,
  silverstone: 0.95,
  estoril: 1,
  kyalami: 0.9,
  spa: 0.7,
  mugello: 0.6,
  ricard: 0.4,
  lusail: 0.45,
  spielberg: 0.55,
  portimao: 0.7,
};
export class Track {
  constructor(d) {
    this.data = d;
    this.id = d.id;
    this.rough = ROUGH[d.id] ?? 0.75;
    this.name = d.name;
    this.n = d.n;
    this.len = d.len;
    this.ds = d.len / d.n;
    this.hw = d.w / 2;
    const f = (a, m) => {
      const o = new Float32Array(d.n);
      for (let i = 0; i < d.n; i++) o[i] = a[i] * m;
      return o;
    };
    this.x = f(d.x, 0.01);
    this.z = f(d.z, 0.01);
    this.y = f(d.y, 0.01);
    this.bank = f(d.bank, 0.001);
    this.k = f(d.k, 1e-5);
    this.off = f(d.off, 0.01);
    this.kl = f(d.kl, 1e-5);
    this.rl = f(d.rl, 0.1);
    this.rr = f(d.rr, 0.1);
    this.tl = f(d.tl, 0.1);
    this.tr = f(d.tr, 0.1);
    this.over = d.over || null; // the lap crosses itself: distance below, distance on the bridge
    this.kb = Uint8Array.from(d.kb);
    const n = d.n;
    this.tx = new Float32Array(n);
    this.tz = new Float32Array(n);
    this.slope = new Float32Array(n);
    this.kv = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = (i + n - 1) % n,
        b = (i + 1) % n;
      let dx = this.x[b] - this.x[a],
        dz = this.z[b] - this.z[a];
      const l = Math.hypot(dx, dz);
      this.tx[i] = dx / l;
      this.tz[i] = dz / l;
      this.slope[i] = (this.y[b] - this.y[a]) / (2 * this.ds);
    }
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let j = -4; j <= 4; j++) s += (this.slope[(i + j + 1 + n) % n] - this.slope[(i + j - 1 + n) % n]) / (2 * this.ds);
      this.kv[i] = s / 9;
    }
    this.gravel = !['texas', 'desertnight', 'laurentian', 'castellet'].includes(d.theme);
    this._o = {};
  }
  wrap(s) {
    s %= this.len;
    return s < 0 ? s + this.len : s;
  }
  lerp(a, s) {
    const u = this.wrap(s) / this.ds,
      i = Math.floor(u) % this.n,
      f = u - Math.floor(u),
      j = (i + 1) % this.n;
    return a[i] + (a[j] - a[i]) * f;
  }
  // position at (s,d); writes into out {x,y,z,tx,tz}
  at(s, d, out = {}) {
    const u = this.wrap(s) / this.ds,
      i = Math.floor(u) % this.n,
      f = u - Math.floor(u),
      j = (i + 1) % this.n;
    let tx = this.tx[i] + (this.tx[j] - this.tx[i]) * f,
      tz = this.tz[i] + (this.tz[j] - this.tz[i]) * f;
    const l = Math.hypot(tx, tz);
    tx /= l;
    tz /= l;
    out.x = this.x[i] + (this.x[j] - this.x[i]) * f - tz * d;
    out.z = this.z[i] + (this.z[j] - this.z[i]) * f + tx * d;
    out.tx = tx;
    out.tz = tz;
    out.y = this.heightAt(s, d);
    return out;
  }
  // project world point to track coordinates, searching near a hint index (hint<0: global)
  project(x, z, hint, out = {}) {
    const n = this.n;
    let bi = 0,
      bd = 1e18;
    if (hint < 0) {
      for (let i = 0; i < n; i++) {
        const a = x - this.x[i],
          b = z - this.z[i],
          q = a * a + b * b;
        if (q < bd) {
          bd = q;
          bi = i;
        }
      }
    } else
      for (let m = -8; m <= 12; m++) {
        const i = (hint + m + n) % n,
          a = x - this.x[i],
          b = z - this.z[i],
          q = a * a + b * b;
        if (q < bd) {
          bd = q;
          bi = i;
        }
      }
    // refine between nodes using the interpolated frame
    const al = (x - this.x[bi]) * this.tx[bi] + (z - this.z[bi]) * this.tz[bi];
    let i = bi,
      f = al / (this.ds * (1 - this.k[bi] * this.side(bi, x, z)));
    if (f < 0) {
      i = (bi + n - 1) % n;
      f += 1;
    }
    f = Math.max(0, Math.min(1, f));
    const j = (i + 1) % n;
    let tx = this.tx[i] + (this.tx[j] - this.tx[i]) * f,
      tz = this.tz[i] + (this.tz[j] - this.tz[i]) * f;
    const l = Math.hypot(tx, tz);
    tx /= l;
    tz /= l;
    const px = this.x[i] + (this.x[j] - this.x[i]) * f,
      pz = this.z[i] + (this.z[j] - this.z[i]) * f;
    out.i = i;
    out.f = f;
    out.s = (i + f) * this.ds;
    out.d = -(x - px) * tz + (z - pz) * tx;
    out.tx = tx;
    out.tz = tz;
    return out;
  }
  side(i, x, z) {
    const d = -(x - this.x[i]) * this.tz[i] + (z - this.z[i]) * this.tx[i];
    const k = this.k[i];
    return k * d > 0.8 ? 0.8 / k : d;
  }
  hasKerb(s, side) {
    const i = Math.round(this.wrap(s) / this.ds) % this.n;
    return (this.kb[i] & (side < 0 ? 1 : 2)) !== 0;
  }
  runoff(s, side) {
    return this.lerp(side < 0 ? this.rl : this.rr, s);
  }
  // kerb profile: gentle rise then falls away behind
  static kerbH(e) {
    return e < 0 || e > 1.3 ? 0 : e < 1.0 ? 0.055 * Math.sin(e * 1.57) : (0.055 * (1.3 - e)) / 0.3;
  }
  heightAt(s, d) {
    const y = this.lerp(this.y, s),
      b = this.lerp(this.bank, s),
      a = Math.abs(d),
      hw = this.hw;
    if (a <= hw) return y - b * d;
    const e = a - hw,
      sg = d < 0 ? -1 : 1;
    let h = y - b * sg * hw - b * sg * Math.min(e, 14) * 0.55 - 0.018 * Math.max(0, e - 1.2);
    if (this.hasKerb(s, d)) h += Track.kerbH(e);
    return h;
  }
  surfaceAt(s, d) {
    const e = Math.abs(d) - this.hw;
    if (e <= 0) return SURF.ROAD;
    if (e < 1.3 && this.hasKerb(s, d)) return SURF.KERB;
    const tr = this.lerp(d < 0 ? this.tl : this.tr, s),
      ro = this.runoff(s, d);
    if (tr > 0.5) {
      if (!this.gravel) return e < ro - 5 ? SURF.RUNOFF : SURF.GRASS;
      if (e < 3.2) return SURF.RUNOFF;
      return e < 6 ? SURF.GRASS : e < ro - 2 ? SURF.GRAVEL : SURF.GRASS;
    }
    return e < 0.6 ? SURF.ROAD : SURF.GRASS;
  }
  // forward/backward pass: reference speed along the racing line for a given grip level
  speedProfile({ mu = 1.5, brake = 1.12, power = 200e3, m = 245, cda = 0.33 } = {}) {
    const n = this.n,
      ds = this.ds,
      v = new Float32Array(n),
      D = (0.5 * 1.18 * cda) / m;
    for (let i = 0; i < n; i++) {
      const den = Math.abs(this.kl[i]) - mu * this.kv[i];
      v[i] = Math.min(99, den > 1e-5 ? Math.sqrt((mu * G) / den) : 200);
    }
    const room = (i, u) => {
      const g = Math.max(2, G + u * u * this.kv[i]);
      const q = Math.min(1, (u * u * Math.abs(this.kl[i])) / (mu * g));
      return [g, Math.sqrt(1 - q * q)];
    };
    for (let l = 0; l < 2; l++) {
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n,
          u = v[i],
          [g, r] = room(i, u);
        const a = Math.min(power / m / Math.max(u, 12), 0.98 * g, 0.9 * mu * g * r) - D * u * u - G * this.slope[i];
        v[j] = Math.min(v[j], Math.sqrt(Math.max(25, u * u + 2 * a * ds)));
      }
      for (let i = n - 1; i >= 0; i--) {
        const j = (i + 1) % n,
          u = v[j],
          [g, r] = room(j, u);
        const a = brake * g * (0.12 + 0.88 * r) + D * u * u + G * this.slope[i];
        v[i] = Math.min(v[i], Math.sqrt(u * u + 2 * Math.max(a, 0.5) * ds));
      }
    }
    let t = 0;
    for (let i = 0; i < n; i++) t += ds / v[i];
    v.lap = t;
    return v;
  }
}
