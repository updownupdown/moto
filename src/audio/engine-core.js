// The engine voice, built the way the sound is made. Every cylinder sends a pressure pulse down its own pipe; the pipes meet in a
// collector, where part of each pulse turns back; a tailpipe with an open end lets the rest out. The airbox breathes over the
// rider's knees, gears whine, valves tick, and no two firings are quite alike.
const TAU = Math.PI * 2;
// firing order in crank degrees, which cylinders share a collector, pipe lengths in seconds one way, the note of the airbox, and what the
// silencer and bodywork favour: three frequencies, each with its boost in decibels
const KINDS = [
  // 0: 90 degree V4, twin pulses: a hard, uneven bark
  {
    fire: [0, 90, 360, 450],
    bank: [0, 1, 0, 1],
    pair: 1,
    pipe: [0.00098, 0.00106, 0.00101, 0.00109],
    tail: [0.00135, 0.0016],
    top: 17000,
    box: 310,
    tone: [700, 3, 2000, 3, 4200, 4],
    gain: 1.3,
  },
  // 1: crossplane inline four: deep, with a beat to it
  {
    fire: [0, 270, 450, 540],
    bank: [0, 0, 0, 0],
    pipe: [0.00118, 0.00124, 0.00121, 0.00127],
    tail: [0.0019, 0.0019],
    top: 17000,
    box: 270,
    tone: [540, 5.5, 1450, 3.5, 3600, 3],
    gain: 1.12,
  },
  // 2: inline four firing evenly: one clean scream
  {
    fire: [0, 180, 360, 540],
    bank: [0, 0, 0, 0],
    pipe: [0.00092, 0.00094, 0.00095, 0.00093],
    tail: [0.00125, 0.00125],
    top: 17000,
    box: 340,
    tone: [1050, 3, 2700, 7, 5200, 6],
    gain: 1.55,
  },
  // 3: a single: one hard bark every second turn
  {
    fire: [0],
    bank: [0],
    pipe: [0.0015],
    tail: [0.0021, 0.0021],
    top: 13000,
    box: 220,
    tone: [620, 4, 1900, 5, 4200, 5],
    gain: 1.32,
  },
  // 4: a triple firing evenly: a hollow howl
  {
    fire: [0, 240, 480],
    bank: [0, 0, 0],
    pipe: [0.00126, 0.0013, 0.00134],
    tail: [0.0018, 0.0018],
    top: 13800,
    box: 255,
    tone: [760, 3, 2100, 5, 4200, 5],
    gain: 0.98,
  },
  // 5: a V4 that fires in two close pairs: a loping thud that hardens into a rasp
  {
    fire: [0, 70, 360, 430],
    bank: [0, 1, 0, 1],
    pair: 1,
    pipe: [0.00108, 0.00114, 0.0011, 0.00117],
    tail: [0.0015, 0.00155],
    top: 17000,
    box: 290,
    tone: [600, 5, 1750, 6.5, 3900, 3],
    gain: 1.02,
  },
  // 6: a V4 with its firings spread wide: smoother, with a growl under it
  {
    fire: [0, 180, 450, 630],
    bank: [0, 0, 1, 1],
    pipe: [0.00101, 0.00104, 0.00106, 0.00103],
    tail: [0.00142, 0.0017],
    top: 17000,
    box: 325,
    tone: [860, 4, 2350, 4, 4600, 5.5],
    gain: 1.05,
  },
];
const N = 512,
  M = N - 1;
const line = () => ({ b: new Float32Array(N), w: 0 });
const tap = (q, d) => {
  const p = q.w - d + N,
    i = p | 0,
    f = p - i;
  return q.b[i & M] * (1 - f) + q.b[(i + 1) & M] * f;
};
const put = (q, x) => {
  q.b[q.w] = x;
  q.w = (q.w + 1) & M;
};
// no two cylinders of an engine are quite equal
const TRAIT = [1, 0.93, 1.02, 0.9];
export class EngineCore {
  constructor(sr, lite = false) {
    this.sr = sr;
    this.lite = lite;
    // Every filter below was tuned by ear and by measurement at 48 kHz. An engine has nothing to say above some 8 kHz, so it runs at half that
    // rate, and these turn each setting into the one that sounds the same there.
    const r = (this.r = 48000 / sr),
      at = a => 1 - (1 - a) ** r;
    this.nq = 1 / Math.sqrt(r);
    this.q = {
      n1: at(0.3),
      n2: at(0.75),
      n3: at(0.25),
      jet: at(0.02),
      end: at(0.34),
      sil: at(0.22), // viscous / silencer damping inside tailpipe reflections
      hx: at(0.0028), // ~21 Hz DC blocker so low-end chest survives
      deep: at(0.026),
      wide: at(0.6),
      slide: at(0.02),
      heatUp: at(0.000035),
      heatDn: at(0.000018),
    };
    this.at = [0, 0, 0, 0];
    this.g0 = this.g1 = 0.0022 * sr;
    this.ph = Math.random() * 720;
    this.rpm = this.trpm = 4000;
    this.load = this.tload = 0;
    this.cut = this.tcut = 0;
    this.pitch = this.tp = 1;
    this.face = this.tface = 0; // which end of the bike you hear: 1 the intakes at the front, -1 the pipes at the back
    this.gearw = 0;
    this.s = (Math.random() * 1e9) | 1;
    this.fwd = [0, 1, 2, 3].map(line);
    this.back = [0, 1, 2, 3].map(line);
    this.tf = [line(), line()];
    this.tb = [line(), line()];
    this.end = [0, 0];
    this.sil = [0, 0];
    this.was = [0, 0];
    this.gnd = line();
    this.x = [9e3, 9e3, 9e3, 9e3]; // crank degrees since each exhaust valve opened
    this.amp = [0, 0, 0, 0];
    this.mood = [0, 0, 0, 0]; // slow drift of each cylinder
    this.n1 = this.n2 = this.n3 = this.n4 = this.jet = 0;
    this.bx = this.by = this.bx2 = this.by2 = 0;
    this.kick = 0;
    this.hard = [0, 0, 0, 0]; // how sharply each pulse starts
    this.coast = 0; // off the gas with the revs up: the engine is being used as a brake
    this.crackle = 0;
    this.heat = 0.35; // exhaust gas thermal state (0..1): shifts speed of sound in pipes
    this.drop = this.slide = this.cutStep = this.turnC = 0;
    this.blip = this.tblip = this.wasBlip = 0;
    // fixed-size pool of 6 simultaneous exhaust pops (zero audio-thread allocations)
    this.popAmp = new Float32Array(6);
    this.popT = new Float32Array(6);
    this.popF = new Float32Array(6);
    this.popD = new Float32Array(6);
    this.popB = new Uint8Array(6);
    this.popSlot = 0;
    this.popA = this.snap = this.thump = this.thumpS = this.thumpP = 0;
    this.wob = this.wv = this.tug = 0;
    this.w1 = this.w2 = 0;
    this.sway = Math.random() * 6;
    this.lvl = 0;
    // one tone control and one last filter for each ear
    this.hx = [0, 0];
    this.lo = [0, 0];
    this.lp = [0, 0];
    this.lq = [0, 0];
    this.wide = 0;
    this.kind(0);
  }
  kind(k) {
    if (k === this.k) return;
    this.k = k;
    const K = (this.K = KINDS[k] || KINDS[0]);
    this.n = K.fire.length;
    this.top = K.top;
    this.dp = K.pipe.map(t => t * this.sr);
    this.dt = K.tail.map(t => t * this.sr);
    this.two = K.bank.includes(1);
    // collector admittance: tailpipe has larger cross-section than a single header primary
    this.yTail = 1.75;
    this.share = [0, 1].map(b => 2 / (K.bank.filter(q => q === b).length + this.yTail));
    this.bw = (TAU * K.box) / this.sr;
    this.bw2 = (TAU * Math.min(K.box * 2.75, this.sr * 0.32)) / this.sr;
    const [f1, g1, f2, g2, f3, g3] = K.tone,
      eq = () => [this.peak(f1, 0.8, g1 - 2.5), this.peak(f2, 0.9, g2 + 1), this.peak(f3, 0.8, g3 + 3.5)];
    this.eq = [eq(), eq()];
  }
  // clear all delay lines and filter states when a voice moves to a different bike
  reset(rpm = 4000, load = 0, pitch = 1) {
    this.rpm = this.trpm = rpm;
    this.load = this.tload = load;
    this.pitch = this.tp = pitch;
    this.cut = this.tcut = this.blip = this.tblip = this.wasBlip = 0;
    this.coast = this.crackle = this.slide = this.kick = this.drop = 0;
    this.thump = this.thumpS = this.thumpP = this.snap = this.popA = 0;
    this.heat = 0.3 + 0.4 * load;
    this.bx = this.by = this.bx2 = this.by2 = this.jet = this.wide = 0;
    this.n1 = this.n2 = this.n3 = this.n4 = 0;
    this.popAmp.fill(0);
    for (const q of [...this.fwd, ...this.back, ...this.tf, ...this.tb, this.gnd]) {
      q.b.fill(0);
      q.w = 0;
    }
    for (let i = 0; i < 4; i++) {
      this.x[i] = 9e3;
      this.amp[i] = 0;
      this.at[i] = 0;
    }
    for (let i = 0; i < 2; i++) {
      this.end[i] = this.sil[i] = this.was[i] = this.hx[i] = this.lo[i] = this.lp[i] = this.lq[i] = 0;
      for (const b of this.eq[i]) b.z1 = b.z2 = 0;
    }
  }
  peak(f, q, g) {
    const A = 10 ** (g / 40),
      w = (TAU * f) / this.sr,
      a = Math.sin(w) / (2 * q),
      c = Math.cos(w),
      a0 = 1 + a / A;
    return {
      b0: (1 + a * A) / a0,
      b1: (-2 * c) / a0,
      b2: (1 - a * A) / a0,
      a1: (-2 * c) / a0,
      a2: (1 - a / A) / a0,
      z1: 0,
      z2: 0,
    };
  }
  rnd() {
    let s = this.s;
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    this.s = s;
    return s / 2147483648;
  }
  spawnPop(amp, bank = -1) {
    const i = this.popSlot;
    this.popSlot = (i + 1) % 6;
    const u = this.rnd() * 0.5 + 0.5;
    this.popAmp[i] = amp;
    this.popT[i] = 0;
    // mix of deep muffler booms (140-260 Hz) and crisp header cracks (900-2200 Hz)
    this.popF[i] = u < 0.45 ? 140 + u * 260 : 850 + (u - 0.45) * 2400;
    this.popD[i] = u < 0.45 ? 110 + 90 * u : 240 + 220 * u;
    this.popB[i] = bank >= 0 ? bank : this.two ? (this.rnd() > 0 ? 1 : 0) : 0;
  }
  // a cylinder's exhaust valve opens, `deg` degrees ago
  spark(c, deg, ld) {
    const co = this.coast,
      K = this.K,
      die = () => this.rnd() * 0.5 + 0.5,
      wild = 0.03 + 0.04 * (1 - ld) + (K.pair ? 0 : 0.12 * co);
    this.mood[c] = this.mood[c] * 0.93 + this.rnd() * 0.37 * wild;
    let a = (0.58 + 0.42 * ld) * (1 + this.mood[c] + this.rnd() * wild) * TRAIT[c],
      hard = ld,
      late = 0;
    if (c === 0) this.turnC = (this.turnC + 1) & 15;
    // on part gas a V4 leans on one pair of cylinders and lets the other idle along, so every second turn of the crank is weaker
    if (K.pair && c > 1) a *= 1 - 0.685 * Math.min(1, (1 - ld) * 1.6) * (1 - co);
    // ignition cut: quickshifter drops spark cleanly; limiter/TC use a rhythmic pattern with jitter so it barks rather than buzzes
    const patCut =
      this.cut > 0.03 &&
      (this.gearing
        ? die() < this.cut * 1.05
        : ((this.cutStep = (this.cutStep + 1) & 7),
          ((this.cutStep * 3) & 7) / 8 < this.cut * 0.92 + (die() - 0.5) * 0.25));
    if (patCut) a *= this.gearing ? 0.2 : 0.38;
    else if (this.kick > 0) {
      // sparks come back to pipes full of unburnt fuel: a crisp crack and a low thump as the gear engages
      a *= 1 + 0.07 * this.kick;
      if (this.kick === 4) {
        this.thump = 0.14 + 0.14 * ld;
        if (ld > 0.35 && this.rpm > this.top * 0.45) this.popA = Math.max(this.popA, 0.28 + 0.32 * ld);
      }
      this.kick--;
    } else if (co > 0.02) {
      // With the gas shut the engine keeps cylinders firing symmetrically across banks and stumbles along on overrun.
      let k;
      const keep = K.pair
        ? c === 0 || c === 3 // bank 0 + bank 1 balanced stereo on V4s
        : this.n > 3
          ? c === 0 || c === 2
          : this.n === 3
            ? c !== this.turnC % 3
            : true;
      if (keep) {
        if (this.drop > 0) this.drop--;
        else if (die() < 0.024) this.drop = die() < 0.5 ? 2 : 1;
        k = this.drop > 0 ? 0.32 : (c >= 2 ? 0.95 : 1) + 0.06 * this.rnd();
        hard = 0.45;
        // late firing on alternate active cylinder creates the hollow overrun lope
        if (c === 2 || (K.pair && c === 3) || (this.n === 3 && c === 1)) late = 24 * co;
      } else {
        k = 0.07 + 0.06 * this.rnd();
        hard = 0.3;
      }
      a *= 1 + (k - 1) * co;
      hard = ld + (hard - ld) * co;
      // unburnt fuel lights up in the hot pipe, most of all right after closing the throttle or downshifting
      if (die() < 0.0018 + 0.065 * this.crackle * this.crackle)
        this.popA = Math.max(this.popA, 0.22 + 0.85 * die() ** 2.4 * (0.45 + 0.55 * this.crackle));
    }
    // ticking over, each firing is a crack of its own, and some come out weak
    const slow = Math.max(0, 1 - (this.rpm / this.top) * 2.4);
    if (slow > 0) {
      a *= 1 + slow * (0.5 + 0.55 * this.rnd());
      hard = Math.max(hard, 0.8 * slow);
    }
    this.x[c] = deg + this.rnd() * (0.2 + 0.2 * (1 - ld)) - late;
    this.amp[c] = a;
    this.hard[c] = hard;
  }
  render(out, n, right) {
    const sr = this.sr,
      K = this.K,
      N1 = this.n,
      lite = this.lite,
      k = 1 - Math.exp(-1 / (sr * (lite ? 0.018 : 0.007))),
      kc = 1 - Math.exp(-1 / (sr * 0.002)),
      { fire, bank } = K,
      { x, amp, fwd, back, tf, tb, end, sil, was, dp, dt, share, at: here, r, q: Q, yTail } = this,
      r1 = r - 1;
    // the road under the bike sends a copy back a moment later, and that moment keeps changing
    this.sway += (0.9 * n) / sr;
    const w1 = Math.sin(this.sway),
      w2 = Math.sin(this.sway * 2.7),
      g0 = (sr * (0.0021 + 0.00035 * w1 + 0.0002 * w2) - this.g0) / n,
      g1 = (sr * (0.00245 - 0.0003 * w1 + 0.0002 * w2) - this.g1) / n;
    for (let i = 0; i < n; i++) {
      // between gears the crank slides down to its new speed, a little slower than the gearbox changes
      this.slide += ((this.tcut > 0.95 ? 1 : 0) - this.slide) * (this.tcut > 0.95 ? Q.slide : 1 / (sr * 0.09));
      this.rpm += (this.trpm - this.rpm) * (this.slide > 0.05 && this.trpm < this.rpm ? 1 / (sr * 0.05) : k);
      this.load += (this.tload - this.load) * k;
      if (this.tload < 0.1 && this.load > 0.3) this.crackle = 1; // just closed: the pipe is still full
      this.crackle *= 1 - 1.7 / sr;
      this.coast += ((this.tload < 0.12 && this.rpm > this.top * 0.3 ? 1 : 0) - this.coast) * k * 0.2;
      this.blip += (this.tblip - this.blip) * k * (this.tblip > this.blip ? 0.55 : 0.18);
      if (this.wasBlip > 0.35 && this.tblip < 0.1) {
        this.crackle = Math.max(this.crackle, 0.8);
        this.popA = Math.max(this.popA, 0.28 + 0.35 * (this.rnd() * 0.5 + 0.5));
      }
      this.wasBlip = this.tblip;
      if (this.cutting && this.tcut < 0.5) this.kick = 4;
      this.cutting = this.tcut > 0.95;
      if (this.cutting) this.gearing = true;
      else if (this.cut < 0.05) this.gearing = false;
      this.cut += (this.tcut - this.cut) * kc;
      this.pitch += (this.tp - this.pitch) * k;
      this.face += (this.tface - this.face) * k * 0.3;
      const nz = this.rnd() * this.nq;
      // the crank never turns quite steadily
      this.wv += (nz * 0.02 - this.wv * 0.012 - this.wob * 0.00012) * r;
      this.wob += this.wv * 0.01 * r;
      // and the bike pulls against bumps and a squirming tyre, which bends the note and its strength a little
      this.tug += (nz * 0.055 - this.tug * 0.0016) * r;
      const strain = Math.max(-1, Math.min(1, this.tug * 0.75)),
        rpm = this.rpm * this.pitch * (1 + 0.14 * this.blip) * (1 + 0.0035 * strain * (0.3 + 0.7 * this.load)),
        hi = Math.min(1, rpm / this.top),
        step = ((rpm * 6) / sr) * (1 + Math.max(-0.006, Math.min(0.006, this.wob * 0.004))),
        ld = this.load,
        old = this.ph;
      // hot exhaust gas increases speed of sound -> shorter effective pipe delay -> brighter resonance under sustained load
      const heatT = Math.min(1, 0.15 + 0.85 * ld * (0.4 + 0.6 * hi));
      this.heat += (heatT - this.heat) * (heatT > this.heat ? Q.heatUp : Q.heatDn);
      const therm = 1 / (1 + 0.22 * this.heat);
      this.ph += step;
      if (this.ph >= 720) this.ph -= 720;
      // --- valves and pulses
      let s0 = 0,
        s1 = 0,
        inFlow = 0;
      for (let c = 0; c < N1; c++) {
        const f = fire[c];
        if ((old < f && this.ph >= f) || (this.ph < old && (f <= this.ph || f > old)))
          this.spark(c, this.ph >= f ? this.ph - f : this.ph + 720 - f, ld);
        const d = x[c];
        let p = 0;
        if (d < 0) x[c] = d + step;
        else if (d < 230) {
          // blow-down: constant-ish time window stretches in crank angle with RPM, sharper with load
          const rRise = (38 - 22 * this.hard[c]) * (0.85 + 0.3 * hi);
          p = d < rRise ? 0.5 - 0.5 * Math.cos((d / rRise) * Math.PI) : Math.exp((rRise - d) * 0.021);
          if (d < 200) p += (0.12 + 0.16 * ld) * Math.sin((d / 200) * Math.PI);
          p *= amp[c];
          p *= 1 + this.n3 * 0.24 * (0.4 + 0.6 * this.hard[c]); // turbulence rides on the pulse
          x[c] = d + step;
        }
        // intake stroke sits ~360 deg opposite exhaust blow-down: drives the airbox resonator
        let inD = this.ph - f + 360;
        if (inD >= 720) inD -= 720;
        else if (inD < 0) inD += 720;
        if (inD < 185) inFlow += Math.sin((inD / 185) * Math.PI) * (0.55 + 0.45 * TRAIT[c]);
        // down the pipe, and back up from the collector
        const pd = dp[c] * therm,
          up = tap(back[c], pd);
        put(fwd[c], p + up * 0.72);
        const at = tap(fwd[c], pd);
        here[c] = at;
        if (bank[c]) s1 += at;
        else s0 += at;
      }
      // --- overlapping exhaust pops in a fixed 6-slot pool (per bank)
      if (this.popA > 0) {
        this.spawnPop(this.popA);
        if (this.crackle > 0.55 && this.rnd() > 0.68) this.spawnPop(this.popA * 0.62); // occasional double-pop cluster
        this.popA = 0;
      }
      let pop0 = 0,
        pop1 = 0;
      this.snap *= 1 - 60 / sr;
      for (let j = 0; j < 6; j++) {
        const pa = this.popAmp[j];
        if (pa <= 0) continue;
        const t = (this.popT[j] += 1 / sr),
          dec = this.popD[j],
          v = pa * (Math.exp(-t * (dec * 2.1)) * (0.3 + 1.15 * this.n1) + 0.45 * Math.exp(-t * dec) * Math.sin(t * TAU * this.popF[j]));
        if (this.popB[j]) pop1 += v;
        else pop0 += v;
        this.snap = Math.max(this.snap, Math.min(1, pa) * Math.exp(-t * 90));
        if (t > 0.045) this.popAmp[j] = 0;
      }
      // --- collectors and tailpipes
      let ex = 0,
        wd = 0;
      for (let b = 0; b < (this.two ? 2 : 1); b++) {
        const td = dt[b] * therm,
          home = tap(tb[b], td),
          J = share[b] * ((b ? s1 : s0) + yTail * home);
        for (let c = 0; c < N1; c++) if (bank[c] === b) put(back[c], (J - here[c]) * 0.84);
        put(tf[b], J - home + (b ? pop1 : pop0));
        const o = tap(tf[b], td);
        // open end reflects low frequencies inverted; silencer damping softens upper harmonics on the return wave
        end[b] += (o - end[b]) * Q.end;
        sil[b] += (end[b] - sil[b]) * Q.sil;
        put(tb[b], sil[b] * -0.78);
        const e = ((o - was[b]) * 1.45) / r + o * 0.6;
        ex += e;
        wd += b ? -e : e;
        was[b] = o;
      }
      // strong pulses pile up into something close to a shock wave
      ex = Math.tanh(ex * (0.48 + 0.52 * Math.max(ld, 0.72 * this.coast)) + 0.09 * ex * ex) * 1.28;
      // --- airbox: intake-phase gulps through main Helmholtz cavity + velocity-stack runner mode
      this.n1 += (nz - this.n1) * Q.n1;
      this.n4 += (nz - this.n4) * Q.n3;
      this.n3 += (this.n4 * 2.2 - this.n3) * Q.n3;
      const open = ld * ld * 0.55 + ld * 0.45,
        gulp = (inFlow * 0.3 + this.n1 * (0.45 + inFlow * 0.7) * 0.48) * open * (0.32 + 0.68 * hi),
        damp = 0.72 - 0.28 * open; // open throttle rings deeper in the airbox
      this.bx += this.bw * this.by;
      this.by += this.bw * (gulp - this.bx - this.by * damp);
      this.bx2 += this.bw2 * this.by2;
      this.by2 += this.bw2 * (gulp * 0.55 - this.bx2 - this.by2 * 0.42);
      // gas tears itself apart as it leaves the pipes: a roar that follows the flow
      this.jet += (Math.abs(ex) - this.jet) * Q.jet;
      ex += this.n3 * this.jet * 0.38;
      if (this.thump > 0.004) {
        this.thump *= 1 - 38 / sr;
        this.thumpS += (this.thump - this.thumpS) * (180 / sr);
        this.thumpP += (TAU * 92) / sr;
        ex += this.thumpS * Math.sin(this.thumpP) * 1.1;
      } else this.thumpP = 0;
      const fc = this.face,
        intake = this.bx * 0.34 + this.bx2 * 0.16 + this.n1 * open * hi * 0.055;
      let y = ex * (0.62 + 0.22 * ld) * (1 - 0.46 * fc) + intake * (1 + 1.15 * fc);
      if (!lite) {
        // --- gears, cams, chain
        this.w1 += (rpm / 60) * (31 / sr);
        this.w1 -= this.w1 | 0;
        this.w2 += (this.gearw * (1 + this.wob * 0.0007)) / sr;
        this.w2 -= this.w2 | 0;
        this.n2 += (nz - this.n2) * Q.n2;
        const t2 = Math.max(0, Math.sin((this.ph / 720) * TAU * N1 * 2)) ** 2,
          t4 = t2 * t2,
          tick = t4 * t4 * t4;
        y +=
          (Math.sin(this.w1 * TAU) * 0.008 * hi + Math.sin(this.w2 * TAU) * 0.011 * (0.4 + 0.6 * ld + 0.25 * this.coast)) *
            (0.3 + 0.7 * hi) +
          (nz - this.n2) * (0.014 + 0.065 * tick) * (0.55 + 0.45 * hi);
      }
      put(this.gnd, y);
      this.g0 += g0;
      this.g1 += g1;
      const slow = Math.max(0, 1 - hi * 2.4),
        shut = (1 - Math.min(1, ld * 1.6)) * (1 - slow) * (1 - this.blip) * (1 - this.snap), // gas closed with the revs up; a pop or a blip cuts through
        // pulling hard out of a slow corner: more chest, less edge, until the revs climb
        deep = (1 - slow) * (1 - Math.max(0, Math.min(1, (hi - 0.5) * 3.2))) * (0.25 + 0.75 * ld) * (N1 > 1 ? 1 : 0.4), // a single has chest enough
        dl = (0.32 + 0.32 * (0.5 * Math.max(ld, slow) + 0.5 * hi)) * (1 - 0.22 * fc) * (1 - 0.3 * shut),
        sf =
          0.045 +
          0.025 * shut +
          0.085 * Math.max(ld, 0.5 * this.snap, 0.7 * this.blip) +
          0.32 * slow +
          0.1 * Math.max(0, fc + 0.5),
        loud =
          (1.12 + 3.4 * slow + 0.33 * hi) *
          (1 + 0.9 * shut) *
          (1 + 0.78 * Math.min(1, ld * 1.4) * (1 - slow)) *
          (1 - 0.22 * Math.min(1, this.slide * 1.6)) *
          K.gain *
          0.92 *
          (1 + 0.09 * strain),
        dull = dl * (r - r1 * dl),
        sg = Math.min(0.62, sf * 1.85 * (1 - 0.12 * deep)),
        soft = sg * (r - r1 * sg);
      // two ears: each tailpipe leans to its own side, and the copy off the road reaches one ear before the other
      this.wide += ((this.two ? wd : 0) * 0.22 - this.wide) * Q.wide;
      for (let q = 0; q < (right ? 2 : 1); q++) {
        let z = y + (right ? (q ? -this.wide : this.wide) : 0) + tap(this.gnd, q ? this.g1 : this.g0) * 0.42;
        for (const b of this.eq[q]) {
          const o = b.b0 * z + b.z1;
          b.z1 = b.b1 * z - b.a1 * o + b.z2;
          b.z2 = b.b2 * z - b.a2 * o;
          z = o;
        }
        this.hx[q] += (z - this.hx[q]) * Q.hx;
        z -= this.hx[q];
        this.lo[q] += (z - this.lo[q]) * Q.deep;
        z += this.lo[q] * 0.72 * deep;
        this.lp[q] += (z - this.lp[q]) * dull;
        this.lq[q] += (this.lp[q] - this.lq[q]) * soft;
        const o = this.lq[q] * loud * 0.74 + this.n1 * shut * 0.01;
        // wider linear headroom before soft saturation preserves dynamic punch between partial gas, WOT and shift cracks
        const m = o < 0 ? -o : o;
        (q ? right : out)[i] = m < 0.64 ? o : (o < 0 ? -1 : 1) * (0.64 + 0.36 * Math.tanh((m - 0.64) * 2.2));
      }
    }
  }
}

// Runs an engine at half the rate of the sound card and draws straight lines between its samples.
export class Doubled {
  constructor(core) {
    this.core = core;
    this.a = new Float32Array(64);
    this.b = new Float32Array(64);
    this.la = this.lb = 0;
  }
  render(L, R, extra) {
    const n = L.length >> 1;
    if (this.a.length !== n) {
      this.a = new Float32Array(n);
      this.b = new Float32Array(n);
    }
    const { a, b } = this;
    this.core.render(a, n, R ? b : undefined);
    if (extra) extra.render(a, n, this.core.pitch);
    let l = this.la;
    for (let i = 0; i < n; i++) {
      const x = a[i];
      L[2 * i] = (l + x) * 0.5;
      L[2 * i + 1] = l = x;
    }
    this.la = l;
    if (!R) return;
    l = this.lb;
    for (let i = 0; i < n; i++) {
      const x = b[i];
      R[2 * i] = (l + x) * 0.5;
      R[2 * i + 1] = l = x;
    }
    this.lb = l;
  }
}
