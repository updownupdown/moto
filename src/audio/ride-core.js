// Everything you hear from a motorcycle that isn't its engine: brakes, tyres, wind, road, kerbs, gravel. Each is made the way it comes about:
// pads dragging over a disc that turns more and more slowly, rubber that sticks and lets go, air tearing at a rider who has just sat up.
const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const ease = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
// a resonance: `run` returns the band around f, at full height whatever the width; `lo` holds what lies below
class Band {
  constructor(sr, f, q) {
    this.sr = sr;
    this.a = this.b = this.lo = 0;
    this.tune(f, q);
  }
  tune(f, q = this.q) {
    this.q = q;
    const g = Math.tan((Math.PI * Math.min(f, this.sr * 0.42)) / this.sr),
      k = 1 / q;
    this.k = k;
    this.c1 = 1 / (1 + g * (g + k));
    this.c2 = g * this.c1;
    this.c3 = g * this.c2;
  }
  run(x) {
    const v3 = x - this.b,
      v1 = this.c1 * this.a + this.c2 * v3,
      v2 = this.b + this.c2 * this.a + this.c3 * v3;
    this.a = 2 * v1 - this.a;
    this.b = 2 * v2 - this.b;
    this.lo = v2;
    return v1 * this.k;
  }
}
// Rubber on tarmac: it stretches, lets go, and grabs again. No two grabs are the same length, which is what keeps it from sounding like a horn.
class Rubber {
  constructor(sr, rnd) {
    this.sr = sr;
    this.rnd = rnd;
    this.ph = this.jit = this.burst = 0;
    this.amp = 1;
  }
  run(f, rough) {
    this.ph += (f * (1 + this.jit)) / this.sr;
    if (this.ph >= 1) {
      this.ph -= 1;
      this.jit = this.jit * 0.45 + this.rnd() * rough;
      this.amp = 0.8 + 0.5 * this.rnd() * rough * 3;
      this.burst = 1;
    }
    this.burst *= 0.985;
    const p = this.ph;
    return this.amp * (p < 0.82 ? p * 2.44 - 1 : 1 - (p - 0.82) * 11.1) + this.burst * this.rnd() * 0.7;
  }
}
// what each message holds, in this order
export const RIDE = 'v brk lim snatch slipF slipR usedF usedR lean surf wet up onboard fall steel rain gust'.split(' ');
export class RideCore {
  constructor(sr) {
    this.sr = sr;
    this.t = {}; // where each value is going
    this.p = {}; // where it is now
    for (const k of RIDE) this.t[k] = this.p[k] = 0;
    this.s = (Math.random() * 1e9) | 1;
    this.rnd = () => {
      let s = this.s;
      s ^= s << 13;
      s ^= s >>> 17;
      s ^= s << 5;
      this.s = s;
      return s / 2147483648;
    };
    const B = (f, q) => new Band(sr, f, q);
    // brake discs: carbon is dull and broad, steel rings
    this.carbon = [B(640, 2.2), B(1500, 2.6), B(3100, 2.2)];
    this.metal = [B(1180, 14), B(2460, 18), B(4350, 16)];
    this.howl = [B(700, 7), B(1400, 7)];
    this.pad = B(5200, 0.8);
    this.slur = 0;
    this.turn = 0; // how far round the front wheel is
    // tyres
    this.front = new Rubber(sr, this.rnd);
    this.rear = new Rubber(sr, this.rnd);
    this.fb = [B(410, 1.8), B(980, 2.6), B(2050, 2.4)];
    this.rb = [B(230, 1.8), B(640, 2.4), B(1500, 2.2)];
    this.grain = B(520, 0.9);
    this.hop = 0;
    this.hopA = 0;
    this.skip = 0;
    // air, one set for each ear
    this.air = [0, 1].map(() => ({ low: B(95, 0.7), mid: B(480, 0.6), top: B(2600, 0.5), n: 0 }));
    this.gst = [0, 0, 0];
    this.flap = 0;
    // road, kerbs, gravel, bodywork
    this.road = [B(820, 0.8), B(900, 0.8)];
    this.thud = B(105, 3.5);
    this.rattle = [B(620, 5), B(1340, 6)];
    this.ridge = this.blow = this.push = 0;
    this.blowK = Math.exp(-1 / (sr * 0.0028));
    this.blowA = 1 - Math.exp(-1 / (sr * 0.0007));
    this.stone = [B(1500, 2.2), B(3300, 2.5)];
    this.grass = B(900, 0.5);
    this.body = [B(870, 4), B(2140, 7), B(3720, 9)];
    this.spray = B(4200, 0.5);
    this.tap = [B(1500, 1.6), B(3300, 1.4)];
    this.pat = this.patS = 0;
    this.patK = Math.exp(-1 / (sr * 0.0022));
    this.patA = 1 - Math.exp(-1 / (sr * 0.0006));
    this.knock = this.clack = 0;
    this.was = 0;
  }
  // a gear going in: the dogs meet with a click you hear through the frame
  shift() {
    this.clack = 1;
  }
  slow(n) {
    const p = this.p,
      t = this.t,
      e = 1 - Math.exp(-n / (this.sr * 0.018));
    for (const k of RIDE) p[k] += (t[k] - p[k]) * (k === 'surf' ? 1 : e);
    const { v } = p,
      rnd = this.rnd,
      q = clamp(p.brk, 0, 1.15),
      rot = v / 1.9; // turns a second
    // pads touch the disc
    if (t.brk > 0.06 && this.was <= 0.06 && v > 8) this.knock = 1;
    this.was = t.brk;
    // --- brakes. The disc's holes pass the pads: a howl that falls as you slow, all the way into the corner
    const hf = clamp(rot * 24, 60, 1400);
    this.hf = hf;
    this.howl[0].tune(hf, 6);
    this.howl[1].tune(hf * 2.02, 7);
    const work = q * Math.sqrt(clamp(v / 60, 0, 1.3)) * ease(2, 9, v);
    this.gDisc = work ** 0.5 * (0.7 + 0.3 * q);
    this.gHowl = work * ease(0.05, 0.6, q);
    this.gHiss = work ** 0.5 * (0.7 + 0.5 * p.steel);
    // low down it stops hissing and starts to groan
    this.gGroan = q * ease(24, 9, v) * ease(3, 6, v);
    // --- front tyre: a torn growl under load, a howl near the limit, chatter when it skips
    const road = p.surf < 2.5 && p.fall < 0.5 ? 1 : 0,
      dry = 1 - 0.72 * p.wet,
      roll = ease(2, 9, v) * road;
    this.gGrowl =
      roll *
      dry *
      clamp(q * 0.9 + (p.lean / 1.05) ** 1.6 * (0.5 + 0.9 * Math.min(1, Math.max(p.usedF, p.usedR)) ** 2), 0, 1) *
      (0.6 + 0.4 * Math.min(1, v / 60)); // the tyres are heard all through a corner, the more of their grip it takes
    const edge = Math.max(ease(0.72, 1.06, p.lim) * 0.6, ease(0.9, 1.35, p.usedF)),
      slip = clamp(Math.max(p.slipF * 4, (p.snatch - 0.12) * 1.1), 0, 1);
    // and long before that, a hum as the last of the grip is used in a lean
    const hum = ease(0.72, 1, Math.max(p.usedF, p.usedR)) * ease(0.35, 0.8, p.lean) * 0.5;
    this.gFront = roll * dry * clamp(edge * 0.55 + slip + hum, 0, 1);
    this.fFront = (330 + 190 * edge + 240 * slip + v * 1.1) * (1 - 0.15 * p.wet);
    this.skip = slip;
    // --- rear tyre: skips on the brakes, moans in a slide, screams when it spins
    const drag = clamp((-p.slipR - 0.035) * 7, 0, 1) * ease(0.05, 0.2, q + 0.05),
      spin = clamp(p.slipR * 3.2 - 0.12, 0, 1),
      side = clamp((p.usedR - 0.93) * 0.95, 0, 1);
    this.gHop = roll * dry * drag;
    this.hopF = 11 + 7 * drag + v * 0.05;
    this.gRear = roll * dry * clamp(Math.max(spin, side) + drag * 0.35, 0, 1);
    this.fRear = 165 + 210 * spin + 70 * side + v * 0.7;
    this.gSmoke = roll * clamp(Math.max(spin, side - 0.2, slip) * 0.8, 0, 1);
    // --- air. Sitting up on the brakes puts your chest in the wind, and it comes in lumps
    const w = clamp(v / 95, 0, 1.05);
    for (let i = 0; i < 3; i++) this.gst[i] += (rnd() - this.gst[i]) * [0.02, 0.07, 0.2][i];
    const g = clamp(1 + (this.gst[0] * 4.5 + this.gst[1] * 2.6 + this.gst[2] * 1.2) * (0.35 + 0.65 * p.up + p.gust), 0.15, 2.4),
      near = 1 + 0.7 * p.onboard;
    this.gLow = w * w * (0.45 + 0.75 * p.up + p.gust) * g * near;
    this.gMid = w * w * (0.85 + 0.25 * p.up) * (0.55 + 0.45 * g) * near;
    this.gTop = w * w * w * (0.42 + 0.12 * p.up) * near;
    for (const a of this.air) {
      a.mid.tune(300 + 620 * w * (0.85 + 0.15 * g));
      a.low.tune(70 + 60 * w);
    }
    this.gRoad = roll * (0.13 * w + 0.03) * (1 + 0.9 * p.wet);
    this.gSpray = roll * p.wet * w * 0.6 + p.rain * 0.05;
    this.drops = p.rain * (0.35 + 0.65 * p.onboard);
    const s = t.surf | 0;
    this.kerb = s === 1 && v > 3 && !(t.fall > 0.5) ? 1 : 0;
    this.stones = s === 4 ? clamp(v / 22, 0, 1) : 0;
    this.turf = s === 3 ? clamp(v / 25, 0, 1) : 0;
    this.gFall = p.fall > 0.5 ? clamp(v / 30, 0, 1) : 0;
  }
  render(L, R, n) {
    const { sr, rnd, p } = this;
    for (let i = 0; i < n; i++) {
      if ((i & 31) === 0) this.slow(Math.min(32, n - i));
      const nz = rnd(),
        n2 = rnd();
      let mid = 0, // both ears
        low = 0,
        sideways = 0;
      // --- brakes
      this.turn += p.v / 1.9 / sr;
      this.turn -= this.turn | 0;
      const a = this.turn * TAU;
      if (this.gDisc > 0.001 || this.knock > 0.01) {
        // no disc is perfectly flat, so the pads bear harder once and twice a turn
        const wave = 1 + 0.3 * Math.sin(a) + 0.18 * Math.sin(2 * a + 1),
          // the pads grab and let go a little early or late each time, so this is a rough howl and not a whistle
          sl = (this.slur += nz * 0.3 - this.slur * 0.0016),
          holes = Math.sin(a * 24 + sl),
          bite = nz * (0.55 + 0.75 * Math.max(0, holes)) * wave,
          C = this.carbon,
          M = this.metal,
          st = p.steel;
        let d = (C[0].run(bite) * 0.9 + C[1].run(bite) * 0.8 + C[2].run(bite) * 0.5) * (1 - 0.45 * st);
        if (st > 0.01) d += (M[0].run(bite) * 0.7 + M[1].run(bite) * 0.8 + M[2].run(bite) * 0.5) * st;
        const h = (holes + 0.35 * Math.sin(a * 48 + 0.6 + sl * 1.7)) * (0.35 + 0.5 * wave) + nz * 1.8,
          hw = this.howl[0].run(h) + this.howl[1].run(h) * 0.55;
        mid += d * this.gDisc * 0.4 + hw * this.gHowl * 0.4 + this.pad.run(bite) * this.gHiss * 0.08;
        if (this.gGroan > 0.001) mid += Math.tanh(this.carbon[0].lo * 3 + Math.sin(a * 7) * 0.6) * this.gGroan * 0.2;
        this.knock *= 0.9965;
        mid += this.knock * (nz * 0.12 + 0.2 * Math.sin(this.knock * 40));
      }
      // --- front tyre
      if (this.gGrowl > 0.001) {
        const tear = this.grain.run(nz) * (0.7 + 1.5 * Math.abs(this.rb[0].a)); // rough, never steady
        mid += (tear * 0.25 + this.fb[2].run(n2) * 0.05) * this.gGrowl; // and the hiss of rubber peeling off stone
        low += this.grain.lo * this.gGrowl * 0.25;
      }
      if (this.gFront > 0.002) {
        // a front that locks and rolls and locks again, some 25 times a second
        this.ch = (this.ch || 0) + (24 + 5 * rnd() * 0.3) / sr;
        this.ch -= this.ch | 0;
        const gate = 1 - this.skip * 0.85 * ease(0.35, 0.6, this.ch),
          x = this.front.run(this.fFront * (1 + 0.12 * this.skip * (0.5 - this.ch)), 0.16),
          y = this.fb[0].run(x) * 0.8 + this.fb[1].run(x) * 1.1 + this.fb[2].run(x) * 0.6;
        mid += y * this.gFront * gate * 0.5;
      }
      // --- rear tyre
      const er = this.gRear + this.gHop;
      if (er > 0.002) {
        this.hop += (this.hopF * (1 + 0.25 * this.gst[1] * 4)) / sr;
        if (this.hop >= 1) {
          this.hop -= 1;
          this.hopA = this.gHop * (0.7 + 0.5 * rnd());
        }
        this.hopA *= 1 - 26 / sr;
        const x = this.rear.run(this.fRear * (1 + 0.9 * this.hopA), 0.2),
          y = this.rb[0].run(x) * 0.8 + this.rb[1].run(x) * 1.0 + this.rb[2].run(x) * 0.6;
        mid += y * (this.gRear * 0.45 + this.hopA * 0.6);
      } else this.rb[0].run(nz * 0.5);
      if (this.gSmoke > 0.002) mid += this.fb[2].run(n2) * this.gSmoke * 0.5;
      // --- kerb: ridges under the wheels, thumps below and rattling bodywork above
      if (this.kerb) {
        this.ridge += clamp(p.v / 1.15, 6, 70) / sr;
        let hit = 0;
        if (this.ridge >= 1) {
          this.ridge -= 1;
          hit = 0.8 + 0.3 * rnd();
        }
        this.hit = (this.hit || 0) * 0.993 + hit;
        // a tyre rolls up and over each ridge, so the blow is round and not a spike
        this.blow = this.blow * this.blowK + hit;
        this.push += (this.blow - this.push) * this.blowA;
        const x = this.push + this.hit * nz * 0.8;
        low += this.thud.run(x) * 1.2;
        mid += (this.rattle[0].run(x) + this.rattle[1].run(x) * 0.8) * 1.3;
      }
      // --- off the road
      if (this.stones > 0.01) {
        const x = Math.abs(nz) > 1 - 0.012 * this.stones ? nz * 9 : nz * 0.35;
        mid += (this.stone[0].run(x) + this.stone[1].run(x) * 0.8 + this.grass.run(nz) * 0.7) * this.stones * 0.55;
        low += this.grass.lo * this.stones * 0.8;
      }
      if (this.turf > 0.01) {
        mid += this.grass.run(nz) * this.turf * 0.55 * (1 + this.gst[2] * 1.5);
        low += this.grass.lo * this.turf * 0.7;
      }
      // --- a fallen bike scraping along
      if (this.gFall > 0.005) {
        this.gr = (this.gr || 0) * 0.9995 + (Math.abs(n2) > 0.9985 ? 1 : 0);
        const x = nz * (0.35 + this.gr);
        mid += (this.body[0].run(x) + this.body[1].run(x) + this.body[2].run(x) * 0.7) * this.gFall * 0.5;
      }
      if (this.clack > 0.01) {
        mid += this.clack * (this.rattle[1].run(nz * 2.4) * 0.35 + nz * 0.05);
        this.clack *= 0.9978;
      }
      // --- rain on the helmet and the screen: a patter of soft taps, close enough together to run into one another. Each one swells and fades over
      // a millisecond or two; a bare spike would sound like a loose cable.
      if (this.drops > 0.02) {
        if (n2 > 1 - 0.011 * this.drops) this.pat += 0.35 + 0.65 * Math.abs(nz);
        this.pat *= this.patK;
        this.patS += (Math.min(this.pat, 2) - this.patS) * this.patA;
        const x = this.patS * nz;
        mid += (this.tap[0].run(x) + this.tap[1].run(x) * 0.8) * 0.16;
      }
      // --- air and road, different in each ear
      const A = this.air;
      for (let q = 0; q < 2; q++) {
        const s = A[q],
          x = q ? n2 : nz * 0.35 + rnd() * 0.75;
        s.n += (x - s.n) * 0.12;
        const w = s.low.run(s.n * 7) * this.gLow * 0.38 + s.mid.run(x) * this.gMid * 0.52 + s.top.run(x) * this.gTop * 0.3,
          y = w + this.road[q].run(x) * this.gRoad + (this.gSpray > 0.001 ? (q ? n2 : nz) * this.gSpray * 0.12 : 0),
          z = y + mid + low;
        (q ? R : L)[i] = z * 0.5;
      }
    }
  }
}

// What a bike other than yours drags past besides its engine: torn air, humming tyres, and the howl of its brakes.
export class PassCore {
  constructor(sr) {
    this.sr = sr;
    this.v = this.tv = this.brk = this.tbrk = this.turn = this.slur = 0;
    this.nq = Math.sqrt(sr / 48000); // noise is packed tighter at a lower rate
    this.s = (Math.random() * 1e9) | 1;
    this.air = new Band(sr, 900, 0.6);
    this.tyre = new Band(sr, 1500, 1.1);
    this.howl = new Band(sr, 700, 5);
    this.disc = new Band(sr, 2400, 1.4);
  }
  render(out, n, pitch = 1) {
    const e = 1 - Math.exp(-n / (this.sr * 0.03));
    this.v += (this.tv - this.v) * e;
    this.brk += (this.tbrk - this.brk) * e;
    const w = clamp(this.v / 90, 0, 1.1),
      rot = (this.v / 1.9) * pitch,
      q = this.brk * Math.sqrt(w);
    if (w < 0.03) return;
    this.air.tune(500 + 900 * w * pitch);
    this.howl.tune(clamp(rot * 24, 80, 2200));
    for (let i = 0; i < n; i++) {
      let s = this.s;
      s ^= s << 13;
      s ^= s >>> 17;
      s ^= s << 5;
      this.s = s;
      const nz = (s / 2147483648) * this.nq;
      let y = this.air.run(nz) * w * w * 0.34 + this.tyre.run(nz) * w * 0.12;
      if (q > 0.02) {
        this.turn += rot / this.sr;
        this.turn -= this.turn | 0;
        this.slur += nz * 0.3 - this.slur * 0.0016;
        const h = Math.sin(this.turn * TAU * 24 + this.slur);
        y += (this.howl.run(h * 0.6 + nz * 2) * 0.42 + this.disc.run(nz * (0.6 + 0.6 * Math.max(0, h))) * 0.3) * q;
      }
      out[i] += y;
    }
  }
}
