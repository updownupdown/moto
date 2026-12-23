// Motorcycle dynamics. Single-track planar model (vx, vy, yaw rate) with a real lean degree of freedom, combined-slip tyres with
// camber thrust, load transfer, wheelie/stoppie pitch, a rear wheel with its own spin, six-speed gearbox and rider aids.
// The virtual rider holds the lean the player asks for; when the tyres can't supply the cornering force, the bike falls: lowside or highside.
import { SURF, Track } from './track.js';
const G = 9.81, { sin, cos, tan, atan, atan2, abs, min, max, sqrt, sign, hypot, PI, exp } = Math;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const SPEC = {
  m: 246, h: .62, lf: .735, lr: .715, Iz: 30, Ir: 118, Iw: 62, R: .325, Iwheel: .62, Ieng: .021, cda: .295, rho: 1.18,
  gears: [0, 13.55, 10.75, 9.05, 7.85, 6.98, 6.32], redline: 18000, idle: 3600, leanMax: 1.10,
};
const C = 1.45, B = 1.885, KP = .105, AP = .135, CG = .062;      // tyre shape, peak slip ratio, peak slip angle, camber gain
const mf = r => sin(C * atan(B * r));
const mfInv = f => tan(Math.asin(clamp(f, -.985, .985)) / C) / B;  // stable side only
export const torque = rpm => {  // Nm at the crank, 1000 cc V4 prototype
  const x = rpm / 1000; if (x < 3) return 55;
  return x < 13 ? 66 + 68 * Math.pow((x - 3) / 10, .85) : x < 16 ? 134 - 1.0 * (x - 13) * (x - 13) * .35 : max(0, 130.8 - 3.2 * (x - 16) - 2.6 * (x - 16) * (x - 16));
};
export const LEVELS = {
  rookie: { cap: .90, tyre: .15, lift: 0, tail: 0, name: 'Rookie', grip: 1.16, steer: .55, brake: 1, tc: 3, abs: 1, save: 2600, line: 2, pace: .72, blurb: 'Brakes help you, steering leans in, hard to fall off' },
  club: { cap: .93, tyre: .5, lift: .05, tail: .018, name: 'Club', grip: 1.08, steer: .28, brake: 0, tc: 2, abs: 1, save: 1500, line: 2, pace: .82, blurb: 'You brake. Light steering help and a forgiving bike' },
  pro: { cap: .98, tyre: 1, lift: .05, tail: .04, name: 'Pro', grip: 1.04, steer: .08, brake: 0, tc: 1, abs: .8, save: 900, line: 1, pace: .90, blurb: 'Real grip, mild electronics. Crashes are on you' },
  elite: { tyre: 1, lift: .06, tail: .06, name: 'Elite', grip: 1.03, steer: 0, brake: 0, tc: .62, abs: .6, save: 720, line: 0, pace: 1.0, blurb: 'Full simulation. The front will tuck, the rear will spin' },
};
const SURFP = [ // grip, rolling drag (m/s2), bump amplitude
  { mu: 1, rr: .0, b: 0 }, { mu: .97, rr: 0, b: .5 }, { mu: .93, rr: 0, b: .12 }, { mu: .52, rr: 1.0, b: .7 }, { mu: .56, rr: 5.2, b: 1 }];

export class Bike {
  constructor(track, aids = LEVELS.club) {
    this.t = track; this.setAids(aids); this.p = {}; this.wet = 1; this.power = 1; this.weight = 0;
    this.reset(0, 0, 0);
  }
  setAids(a) { this.a = { ...a }; }
  // Tyres: temperature (front, rear) and wear. Off the warmers they need a few corners; sliding heats and wears them, rain cools them.
  fitTyres(fresh) { this.ty = { fresh, tf: fresh ? 98 : 82, tr: fresh ? 100 : 84, wf: 0, wr: 0, gf: 1, gr: 1 }; this.tyres(0); }
  tyres(dt) {
    const y = this.ty, v = this.vx, k = this.a.tyre ?? 1, rain = 1 - this.wet, amb = 45 - 50 * rain, lo = 90 - 110 * rain, n = SPEC.m * G / 2; if (!this.crashed) {
      const heat = (u, N, sl) => min(1.4, u) ** 1.4 * (N / n) * (.35 + v / 90) * 6.8 + sl, cool = T => (T - amb) * (.010 + v * .00042) + max(0, T - 112) ** 2 * .006;
      const qf = heat(this.usedF, this.nf, 0) * (.8 + .6 * this.brk), qr = .86 * heat(this.usedR, this.nr, clamp(abs(this.slipR) - .10, 0, .15) * 28); y.tf += (qf - cool(y.tf)) * dt; y.tr += (qr - cool(y.tr)) * dt;
      if (!y.fresh) { const w = (q, T) => q * (1 + max(0, T - 118) * .05) * dt * 1.15e-4; y.wf = min(1, y.wf + w(qf, y.tf)); y.wr = min(1, y.wr + w(qr, y.tr) * 1.15); } }
    const g = (T, w) => 1 - k * (.05 * clamp((lo - T) / 40, 0, 1) ** 1.3 + .03 * clamp((T - 124) / 30, 0, 1) + .07 * w ** 1.25); y.gf = g(y.tf, y.wf); y.gr = g(y.tr, y.wr);
  }
  reset(s, d, v = 0) {
    const q = this.t.at(s, d); this.x = q.x; this.z = q.z; this.psi = atan2(q.tz, q.tx); this.vx = v; this.vy = 0; this.r = 0;
    this.phi = 0; this.dphi = 0; this.phiT = 0; this.pitch = 0; this.dpitch = 0; this.w = v / SPEC.R; this.delta = 0; this.axf = 0; this.ax = 0; this.ay = 0;
    this.gear = 1; while (this.gear < 6 && v / SPEC.R * SPEC.gears[this.gear] * 9.549 > 15500) this.gear++;
    this.shiftT = 0; this.shiftDir = 0; this.rpm = SPEC.idle; this.thr = 0; this.brk = 0; this.steer = 0; this.crashed = null; this.rider = null; this.slipR = 0; this.slipF = 0; this.aR = 0; this.aF = 0;
    this.surf = 0; this.bumpV = 0; this.heave = 0; this.dheave = 0; this.squat = 0; this.dsquat = 0; this.drag = 1; this.tcCut = 0; this.limiter = 0; this.fell = 0; this.throwT = 0;
    this.i = Math.round(this.t.wrap(s) / this.t.ds) % this.t.n; this.project(); this.s0 = this.p.s; this.dist = 0; this.time = 0; this.nf = this.nr = SPEC.m * G / 2; this.load = 1;
    this.usedF = this.usedR = 0; this.manual = false; this.assist = 0; this.wallHit = 0; this.offT = 0;
  }
  project() {
    const o = this.p; this.t.project(this.x, this.z, this.i, o); this.i = o.i; const t = this.t;
    this.y = t.heightAt(o.s, o.d); const sf = t.surfaceAt(o.s, o.d); this.surf = sf;
    this.slope = t.lerp(t.slope, o.s); this.bank = abs(o.d) < t.hw + 14 ? t.lerp(t.bank, o.s) : 0; this.kv = t.lerp(t.kv, o.s);
    this.hrel = atan2(sin(this.psi) * o.tx - cos(this.psi) * o.tz, cos(this.psi) * o.tx + sin(this.psi) * o.tz);
  }
  // Lean that keeps the bike on the racing line plus an offset: line curvature ahead + damped correction of position and heading.
  // Used by the steering aid, rivals and the test pilot.
  lineLean(offset = 0, lineW = 1, w = 1.35) {
    const t = this.t, v = max(this.vx, 4), s = this.p.s, hw = t.hw - .6, T = .26, sa = s + v * T, st = 5;
    const ref = clamp(t.lerp(t.off, s) * lineW + offset, -hw, hw), r1 = clamp(t.lerp(t.off, s + st) * lineW + offset, -hw, hw), r0 = clamp(t.lerp(t.off, s - st) * lineW + offset, -hw, hw);
    const e = this.p.d - ref, ed = v * sin(this.hrel + atan2(this.vy, v)) - v * (r1 - r0) / (2 * st), kl = lineW * t.lerp(t.kl, sa) + (1 - lineW) * t.lerp(t.k, sa);
    const a = v * v * kl - clamp(w * w * e + 2 * .95 * w * ed, -9, 9); return clamp(atan(a / G), -SPEC.leanMax, SPEC.leanMax);
  }
  step(dt, inp) {
    if (this.crashed) return this.tumble(dt);
    const S = SPEC, A = this.a, sp = SURFP[this.surf], v = max(this.vx, .01); this.time += dt;
    // --- controls are eased the way a wrist and fingers move
    const ease = (c, t, up, dn) => c + clamp(t - c, -dn * dt, up * dt);
    this.thr = ease(this.thr, inp.thr, 5.5, 14); this.brk = ease(this.brk, inp.brk, 6.5, 12);
    const thr = this.brk > .05 ? min(this.thr, max(0, 1 - this.brk * 3)) : this.thr;
    // --- requested lean
    let lm = S.leanMax * clamp((v - 1.5) / 13, 0, 1) * (this.surf >= SURF.GRASS ? .42 : 1) * (this.wet < 1 ? .55 + .45 * this.wet : 1);
    if (A.cap && inp.lean === undefined) lm = min(lm, atan(1.62 * A.grip * sp.mu * this.wet * (this.ty ? min(this.ty.gf, this.ty.gr) : 1) * A.cap + abs(this.bank) * .8));   // full thumb is as far as the tyres go, except on Elite
    let want = inp.lean !== undefined ? clamp(inp.lean, -lm, lm) : clamp(inp.steer, -1, 1) * lm;
    if (A.steer > 0 && inp.lean === undefined) {
      const near = clamp(1.6 - abs(this.p.d) / this.t.hw * .6, 0, 1), as = this.assist;
      want = clamp(want * (1 - A.steer * .25) + as * A.steer * near, -lm, lm);
    }
    this.steer = lm > .01 ? want / lm : 0;
    const rate = (2.9 - 1.15 * clamp(v / 85, 0, 1)) * (inp.lean !== undefined ? 1 : 1);          // rad/s, heavier at speed (gyroscopic)
    this.phiT = ease(this.phiT, want, rate, rate);
    // --- vertical load, gravity along the road
    const gz = max(1.5, G + v * v * this.kv + this.bumpV * 0), hB = S.h * cos(this.phi), N = S.m * gz; this.load = gz / G;
    const L = S.lf + S.lr, dN = S.m * this.axf * hB / L, down = .5 * S.rho * .07 * v * v;
    let Nf = N * S.lr / L - dN + down * .75, Nr = N * S.lf / L + dN + down * .25;
    const wheelie = this.pitch > .002, stoppie = this.pitch < -.002;
    if (wheelie) { Nf = 0; Nr = N; } if (stoppie) { Nr = 0; Nf = N; }
    if (Nf < 0) { Nr += Nf; Nf = 0; } if (Nr < 0) { Nf += Nr; Nr = 0; }
    this.nf = Nf; this.nr = Nr;
    const mu = 1.62 * A.grip * sp.mu * this.wet, ty = this.ty, muF = mu * 1.02 * (ty ? ty.gf : 1), muR = mu * (ty ? ty.gr : 1);
    // --- slip angles
    const vs = max(v, 3), aF0 = atan2(this.vy + S.lf * this.r, vs), aR = -atan2(this.vy - S.lr * this.r, vs), cam = CG * this.phi / AP;
    // --- steering: the rider gives the front the slip the balance needs, plus yaw damping (which counter-steers slides by itself)
    const rBal = gz * tan(clamp(this.phi, -1.25, 1.25)) / vs, Mz = (this.fx || 0) * S.h * sin(this.phi), need = Nf > 1 ? (S.m * gz * tan(this.phi) * S.lr - Mz) / L / (muF * Nf) : 0;
    const want_aF = clamp((mfInv(need) - cam) * AP, -AP * 1.05, AP * 1.05), low = clamp(v / 6, 0, 1);
    const dT = clamp(aF0 + want_aF + (rBal - this.r) * clamp(9 / vs, .06, .5), -.55, .55) * low;
    this.delta += clamp(dT - this.delta, -7 * dt, 7 * dt); const dl = this.delta, aF = dl - aF0;
    // --- brakes. Front first, rear trimmed to its load; aids keep the front from locking and the tail on the ground
    const brk = this.brk, stop = v < .6 ? v / .6 : 1; let Ff = brk * S.m * G * 1.28 * stop, Fr = brk * S.m * G * .22 * stop * clamp(Nr / (N * .5), 0, 1);
    const fyfN = min(1, abs(this.fyf || 0) / (muF * Nf + 1)), capF = muF * Nf * sqrt(max(.03, 1 - fyfN * fyfN)) * .97;
    const tf = (A.tail || 0) * clamp(1 - abs(this.phi) * 3.5, 0, 1) * clamp((v - 14) / 10, 0, 1), up = tf > .004 ? clamp((tf + this.pitch) / tf, 0, 1) : 0, tip = N * S.lr / hB * (.985 - .03 * A.abs + .13 * up), dragNow = .5 * S.rho * S.cda * v * v; let fcap = 1e9;
    if (A.abs > 0) { fcap = capF; const lim = min(capF, max(0, tip)); Ff = Ff > lim ? lim + (Ff - lim) * (1 - A.abs) * .6 : Ff; if (stoppie && up <= 0) Ff *= 1 - .75 * A.abs; }
    { const most = tip * (1.0 + .06 * (1 - A.abs)) * clamp(1 - (-this.pitch - .14) * 3.2, .2, 1); if (Ff > most && Nf > 0) Ff = most; }   // nobody holds a full stoppie on purpose
    let lock = 0; if (Ff > capF * 1.03) { lock = clamp((Ff / (capF + 1) - 1.03) * 3, 0, 1); }
    this.lock = lock; const sxF = min(3, Ff / (muF * Nf + 1)) * (1 + lock * 3);
    // --- engine and gearbox
    const gr = S.gears[this.gear], wr = this.w * gr * 9.549;
    this.shiftT = max(0, this.shiftT - dt);
    if (!this.manual) {
      if (this.shiftT <= 0) {
        if (this.gear < 6 && wr > 17650 && thr > .2 && abs(this.slipR) < .5) this.shift(1);
        else if (this.gear > 1) { const lowr = v / S.R * S.gears[this.gear - 1] * 9.549; if (lowr < (brk > .1 ? 15800 : thr > .85 ? 14600 : 11200)) this.shift(-1); }
      }
    } else if (inp.shift && this.shiftT <= 0) this.shift(inp.shift);
    const launch = wr < 9500 && this.gear === 1 && thr > .1 && v < 34; let rpmT = launch ? max(wr, 5000 + 6500 * thr) : max(S.idle, wr);
    if (this.shiftDir < 0 && this.shiftT > 0) rpmT = max(rpmT, wr); this.rpm += (rpmT - this.rpm) * min(1, dt * 45);
    this.limiter = wr > S.redline ? 1 : 0; let cut = this.limiter; if (this.shiftDir > 0 && this.shiftT > 0) cut = 1;
    let eb = -(9 + 17 * clamp(wr / 17000, 0, 1.15)) * (1 - thr * 4 < 0 ? 0 : 1 - thr * 4) * (v > 4 ? 1 : v / 4) * (1 - .55 * min(1, A.tc) * clamp(abs(this.phi), 0, 1));
    { const l = muR * Nr * S.R * (.10 + .22 * (1 - min(1, A.tc / 2))) / (gr * .95); if (eb < -l) eb = -l; }   // slipper clutch
    let Te = (cut ? 0 : torque(launch ? this.rpm : wr) * thr * thr * (3 - 2 * thr) * .55 + torque(launch ? this.rpm : wr) * thr * .45 * (cut ? 0 : 1)) * this.power + eb;
    // rider aids: traction control trims torque on slip, wheelie control on front lift
    const slipT = .10 + .10 * (1 - A.tc / 3) + .02, over = this.slipR - slipT * (1 - .35 * abs(this.phi));
    let tc = 0; if (A.tc > 0 && Te > 0) { tc = max(clamp(over * 9 * min(1, A.tc), 0, .9), clamp((this.usedR - 1.02 - .3 * (1 - A.tc / 3)) * 1.3, 0, .95) * min(1, A.tc)); const room = 1 - min(1, abs(this.fyr || 0) / (muR * Nr + 1)) ** 2, capR = muR * Nr * sqrt(max(.02, room)) * (1.02 + .16 * (1 - min(1, A.tc / 2))); const F = Te * gr * .95 / S.R; if (F > capR) tc = max(tc, (1 - capR / F) * min(1, A.tc)); }
    const fl = (A.lift || 0) * clamp(1 - abs(this.phi) * 2.2, 0, 1) * clamp((v - 5) / 8, 0, 1), room2 = fl > .004 ? clamp((fl - this.pitch) / fl * 2, 0, 1) : 0;
    if (A.tc > 0) { const cw = S.m * gz * S.lr / hB * (1.02 + .17 * room2 + .12 * (1 - min(1, A.tc / 2)) - .16 * abs(this.phi)), F = Te * gr * .95 / S.R; if (F > cw) tc = max(tc, (1 - cw / F) * min(1, A.tc)); }
    const wl = clamp((this.pitch - max(.02, fl) - .06 * (1 - min(1, A.tc / 2))) * 9 + this.dpitch * 1.1, 0, 1) * (A.tc > 0 ? clamp(.45 + A.tc * .3, 0, 1) : .25);
    if (Te > 0) Te *= (1 - max(tc, wl)) * clamp(1 - (this.pitch - .20) * 4.5 - max(0, this.dpitch - 1.2) * .5, 0, 1); this.tcCut = Te > 0 ? tc : 0;
    // --- rear tyre
    const om = this.w * S.R, sden = max(v, 5), kap = clamp((om - v) / sden, -1.5, 3), sy = tan(aR) / AP + cam, sx = kap / KP;
    const rho = hypot(sx, sy) + 1e-6, fr = muR * Nr * mf(rho) / rho, Fxr = fr * sx, Fyr = fr * sy;
    const Ieff = S.Iwheel + (this.shiftDir > 0 && this.shiftT > 0 ? 0 : S.Ieng * gr * gr * .35), k1 = max(0, muR * Nr * (mf(rho + .02) - mf(max(0, rho - .02))) / .04 / KP * S.R / sden) + fr / KP * S.R / sden * .3;
    const Tw = Te * gr * .95 - min(Fr * S.R, muR * Nr * S.R * .35) * (this.w > 0 ? 1 : 0); this.w += dt / Ieff * (Tw - S.R * Fxr) / (1 + dt / Ieff * S.R * k1); if (this.w < 0) this.w = 0;
    this.slipR = kap; this.aR = aR; this.usedR = rho;
    // --- front tyre
    const syF = tan(aF) / AP + cam, rhoF = hypot(sxF, syF) + 1e-6, ff = muF * Nf * mf(max(rhoF, 1e-6)) / rhoF; let Fyf = ff * syF; const Fxf = -min(Ff, muF * Nf * .97);
    this.usedF = rhoF; this.aF = aF; this.fyf = Fyf; this.fyr = Fyr; this.slipF = lock;
    // --- body
    const tuck = this.tuck || 0, Fd = .5 * S.rho * (S.cda * (1.12 - .12 * tuck)) * v * v * this.drag, rr = sp.rr * S.m * clamp(v / 8, 0, 1) + S.m * .13;
    const al = this.hrel, gx = -S.m * G * (this.slope * cos(al)), gy = S.m * G * (this.slope * sin(al) + this.bank * cos(al) * (this.surf < 3 ? 1 : .55));
    const Fyt = Fyr + Fyf * cos(dl) + Fxf * sin(dl), Fx = Fxr + Fxf * cos(dl) - Fyf * sin(dl) - Fd - rr * (v > .2 ? 1 : v / .2) + gx, Fy = Fyt + gy;
    const ax = Fx / S.m, ay = Fy / S.m; this.vx = max(0, this.vx + (ax + this.r * this.vy) * dt); this.vy += (ay - this.r * this.vx) * dt;
    this.r += (S.lf * (Fyf * cos(dl) + Fxf * sin(dl)) - S.lr * Fyr + Mz) / S.Iz * dt; this.fx = Fxr + Fxf;
    if (v < 4) { const f = exp(-dt * (4 - v) * 6); this.vy *= f; this.r = this.r * f + (1 - f) * v * tan(dl) / L; }
    this.ax = ax - gx / S.m; this.ay = ay; const axg = (Fxr + Fxf * cos(dl)) / S.m; this.axf += (axg - this.axf) * min(1, dt * 16);   // drag acts near the centre of mass, so only tyre force shifts load
    // --- lean: gravity tips it in, tyre force stands it up, the rider corrects within limits
    const tip2 = S.m * gz * S.h * sin(this.phi) - Fyt * S.h * cos(this.phi), kp = 95, kd = 17;
    let Mc = S.Ir * (kp * (this.phiT - this.phi) - kd * this.dphi) - tip2; const Mm = (A.save + 260) * clamp(v / 14, .4, 1) + (v < 9 ? 1500 * (1 - v / 9) : 0); Mc = clamp(Mc, -Mm, Mm);
    this.dphi += (tip2 + Mc) / S.Ir * dt; this.phi += this.dphi * dt;
    // --- pitch: wheelies and stoppies
    let Mp = 0; if (Nf <= 0 || wheelie) { Mp = S.m * axg * hB - N * (S.lr * cos(this.pitch) - S.h * sin(this.pitch)) - down * .5 - (wl > 0 ? 0 : 0); }
    else if (Nr <= 0 || stoppie) { Mp = S.m * axg * hB + N * (S.lf * cos(this.pitch) + S.h * sin(this.pitch)); }
    if (Mp || this.pitch) { this.dpitch += Mp / S.Iw / 2.2 * dt; this.dpitch *= exp(-dt * 1.2); const np = this.pitch + this.dpitch * dt; if (np * this.pitch < 0 || (abs(np) < .0005 && Mp * np <= 0)) { this.pitch = 0; this.dpitch = 0; } else this.pitch = np; }
    // --- move
    this.psi += this.r * dt; const c = cos(this.psi), sn = sin(this.psi); this.x += (this.vx * c - this.vy * sn) * dt; this.z += (this.vx * sn + this.vy * c) * dt;
    // --- suspension for the eyes: squat/dive and bumps
    const sq = clamp(-this.axf / 14, -1, 1.2); this.dsquat += ((sq - this.squat) * 380 - this.dsquat * 24) * dt; this.squat += this.dsquat * dt;
    const b = sp.b * v * (Math.random() - .5) * .9 + (Math.random() - .5) * .05 * v / 60; this.dheave += (-(this.heave) * 900 - this.dheave * 26 + b * 14 + (gz - G) * -1.4) * dt; this.heave += this.dheave * dt;
    this.checkFall(v, tip2, Mm);
  }
  shift(d) { const g = this.gear + d; if (g < 1 || g > 6) return; this.gear = g; this.shiftDir = d; this.shiftT = d > 0 ? .045 : .13; this.shifted = d; }
  checkFall(v, tip, Mm) {
    const ph = abs(this.phi); let c = null;
    if (ph > 1.27) c = this.usedF > this.usedR ? 'lowside-front' : 'lowside';
    else if (v > 9 && abs(this.vy) / v > .62) c = 'spin';
    else if (this.dphi * this.phi < 0 && abs(this.dphi) > 5.4 && v > 11 && abs(this.aR) > .05) c = 'highside';
    else if (this.pitch > 1.05) c = 'loop'; else if (this.pitch < -.8) c = 'over';
    if (c && this.a.save > 2000 && c !== 'over' && c !== 'loop') { this.phi = clamp(this.phi, -1.2, 1.2); this.dphi *= .5; if (c === 'spin') { this.vy *= .97; this.r *= .97; } return; }
    if (c) this.crash(c);
  }
  crash(kind) { if (this.crashed) return; this.crashed = kind; this.crashT = 0; this.cv = hypot(this.vx, this.vy); this.cpsi = atan2(sin(this.psi) * this.vx + cos(this.psi) * this.vy, cos(this.psi) * this.vx - sin(this.psi) * this.vy); this.crashSide = sign(this.phi) || 1; this.cr = this.r; this.throwT = kind === 'highside' || kind === 'over' ? 1 : 0;
    const up = this.throwT ? 3.2 + min(3, this.cv * .06) : .6, c = cos(this.cpsi), s = sin(this.cpsi), sd = this.crashSide * (this.throwT ? -1 : 1); this.rider = { x: this.x, y: this.y + .55, z: this.z, vx: c * this.cv * (this.throwT ? 1.0 : .93) - s * sd * 1.6, vy: up, vz: s * this.cv * (this.throwT ? 1.0 : .93) + c * sd * 1.6, yaw: this.psi, roll: this.crashSide * 1.2, wy: (Math.random() - .5) * 5, wr: this.crashSide * (this.throwT ? 9 : 3.5), t: 0, air: 1 }; }
  // the bike slides on its side after a fall
  tumble(dt) {
    this.crashT += dt; const mu = [.42, .45, .45, .5, .9][this.surf] || .5; this.cv = max(0, this.cv - mu * G * dt); this.cr *= exp(-dt * .9); this.psi += (this.cr + this.crashSide * min(2.5, this.cv * .06)) * dt;
    this.x += cos(this.cpsi) * this.cv * dt; this.z += sin(this.cpsi) * this.cv * dt; this.vx = this.cv; this.vy = 0; const tgt = this.crashSide * 1.45; this.phi += (tgt - this.phi) * min(1, dt * 7); this.pitch *= exp(-dt * 4); this.w *= exp(-dt * .8); this.thr = 0; this.brk = 0;
    this.slideRider(dt); this.rpm += (SPEC.idle - this.rpm) * min(1, dt * 2); this.r = 0; this.heave *= exp(-dt * 5); this.slipR = 0; this.usedF = this.usedR = 0; this.tcCut = 0;
  }
  slideRider(dt) {
    const r = this.rider; if (!r) return; r.t += dt; const gy = r.gy ?? this.y; r.vy -= G * dt; r.x += r.vx * dt; r.y += r.vy * dt; r.z += r.vz * dt; r.yaw += r.wy * dt; r.roll += r.wr * dt;
    if (r.y < gy + .13) { const hit = -r.vy; r.y = gy + .13; r.vy = hit > 1.6 ? hit * .28 : 0; const v = hypot(r.vx, r.vz), f = v > .05 ? max(0, v - (hit > 1.6 ? hit * .35 : 0) - .62 * G * dt) / v : 0; r.vx *= f; r.vz *= f; const k = exp(-dt * (v > 9 ? .6 : 3)); r.wr *= k; r.wy *= exp(-dt * 1.4); if (v < 7) { const flat = Math.round(r.roll / PI) * PI; r.roll += (flat - r.roll) * min(1, dt * 5); r.wr *= exp(-dt * 6); } }
  }
  // call once per frame after stepping: track position, walls
  post(dt) {
    this.project(); if (this.crashed && this.rider) { const r = this.rider, q = this.t.project(r.x, r.z, this.i, this._rq || (this._rq = {})), sd = q.d < 0 ? -1 : 1, lm = this.t.hw + this.t.runoff(q.s, sd) - .5; if (abs(q.d) > lm) { const e = abs(q.d) - lm; r.x += q.tz * sd * e; r.z -= q.tx * sd * e; const vn = -r.vx * q.tz * sd + r.vz * q.tx * sd; if (vn > 0) { r.vx += q.tz * sd * vn * 1.2; r.vz -= q.tx * sd * vn * 1.2; } } r.gy = this.t.heightAt(q.s, clamp(q.d, -lm, lm)); } if (this.a.steer > 0) this.assist = this.lineLean(0, .75, 1.1); const t = this.t, o = this.p, side = o.d < 0 ? -1 : 1, lim = t.hw + t.runoff(o.s, side) - .7, ex = abs(o.d) - lim; this.wallHit = 0;
    if (ex > 0) {
      const nx = -o.tz * side, nz = o.tx * side; this.x -= nx * ex; this.z -= nz * ex; let wx, wz;
      if (this.crashed) { wx = cos(this.cpsi) * this.cv; wz = sin(this.cpsi) * this.cv; } else { const c = cos(this.psi), s = sin(this.psi); wx = this.vx * c - this.vy * s; wz = this.vx * s + this.vy * c; }
      const vn = wx * nx + wz * nz; if (vn > 0) {
        this.wallHit = vn; wx -= nx * vn * 1.25; wz -= nz * vn * 1.25; wx *= .93; wz *= .93;
        if (this.crashed) { this.cv = hypot(wx, wz); this.cpsi = atan2(wz, wx); }
        else { const c = cos(this.psi), s = sin(this.psi); this.vx = max(0, wx * c + wz * s); this.vy = -wx * s + wz * c; const tgt = atan2(o.tz, o.tx) - side * .06; let e = tgt - this.psi; e = atan2(sin(e), cos(e)); this.psi += e * .5; this.phiT *= .2; if (vn > (this.a.save > 2000 ? 13 : this.a.save > 1200 ? 10 : 7.5)) this.crash('wall'); }
      }
      this.project();
    }
    if (this.ty) this.tyres(dt); let ds = o.s - this.s0; if (ds > t.len / 2) ds -= t.len; if (ds < -t.len / 2) ds += t.len; this.dist += ds; this.s0 = o.s;
  }
}
export const STEP = 1 / 480;
