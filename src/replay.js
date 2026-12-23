// Records every rider while a race runs, then plays it back for the replay cameras.
import { ord } from './ui.js';
const N = 26,
  HZ = 12.5,
  MAX = 60 * 9 * HZ,
  { atan2, sin, cos, floor, min, max, hypot } = Math;
export class Tape {
  constructor(race) {
    this.race = race;
    this.R = race.riders;
    this.f = [];
    this.next = 0;
    this.t0 = null;
  }
  push() {
    // once per frame; stores a sample every 80 ms
    const t = this.race.t;
    if (this.race.phase === 'grid') return;
    if (this.t0 === null) {
      this.t0 = t;
      this.next = 0;
    }
    if (t - this.t0 < this.next) return;
    this.next += 1 / HZ;
    if (this.f.length > MAX) {
      this.f.shift();
      this.t0 += 1 / HZ;
      this.next -= 1 / HZ;
    }
    const a = new Float32Array(this.R.length * N + 2);
    a[this.R.length * N] = this.race.rain;
    a[this.R.length * N + 1] = this.race.wet;
    this.R.forEach((r, i) => {
      const b = r.b,
        o = i * N,
        q = b.rider;
      a[o] = b.x;
      a[o + 1] = b.z;
      a[o + 2] = b.y;
      a[o + 3] = b.psi;
      a[o + 4] = b.phi;
      a[o + 5] = b.vx;
      a[o + 6] = b.vy;
      a[o + 7] = b.pitch;
      a[o + 8] = b.thr;
      a[o + 9] = b.brk;
      a[o + 10] = b.rpm;
      a[o + 11] = b.delta;
      a[o + 12] = b.squat;
      a[o + 13] = b.usedR;
      a[o + 14] = b.w;
      a[o + 15] = b.gear;
      a[o + 16] = b.crashed ? 1 : 0;
      a[o + 17] = r.pos;
      a[o + 18] = b.cheer ? 1 : 0;
      if (b.crashed) {
        a[o + 18] = b.cv;
        a[o + 19] = b.cpsi;
        if (q) {
          a[o + 20] = q.x;
          a[o + 21] = q.y;
          a[o + 22] = q.z;
          a[o + 23] = q.roll;
          a[o + 24] = q.yaw;
          a[o + 25] = q.t;
        }
      }
    });
    this.f.push(a);
  }
  // forget everything after this race time
  cut(t) {
    if (this.t0 === null) return;
    this.f.length = min(this.f.length, max(0, floor((t - this.t0) * HZ) + 1));
    this.next = this.f.length / HZ;
  }
  get length() {
    return max(0, (this.f.length - 1) / HZ);
  }
}
const mix = (a, b, f) => a + (b - a) * f,
  turn = (a, b, f) => a + atan2(sin(b - a), cos(b - a)) * f;
export class Replay {
  constructor(tape) {
    this.tape = tape;
    const race = tape.race;
    this.track = race.track;
    this.t = 0;
    this.rate = 1;
    this.focus = race.riders.indexOf(race.me);
    this.mode = 'replay';
    this.free = { a: 0.7, p: 0.12, d: 3.6 };
    this.wet = race.wet;
    this.riders = race.riders.map(r => ({
      id: r.id,
      team: r.team,
      view: r.view,
      hero: r.me,
      me: r.me,
      b: {
        ax: 0,
        vx: 0,
        rider: null,
        crashed: null,
        crashT: 0,
        p: {},
        i: -1,
        heave: 0,
        slope: 0,
        bank: 0,
        slopeP: 0,
        surf: 0,
        usedF: 0,
        slipR: 0,
        tcCut: 0,
        shiftT: 0,
        lookYaw: 0,
        legHint: 0,
        t: race.track,
      },
    }));
    this.me = this.riders[this.focus];
    this.sample();
  }
  look(d) {
    const n = this.riders.length;
    this.focus = (this.focus + d + n) % n;
    this.me = this.riders[this.focus];
  }
  seek(t) {
    this.t = max(0, min(this.tape.length, t));
    for (const r of this.riders) r.b.i = -1;
    this.sample();
  }
  update(dt) {
    this.t += dt * this.rate;
    if (this.t >= this.tape.length) {
      this.t = this.tape.length;
      this.sample();
      return false;
    }
    this.sample();
    return true;
  }
  sample() {
    const F = this.tape.f,
      u = this.t * HZ,
      i = min(F.length - 1, floor(u)),
      f = u - i,
      A = F[i],
      B = F[min(F.length - 1, i + 1)],
      T = this.track;
    if (!A) return;
    {
      const q = this.riders.length * N;
      this.rain = A[q];
      this.wet = A[q + 1];
    }
    this.riders.forEach((r, k) => {
      const o = k * N,
        b = r.b,
        L = j => mix(A[o + j], B[o + j], f);
      const jump = Math.hypot(B[o] - A[o], B[o + 1] - A[o + 1]) > 20,
        g = jump ? 0 : f;
      b.x = mix(A[o], B[o], g);
      b.z = mix(A[o + 1], B[o + 1], g);
      b.y = mix(A[o + 2], B[o + 2], g);
      b.psi = turn(A[o + 3], B[o + 3], g);
      b.phi = mix(A[o + 4], B[o + 4], g);
      b.phiT = mix(A[o + 4], B[o + 4], min(1, g + 1));
      b.vx = L(5);
      b.vy = L(6);
      b.ax = max(-14, min(12, (B[o + 5] - A[o + 5]) * HZ));
      b.pitch = L(7);
      b.thr = L(8);
      b.brk = L(9);
      b.rpm = L(10);
      b.delta = L(11);
      b.squat = L(12);
      b.usedR = L(13);
      b.usedF = 0;
      b.w = L(14);
      b.gear = A[o + 15];
      r.pos = A[o + 17];
      const cr = A[o + 16] > 0;
      b.crashed = cr ? 'fall' : null;
      b.cheer = !cr && A[o + 18] > 0.5;
      if (cr) {
        b.cv = L(18);
        b.cpsi = A[o + 19];
        const same = B[o + 16] > 0;
        const q = b.rider || (b.rider = {});
        const e = same ? f : 0;
        q.x = mix(A[o + 20], B[o + 20], e);
        q.y = mix(A[o + 21], B[o + 21], e);
        q.z = mix(A[o + 22], B[o + 22], e);
        q.roll = mix(A[o + 23], B[o + 23], e);
        q.yaw = mix(A[o + 24], B[o + 24], e);
        q.t = mix(A[o + 25], B[o + 25], e);
        q.vx = b.cv;
        q.vz = 0;
      } else b.rider = null;
      const p = T.project(b.x, b.z, b.i, b.p);
      b.i = p.i;
      b.slope = T.lerp(T.slope, p.s);
      b.bank = T.lerp(T.bank, p.s);
      b.surf = T.surfaceAt(p.s, p.d);
      b.lookYaw = max(-0.6, min(0.6, T.lerp(T.k, p.s + 12 + b.vx * 0.5) * 26));
      b.legHint = b.brk > 0.4 ? Math.sign(T.lerp(T.kl, p.s + 60 + b.vx)) : 0;
    });
  }
}

// The moments worth a second look for the rider in question: from a to b in tape time, whom to follow, and words for each instant.
export function moments(tape, end = Infinity) {
  const F = tape.f,
    R = tape.R,
    me = R.findIndex(r => r.me),
    out = [],
    pos = (i, k) => F[i][k * N + 17],
    down = (i, k) => F[i][k * N + 16] > 0,
    n = min(F.length, floor(min(end, 1e5) * HZ) + 1),
    add = (i, before, after, who, text) =>
      out.push({ a: max(0, i / HZ - before), b: i / HZ + after, who, caps: [[i / HZ, text]] });
  if (me < 0 || R.length < 2 || n < 15 * HZ) return out;
  add(0, 0, 7.5, me, 'The start');
  for (let i = floor(8 * HZ); i < n - 2; i++) {
    const was = pos(i - 1, me),
      now = pos(i, me);
    if (now < was && !down(i, me)) {
      // a place gained counts when it is still held a moment later, and not when the other rider was on the ground
      const k = R.findIndex((_, k) => k !== me && pos(i - 1, k) < was && pos(i, k) > now);
      if (k >= 0 && !down(i, k) && pos(min(n - 1, i + floor(2.2 * HZ)), me) <= now)
        add(i, 4, 2.2, me, `Past ${R[k].team.name} for ${ord(now)}`);
    }
    for (let k = 0; k < R.length; k++)
      if (down(i, k) && !down(i - 1, k)) {
        const f = F[i],
          d = hypot(f[k * N] - f[me * N], f[k * N + 1] - f[me * N + 1]);
        if (k === me) add(i, 3.2, 2.8, me, 'Down');
        else if (d < 130) add(i, 2.6, 2.6, k, `${R[k].team.name} falls`);
      }
  }
  if (end < 1e5) {
    add(floor(end * HZ), 5.5, 3, me, 'The finish');
    out[out.length - 1].b = min(tape.length, end + 3);
  }
  // join what runs together, and drop some of the middle when there is a lot of it
  const J = [];
  for (const m of out.sort((x, y) => x.caps[0][0] - y.caps[0][0])) {
    const l = J[J.length - 1];
    if (l && l.who === m.who && m.a < l.b + 1) {
      l.b = max(l.b, m.b);
      l.caps.push(...m.caps);
    } else {
      if (l && m.a < l.b) m.a = l.b;
      J.push(m);
    }
  }
  for (let i = 1; J.length > 10; i = 1 + ((i + 2) % (J.length - 2))) J.splice(i, 1);
  return J.filter(m => m.b - m.a > 1);
}
