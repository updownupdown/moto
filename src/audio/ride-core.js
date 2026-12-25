// Everything you hear from a motorcycle that isn't its engine: brakes, tyres, wind, road, kerbs, gravel. Each is made the way it comes about:
// pads dragging over a disc that turns more and more slowly, rubber that sticks and lets go, air tearing at the helmet.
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
// Rubber on tarmac sticks and lets go some eight hundred times a second: a note, with a second one near it, that wanders, breaks up and comes
// back. Without that flutter it would be a whistle.
class Squeal {
  constructor(sr, rnd) {
    this.sr = sr;
    this.rnd = rnd;
    this.a = this.b = this.wander = this.lvl = this.ia = this.ib = 0;
    this.fl = this.ft = this.gl = this.gt = 1;
    this.wait = 0;
    this.out = new Band(sr, 1250, 0.7); // nothing below and little above
  }
  // every 32 samples: how loud, how high, how hoarse
  slow(n, level, f, hoarse) {
    const { rnd, sr } = this;
    this.lvl += (level - this.lvl) * (1 - Math.exp(-n / (sr * (level > this.lvl ? 0.016 : 0.055))));
    this.wander += rnd() * 0.012 - this.wander * 0.035;
    if ((this.wait -= n / sr) < 0) {
      this.wait = 0.02 + 0.07 * Math.abs(rnd());
      this.ft = 1.25 - (0.65 + 0.5 * hoarse) * Math.abs(rnd());
      this.gt = Math.abs(rnd()) ** 1.5;
    }
    this.fl += (this.ft - this.fl) * 0.11;
    this.gl += (this.gt - this.gl) * 0.06;
    const w = 1 + this.wander;
    this.ia = (f * w) / sr;
    this.ib = (f * 1.39 * (1 + this.wander * 0.5)) / sr;
    this.rough = 0.12 + 0.5 * hoarse;
  }
  run(nz) {
    const j = 1 + nz * this.rough;
    this.a += this.ia * j;
    this.b += this.ib * j;
    this.a -= this.a | 0;
    this.b -= this.b | 0;
    const x = Math.sin(this.a * TAU) + 0.85 * this.gl * Math.sin(this.b * TAU),
      y = x + 0.55 * x * x - 0.3;
    return this.out.run(((1.5 * y) / (1 + 0.5 * Math.abs(y))) * this.fl * (0.86 + 0.5 * nz * this.rough)) * this.lvl;
  }
}
// what each message holds, in this order
export const RIDE = 'v brk lim snatch slipF slipR usedF usedR lean surf wet onboard fall steel rain gust roll thr mist'.split(
  ' ',
);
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
    // brakes: pads on a disc, a low scrape that beats once a turn; steel discs ring a little
    this.disc = B(480, 0.9);
    this.metal = [B(2460, 14), B(4350, 14)];
    this.turn = 0; // how far round the front wheel is
    // tyres
    this.front = new Squeal(sr, this.rnd);
    this.rear = new Squeal(sr, this.rnd);
    this.rub = B(1080, 1.3);
    this.chat = { ph: 0, k: 1, a: 0 };
    // the slider on the inside knee: hard plastic skating over the stones in the tarmac
    this.puck = [B(1750, 1.5), B(3100, 1.3)];
    this.kneeOn = this.kneeT = this.gKnee = this.rasp = 0;
    this.lash = this.gas = this.edge = 0;
    this.head = 0; // 1 inside the helmet
    this.ear = [1, 1];
    this.grain = B(520, 0.9);
    this.tear = B(230, 1.8);
    this.peel = B(1500, 0.8);
    this.wash = B(2300, 0.6);
    this.cf = { ph: 0, on: 0, len: 1 }; // chirps of a wheel that locks and rolls and locks again
    this.cr = { ph: 0, on: 0, len: 1 };
    this.gate = this.gateR = 0;
    // air, one set for each ear
    this.open = 1; // 0 once the gas is shut
    this.air = [0, 1].map(() => ({ low: B(95, 0.7), mid: B(480, 0.6), top: B(2600, 0.5), n: 0 }));
    this.gst = [0, 0, 0];
    this.flap = 0;
    // road, kerbs, gravel, bodywork
    this.road = [B(820, 0.8), B(900, 0.8)];
    this.thud = B(150, 2.2);
    this.box = B(390, 1.8);
    this.rattle = [B(860, 3.5), B(1900, 4)];
    this.latch = B(1300, 1.6);
    this.ridge = this.blow = this.push = 0;
    this.blowK = Math.exp(-1 / (sr * 0.0028));
    this.blowA = 1 - Math.exp(-1 / (sr * 0.0007));
    // off the road: the ground knocks from below, grass swishes, stones crunch and clatter against the belly
    this.earth = [B(120, 1.1), B(270, 1.1)];
    this.swish = B(620, 0.55);
    this.crunch = [B(820, 1.3), B(1750, 1.4)];
    this.belly = [B(430, 7), B(1020, 8)];
    this.lump = this.lumpS = this.gr = this.grS = this.nk = 0;
    this.grK = Math.exp(-1 / (sr * 0.0034));
    this.grA = 1 - Math.exp(-1 / (sr * 0.0004));
    this.lumpK = Math.exp(-1 / (sr * 0.02));
    this.lumpA = 1 - Math.exp(-1 / (sr * 0.004));
    // a bike on its side: pegs and bars grinding, fairing chattering
    this.peg = [B(1780, 9), B(2480, 11), B(3350, 10)];
    this.shell = [B(560, 3), B(1120, 4)];
    this.bite = this.biteT = 0;
    this.spray = B(4200, 0.5);
    this.tap = [B(1500, 1.6), B(3300, 1.4)];
    this.pat = this.patS = 0;
    this.patK = Math.exp(-1 / (sr * 0.0022));
    this.patA = 1 - Math.exp(-1 / (sr * 0.0006));
    this.knock = this.touch = this.clack = 0;
    this.was = 0;
  }
  // a gear going in: the dogs meet with a click you hear through the frame
  shift() {
    this.clack = 0.12;
    this.blow += 0.008;
  }
  slow(n) {
    const { p, t, sr } = this,
      e = 1 - Math.exp(-n / (sr * 0.018));
    for (const k of RIDE) p[k] += (t[k] - p[k]) * (k === 'surf' ? 1 : e);
    const { v } = p,
      rnd = this.rnd,
      q = clamp(p.brk, 0, 1.15),
      rot = v / 1.9; // turns a second
    // pads touch the disc
    if (t.brk > 0.06 && this.was <= 0.06 && v > 8) this.knock = 1;
    this.was = t.brk;
    // the chain hangs slack one way or the other, and takes it up with a knock whenever the gas comes on or goes off
    if (v > 4 && !(t.fall > 0.5) && t.thr > 0.1 !== this.gas) {
      this.gas = t.thr > 0.1;
      if (this.lash <= 0) this.blow += this.gas ? 0.012 : 0.008;
      this.lash = 0.35;
    }
    this.lash -= n / sr;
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
    const slip = clamp(Math.max(p.slipF * 4, (p.snatch - 0.12) * 1.1), 0, 1),
      edge = Math.max(ease(0.84, 1.1, p.lim), ease(0.93, 1.3, p.usedF)),
      scrub = ease(1, 1.16, used) * ease(0.35, 0.8, p.lean) * 0.3, // both tyres at the end of their grip in a lean
      squeal = 1 - 0.93 * wet, // water lets rubber slide without grabbing
      slow = 0.75 + 0.25 * ease(5, 25, v);
    // chirp by chirp: how often one comes, and how long it lasts
    const chirp = (c, rate, chance, full) => {
      if ((c.ph += (rate * n) / sr) >= 1) {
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
    // (a gear change shakes the front wheel for a moment, which is not a slide)
    const rub =
      roll *
      dry *
      Math.max(ease(0.84, 1.04, used) * ease(0.3, 0.75, p.lean), 0.8 * Math.max(side, slip, spin), 0.1 * ease(0.75, 1, p.lim)) *
      slow;
    this.gRub = (this.gRub || 0) + (rub - (this.gRub || 0)) * (rub > (this.gRub || 0) ? 0.012 : 0.04);
    this.chatF = (70 + v * 0.9 + 40 * rnd()) / sr;
    // --- the knee goes down near full lean, skips, and stays down longer the further over the bike is
    const deep = ease(0.84, 1.04, p.lean) * road * ease(8, 15, v);
    if ((this.kneeT -= n / sr) < 0) {
      this.kneeOn = deep > 0.03 && Math.abs(rnd()) < 0.35 + 0.6 * deep ? 0.45 + 0.55 * Math.abs(rnd()) : 0;
      this.kneeT = this.kneeOn ? 0.08 + 0.5 * deep * Math.abs(rnd()) : 0.03 + 0.16 * Math.abs(rnd());
    }
    this.gKnee += (this.kneeOn * deep * (1 - 0.65 * wet) * (0.6 + 0.4 * ease(15, 45, v)) - this.gKnee) * 0.05;
    this.gSmoke = roll * dry * clamp(Math.max(spin, side * 0.7, slip * 0.8), 0, 1);
    // in the wet a slide washes instead
    this.gWash = roll * wet * clamp(Math.max(spin, side, slip, drag * 0.7, scrub), 0, 1);
    // --- air, in lumps. With the gas shut the engine no longer covers its hiss, and slowing down would sound like a leak: so the air steps
    // back with the engine, the top of it most of all
    this.open += (Math.min(1, t.thr * 1.6) - this.open) * (1 - Math.exp(-n / (sr * (t.thr * 1.6 > this.open ? 0.25 : 0.09))));
    const w = clamp(v / 95, 0, 1.05);
    for (let i = 0; i < 3; i++) this.gst[i] += (rnd() - this.gst[i]) * [0.02, 0.07, 0.2][i];
    const g = clamp(1 + (this.gst[0] * 4.5 + this.gst[1] * 2.6 + this.gst[2] * 1.2) * (0.55 + p.gust), 0.15, 2.4),
      h = p.onboard,
      o = this.open;
    // From behind the bike the air is an open rush. Inside the helmet the shell keeps the hiss out and booms, and the head shakes in it.
    this.gLow = w * w * (0.45 + p.gust) * g * (1 + 1.1 * h) * (0.5 + 0.5 * o);
    this.gMid = w * w * 0.85 * (0.5 + 0.5 * g) * (1 + 1.25 * h) * (0.3 + 0.7 * o);
    this.gTop = w * w * w * 0.46 * (1 - 0.45 * h) * (0.75 + 0.25 * g) * (0.06 + 0.94 * o);
    // hung off into a corner, the outer ear faces the wind
    const turn = clamp(p.roll, -1, 1) * (0.14 + 0.16 * h);
    this.ear[0] = 1 + turn;
    this.ear[1] = 1 - turn;
    this.nearL = p.roll > 0 ? 0.5 : 1.35;
    this.nearR = 1.85 - this.nearL;
    for (const a of this.air) {
      a.mid.tune((300 + 620 * w * (0.85 + 0.15 * g)) * (1 - 0.3 * h));
      a.low.tune(70 + 60 * w);
    }
    this.gRoad = roll * (0.13 * w + 0.03) * (1 + 0.5 * p.wet) * (0.45 + 0.55 * o);
    this.gSpray = roll * p.wet * w * 0.36 + p.rain * 0.03 + p.mist * 0.1;
    this.drops = Math.min(1, p.rain * (0.2 + 0.42 * p.onboard) + p.mist * (0.25 + 0.35 * p.onboard)); // and what the wheels ahead throw up
    const s = t.surf | 0;
    // on or off the tarmac, both wheels drop over its edge
    if (s > 2 !== this.edge > 2 && v > 6 && !(t.fall > 0.5)) {
      this.blow += 0.09 * clamp(v / 40, 0.2, 1);
      this.lump += 0.35 * clamp(v / 40, 0.2, 1);
    }
    this.edge = s;
    this.kerb = s === 1 && v > 3 && !(t.fall > 0.5) ? 1 : 0;
    const down = p.fall > 0.5;
    // the ground fades in and out over a hundredth of a second, or its edge would click
    const near = (was, to) => (to || was > 0.01 ? was + (to - was) * 0.09 : 0);
    this.stones = near(this.stones || 0, s === 4 ? clamp(v / 22, 0, 1.2) ** 0.8 : 0);
    this.turf = near(this.turf || 0, s === 3 ? clamp(v / 25, 0, 1.2) ** 0.8 : 0);
    this.lumps = (this.stones || this.turf ? 12 + v * 2.6 : 0) / sr;
    this.grains = (this.stones * (260 + v * 26)) / sr;
    this.knocks = (this.stones * (4 + v * 0.35)) / sr;
    // sliding on its side it bites, skips and bites again
    if (down && (this.biteT -= n / sr) < 0) {
      this.biteT = 0.02 + 0.1 * rnd() ** 2;
      this.bite = 0.25 + 1.1 * Math.abs(rnd()) ** 1.6;
      if (rnd() > 0.55) this.slap = 0.5 + 0.5 * Math.abs(rnd());
    }
    this.gFall = down ? clamp(v / 26, 0, 1) ** 0.8 * (s > 2 ? 0.12 : 1 - 0.35 * wet) : 0;
  }
  render(L, R, n) {
    const { sr, rnd, p, air, road, ear } = this,
      rot = 1 / 1.9 / sr;
    let gLow, gMid, gTop, gRoad, gSpray, nearL, nearR;
    for (let i = 0; i < n; i++) {
      if ((i & 31) === 0) {
        this.slow(Math.min(32, n - i));
        ({ gLow, gMid, gTop, gRoad, gSpray, nearL, nearR } = this);
        gLow *= 0.38 * 7 * 0.5;
        gMid *= 0.52 * 0.5;
        gTop *= 0.3 * 0.5;
        gRoad *= 0.5;
        gSpray *= 0.06;
      }
      const nz = rnd(),
        n2 = rnd();
      let mid = 0, // both ears
        low = 0,
        aside = 0; // from down by the inside knee
      // --- brakes
      this.turn += p.v * rot;
      this.turn -= this.turn | 0;
      if (this.gDisc > 0.001 || this.knock > 0.01) {
        // no disc is perfectly flat, so the pads bear harder once a turn
        const w = 0.5 + 0.5 * Math.sin(this.turn * TAU),
          x = nz * (0.35 + 0.65 * w * w);
        let d = this.disc.run(x) * 0.6;
        if (p.steel > 0.01) d += (this.metal[0].run(x) * 0.2 + this.metal[1].run(x) * 0.1) * p.steel;
        mid += d * this.gDisc * 0.05;
        if (this.gGroan > 0.001) mid += Math.tanh(this.disc.lo * 4 + Math.sin(this.turn * TAU * 7) * 0.6) * this.gGroan * 0.05;
        this.knock *= 0.9965;
        this.touch += (this.knock - this.touch) * 0.04; // pads are pressed on, they don't snap on
        mid += this.touch * (nz * 0.03 + 0.08 * Math.sin(this.knock * 40));
      }
      // --- tyres
      if (this.gGrowl > 0.001) {
        const y = this.grain.run(nz) * (0.7 + 1.5 * Math.abs(this.tear.a)); // rough, never steady
        this.tear.run(nz * 0.5);
        mid += (y * 0.42 + this.peel.run(n2) * 0.05 * this.open) * this.gGrowl; // and the hiss of rubber peeling off stone
        low += this.grain.lo * this.gGrowl * 0.25;
      }
      if (this.gRub > 0.004) {
        const c = this.chat;
        if ((c.ph += this.chatF) >= 1) {
          c.ph -= 1;
          c.k = 0.25 + 1.1 * Math.abs(n2);
        }
        c.a += (c.k * (1 - c.ph) - c.a) * 0.02;
        mid += this.rub.run(nz) * c.a * this.gRub * 0.62;
      }
      if (this.gKnee > 0.004) {
        // the puck rides from stone to stone, so the scrape is made of grains
        if (Math.abs(n2) > 0.985) this.rasp += 0.5 + 0.8 * Math.abs(nz);
        this.rasp *= 0.991;
        const x = nz * (0.25 + Math.min(1.6, this.rasp));
        aside += (this.puck[0].run(x) + this.puck[1].run(x) * 0.7) * this.gKnee * 0.17;
      }
      if (this.front.lvl > 0.002) mid += this.front.run(nz) * 0.95;
      if (this.rear.lvl > 0.002) {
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
      if (this.gWash > 0.002) mid += this.wash.run(nz) * this.gWash * (0.5 + 1.6 * Math.abs(this.gst[1])) * 0.55;
      // the wheel coming down again after each hop
      if (this.hop > 0.01 && !this.landed) {
        this.blow += this.hop * 0.06;
        this.landed = 1;
      } else if (this.hop <= 0.01) this.landed = 0;
      // --- kerb: ridges under the wheels, thumps below and rattling bodywork above
      if (this.kerb || this.blow > 0.0001) {
        let hit = 0;
        if (this.kerb) {
          // the front wheel, then the back one, a wheelbase later and heavier
          const was = this.ridge;
          if ((this.ridge += clamp(p.v / 1.15, 6, 70) / sr) >= 1) {
            this.ridge -= 1;
            hit = 0.55 + 0.3 * rnd();
          } else if (was < 0.27 && this.ridge >= 0.27) hit = 0.75 + 0.35 * rnd();
        }
        // a tyre rolls up and over each ridge, so the blow is round and not a spike
        this.blow = this.blow * this.blowK + hit;
        this.push += (this.blow - this.push) * this.blowA;
        const x = this.push * (1 + 0.5 * nz);
        low += this.thud.run(x) * 0.85;
        mid += this.box.run(x) * 1.7 + (this.rattle[0].run(x) + this.rattle[1].run(x) * 0.8) * 1.5;
      } else if (this.push) {
        // left ringing, these would start the next blow with the end of the last one
        this.push = 0;
        for (const b of [this.thud, this.box, ...this.rattle]) b.a = b.b = 0;
      }
      // --- off the road
      if (this.lumps > 0) {
        // the ground is never flat: soft blows from below, no two alike
        if (Math.abs(n2) < this.lumps) this.lump += 0.2 + 0.7 * Math.abs(nz) ** 2;
        this.lump *= this.lumpK;
        this.lumpS += (this.lump - this.lumpS) * this.lumpA;
        const g = this.lumpS,
          e = Math.max(this.stones, this.turf);
        low += (this.earth[0].run(g * (1 + nz)) + this.earth[1].run(g * (1 + nz)) * 0.8) * e * (0.48 + 0.3 * this.stones);
        if (this.turf > 0.01) mid += this.swish.run(nz) * this.turf * (0.2 + 0.5 * g) * 0.3;
        if (this.stones > 0.01) {
          if (Math.abs(n2) > 1 - this.grains) this.gr += 0.2 + 1.5 * Math.abs(nz) ** 4;
          this.gr *= this.grK;
          this.grS += (this.gr - this.grS) * this.grA;
          const x = this.grS * nz;
          let y = this.crunch[0].run(x) + this.crunch[1].run(x) * 0.5;
          // now and then a stone finds the belly pan
          if (Math.abs(rnd()) < this.knocks) this.nk = 0.4 + 0.9 * Math.abs(nz);
          y += (this.belly[0].run(this.nk) + this.belly[1].run(this.nk) * 0.8) * 1.3;
          this.nk *= 0.9;
          mid += y * this.stones * 0.1;
        }
      }
      // --- a fallen bike scraping along
      if (this.gFall > 0.005) {
        this.bt = (this.bt || 0) + (this.bite - (this.bt || 0)) * 0.004;
        const x = nz * this.bt,
          k = this.slap ? this.slap * (1 + n2) : 0;
        this.slap = this.slap > 0.01 ? this.slap * 0.992 : 0;
        mid +=
          ((this.peg[0].run(x) + this.peg[1].run(x) * 0.9 + this.peg[2].run(x) * 0.6) * 0.95 +
            this.shell[0].run(x * 0.5 + k) * 0.8 +
            this.shell[1].run(x * 0.4 + k) * 0.7) *
          this.gFall *
          1.05;
      }
      if (this.clack > 0.01) {
        mid += this.latch.run(nz * this.clack) * 0.5;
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
      const both = (mid + low) * 0.5,
        knee = aside * 0.5;
      for (let q = 0; q < 2; q++) {
        const s = air[q],
          x = q ? n2 : nz * 0.4 + rnd() * 0.917;
        s.n += (x - s.n) * 0.12;
        const w = s.low.run(s.n) * gLow + s.mid.run(x) * gMid + s.top.run(x) * gTop,
          z = w * ear[q] + road[q].run(x) * gRoad + (q ? n2 : nz) * gSpray + both + knee * (q ? nearR : nearL);
        // the hardest blows are rounded off here, so that they don't push everything else down
        (q ? R : L)[i] =
          z > 0.55 ? 0.55 + 0.45 * Math.tanh((z - 0.55) * 2.2) : z < -0.55 ? -0.55 + 0.45 * Math.tanh((z + 0.55) * 2.2) : z;
      }
    }
  }
}

// What a bike other than yours drags past besides its engine: torn air, humming tyres, and the howl of its brakes.
export class PassCore {
  constructor(sr) {
    this.sr = sr;
    this.v = this.tv = this.brk = this.tbrk = this.turn = this.slur = this.wet = 0;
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
      let y = this.air.run(nz) * w * w * 0.22 + this.tyre.run(nz) * w * (0.07 + 0.16 * this.wet);
      if (q > 0.02) {
        this.turn += rot / this.sr;
        this.turn -= this.turn | 0;
        this.slur += nz * 0.3 - this.slur * 0.0016;
        const h = Math.sin(this.turn * TAU * 24 + this.slur);
        y += (this.howl.run(h * 0.35 + nz) * 0.1 + this.disc.run(nz * (0.6 + 0.6 * Math.max(0, h))) * 0.04) * q;
      }
      out[i] += y;
    }
  }
}
