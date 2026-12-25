// Rider and bike posing: a handful of targets blended by lean, tuck and braking, then two-bone limb solving.
import { BONE as B, NB, DIM } from './bikemesh.js';
// Vectors are borrowed from a ring and never handed back: a pose needs a few hundred, twelve times a frame, and none outlive it.
const ring = Array.from({ length: 2048 }, () => [0, 0, 0]);
let turn = 0;
const V = (x, y, z) => {
  const v = ring[(turn = (turn + 1) & 2047)];
  v[0] = x;
  v[1] = y;
  v[2] = z;
  return v;
};
const { sin, cos, sqrt, max, abs } = Math,
  mix = (a, b, t) => a + (b - a) * t,
  mx = (a, b, t) => V(mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)),
  clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const norm = v => {
    const l = sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1;
    return V(v[0] / l, v[1] / l, v[2] / l);
  },
  sub = (a, b) => V(a[0] - b[0], a[1] - b[1], a[2] - b[2]),
  cross = (a, b) => V(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]),
  scale = (a, k) => V(a[0] * k, a[1] * k, a[2] * k),
  gap = (a, b) => sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2),
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// column-major 4x4 from axes and origin
const put = (o, i, x, y, z, p) => {
  const k = i * 16;
  o[k] = x[0];
  o[k + 1] = x[1];
  o[k + 2] = x[2];
  o[k + 3] = 0;
  o[k + 4] = y[0];
  o[k + 5] = y[1];
  o[k + 6] = y[2];
  o[k + 7] = 0;
  o[k + 8] = z[0];
  o[k + 9] = z[1];
  o[k + 10] = z[2];
  o[k + 11] = 0;
  o[k + 12] = p[0];
  o[k + 13] = p[1];
  o[k + 14] = p[2];
  o[k + 15] = 1;
};
const spinZ = (o, i, a, cx, cy, s = 1) => {
  const c = cos(a) * s,
    d = sin(a) * s;
  put(o, i, V(c, d, 0), V(-d, c, 0), V(0, 0, s), V(cx - c * cx + d * cy, cy - d * cx - c * cy, 0));
};
// the largest share, up to 1, for which something still holds; found by halving, so that it changes smoothly from one picture to the next
const most = ok => {
  if (ok(1)) return 1;
  let a = 0,
    b = 1;
  for (let i = 0; i < 6; i++) {
    const m = (a + b) / 2;
    if (ok(m)) a = m;
    else b = m;
  }
  return a;
};
// limb: root a, target t, lengths, pole direction, bones; bind is straight down -y with +x to the pole
// the part of v that points straight away from the line along u: which way a joint really bends
const away = (v, u) => {
  const q = dot(v, u);
  return norm(V(v[0] - u[0] * q, v[1] - u[1] * q, v[2] - u[2] * q));
};
function limb(o, bu, bl, a, t, L1, L2, pole) {
  let d = sub(t, a),
    l = sqrt(dot(d, d));
  const m = (L1 + L2) * 0.995;
  if (l > m) {
    d = scale(d, m / l);
    l = m;
    t = V(a[0] + d[0], a[1] + d[1], a[2] + d[2]);
  }
  l = max(l, abs(L1 - L2) + 0.02);
  const u = norm(d),
    w = away(pole, u);
  const c = (L1 * L1 + l * l - L2 * L2) / (2 * L1 * l),
    s = sqrt(max(0, 1 - c * c)),
    j = V(a[0] + (u[0] * c + w[0] * s) * L1, a[1] + (u[1] * c + w[1] * s) * L1, a[2] + (u[2] * c + w[2] * s) * L1);
  const seg = (i, p, e, off) => {
    const y = norm(sub(p, e));
    let x = sub(w, scale(y, dot(w, y)));
    x = norm(x);
    const z = cross(x, y);
    put(o, i, x, y, z, V(p[0] + y[0] * off, p[1] + y[1] * off, p[2] + y[2] * off));
    return { x, y, z };
  };
  seg(bu, a, j, 0);
  const f = seg(bl, j, t, L1);
  return { j, t, f };
}
const basis = (up, fwd) => {
  const y = norm(up);
  let x = sub(fwd, scale(y, dot(fwd, y)));
  x = norm(x);
  return { x, y, z: cross(x, y) };
};
// A rider off the bike: loose limbs around a body lying along +x, then moved to bike space by matrix X (column-major, inverse bike * rider world)
export function poseLoose(P, X, t, calm) {
  const o = P.m,
    fl = 1 - calm,
    w = (a, b) => sin(t * a + b) * fl;
  const hip = V(-0.05, 0, 0),
    neck = V(0.47, 0.03 + 0.04 * w(7, 1), 0.03 * w(5, 2));
  const up = norm(sub(neck, hip));
  const pv = basis(up, V(0, 1, 0.15 * w(4, 0)));
  put(o, B.pelvis, pv.x, pv.y, pv.z, hip);
  const cb = V(neck[0] - pv.y[0] * 0.5, neck[1] - pv.y[1] * 0.5, neck[2] - pv.y[2] * 0.5);
  put(o, B.chest, pv.x, pv.y, pv.z, cb);
  const hb = basis(V(1, 0.25, 0.2 * w(3, 4)), V(-0.15, 1, 0.1));
  put(o, B.head, hb.x, hb.y, hb.z, V(neck[0] + 0.03, neck[1] + 0.01, neck[2]));
  for (const r of [-1, 1]) {
    const R = r > 0,
      S = V(cb[0] + pv.y[0] * 0.425, cb[1] + pv.y[1] * 0.425, r * 0.165),
      h = V(0.42 + 0.22 * w(6, r), 0.1 + 0.18 * w(8, r * 2), r * (0.5 + 0.1 * w(5, r)));
    limb(o, R ? B.uaR : B.uaL, R ? B.faR : B.faL, S, h, DIM.L1a, DIM.L2a, V(-0.6, 0.5, r * 0.4));
    const hf = basis(V(0, 1, 0), V(0.4, 0, r));
    put(o, R ? B.haR : B.haL, hf.x, hf.y, hf.z, h);
    const H = V(hip[0], hip[1], r * 0.095),
      f = V(-0.66 + 0.16 * w(5, r + 1) + (R ? 0.14 : 0), 0.0 + 0.16 * abs(w(6, r)), r * (0.22 + 0.12 * w(4, r)));
    limb(o, R ? B.thR : B.thL, R ? B.shR : B.shL, H, f, DIM.L1l, DIM.L2l, V(0.1, 1, r * 0.35));
    const fb = basis(V(1, 0.3, 0), V(-0.2, 1, r * 0.4));
    put(o, R ? B.ftR : B.ftL, fb.x, fb.y, fb.z, f);
  }
  for (let i = B.pelvis; i <= B.ftR; i++) {
    const k = i * 16,
      m = o.slice(k, k + 16);
    for (let c = 0; c < 4; c++)
      for (let q = 0; q < 4; q++)
        o[k + c * 4 + q] = X[q] * m[c * 4] + X[4 + q] * m[c * 4 + 1] + X[8 + q] * m[c * 4 + 2] + X[12 + q] * m[c * 4 + 3];
  }
}
// How the rider sits for each share of hanging off, from upright (first row) to all the way (last), for a corner to the right.
// Hips; neck; which way chest and pelvis turn; where the outer elbow points; how the outer knee lies against the tank
export const HANG = [
  [-0.284, 0.957, 0, 0.094, 1.252, 0, 0, 0, -0.25, -0.75, 0.75, 0.386, 0.237],
  [-0.296, 0.97, 0.021, 0.108, 1.217, 0.112, 0.163, -0.017, -0.609, -0.796, 0.928, 0.241, 0.312],
  [-0.292, 0.978, 0.082, 0.105, 1.179, 0.23, 0.299, 0.003, -0.583, -0.518, 1.048, 0.175, 0.456],
  [-0.29, 0.972, 0.115, 0.108, 1.127, 0.331, 0.433, 0.106, -0.581, 0.116, 1.128, 0.428, 0.422],
  [-0.295, 0.974, 0.13, 0.119, 1.091, 0.387, 0.337, 0.263, -0.775, 0.646, 0.699, 0.328, 0.523],
];
// what tucking in behind the screen, and sitting up to brake, change about the upright one: hips and neck, forwards and up
export const TUCK = [-0.025, 0.01, 0.081, -0.118, 0.079, 0.161, 0.024], // and where the elbows go
  SITUP = [-0.005, 0.028, 0.013, 0.089],
  // a leg out on the brakes: the hips rise, where the knee points, and how far out the boot hangs
  LEG = [0.023, 0.363, -0.8, 0.36];
const row = [[], []];
// the rows on either side of a, mixed so that nothing changes pace with a jerk
const seat = (a, o) => {
  const n = HANG.length - 1,
    x = a * n,
    k = Math.min(n - 1, x | 0),
    f = x - k,
    P = HANG[Math.max(0, k - 1)],
    A = HANG[k],
    B2 = HANG[k + 1],
    N = HANG[Math.min(n, k + 2)];
  for (let i = 0; i < A.length; i++)
    o[i] =
      A[i] + 0.5 * f * (B2[i] - P[i] + f * (2 * P[i] - 5 * A[i] + 4 * B2[i] - N[i] + f * (3 * (A[i] - B2[i]) + N[i] - P[i])));
  return o;
};
export function makePose() {
  return { m: new Float32Array(NB * 16), hang: 0, tuck: 0, sit: 0, leg: 0, look: 0, spin: 0, spinF: 0 };
}
// st: {lean (rad), steer (rad), spinF, spinR, speed, tuck 0..1, brake 0..1, leg 0..1, look, bob}
export function poseBike(P, st) {
  const o = P.m,
    I = V(1, 0, 0),
    J = V(0, 1, 0),
    K = V(0, 0, 1),
    h = clamp(st.hang, -1, 1),
    hh = clamp(st.hip ?? st.hang, -1, 1), // the hips move first, the chest follows
    a = abs(h),
    s = h < 0 ? -1 : 1,
    tk = st.tuck * (1 - a * 0.85),
    br = st.brake;
  // Suspension: the chassis sinks and pitches over wheels that stay on the road. How far each end has gone down, in metres:
  const dv = st.dive || 0,
    all = (st.sink || 0) + (st.bump || 0),
    cf = 0.056 * max(0, dv) + 0.034 * Math.min(0, dv) + all,
    sunk = -0.034 * max(0, dv) - 0.03 * Math.min(0, dv) + all * 0.8 + 0.034 * (st.low || 0), // `low`: the ride height device
    [fx, fy] = DIM.fw,
    [bx, by] = DIM.rw,
    pt = (sunk - cf) / (fx - bx),
    ct = cos(pt),
    sn0 = sin(pt),
    down = -(cf * -bx + sunk * fx) / (fx - bx),
    tip = v => V(v[0] * ct - v[1] * sn0, v[0] * sn0 + v[1] * ct, v[2]),
    ride = p => V(p[0] * ct - (p[1] - 0.45) * sn0, p[0] * sn0 + (p[1] - 0.45) * ct + 0.45 + down, p[2]);
  P.pt = pt;
  P.down = down;
  put(o, B.body, tip(I), tip(J), K, ride(V(0, 0, 0)));
  {
    // the swingarm turns about its pivot until its end is back at the axle
    const a = (ride(V(bx, by, 0))[1] - by) / (-0.1 - bx),
      c = cos(a + pt),
      d = sin(a + pt),
      q = ride(V(-0.1, 0.41, 0));
    put(o, B.swing, V(c, d, 0), V(-d, c, 0), K, V(q[0] - (c * -0.1 - d * 0.41), q[1] - (d * -0.1 + c * 0.41), 0));
  }
  // steering about the raked axis through the head
  const ax = norm(V(-sin(DIM.rake), cos(DIM.rake), 0)),
    c = cos(-st.steer),
    sn = sin(-st.steer),
    rot = v => {
      const d = dot(ax, v),
        x = cross(ax, v);
      return V(
        v[0] * c + x[0] * sn + ax[0] * d * (1 - c),
        v[1] * c + x[1] * sn + ax[1] * d * (1 - c),
        v[2] * c + x[2] * sn + ax[2] * d * (1 - c),
      );
    };
  const hp = V(DIM.head[0], DIM.head[1], 0),
    X = tip(rot(I)),
    Y = tip(rot(J)),
    Z = tip(rot(K)),
    sp = v => {
      const r = rot(sub(v, hp));
      return V(r[0] + hp[0], r[1] + hp[1], r[2] + hp[2]);
    };
  const up0 = ride(sp(V(0, 0, 0)));
  put(o, B.steer, X, Y, Z, up0);
  // the lower half of the fork slides along it until the axle is where the road holds it
  const org = V(up0[0], up0[1], up0[2]);
  {
    const ux = 0.398,
      uy = -0.917,
      d = (X[1] * fx + Y[1] * fy + up0[1] - fy) / (X[1] * ux + Y[1] * uy);
    for (let q = 0; q < 3; q++) org[q] -= (X[q] * ux + Y[q] * uy) * d;
  }
  put(o, B.slider, X, Y, Z, org);
  const blur = st.speed > 13;
  {
    const cw = cos(st.spinF),
      sw = sin(st.spinF),
      lx = V(cw, sw, 0),
      ly = V(-sw, cw, 0),
      q = V(fx - cw * fx + sw * fy, fy - sw * fx - cw * fy, 0);
    const R = v =>
        V(
          X[0] * v[0] + Y[0] * v[1] + Z[0] * v[2],
          X[1] * v[0] + Y[1] * v[1] + Z[1] * v[2],
          X[2] * v[0] + Y[2] * v[1] + Z[2] * v[2],
        ),
      t = R(q);
    put(o, B.wf, R(lx), R(ly), Z, V(t[0] + org[0], t[1] + org[1], t[2] + org[2]));
    if (blur) put(o, B.blurF, X, Y, Z, org);
    else put(o, B.blurF, V(0, 0, 0), V(0, 0, 0), V(0, 0, 0), org);
  }
  spinZ(o, B.wr, st.spinR, ...DIM.rw);
  if (blur) put(o, B.blurR, I, J, K, V(0, 0, 0));
  else put(o, B.blurR, V(0, 0, 0), V(0, 0, 0), V(0, 0, 0), V(DIM.rw[0], DIM.rw[1], 0));
  // rider: the hips slide off the seat and the chest follows, down beside the tank and never through it
  const bob = st.bob || 0,
    w = seat(abs(hh), row[0]), // the hips are ahead of
    c2 = seat(a, row[1]), // the chest
    s2 = hh < 0 ? -1 : 1,
    lift = bob + (st.rise || 0),
    lg = st.leg * (st.legSide || 0);
  let hip = V(
      w[0] + TUCK[0] * tk + SITUP[0] * br,
      w[1] + TUCK[1] * tk + SITUP[1] * br + LEG[0] * abs(lg) + bob * 0.3 + (st.rise || 0),
      s2 * w[2] - (st.stand || 0) * 0.055,
    ),
    neck = V(c2[3] + TUCK[2] * tk + SITUP[2] * br * (1 - a), c2[4] + TUCK[3] * tk + SITUP[3] * br * (1 - a), s * c2[5]);
  {
    const c = st.cheer || 0;
    if (c > 0.01) neck = mx(neck, V(-0.06, 1.33, 0), c * (1 - a) * 0.9);
  }
  neck[1] += lift * 0.8;
  const cl = cos(st.lean),
    sl = sin(st.lean),
    above = q => (q[1] - 0.085) * cl - q[2] * sl + 0.085, // height over the road of a point on the leaning bike
    grip = r => sp(V(DIM.head[0] - 0.088, DIM.head[1] - 0.028, r * 0.285)),
    loc = (b, v) =>
      V(
        b.x[0] * v[0] + b.y[0] * v[1] + b.z[0] * v[2],
        b.x[1] * v[0] + b.y[1] * v[1] + b.z[1] * v[2],
        b.x[2] * v[0] + b.y[2] * v[1] + b.z[2] * v[2],
      );
  let up, ch, cb;
  for (let q = 0; q < 3; q++) {
    up = norm(sub(neck, hip));
    ch = basis(up, V(0.55, -0.9, s * c2[6]));
    cb = V(neck[0] - ch.y[0] * 0.5, neck[1] - ch.y[1] * 0.5, neck[2] - ch.y[2] * 0.5);
    if (q === 2 || a < 0.15) break;
    // the helmet stays clear of the road, and the outer arm can still reach its bar
    const low = 0.3 - above(neck);
    if (low > 0) neck = V(neck[0], neck[1] + low * cl, neck[2] - low * sl);
    const sh = loc(ch, V(0.005, 0.41, -s * 0.18)),
      to = sub(grip(-s), V(cb[0] + sh[0], cb[1] + sh[1], cb[2] + sh[2])),
      far = sqrt(dot(to, to));
    if (far > 0.575) neck = mx(neck, V(neck[0] + to[0], neck[1] + to[1], neck[2] + to[2]), (far - 0.575) / far);
  }
  const pv = basis(V(up[0] * 0.8 + 0.0, up[1] + 0.12, up[2] * 0.7), V(1, -0.6, s2 * w[7]));
  put(o, B.pelvis, pv.x, pv.y, pv.z, hip);
  put(o, B.chest, ch.x, ch.y, ch.z, cb);
  {
    const roll = -st.lean * 0.42,
      yaw = h * 0.42 + (st.look || 0),
      pit = mix(mix(0.24, 0.06, tk), 0.2, br); // chin down, except when peering ahead through the screen
    const f = norm(V(cos(yaw) * cos(pit), -sin(pit), sin(yaw)));
    const u = norm(V(sin(pit), cos(roll), sin(roll)));
    const hb = basis(u, f),
      hx = V(neck[0] + ch.y[0] * 0.07 + 0.04, neck[1] + ch.y[1] * 0.03 + 0.005, neck[2] + ch.y[2] * 0.085);
    put(o, B.head, hb.x, hb.y, hb.z, hx);
  }
  for (const r of [-1, 1]) {
    const R = r > 0,
      ins = r * hh,
      inn = max(0, ins),
      out = max(0, -ins);
    const sh = loc(ch, V(0.005, 0.41, r * 0.18)),
      S = V(cb[0] + sh[0], cb[1] + sh[1], cb[2] + sh[2]),
      g = grip(r),
      wr = V(g[0] - 0.055, g[1] + 0.022, g[2] + r * 0.012);
    const ch2 = R ? 0 : (st.cheer || 0) * (1 - a * 0.8);
    if (ch2 > 0.01) {
      const t = V(S[0] + 0.12, S[1] + 0.5 + 0.07 * sin((st.time || 0) * 9), S[2] - 0.16);
      for (let q = 0; q < 3; q++) {
        wr[q] = mix(wr[q], t[q], ch2);
        g[q] = mix(g[q], t[q] + (q === 1 ? 0.055 : 0), ch2);
      }
    }
    let to = r * h > 0 ? V(-0.25, -0.75, r * 0.75) : V(c2[8], c2[9], r * c2[10]);
    to = norm(V(to[0] + TUCK[4] * tk, to[1] + TUCK[5] * tk, to[2] + r * TUCK[6] * tk));
    if (inn > 0.1) {
      // the inner elbow points at the road and stops just short of it
      const l = gap(S, wr) / 2,
        e = sqrt(max(0, DIM.L1a ** 2 - l * l)),
        mid = above(mx(S, wr, 0.5)),
        ax = norm(sub(wr, S)),
        dn = away(V(0, -cl, sl), ax),
        out = away(scale(cross(ax, V(0, cl, -sl)), r), ax); // level with the road
      const k = most(k => {
        const w = norm(mx(out, dn, k * 0.75)); // never straight down, from where it could only swing away in one go
        return mid + e * (w[1] * cl - w[2] * sl) > 0.075;
      });
      to = norm(mx(to, norm(mx(out, dn, k * 0.75)), clamp(inn * 1.4 - 0.2, 0, 1)));
    }
    limb(o, R ? B.uaR : B.uaL, R ? B.faR : B.faL, S, wr, DIM.L1a, DIM.L2a, to);
    const hf = basis(mx(V(0.15, 1, r * 0.1), V(-1, 0.2, 0), ch2), mx(V(1, -0.12, -r * 0.12), V(0.2, 1, 0.1), ch2)); // a raised fist points up
    put(o, R ? B.haR : B.haL, hf.x, hf.y, hf.z, V(g[0], g[1] + 0.01, g[2]));
    const hj = loc(pv, V(0.01, -0.045, r * 0.095)),
      H = V(hip[0] + hj[0], hip[1] + hj[1], hip[2] + hj[2]);
    const dang = clamp(lg * r, 0, 1);
    let ft = V(-0.335 - 0.02 * inn, 0.475 + 0.015 * inn, r * 0.195);
    ft = mx(ft, V(-0.1, 0.235, r * LEG[3]), dang);
    const sd = R ? 0 : st.stand || 0;
    if (sd > 0.01) {
      ft = mx(ft, V(-0.21, 0.105, -0.375), sd);
      ft[1] += 0.1 * sin(sd * 3.1416);
    }
    // the inner knee opens as far as the road below it allows
    const knee = q => norm(V(1 - 0.58 * q, mix(HANG[0][11], -0.15, q), r * mix(HANG[0][12], 1.41, q))),
      mid = mx(H, ft, 0.5),
      ax = norm(sub(ft, H)),
      e = sqrt(max(0, DIM.L1l ** 2 - (gap(ft, H) / 2) ** 2)),
      io =
        inn *
        most(k => {
          const q = k * inn,
            z = away(knee(q), ax);
          return above(V(mid[0] + z[0] * e, mid[1] + z[1] * e, mid[2] + z[2] * e)) > 0.09;
        });
    const kp = ins > 0 ? knee(io) : norm(V(1, w[11], r * w[12])),
      pole = dang > 0 ? norm(V(kp[0] + LEG[1] * dang, kp[1] + LEG[2] * dang, kp[2])) : kp;
    const kn = limb(o, R ? B.thR : B.thL, R ? B.shR : B.shL, H, ft, DIM.L1l, DIM.L2l, pole);
    const fb = basis(
      V(mix(0.12 - 0.3 * dang, 0, sd), 1, -r * 0.12 * (1 - sd)),
      V(1, mix(-0.12 - 0.3 * dang - 0.1 * inn, 0, sd), r * (0.1 + 0.35 * inn + 0.15 * sd)),
    );
    put(o, R ? B.ftR : B.ftL, fb.x, fb.y, fb.z, V(kn.t[0], kn.t[1], kn.t[2]));
  }
  // the rider goes with the chassis
  if (pt || down)
    for (let i = B.pelvis; i <= B.ftR; i++) {
      const k = i * 16;
      for (let q = 0; q < 12; q += 4) {
        const x = o[k + q],
          y = o[k + q + 1];
        o[k + q] = x * ct - y * sn0;
        o[k + q + 1] = x * sn0 + y * ct;
      }
      const x = o[k + 12],
        y = o[k + 13] - 0.45;
      o[k + 12] = x * ct - y * sn0;
      o[k + 13] = x * sn0 + y * ct + 0.45 + down;
    }
  return P;
}
