// Motorcycle dynamics. Single-track planar model (vx, vy, yaw rate) with a real lean degree of freedom, combined-slip tyres with
// camber thrust, load transfer, wheelie/stoppie pitch, a rear wheel with its own spin, six-speed gearbox and rider aids.
// The virtual rider holds the lean the player asks for; when the tyres can't supply the cornering force, the bike falls: lowside or highside.
import { SURF } from './track.js';
import { TOP } from './classes.js';
const G = 9.81,
  { sin, cos, tan, atan, atan2, abs, min, max, sqrt, sign, hypot, PI, exp } = Math;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const LEAN = 1.1; // the furthest a rider will ask for, radians
const C = 1.45,
  B = 1.885,
  KP = 0.105,
  AP = 0.135,
  CG = 0.062; // tyre shape, peak slip ratio, peak slip angle, camber gain
const mf = r => sin(C * atan(B * r));
const mfInv = f => tan(Math.asin(clamp(f, -0.985, 0.985)) / C) / B; // stable side only
export const WORN = 0.07; // grip lost by a finished tyre
const SIDE = 0.8; // share of a corner's heat that stays in the shoulder on the road
// Tyre compounds against the medium: grip, rate of wear, and how readily they warm up
export const TYRES = {
  soft: { name: 'Soft', grip: 0.014, wear: 1.75, warm: 5, blurb: 'Soft tyres: the most grip early on, fading before the end' },
  medium: { name: 'Medium', grip: 0, wear: 1, warm: 0, blurb: 'Medium tyres: steady from start to finish' },
  hard: { name: 'Hard', grip: -0.007, wear: 0.55, warm: -3, blurb: 'Hard tyres: slow to warm up, strongest in the last laps' },
};
// cap: how far a full thumb leans, against the lean the tyres can hold (above 1 the front starts to slide)
// slip: how readily a tyre lets go once it is asked for too much, hold: how quickly the rider's knee and arms give up on a slide,
// kick: how hard the bike throws you when a sliding rear tyre grips again,
// enter: how far the rider lets the light rear tyre step out while braking into a corner
export const LEVELS = {
  rookie: {
    back: 5, // rewinds in a race
    cap: 0.94,
    sit: 0.4,
    bumps: 0.25,
    corner: 1,
    slip: 0.5,
    hold: 0,
    kick: 0.15,
    enter: 0,
    paint: 0.25,
    tyre: 0.15,
    lift: 0,
    tail: 0,
    name: 'Rookie',
    grip: 1.16,
    guard: 0.9,
    steer: 0.55,
    brake: 1,
    tc: 1.7,
    abs: 1,
    save: 2600,
    line: 2,
    pace: 0.68,
    blurb: 'Helps you brake and stay on the road. Hard to fall off',
  },
  club: {
    deep: 1.04, // a thumb can ask for this much more brake than the bike can use
    snatch: 0.4,
    greed: 0.22,
    back: 3,
    cap: 0.99,
    sit: 0.7,
    slip: 1.2,
    hold: 0.95,
    kick: 0.5,
    enter: 0.35,
    burn: 0.25,
    paint: 0.6,
    tyre: 0.5,
    lift: 0.05,
    tail: 0.018,
    name: 'Club',
    grip: 1.08,
    corner: 0.5,
    bumps: 0.6,
    steer: 0.15,
    brake: 0,
    tc: 1,
    abs: 1,
    save: 1500,
    line: 2,
    pace: 0.8,
    blurb: 'A real bike with a little forgiveness. The braking is yours',
  },
  pro: {
    deep: 1.1,
    snatch: 0.75,
    greed: 0.38,
    back: 1,
    cap: 1.03,
    corner: 0.2,
    bumps: 1,
    slip: 1.35,
    hold: 1.15,
    kick: 0.85,
    enter: 0.6,
    burn: 0.7,
    paint: 1,
    tyre: 1,
    lift: 0.05,
    tail: 0.04,
    name: 'Pro',
    grip: 1.04,
    steer: 0,
    brake: 0,
    tc: 0.6,
    abs: 0.8,
    save: 900,
    line: 1,
    pace: 0.9,
    blurb: 'Real grip, mild electronics. Crashes are on you',
  },
  elite: {
    deep: 1.15,
    snatch: 1,
    greed: 0.42,
    bumps: 1.2,
    back: 0,
    cap: 1.07,
    slip: 1.7,
    hold: 1.7,
    kick: 1.1,
    enter: 0.55,
    burn: 1,
    paint: 1,
    tyre: 1,
    lift: 0.06,
    tail: 0.06,
    name: 'Elite',
    grip: 1.03,
    steer: 0,
    brake: 0,
    tc: 0.3,
    abs: 0.6,
    save: 720,
    line: 0,
    pace: 0.95,
    blurb: 'Full simulation. The front will tuck, the rear will spin',
  },
};
const SURFP = [
  // grip, rolling drag (m/s2), bump amplitude
  { mu: 1, rr: 0.0, b: 0 },
  { mu: 0.97, rr: 0, b: 0.5 },
  { mu: 0.93, rr: 0, b: 0.12 },
  { mu: 0.52, rr: 1.0, b: 0.7 },
  { mu: 0.56, rr: 4.5, b: 1 },
];

export class Bike {
  constructor(track, aids = LEVELS.club, spec = TOP) {
    this.t = track;
    this.S = spec;
    this.k = spec.redline / 18000; // engine speeds below are written for the 1000 and scaled
    this.setAids(aids);
    this.p = {};
    this.ty = null;
    this.wet = 1;
    this.power = 1;
    this.weight = 0;
    this.reset(0, 0, 0);
  }
  setAids(a) {
    this.a = { ...a };
  }
  // Tyres: temperature (front, rear) and wear. Off the warmers they need a few corners; sliding heats and wears them, rain cools them.
  fitTyres(fresh, c = TYRES.medium, rate = 1) {
    this.ty = {
      fresh,
      c,
      rate,
      tf: fresh ? 98 : 82,
      tr: fresh ? 100 : 84,
      wf: 0,
      wr: 0,
      gf: 1,
      gr: 1,
      df: 0,
      dr: 0,
      ef: 0,
      er: 0,
    };
    this.tyres(0);
  }
  // Each shoulder has its own warmth and wear, held as half the difference between right and left (df, dr and ef, er): after a
  // run of left-handers the right side has gone cold, and the first right-hander has less to give.
  tyres(dt) {
    const y = this.ty,
      v = this.vx,
      k = this.a.tyre ?? 1,
      rain = 1 - this.wet,
      amb = max(12, 45 - 50 * rain),
      lo = max(45, 90 - 110 * rain - y.c.warm),
      n = (this.S.m * G) / 2;
    const side = sign(this.phi) * clamp(abs(this.phi) / 0.45, 0, 1);
    if (!this.crashed) {
      const heat = (u, N, sl) => min(1.4, u) ** 1.4 * (N / n) * (0.35 + v / 90) * 6.8 + sl,
        cool = T => (T - amb) * (0.01 + v * 0.00042) + max(0, T - 112) ** 2 * 0.006,
        dCool = 0.015 + v * 0.0003 + rain * 0.02;
      const qf = heat(this.usedF, this.nf, 0) * (0.8 + 0.6 * this.brk),
        qr = 0.86 * heat(this.usedR, this.nr, clamp(abs(this.slipR) - 0.1, 0, 0.15) * 28);
      y.tf += (qf - cool(y.tf)) * dt;
      y.tr += (qr - cool(y.tr)) * dt;
      y.df += (qf * side * SIDE - y.df * dCool) * dt;
      y.dr += (qr * side * SIDE - y.dr * dCool) * dt;
      if (!y.fresh) {
        const w = (q, T) => q * (1 + max(0, T - 118) * 0.05) * dt * 1.15e-4 * y.c.wear * y.rate;
        y.wf = min(1, y.wf + w(qf, y.tf));
        y.wr = min(1, y.wr + w(qr, y.tr) * 1.15);
        y.ef += w(qf, y.tf) * side * 0.6;
        y.er += w(qr, y.tr) * side * 0.6;
      }
    }
    const g = (T, w) =>
      1 + k * (y.c.grip - 0.06 * clamp((lo - T) / 34, 0, 1) ** 1.2 - 0.03 * clamp((T - 124) / 30, 0, 1) - WORN * w ** 1.25);
    y.lo = lo;
    y.gf = g(y.tf + y.df * side, clamp(y.wf + y.ef * side, 0, 1));
    y.gr = g(y.tr + y.dr * side, clamp(y.wr + y.er * side, 0, 1));
  }
  reset(s, d, v = 0) {
    const q = this.t.at(s, d);
    this.x = q.x;
    this.z = q.z;
    this.psi = atan2(q.tz, q.tx);
    this.vx = v;
    this.vy = 0;
    this.r = 0;
    this.phi = 0;
    this.dphi = 0;
    this.phiT = 0;
    this.pitch = 0;
    this.dpitch = 0;
    this.w = v / this.S.R;
    this.delta = 0;
    this.axf = 0;
    this.moved = 0; // the share of that force that has reached the tyres as weight
    this.snatch = 0; // how badly the brake was grabbed
    this.gasMax = 1;
    this.leanMax = this.muF = this.muR = 1.5;
    this.greed = 0; // the same for the gas
    this.best = 1; // the most brake the front can use right now
    this.ax = 0;
    this.ay = 0;
    this.gear = 1;
    while (this.gear < 6 && (v / this.S.R) * this.S.gears[this.gear] * 9.549 > 15500 * this.k) this.gear++;
    this.shiftT = 0;
    this.shiftDir = 0;
    this.rpm = this.S.idle;
    this.thr = 0;
    this.brk = 0;
    this.steer = 0;
    this.crashed = null;
    this.rider = null;
    this.slipR = 0;
    this.slipF = 0;
    this.spun = this.held = 0;
    this.aR = 0;
    this.aF = 0;
    this.surf = 0;
    this.bumpV = 0;
    this.squat = 0;
    this.low = 1; // the ride height device, down for the start
    this.dsquat = 0;
    this.drag = 1;
    this.tcCut = 0;
    this.limiter = 0;
    this.throwT = 0;
    this.i = Math.round(this.t.wrap(s) / this.t.ds) % this.t.n;
    this.project();
    this.s0 = this.p.s;
    this.sAt = this.p.s;
    this.dAt = this.p.d;
    this.dist = 0;
    this.time = 0;
    this.nf = this.nr = (this.S.m * G) / 2;
    this.load = 1;
    this.usedF = this.usedR = 0;
    this.assist = 0;
    this.wallHit = 0;
    this.offT = 0;
    this.skid = this.skew = this.washF = this.askB = this.tired = this.snap = this.eased = this.back = this.tail = this.dtail = 0;
    this.sit = this.lock = this.fyf = this.fyr = this.fx = 0;
    this.crashT = this.cv = this.cpsi = this.crashSide = this.cr = 0;
    this.shifted = this.legHint = this.lookYaw = this.cheer = 0;
  }
  project() {
    const o = this.p;
    this.t.project(this.x, this.z, this.i, o);
    this.i = o.i;
    const t = this.t;
    this.y = t.heightAt(o.s, o.d);
    const sf = t.surfaceAt(o.s, o.d);
    this.surf = sf;
    this.slope = t.lerp(t.slope, o.s);
    this.bank = abs(o.d) < t.hw + 14 ? t.lerp(t.bank, o.s) : 0;
    this.kv = t.lerp(t.kv, o.s);
    this.sAt = o.s;
    this.dAt = o.d;
    this.hrel = atan2(sin(this.psi) * o.tx - cos(this.psi) * o.tz, cos(this.psi) * o.tx + sin(this.psi) * o.tz);
  }
  // Lean that keeps the bike on the racing line plus an offset: line curvature ahead + damped correction of position and heading.
  // Used by the steering aid, rivals and the test pilot.
  lineLean(offset = 0, lineW = 1, w = 1.35) {
    const t = this.t,
      v = max(this.vx, 4),
      s = this.p.s,
      hw = t.hw - 0.6,
      T = 0.26,
      sa = s + v * T,
      st = 5;
    const ref = clamp(t.lerp(t.off, s) * lineW + offset, -hw, hw),
      r1 = clamp(t.lerp(t.off, s + st) * lineW + offset, -hw, hw),
      r0 = clamp(t.lerp(t.off, s - st) * lineW + offset, -hw, hw);
    const e = this.p.d - ref,
      ed = v * sin(this.hrel + atan2(this.vy, v)) - (v * (r1 - r0)) / (2 * st),
      kl = lineW * t.lerp(t.kl, sa) + (1 - lineW) * t.lerp(t.k, sa);
    const a = v * v * kl - G * this.bank - clamp(w * w * e + 2 * 0.95 * w * ed, -9, 9);
    return clamp(atan(a / G), -LEAN, LEAN);
  }
  step(dt, inp) {
    if (this.crashed) return this.tumble(dt);
    const S = this.S,
      K = this.k,
      A = this.a,
      sp = SURFP[this.surf],
      v = max(this.vx, 0.01);
    this.time += dt;
    // in the rain, kerbs and painted lines are far slicker than the tarmac between them
    const soak = this.wet < 0.99 ? clamp((1 - this.wet) / 0.25, 0, 1) * (A.paint || 0) : 0,
      side = this.t.hw - abs(this.p.d || 0);
    this.slick = soak && (this.surf === SURF.KERB || (this.surf === SURF.ROAD && side > 0.14 && side < 0.4)) ? soak : 0;
    const paint = 1 - (this.surf === SURF.KERB ? 0.2 : 0.17) * this.slick;
    // --- controls are eased the way a wrist and fingers move
    const ease = (c, t, up, dn) => c + clamp(t - c, -dn * dt, up * dt);
    this.thr = ease(this.thr, inp.thr, 5.5, 14);
    this.brk = ease(this.brk, inp.brk, inp.lean === undefined ? 9 : 3.6, 12); // rivals squeeze it on, a thumb may snatch it
    const thr = this.brk > 0.05 ? min(this.thr, max(0, 1 - this.brk * 3)) : this.thr;
    // --- requested lean
    const off = this.surf >= SURF.GRASS;
    let lm =
      LEAN *
      (off ? clamp((v - 0.6) / 7.5, 0.14, 1) * 0.62 : clamp((v - 1.5) / 13, 0, 1)) *
      (this.wet < 1 ? 0.55 + 0.45 * this.wet : 1);
    if (A.cap && inp.lean === undefined)
      lm = min(
        lm,
        atan(
          1.62 *
            A.grip *
            sp.mu *
            paint *
            this.wet *
            (this.ty ? min(this.ty.gf, this.ty.gr) : 1) *
            (A.cap > 1 ? 1 + (A.cap - 1) * this.wet ** 3 : A.cap) +
            abs(this.bank) * 0.8,
        ),
      );
    // tyres can't brake hard and corner hard at once: a forgiving bike gives up some lean by itself, and more once the tail is out
    if (A.corner) lm -= A.corner * (0.15 * this.brk + 0.3 * clamp((abs(this.vy) / v - 0.11) * 5, 0, 1));
    lm = max(off ? 0.14 : 0.04, lm);
    this.most = lm;
    this.nudge = 0;
    let want = inp.lean !== undefined ? clamp(inp.lean, -lm, lm) : clamp(inp.steer, -1, 1) * lm;
    if (A.steer > 0 && inp.lean === undefined) {
      const near = clamp(1.6 - (abs(this.p.d) / this.t.hw) * 0.6, 0, 1),
        as = this.assist;
      want = clamp(want * (1 - A.steer * 0.25) + as * A.steer * near, -lm, lm);
      if (A.guard) {
        // a hand on your shoulder: if the bike is about to run out of road, the help grows until it isn't
        const T = 0.85,
          run = v * sin(this.hrel + atan2(this.vy, v)),
          then = this.p.d + run * T + 0.5 * (G * tan(want) - v * v * this.t.lerp(this.t.k, this.p.s + v * T * 0.5)) * T * T;
        this.nudge = A.guard * clamp((abs(then) - this.t.hw + 0.9) / 1.8, 0, 1) * min(1, abs(as - want) * 6);
        want += (as - want) * A.guard * clamp((abs(then) - this.t.hw + 0.9) / 1.8, 0, 1);
      }
    }
    this.steer = lm > 0.01 ? want / lm : 0;
    // The bike answers the gas in a lean: drive stands it up and it runs wide, a closed throttle lets it drop in and tighten its line,
    // and a hard squeeze on the front brake makes it want to sit up.
    if (inp.lean === undefined) {
      const drive = clamp(this.axf / 9, 0, 1) * this.thr,
        coast = this.thr < 0.08 && this.brk < 0.05 ? 1 : 0;
      this.sit += (0.085 * drive + 0.075 * max(0, this.brk - 0.25) - 0.03 * coast - this.sit) * min(1, dt * 7);
      want *= 1 - this.sit * (A.sit ?? 1) * clamp((v - 8) / 12, 0, 1);
    }
    // How fast it leans, in radians a second. The wheels are gyroscopes, so it gets heavier with speed. A loaded front tyre makes
    // it turn in quicker, so carry a little brake into the corner; with the gas on the front goes light and the bike is slow to answer.
    const front = this.nf / (this.nf + this.nr + 1),
      eager = clamp(1 + 0.62 * (front - 0.5) - 1.9 * max(0, front - 0.8), 0.8, 1.2),
      rate = (3.15 - 1.75 * clamp(v / 85, 0, 1)) * S.flick * eager;
    const p0 = this.phiT;
    const near = min(rate, 0.25 + Math.sqrt(24 * abs(want - this.phiT))); // and it settles into the lean rather than stopping dead
    this.phiT = ease(this.phiT, want, near, near);
    const roll = (this.phiT - p0) / dt;
    // --- vertical load, gravity along the road
    // advance along-track coords each substep so kerb ridges and rough patches do not alias at high speed
    {
      const al0 = this.hrel || 0,
        ch = cos(al0),
        sh = sin(al0);
      this.sAt = this.t.wrap((this.sAt ?? this.p.s ?? 0) + (this.vx * ch - this.vy * sh) * dt);
      this.dAt = (this.dAt ?? this.p.d ?? 0) + (this.vx * sh + this.vy * ch) * dt;
      this.surf = this.t.surfaceAt(this.sAt, this.dAt);
      this.slope = this.t.lerp(this.t.slope, this.sAt);
      this.bank = abs(this.dAt) < this.t.hw + 14 ? this.t.lerp(this.t.bank, this.sAt) : 0;
      this.kv = this.t.lerp(this.t.kv, this.sAt);
    }
    // bumps: patches of worn tarmac that load and unload the tyres, worst at speed
    {
      const s = this.sAt || 0,
        patch = clamp(0.35 + 0.65 * sin(s * 0.0137 + 1.7 * sin(s * 0.0041)), 0, 1);
      this.bumpV =
        (A.bumps || 0) *
        (this.t.rough || 0) *
        patch *
        clamp(v / 55, 0, 1) *
        (0.62 * sin(s * 0.71 + 1.9 * sin(s * 0.093)) + 0.38 * sin(s * 1.83 + 0.7));
    }
    // the ridges of a kerb shake the tyres, the more the further it leans on them
    if (this.surf === SURF.KERB)
      this.bumpV += (A.bumps || 0) * clamp(v / 40, 0, 1) * (0.5 + abs(this.phi)) * 0.8 * sin((this.sAt || 0) * 10.05);
    const bankA = atan(this.bank || 0),
      gz = max(1.5, (G * cos(bankA) + v * v * this.kv) * (1 + 0.085 * this.bumpV)),
      hB = S.h * (1 - (S.drop || 0) * this.low) * cos(this.phi),
      N = S.m * gz;
    this.load = gz / G;
    const L = S.lf + S.lr,
      dN = (S.m * this.moved * hB) / L,
      down = 0.5 * S.rho * 0.07 * S.wing * v * v;
    let Nf = (N * S.lr) / L - dN + down * 0.75,
      Nr = (N * S.lf) / L + dN + down * 0.25;
    const wheelie = this.pitch > 0.002,
      stoppie = this.pitch < -0.002;
    if (wheelie) {
      Nf = 0;
      Nr = N;
    }
    if (stoppie) {
      Nr = 0;
      Nf = N;
    }
    if (Nf < 0) {
      Nr += Nf;
      Nf = 0;
    }
    if (Nr < 0) {
      Nf += Nr;
      Nr = 0;
    }
    this.nf = Nf;
    this.nr = Nr;
    const mu = 1.62 * A.grip * sp.mu * paint * this.wet,
      ty = this.ty,
      muF = mu * 0.95 * (ty ? ty.gf : 1),
      // the clutch let go with the gas wide open lands the engine's own spin on the tyre: half gas until it rolls keeps the grip
      burn =
        this.gear === 1 && v < 17
          ? (A.burn || 0) * clamp((thr - 0.65) * 4, 0, 1) * clamp((17 - v) / 9, 0, 1) * clamp(1 - abs(this.phi) * 2, 0, 1)
          : 0,
      muR = mu * 1.02 * (ty ? ty.gr : 1) * (1 - 0.33 * burn);
    this.muF = muF;
    this.muR = muR;
    // --- slip angles
    const vs = max(v, 3),
      aF0 = atan2(this.vy + S.lf * this.r, vs),
      aR = -atan2(this.vy - S.lr * this.r, vs),
      cam = (CG * (this.phi - bankA)) / AP;
    // --- steering: the rider gives the front the slip the balance needs, plus yaw damping (which counter-steers slides by itself)
    const rBal = (gz * tan(clamp(this.phi, -1.25, 1.25)) + G * (this.bank || 0)) / vs,
      Mz = this.fx * S.h * sin(this.phi),
      need = Nf > 1 ? (S.m * gz * tan(this.phi) * S.lr - Mz) / L / (muF * Nf) : 0;
    // asked for more than it has, the front tyre lets go bit by bit: it runs wide and folds under. Easing off brings it back.
    const loose = (A.slip || 0) * this.wet ** 2.5, // in the rain a tyre lets go sooner, but more slowly
      ask = hypot(need, this.askB),
      ease1 = (this.phi - this.phiT) * sign(this.phi) > 0.02;
    this.washF = clamp(this.washF + (ask > 1 && !ease1 ? (ask - 1) * 9 * loose + 0.25 * loose : ease1 ? -5 : -2.2) * dt, 0, 1);
    const big = AP * 1.05 * (1 + 2.4 * this.washF);
    const want_aF = clamp((mfInv(need) * (1 + 2.4 * this.washF) - cam) * AP, -big, big),
      low = clamp(v / 6, 0, 1);
    // turning into a slide may push the front past its peak for a moment; that is a catch, not a loss of grip
    const asks = abs(want_aF / AP + cam),
      aFt = clamp(want_aF + (rBal - this.r) * clamp(9 / vs, 0.06, 0.5), (-3 - cam) * AP, (3 - cam) * AP);
    // At low speeds (especially recovering in sand/grass), riders turn the handlebars directly rather than waiting for high-speed lean
    const bar =
      inp.lean === undefined
        ? clamp(inp.steer, -1, 1) * (off ? 0.46 : 0.3) * clamp(1 - v / (off ? 14 : 9), 0, 1) * clamp(v / 1.2, 0, 1)
        : 0;
    const dT = clamp((aF0 + aFt) * low + bar, -0.58, 0.58);
    this.delta += clamp(dT - this.delta, -7 * dt, 7 * dt);
    const dl = this.delta,
      aF = dl - aF0;
    // --- brakes. Front first, rear trimmed to its load; aids keep the front from locking and the tail on the ground
    // cornering brakes: when the tail swings wide in a lean, the electronics let the pressure out before it comes round
    this.eases = (A.corner || 0) * clamp((abs(this.vy) / v - 0.09) * 7, 0, 1) * clamp(abs(this.phi) * 2 - 0.7, 0, 1);
    const brk = this.brk * (1 - 0.95 * this.eases),
      stop = v < 0.6 ? v / 0.6 : 1;
    let Ff = brk * S.m * G * 1.28 * stop,
      Fr = brk * S.m * G * 0.22 * stop * clamp(Nr / (N * 0.5), 0, 1);
    // backing it in: under braking the rear is light, and a little more of it on the way into the lean swings the tail out
    const swing =
        (A.enter || 0) *
        clamp((brk - 0.25) * 2.5, 0, 1) *
        clamp(abs(this.phi) * 4, 0, 1) *
        clamp((1 - abs(this.phi)) * 4, 0, 1) *
        clamp(2.4 - this.usedF, 0, 1) *
        clamp((v - 14) / 10, 0, 1) *
        (this.surf < 3 ? 1 : 0),
      tail = -atan2(this.vy, vs) * sign(this.phi);
    this.dtail += (clamp((tail - this.tail) / dt, -3, 3) - this.dtail) * min(1, dt * 30);
    this.tail = tail;
    const left = swing * 0.1 - tail - this.dtail * 0.22; // how much further it may go, looking a moment ahead
    this.back = swing > 0.02 ? clamp(0.55 + left * 11, 0, 1.2) * (this.slipR > -0.2 ? 1 : 0.3) : 0;
    if (swing > 0.02) Fr = left < -0.03 ? 0 : max(Fr, muR * Nr * this.back);
    const fyfN = min(1, abs(this.fyf) / (muF * Nf + 1)),
      capF = muF * Nf * sqrt(max(0.03, 1 - fyfN * fyfN)) * 0.97;
    const tf = (A.tail || 0) * clamp(1 - abs(this.phi) * 3.5, 0, 1) * clamp((v - 14) / 10, 0, 1),
      up = tf > 0.004 ? clamp((tf + this.pitch) / tf, 0, 1) : 0,
      tip = ((N * S.lr + down * 0.25 * L) / hB) * (0.985 - 0.03 * A.abs + 0.13 * up),
      dragNow = 0.5 * S.rho * S.cda * v * v;
    let fcap = 1e9;
    {
      // asked for more than the front can take yet: it chatters, and stops worse until the squeeze is eased
      const most = max(1, min(capF, max(0, tip))),
        over = clamp((Ff / most - 1.05) * 4, 0, 1);
      this.best = most / (S.m * G * 1.28);
      this.snatch += (over - this.snatch) * min(1, dt * (over > this.snatch ? 14 : 6));
      Ff = this.snatch > 0.02 ? min(Ff, most) * (1 - 0.3 * (A.snatch || 0) * this.snatch) : Ff;
    }
    if (A.abs > 0) {
      fcap = capF;
      const lim = min(capF, max(0, tip));
      Ff = Ff > lim ? lim + (Ff - lim) * (1 - A.abs) * 0.6 : Ff;
      if (stoppie && up <= 0) Ff *= 1 - 0.75 * A.abs;
    }
    {
      const most = tip * (1.0 + 0.06 * (1 - A.abs)) * clamp(1 - (-this.pitch - 0.14) * 3.2, 0.2, 1);
      if (Ff > most && Nf > 0) Ff = most;
    } // nobody holds a full stoppie on purpose
    let lock = 0;
    if (Ff > capF * 1.03) {
      lock = clamp((Ff / (capF + 1) - 1.03) * 3, 0, 1);
    }
    this.lock = lock;
    this.askB = min(1.5, Ff / (muF * Nf + 1));
    const sxF = min(3, Ff / (muF * Nf + 1)) * (1 + lock * 3);
    // --- engine and gearbox
    const gr = S.gears[this.gear],
      wr = this.w * gr * 9.549;
    this.shiftT = max(0, this.shiftT - dt);
    if (this.shiftT <= 0) {
      if (this.gear < 6 && wr > 0.9805 * S.redline && thr > 0.2 && abs(this.slipR) < 0.5) this.shift(1);
      else if (this.gear > 1) {
        const lowr = (v / S.R) * S.gears[this.gear - 1] * 9.549;
        // no kick down in mid-corner: a jump in torque there would throw the bike sideways
        const kick = thr > 0.85 && abs(this.phi) < 0.35 && this.usedR < 0.9;
        if (lowr < K * (brk > 0.1 ? 15800 : kick ? 14600 : 11200)) this.shift(-1);
      }
    }
    const launch = wr < 9500 * K && this.gear === 1 && thr > 0.1 && v < 34;
    let rpmT = launch ? max(wr, K * (5000 + 6500 * thr)) : max(S.idle, wr);
    if (this.shiftDir < 0 && this.shiftT > 0) rpmT = max(rpmT, wr);
    this.rpm += (rpmT - this.rpm) * min(1, dt * 45);
    this.limiter = wr > S.redline ? 1 : 0;
    let cut = this.limiter;
    if (this.shiftDir > 0 && this.shiftT > 0) cut = 1;
    let eb =
      -S.drag *
      (9 + 17 * clamp(wr / (17000 * K), 0, 1.15)) *
      (1 - thr * 4 < 0 ? 0 : 1 - thr * 4) *
      (v > 4 ? 1 : v / 4) *
      (1 - 0.55 * min(1, A.tc) * clamp(abs(this.phi), 0, 1));
    {
      const l = ((S.clutch || 1) * muR * Nr * S.R * (0.1 + 0.22 * (1 - min(1, A.tc / 2)))) / (gr * 0.95);
      if (eb < -l) eb = -l;
      if (this.eased > 0 && this.tail > 0.1) eb *= clamp(1 - (this.tail - 0.1) * 12, 0, 1); // the clutch comes in before the tail comes round
    } // slipper clutch
    const tq = cut ? 0 : S.torque(launch ? this.rpm : wr) * thr * (0.45 + 0.55 * thr * (3 - 2 * thr));
    let Te = tq * this.power + eb;
    // rider aids: traction control trims torque on slip, wheelie control on front lift
    const slipT = 0.1 + 0.1 * (1 - A.tc / 3) + 0.02,
      over = this.slipR - slipT * (1 - 0.35 * abs(this.phi));
    let tc = 0;
    if (A.tc > 0 && Te > 0) {
      tc = max(
        clamp(over * 9 * min(1, A.tc), 0, 0.9),
        clamp((this.usedR - 1.02 - 0.3 * (1 - A.tc / 3)) * 1.3, 0, 0.95) * min(1, A.tc),
      );
      const room = 1 - min(1, abs(this.fyr) / (muR * Nr + 1)) ** 2,
        capR = muR * Nr * sqrt(max(0.02, room)) * (1.02 + 0.16 * (1 - min(1, A.tc / 2)));
      const F = (Te * gr * 0.95) / S.R;
      tc *= 1 - burn;
      if (F > capR) tc = max(tc, (1 - capR / F) * min(1, A.tc) * (1 - burn));
    }
    const fl = (A.lift || 0) * clamp(1 - abs(this.phi) * 2.2, 0, 1) * clamp((v - 5) / 8, 0, 1),
      room2 = fl > 0.004 ? clamp(((fl - this.pitch) / fl) * 2, 0, 1) : 0;
    if (A.tc > 0) {
      const cw = ((S.m * gz * S.lr) / hB) * (1.02 + 0.17 * room2 + 0.12 * (1 - min(1, A.tc / 2)) - 0.16 * abs(this.phi)),
        F = (Te * gr * 0.95) / S.R;
      if (F > cw) tc = max(tc, (1 - cw / F) * min(1, A.tc));
    }
    const wl =
      clamp((this.pitch - max(0.02, fl) - 0.06 * (1 - min(1, A.tc / 2))) * 9 + this.dpitch * 1.1, 0, 1) *
      (A.tc > 0 ? clamp(0.45 + A.tc * 0.3, 0, 1) : 0.25);
    // leaned over, too much gas is the tyre's to answer: it spins and the tail comes round. Standing up, the electronics cut it.
    const hadDrive = Te > 0;
    if (hadDrive) {
      Te *= 1 - (A.greed || 0) * this.greed * (1 - (A.kick > 0.6 ? 1 : 0.5) * clamp(abs(this.phi) * 3 - 0.75, 0, 1));
      Te *= (1 - max(tc, wl)) * clamp(1 - (this.pitch - 0.2) * 4.5 - max(0, this.dpitch - 1.2) * 0.5, 0, 1);
    }
    this.tcCut = hadDrive ? max(tc, wl * (A.tc > 0 ? 1 : 0)) : 0;
    // --- rear tyre
    const om = this.w * S.R,
      sden = max(v, 5),
      kap = clamp((om - v) / sden, -1.5, 3),
      sy = tan(aR) / AP + cam,
      sx = kap / KP;
    const rho = hypot(sx, sy) + 1e-6,
      fr = (muR * Nr * mf(rho)) / rho,
      Fxr = fr * sx,
      Fyr = fr * sy;
    const Ieff = S.Iwheel + (this.shiftDir > 0 && this.shiftT > 0 ? 0 : S.Ieng * gr * gr * 0.35),
      k1 =
        max(0, (((muR * Nr * (mf(rho + 0.02) - mf(max(0, rho - 0.02)))) / 0.04 / KP) * S.R) / sden) +
        (((fr / KP) * S.R) / sden) * 0.3;
    const Tw = Te * gr * 0.95 - min(Fr * S.R, muR * Nr * S.R * max(0.35, this.back)) * (this.w > 0 ? 1 : 0);
    this.w += ((dt / Ieff) * (Tw - S.R * Fxr)) / (1 + (dt / Ieff) * S.R * k1);
    if (this.w < 0) this.w = 0;
    this.slipR = kap;
    this.aR = aR;
    this.usedR = rho;
    // --- front tyre
    const syF = tan(aF) / AP + cam,
      rhoF = hypot(sxF, syF) + 1e-6,
      ff = (muF * Nf * mf(max(rhoF, 1e-6))) / rhoF;
    let Fyf = ff * syF;
    const Fxf = -min(Ff, capF * (1 - 0.18 * lock), muF * Nf * 0.97);
    this.usedF = asks < 0.95 && lock < 0.01 && sxF < 0.95 ? min(rhoF, 0.95) : rhoF;
    this.aF = aF;
    this.fyf = Fyf;
    this.fyr = Fyr;
    this.slipF = lock;
    // --- body
    const tuck = this.tuck || 0,
      Fd = 0.5 * S.rho * (S.cda * (1.12 - 0.12 * tuck)) * v * v * this.drag,
      rr = sp.rr * S.m * clamp(v / 8, 0, 1) + S.m * 0.13;
    const al = this.hrel,
      gx = -S.m * G * (this.slope * cos(al)),
      gy = S.m * G * (this.slope * sin(al) + this.bank * cos(al) * (this.surf < 3 ? 1 : 0.55));
    const Fyt = Fyr + Fyf * cos(dl) + Fxf * sin(dl),
      Fx = Fxr + Fxf * cos(dl) - Fyf * sin(dl) - Fd - rr * (v > 0.2 ? 1 : v / 0.2) + gx,
      Fy = Fyt + gy;
    const ax = Fx / S.m,
      ay = Fy / S.m;
    this.vx = max(0, this.vx + (ax + this.r * this.vy) * dt);
    this.vy += (ay - this.r * this.vx) * dt;
    this.r += ((S.lf * (Fyf * cos(dl) + Fxf * sin(dl)) - S.lr * Fyr + Mz) / S.Iz) * dt;
    this.fx = Fxr + Fxf;
    const kLim = off ? 7.5 : 4;
    if (v < kLim) {
      const f = exp(-dt * (kLim - v) * (off ? 3.5 : 6));
      this.vy *= f;
      this.r = this.r * f + ((1 - f) * v * tan(dl)) / L;
    }
    this.ax = ax - gx / S.m;
    this.ay = ay;
    const axg = (Fxr + Fxf * cos(dl)) / S.m;
    this.axf += (axg - this.axf) * min(1, dt * 16); // drag acts near the centre of mass, so only tyre force shifts load
    // the weight itself moves through the springs, so it arrives later than the force: squeeze the brake and the front grows its grip
    this.moved += (axg - this.moved) * min(1, dt * (axg < this.moved ? 7 : 12));
    // --- lean: gravity tips it in, tyre force stands it up, the rider corrects within limits
    const tip2 = S.m * gz * S.h * sin(this.phi) - Fyt * S.h * cos(this.phi),
      kp = 95,
      kd = 17;
    let Mc = S.Ir * (kp * (this.phiT - this.phi) - kd * (this.dphi - 0.65 * roll)) - tip2;
    const Mm = (((A.save + 260) * S.Ir) / 118) * clamp(v / 14, 0.4, 1) + (v < 9 ? 1500 * (1 - v / 9) : 0);
    // A rear tyre that has been sliding sideways and suddenly grips stops the slide dead, and the bike snaps upright.
    // Closing the gas in one go does it, easing it shut does not.
    this.eased = swing > 0.02 ? 0.45 : max(0, this.eased - dt * (thr > 0.35 ? 2.5 : 1));
    if (this.eased > 0)
      this.skid = min(1, this.usedR); // a braked tyre that grips again only settles the bike
    else if (this.usedR > this.skid) {
      this.skid = this.usedR;
      this.skew = v * abs(aR);
    } else this.skid += (this.usedR - this.skid) * min(1, dt * 9);
    if (this.skid > 1.35 && this.usedR < this.skid * 0.5 && this.tilt()) {
      const jolt = (this.skew - 1.6) * 0.8 * (A.kick || 0);
      this.skid = this.usedR;
      if (jolt > 0) {
        this.snap = max(this.snap, min(1, jolt / 2.6));
        if (jolt > 2.6) this.dphi = -sign(this.phi) * 6;
        else this.dphi -= sign(this.phi) * jolt * 0.9;
      }
    }
    this.snap = max(0, this.snap - dt * 1.7);
    // a slide can be held up on a knee and an elbow, but not for long
    const gone = max(this.usedF - 1.05, this.eased > 0 ? 0 : (this.usedR - 1.25) * 0.55, 0);
    this.tired = clamp(this.tired + (gone > 0 && this.tilt() ? min(gone, 1.1) * (A.hold || 0) * this.wet ** 2 : -1.4) * dt, 0, 1);
    // with both tyres gripping the rider has all the leverage there is; once one slides, only what the level leaves
    const Mh =
      Mm *
      (1 - this.tired * this.tired) *
      (1 +
        0.8 *
          (this.dphi * this.phi > 0 && this.washF < 0.15 && this.usedR < 1.15
            ? 1
            : clamp((0.98 - max(this.usedF, this.usedR)) * 6, 0, 1)));
    Mc = clamp(Mc, -Mh, Mh);
    this.dphi += ((tip2 + Mc) / S.Ir) * dt;
    this.phi += this.dphi * dt;
    // --- pitch: wheelies and stoppies
    let Mp = 0;
    if (Nf <= 0 || wheelie) {
      Mp = S.m * axg * hB - N * (S.lr * cos(this.pitch) - S.h * sin(this.pitch)) - down * 0.75 * L;
    } else if (Nr <= 0 || stoppie) {
      Mp = S.m * axg * hB + N * (S.lf * cos(this.pitch) + S.h * sin(this.pitch));
    }
    if (Mp || this.pitch) {
      this.dpitch += (Mp / S.Iw / 2.2) * dt;
      this.dpitch *= exp(-dt * 1.2);
      const np = this.pitch + this.dpitch * dt;
      if (np * this.pitch < 0 || (abs(np) < 0.0005 && Mp * np <= 0)) {
        this.pitch = 0;
        this.dpitch = 0;
      } else this.pitch = np;
    }
    // --- move
    this.psi += this.r * dt;
    const c = cos(this.psi),
      sn = sin(this.psi);
    this.x += (this.vx * c - this.vy * sn) * dt;
    this.z += (this.vx * sn + this.vy * c) * dt;
    // the ride height device sinks once the bike is upright and driving, and the brakes let it up again
    const sunk =
      this.brk < 0.03 && this.thr > 0.3 && abs(this.phi) < 0.6 ? 1 : this.brk > 0.03 || abs(this.phi) > 0.75 ? 0 : this.low;
    this.low += (sunk - this.low) * min(1, dt * (sunk ? 5 : 14));
    // --- suspension for the eyes: squat/dive
    const sq = clamp(-this.axf / 14, -1, 1.2);
    this.dsquat += ((sq - this.squat) * 380 - this.dsquat * 24) * dt;
    this.squat += this.dsquat * dt;
    this.checkFall(v, tip2, Mm);
  }
  // What the tyres have left for each thumb this moment: the most lean, and the most gas. The gauges mark both.
  room(dt = 1 / 60) {
    const S = this.S,
      L = S.lf + S.lr,
      N = S.m * G * this.load,
      side = abs(tan(this.phi)),
      gas = this.brk < 0.03;
    // leaning costs the front its share, more so while it brakes; on the gas the rear is the one to run out
    const share = gas ? min(0.98, max(0, this.fx) / (this.muR * this.nr + 1)) : min(0.98, this.askB),
      hold = gas ? (this.muR * max(this.nr, N * 0.3) * L) / (N * S.lf) : (this.muF * max(this.nf, N * 0.3) * L) / (N * S.lr);
    this.leanMax = atan(hold * sqrt(1 - share * share) * 0.97);
    // the drive the rear can pass on beside its share of the corner, or before the front wheel lifts
    const cap = this.muR * this.nr,
      used = min(0.99, (N * S.lf * side) / L / (cap + 1)),
      push = min(cap * sqrt(1 - used * used) * 1.02, (N * S.lr) / (S.h * (1 - (S.drop || 0) * this.low) * cos(this.phi))),
      gr = S.gears[this.gear],
      x = (push * S.R) / (gr * 0.95 * S.torque(max(this.rpm, S.idle)) * this.power + 1);
    let lo = 0,
      hi = 1;
    if (x < 1)
      for (let i = 0; i < 8; i++) {
        const t = (lo + hi) / 2;
        if (0.45 * t + 0.55 * t * t * (3 - 2 * t) < x) lo = t;
        else hi = t;
      }
    // once the rear slides it has less to give, and the mark comes down to where the slide ends by itself
    const adrift = clamp((this.usedR - 1.08) * 1.4, 0, 1) * clamp(abs(this.phi) * 3 - 0.6, 0, 1);
    this.gasMax = min(1, hi * 0.985 * (1 - 0.32 * adrift));
    // more gas than that and the electronics have to step in. They keep you upright, but a good thumb drives out harder.
    const over = clamp((this.thr / this.gasMax - 1.07) * 2.5, 0, 1);
    this.greed += (over - this.greed) * (1 - exp(-dt * (over > this.greed ? 13.4 : 7.7)));
  }
  // leaned far enough for a slide to matter
  tilt() {
    return abs(this.phi) > 0.45 && this.vx > 7;
  }
  shift(d) {
    const g = this.gear + d;
    if (g < 1 || g > 6) return;
    this.gear = g;
    this.shiftDir = d;
    this.shiftT = d > 0 ? 0.045 : 0.13;
    this.shifted = d;
  }
  checkFall(v, tip, Mm) {
    const ph = abs(this.phi);
    let c = null;
    if (ph > 1.27) c = this.usedF > this.usedR ? 'lowside-front' : 'lowside';
    else if (v > 9 && abs(this.vy) / v > 0.62) c = 'spin';
    else if (this.dphi * this.phi < 0 && abs(this.dphi) > 5.4 && v > 11 && abs(this.aR) > 0.05) c = 'highside';
    else if (this.pitch > 1.05) c = 'loop';
    else if (this.pitch < -0.8) c = 'over';
    if (c && this.a.save > 2000 && c !== 'over' && c !== 'loop') {
      this.phi = clamp(this.phi, -1.2, 1.2);
      this.dphi *= 0.5;
      if (c === 'spin') {
        this.vy *= 0.97;
        this.r *= 0.97;
      }
      return;
    }
    if (c) this.crash(c);
  }
  crash(kind) {
    if (this.crashed) return;
    this.crashed = kind;
    this.crashT = 0;
    this.cv = hypot(this.vx, this.vy);
    this.cpsi = atan2(sin(this.psi) * this.vx + cos(this.psi) * this.vy, cos(this.psi) * this.vx - sin(this.psi) * this.vy);
    this.crashSide = sign(this.phi) || 1;
    this.cr = this.r;
    this.throwT = kind === 'highside' || kind === 'over' ? 1 : 0;
    const up = this.throwT ? 3.2 + min(3, this.cv * 0.06) : 0.6,
      c = cos(this.cpsi),
      s = sin(this.cpsi),
      sd = this.crashSide * (this.throwT ? -1 : 1);
    this.rider = {
      x: this.x,
      y: this.y + 0.55,
      z: this.z,
      vx: c * this.cv * (this.throwT ? 1.0 : 0.93) - s * sd * 1.6,
      vy: up,
      vz: s * this.cv * (this.throwT ? 1.0 : 0.93) + c * sd * 1.6,
      yaw: this.psi,
      roll: this.crashSide * 1.2,
      wy: (Math.random() - 0.5) * 5,
      wr: this.crashSide * (this.throwT ? 9 : 3.5),
      t: 0,
      air: 1,
    };
  }
  // the bike slides on its side after a fall
  tumble(dt) {
    this.crashT += dt;
    const mu = [0.42, 0.45, 0.45, 0.5, 0.9][this.surf] || 0.5;
    this.cv = max(0, this.cv - mu * G * dt);
    this.cr *= exp(-dt * 0.9);
    this.psi += (this.cr + this.crashSide * min(2.5, this.cv * 0.06)) * dt;
    this.x += cos(this.cpsi) * this.cv * dt;
    this.z += sin(this.cpsi) * this.cv * dt;
    this.vx = this.cv;
    this.vy = 0;
    const tgt = this.crashSide * 1.45;
    this.phi += (tgt - this.phi) * min(1, dt * 7);
    this.pitch *= exp(-dt * 4);
    this.w *= exp(-dt * 0.8);
    this.thr = 0;
    this.brk = 0;
    this.slideRider(dt);
    this.rpm += (this.S.idle - this.rpm) * min(1, dt * 2);
    this.r = 0;
    this.slipR = 0;
    this.usedF = this.usedR = 0;
    this.tcCut = 0;
  }
  slideRider(dt) {
    const r = this.rider;
    if (!r) return;
    r.t += dt;
    const gy = r.gy ?? this.y;
    r.vy -= G * dt;
    r.x += r.vx * dt;
    r.y += r.vy * dt;
    r.z += r.vz * dt;
    r.yaw += r.wy * dt;
    r.roll += r.wr * dt;
    if (r.y < gy + 0.13) {
      const hit = -r.vy;
      r.y = gy + 0.13;
      r.vy = hit > 1.6 ? hit * 0.28 : 0;
      const v = hypot(r.vx, r.vz),
        f = v > 0.05 ? max(0, v - (hit > 1.6 ? hit * 0.35 : 0) - 0.62 * G * dt) / v : 0;
      r.vx *= f;
      r.vz *= f;
      const k = exp(-dt * (v > 9 ? 0.6 : 3));
      r.wr *= k;
      r.wy *= exp(-dt * 1.4);
      if (v < 7) {
        const flat = Math.round(r.roll / PI) * PI;
        r.roll += (flat - r.roll) * min(1, dt * 5);
        r.wr *= exp(-dt * 6);
      }
    }
  }
  // call once per frame after stepping: track position, walls
  post(dt) {
    this.project();
    if (!this.crashed) {
      // what the last half second held, so that a fall can be explained: wheelspin, and brake
      const f = exp(-dt * 2.5);
      this.spun = max(this.spun * f, this.slipR);
      this.held = max(this.held * f, this.brk);
    }
    if (this.crashed && this.rider) {
      const r = this.rider,
        q = this.t.project(r.x, r.z, this.i, this._rq || (this._rq = {})),
        sd = q.d < 0 ? -1 : 1,
        lm = this.t.hw + this.t.runoff(q.s, sd) - 0.5;
      if (abs(q.d) > lm) {
        const e = abs(q.d) - lm;
        r.x += q.tz * sd * e;
        r.z -= q.tx * sd * e;
        const vn = -r.vx * q.tz * sd + r.vz * q.tx * sd;
        if (vn > 0) {
          r.vx += q.tz * sd * vn * 1.2;
          r.vz -= q.tx * sd * vn * 1.2;
        }
      }
      r.gy = this.t.heightAt(q.s, clamp(q.d, -lm, lm));
    }
    if (this.a.steer > 0) this.assist = this.lineLean(0, 0.75, 1.1);
    const t = this.t,
      o = this.p,
      side = o.d < 0 ? -1 : 1,
      lim = t.hw + t.runoff(o.s, side) - 0.7,
      ex = abs(o.d) - lim;
    this.wallHit = 0;
    if (ex > 0) {
      const nx = -o.tz * side,
        nz = o.tx * side;
      this.x -= nx * ex;
      this.z -= nz * ex;
      let wx, wz;
      if (this.crashed) {
        wx = cos(this.cpsi) * this.cv;
        wz = sin(this.cpsi) * this.cv;
      } else {
        const c = cos(this.psi),
          s = sin(this.psi);
        wx = this.vx * c - this.vy * s;
        wz = this.vx * s + this.vy * c;
      }
      const vn = wx * nx + wz * nz;
      if (vn > 0) {
        this.wallHit = vn;
        wx -= nx * vn * 1.25;
        wz -= nz * vn * 1.25;
        wx *= 0.93;
        wz *= 0.93;
        if (this.crashed) {
          this.cv = hypot(wx, wz);
          this.cpsi = atan2(wz, wx);
        } else {
          const c = cos(this.psi),
            s = sin(this.psi);
          this.vx = max(0, wx * c + wz * s);
          this.vy = -wx * s + wz * c;
          const tgt = atan2(o.tz, o.tx) - side * 0.06;
          let e = tgt - this.psi;
          e = atan2(sin(e), cos(e));
          this.psi += e * 0.5;
          this.phiT *= 0.2;
          if (vn > (this.a.save > 2000 ? 13 : this.a.save > 1200 ? 10 : 7.5)) this.crash('wall');
        }
      }
      this.project();
    }
    if (this.ty) this.tyres(dt);
    let ds = o.s - this.s0;
    if (ds > t.len / 2) ds -= t.len;
    if (ds < -t.len / 2) ds += t.len;
    this.dist += ds;
    this.s0 = o.s;
  }
}
export const STEP = 1 / 480;
