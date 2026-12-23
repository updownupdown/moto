// The motorcycle and rider as one posable mesh. Bike space: x forward, y up, z right, origin on the ground between the wheels.
// Every vertex follows one or two "bones"; bone matrices are computed in pose.js and passed straight to the shader.
import * as T from '../../vendor/three.min.js';
export const BONE = {
  body: 0,
  steer: 1,
  wf: 2,
  wr: 3,
  pelvis: 4,
  chest: 5,
  head: 6,
  uaL: 7,
  faL: 8,
  uaR: 9,
  faR: 10,
  haL: 11,
  haR: 12,
  thL: 13,
  shL: 14,
  thR: 15,
  shR: 16,
  ftL: 17,
  ftR: 18,
  blurF: 19,
  blurR: 20,
  swing: 21,
};
export const NB = 22;
export const DIM = {
  rw: [-0.715, 0.325],
  fw: [0.735, 0.3],
  head: [0.46, 0.92],
  rake: 0.42,
  L1a: 0.3,
  L2a: 0.285,
  L1l: 0.43,
  L2l: 0.43,
};
// material table: [r,g,b, roughness, metalness]
const M = {
  tyre: [0.018, 0.018, 0.019, 0.72, 0],
  rim: [0.05, 0.05, 0.055, 0.35, 0.8],
  rimG: [0.42, 0.27, 0.07, 0.32, 0.9],
  rimB: [0.03, 0.09, 0.3, 0.3, 0.85],
  rimS: [0.5, 0.51, 0.53, 0.3, 0.9],
  rimW: [0.78, 0.78, 0.76, 0.35, 0.1],
  lattice: [0.75, 0.2, 0.03, 0.35, 0.2],
  spoke: [0.045, 0.045, 0.05, 0.35, 0.7],
  carbon: [0.025, 0.026, 0.028, 0.28, 0.2],
  alu: [0.52, 0.53, 0.55, 0.34, 1],
  dark: [0.03, 0.031, 0.034, 0.6, 0.1],
  black: [0.012, 0.012, 0.013, 0.8, 0],
  gold: [0.72, 0.48, 0.13, 0.25, 1],
  ti: [0.36, 0.33, 0.31, 0.3, 1],
  burnt: [0.3, 0.2, 0.24, 0.3, 1],
  glass: [0.015, 0.018, 0.022, 0.06, 0.3],
  disc: [0.1, 0.09, 0.085, 0.5, 0.4],
  red: [0.5, 0.02, 0.01, 0.4, 0],
  chain: [0.38, 0.33, 0.22, 0.4, 0.9],
  seat: [0.02, 0.02, 0.022, 0.9, 0],
  glove: [0.03, 0.03, 0.032, 0.7, 0],
  puck: [0.75, 0.72, 0.66, 0.6, 0],
  light: [0.9, 0.04, 0.02, 0.4, 0],
};
const PAL = { main: 1, second: 2, accent: 3, suit: 4, suit2: 5, boot: 6 }; // team colours
// What tells one make from another. Nose: metres longer, share of the width, metres higher at the tip.
export const SHAPES = {
  felsina: { nose: [0, 1, 0], wing: 'pair', pipes: 'under', rim: 'rimG' },
  hamana: { nose: [-0.03, 1.08, -0.012], wing: 'loop', pipes: 'low', rim: 'rimB' },
  mattig: { nose: [0.02, 0.92, -0.04], wing: 'stack', pipes: 'side', rim: 'rim', lattice: true },
  veneta: { nose: [0.05, 0.86, -0.012], wing: 'blade', pipes: 'twin', rim: 'rimS' },
  akatsuki: { nose: [-0.015, 1.02, 0.018], wing: 'tusk', pipes: 'high', rim: 'rimW' },
};
const warp =
  ([len, w, up]) =>
  (x, y, z) => {
    const t = Math.max(0, Math.min(1, (x - 0.42) / 0.5)),
      s = t * t * (3 - 2 * t);
    return [x + len * s, y + up * s, z * (1 + (w - 1) * s)];
  };
export class Mesher {
  constructor() {
    this.p = [];
    this.c = [];
    this.m = [];
    this.b = [];
    this.u = [];
    this.i = [];
    this.bone = 0;
  }
  vert(x, y, z, mat, u = -1, v = -1, b2 = -1, w = 0) {
    if (this.warp && this.bone === BONE.body && x > 0.42) [x, y, z] = this.warp(x, y, z);
    this.p.push(x, y, z);
    if (typeof mat === 'string') {
      const q = M[mat];
      if (q) {
        this.c.push(q[0], q[1], q[2], 0);
        this.m.push(q[3], q[4]);
      } else {
        this.c.push(1, 1, 1, PAL[mat]);
        this.m.push(
          mat === 'suit' || mat === 'suit2' || mat === 'boot' ? 0.48 : 0.22,
          mat === 'suit' || mat === 'suit2' ? 0.0 : 0.15,
        );
      }
    } else {
      this.c.push(1, 1, 1, 9);
      this.m.push(mat.r ?? 0.2, 0.12);
    }
    this.b.push(this.bone, b2 < 0 ? this.bone : b2, w);
    this.u.push(u, v);
    return this.p.length / 3 - 1;
  }
  tri(a, b, c) {
    this.i.push(a, b, c);
  }
  // smooth surface through a control net [rows][cols] of [x,y,z] using clamped cubic B-splines
  patch(net, nu, nv, mat, { uv = null, flip = false, mirror = false, weights = null, closedV = false } = {}) {
    const R = net.length,
      C = net[0].length,
      bs = (P, n, t, closed) => {
        const s = closed ? n : n + 1,
          x = t * (closed ? n : n - 1),
          k = Math.min(Math.floor(x), closed ? n - 1 : n - 2),
          f = x - k,
          w = [(1 - f) ** 3 / 6, (3 * f ** 3 - 6 * f * f + 4) / 6, (-3 * f ** 3 + 3 * f * f + 3 * f + 1) / 6, f ** 3 / 6],
          o = [0, 0, 0];
        for (let j = -1; j <= 2; j++) {
          let id = k + j;
          if (closed) id = (id + n) % n;
          let q;
          if (id < 0) {
            const a = P(0),
              b = P(1);
            q = [2 * a[0] - b[0], 2 * a[1] - b[1], 2 * a[2] - b[2]];
          } else if (id > n - 1) {
            const a = P(n - 1),
              b = P(n - 2);
            q = [2 * a[0] - b[0], 2 * a[1] - b[1], 2 * a[2] - b[2]];
          } else q = P(id);
          o[0] += w[j + 1] * q[0];
          o[1] += w[j + 1] * q[1];
          o[2] += w[j + 1] * q[2];
        }
        return o;
      };
    const sides = mirror ? [1, -1] : [1];
    for (const s of sides) {
      const st = this.p.length / 3;
      for (let i = 0; i <= nu; i++) {
        const u = i / nu,
          row = c => bs(r => net[r][c], R, u, false);
        const cols = Array.from({ length: C }, (_, c) => row(c));
        for (let j = 0; j <= nv; j++) {
          const v = j / nv,
            q = bs(c => cols[c], C, v, closedV);
          let U = -1,
            V = -1;
          if (uv) [U, V] = uv(q[0], q[1], q[2] * s, u, v, s);
          const wt = weights ? weights(u, v, q) : null;
          this.vert(q[0], q[1], q[2] * s, mat, U, V, wt ? wt[0] : -1, wt ? wt[1] : 0);
        }
      }
      let dir = s > 0 !== flip;
      if (mirror) {
        const a = (st + (nu >> 1) * (nv + 1) + (nv >> 1)) * 3,
          b = a + (nv + 1) * 3,
          c = a + 3,
          P = this.p,
          nz = (P[b] - P[a]) * (P[c + 1] - P[a + 1]) - (P[b + 1] - P[a + 1]) * (P[c] - P[a]);
        dir = nz * s > 0;
      }
      for (let i = 0; i < nu; i++)
        for (let j = 0; j < nv; j++) {
          const a = st + i * (nv + 1) + j,
            b = a + nv + 1;
          if (dir) {
            this.tri(a, b, a + 1);
            this.tri(a + 1, b, b + 1);
          } else {
            this.tri(a, a + 1, b);
            this.tri(a + 1, b + 1, b);
          }
        }
    }
  }
  // solid from elliptical rings: {c:[x,y,z], a:[ax,ay,az] (half axis 1), b:[..] (half axis 2), e: squareness}
  rings(rs, n, mat, { uv = null, weights = null, cap = true, sub = 1 } = {}) {
    const st = this.p.length / 3,
      L = [];
    for (let i = 0; i < rs.length - 1; i++)
      for (let k = 0; k < sub; k++) {
        const f = k / sub,
          g = f * f * (3 - 2 * f),
          A = rs[i],
          B = rs[i + 1],
          P = rs[Math.max(0, i - 1)],
          Q = rs[Math.min(rs.length - 1, i + 2)],
          cr = (p0, p1, p2, p3) =>
            0.5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f ** 3);
        L.push({
          c: A.c.map((_, d) => cr(P.c[d], A.c[d], B.c[d], Q.c[d])),
          a: A.a.map((_, d) => cr(P.a[d], A.a[d], B.a[d], Q.a[d])),
          b: A.b.map((_, d) => cr(P.b[d], A.b[d], B.b[d], Q.b[d])),
          e: (A.e || 2) + ((B.e || 2) - (A.e || 2)) * g,
        });
      }
    L.push({ e: 2, ...rs[rs.length - 1] });
    L.forEach((r, k) => {
      for (let j = 0; j <= n; j++) {
        const t = (j / n) * 6.283185,
          c = Math.cos(t),
          s = Math.sin(t),
          pw = 2 / (r.e || 2),
          x = Math.sign(c) * Math.abs(c) ** pw,
          y = Math.sign(s) * Math.abs(s) ** pw;
        const q = [0, 1, 2].map(d => r.c[d] + r.a[d] * x + r.b[d] * y);
        let U = -1,
          V = -1;
        if (uv) [U, V] = uv(q[0], q[1], q[2], k / (L.length - 1), j / n);
        const w = weights ? weights(k / (L.length - 1), q) : null;
        this.vert(
          q[0],
          q[1],
          q[2],
          typeof mat === 'function' ? mat(k / (L.length - 1), j / n, q) : mat,
          U,
          V,
          w ? w[0] : -1,
          w ? w[1] : 0,
        );
      }
    });
    const o = rs[0],
      z = rs[rs.length - 1],
      ax = [z.c[0] - o.c[0], z.c[1] - o.c[1], z.c[2] - o.c[2]],
      cx = [o.a[1] * o.b[2] - o.a[2] * o.b[1], o.a[2] * o.b[0] - o.a[0] * o.b[2], o.a[0] * o.b[1] - o.a[1] * o.b[0]],
      fl = ax[0] * cx[0] + ax[1] * cx[1] + ax[2] * cx[2] < 0;
    for (let k = 0; k < L.length - 1; k++)
      for (let j = 0; j < n; j++) {
        const a = st + k * (n + 1) + j,
          b = a + n + 1;
        if (fl) {
          this.tri(a, b, a + 1);
          this.tri(a + 1, b, b + 1);
        } else {
          this.tri(a, a + 1, b);
          this.tri(a + 1, b + 1, b);
        }
      }
    if (cap)
      for (const [k, f] of [
        [0, !fl],
        [L.length - 1, fl],
      ]) {
        const r = L[k],
          w = weights ? weights(k ? 1 : 0, r.c) : null,
          m = typeof mat === 'function' ? mat(k ? 1 : 0, 0, r.c) : mat;
        const c = this.vert(...r.c, m, -1, -1, w ? w[0] : -1, w ? w[1] : 0),
          s2 = [];
        for (let j = 0; j <= n; j++) {
          const a = (st + k * (n + 1) + j) * 3;
          s2.push(this.vert(this.p[a], this.p[a + 1], this.p[a + 2], m, -1, -1, w ? w[0] : -1, w ? w[1] : 0));
        }
        for (let j = 0; j < n; j++) f ? this.tri(c, s2[j + 1], s2[j]) : this.tri(c, s2[j], s2[j + 1]);
      }
  }
  tube(a, b, r0, r1, n, mat) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      l = Math.hypot(...d),
      k = d.map(v => v / l),
      h = Math.abs(k[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    let u = [k[1] * h[2] - k[2] * h[1], k[2] * h[0] - k[0] * h[2], k[0] * h[1] - k[1] * h[0]];
    const ul = Math.hypot(...u);
    u = u.map(v => v / ul);
    const w = [k[1] * u[2] - k[2] * u[1], k[2] * u[0] - k[0] * u[2], k[0] * u[1] - k[1] * u[0]];
    this.rings(
      [
        { c: a, a: u.map(v => v * r0), b: w.map(v => v * r0) },
        { c: b, a: u.map(v => v * r1), b: w.map(v => v * r1) },
      ],
      n,
      mat,
    );
  }
  pipe(pts, r, n, mat, sub = 4) {
    const rs = pts.map((p, i) => {
      const a = pts[Math.max(0, i - 1)],
        b = pts[Math.min(pts.length - 1, i + 1)],
        d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
        l = Math.hypot(...d),
        k = d.map(v => v / l),
        h = [0, 0, 1];
      let u =
        Math.abs(k[2]) > 0.9 ? [0, 1, 0] : [k[1] * h[2] - k[2] * h[1], k[2] * h[0] - k[0] * h[2], k[0] * h[1] - k[1] * h[0]];
      const ul = Math.hypot(...u);
      u = u.map(v => v / ul);
      const w = [k[1] * u[2] - k[2] * u[1], k[2] * u[0] - k[0] * u[2], k[0] * u[1] - k[1] * u[0]],
        R = Array.isArray(r) ? r[i] : r;
      return { c: p, a: u.map(v => v * R), b: w.map(v => v * R) };
    });
    this.rings(rs, n, mat, { sub });
  }
  // surface of revolution about the z axis, profile [[radius, z, material]...]
  lathe(pr, n, cx, cy) {
    const st = this.p.length / 3;
    for (let i = 0; i <= n; i++) {
      const t = (i / n) * 6.283185,
        c = Math.cos(t),
        s = Math.sin(t);
      for (const [r, z, m] of pr) this.vert(cx + c * r, cy + s * r, z, m);
    }
    const k = pr.length;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < k - 1; j++) {
        const a = st + i * k + j,
          b = a + k;
        this.tri(a, a + 1, b);
        this.tri(a + 1, b + 1, b);
      }
  }
  box(c, h, mat, rot = 0) {
    const P = [],
      cr = Math.cos(rot),
      sr = Math.sin(rot);
    for (const sx of [-1, 1])
      for (const sy of [-1, 1])
        for (const sz of [-1, 1]) {
          const x = sx * h[0],
            y = sy * h[1];
          P.push([c[0] + x * cr - y * sr, c[1] + x * sr + y * cr, c[2] + sz * h[2]]);
        }
    for (const f of [
      [0, 1, 3, 2],
      [4, 6, 7, 5],
      [0, 4, 5, 1],
      [2, 3, 7, 6],
      [0, 2, 6, 4],
      [1, 5, 7, 3],
    ]) {
      const v = f.map(k => this.vert(...P[k], mat));
      this.tri(v[0], v[1], v[2]);
      this.tri(v[0], v[2], v[3]);
    }
  }
  geometry() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
    g.setAttribute('aC', new T.Float32BufferAttribute(this.c, 4));
    g.setAttribute('aM', new T.Float32BufferAttribute(this.m, 2));
    g.setAttribute('aB', new T.Float32BufferAttribute(this.b, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.u, 2));
    g.setIndex(this.i);
    g.computeVertexNormals();
    weld(g);
    g.boundingSphere = new T.Sphere(new T.Vector3(0, 0.7, 0), 1.7);
    return g;
  }
}
// average normals of coincident seam vertices whose normals already roughly agree
function weld(g) {
  const p = g.attributes.position,
    n = g.attributes.normal,
    b = g.attributes.aB,
    m = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = `${Math.round(p.getX(i) * 5e3)},${Math.round(p.getY(i) * 5e3)},${Math.round(p.getZ(i) * 5e3)},${b.getX(i)}`;
    (m.get(k) || m.set(k, []).get(k)).push(i);
  }
  for (const L of m.values())
    if (L.length > 1) {
      const N = L.map(i => [n.getX(i), n.getY(i), n.getZ(i)]);
      L.forEach((i, a) => {
        let s = [0, 0, 0];
        N.forEach(q => {
          if (q[0] * N[a][0] + q[1] * N[a][1] + q[2] * N[a][2] > 0.35) s = s.map((v, d) => v + q[d]);
        });
        const l = Math.hypot(...s) || 1;
        n.setXYZ(i, s[0] / l, s[1] / l, s[2] / l);
      });
    }
}

const clamp01 = x => Math.max(0, Math.min(1, x));
// livery atlas regions in uv: right side, left side, top strip, rider back, helmet
export const REG = {
  R: [0, 0.5, 0.5, 0.5],
  L: [0.5, 0.5, 0.5, 0.5],
  top: [0, 0, 0.375, 0.5],
  back: [0.375, 0, 0.25, 0.5],
  helm: [0.625, 0, 0.375, 0.5],
};
const at = (r, u, v) => [r[0] + r[2] * (0.01 + 0.98 * clamp01(u)), r[1] + r[3] * (0.01 + 0.98 * clamp01(v))];
// fairing sides are painted by looking at the bike side-on: x from -1.0 to 1.0, y from .1 to 1.2
const sideUV = (x, y, z) => at(z >= 0 ? REG.R : REG.L, z >= 0 ? (x + 1.0) / 2 : (1.0 - x) / 2, (y - 0.1) / 1.1);
const topUV = (x, y, z) => at(REG.top, z / 0.6 + 0.5, (x + 1) / 2);

// windscreen: one thin curved pane from the nose up to the rider's eyeline
function screen(b, n) {
  const row = (x, y, w, d) => [
    [x - d, y - 0.075, -w],
    [x - d * 0.35, y - 0.022, -w * 0.72],
    [x, y, 0],
    [x - d * 0.35, y - 0.022, w * 0.72],
    [x - d, y - 0.075, w],
  ];
  b.bone = BONE.body;
  b.patch(
    [
      row(0.74, 1.005, 0.075, 0.03),
      row(0.665, 1.052, 0.118, 0.06),
      row(0.565, 1.1, 0.142, 0.085),
      row(0.47, 1.142, 0.148, 0.1),
      row(0.4, 1.172, 0.138, 0.1),
    ],
    Math.max(6, n(14)),
    Math.max(6, n(16)),
    'glass',
  );
}
export function buildGlass(make) {
  const b = new Mesher();
  b.warp = warp(SHAPES[make].nose);
  screen(b, k => k);
  return b.geometry();
}
export function buildBike(q = 1, wings = true, make = 'felsina') {
  // q: 1 full detail, .5 rivals, .25 far away
  const shape = SHAPES[make],
    b = new Mesher(),
    n = k => Math.max(3, Math.round(k * q)),
    P = { r: 0.16 },
    hi = q > 0.7,
    mid = q > 0.4;
  b.warp = warp(shape.nose);
  // --- wheels
  const wheel = (bone, blur, [cx, cy], R, w, rimR, rimM) => {
    b.bone = bone;
    const pr = [],
      K = n(7);
    const inner = rimR;
    pr.push([inner, -w * 0.62, 'black']);
    for (let i = 0; i <= K * 2; i++) {
      const a = -1 + i / K,
        ang = a * 1.42;
      pr.push([R - w + w * Math.cos(ang) * 1.0, ((w * Math.sin(ang)) / Math.sin(1.42)) * 1.0, 'tyre']);
    }
    pr.push([inner, w * 0.62, 'black']);
    b.lathe(pr, n(44), cx, cy);
    for (const s of [-1, 1])
      if (hi)
        b.lathe(
          s > 0
            ? [
                [R - w * 0.95 - 0.012, w * 1.003, 'accent'],
                [R - w * 0.95 - 0.02, w * 0.99, 'accent'],
              ]
            : [
                [R - w * 0.95 - 0.02, -w * 0.99, 'accent'],
                [R - w * 0.95 - 0.012, -w * 1.003, 'accent'],
              ],
          n(44),
          cx,
          cy,
        );
    b.lathe(
      [
        [inner + 0.004, -w * 0.64, rimM],
        [inner - 0.018, -w * 0.6, rimM],
        [inner - 0.026, -w * 0.3, rimM],
        [inner - 0.026, w * 0.3, rimM],
        [inner - 0.018, w * 0.6, rimM],
        [inner + 0.004, w * 0.64, rimM],
      ],
      n(36),
      cx,
      cy,
    );
    b.lathe(
      [
        [0.001, -0.05, 'dark'],
        [0.045, -0.05, 'dark'],
        [0.045, 0.05, 'dark'],
        [0.001, 0.05, 'dark'],
      ],
      n(12),
      cx,
      cy,
    );
    if (mid)
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * 6.2832;
        for (const da of [-0.12, 0.12])
          b.tube(
            [cx + Math.cos(a) * 0.035, cy + Math.sin(a) * 0.035, 0],
            [cx + Math.cos(a + da) * (inner - 0.02), cy + Math.sin(a + da) * (inner - 0.02), 0],
            0.013,
            0.009,
            n(6),
            'spoke',
          );
      }
    b.bone = blur;
    b.lathe(
      [
        [0.045, -0.012, 'spoke'],
        [inner * 0.55, -0.018, 'dark'],
        [inner - 0.02, -0.024, 'spoke'],
      ],
      n(28),
      cx,
      cy,
    );
    b.lathe(
      [
        [inner - 0.02, 0.024, 'spoke'],
        [inner * 0.55, 0.018, 'dark'],
        [0.045, 0.012, 'spoke'],
      ],
      n(28),
      cx,
      cy,
    );
  };
  wheel(BONE.wf, BONE.blurF, DIM.fw, 0.3, 0.058, 0.215, shape.rim);
  wheel(BONE.wr, BONE.blurR, DIM.rw, 0.325, 0.097, 0.216, shape.rim);
  // --- front end (turns with the bars)
  b.bone = BONE.steer;
  const [hx, hy] = DIM.head,
    ry = Math.cos(DIM.rake),
    rx = Math.sin(DIM.rake),
    [fx, fy] = DIM.fw;
  for (const s of [-1, 1]) {
    const z = s * 0.098,
      top = [hx - 0.04, hy + 0.06],
      ax = [fx - 0.02, fy];
    const L = f => [top[0] + (ax[0] - top[0]) * f, top[1] + (ax[1] - top[1]) * f, z];
    b.tube(L(0), L(0.55), 0.029, 0.029, n(12), 'gold');
    b.tube(L(0.5), L(0.98), 0.023, 0.021, n(12), 'dark');
    b.box([fx - 0.01, fy + 0.01, z], [0.035, 0.045, 0.016], 'dark');
    b.lathe(
      s > 0
        ? [
            [0.165, 0.072, 'disc'],
            [0.165, 0.078, 'disc'],
            [0.105, 0.078, 'disc'],
            [0.105, 0.072, 'disc'],
          ]
        : [
            [0.105, -0.072, 'disc'],
            [0.105, -0.078, 'disc'],
            [0.165, -0.078, 'disc'],
            [0.165, -0.072, 'disc'],
          ],
      n(32),
      fx,
      fy,
    );
    b.box([fx - 0.135, fy + 0.075, s * 0.078], [0.028, 0.055, 0.024], 'gold', -0.5);
    if (mid) {
      b.tube([hx - 0.03, hy - 0.01, s * 0.1], [hx - 0.1, hy - 0.035, s * 0.335], 0.013, 0.013, n(8), 'dark');
      b.tube([hx - 0.075, hy - 0.025, s * 0.235], [hx - 0.1, hy - 0.035, s * 0.345], 0.018, 0.018, n(10), 'black');
      b.pipe(
        [
          [hx + 0.005, hy - 0.02, s * 0.2],
          [hx + 0.035, hy - 0.03, s * 0.27],
          [hx + 0.01, hy - 0.035, s * 0.35],
        ],
        0.006,
        5,
        'alu',
        2,
      );
      b.pipe(
        [
          [hx - 0.1, hy - 0.035, s * 0.352],
          [hx + 0.0, hy - 0.02, s * 0.372],
          [hx + 0.075, hy - 0.02, s * 0.345],
        ],
        0.009,
        6,
        'carbon',
        2,
      );
    }
  }
  b.box([hx - 0.035, hy + 0.055, 0], [0.026, 0.01, 0.082], 'carbon', -DIM.rake);
  if (hi) {
    // what you see from the saddle: fork caps, the steering nut, the brake reservoir and its hose
    const top = (z, r, h, mat) =>
      b.tube([hx - 0.034, hy + 0.05, z], [hx - 0.034 - rx * h, hy + 0.05 + ry * h, z], r, r * 0.92, n(16), mat);
    for (const s of [-1, 1]) {
      top(s * 0.098, 0.036, 0.024, 'dark');
      top(s * 0.098, 0.024, 0.034, 'gold');
      top(s * 0.098, 0.009, 0.044, 'dark');
    }
    top(0, 0.021, 0.026, 'alu');
    top(0, 0.011, 0.032, 'dark');
    b.tube([hx - 0.02, hy + 0.0, 0.175], [hx - 0.035, hy + 0.05, 0.178], 0.016, 0.018, n(12), 'dark');
    b.pipe(
      [
        [hx - 0.03, hy + 0.0, 0.18],
        [hx + 0.03, hy + 0.03, 0.15],
        [hx + 0.05, hy + 0.0, 0.09],
        [hx + 0.03, hy - 0.08, 0.05],
      ],
      0.005,
      6,
      'black',
      3,
    );
  }
  b.box([hx + 0.02, hy - 0.1, 0], [0.03, 0.018, 0.12], 'alu', -DIM.rake);
  {
    const net = [];
    for (let i = 0; i <= 6; i++) {
      const a = 0.1 + (i / 6) * 2.25,
        r = 0.318 + (i === 0 || i === 6 ? -0.004 : 0.006);
      const cx = fx + Math.cos(a) * r,
        cy = fy + Math.sin(a) * r,
        dx = Math.cos(a) * -0.05,
        dy = Math.sin(a) * -0.05;
      net.push([
        [cx + dx, cy + dy, -0.078],
        [cx + dx * 0.2, cy + dy * 0.2, -0.068],
        [cx + Math.cos(a) * 0.012, cy + Math.sin(a) * 0.012, 0],
        [cx + dx * 0.2, cy + dy * 0.2, 0.068],
        [cx + dx, cy + dy, 0.078],
      ]);
    }
    b.patch(net, n(14), n(10), 'carbon', { flip: true });
  }
  // --- frame, engine, swingarm
  b.bone = BONE.body;
  b.rings(
    [
      { c: [0.26, 0.3, 0], a: [0.1, 0, 0], b: [0, 0, 0.15], e: 3 },
      { c: [0.2, 0.52, 0], a: [0.16, 0, 0], b: [0, 0, 0.17], e: 3 },
      { c: [0.12, 0.74, 0], a: [0.18, 0, 0], b: [0, 0, 0.14], e: 3 },
    ],
    n(14),
    'dark',
  );
  b.rings(
    [
      { c: [-0.02, 0.3, 0], a: [0.12, 0, 0], b: [0, 0, 0.15], e: 3 },
      { c: [-0.05, 0.48, 0], a: [0.1, 0, 0], b: [0, 0, 0.15], e: 3 },
      { c: [-0.08, 0.62, 0], a: [0.08, 0, 0], b: [0, 0, 0.1], e: 3 },
    ],
    n(14),
    'dark',
  );
  for (const s of [-1, 1]) {
    b.rings(
      [
        { c: [hx - 0.05, 0.86, s * 0.06], a: [0, 0.06, 0], b: [0, 0, 0.018] },
        { c: [0.22, 0.8, s * 0.15], a: [0, 0.065, 0], b: [0, 0, 0.018] },
        { c: [0.0, 0.68, s * 0.155], a: [0.03, 0.055, 0], b: [0, 0, 0.02] },
        { c: [-0.12, 0.5, s * 0.13], a: [0.055, 0.02, 0], b: [0, 0, 0.022] },
        { c: [-0.13, 0.36, s * 0.12], a: [0.05, 0, 0], b: [0, 0, 0.02] },
      ],
      n(10),
      'alu',
      { sub: 2 },
    );
    if (shape.lattice && mid) {
      // a cage of short steel tubes over the beam
      const T1 = [
          [hx - 0.06, 0.92],
          [0.24, 0.87],
          [0.05, 0.76],
          [-0.1, 0.6],
        ],
        T2 = [
          [hx - 0.05, 0.8],
          [0.2, 0.73],
          [0.02, 0.61],
          [-0.13, 0.47],
        ],
        zz = [0.08, 0.176, 0.182, 0.158];
      for (let k = 0; k < 4; k++) {
        const P1 = [...T1[k], s * zz[k]],
          P2 = [...T2[k], s * zz[k]];
        b.tube(P1, P2, 0.012, 0.012, n(6), 'lattice');
        if (k < 3) {
          const N1 = [...T1[k + 1], s * zz[k + 1]],
            N2 = [...T2[k + 1], s * zz[k + 1]];
          b.tube(P1, N1, 0.014, 0.014, n(6), 'lattice');
          b.tube(P2, N2, 0.014, 0.014, n(6), 'lattice');
          b.tube(P2, N1, 0.011, 0.011, n(6), 'lattice');
        }
      }
    }
    b.tube([-0.15, 0.4, s * 0.12], [-0.27, 0.395, s * 0.16], 0.012, 0.012, n(8), 'alu');
    b.tube([-0.26, 0.395, s * 0.15], [-0.27, 0.395, s * 0.235], 0.013, 0.013, n(8), 'dark');
    b.box([-0.23, 0.46, s * 0.125], [0.045, 0.07, 0.005], 'carbon', 0.3);
  }
  b.bone = BONE.swing;
  for (const s of [-1, 1])
    b.rings(
      [
        { c: [-0.12, 0.41, s * 0.09], a: [0, 0.05, 0], b: [0, 0, 0.03], e: 3 },
        { c: [-0.32, 0.4, s * 0.125], a: [0, 0.062, 0], b: [0, 0, 0.022], e: 3 },
        { c: [-0.55, 0.36, s * 0.135], a: [0, 0.045, 0], b: [0, 0, 0.018], e: 3 },
        { c: [-0.77, 0.325, s * 0.135], a: [0, 0.032, 0], b: [0, 0, 0.015], e: 3 },
      ],
      n(10),
      'carbon',
      { sub: 2 },
    );
  b.tube([DIM.rw[0], DIM.rw[1], -0.165], [DIM.rw[0], DIM.rw[1], 0.165], 0.018, 0.018, n(10), 'alu');
  b.lathe(
    [
      [0.112, 0.108, 'disc'],
      [0.112, 0.113, 'disc'],
      [0.07, 0.113, 'disc'],
      [0.07, 0.108, 'disc'],
    ],
    n(24),
    ...DIM.rw,
  );
  b.lathe(
    [
      [0.06, -0.118, 'alu'],
      [0.098, -0.118, 'alu'],
      [0.098, -0.111, 'alu'],
      [0.06, -0.111, 'alu'],
    ],
    n(24),
    ...DIM.rw,
  );
  for (const y of [0.422, 0.232])
    b.box([-0.42, y * 0.5 + 0.19 + (y > 0.3 ? 0.02 : -0.02), -0.115], [0.3, 0.007, 0.006], 'chain', y > 0.3 ? 0.05 : -0.08);
  {
    const net = [];
    for (let i = 0; i <= 4; i++) {
      const a = 0.75 + (i / 4) * 1.15,
        r = 0.345,
        cx = DIM.rw[0] + Math.cos(a) * r,
        cy = DIM.rw[1] + Math.sin(a) * r,
        ix = -Math.cos(a) * 0.05,
        iy = -Math.sin(a) * 0.05;
      net.push([
        [cx + ix, cy + iy, -0.115],
        [cx, cy, -0.09],
        [cx, cy, 0.09],
        [cx + ix, cy + iy, 0.115],
      ]);
    }
    b.patch(net, n(10), n(8), 'carbon', { flip: true });
  }
  // --- bodywork
  b.bone = BONE.body;
  const uvS = { uv: (x, y, z) => sideUV(x, y, z) };
  const side = [
    [
      [0.84, 0.885, 0.1],
      [0.63, 0.985, 0.165],
      [0.42, 1.0, 0.205],
      [0.22, 0.945, 0.2],
      [0.06, 0.87, 0.165],
    ],
    [
      [0.875, 0.8, 0.085],
      [0.67, 0.8, 0.19],
      [0.43, 0.8, 0.25],
      [0.2, 0.78, 0.245],
      [0.0, 0.735, 0.195],
    ],
    [
      [0.64, 0.665, 0.15],
      [0.54, 0.63, 0.205],
      [0.37, 0.6, 0.24],
      [0.15, 0.58, 0.238],
      [-0.07, 0.565, 0.19],
    ],
    [
      [0.53, 0.47, 0.14],
      [0.455, 0.43, 0.19],
      [0.31, 0.4, 0.22],
      [0.09, 0.4, 0.215],
      [-0.11, 0.41, 0.17],
    ],
    [
      [0.455, 0.275, 0.1],
      [0.39, 0.245, 0.14],
      [0.25, 0.225, 0.165],
      [0.03, 0.225, 0.16],
      [-0.16, 0.25, 0.13],
    ],
    [
      [0.41, 0.205, 0],
      [0.35, 0.175, 0],
      [0.22, 0.158, 0],
      [0.0, 0.158, 0],
      [-0.18, 0.185, 0],
    ],
  ];
  b.patch(side, n(22), n(18), P, { ...uvS, mirror: true });
  // nose, screen
  const nose = (x, top, bot, w, e = 2.2) => ({ c: [x, (top + bot) / 2, 0], a: [0, 0, w], b: [0, (top - bot) / 2, 0], e });
  b.rings(
    [
      nose(0.965, 0.872, 0.842, 0.03),
      nose(0.93, 0.905, 0.805, 0.082),
      nose(0.84, 0.965, 0.765, 0.145),
      nose(0.72, 1.03, 0.745, 0.182),
      nose(0.58, 1.075, 0.74, 0.205),
      nose(0.46, 1.09, 0.76, 0.214),
      nose(0.36, 1.06, 0.82, 0.19),
    ],
    n(26),
    P,
    { sub: hi ? 3 : 1, uv: (x, y, z) => sideUV(x, y, z), cap: false },
  );
  if (q < 1) screen(b, n);
  // the mouth that feeds the airbox
  b.rings(
    [
      { c: [0.958, 0.842, 0], a: [0, 0, 0.05], b: [0, 0.021, 0], e: 3 },
      { c: [0.966, 0.842, 0], a: [0, 0, 0.054], b: [0, 0.024, 0], e: 3 },
      { c: [0.962, 0.842, 0], a: [0, 0, 0.044], b: [0, 0.016, 0], e: 3 },
      { c: [0.93, 0.845, 0], a: [0, 0, 0.036], b: [0, 0.012, 0], e: 3 },
    ],
    n(16),
    'black',
  );
  if (mid) {
    b.box([0.475, 1.005, 0], [0.01, 0.04, 0.068], 'black', 0.55);
    b.box([0.53, 0.97, 0], [0.05, 0.012, 0.1], 'carbon', -0.2);
  } // intake, dash
  // wings
  for (const s of [-1, 1]) {
    const wing = (x, y, z0, z1, c, dy, dx = -0.05) =>
      b.rings(
        [
          { c: [x, y, s * z0], a: [c, -0.012, 0], b: [0, 0.01, 0] },
          { c: [x + dx * 0.6, y + dy * 0.6, s * (z0 + (z1 - z0) * 0.7)], a: [c * 0.85, -0.012, 0], b: [0, 0.008, 0] },
          { c: [x + dx, y + dy, s * z1], a: [c * 0.55, -0.01, 0], b: [0, 0.004, 0] },
        ],
        n(10),
        'second',
        { sub: hi ? 2 : 1 },
      );
    if (!wings) break; // only the prototypes grow wings
    const plate = (xa, ya, za, xb, yb, zb, c = 0.055) =>
      b.rings(
        [
          { c: [xa, ya, s * za], a: [c, -0.01, 0], b: [0, 0, 0.005] },
          { c: [xb, yb, s * zb], a: [c * 0.9, -0.01, 0], b: [0, 0, 0.005] },
        ],
        n(8),
        'second',
      );
    if (shape.wing === 'pair') {
      wing(0.74, 0.87, 0.15, 0.335, 0.075, -0.035);
      wing(0.66, 0.72, 0.17, 0.345, 0.07, 0.03);
      plate(0.69, 0.835, 0.338, 0.61, 0.75, 0.346);
    } else if (shape.wing === 'loop') {
      // one ribbon that leaves the nose, turns down and comes back to the fairing
      b.rings(
        [
          { c: [0.76, 0.9, s * 0.13], a: [0.07, -0.012, 0], b: [0, 0.008, 0] },
          { c: [0.72, 0.905, s * 0.25], a: [0.066, -0.012, 0], b: [0, 0.008, 0] },
          { c: [0.69, 0.86, s * 0.33], a: [0.062, -0.012, 0], b: [0, 0.004, s * 0.007] },
          { c: [0.665, 0.77, s * 0.335], a: [0.06, -0.012, 0], b: [0, 0.002, s * 0.008] },
          { c: [0.64, 0.7, s * 0.27], a: [0.06, -0.012, 0], b: [0, -0.007, s * 0.004] },
          { c: [0.62, 0.68, s * 0.18], a: [0.062, -0.012, 0], b: [0, -0.008, 0] },
        ],
        n(8),
        'second',
        { sub: hi ? 3 : 2 },
      );
    } else if (shape.wing === 'stack') {
      wing(0.78, 0.9, 0.12, 0.29, 0.05, -0.02);
      wing(0.72, 0.815, 0.14, 0.31, 0.055, -0.01);
      wing(0.66, 0.725, 0.16, 0.325, 0.06, 0.005);
      plate(0.735, 0.885, 0.293, 0.625, 0.725, 0.326, 0.05);
    } else if (shape.wing === 'blade') {
      wing(0.76, 0.885, 0.12, 0.365, 0.1, -0.075, -0.09);
      wing(0.6, 0.64, 0.19, 0.3, 0.06, 0.02);
    } else {
      // tusks: they droop, then turn forward at the tip
      b.rings(
        [
          { c: [0.74, 0.86, s * 0.13], a: [0.075, -0.014, 0], b: [0, 0.01, 0] },
          { c: [0.71, 0.85, s * 0.25], a: [0.066, -0.014, 0], b: [0, 0.009, 0] },
          { c: [0.7, 0.79, s * 0.32], a: [0.055, -0.012, 0], b: [0, 0.004, s * 0.006] },
          { c: [0.715, 0.7, s * 0.325], a: [0.036, -0.01, 0], b: [0, 0, s * 0.005] },
        ],
        n(8),
        'second',
        { sub: hi ? 3 : 2 },
      );
      wing(0.62, 0.66, 0.18, 0.29, 0.055, 0.015);
    }
    if (mid) wing(0.3, 0.36, 0.17, 0.25, 0.08, -0.03);
  }
  // the swollen belly that pulls the bike down when it leans, and a spoon ahead of the rear wheel
  if (wings && mid)
    for (const s of [-1, 1]) {
      b.rings(
        [
          { c: [0.43, 0.31, s * 0.13], a: [0, 0.03, 0], b: [0, 0, 0.02], e: 2.6 },
          { c: [0.33, 0.295, s * 0.168], a: [0, 0.046, 0], b: [0, 0, 0.034], e: 2.8 },
          { c: [0.16, 0.282, s * 0.182], a: [0, 0.052, 0], b: [0, 0, 0.036], e: 2.8 },
          { c: [0.0, 0.272, s * 0.176], a: [0, 0.046, 0], b: [0, 0, 0.026], e: 2.8 },
          { c: [-0.12, 0.268, s * 0.165], a: [0, 0.034, 0], b: [0, 0, 0.01], e: 2.6 },
        ],
        n(14),
        'carbon',
        { sub: hi ? 3 : 2 },
      );
      // ducts that cool the front brakes, and covers over the fork feet
      b.bone = BONE.steer;
      b.rings(
        [
          { c: [DIM.fw[0] + 0.05, DIM.fw[1] + 0.175, s * 0.105], a: [0, 0.03, 0], b: [0, 0, 0.018], e: 3 },
          { c: [DIM.fw[0] - 0.05, DIM.fw[1] + 0.135, s * 0.104], a: [0, 0.045, 0], b: [0, 0, 0.018], e: 3 },
          { c: [DIM.fw[0] - 0.115, DIM.fw[1] + 0.03, s * 0.1], a: [0.035, 0.03, 0], b: [0, 0, 0.012], e: 3 },
        ],
        n(10),
        'carbon',
        { sub: hi ? 3 : 1 },
      );
      b.bone = BONE.body;
    }
  // tank, seat, tail
  const uvT = { uv: (x, y, z, u, v) => (Math.abs(z) > 0.1 ? sideUV(x, y, z) : topUV(x, y, z)) };
  b.rings(
    [
      { c: [0.36, 0.9, 0], a: [0, 0, 0.14], b: [0, 0.085, 0], e: 2.6 },
      { c: [0.24, 0.925, 0], a: [0, 0, 0.185], b: [0, 0.115, 0], e: 2.6 },
      { c: [0.1, 0.9, 0], a: [0, 0, 0.175], b: [0, 0.12, 0], e: 2.5 },
      { c: [-0.05, 0.845, 0], a: [0, 0, 0.125], b: [0, 0.1, 0], e: 2.4 },
      { c: [-0.17, 0.79, 0], a: [0, 0, 0.1], b: [0, 0.06, 0], e: 2.4 },
    ],
    n(24),
    P,
    { sub: hi ? 3 : 1, uv: (x, y, z) => topUV(x, y, z) },
  );
  b.rings(
    [
      { c: [-0.1, 0.775, 0], a: [0, 0, 0.11], b: [0, 0.045, 0], e: 3 },
      { c: [-0.3, 0.79, 0], a: [0, 0, 0.155], b: [0, 0.05, 0], e: 3 },
      { c: [-0.48, 0.835, 0], a: [0, 0, 0.15], b: [0, 0.06, 0], e: 3 },
    ],
    n(18),
    'seat',
    { sub: 2 },
  );
  b.rings(
    [
      { c: [-0.4, 0.835, 0], a: [0, 0, 0.15], b: [0, 0.055, 0], e: 2.6 },
      { c: [-0.52, 0.905, 0], a: [0, 0, 0.152], b: [0, 0.085, 0], e: 2.4 },
      { c: [-0.66, 0.955, 0], a: [0, 0, 0.128], b: [0, 0.072, 0], e: 2.3 },
      { c: [-0.8, 0.985, 0], a: [0, 0, 0.092], b: [0, 0.048, 0], e: 2.3 },
      { c: [-0.93, 1.005, 0], a: [0, 0, 0.055], b: [0, 0.02, 0], e: 2.3 },
    ],
    n(24),
    P,
    { sub: hi ? 3 : 1, uv: topUV },
  );
  b.box([-0.925, 0.985, 0], [0.012, 0.012, 0.03], 'light');
  if (mid && wings)
    for (const s of [-1, 1])
      b.rings(
        [
          { c: [-0.74, 0.975, s * 0.1], a: [0.055, 0.0, 0], b: [0, 0.006, 0] },
          { c: [-0.8, 1.03, s * 0.2], a: [0.04, 0.0, 0], b: [0, 0.004, 0] },
        ],
        n(8),
        'second',
      ); // tail winglets
  if (hi && wings)
    for (const s of [-1, 1])
      for (const [x, y] of [
        [-0.6, 1.025],
        [-0.7, 1.035],
      ])
        b.rings(
          [
            { c: [x, y - 0.02, s * 0.06], a: [0.05, 0, 0], b: [0, 0, 0.004] },
            { c: [x - 0.035, y + 0.05, s * 0.066], a: [0.028, 0, 0], b: [0, 0, 0.003] },
          ],
          n(8),
          'second',
        ); // and fins
  // subframe under the seat, exhausts
  b.rings(
    [
      { c: [-0.2, 0.7, 0], a: [0, 0, 0.1], b: [0, 0.06, 0], e: 3 },
      { c: [-0.45, 0.775, 0], a: [0, 0, 0.11], b: [0, 0.05, 0], e: 3 },
      { c: [-0.7, 0.885, 0], a: [0, 0, 0.08], b: [0, 0.03, 0], e: 3 },
    ],
    n(12),
    'carbon',
    { sub: 2 },
  );
  const sub = hi ? 4 : 2,
    // a pipe with a dark mouth at its open end
    can = (pts, r, mat) => {
      b.pipe(pts, r, n(12), mat, sub);
      if (hi) {
        const e = pts[pts.length - 1],
          d = pts[pts.length - 2],
          l = Math.hypot(e[0] - d[0], e[1] - d[1], e[2] - d[2]),
          q = [0, 1, 2].map(k => e[k] + ((e[k] - d[k]) / l) * 0.002);
        b.tube(
          q,
          [0, 1, 2].map(k => q[k] + ((e[k] - d[k]) / l) * 0.0015),
          r[r.length - 1] * 0.8,
          r[r.length - 1] * 0.8,
          n(10),
          'black',
        );
      }
    },
    // from the rear cylinders up under the seat
    under = (z, w = 1) =>
      can(
        [
          [-0.12, 0.58, z * 1.2],
          [-0.3, 0.7, z * 1.4],
          [-0.5, 0.81, z * 1.1],
          [-0.7, 0.885, z],
          [-0.86, 0.925, z],
        ],
        [0.026, 0.03, 0.034, 0.034, 0.031].map(r => r * w),
        'ti',
      ),
    // from the front cylinders, below the engine and out on one side
    low = (s, far = 0) =>
      can(
        [
          [0.18, 0.25, s * 0.08],
          [-0.02, 0.2, s * 0.13],
          [-0.2, 0.235, s * 0.155],
          [-0.4 - far, 0.3 + far * 0.4, s * 0.165],
        ],
        [0.028, 0.034, 0.04, 0.036],
        'burnt',
      );
  if (shape.pipes === 'under') {
    under(0.05);
    low(1);
  } else if (shape.pipes === 'twin') {
    under(0.045, 0.82);
    under(-0.045, 0.82);
    low(-1);
  } else if (shape.pipes === 'low') {
    // four into one, a short megaphone behind the footrest
    can(
      [
        [0.2, 0.26, 0.03],
        [-0.02, 0.19, 0.09],
        [-0.2, 0.225, 0.15],
        [-0.36, 0.29, 0.185],
        [-0.5, 0.35, 0.2],
      ],
      [0.034, 0.038, 0.036, 0.044, 0.052],
      'ti',
    );
  } else if (shape.pipes === 'side') {
    low(1, 0.06);
    can(
      [
        [-0.08, 0.5, 0.1],
        [-0.2, 0.46, 0.17],
        [-0.34, 0.5, 0.2],
        [-0.56, 0.6, 0.205],
      ],
      [0.028, 0.032, 0.042, 0.042],
      'carbon',
    );
  } else {
    under(-0.055, 1.05);
    can(
      [
        [-0.04, 0.42, 0.12],
        [-0.2, 0.44, 0.17],
        [-0.36, 0.56, 0.19],
        [-0.58, 0.68, 0.185],
      ],
      [0.028, 0.032, 0.043, 0.04],
      'ti',
    );
  }
  // ===== rider =====
  // torso: bind space origin at the hips, +y along the spine, x towards the chest
  b.bone = BONE.pelvis;
  const wT = f => {
    const w = Math.max(0, Math.min(1, (f - 0.22) / 0.5));
    return [BONE.chest, w * w * (3 - 2 * w)];
  };
  b.rings(
    [
      { c: [-0.02, -0.1, 0], a: [0, 0, 0.105], b: [0.085, 0, 0], e: 2.3 },
      { c: [-0.035, -0.02, 0], a: [0, 0, 0.168], b: [0.125, 0, 0], e: 2.4 },
      { c: [-0.02, 0.08, 0], a: [0, 0, 0.165], b: [0.118, 0, 0], e: 2.4 },
      { c: [0, 0.2, 0], a: [0, 0, 0.152], b: [0.108, 0, 0], e: 2.4 },
      { c: [0, 0.32, 0], a: [0, 0, 0.182], b: [0.12, 0, 0], e: 2.4 },
      { c: [-0.005, 0.42, 0], a: [0, 0, 0.195], b: [0.118, 0, 0], e: 2.5 },
      { c: [-0.01, 0.485, 0], a: [0, 0, 0.135], b: [0.095, 0, 0], e: 2.2 },
      { c: [0, 0.53, 0], a: [0, 0, 0.062], b: [0.062, 0, 0] },
    ],
    n(26),
    P0,
    {
      sub: hi ? 3 : 1,
      weights: wT,
      uv: (x, y, z) => at(REG.back, x < 0 ? 0.5 + (z / 0.42) * 0.9 : 0.02, x < 0 ? (y + 0.12) / 0.66 : (y + 0.12) / 0.66),
    },
  );
  b.bone = BONE.chest;
  b.rings(
    [
      { c: [-0.095, 0.28, 0], a: [0, 0, 0.05], b: [0.01, 0, 0] },
      { c: [-0.115, 0.36, 0], a: [0, 0, 0.078], b: [0.032, 0, 0] },
      { c: [-0.115, 0.46, 0], a: [0, 0, 0.072], b: [0.055, 0, 0] },
      { c: [-0.09, 0.56, 0], a: [0, 0, 0.045], b: [0.045, 0, 0] },
      { c: [-0.07, 0.6, 0], a: [0, 0, 0.015], b: [0.02, 0, 0] },
    ],
    n(16),
    'suit2',
    { sub: hi ? 3 : 1 },
  );
  // helmet: origin at the base of the skull
  b.bone = BONE.head;
  {
    const st = b.p.length / 3,
      A = n(36),
      B = n(24),
      H = [0.02, 0.115, 0];
    for (let j = 0; j <= B; j++) {
      const v = j / B,
        ph = (v - 0.5) * Math.PI;
      for (let i = 0; i <= A; i++) {
        const u = i / A,
          th = (u - 0.5) * 6.28319;
        let x = Math.cos(th) * Math.cos(ph),
          y = Math.sin(ph),
          z = Math.sin(th) * Math.cos(ph);
        const front = Math.max(0, x),
          chin = Math.max(0, -y);
        let rx = 0.152 + 0.03 * front * chin * 1.6,
          rz = 0.124,
          r2 = 0.14;
        if (y < 0) r2 = 0.128;
        const back = Math.max(0, -x);
        y = y * r2 + back * back * 0.018 * (y > 0 ? 1 : 0);
        b.vert(H[0] + x * rx + back * -0.012, H[1] + Math.max(y, -0.115), H[2] + z * rz, { r: 0.1 }, ...at(REG.helm, 1 - u, v));
      }
    }
    for (let j = 0; j < B; j++)
      for (let i = 0; i < A; i++) {
        const a = st + j * (A + 1) + i,
          c = a + A + 1;
        b.tri(a, c, a + 1);
        b.tri(a + 1, c, c + 1);
      }
    b.rings(
      [
        { c: [-0.06, 0.225, 0], a: [0, 0, 0.07], b: [0.02, 0.012, 0] },
        { c: [-0.15, 0.205, 0], a: [0, 0, 0.062], b: [0.02, 0.012, 0] },
        { c: [-0.205, 0.185, 0], a: [0, 0, 0.045], b: [0.004, 0.006, 0] },
      ],
      n(12),
      'accent',
      { sub: 2 },
    );
  }
  // limbs: bind space joint at origin, pointing down -y; second segment follows the lower bone
  const limb = (bu, bl, L1, L2, rs, mat, blend, tag, s) => {
    b.bone = bu;
    const tot = L1 + L2;
    b.rings(
      rs.map(([f, a, c, ox = 0, oz = 0]) => ({ c: [ox, -f * tot, oz], a: [a, 0, 0], b: [0, 0, c], e: 2.15 })),
      n(16),
      mat,
      {
        sub: hi ? 3 : 1,
        uv: (x, y, z, f, v) => [tag - y / tot, s > 0 ? v : 1 - v],
        weights: (f, q2) => {
          const w = Math.max(0, Math.min(1, (-q2[1] - L1 + blend) / (2 * blend)));
          return [bl, w * w * (3 - 2 * w)];
        },
      },
    );
  };
  for (const s of [-1, 1]) {
    const Rr = s > 0;
    limb(
      Rr ? BONE.uaR : BONE.uaL,
      Rr ? BONE.faR : BONE.faL,
      DIM.L1a,
      DIM.L2a,
      [
        [-0.05, 0.035, 0.035],
        [0.0, 0.066, 0.062],
        [0.12, 0.064, 0.058],
        [0.32, 0.054, 0.05],
        [0.5, 0.049, 0.047],
        [0.6, 0.052, 0.048],
        [0.78, 0.043, 0.041],
        [1.0, 0.033, 0.032],
      ],
      f => (f < 0.3 ? 'suit2' : 'suit'),
      0.06,
      2,
      s,
    );
    limb(
      Rr ? BONE.thR : BONE.thL,
      Rr ? BONE.shR : BONE.shL,
      DIM.L1l,
      DIM.L2l,
      [
        [-0.05, 0.06, 0.06],
        [0.0, 0.098, 0.092],
        [0.14, 0.098, 0.09],
        [0.32, 0.08, 0.074],
        [0.47, 0.062, 0.06],
        [0.53, 0.061, 0.058],
        [0.64, 0.064, 0.056, -0.012],
        [0.8, 0.05, 0.046, -0.008],
        [0.95, 0.04, 0.038],
      ],
      f => (f > 0.47 && f < 0.6 ? 'suit2' : f > 0.74 ? 'boot' : 'suit'),
      0.07,
      4,
      s,
    );
    b.bone = Rr ? BONE.shR : BONE.shL;
    b.rings(
      [
        { c: [0.005, -DIM.L1l - 0.02, s * 0.052], a: [0.036, 0, 0], b: [0, 0.055, 0], e: 2.6 },
        { c: [0.005, -DIM.L1l - 0.02, s * 0.078], a: [0.028, 0, 0], b: [0, 0.044, 0], e: 2.6 },
      ],
      n(12),
      'puck',
    );
    if (mid)
      b.rings(
        [
          { c: [0.052, -DIM.L1l - 0.1, 0], a: [0.012, 0, 0], b: [0, 0, 0.034] },
          { c: [0.056, -DIM.L1l - 0.22, 0], a: [0.014, 0, 0], b: [0, 0, 0.032] },
          { c: [0.044, -DIM.L1l - 0.36, 0], a: [0.012, 0, 0], b: [0, 0, 0.026] },
        ],
        n(8),
        'boot',
        { sub: 2 },
      );
    b.bone = Rr ? BONE.ftR : BONE.ftL;
    b.rings(
      [
        { c: [-0.055, -0.035, 0], a: [0, 0.025, 0], b: [0, 0, 0.025] },
        { c: [-0.035, -0.02, 0], a: [0, 0.05, 0], b: [0, 0, 0.036] },
        { c: [0.03, -0.018, 0], a: [0, 0.055, 0], b: [0, 0, 0.04] },
        { c: [0.11, -0.038, 0], a: [0, 0.036, 0], b: [0, 0, 0.044] },
        { c: [0.18, -0.048, 0], a: [0, 0.026, 0], b: [0, 0, 0.04] },
        { c: [0.215, -0.05, 0], a: [0, 0.014, 0], b: [0, 0, 0.022] },
      ],
      n(14),
      'boot',
      { sub: hi ? 2 : 1 },
    );
    b.box([0.07, -0.072, 0], [0.13, 0.006, 0.036], 'black');
    b.bone = Rr ? BONE.haR : BONE.haL;
    b.rings(
      [
        { c: [-0.05, 0.01, 0], a: [0, 0.032, 0], b: [0, 0, 0.034] },
        { c: [0, 0.012, 0], a: [0, 0.036, 0], b: [0, 0, 0.046] },
        { c: [0.042, 0.0, 0], a: [0, 0.034, 0], b: [0, 0, 0.046] },
        { c: [0.05, -0.035, 0], a: [0.02, 0.016, 0], b: [0, 0, 0.042] },
        { c: [0.018, -0.045, 0], a: [0.006, 0.012, 0], b: [0, 0, 0.036] },
      ],
      n(12),
      'glove',
      { sub: hi ? 2 : 1 },
    );
  }
  return b.geometry();
}
const P0 = { r: 0.46 };
