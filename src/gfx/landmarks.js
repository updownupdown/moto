// What makes each circuit look like somewhere: a few invented landmarks in the style of its country, put where a lap sees them best.
// They are plain shapes that read as outlines in the haze, built once and drawn with everything else beside the track.
import { Builder, CELL } from './builder.js';
import { lin, rng } from './common.js';

const C = (hex, k = 1) => {
  const c = lin(hex);
  return [c.x * k, c.y * k, c.z * k];
};
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const TAU = 6.28319;

// A place to build at: metres to the right, up and forward of a point on the land, with its front towards the riders who see it
class Site {
  constructor(o, yaw, land, night) {
    this.b = new Builder();
    this.o = o;
    this.ca = Math.cos(yaw);
    this.sa = Math.sin(yaw);
    this.land = land;
    this.night = night;
  }
  P(x, y, z) {
    return [this.o[0] - x * this.sa + z * this.ca, this.o[1] + y, this.o[2] + x * this.ca + z * this.sa];
  }
  // height of the land at a spot, against that of the site
  g(x, z) {
    const p = this.P(x, 0, z);
    return this.land.h(p[0], p[2]) - this.o[1];
  }
  quad(a, b, c, d, col, em = 0) {
    this.b.quad(this.P(...a), this.P(...b), this.P(...c), this.P(...d), col, CELL.white, em);
  }
  // something that is lit up after dark
  lit(a, b, c, d, col, k = 0.9) {
    this.quad(a, b, c, d, col, this.night ? k : 0);
  }
  // a block that may narrow towards the top (k); no underside
  block(x, y, z, w, h, d, col, k = 1, top = col) {
    const p = (a, c, t) => [x + (a * w * (t ? k : 1)) / 2, y + (t ? h : 0), z + (c * d * (t ? k : 1)) / 2];
    this.quad(p(-1, 1, 0), p(1, 1, 0), p(1, 1, 1), p(-1, 1, 1), col);
    this.quad(p(1, -1, 0), p(-1, -1, 0), p(-1, -1, 1), p(1, -1, 1), col);
    this.quad(p(1, 1, 0), p(1, -1, 0), p(1, -1, 1), p(1, 1, 1), col);
    this.quad(p(-1, -1, 0), p(-1, 1, 0), p(-1, 1, 1), p(-1, -1, 1), col);
    if (k > 0.02) this.quad(p(-1, 1, 1), p(1, 1, 1), p(1, -1, 1), p(-1, -1, 1), top);
  }
  // a pitched roof with its ridge along x, and the walls under its ends
  gable(x, y, z, w, h, d, col, wall = col, over = 0.5) {
    const a = w / 2 + over,
      c = d / 2 + over,
      e = -(over * h * 2) / d;
    this.quad([x - a, y + e, z + c], [x + a, y + e, z + c], [x + a, y + h, z], [x - a, y + h, z], col);
    this.quad([x + a, y + e, z - c], [x - a, y + e, z - c], [x - a, y + h, z], [x + a, y + h, z], col);
    for (const s of [-1, 1]) {
      const q = x + (s * w) / 2;
      this.quad([q, y, z - d / 2], [q, y, z + d / 2], [q, y + h, z], [q, y + h, z], wall);
    }
  }
  house(x, z, w, h, d, wall, roof, y = this.g(x, z)) {
    this.block(x, y - 2, z, w, h + 2, d, wall);
    this.gable(x, y + h, z, w, d * 0.38, d, roof, wall);
    for (let i = -1; i <= 1; i++)
      for (const f of [-1, 1])
        this.lit(
          [x + i * w * 0.3 - 0.6, y + h * 0.4, z + f * (d / 2 + 0.06)],
          [x + i * w * 0.3 + 0.6, y + h * 0.4, z + f * (d / 2 + 0.06)],
          [x + i * w * 0.3 + 0.6, y + h * 0.75, z + f * (d / 2 + 0.06)],
          [x + i * w * 0.3 - 0.6, y + h * 0.75, z + f * (d / 2 + 0.06)],
          this.night ? [0.9, 0.6, 0.25] : [0.08, 0.09, 0.11],
        );
  }
  // a round shape from an outline of [radius, height]; `col` can differ from ring to ring, `lump` roughens it
  turn(x, z, line, n, col, lump = null) {
    const b = this.b,
      k0 = b.p.length / 3,
      u = 16 / 2048,
      v = 1 - 16 / 1024,
      N = line.length;
    for (let i = 0; i < N; i++) {
      const [r, y] = line[i],
        a = line[Math.max(0, i - 1)],
        c = line[Math.min(N - 1, i + 1)],
        dr = c[0] - a[0],
        dy = c[1] - a[1],
        l = Math.hypot(dr, dy) || 1,
        q = typeof col === 'function' ? col(i / (N - 1), r, y) : col;
      for (let j = 0; j < n; j++) {
        const t = (j / n) * TAU,
          cs = Math.cos(t),
          sn = Math.sin(t),
          m = lump ? lump(j / n, i / (N - 1)) : 1,
          p = this.P(x + cs * r * m, y, z + sn * r * m);
        b.p.push(...p);
        const nx = (cs * dy) / l,
          nz = (sn * dy) / l;
        b.n.push(-nx * this.sa + nz * this.ca, -dr / l, nx * this.ca + nz * this.sa);
        b.c.push(q[0], q[1], q[2], 0);
        b.u.push(u, v);
      }
    }
    for (let i = 0; i + 1 < N; i++)
      for (let j = 0; j < n; j++) {
        const a = k0 + i * n + j,
          c = k0 + i * n + ((j + 1) % n);
        b.i.push(a, c, c + n, a, c + n, a + n);
      }
  }
  // a thin strut: two blades that cross, so it shows from every side
  strut(a, b, w, col) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      l = Math.hypot(...d) || 1,
      s = Math.abs(d[1]) > l * 0.9 ? [1, 0, 0] : [0, 1, 0],
      u = [d[1] * s[2] - d[2] * s[1], d[2] * s[0] - d[0] * s[2], d[0] * s[1] - d[1] * s[0]],
      ul = Math.hypot(...u) || 1,
      e = u.map(v => (v / ul) * w * 0.5),
      f = [(d[1] * e[2] - d[2] * e[1]) / l, (d[2] * e[0] - d[0] * e[2]) / l, (d[0] * e[1] - d[1] * e[0]) / l];
    for (const q of [e, f])
      this.quad(
        a.map((v, i) => v - q[i]),
        a.map((v, i) => v + q[i]),
        b.map((v, i) => v + q[i]),
        b.map((v, i) => v - q[i]),
        col,
      );
  }
  // a row of round arches along x, standing on piers
  arches(x0, y, z, n, span, h, d, col, foot = 0) {
    const r = span * 0.4,
      M = 8;
    for (let i = 0; i < n; i++) {
      const c = x0 + (i + 0.5) * span,
        pt = j => [c - Math.cos((j / M) * Math.PI) * r, y + h - r * 1.25 + Math.sin((j / M) * Math.PI) * r];
      for (const f of [-1, 1]) {
        const w = z + (f * d) / 2;
        for (let j = 0; j < M; j++) {
          const a = pt(j),
            b = pt(j + 1);
          this.quad([a[0], a[1], w], [b[0], b[1], w], [b[0], y + h, w], [a[0], y + h, w], col);
        }
      }
      for (let j = 0; j < M; j++) {
        const a = pt(j),
          b = pt(j + 1);
        this.quad(
          [a[0], a[1], z + d / 2],
          [b[0], b[1], z + d / 2],
          [b[0], b[1], z - d / 2],
          [a[0], a[1], z - d / 2],
          mix(col, [0, 0, 0], 0.4),
        );
      }
    }
    for (let i = 0; i <= n; i++) {
      const c = x0 + i * span,
        g = foot ? Math.min(y, this.g(c, z) - 3) : y;
      this.block(c, g, z, span * 0.2, y + h - g, d, col);
    }
    this.quad(
      [x0, y + h, z + d / 2],
      [x0 + n * span, y + h, z + d / 2],
      [x0 + n * span, y + h, z - d / 2],
      [x0, y + h, z - d / 2],
      mix(col, [1, 1, 1], 0.1),
    );
  }
}

// --- things to build. s: the site, c: the theme's colours, R: chance
const GOLD = C('#c8952e'),
  DARK = [0.07, 0.08, 0.1],
  WHITE = C('#ece8dc'),
  STEEL = [0.45, 0.47, 0.5],
  RED = C('#a8241c'),
  WOOD = C('#5d4028');

const cap = (s, x, y, z, w, kind, col) => {
  if (kind === 'square') {
    s.block(x, y, z, w * 1.12, w * 0.35, w * 1.12, mix(col, [0, 0, 0], 0.2));
    for (const a of [-1, 1])
      for (const b of [-1, 1]) s.block(x + a * w * 0.44, y + w * 0.35, z + b * w * 0.44, w * 0.24, w * 0.24, w * 0.24, col);
  } else if (kind === 'needle') s.block(x, y, z, w * 1.05, w * 3.2, w * 1.05, col, 0.01);
  else if (kind === 'onion')
    s.turn(
      x,
      z,
      [
        [0.45, 0],
        [0.62, 0.35],
        [0.66, 0.6],
        [0.5, 0.95],
        [0.2, 1.25],
        [0.12, 1.5],
        [0.26, 1.75],
        [0.05, 2.3],
        [0.02, 3],
      ].map(([r, h]) => [r * w, y + h * w]),
      12,
      col,
    );
  else s.block(x, y, z, w * 1.2, w * 0.7, w * 1.2, col, 0.01);
};
const tower = (s, x, z, w, h, wall, kind, roof, y = s.g(x, z)) => {
  s.block(x, y - 3, z, w, h + 3, w, wall);
  for (const [a, b] of [
    [0, 1],
    [0, -1],
    [1, 0],
    [-1, 0],
  ]) {
    const u = a ? 0 : w * 0.18,
      v = a ? w * 0.18 : 0,
      e = w / 2 + 0.05;
    s.lit(
      [x + a * e - u, y + h * 0.8, z + b * e - v],
      [x + a * e + u, y + h * 0.8, z + b * e + v],
      [x + a * e + u, y + h * 0.92, z + b * e + v],
      [x + a * e - u, y + h * 0.92, z + b * e - v],
      s.night ? [0.9, 0.6, 0.25] : DARK,
    );
  }
  cap(s, x, y + h, z, w, kind, roof);
};
const church = (s, wall, roof, kind, x = 0, z = 0, k = 1, y = s.g(x, z)) => {
  s.house(x, z, 22 * k, 9 * k, 11 * k, wall, roof, y);
  tower(s, x - 13 * k, z, 6 * k, 22 * k, wall, kind, roof, y);
};
// a village on a hill, with towers above the roofs. r: across the top
const town = (s, R, { r = 48, n = 22, wall, roof, towers = 3, kind = 'square' }) => {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU * 2.6,
      q = r * (0.3 + 0.8 * Math.sqrt(i / n));
    s.house(
      Math.cos(a) * q,
      Math.sin(a) * q,
      9 + R() * 8,
      7 + R() * 6,
      8 + R() * 3,
      C(wall, 0.8 + R() * 0.35),
      C(roof, 0.85 + R() * 0.3),
    );
  }
  for (let i = 0; i < towers; i++)
    tower(
      s,
      (i - (towers - 1) / 2) * r * 0.6,
      (R() - 0.5) * r * 0.6,
      7.5,
      28 + R() * 18,
      C(wall, 0.95),
      kind,
      C(kind === 'square' ? wall : roof),
    );
};
const castle = (s, { r = 34, wall = '#8d8478', n = 6, roof = null }) => {
  const w = C(wall),
    y = s.g(0, 0);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + 0.3,
      b = ((i + 1) / n) * TAU + 0.3,
      A = [Math.cos(a) * r, Math.sin(a) * r],
      B = [Math.cos(b) * r, Math.sin(b) * r],
      th = y + 19 + ((i * 7) % 5) * 2.6;
    s.quad([A[0], y - 14, A[1]], [B[0], y - 14, B[1]], [B[0], y + 10, B[1]], [A[0], y + 10, A[1]], w);
    s.turn(
      A[0],
      A[1],
      [
        [5.2, y - 14],
        [4.8, th],
        [5.6, th],
        [5.6, th + 2.6],
        [0.1, th + 2.6],
      ],
      10,
      w,
    );
    if (roof)
      s.turn(
        A[0],
        A[1],
        [
          [6.2, th + 2],
          [0.1, th + 13],
        ],
        10,
        C(roof),
      );
  }
  s.block(0, y - 2, 0, r * 0.9, 27, r * 0.7, w);
  s.block(r * 0.25, y - 2, 0, 11, 46, 11, C(wall, 1.08));
  cap(s, r * 0.25, y + 44, 0, 11, 'square', w);
};
// bare rock: 'peak', 'dome', 'table' or 'pillar'
const rock = (s, R, kind, r, h, stone, green, x = 0, z = 0) => {
  const L = {
      peak: [
        [1, 0],
        [0.8, 0.14],
        [0.58, 0.36],
        [0.4, 0.58],
        [0.22, 0.8],
        [0.09, 0.94],
        [0.01, 1],
      ],
      dome: [
        [1, 0],
        [0.86, 0.12],
        [0.74, 0.3],
        [0.66, 0.5],
        [0.56, 0.7],
        [0.4, 0.87],
        [0.2, 0.97],
        [0.01, 1],
      ],
      table: [
        [1, 0],
        [0.86, 0.2],
        [0.7, 0.48],
        [0.62, 0.62],
        [0.59, 0.96],
        [0.54, 1],
        [0.01, 1.01],
      ],
      pillar: [
        [1, 0],
        [0.88, 0.1],
        [0.8, 0.35],
        [0.76, 0.62],
        [0.66, 0.82],
        [0.42, 0.95],
        [0.01, 1],
      ],
    }[kind].map(([a, b]) => [a * r, -20 + b * (h + 20)]),
    f = [R() * 6, R() * 6, R() * 6],
    k = kind === 'dome' ? 0.05 : kind === 'table' ? 0.09 : 0.15;
  s.turn(
    x,
    z,
    L,
    kind === 'peak' ? 18 : 22,
    u =>
      kind === 'pillar'
        ? u > 0.62 || u < 0.36
          ? green
          : mix(stone, green, 0.35)
        : kind === 'peak'
          ? mix(green, stone, Math.min(1, u * 1.6))
          : u < 0.3
            ? green
            : u > 0.93
              ? mix(green, stone, 0.4)
              : stone,
    (a, i) =>
      1 + k * (Math.sin(a * TAU * 2 + f[0]) + 0.7 * Math.sin(a * TAU * 5 + f[1] + i * 2) + 0.5 * Math.sin(a * TAU * 7 + f[2])),
  );
};
const aqueduct = (s, col, n = 13) => {
  const y = Math.max(...[-0.4, 0, 0.4].map(u => s.g(u * n * 13, 0))) + 2;
  s.arches((-n * 13) / 2, y, 0, n, 13, 17, 5, col, 1);
  s.arches((-n * 13) / 2, y + 17, 0, n * 2, 6.5, 8, 3.4, mix(col, [1, 1, 1], 0.06));
};
const viaduct = (s, col, n = 9) => {
  const y = Math.max(...[-0.45, -0.2, 0, 0.2, 0.45].map(u => s.g(u * n * 20, 0)));
  s.arches(-n * 10, y, 0, n, 20, 30, 7, col, 1);
};
const mill = (s, x, z, k, wall, capc, sails = 4) => {
  const y = s.g(x, z),
    H = 11 * k,
    r = 3.4 * k;
  s.turn(
    x,
    z,
    [
      [r, y - 2],
      [r * 0.82, y + H],
      [r * 0.95, y + H],
      [r * 0.55, y + H + 2.6 * k],
      [0.1, y + H + 3.4 * k],
    ],
    12,
    u => (u > 0.4 ? capc : wall),
  );
  for (let i = 0; i < sails; i++) {
    const a = (i / sails) * TAU + 0.5,
      c = Math.cos(a),
      n = Math.sin(a),
      l = 8.5 * k,
      w = 1.1 * k,
      q = z + r + 0.5,
      p = (u, v) => [x + c * u - n * v, y + H + 0.8 + n * u + c * v, q];
    s.quad(p(0, -0.15 * k), p(l, -0.15 * k), p(l, 0.15 * k), p(0, 0.15 * k), WOOD);
    s.quad(p(l * 0.18, 0), p(l, 0), p(l, w * 1.5), p(l * 0.18, w * 1.5), WHITE);
  }
};
const lighthouse = (s, h, a, b, x = 0, z = 0) => {
  const y = s.g(x, z) - 2,
    L = [];
  for (let i = 0; i <= 6; i++)
    L.push([5 - 2.2 * (i / 6), y + (h * i) / 6], [5 - 2.2 * ((i + 0.99) / 6), y + (h * (i + 0.99)) / 6]);
  s.turn(x, z, L.slice(0, 12), 12, u => (Math.floor((u * 11.01) / 2) & 1 ? b : a));
  s.turn(
    x,
    z,
    [
      [4, y + h],
      [4, y + h + 1],
      [2, y + h + 1],
      [2, y + h + 5],
    ],
    12,
    DARK,
  );
  s.block(x, y + h + 1.4, z, 3, 3, 3, [1, 0.85, 0.5]);
  s.turn(
    x,
    z,
    [
      [2.6, y + h + 5],
      [0.1, y + h + 8],
    ],
    12,
    b,
  );
};
// a modern wind turbine
const turbine = (s, x, z, h, a) => {
  const y = s.g(x, z) - 3;
  s.turn(
    x,
    z,
    [
      [h * 0.026, y],
      [h * 0.014, y + h],
    ],
    8,
    WHITE,
  );
  s.block(x, y + h - 1, z + 1, h * 0.04, h * 0.045, h * 0.1, WHITE);
  for (let i = 0; i < 3; i++) {
    const t = a + (i * TAU) / 3,
      c = Math.cos(t),
      n = Math.sin(t),
      l = h * 0.62,
      w = h * 0.02,
      q = z + h * 0.065,
      p = (u, v) => [x + c * u - n * v, y + h + n * u + c * v, q];
    s.quad(p(0, -w), p(l, -w * 0.15), p(l, w * 0.15), p(l * 0.2, w * 1.4), WHITE);
  }
};
const watertower = (s, kind, k, col, band, x = 0, z = 0) => {
  const y = s.g(x, z) - 1;
  if (kind === 'ball') {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      s.strut(
        [x + Math.cos(a) * 8 * k, y, z + Math.sin(a) * 8 * k],
        [x + Math.cos(a) * 6.4 * k, y + 30 * k, z + Math.sin(a) * 6.4 * k],
        0.8 * k,
        col,
      );
      const b = ((i + 1) / 6) * TAU;
      for (const h of [10, 20])
        s.strut(
          [x + Math.cos(a) * 7.4 * k, y + h * k, z + Math.sin(a) * 7.4 * k],
          [x + Math.cos(b) * 7.4 * k, y + h * k, z + Math.sin(b) * 7.4 * k],
          0.4 * k,
          col,
        );
    }
    s.turn(
      x,
      z,
      [
        [1.2, 0],
        [1.2, 27],
        [4, 28],
        [8, 31.5],
        [9.4, 36],
        [9.4, 37],
        [9.3, 38.5],
        [8, 42],
        [4.4, 45],
        [0.1, 46.5],
      ].map(([r, h]) => [r * k, y + h * k]),
      16,
      u => (u > 0.5 && u < 0.72 ? band : col),
    );
  } else
    s.turn(
      x,
      z,
      [
        [3, 0],
        [2.2, 20],
        [9, 29],
        [9.4, 33],
        [9.2, 34],
        [0.1, 36.5],
      ].map(([r, h]) => [r * k, y + h * k]),
      18,
      u => (u > 0.5 && u < 0.75 ? band : col),
    );
};
const barn = (s, x, z, wall, roof, silo) => {
  const y = s.g(x, z);
  s.block(x, y - 2, z, 24, 9, 14, wall);
  for (const f of [-1, 1]) {
    s.quad(
      [x - 12.6, y + 6.6, z + f * 7.6],
      [x + 12.6, y + 6.6, z + f * 7.6],
      [x + 12.6, y + 11.5, z + f * 4.6],
      [x - 12.6, y + 11.5, z + f * 4.6],
      roof,
    );
    s.quad(
      [x - 12.6, y + 11.5, z + f * 4.6],
      [x + 12.6, y + 11.5, z + f * 4.6],
      [x + 12.6, y + 14, z],
      [x - 12.6, y + 14, z],
      roof,
    );
    s.quad(
      [x + f * 12, y + 7, z - 7],
      [x + f * 12, y + 7, z + 7],
      [x + f * 12, y + 11.5, z + 4.6],
      [x + f * 12, y + 11.5, z - 4.6],
      wall,
    );
    s.quad(
      [x + f * 12, y + 11.5, z - 4.6],
      [x + f * 12, y + 11.5, z + 4.6],
      [x + f * 12, y + 14, z],
      [x + f * 12, y + 14, z],
      wall,
    );
  }
  s.quad([x - 3, y, z + 7.1], [x + 3, y, z + 7.1], [x + 3, y + 5.5, z + 7.1], [x - 3, y + 5.5, z + 7.1], WHITE);
  if (silo) {
    s.turn(
      x + 18,
      z - 2,
      [
        [3.4, y - 2],
        [3.4, y + 18],
        [3, y + 20],
        [1.6, y + 21.6],
        [0.1, y + 22],
      ],
      12,
      u => (u > 0.4 ? STEEL : silo),
    );
    s.turn(
      x + 26,
      z - 2,
      [
        [3, y - 2],
        [3, y + 14],
        [2.4, y + 16],
        [0.1, y + 17.4],
      ],
      12,
      u => (u > 0.4 ? STEEL : silo),
    );
  }
};
const hangar = (s, x, z, w, d, col, door) => {
  const y = s.g(x, z),
    N = 10,
    h = w * 0.36,
    p = (i, q) => [x - Math.cos((i / N) * Math.PI) * w * 0.5, y - 1 + Math.sin((i / N) * Math.PI) * h, q];
  for (let i = 0; i < N; i++) {
    s.quad(p(i, z + d / 2), p(i + 1, z + d / 2), p(i + 1, z - d / 2), p(i, z - d / 2), i & 1 ? col : mix(col, [0, 0, 0], 0.12));
    for (const f of [-1, 1])
      s.quad(
        [p(i, 0)[0], y - 1, z + (f * d) / 2],
        [p(i + 1, 0)[0], y - 1, z + (f * d) / 2],
        p(i + 1, z + (f * d) / 2),
        p(i, z + (f * d) / 2),
        i > 1 && i < N - 2 ? door : col,
      );
  }
};
// an old propeller plane parked on the grass
const plane = (s, x, z, col, k = 1) => {
  const y = s.g(x, z) + 2.2 * k,
    p = (a, b, c) => [x + a * k, y + b * k, z + c * k];
  for (const [r, a, b] of [
    [0, -10, -6],
    [1, -6, 5],
    [2, 5, 7],
  ]) {
    const w0 = [0.3, 1.1, 1.2][r],
      w1 = [1.1, 1.2, 0.5][r];
    for (const f of [-1, 1]) {
      s.quad(p(a, -w0, f * w0), p(b, -w1, f * w1), p(b, w1, f * w1), p(a, w0, f * w0), col);
      s.quad(p(a, f * w0, -w0), p(b, f * w1, -w1), p(b, f * w1, w1), p(a, f * w0, w0), col);
    }
  }
  s.quad(p(-0.5, -0.5, -10), p(2.6, -0.5, -10), p(3.4, -0.5, 10), p(-0.8, -0.5, 10), col);
  s.quad(p(-9.8, 0.2, -3.4), p(-8.2, 0.2, -3.4), p(-7.6, 0.2, 3.4), p(-10, 0.2, 3.4), col);
  s.quad(p(-10, 0, 0), p(-7.6, 0, 0), p(-9, 3.4, 0), p(-10.4, 3.4, 0), RED);
  s.quad(p(-1, 1, -0.6), p(2, 1, -0.6), p(1.2, 2, 0), p(-0.6, 2, 0), DARK);
  for (const f of [-1, 1]) s.strut(p(2, -0.6, f * 3), p(2.2, -2.4, f * 3), 0.5 * k, DARK);
};
// rows of something planted, along x: vines, lavender, tea
const rows = (s, n, gap, len, h, w, col) => {
  for (let i = 0; i < n; i++) {
    const z = (i - (n - 1) / 2) * gap,
      k = 0.88 + ((i * 7) % 5) * 0.06,
      c = col.map(v => v * k);
    let a = null;
    for (let j = 0; j <= len / 14; j++) {
      const x = -len / 2 + j * 14,
        y = s.g(x, z);
      if (a !== null)
        for (const f of [-1, 1])
          s.quad([x - 14, a - 0.8, z + f * w], [x, y - 0.8, z + f * w], [x, y + h, z], [x - 14, a + h, z], c);
      a = y;
    }
  }
};
const bales = (s, R, n) => {
  for (let i = 0; i < n; i++) {
    const x = (R() - 0.5) * 110,
      z = (R() - 0.5) * 60,
      y = s.g(x, z),
      a = Array.from({ length: 9 }, (_, j) => [x + Math.cos((j / 8) * TAU) * 1.5, y + 1.3 + Math.sin((j / 8) * TAU) * 1.5]);
    for (let j = 0; j < 8; j++)
      s.quad(
        [a[j][0], a[j][1], z - 1.1],
        [a[j + 1][0], a[j + 1][1], z - 1.1],
        [a[j + 1][0], a[j + 1][1], z + 1.1],
        [a[j][0], a[j][1], z + 1.1],
        C('#c9a552'),
      );
    for (const f of [-1.1, 1.1])
      for (const q of [0, 2, 4])
        s.quad([x, y + 1.3, z + f], [...a[q], z + f], [...a[q + 1], z + f], [...a[q + 2], z + f], C('#a98a42'));
    s.quad([x, y + 1.3, z + 1.1], [...a[6], z + 1.1], [...a[7], z + 1.1], [...a[8], z + 1.1], C('#a98a42'));
  }
};
const pumpjack = (s, x, z, a) => {
  const y = s.g(x, z);
  for (const f of [-1, 1]) {
    s.strut([x - 1.5, y, z + f], [x, y + 7, z], 0.6, STEEL);
    s.strut([x + 1.5, y, z + f], [x, y + 7, z], 0.6, STEEL);
  }
  const c = Math.cos(a),
    n = Math.sin(a),
    p = (u, v) => [x + c * u - n * v, y + 7.4 + n * u + c * v, z];
  s.strut(p(-6, 0), p(6, 0), 0.9, RED);
  s.strut(p(6.2, 1.6), p(6.2, -2.2), 1.6, RED);
  s.strut(p(-5, 0), [x - 5, y + 1.6, z], 0.4, STEEL);
  s.block(x - 5, y - 0.5, z, 2.8, 3.2, 1.6, DARK);
  s.strut([p(6.4, -2)[0], p(6.4, -2)[1], z], [x + 6.4, y, z], 0.2, DARK);
};
// a farm's wind pump
const windpump = (s, x, z, h) => {
  const y = s.g(x, z) - 0.5;
  for (const [a, b] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ])
    s.strut([x + a * 2.2, y, z + b * 2.2], [x + a * 0.3, y + h, z + b * 0.3], 0.3, STEEL);
  for (const u of [0.35, 0.7]) {
    const w = 2.2 - 1.9 * u;
    for (const f of [-1, 1]) {
      s.strut([x - w, y + h * u, z + f * w], [x + w, y + h * u, z + f * w], 0.2, STEEL);
      s.strut([x + f * w, y + h * u, z - w], [x + f * w, y + h * u, z + w], 0.2, STEEL);
    }
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU,
      b = a + 0.36,
      p = (r, t) => [x + Math.cos(t) * r, y + h + 0.6 + Math.sin(t) * r, z + 1];
    s.quad(p(0.7, a), p(3, a), p(3, b), p(0.7, b), [0.62, 0.63, 0.64]);
  }
  s.quad([x, y + h + 0.3, z - 1], [x, y + h + 0.3, z - 4.4], [x, y + h + 2, z - 4.8], [x, y + h + 1.2, z - 1], RED);
};
const cooling = (s, x, z, k, bands) => {
  const y = s.g(x, z) - 3;
  s.turn(
    x,
    z,
    [
      [17, 0],
      [14.6, 14],
      [12.6, 28],
      [11.6, 42],
      [11.5, 50],
      [12, 58],
      [12.6, 63],
    ].map(([r, h]) => [r * k, y + h * k]),
    22,
    u => bands[Math.min(bands.length - 1, Math.floor(u * bands.length))],
  );
};
const hut = (s, x, z, k) => {
  const y = s.g(x, z);
  s.turn(
    x,
    z,
    [
      [3 * k, y - 1],
      [3 * k, y + 2.6 * k],
    ],
    10,
    C('#b98d62'),
  );
  s.turn(
    x,
    z,
    [
      [4.2 * k, y + 2 * k],
      [2 * k, y + 4.4 * k],
      [0.1, y + 6 * k],
    ],
    10,
    C('#8a6a35'),
  );
};
// upturned eaves, one roof of a pagoda or a gate
const eaves = (s, x, y, z, w, d, h, col, lift = 0.16) => {
  const a = w / 2,
    c = d / 2,
    e = h * lift * 3,
    N = 6,
    edge = (u, k) => [k * u, e * u ** 4];
  for (const f of [-1, 1]) {
    for (let i = 0; i < N; i++) {
      const u = -1 + (2 * i) / N,
        v = u + 2 / N,
        [p, q] = edge(u, a),
        [r, t] = edge(v, a),
        [m, o] = edge(u, c),
        [l, g] = edge(v, c);
      s.quad(
        [x + p, y + q, z + f * c],
        [x + r, y + t, z + f * c],
        [x + r * 0.36, y + h, z + f * c * 0.2],
        [x + p * 0.36, y + h, z + f * c * 0.2],
        col,
      );
      s.quad(
        [x + f * a, y + o, z + m],
        [x + f * a, y + g, z + l],
        [x + f * a * 0.36, y + h, z + l * 0.2],
        [x + f * a * 0.36, y + h, z + m * 0.2],
        col,
      );
    }
  }
  s.quad(
    [x - a * 0.36, y + h, z + c * 0.2],
    [x + a * 0.36, y + h, z + c * 0.2],
    [x + a * 0.36, y + h, z - c * 0.2],
    [x - a * 0.36, y + h, z - c * 0.2],
    col,
  );
};
const pagoda = (s, x, z, k, n, wall, roof) => {
  const y = s.g(x, z) - 1;
  s.block(x, y - 2, z, 15 * k, 4, 15 * k, C('#8b8780'));
  for (let i = 0; i < n; i++) {
    const w = (10.5 - i * 1.15) * k,
      b = y + 2 + i * 6.2 * k;
    s.block(x, b, z, w * 0.72, 6.4 * k, w * 0.72, s.night ? mix(wall, [0.9, 0.5, 0.2], 0.4) : wall);
    eaves(s, x, b + 4.6 * k, z, w * 1.5, w * 1.5, 2.6 * k, roof);
  }
  const t = y + 2 + n * 6.2 * k;
  s.turn(
    x,
    z,
    [
      [0.35 * k, t],
      [0.35 * k, t + 9 * k],
      [0.02, t + 10 * k],
    ],
    6,
    GOLD,
  );
};
const torii = (s, x, z, k) => {
  const y = s.g(x, z) - 1,
    c = C('#b8391f');
  for (const f of [-1, 1])
    s.turn(
      x + f * 6 * k,
      z,
      [
        [0.8 * k, y],
        [0.65 * k, y + 13 * k],
      ],
      10,
      c,
    );
  s.block(x, y + 9.4 * k, z, 15 * k, 1.1 * k, 0.8 * k, c);
  for (const f of [-1, 1]) {
    const e = f * 9.6 * k;
    for (const q of [-0.8, 0.8])
      s.quad(
        [x, y + 12.6 * k, z + q * k],
        [x + e, y + 13.5 * k, z + q * k],
        [x + e * 1.05, y + 15.2 * k, z + q * k],
        [x, y + 14.1 * k, z + q * k],
        c,
      );
    s.quad(
      [x, y + 14.1 * k, z + k],
      [x + e * 1.05, y + 15.2 * k, z + k],
      [x + e * 1.05, y + 15.2 * k, z - k],
      [x, y + 14.1 * k, z - k],
      DARK,
    );
  }
};
// a wooden roller coaster
const coaster = (s, n, col, rail) => {
  const h = u => 5 + 25 * Math.max(0, Math.cos(u * 9.2)) ** 1.4 * (1 - 0.6 * u) + 6 * Math.sin(u * 5) ** 2,
    L = n * 6;
  let a = null;
  for (let i = 0; i <= n; i++) {
    const x = -L / 2 + i * 6,
      y = s.g(x, 0) - 1,
      t = Math.max(y + 3, h(i / n));
    for (const z of [-2.5, 2.5]) s.strut([x, y, z * 1.8], [x, t, z], 0.5, col);
    if (a) {
      for (const z of [-2.5, 2.5]) {
        s.strut([x - 6, a[1], z], [x, t, z], 1.1, rail);
        s.strut([x - 6, a[0], z * 1.8], [x, t, z], 0.3, col);
        for (let q = 8; q < Math.min(a[1], t); q += 8) s.strut([x - 6, q, z * 1.3], [x, q, z * 1.3], 0.35, col);
      }
    }
    a = [y, t];
  }
};
const flats = (s, R, n, h0, h1, cols, spread = 220, deep = 60) => {
  for (let i = 0; i < n; i++) {
    const x = (i / Math.max(1, n - 1) - 0.5) * spread + (R() - 0.5) * 12,
      z = (R() - 0.5) * deep,
      w = 14 + R() * 12,
      d = 12 + R() * 8,
      h = h0 + (h1 - h0) * R(),
      y = s.g(x, z) - 3,
      c = cols[(R() * cols.length) | 0];
    s.block(x, y, z, w, h, d, c);
    for (let f = 1; f < h / 8 - 0.6; f++) {
      const q = y + f * 8;
      s.lit(
        [x - w * 0.42, q, z + d / 2 + 0.1],
        [x + w * 0.42, q, z + d / 2 + 0.1],
        [x + w * 0.42, q + 3, z + d / 2 + 0.1],
        [x - w * 0.42, q + 3, z + d / 2 + 0.1],
        s.night && R() < 0.7 ? [0.8, 0.6, 0.32] : [0.12, 0.15, 0.19],
        0.7,
      );
    }
    if (R() < 0.4) s.block(x, y + h, z, w * 0.4, 5, d * 0.5, c);
  }
};
// a tower crane over a building site
const crane = (s, x, z, h, a, col) => {
  const y = s.g(x, z) - 2,
    c = Math.cos(a),
    n = Math.sin(a);
  s.strut([x, y, z], [x, y + h + 7, z], 2.2, col);
  s.strut([x - c * 14, y + h, z - n * 14], [x + c * 42, y + h, z + n * 42], 1.7, col);
  s.strut([x, y + h + 7, z], [x + c * 30, y + h, z + n * 30], 0.4, col);
  s.strut([x, y + h + 7, z], [x - c * 13, y + h, z - n * 13], 0.4, col);
  s.block(x - c * 13, y + h - 4, z - n * 13, 4, 4, 4, STEEL);
};
// a hanging bridge between two tall gates
const hanging = (s, L, h, col) => {
  const y = s.g(0, 0) + 16;
  s.block(0, y, 0, L * 1.9, 2.4, 10, mix(col, [0.2, 0.2, 0.2], 0.4));
  for (const f of [-1, 1]) {
    for (const z of [-5, 5]) {
      s.block((f * L) / 2, y - 40, z, 5, h + 40, 3.4, col, 0.8);
      let a = null;
      for (let i = 0; i <= 12; i++) {
        const x = (f * L * i) / 12 / 1.05,
          u = Math.abs(x) - L / 2,
          t = u < 0 ? y + 5 + (h - 5) * (x / (L / 2)) ** 2 : y + h - (h - 2) * (u / (L * 0.45));
        if (a) s.strut(a, [x, t, z], 1.1, col);
        if (i) s.strut([x, t, z], [x, y + 2, z], 0.35, col);
        a = [x, t, z];
      }
    }
    for (const q of [0.45, 0.94]) s.block((f * L) / 2, y + h * q, 0, 4, 3.4, 9, col);
  }
};
const truss = (s, n, span, h, col) => {
  const y = s.g(0, 0) + 14,
    L = n * span;
  s.block(0, y - 2, 0, L * 1.3, 2, 11, STEEL);
  for (let k = 0; k < 3; k++) s.block((k - 1) * L * 0.5, y - 40, 0, 7, 38, 12, C('#8b8780'));
  const top = x => y + 6 + h * (0.35 + 0.65 * Math.abs(Math.sin((x / L) * Math.PI * 2)));
  for (const z of [-5.5, 5.5]) {
    let a = null;
    for (let i = 0; i <= n; i++) {
      const x = -L / 2 + i * span,
        t = Math.min(y + h, top(x + L / 4) - 4);
      s.strut([x, y, z], [x, t, z], 0.9, col);
      if (a) {
        s.strut(a, [x, t, z], 1.3, col);
        s.strut(i & 1 ? [x - span, y, z] : a, i & 1 ? [x, t, z] : [x, y, z], 0.7, col);
      }
      a = [x, t, z];
    }
  }
};
// a mosque: one large dome, smaller ones, and slender towers
const mosque = (s, k, stone, lead, n = 4) => {
  const y = s.g(0, 0) - 2;
  const k0 = s.b.c.length;
  s.block(0, y, 0, 40 * k, 15 * k, 34 * k, stone);
  const dome = (x, b, z, r) =>
    s.turn(
      x,
      z,
      [
        [1.04, 0],
        [1, 0.18],
        [0.93, 0.42],
        [0.76, 0.68],
        [0.5, 0.88],
        [0.2, 0.99],
        [0.02, 1.02],
      ].map(([a, h]) => [a * r * k, y + (b + h * r) * k]),
      20,
      lead,
    );
  s.turn(
    0,
    0,
    [
      [13 * k, y + 14 * k],
      [13 * k, y + 20 * k],
    ],
    20,
    stone,
  );
  dome(0, 20, 0, 13);
  for (const a of [-1, 1]) for (const b of [-1, 1]) dome(a * 14.5, 15, b * 11.5, 5);
  for (let i = 0; i < n; i++) {
    const x = (i & 1 ? 1 : -1) * 25 * k,
      z = (i & 2 ? 1 : -1) * 20 * k;
    s.turn(
      x,
      z,
      [
        [1.7, 0],
        [1.4, 30],
        [2.3, 30.5],
        [2.3, 32],
        [1.2, 32],
        [1.1, 44],
        [1.6, 44.4],
        [0.05, 54],
      ].map(([r, h]) => [r * k, y + h * k]),
      10,
      u => (u > 0.8 ? lead : stone),
    );
  }
  if (s.night) for (let q = k0 + 3; q < s.b.c.length; q += 4) s.b.c[q] = 0.3;
};
// a mud-walled fort with wind towers
const fort = (s, col) => {
  const y = s.g(0, 0) - 2,
    k0 = s.b.c.length;
  s.block(0, y, 0, 64, 12, 48, col, 0.96);
  for (const a of [-1, 1])
    for (const b of [-1, 1])
      s.turn(
        a * 31,
        b * 23,
        [
          [7, y],
          [6, y + 17],
          [6.6, y + 17],
          [6.6, y + 20],
          [0.1, y + 20],
        ],
        12,
        col,
      );
  s.block(-12, y + 10, 4, 10, 22, 10, col);
  s.block(15, y + 10, -6, 8, 17, 8, col);
  if (s.night) for (let k = k0 + 3; k < s.b.c.length; k += 4) s.b.c[k] = (k >> 2) & 2 ? 0.1 : 0.55; // lit from below
  for (const [x, z, w, h] of [
    [-12, 4, 10, 32],
    [15, -6, 8, 27],
  ])
    for (let i = -1; i <= 1; i++)
      s.lit(
        [x + i * w * 0.28 - 0.7, y + h - 9, z + w / 2 + 0.1],
        [x + i * w * 0.28 + 0.7, y + h - 9, z + w / 2 + 0.1],
        [x + i * w * 0.28 + 0.7, y + h - 2, z + w / 2 + 0.1],
        [x + i * w * 0.28 - 0.7, y + h - 2, z + w / 2 + 0.1],
        s.night ? [0.95, 0.6, 0.22] : DARK,
      );
  for (let i = 0; i < 9; i++)
    s.lit(
      [-26 + i * 6.5 - 1, y + 4, 24.1],
      [-26 + i * 6.5 + 1, y + 4, 24.1],
      [-26 + i * 6.5 + 1, y + 9, 23.8],
      [-26 + i * 6.5 - 1, y + 9, 23.8],
      s.night ? [0.95, 0.6, 0.22] : DARK,
    );
};
// cabins on a wire from the valley to a hut above
const cable = (s, L, h, cab) => {
  const y = q => Math.max(s.g(q, 0), 0);
  let a = [-L / 2, y(-L / 2) + 14, 0];
  const N = 4;
  for (let i = 0; i <= N; i++) {
    const x = -L / 2 + (L * i) / N,
      t = [x, y(x) + 14 + (h * i) / N, 0];
    s.strut([x, s.g(x, 0) - 3, 0], t, 1.8, STEEL);
    s.strut([x, t[1], -4], [x, t[1], 4], 0.9, STEEL);
    if (i) {
      const m = [(a[0] + x) / 2, (a[1] + t[1]) / 2 - 5, 0];
      for (const z of [-3.6, 3.6]) {
        s.strut([a[0], a[1], z], [m[0], m[1], z], 0.24, DARK);
        s.strut([m[0], m[1], z], [t[0], t[1], z], 0.24, DARK);
      }
      s.strut([m[0], m[1], 3.6], [m[0], m[1] - 3, 3.6], 0.3, DARK);
      s.block(m[0], m[1] - 6.4, 3.6, 4.6, 3.6, 3, cab);
    }
    a = t;
  }
};
const mast = (s, h, x = 0, z = 0, y = s.g(x, z)) => {
  for (let i = 0; i < 6; i++)
    s.turn(
      x,
      z,
      [
        [1.5 - i * 0.2, y + (h * i) / 6],
        [1.3 - i * 0.2, y + (h * (i + 1)) / 6],
      ],
      6,
      i & 1 ? WHITE : RED,
    );
  if (s.night) s.block(x, y + h, z, 1.6, 1.6, 1.6, [1, 0.1, 0.05]);
};
const cranes = (s, n, col) => {
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * 52,
      y = s.g(x, 0) - 6;
    for (const a of [-9, 9]) for (const b of [-8, 8]) s.strut([x + a, y, b], [x + a, y + 44, b * 0.6], 2, col);
    s.strut([x - 9, y + 26, 0], [x + 9, y + 26, 0], 2.4, col);
    s.strut([x, y + 44, -26], [x, y + 44, 44], 3, col);
    s.strut([x, y + 62, 0], [x, y + 44, 40], 0.7, col);
    s.strut([x, y + 44, 0], [x, y + 62, 0], 2, col);
  }
  for (let i = 0; i < n * 9; i++)
    s.block(
      (i % (n * 3)) * 14 - n * 21,
      s.g(0, 14) - 1 + ((i / (n * 3)) | 0) * 2.7,
      16,
      12.4,
      2.6,
      2.5,
      [C('#a5482c'), C('#2e5f7e'), C('#c9a03a'), C('#5f7d5a')][(i * 5) % 4],
    );
};
// houses stacked up a hillside in many colours
const hillside = (s, R, cols, n = 70) => {
  for (let i = 0; i < n; i++) {
    const a = (R() - 0.5) * 3,
      r = 46 + (1 - R()) * 84,
      z = Math.cos(a) * r,
      x = Math.sin(a) * r;
    s.block(
      x,
      s.g(x, z) - 5,
      z,
      8 + R() * 5,
      12 + R() * 6,
      8 + R() * 3,
      cols[(R() * cols.length) | 0].map(q => q * (0.8 + R() * 0.3)),
      1,
      C('#8b7a6c'),
    );
  }
};
const stilts = (s, x, z, wall, roof) => {
  const y = s.g(x, z);
  for (const a of [-4, 0, 4]) for (const b of [-2.6, 2.6]) s.strut([x + a, y - 1, z + b], [x + a, y + 3, z + b], 0.4, WOOD);
  s.block(x, y + 2.6, z, 11, 3.4, 7, wall);
  s.gable(x, y + 6, z, 11, 5.4, 7, roof, wall, 1.4);
};

// --- which circuit has what. put(room, nearest, farthest, build, hill): the more of the lap sees a place, the
// likelier it is picked. hill: [metres across, height, how much of it is flat], raised in the land itself, with grass and trees on its sides
const PLACES = {
  mugello(put, R) {
    put(80, 240, 620, s => town(s, R, { wall: '#d2ab7a', roof: '#a8553a', towers: 4, r: 52 }), [210, 48, 0.24]);
    put(60, 200, 560, s => town(s, R, { r: 34, n: 11, wall: '#d8b88e', roof: '#a8553a', towers: 1 }), [160, 32, 0.22]);
    put(20, 70, 330, s => church(s, C('#d2ab7a'), C('#a8553a'), 'square'));
    for (let i = 0; i < 3; i++) put(46, 60, 260, s => rows(s, 13, 5, 84, 1.7, 0.8, C('#5d6b2c')));
  },
  catalunya(put, R) {
    // a saw of rock on the skyline
    put(260, 600, 1700, s => {
      for (let i = 0; i < 13; i++)
        rock(
          s,
          R,
          'pillar',
          42 + R() * 20,
          110 + 120 * Math.sin((i / 12) * Math.PI) * (0.7 + R() * 0.4),
          C('#b8926e'),
          C('#8a7a52'),
          (i - 6) * 40,
          (R() - 0.5) * 50,
        );
    });
    put(95, 160, 620, s => aqueduct(s, C('#c79a66')));
    put(20, 70, 330, s => church(s, C('#e2d3b6'), C('#a5603e'), 'pyramid'));
    put(24, 60, 260, s => {
      for (let i = 0; i < 3; i++) mill(s, (i - 1) * 16, 0, 1, C('#e2d3b6'), C('#6d4a33'));
    });
  },
  spielberg(put, R) {
    put(22, 70, 330, s => church(s, WHITE, C('#5e7f6a'), 'onion', 0, 0, 1.15));
    put(110, 90, 480, s => cable(s, 210, 48, RED), [260, 46, 0.15]);
    for (let i = 0; i < 3; i++)
      put(26, 60, 300, s => {
        for (const x of [-15, 12]) {
          s.house(x, x * 0.3, 16, 6, 12, i ? C('#7a5232') : C('#e6dcc8'), C('#4d3526'));
          s.block(x, s.g(x, x * 0.3) + 3, x * 0.3 + 6.6, 15, 0.9, 1.6, C('#5d4028'));
        }
      });
  },
  silverstone(put, R) {
    // an old airfield
    for (let q = 0; q < 2; q++)
      put(70, 45, 260, s => {
        for (let i = 0; i < 3; i++) hangar(s, (i - 1) * 50, 0, 46, 40, C(q ? '#8a7f6a' : '#6f7a68'), C('#3c463f'));
      });
    for (let q = 0; q < 2; q++)
      put(32, 45, 230, s => {
        for (let k = 0; k < 5; k++)
          s.house((k - 2) * 15, (R() - 0.5) * 12, 11, 7, 8, C(['#a5614a', '#b98f6a', '#9a5a48'][k % 3]), C('#4b4a50'));
      });
    put(30, 60, 260, s => {
      const y = s.g(0, 0);
      s.block(0, y - 1, 0, 18, 8, 12, WHITE);
      s.block(0, y + 7, 0, 11, 5, 9, WHITE);
      s.block(0, y + 12, 0, 13, 3.4, 11, DARK, 1.1);
      s.block(0, y + 15.4, 0, 15, 0.7, 13, WHITE);
      mast(s, 22, 14, 0);
    });
    for (let i = 0; i < 3; i++)
      put(40, 40, 170, s => {
        for (let k = 0; k < 3; k++) plane(s, (k - 1) * 26, (k & 1) * 6, [C('#5a6648'), C('#b9bdc0'), C('#c9a52e')][(k + i) % 3]);
      });
    put(22, 70, 420, s => church(s, C('#b9a98a'), C('#5b5e66'), 'needle', 0, 0, 1.25));
    put(60, 260, 800, s => {
      for (let k = 0; k < 4; k++) turbine(s, (k - 1.5) * 90, (R() - 0.5) * 60, 80, R() * 6);
    });
  },
  cota(put, R) {
    put(26, 50, 420, s => watertower(s, 'ball', 1.5, C('#e6e2d8'), RED));
    put(26, 120, 420, s => watertower(s, 'ball', 1.2, C('#cfd4d6'), C('#2c4c86')));
    for (let i = 0; i < 3; i++)
      put(44, 45, 240, s => {
        for (let k = 0; k < 4; k++) pumpjack(s, (k - 1.5) * 21, (R() - 0.5) * 24, (R() - 0.5) * 0.7);
      });
    for (let i = 0; i < 3; i++)
      put(34, 45, 240, s => {
        barn(s, 0, 0, C('#9a3d2b'), C('#7d8286'), null);
        windpump(s, -22, 4, 15);
      });
    put(330, 700, 1700, s => rock(s, R, 'table', 330, 130, C('#b98a5e'), C('#96855a')));
    put(230, 700, 1700, s => rock(s, R, 'table', 200, 105, C('#c2946a'), C('#96855a')));
  },
  sepang(put, R) {
    // steep green rocks that stand up out of the forest
    for (let i = 0; i < 4; i++)
      put(150, 380, 1400, s => {
        rock(s, R, 'pillar', 84, 170 + R() * 50, C('#a89c80'), C('#35502c'));
        rock(s, R, 'pillar', 60, 140 + R() * 40, C('#a89c80'), C('#3b5830'), 46, -40);
        rock(s, R, 'pillar', 56, 120 + R() * 40, C('#c4b79b'), C('#4a6638'), 88, 20);
        rock(s, R, 'pillar', 44, 90 + R() * 30, C('#b9ad92'), C('#3f5a34'), -76, -10);
      });
    for (let i = 0; i < 3; i++)
      put(40, 45, 220, s => {
        for (let k = 0; k < 5; k++)
          stilts(s, (k - 2) * 17, (R() - 0.5) * 16, C(['#9a6a40', '#b58a5a', '#7d5a3a'][k % 3]), C('#5a3a2a'));
      });
    put(50, 120, 520, s => mosque(s, 0.85, C('#e8e2d2'), C('#c99a3a'), 2));
    for (let i = 0; i < 2; i++) put(52, 45, 240, s => rows(s, 12, 6.5, 98, 2.3, 1.9, C('#4d7034')));
  },
  lusail(put, R) {
    for (let i = 0; i < 2; i++) put(60, 45, 330, s => fort(s, C('#c79f6d')));
    put(90, 120, 620, s => mosque(s, 1.1, C('#d9cba8'), C('#d8c9a0'), 4));
    for (let i = 0; i < 2; i++)
      put(130, 160, 700, s => flats(s, R, 10, 40, 150, [C('#8f9aa8'), C('#6d7f92'), C('#a59a86')], 230, 70));
    for (let i = 0; i < 2; i++)
      put(200, 260, 1100, s => {
        for (let k = 0; k < 5; k++) {
          const h = 16 + R() * 14;
          s.turn(
            (k - 2) * 90,
            (R() - 0.5) * 90,
            [
              [100, -8],
              [66, h * 0.45],
              [30, h * 0.86],
              [0.5, h],
            ],
            16,
            C('#a8845a'),
          );
        }
      });
  },
  portimao(put, R) {
    for (let i = 0; i < 3; i++)
      put(46, 60, 420, s => {
        for (let k = 0; k < 4; k++) mill(s, (k - 1.5) * 24, (R() - 0.5) * 14, 1.5, WHITE, C('#46505c'));
      });
    put(
      80,
      200,
      560,
      s => town(s, R, { r: 54, n: 26, wall: '#f4f0e6', roof: '#b8643f', towers: 1, kind: 'pyramid' }),
      [190, 36, 0.28],
    );
    put(26, 60, 300, s => church(s, WHITE, C('#b8643f'), 'onion'));
    put(24, 160, 700, s => lighthouse(s, 34, WHITE, RED));
    put(46, 60, 280, s => rows(s, 11, 7, 84, 2.6, 1.8, C('#5c7a34')));
  },
  spa(put, R) {
    put(100, 60, 300, s => viaduct(s, C('#8d857a')));
    put(24, 60, 330, s => church(s, C('#9a9186'), C('#3f4650'), 'needle', 0, 0, 1.4));
    put(60, 260, 620, s => castle(s, { wall: '#867e74', roof: '#3f4650' }), [230, 66, 0.18]);
    for (let i = 0; i < 3; i++)
      put(30, 45, 220, s => {
        for (let k = 0; k < 4; k++)
          s.house((k - 1.5) * 17, (R() - 0.5) * 12, 11, 7, 9, C(['#d9d2c4', '#8d857a', '#c9b79c'][k % 3]), C('#3f4650'));
      });
  },
  interlagos(put, R) {
    for (let i = 0; i < 2; i++)
      put(
        130,
        170,
        520,
        s => hillside(s, R, [C('#c9704a'), C('#d9b45a'), C('#5f94a5'), C('#c9c2b0'), C('#a5553f'), C('#7fa56a')]),
        [210, 56, 0.2],
      );
    for (let i = 0; i < 3; i++)
      put(130, 160, 760, s => flats(s, R, 12, 40, 105, [C('#d2ccc0'), C('#b9b0a2'), C('#c7b79f'), C('#a8b0b4')], 230, 70));
    put(
      40,
      120,
      560,
      s => {
        mast(s, 84, 0, 0);
        mast(s, 60, 14, 6);
      },
      [150, 32, 0.12],
    );
  },
  istanbul(put, R) {
    for (let i = 0; i < 2; i++)
      put(100, 200, 620, s => mosque(s, i ? 0.9 : 1.35, C('#d8cfbe'), C('#7f8f9a'), i ? 2 : 4), [170, 26, 0.4]);
    put(170, 200, 720, s => hanging(s, 230, 74, C('#b9bec4')));
    put(80, 160, 520, s => town(s, R, { n: 24, wall: '#e0cdb0', roof: '#b0603f', towers: 0 }), [170, 28, 0.3]);
    for (let i = 0; i < 2; i++)
      put(26, 60, 300, s => {
        s.turn(
          0,
          0,
          [
            [6, s.g(0, 0) - 2],
            [5.6, s.g(0, 0) + 26],
            [6.6, s.g(0, 0) + 27],
            [6.6, s.g(0, 0) + 31],
            [5.4, s.g(0, 0) + 31],
          ],
          14,
          C('#c4b397'),
        );
        s.turn(
          0,
          0,
          [
            [6.2, s.g(0, 0) + 31],
            [0.1, s.g(0, 0) + 46],
          ],
          14,
          C('#5f7480'),
        );
      });
  },
  kyalami(put, R) {
    put(380, 700, 1800, s => rock(s, R, 'table', 420, 190, C('#a8734a'), C('#8f8250')));
    put(220, 700, 1700, s => rock(s, R, 'table', 190, 150, C('#b27c50'), C('#8f8250')));
    put(60, 140, 620, s => {
      cooling(s, -24, 0, 1.15, [C('#c9c2b4'), C('#c9c2b4'), C('#d07a2c'), C('#d9b03a'), C('#2f7d5a'), C('#2c5f8c')]);
      cooling(s, 24, 6, 1.15, [C('#c9c2b4'), C('#c9c2b4'), C('#2c5f8c'), C('#2f7d5a'), C('#d9b03a'), C('#d07a2c')]);
    });
    for (let i = 0; i < 3; i++)
      put(30, 45, 220, s => {
        for (let k = 0; k < 6; k++) hut(s, Math.cos(k) * 15, Math.sin(k) * 11, 1 + R() * 0.4);
        windpump(s, 0, 0, 14);
      });
  },
  montreal(put, R) {
    put(130, 120, 560, s => truss(s, 16, 17, 34, C('#5c8a78')));
    put(90, 120, 460, s => cranes(s, 3, C('#c9a03a')));
    put(60, 140, 560, s => {
      for (let i = 0; i < 9; i++)
        s.turn(
          (i - 4) * 13,
          0,
          [
            [6.6, -6],
            [6.6, 34],
            [0.1, 36],
          ],
          12,
          C('#d0cabc'),
        );
      s.block(0, 32, 0, 118, 9, 8, C('#b9b2a4'));
      s.block(-40, 34, 0, 16, 24, 12, C('#b9b2a4'));
    });
    put(22, 60, 330, s => lighthouse(s, 24, RED, WHITE));
  },
  estoril(put, R) {
    put(
      70,
      260,
      620,
      s => {
        castle(s, { wall: '#a5988a' });
        for (let i = 0; i < 6; i++)
          rock(
            s,
            R,
            'dome',
            16 + R() * 10,
            4 + R() * 14,
            C('#a39a8c'),
            C('#8a8674'),
            Math.cos(i * 1.1) * 52,
            Math.sin(i * 1.1) * 52,
          );
      },
      [240, 78, 0.18],
    );
    // a painted summer palace
    put(
      60,
      220,
      560,
      s => {
        s.o[1] -= 60;
        s.block(0, 58, 0, 34, 16, 16, C('#d9a63a'));
        s.block(-24, 58, 0, 18, 22, 16, C('#b5402e'));
        s.turn(
          20,
          0,
          [
            [7, 58],
            [7, 84],
            [7.6, 84],
            [6.6, 89],
            [3.6, 93],
            [0.1, 95],
          ],
          14,
          u => (u > 0.4 ? C('#d9a63a') : C('#e6c98a')),
        );
        tower(s, -24, 0, 7, 20, C('#b5402e'), 'square', C('#c96a4e'), 78);
        tower(s, 4, 0, 6, 12, C('#d9a63a'), 'needle', C('#6d7f86'), 74);
      },
      [200, 50, 0.2],
    );
    put(24, 70, 330, s => lighthouse(s, 32, WHITE, C('#2b5b88')));
    for (let i = 0; i < 2; i++)
      put(26, 60, 280, s => [-14, 6].forEach((x, k) => s.house(x, k * 6, 14, 7, 9, WHITE, C('#b5653f'))));
  },
  imola(put, R) {
    put(60, 80, 340, s => {
      const w = '#b5805a';
      s.o[1] -= 15;
      s.block(0, 12, 0, 62, 20, 46, C(w), 0.96);
      for (const a of [-1, 1])
        for (const b of [-1, 1])
          s.turn(
            a * 32,
            b * 24,
            [
              [10, 10],
              [8.6, 34],
              [10, 36],
              [10, 41],
              [0.1, 41],
            ],
            14,
            C(w, 0.95),
          );
      s.block(4, 30, 0, 14, 26, 14, C(w, 1.05));
      cap(s, 4, 56, 0, 14, 'square', C(w));
    });
    put(80, 200, 560, s => town(s, R, { n: 20, wall: '#cf9a6a', roof: '#9c4f33', towers: 2, kind: 'pyramid' }), [190, 40, 0.26]);
    put(20, 60, 300, s => church(s, C('#b5714e'), C('#9c4f33'), 'needle', 0, 0, 1.2));
    for (let i = 0; i < 3; i++) put(46, 50, 240, s => rows(s, 12, 5.4, 84, 1.8, 0.9, C('#4f6428')));
  },
  magnycours(put, R) {
    put(26, 45, 420, s => watertower(s, 'cone', 1.25, WHITE, C('#2d5fa5')));
    // a great church above the plain
    put(60, 160, 560, s => {
      const y = s.g(0, 0),
        c = C('#cbbfa6');
      s.block(0, y - 4, 0, 74, 28, 20, c);
      s.gable(0, y + 24, 0, 74, 16, 20, C('#56606a'), c);
      s.block(10, y - 4, 0, 18, 28, 46, c);
      for (const z of [-9, 9]) tower(s, -40, z, 11, 52, c, 'square', c, y);
      s.block(10, y + 38, 0, 5, 34, 5, C('#56606a'), 0.02);
    });
    for (let i = 0; i < 4; i++) put(56, 35, 230, s => bales(s, R, 16));
    for (let i = 0; i < 2; i++) put(52, 45, 260, s => rows(s, 13, 5.4, 98, 1.9, 2.4, C('#d3a51e')));
    put(40, 60, 330, s => {
      for (let i = 0; i < 4; i++)
        s.turn(
          (i - 1.5) * 13,
          0,
          [
            [6, s.g(0, 0) - 2],
            [6, s.g(0, 0) + 20],
            [0.1, s.g(0, 0) + 25],
          ],
          12,
          C('#b9bdc0'),
        );
      s.block(28, s.g(28, 0) - 2, 0, 9, 34, 9, C('#b9bdc0'));
    });
  },
  zandvoort(put, R) {
    put(24, 80, 380, s => lighthouse(s, 44, C('#b5402e'), WHITE));
    for (let i = 0; i < 2; i++) put(30, 60, 330, s => mill(s, 0, 0, 2.2, C('#6b4a35'), C('#37423a')));
    put(260, 500, 1600, s => {
      for (let i = 0; i < 9; i++) turbine(s, (i - 4) * 95, (i % 2) * 70, 95, R() * 6);
    });
    // rows of beach huts
    for (let i = 0; i < 2; i++)
      put(44, 32, 170, s => {
        for (let k = 0; k < 13; k++) {
          const x = (k - 6) * 6;
          s.house(x, 0, 4, 3, 4.4, [WHITE, C('#2d6f9a'), C('#d06a2c'), C('#d9b84a')][k % 4], WHITE, s.g(x, 0));
        }
      });
  },
  nurburgring(put, R) {
    for (let i = 0; i < 2; i++)
      put(160, 330, 1300, s => {
        for (let k = 0; k < 5; k++) turbine(s, (k - 2) * 100, (R() - 0.5) * 80, 98, R() * 6);
      });
    put(24, 60, 330, s => church(s, C('#e0dacb'), C('#454a55'), 'needle', 0, 0, 1.25));
    for (let i = 0; i < 3; i++)
      put(34, 45, 230, s => {
        for (let k = 0; k < 4; k++) {
          const x = (k - 1.5) * 17;
          s.house(x, 0, 12, 8, 10, WHITE, C('#454a55'));
          const y = s.g(x, 0);
          for (const u of [-5.4, -1.8, 1.8, 5.4]) s.strut([x + u, y, 5.1], [x + u, y + 8, 5.1], 0.5, C('#4a3020'));
          for (const h of [0.3, 4, 8]) s.strut([x - 6, y + h, 5.1], [x + 6, y + h, 5.1], 0.5, C('#4a3020'));
        }
      });
  },
  suzuka(put, R) {
    put(110, 60, 340, s => coaster(s, 34, C('#c9bfa8'), C('#b8391f')));
    put(26, 50, 270, s => pagoda(s, 0, 0, 1.25, 5, C('#a8442c'), C('#39454c')));
    for (let i = 0; i < 2; i++) put(20, 40, 240, s => torii(s, 0, 0, 1.5));
    put(420, 1000, 2400, s =>
      s.turn(
        0,
        0,
        [
          [520, -60],
          [380, 40],
          [250, 150],
          [150, 270],
          [84, 360],
          [52, 392],
          [34, 384],
          [0.5, 380],
        ],
        30,
        u => (u > 0.5 ? C('#dfe3ea') : C('#6d7c8c')),
      ),
    );
    for (let i = 0; i < 2; i++) put(46, 50, 230, s => rows(s, 13, 5, 84, 1.6, 2.2, C('#3f6a34')));
  },
  shanghai(put, R) {
    for (let i = 0; i < 3; i++)
      put(140, 160, 800, s => {
        flats(s, R, 11, 60, 150, [C('#b5bcc0'), C('#98a5ae'), C('#c9c0ae')], 240, 80);
        crane(s, -70, 40, 90, 0.7 + i, C('#d0a02c'));
        crane(s, 60, 44, 76, 2.4 + i, C('#d0a02c'));
      });
    put(40, 60, 300, s => pagoda(s, 0, 0, 1.4, 7, C('#a5352a'), C('#4a4f46')));
    // a garden gate and tea houses
    for (let i = 0; i < 2; i++)
      put(34, 40, 230, s => {
        const y = s.g(0, 0),
          c = C('#a5281f');
        for (const x of [-14, -5, 5, 14]) s.block(x, y - 1, 0, 1.6, Math.abs(x) > 9 ? 11 : 15, 1.6, c);
        eaves(s, 0, y + 14, 0, 14, 5, 3.4, C('#4a5a4a'), 0.22);
        for (const f of [-1, 1]) eaves(s, f * 9.8, y + 10.4, 0, 12, 5, 2.8, C('#4a5a4a'), 0.22);
        s.block(0, y + 11.4, 0, 11, 1.8, 0.8, GOLD);
      });
  },
  ricard(put, R) {
    for (let i = 0; i < 5; i++) put(62, 40, 260, s => rows(s, 17, 5, 112, 1.5, 1.9, C('#51408f')));
    put(420, 700, 1900, s => {
      for (let i = 0; i < 7; i++)
        rock(
          s,
          R,
          'table',
          150 + R() * 60,
          120 + 60 * Math.sin(i * 1.3),
          C('#d9d0bd'),
          C('#9a9470'),
          (i - 3) * 160,
          (R() - 0.5) * 90,
        );
    });
    for (let i = 0; i < 2; i++) put(30, 60, 300, s => mill(s, 0, 0, 1.8, C('#d3c4a4'), C('#6d5a48')));
    // the airstrip next door
    put(60, 45, 280, s => {
      for (let k = 0; k < 2; k++) hangar(s, (k - 0.5) * 40 - 10, -14, 34, 26, C('#c9cdd0'), C('#2c4c86'));
      for (let k = 0; k < 3; k++) plane(s, (k - 1) * 24, 20, [WHITE, C('#c23a2c'), C('#2c4c86')][k], 0.8);
    });
    put(22, 60, 330, s => church(s, C('#dcc9a4'), C('#b06a45'), 'square'));
  },
  rio(put, R) {
    const st = C('#7d7568'),
      gr = C('#45613a');
    put(230, 420, 1500, s => {
      rock(s, R, 'dome', 105, 270, st, gr);
      rock(s, R, 'dome', 120, 130, C('#867d6e'), gr, 170, 30);
    });
    for (let i = 0; i < 3; i++)
      put(200, 420, 1500, s => {
        rock(s, R, 'dome', 130 + R() * 60, 150 + R() * 110, st, gr);
        rock(s, R, 'dome', 90, 90 + R() * 60, C('#867d6e'), gr, -150, 20);
      });
    for (let i = 0; i < 2; i++)
      put(120, 140, 640, s => flats(s, R, 11, 36, 80, [C('#e6e0d2'), C('#cfd8d8'), C('#dccfb4')], 220, 40));
  },
  watkinsglen(put, R) {
    for (let i = 0; i < 4; i++) put(40, 45, 260, s => barn(s, 0, 0, C('#a5281f'), C('#5d6166'), C('#d6d0c2')));
    put(
      40,
      180,
      560,
      s => {
        s.o[1] -= 49;
        for (const [a, b] of [
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ])
          s.strut([a * 4, 48, b * 4], [a * 2, 82, b * 2], 0.7, STEEL);
        for (const h of [58, 70]) for (const f of [-1, 1]) s.strut([-3, h, f * 3], [3, h, f * 3], 0.5, STEEL);
        s.block(0, 82, 0, 7, 5, 7, WHITE);
        s.block(0, 87, 0, 8.4, 3, 8.4, C('#a5281f'), 0.02);
      },
      [180, 44, 0.1],
    );
    put(20, 60, 300, s => church(s, WHITE, C('#4a4e54'), 'needle', 0, 0, 1.1));
    for (let i = 0; i < 3; i++) put(46, 50, 240, s => rows(s, 13, 5.2, 84, 1.8, 0.8, C('#8a6a2c')));
  },
  monza(put, R) {
    // a villa at the end of its park
    put(90, 90, 520, s => {
      const y = s.g(0, 0),
        c = C('#dcc08a');
      s.block(0, y - 3, 0, 60, 19, 18, c, 1, C('#8d6a4c'));
      for (const f of [-1, 1]) s.block(f * 40, y - 3, 8, 20, 15, 34, c, 1, C('#8d6a4c'));
      for (let i = 0; i < 6; i++) s.block(-10 + i * 4, y, 10, 1.3, 15, 1.3, WHITE);
      s.gable(0, y + 16, 5, 25, 6, 14, C('#8d6a4c'), WHITE);
      for (let i = 0; i < 12; i++)
        for (const h of [2, 9])
          s.quad(
            [-28.5 + i * 5 - 0.9, y + h, 9.1],
            [-28.5 + i * 5 + 0.9, y + h, 9.1],
            [-28.5 + i * 5 + 0.9, y + h + 4, 9.1],
            [-28.5 + i * 5 - 0.9, y + h + 4, 9.1],
            DARK,
          );
    });
    put(22, 60, 330, s => church(s, C('#c98a62'), C('#8d4c36'), 'needle', 0, 0, 1.45));
    put(28, 45, 260, s => {
      const y = s.g(0, 0);
      s.house(0, 0, 20, 11, 12, C('#c98a62'), C('#8d4c36'));
      s.turn(
        0,
        8,
        [
          [6, y + 4],
          [6, y + 4.2],
        ],
        12,
        WOOD,
      );
      for (let i = 0; i < 8; i++)
        s.strut([0, y + 5, 7], [Math.cos(i * 0.785) * 6.4, y + 5 + Math.sin(i * 0.785) * 6.4, 7], 0.8, WOOD);
    });
  },
};

// Finds the places: first the hills, before the land is made, then the rest between what already stands there. What each spot sees is counted along
// the lap, so that every part of it gets something.
export class Landmarks {
  constructor(t, theme, land) {
    this.t = t;
    this.theme = theme;
    this.land = land;
    this.R = rng(t.n * 13 + 5);
    this.plan = [];
    PLACES[t.id]?.((room, a, b, build, hill) => this.plan.push({ room, a, b, build, hill }), this.R);
    const [x0, x1, z0, z1] = land.box,
      pad = 860;
    this.eyes = [];
    for (let i = 0; i < t.n; i += Math.max(1, Math.round(30 / t.ds))) this.eyes.push([t.x[i], t.z[i], t.tx[i], t.tz[i], 0]);
    this.cells = [];
    for (let x = x0 - pad; x < x1 + pad; x += 44)
      for (let z = z0 - pad; z < z1 + pad; z += 44) {
        const n = land.near(x, z);
        if (n.edge > 20) this.cells.push([x, z, n.out]);
      }
    const taken = [];
    for (const p of this.plan) if (p.hill) this.find(p, taken);
    land.mounds = this.plan.filter(p => p.at).map(p => [p.at[0], p.at[1], ...p.hill]);
  }
  find(p, taken) {
    // the edge of a hill stays clear of the track
    const { a, b } = p,
      room = p.hill ? p.hill[0] : p.room,
      need = Math.max(p.hill ? room * 0.9 + 26 : p.room * 0.8 + 14, a * 0.55),
      far = b * 1.25,
      free = c => !taken.some(k => (k[0] - c[0]) ** 2 + (k[1] - c[1]) ** 2 < (k[2] + room) ** 2);
    let top = 0;
    for (const c of this.cells) {
      if (c[2] < need || c[2] > b) continue;
      let v = 0,
        fx = 0,
        fz = 0,
        most = 0,
        eye = null;
      for (const e of this.eyes) {
        const dx = c[0] - e[0],
          dz = c[1] - e[1],
          D = Math.hypot(dx, dz);
        if (D < a || D > far) continue;
        const f = (dx * e[2] + dz * e[3]) / D;
        if (f < 0.84) continue;
        const w = ((f - 0.84) * (1.25 - D / far)) / (1 + e[4]);
        v += w;
        fx -= (dx / D) * w;
        fz -= (dz / D) * w;
        if (w > most) {
          most = w;
          eye = e;
        }
      }
      if (v > top && free(c)) {
        top = v;
        p.at = [c[0], c[1], Math.atan2(fz, fx)];
        p.eye = eye;
      }
    }
    if (!p.at) return;
    for (const e of this.eyes) {
      const dx = p.at[0] - e[0],
        dz = p.at[1] - e[1],
        D = Math.hypot(dx, dz);
      if (D >= a && D < far && (dx * e[2] + dz * e[3]) / D > 0.84) e[4] += 1.4;
    }
    taken.push([p.at[0], p.at[1], room]);
  }
  // `taken`: what is there already; the places built on are added, so that no tree grows through them
  build(taken) {
    const all = [...taken, ...this.land.mounds];
    for (const p of this.plan) if (!p.hill) this.find(p, all);
    const out = [];
    for (const { at, eye, room, build, hill } of this.plan)
      if (at) {
        const s = new Site([at[0], this.land.h(at[0], at[1]), at[1]], at[2], this.land, this.theme.night);
        build(s);
        out.push(s.b);
        taken.push([at[0], at[1], room]);
        // a gap in the trees, from where it is seen best
        if (!hill)
          for (let u = 0.12; u < 0.95; u += 0.1)
            taken.push([at[0] + (eye[0] - at[0]) * u, at[1] + (eye[1] - at[1]) * u, 8 + Math.min(34, room * 0.6) * (1 - u)]);
      }
    return out;
  }
}
