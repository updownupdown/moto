// Everything you hear from a motorcycle that isn't its engine: brakes, tyres, kerbs, gravel, rain. Each is made the way it comes about:
// pads dragging over a disc that turns more and more slowly, rubber that sticks and lets go. There is no wind: through a phone's speaker it is only a hiss.
// Pitch, spread and flutter of the screech, the scrape and the ground were set against recordings, and so that a phone's small speaker can
// carry them: whatever matters has a part above 400 Hz.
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
// Rubber on tarmac sticks and lets go some eight hundred times a second: smoothed per-sample, zero DC bias, with carcass-load groan.
class Squeal {
  constructor(sr, rnd) {
    this.sr = sr;
    this.rnd = rnd;
    this.a = this.b = this.wander = this.lvl = this.ia = this.ib = 0;
    this.tlvl = this.tia = this.tib = 0;
    this.fl = this.ft = this.gl = this.gt = 1;
    this.wait = 0;
    this.out = new Band(sr, 1250, 0.72); // nothing below and little above
    this.moan = new Band(sr, 285, 1.6); // tyre carcass load moan
    this.kblk = 1 - Math.exp(-32 / (sr * 0.006));
  }
  // every 32 samples: how loud, how high, how hoarse
  slow(n, level, f, hoarse) {
    const { rnd, sr } = this,
      dt = n / sr,
      r32 = 1 - Math.exp(-dt / 0.006);
    this.tlvl += (level - this.tlvl) * (1 - Math.exp(-dt / (level > this.tlvl ? 0.016 : 0.055)));
    this.wander += rnd() * 0.012 * Math.sqrt(dt * 1500) - this.wander * (1 - Math.exp(-dt * 52));
    if ((this.wait -= dt) < 0) {
      this.wait = 0.02 + 0.07 * Math.abs(rnd());
      this.ft = 1.22 - (0.62 + 0.48 * hoarse) * Math.abs(rnd());
      this.gt = Math.abs(rnd()) ** 1.5;
    }
    this.fl += (this.ft - this.fl) * r32;
    this.gl += (this.gt - this.gl) * (1 - Math.exp(-dt / 0.011));
    const w = 1 + this.wander;
    this.tia = (f * w) / sr;
    this.tib = (f * 1.43 * (1 + this.wander * 0.5)) / sr;
    this.rough = 0.16 + 0.55 * hoarse;
  }
  run(nz) {
    // smooth block targets per sample to prevent 32-sample zipper steps
    this.lvl += (this.tlvl - this.lvl) * 0.08;
    this.ia += (this.tia - this.ia) * 0.08;
    this.ib += (this.tib - this.ib) * 0.08;
    const j = 1 + nz * this.rough;
    this.a += this.ia * j;
    this.b += this.ib * j;
    this.a -= this.a | 0;
    this.b -= this.b | 0;
    // zero-mean asymmetric stick-slip wave (sin^2(u) has mean 0.5, so subtract 0.5)
    const sa = Math.sin(this.a * TAU),
      sb = Math.sin(this.b * TAU),
      x = sa + 0.78 * this.gl * sb,
      y = x + 0.42 * (x * x - 0.5 * (1 + 0.6 * this.gl * this.gl)),
      raw = ((1.45 * y) / (1 + 0.55 * Math.abs(y))) * this.fl * (0.82 + 0.55 * nz * this.rough);
    return (this.out.run(raw) * 0.85 + this.moan.run(nz * 0.6 + raw * 0.35) * 0.32) * this.lvl;
  }
}
// what each message holds, in this order
export const RIDE = 'v brk lim snatch slipF slipR usedF usedR lean surf wet onboard fall steel rain roll thr mist tow tuck'.split(' ');
export class RideCore {
  constructor(sr) {
    this.sr = sr;
    this.nq = Math.sqrt(sr / 48000); // keep white-noise energy independent of sample rate
    const d1 = tau => Math.exp(-1 / (sr * tau)),
      a1 = tau => 1 - Math.exp(-1 / (sr * tau));
    this.k = {
      knock: d1(0.006),
      touch: a1(0.0005),
      chat: a1(0.001),
      rasp: d1(0.0023),
      nk: d1(0.0002),
      bt: a1(0.0052),
      slap: d1(0.0026),
      clack: d1(0.0095),
      buf: a1(0.008),
    };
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
    // brakes: pads on a disc, a low scrape that beats once a turn; steel rings, carbon scrubs glassy high-mids
    this.disc = B(480, 0.9);
    this.carbon = B(3150, 2.2);
    this.metal = [B(2460, 14), B(4350, 14)];
    this.turn = 0; // how far round the front wheel is
    // tyres & dry tarmac roll
    this.front = new Squeal(sr, this.rnd);
    this.rear = new Squeal(sr, this.rnd);
    this.rub = B(1080, 1.3);
    this.tarmac = B(210, 1.0);
    this.chat = { ph: 0, k: 1, a: 0 };
    // wind, helmet buffeting & drafting turbulence
    this.wind = [B(520, 0.65), B(580, 0.65)];
    this.bufLfo = 0;
    this.bufEnv = 0;
    // the slider on the inside knee: hard plastic skating over the stones in the tarmac
    this.puck = [B(1750, 1.5), B(3100, 1.3)];
    this.kneeOn = this.kneeT = this.gKnee = this.rasp = 0;
    this.lash = this.gas = this.edge = 0;
    this.grain = B(520, 0.9);
    this.tear = B(230, 1.8);
    this.peel = B(1500, 0.8);
    this.wash = [B(2200, 0.65), B(2450, 0.65)];
    this.cf = { ph: 0, on: 0, len: 1 }; // chirps of a wheel that locks and rolls and locks again
    this.cr = { ph: 0, on: 0, len: 1 };
    this.gate = this.gateR = 0;
    this.gst = 0; // slow swell of the water a sliding tyre pushes aside
    // the road when it is wet, kerbs, gravel, bodywork
    this.road = [B(820, 0.8), B(900, 0.8)];
    this.thud = B(150, 2.2);
    this.box = B(390, 1.8);
    this.rattle = [B(860, 3.5), B(1900, 4)];
    this.latchUp = B(1550, 2.0);
    this.latchDn = B(780, 1.5);
    this.shiftDir = 1;
    this.ridge = this.blow = this.push = 0;
    this.blowK = d1(0.0028);
    this.blowA = a1(0.0007);
    // off the road: the ground knocks from below, grass swishes, stones crunch and clatter against the belly
    this.earth = [B(120, 1.1), B(270, 1.1)];
    this.swish = B(620, 0.55);
    this.crunch = [B(820, 1.3), B(1750, 1.4)];
    this.belly = [B(430, 7), B(1020, 8)];
    this.lump = this.lumpS = this.gr = this.grS = this.nk = 0;
    this.grK = d1(0.0034);
    this.grA = a1(0.0004);
    this.lumpK = d1(0.02);
    this.lumpA = a1(0.004);
    // a bike on its side: pegs and bars grinding, fairing chattering
    this.peg = [B(1780, 9), B(2480, 11), B(3350, 10)];
    this.shell = [B(560, 3), B(1120, 4)];
    this.bite = this.biteT = 0;
    this.spray = [B(2900, 0.55), B(3350, 0.55)];
    this.tap = [B(1500, 1.8), B(2900, 1.5)];
    this.patL = this.patLS = this.patR = this.patRS = 0;
    this.patK = d1(0.0022);
    this.patA = a1(0.0006);
    this.knock = this.touch = this.clack = 0;
    this.was = 0;
    this.roadF = 820;
    this.windF = 520;
  }
  // a gear going in: crisp dog click on upshift, heavier driveline lash thud on downshift
  shift(dir = 1) {
    this.shiftDir = dir < 0 ? -1 : 1;
    this.clack = dir < 0 ? 0.16 : 0.11;
    this.blow += dir < 0 ? 0.015 : 0.007;
  }
  slow(n) {
    const { p, t, sr } = this,
      dt = n / sr,
      e = 1 - Math.exp(-dt / 0.018);
    for (const k of RIDE) p[k] += (t[k] - p[k]) * (k === 'surf' ? 1 : e);
    const { v } = p,
      rnd = this.rnd,
      q = clamp(p.brk, 0, 1.15);
    // pads touch the disc
    if (t.brk > 0.06 && this.was <= 0.06 && v > 8) this.knock = 1;
    this.was = t.brk;
    // the chain hangs slack one way or the other, and takes it up with a knock whenever the gas comes on or goes off
    if (v > 4 && !(t.fall > 0.5) && t.thr > 0.1 !== this.gas) {
      this.gas = t.thr > 0.1;
      if (this.lash <= 0) this.blow += this.gas ? 0.012 : 0.008;
      this.lash = 0.35;
    }
    this.lash -= dt;
    // --- brakes: more a scrape you feel than a noise you hear, and it slows down with the wheel
    const work = q * Math.sqrt(clamp(v / 60, 0, 1.3)) * ease(2, 9, v);
    this.gDisc = work ** 0.7;
    // low down it starts to groan
    this.gGroan = q * ease(24, 9, v) * ease(3, 6, v);
    // --- front tyre: a torn growl under load, chirps as the limit comes near, a screech in broken bursts once it skips
    const road = p.surf < 2.5 && p.fall < 0.5 ? 1 : 0,
      wet = p.wet,
      dry = 1 - 0.72 * wet,
      roll = ease(2, 9, v) * road,
      // a rear wheel held back by the engine creeps all through a braking zone: that is a hush, not a slide
      creep = 1 - 0.95 * ease(0.025, 0.07, -p.slipR),
      used = Math.max(p.usedF, p.usedR * (0.4 + 0.6 * creep));
    this.gGrowl =
      roll *
      dry *
      clamp(q * 0.12 + (p.lean / 1.05) ** 1.6 * (0.5 + 0.9 * Math.min(1, used) ** 2), 0, 1) *
      (0.6 + 0.4 * Math.min(1, v / 60)); // the tyres are heard all through a corner, the more of their grip it takes
    // subtle dry tarmac rolling hum grounds the bike physically even upright
    this.gTarmac = roll * dry * clamp(v / 75, 0, 1) * 0.055;
    const slip = clamp(Math.max(p.slipF * 4, (p.snatch - 0.12) * 1.1), 0, 1),
      edge = Math.max(ease(0.84, 1.1, p.lim), ease(0.93, 1.3, p.usedF)),
      scrub = ease(1, 1.16, used) * ease(0.35, 0.8, p.lean) * 0.3, // both tyres at the end of their grip in a lean
      squeal = 1 - 0.93 * wet, // water lets rubber slide without grabbing
      slow = 0.75 + 0.25 * ease(5, 25, v);
    // chirp by chirp: how often one comes, and how long it lasts
    const chirp = (c, rate, chance, full) => {
      if ((c.ph += rate * dt) >= 1) {
        c.ph -= 1;
        c.on = Math.abs(rnd()) < chance ? 0.65 + 0.35 * Math.abs(rnd()) : 0;
        c.len = full + (0.9 - full) * Math.abs(rnd()) ** 2;
      }
      return c.ph < c.len ? c.on : 0;
    };
    const cf = chirp(this.cf, 9 + 5 * slip, Math.max(edge * 0.8, slip * 1.4), 0.3 + 0.35 * slip),
      skid = Math.max(cf * (0.05 * edge + 0.4 * slip), slip * slip * 0.06);
    this.front.slow(
      n,
      roll * squeal * slow * Math.max(skid, scrub * 0.7),
      (1010 + v * 1.4 - 90 * slip) * (1 + (skid > scrub ? 0.13 * (0.4 - this.cf.ph) : 0)),
      0.25 + 0.5 * slip,
    );
    // --- rear tyre: hops on the brakes, moans in a slide, tears when it spins
    const drag = clamp((-p.slipR - 0.035) * 7, 0, 1) * ease(0.05, 0.2, q + 0.05),
      spin = clamp(p.slipR * 3.2 - 0.12, 0, 1),
      side = clamp((p.usedR - 0.97) * 1.5, 0, 1) * creep,
      cr = chirp(this.cr, 10 + 5 * drag, drag * 1.5, 0.35 + 0.2 * drag);
    this.hop = drag * cr * roll;
    this.rear.slow(
      n,
      roll * squeal * slow * Math.max(side ** 0.7 * 0.85, spin ** 0.7, cr * drag * 0.1, scrub * 0.6),
      (740 + 60 * side + 120 * spin + v * 1) * (1 + (cr && drag > side ? 0.16 * (0.4 - this.cr.ph) : 0)),
      0.3 + 0.55 * spin,
    );
    this.spin = spin * roll;
    // before a tyre sings it chatters: small patches of tread letting go one after the other, a dry rub without a note
    const rub =
      roll *
      dry *
      Math.max(ease(0.84, 1.04, used) * ease(0.3, 0.75, p.lean), 0.8 * Math.max(side, slip, spin), 0.1 * ease(0.75, 1, p.lim)) *
      slow;
    this.gRub = (this.gRub || 0) + (rub - (this.gRub || 0)) * (1 - Math.exp(-dt / (rub > (this.gRub || 0) ? 0.055 : 0.016)));
    this.chatF = (70 + v * 0.9 + 40 * rnd()) / sr;
    // --- the knee goes down near full lean, skips, and stays down longer the further over the bike is
    const deep = ease(0.84, 1.04, p.lean) * road * ease(8, 15, v);
    if ((this.kneeT -= dt) < 0) {
      this.kneeOn = deep > 0.03 && Math.abs(rnd()) < 0.35 + 0.6 * deep ? 0.45 + 0.55 * Math.abs(rnd()) : 0;
      this.kneeT = this.kneeOn ? 0.08 + 0.5 * deep * Math.abs(rnd()) : 0.03 + 0.16 * Math.abs(rnd());
    }
    this.gKnee += (this.kneeOn * deep * (1 - 0.65 * wet) * (0.6 + 0.4 * ease(15, 45, v)) - this.gKnee) * (1 - Math.exp(-dt / 0.013));
    this.gSmoke = roll * dry * clamp(Math.max(spin, side * 0.7, slip * 0.8), 0, 1);
    // in the wet a slide washes instead
    this.gWash = roll * wet * clamp(Math.max(spin, side, slip, drag * 0.7, scrub), 0, 1);
    this.gst += (rnd() - this.gst) * (1 - Math.exp(-dt / 0.009));
    // the inside knee and kerbs lean nearer to one ear
    this.nearL = p.roll > 0 ? 0.5 : 1.35;
    this.nearR = 1.85 - this.nearL;
    const w = clamp(v / 95, 0, 1.05);
    this.gRoad = roll * (0.13 * w + 0.03) * 1.5 * p.wet;
    // wet road roar sweeps brighter with speed
    const wantRoadF = 540 + 680 * w;
    if (Math.abs(wantRoadF - this.roadF) > 25) {
      this.roadF = wantRoadF;
      this.road[0].tune(wantRoadF, 0.8);
      this.road[1].tune(wantRoadF * 1.1, 0.8);
    }
    this.gSpray = roll * p.wet * w * 0.36 + p.rain * 0.03 + p.mist * 0.1;
    // #7: subtle wind rush + upright braking wind blast + slipstream air-drop (wind hushes & deepens in draft, snaps crisp on pop-out)
    const upright = 1 - 0.45 * p.tuck + 0.55 * ease(0.2, 0.7, q),
      draft = p.tow,
      dirty = draft * 0.75 + p.mist * 0.4;
    this.gWind =
      p.fall > 0.5
        ? 0
        : ease(22, 90, v) ** 1.6 * (0.046 + 0.025 * p.onboard) * upright * (1 - 0.28 * draft + 0.32 * p.mist);
    this.bufDepth = clamp(0.18 + dirty * 0.65 + ease(0.25, 0.8, q) * 0.35, 0, 0.88);
    this.bufRate = (14 + 14 * w - 4 * draft + 6 * p.mist) / sr;
    const wantWindF = Math.max(220, 390 + 780 * w - 210 * draft + 140 * p.mist);
    if (Math.abs(wantWindF - this.windF) > 25) {
      this.windF = wantWindF;
      this.wind[0].tune(wantWindF, 0.65);
      this.wind[1].tune(wantWindF * 1.12, 0.65);
    }
    this.drops = Math.min(1, p.rain * (0.2 + 0.42 * p.onboard) + p.mist * (0.25 + 0.35 * p.onboard)); // and what the wheels ahead throw up
    const s = t.surf | 0;
    // on or off the tarmac, both wheels drop over its edge
    if (s > 2 !== this.edge > 2 && v > 6 && !(t.fall > 0.5)) {
      this.blow += 0.09 * clamp(v / 40, 0.2, 1);
      this.lump += 0.35 * clamp(v / 40, 0.2, 1);
    }
    this.edge = s;
    this.kerb = s === 1 && v > 3 && !(t.fall > 0.5) ? 1 : 0;
    // #7: speed-scaled kerb pitch (high-speed chicane kerbs buzz higher & crisper than slow hairpins)
    if (this.kerb) {
      const wantKerb = 105 + 95 * w;
      if (Math.abs(wantKerb - (this.kerbF || 150)) > 8) {
        this.kerbF = wantKerb;
        this.thud.tune(wantKerb, 2.2);
        this.box.tune(275 + 235 * w, 1.8);
      }
    }
    const down = p.fall > 0.5;
    // the ground fades in and out over a hundredth of a second, or its edge would click
    const groundFade = 1 - Math.exp(-dt / 0.007),
      near = (was, to) => (to || was > 0.01 ? was + (to - was) * groundFade : 0);
    this.stones = near(this.stones || 0, s === 4 ? clamp(v / 22, 0, 1.2) ** 0.8 : 0);
    this.turf = near(this.turf || 0, s === 3 ? clamp(v / 25, 0, 1.2) ** 0.8 : 0);
    this.lumps = (this.stones || this.turf ? 12 + v * 2.6 : 0) / sr;
    this.grains = (this.stones * (260 + v * 26)) / sr;
    this.knocks = (this.stones * (4 + v * 0.35)) / sr;
    // sliding on its side it bites, skips and bites again
    if (down && (this.biteT -= dt) < 0) {
      this.biteT = 0.02 + 0.1 * rnd() ** 2;
      this.bite = 0.25 + 1.1 * Math.abs(rnd()) ** 1.6;
      if (rnd() > 0.55) this.slap = 0.5 + 0.5 * Math.abs(rnd());
    }
    this.gFall = down ? clamp(v / 26, 0, 1) ** 0.8 * (s > 2 ? 0.12 : 1 - 0.35 * wet) : 0;
  }
  render(L, R, n) {
    const { sr, rnd, p, road, spray, wind, wash, k: K, nq } = this,
      rot = 1 / 1.9 / sr,
      raspProb = 1 - 0.015 * (48000 / sr),
      dropRate = 0.0024 * (48000 / sr);
    let gRoad, gSpray, gWind, nearL, nearR;
    for (let i = 0; i < n; i++) {
      if ((i & 31) === 0) {
        this.slow(Math.min(32, n - i));
        ({ gRoad, gSpray, gWind, nearL, nearR } = this);
        gRoad *= 0.5;
        gSpray *= 0.12;
      }
      const nz = rnd() * nq,
        n2 = rnd() * nq,
        u1 = rnd(),
        u2 = rnd();
      let mid = 0, // both ears
        low = 0,
        aside = 0, // from down by the inside knee
        rainL = 0,
        rainR = 0;
      // --- brakes
      this.turn += p.v * rot;
      this.turn -= this.turn | 0;
      if (this.gDisc > 0.001 || this.knock > 0.01) {
        // no disc is perfectly flat, so the pads bear harder once a turn
        const w = 0.5 + 0.5 * Math.sin(this.turn * TAU),
          x = nz * (0.35 + 0.65 * w * w);
        let d = this.disc.run(x) * 0.6;
        if (p.steel > 0.01) d += (this.metal[0].run(x) * 0.2 + this.metal[1].run(x) * 0.1) * p.steel;
        else d += this.carbon.run(x) * 0.16; // dry glassy carbon-on-carbon scrub
        mid += d * this.gDisc * 0.05;
        if (this.gGroan > 0.001) mid += Math.tanh(this.disc.lo * 4 + Math.sin(this.turn * TAU * 7) * 0.6) * this.gGroan * 0.05;
        this.knock *= K.knock;
        this.touch += (this.knock - this.touch) * K.touch; // pads are pressed on, they don't snap on
        mid += this.touch * (nz * 0.0025 + 0.006 * Math.sin(this.knock * 40)); // felt more than heard: any louder and it pops
      }
      // --- tyres
      if (this.gTarmac > 0.001) low += this.tarmac.run(nz) * this.gTarmac;
      if (this.gGrowl > 0.001) {
        const y = this.grain.run(nz) * (0.7 + 1.5 * Math.abs(this.tear.a)); // rough, never steady
        this.tear.run(nz * 0.5);
        mid += y * 0.42 * this.gGrowl;
        low += this.grain.lo * this.gGrowl * 0.25;
      }
      if (this.gRub > 0.004) {
        const c = this.chat;
        if ((c.ph += this.chatF) >= 1) {
          c.ph -= 1;
          c.k = 0.25 + 1.1 * Math.abs(u2);
        }
        c.a += (c.k * (1 - c.ph) - c.a) * K.chat;
        mid += this.rub.run(nz) * c.a * this.gRub * 0.62;
      }
      if (this.gKnee > 0.004) {
        // the puck rides from stone to stone, so the scrape is made of grains
        if (Math.abs(u2) > raspProb) this.rasp += 0.5 + 0.8 * Math.abs(u1);
        this.rasp *= K.rasp;
        const x = nz * (0.25 + Math.min(1.6, this.rasp));
        aside += (this.puck[0].run(x) + this.puck[1].run(x) * 0.7) * this.gKnee * 0.17;
      }
      if (this.front.lvl > 0.002 || this.front.tlvl > 0.002) mid += this.front.run(nz) * 0.95;
      if (this.rear.lvl > 0.002 || this.rear.tlvl > 0.002) {
        let y = this.rear.run(n2);
        // a spinning wheel shudders
        if (this.spin > 0.02) {
          this.shud = (this.shud || 0) + (34 + 14 * this.spin) / sr;
          this.shud -= this.shud | 0;
          y *= 1 - 0.55 * this.spin * this.shud;
        }
        mid += y * 0.85;
      }
      if (this.gSmoke > 0.002) mid += this.peel.run(n2) * this.gSmoke * 0.17;
      // the wheel coming down again after each hop (kept soft so it doesn't sound like kerb rattle)
      if (this.hop > 0.01 && !this.landed) {
        this.blow += this.hop * 0.032;
        this.landed = 1;
      } else if (this.hop <= 0.01) this.landed = 0;
      // --- kerb: ridges under the wheels, thumps below and rattling bodywork above
      const kerbHot = this.kerb || this.blow > 1e-5 || Math.abs(this.push) > 1e-5;
      if (kerbHot) {
        let hit = 0;
        if (this.kerb) {
          // the front wheel, then the back one, a wheelbase later and heavier
          const was = this.ridge;
          if ((this.ridge += clamp(p.v / 1.15, 6, 70) / sr) >= 1) {
            this.ridge -= 1;
            hit = 0.55 + 0.3 * u1;
          } else if (was < 0.27 && this.ridge >= 0.27) hit = 0.75 + 0.35 * u1;
        }
        // a tyre rolls up and over each ridge, so the blow is round and not a spike
        this.blow = this.blow * this.blowK + hit;
        this.push += (this.blow - this.push) * this.blowA;
        const x = this.push * (1 + 0.5 * nz);
        low += this.thud.run(x) * 0.85;
        const kr = this.box.run(x) * 1.7 + (this.rattle[0].run(x) + this.rattle[1].run(x) * 0.8) * 1.5;
        mid += kr * 0.78;
        aside += kr * 0.22;
      }
      // --- off the road
      if (this.lumps > 0) {
        // the ground is never flat: soft blows from below, no two alike
        if (Math.abs(u2) < this.lumps) this.lump += 0.2 + 0.7 * Math.abs(u1) ** 2;
        this.lump *= this.lumpK;
        this.lumpS += (this.lump - this.lumpS) * this.lumpA;
        const g = this.lumpS,
          e = Math.max(this.stones, this.turf);
        low += (this.earth[0].run(g * (1 + nz)) + this.earth[1].run(g * (1 + nz)) * 0.8) * e * (0.48 + 0.3 * this.stones);
        if (this.turf > 0.01) mid += this.swish.run(nz) * this.turf * (0.2 + 0.5 * g) * 0.3;
        if (this.stones > 0.01) {
          if (Math.abs(u2) > 1 - this.grains) this.gr += 0.2 + 1.5 * Math.abs(u1) ** 4;
          this.gr *= this.grK;
          this.grS += (this.gr - this.grS) * this.grA;
          const x = this.grS * nz;
          let y = this.crunch[0].run(x) + this.crunch[1].run(x) * 0.5;
          // now and then a stone finds the belly pan
          if (Math.abs(rnd()) < this.knocks) this.nk = 0.4 + 0.9 * Math.abs(u1);
          y += (this.belly[0].run(this.nk) + this.belly[1].run(this.nk) * 0.8) * 1.3;
          this.nk *= K.nk;
          mid += y * this.stones * 0.1;
        }
      }
      // --- a fallen bike scraping along
      if (this.gFall > 0.005) {
        this.bt = (this.bt || 0) + (this.bite - (this.bt || 0)) * K.bt;
        const x = nz * this.bt,
          k = this.slap ? this.slap * (1 + n2) : 0;
        this.slap = this.slap > 0.01 ? this.slap * K.slap : 0;
        mid +=
          ((this.peg[0].run(x) + this.peg[1].run(x) * 0.9 + this.peg[2].run(x) * 0.6) * 0.95 +
            this.shell[0].run(x * 0.5 + k) * 0.8 +
            this.shell[1].run(x * 0.4 + k) * 0.7) *
          this.gFall *
          1.05;
      }
      if (this.clack > 0.01) {
        const l = this.shiftDir < 0 ? this.latchDn : this.latchUp;
        mid += l.run(nz * this.clack) * 0.55;
        this.clack *= K.clack;
      }
      // --- rain on the helmet and the screen: sparse, independent left/right taps
      if (this.drops > 0.02) {
        if (u1 > 1 - dropRate * this.drops) this.patL += 0.4 + 0.7 * Math.abs(u2);
        if (u2 > 1 - dropRate * this.drops) this.patR += 0.4 + 0.7 * Math.abs(u1);
        this.patL *= this.patK;
        this.patLS += (Math.min(this.patL, 2) - this.patLS) * this.patA;
        this.patR *= this.patK;
        this.patRS += (Math.min(this.patR, 2) - this.patRS) * this.patA;
        rainL = this.tap[0].run(this.patLS * nz) * 0.24;
        rainR = this.tap[1].run(this.patRS * n2) * 0.24;
      }
      // --- wind rush & helmet buffeting
      let buf = 1;
      if (gWind > 0.001) {
        this.bufLfo += this.bufRate;
        this.bufLfo -= this.bufLfo | 0;
        const wob = 0.5 + 0.5 * Math.sin(this.bufLfo * TAU + u1 * 0.25);
        this.bufEnv += (wob - this.bufEnv) * K.buf;
        buf = 1 - this.bufDepth * 0.45 + this.bufDepth * 0.9 * this.bufEnv;
      }
      // --- the wet road, filtered spray, stereo wash, wind and knee under both ears
      const both = (mid + low) * 0.5,
        knee = aside * 0.5,
        washG = this.gWash > 0.002 ? this.gWash * (0.5 + 1.5 * Math.abs(this.gst)) * 0.35 : 0;
      for (let q = 0; q < 2; q++) {
        const x = q ? n2 : nz,
          z =
            (gRoad > 0 ? road[q].run(x) * gRoad : 0) +
            (gSpray > 0 ? spray[q].run(x) * gSpray : 0) +
            (washG > 0 ? wash[q].run(x) * washG : 0) +
            (gWind > 0.001 ? wind[q].run(x) * gWind * buf : 0) +
            (q ? rainR : rainL) +
            both +
            knee * (q ? nearR : nearL);
        // the hardest blows are rounded off here, so that they don't push everything else down
        (q ? R : L)[i] =
          z > 0.62 ? 0.62 + 0.38 * Math.tanh((z - 0.62) * 2.2) : z < -0.62 ? -0.62 + 0.38 * Math.tanh((z + 0.62) * 2.2) : z;
      }
    }
  }
}

// What another bike drags past in the rain besides its engine: the wash of its tyres, shifted by Doppler pitch.
export class PassCore {
  constructor(sr) {
    this.sr = sr;
    this.v = this.tv = this.wet = 0;
    this.nq = Math.sqrt(sr / 48000); // noise is packed tighter at a lower rate
    this.s = (Math.random() * 1e9) | 1;
    this.tyre = new Band(sr, 1500, 1.1);
    this.tf = 1500;
  }
  render(out, n, pitch = 1) {
    this.v += (this.tv - this.v) * (1 - Math.exp(-n / (this.sr * 0.03)));
    const g = clamp(this.v / 90, 0, 1.1) * 0.23 * this.wet;
    if (g < 0.003) return;
    const f = clamp((950 + this.v * 10) * clamp(pitch, 0.65, 1.5), 500, this.sr * 0.38);
    if (Math.abs(f - this.tf) > 35) {
      this.tf = f;
      this.tyre.tune(f, 1.1);
    }
    for (let i = 0; i < n; i++) {
      let s = this.s;
      s ^= s << 13;
      s ^= s >>> 17;
      s ^= s << 5;
      this.s = s;
      out[i] += this.tyre.run((s / 2147483648) * this.nq) * g;
    }
  }
}
