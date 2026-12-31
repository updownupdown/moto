// Shapes for everything beside the track, gathered in one buffer, and where their pictures lie on the shared sheet.
import * as T from '../../vendor/three.min.js';
export const AW = 2048,
  AH = 1024;
// atlas cells (x,y,w,h in px)
export const CELL = {
  white: [2, 2, 28, 28],
  board: i => [(i % 4) * 512, 40 + ((i / 4) | 0) * 128, 512, 128],
  tyre: [0, 440, 256, 128],
  pad: [256, 440, 256, 128],
  armco: [512, 440, 256, 128],
  glass: [768, 440, 256, 128],
  garage: [1024, 440, 256, 128],
  roof: [1280, 440, 256, 128],
  check: [1536, 440, 256, 128],
  n: i => [1792 + (i % 2) * 128, 440 + ((i / 2) | 0) * 64, 128, 64],
  crowd: [0, 600, 1024, 400],
  seats: [1024, 600, 512, 200],
};
// growing vertex buffer with textured quads and boxes
export class Builder {
  constructor() {
    this.p = [];
    this.n = [];
    this.c = [];
    this.u = [];
    this.i = [];
  }
  quad(a, b, c, d, col = [1, 1, 1], cell = CELL.white, em = 0) {
    // a,b bottom left/right; c,d top right/left (seen from the front, counter-clockwise)
    const k = this.p.length / 3,
      ux = b[0] - a[0],
      uy = b[1] - a[1],
      uz = b[2] - a[2],
      vx = d[0] - a[0],
      vy = d[1] - a[1],
      vz = d[2] - a[2];
    let nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l;
    ny /= l;
    nz /= l;
    const [x, y, w, h] = cell,
      u0 = (x + 1) / AW,
      u1 = (x + w - 1) / AW,
      v0 = 1 - (y + h - 1) / AH,
      v1 = 1 - (y + 1) / AH;
    // upright faces are painted a little darker towards the ground, where less of the sky reaches them
    const high = Math.max(c[1], d[1]) - Math.min(a[1], b[1]),
      low = !em && Math.abs(ny) < 0.3 && high > 0.3 && high < 12 ? 0.68 : 1;
    let foot = 0;
    for (const [q, uu, vv] of [
      [a, u0, v0],
      [b, u1, v0],
      [c, u1, v1],
      [d, u0, v1],
    ]) {
      this.p.push(q[0], q[1], q[2]);
      this.n.push(nx, ny, nz);
      const f = foot++ < 2 ? low : 1;
      this.c.push(col[0] * f, col[1] * f, col[2] * f, em);
      this.u.push(uu, vv);
    }
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  // oriented box: centre-bottom o, axes t (length) and r (depth), size l,h,w
  box(o, t, r, l, h, w, col, cells = {}, em = 0) {
    const P = (a, b, c) => [
      o[0] + (t[0] * a * l) / 2 + (r[0] * c * w) / 2,
      o[1] + b * h,
      o[2] + (t[1] * a * l) / 2 + (r[1] * c * w) / 2,
    ];
    this.quad(P(1, 0, -1), P(-1, 0, -1), P(-1, 1, -1), P(1, 1, -1), col, cells.front, em);
    this.quad(P(-1, 0, 1), P(1, 0, 1), P(1, 1, 1), P(-1, 1, 1), col, cells.back, em);
    this.quad(P(-1, 0, -1), P(-1, 0, 1), P(-1, 1, 1), P(-1, 1, -1), col, cells.side, em);
    this.quad(P(1, 0, 1), P(1, 0, -1), P(1, 1, -1), P(1, 1, 1), col, cells.side, em);
    this.quad(P(1, 1, -1), P(-1, 1, -1), P(-1, 1, 1), P(1, 1, 1), col, cells.top, em);
    this.quad(P(1, 0, 1), P(-1, 0, 1), P(-1, 0, -1), P(1, 0, -1), col, CELL.white, em);
  }
  // a smooth tube through rings [centre, radius, radius across]; `side` is the direction across, and the ends are closed
  tube(rings, side, col, sides = 7) {
    const k0 = this.p.length / 3,
      [x, y, w, h] = CELL.white,
      uu = (x + w / 2) / AW,
      vv = 1 - (y + h / 2) / AH,
      N = rings.length;
    rings.forEach(([c, r, q = r], i) => {
      const a = rings[Math.max(0, i - 1)][0],
        b = rings[Math.min(N - 1, i + 1)][0],
        d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
        l = Math.hypot(...d) || 1,
        f = d.map(v => v / l);
      // across, and the direction square to both
      const dot = side[0] * f[0] + side[1] * f[1] + side[2] * f[2],
        e = side.map((v, j) => v - f[j] * dot),
        el = Math.hypot(...e) || 1,
        X = e.map(v => v / el),
        Y = [f[1] * X[2] - f[2] * X[1], f[2] * X[0] - f[0] * X[2], f[0] * X[1] - f[1] * X[0]],
        cap = i === 0 ? -0.6 : i === N - 1 ? 0.6 : 0;
      for (let j = 0; j < sides; j++) {
        const t = (j / sides) * 6.28319,
          cs = Math.cos(t),
          sn = Math.sin(t),
          n = [0, 1, 2].map(m => X[m] * cs + Y[m] * sn + f[m] * cap),
          nl = Math.hypot(...n);
        this.p.push(
          c[0] + X[0] * cs * q + Y[0] * sn * r,
          c[1] + X[1] * cs * q + Y[1] * sn * r,
          c[2] + X[2] * cs * q + Y[2] * sn * r,
        );
        this.n.push(n[0] / nl, n[1] / nl, n[2] / nl);
        this.c.push(col[0], col[1], col[2], 0);
        this.u.push(uu, vv);
      }
    });
    for (let i = 0; i + 1 < N; i++)
      for (let j = 0; j < sides; j++) {
        const a = k0 + i * sides + j,
          b = k0 + i * sides + ((j + 1) % sides);
        this.i.push(a, b, b + sides, a, b + sides, a + sides);
      }
    for (const e of [0, N - 1])
      for (let j = 1; j + 1 < sides; j++) {
        const a = k0 + e * sides;
        e ? this.i.push(a, a + j, a + j + 1) : this.i.push(a, a + j + 1, a + j);
      }
  }
  geometry() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
    g.setAttribute('aC', new T.Float32BufferAttribute(this.c, 4));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.u, 2));
    g.setIndex(this.i);
    g.computeBoundingSphere();
    return g;
  }
}
