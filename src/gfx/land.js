// The ground: road, kerbs, run-off, verges and the land beyond, built from track data as chunked meshes with one shader.
import * as T from '../../vendor/three.min.js';
import { U, LIGHT, DRIFT, OUT, lin, smooth, fbm2 } from './common.js';
import { Pack } from './pack.js';
import * as look from './looks.js';
import { Track } from '../track.js';

export function groundMaterial(theme, track) {
  const u = {
    ...U,
    uHW: { value: track.hw },
    uAsph: { value: lin(theme.asphalt) },
    uG1: { value: lin(theme.grass[0]) },
    uG2: { value: lin(theme.grass[1]) },
    uGrav: { value: lin(theme.gravel) },
    uRun: { value: lin(theme.runoff) },
    uK1: { value: lin(theme.kerb[0]) },
    uK2: { value: lin(theme.kerb[1]) },
    uS1: { value: lin(theme.stripe ? theme.stripe[0] : theme.runoff) },
    uS2: { value: lin(theme.stripe ? theme.stripe[1] : theme.runoff) },
    uStr: { value: theme.stripe ? 1 : 0 },
    uTrap: { value: track.gravel ? 1 : 0 },
    uLand: { value: lin(theme.ground2 || theme.grass[1]) },
    uLandM: { value: theme.ground2 ? 1 : 0 },
  };
  return new T.ShaderMaterial({
    uniforms: u,
    vertexShader: /* glsl */ `precision highp float;
varying float vPool; attribute vec4 aG; attribute vec4 aH; attribute vec2 aK; varying vec4 vG,vH; varying vec2 vK; varying vec3 vW,vN,vS; uniform sampler2D uNoi; uniform float uTime,uCloud,uNight,uRain; ${look.AIR_IN} uniform vec3 uSun,uSunCol,uSky,uGnd; varying vec3 vI; ${DRIFT}
void main(){ vPool=textureLod(uNoi,position.xz*.0105,1.).g; vS=vec3(textureLod(uNoi,position.xz*.0023+.4,1.).rg,drift(position.xz)); vG=aG; vH=aH; vK=aK; vW=position; vN=normal; ${look.AIR_AT} vI=mix(uGnd,uSky,normal.y*.5+.5)*1.25; if(uNight<.5) vI+=uFogCol*.3+uSunCol*max(dot(normal,uSun),0.)*vS.z; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
    fragmentShader: look.ground,
  });
}

// Height of the land around the circuit: follows the road nearby, rolls away further out.
export class Land {
  constructor(track, theme) {
    this.t = track;
    this.th = theme;
    const st = 5;
    this.px = [];
    for (let i = 0; i < track.n; i += st) this.px.push(i);
    [this.ax, this.ay, this.az] = [track.x, track.y, track.z].map(a => Float64Array.from(this.px, i => a[i])); // packed, as near() runs tens of thousands of times
    this.steep = this.px.filter(i => Math.abs(track.bank[i]) > 0.07); // banked corners, where the land has to follow the tilt of the road
    const x0 = Math.min(...track.x),
      x1 = Math.max(...track.x),
      z0 = Math.min(...track.z),
      z1 = Math.max(...track.z);
    this.box = [x0, x1, z0, z1];
    this._r = {};
    this.mounds = []; // hills that carry a landmark: x, z, metres across, height, how much of it is flat
  }
  // nearest-road info for a point: weighted road height and distance to the barrier
  near(x, z) {
    const t = this.t,
      { ax, ay, az } = this,
      N = ax.length;
    let wS = 0,
      hS = 0,
      bd = 1e9,
      bi = 0;
    for (let i = 0; i < N; i++) {
      const a = x - ax[i],
        b = z - az[i],
        q = a * a + b * b;
      if (q < bd) {
        bd = q;
        bi = i;
      }
      const w = 1 / ((q + 60) * (q + 60));
      wS += w;
      hS += w * ay[i];
    }
    if (bd < 14400)
      for (const i of this.steep) {
        const a = x - t.x[i],
          b = z - t.z[i],
          q = a * a + b * b + 60,
          m = t.hw + 7.7;
        hS -= (t.bank[i] * Math.max(-m, Math.min(m, b * t.tx[i] - a * t.tz[i]))) / (q * q);
      }
    bi = this.px[bi];
    const sd = -(x - t.x[bi]) * t.tz[bi] + (z - t.z[bi]) * t.tx[bi],
      lim = t.hw + (sd < 0 ? t.rl[bi] : t.rr[bi]);
    const r = this._r;
    r.h = hS / wS;
    r.d = Math.sqrt(bd);
    r.i = bi;
    r.sd = sd;
    r.edge = Math.abs(sd) - lim;
    r.out = r.d - lim;
    return r;
  }
  h(x, z, r = this.near(x, z)) {
    const f = smooth(8, 260, r.out),
      th = this.th;
    const hill = (fbm2(x * th.freq + 40, z * th.freq + 11, 4) - 0.46) * 2.0 * th.amp,
      big = (fbm2(x / 1500 + 7, z / 1500 + 3, 3) - 0.45) * th.amp * 1.5 * smooth(150, 900, r.out);
    let up = 0;
    for (const [mx, mz, mr, mh, flat] of this.mounds) {
      const d = Math.hypot(x - mx, z - mz) / (mr * (0.86 + 0.3 * fbm2(x / 90 + 5, z / 90, 2)));
      if (d < 1) up += mh * smooth(0, 1 - flat, 1 - d);
    }
    return (
      r.h +
      up -
      0.3 -
      0.02 * Math.max(0, Math.min(r.out, 30)) +
      f * hill +
      big +
      smooth(2, 26, r.out) * (fbm2(x / 45, z / 45, 2) - 0.5) * 1.6 -
      (th.water ? smooth(55, 135, r.out + fbm2(x / 170, z / 170, 3) * 90 - 45) * 9 : 0)
    );
  }
}

export function buildLand(track, theme, land) {
  const group = new T.Group(),
    mat = groundMaterial(theme, track),
    t = track,
    n = t.n,
    hw = t.hw;
  group.userData.mat = mat;
  const wear = new Float32Array(n),
    prof = t.speedProfile();
  for (let i = 0; i < n; i++) {
    const a = (prof[(i + 6) % n] ** 2 - prof[(i - 6 + n) % n] ** 2) / (24 * t.ds) / 9.81;
    wear[i] = Math.min(1, 0.28 + Math.abs(t.kl[i]) * 24 + Math.max(0, -a) * 0.55 + Math.max(0, a) * 0.35);
  }
  const ws = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = -12; j <= 12; j++) s += wear[(i + j + n) % n];
    ws[i] = s / 25;
  }
  const parts = [],
    mk = () => ({ p: [], g: [], h: [], k: [], ix: [] });
  const fin = b => {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(b.p, 3));
    g.setAttribute('aG', new T.Float32BufferAttribute(b.g, 4));
    g.setAttribute('aH', new T.Float32BufferAttribute(b.h, 4));
    g.setAttribute('aK', new T.Float32BufferAttribute(b.k, 2));
    g.setIndex(b.ix);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    if (b.far) g.far = b.far;
    parts.push(g);
  };
  const CH = 64,
    o = {},
    chunks = Math.ceil(n / CH);
  // does this edge of the road hang over the other road, where the lap crosses itself?
  const low = t.over && t.at(t.over[0], 0, {}),
    deck = (i, d) => {
      if (!low || Math.abs(i * t.ds - t.over[1]) > 40) return false;
      const q = t.at(i * t.ds, d, {});
      return Math.abs(-(q.x - low.x) * low.tz + (q.z - low.z) * low.tx) < hw + 3.4;
    };
  const skirt = (i, sd) => {
    // outer edge positions and heights beyond the barrier
    const lim = hw + (sd < 0 ? t.rl[i] : t.rr[i]),
      r = [];
    const b0 = t.at(i * t.ds, sd * lim, {});
    let base = b0.y;
    const tight = t.k[i] * sd > 0 ? Math.max(0, 0.92 / Math.abs(t.k[i]) - lim) : 99;
    // on a bridge the ground stops at the edge of the deck
    if (deck(i, sd * lim)) {
      for (const [e, y] of [
        [0.02, 0],
        [0.03, 0.4],
        [0.04, 0.8],
        [0.05, 1.1],
      ]) {
        const q = t.at(i * t.ds, sd * (lim + e), {});
        q.y = base - y;
        q.lat = sd * (lim + 2.5);
        r.push(q);
      }
      return r;
    }
    // where another part of the circuit runs close by, stop half-way to it, so that both banks meet there
    const alien = e => {
      const q = t.at(i * t.ds, sd * (lim + e), {}),
        j = Math.abs(land.near(q.x, q.z).i - i);
      return Math.min(j, n - j) * t.ds > 90;
    };
    let reach = 40;
    if (tight > 40 && alien(40)) {
      let a = 0;
      for (let k = 0; k < 5; k++) {
        const m = (a + reach) / 2;
        alien(m) ? (reach = m) : (a = m);
      }
      reach = a + 1.6;
    }
    for (const e0 of [2.5, 9, 22, 40]) {
      const e = Math.min(e0, reach),
        q = t.at(i * t.ds, sd * (lim + Math.min(e, tight)), {});
      const nr = land.near(q.x, q.z),
        H = land.h(q.x, q.z, nr),
        f = smooth(0, Math.min(26, reach), e);
      q.y =
        (base - 0.05) * (1 - f) +
        H * f +
        (e > 30 ? -0.9 : 0.08) -
        (reach === 40 && nr.edge < e - 3 && nr.i !== i && nr.out < e - 4 ? 1.4 : 0);
      q.lat = sd * (lim + e);
      r.push(q);
    }
    return r;
  };
  for (let c = 0; c < chunks; c++) {
    const b = mk(),
      a0 = c * CH,
      a1 = Math.min(n, a0 + CH);
    let W = 0;
    for (let ii = a0; ii <= a1; ii++) {
      const i = ii % n,
        s = ii * t.ds,
        row = [];
      const sk0 = skirt(i, -1).reverse(),
        sk1 = skirt(i, 1);
      for (const q of sk0) row.push([q.x, q.y, q.z, q.lat]);
      const Ld = [hw + t.rl[i], hw + t.rl[i] * 0.62, hw + Math.min(t.rl[i] * 0.3, 4.5), hw + Math.min(1.35, t.rl[i] * 0.12)],
        Rd = [hw + t.rr[i], hw + t.rr[i] * 0.62, hw + Math.min(t.rr[i] * 0.3, 4.5), hw + Math.min(1.35, t.rr[i] * 0.12)];
      for (const d of [-Ld[0], -Ld[1], -Ld[2], -Ld[3], -hw, -hw / 2, 0, hw / 2, hw, Rd[3], Rd[2], Rd[1], Rd[0]]) {
        t.at(s, d, o);
        let y = o.y;
        if (Math.abs(d) > hw && t.hasKerb(s, d)) y -= Track.kerbH(Math.abs(d) - hw) + 0.012;
        row.push([o.x, y, o.z, d]);
      }
      for (const q of sk1) row.push([q.x, q.y, q.z, q.lat]);
      W = row.length;
      for (const q of row) {
        b.p.push(q[0], q[1], q[2]);
        b.g.push(q[3], s, t.off[i], ws[i]);
        b.h.push(t.rl[i], t.rr[i], t.tl[i], t.tr[i]);
        b.k.push(0, t.kb[i] & (q[3] < 0 ? 1 : 2) ? 1 : 0); // a kerb on this side: paint lies behind it
      }
    }
    // Far away a row every few metres is enough. Where the lap crosses itself the bridge needs them all
    const strip = step => {
        const ix = [];
        for (let r = 0; r < a1 - a0; r += step)
          for (let j = 0; j < W - 1; j++) {
            const p = r * W + j,
              q = Math.min(r + step, a1 - a0) * W + j;
            ix.push(p, p + 1, q, p + 1, q + 1, q);
          }
        return ix;
      },
      whole = low && a1 * t.ds > t.over[1] - 60 && a0 * t.ds < t.over[1] + 60;
    b.ix = strip(1);
    const strips = b.ix.length;
    // kerbs
    const prf = [
      [0, 0.0],
      [0.3, 0.026],
      [0.65, 0.046],
      [1.0, 0.055],
      [1.3, -0.02],
    ];
    for (const sd of [-1, 1]) {
      let prev = -1;
      for (let ii = a0; ii <= a1; ii++) {
        const i = ii % n;
        if (!(t.kb[i] & (sd < 0 ? 1 : 2))) {
          prev = -1;
          continue;
        }
        const st = b.p.length / 3;
        const s = ii * t.ds,
          end = !(t.kb[(i + 1) % n] & (sd < 0 ? 1 : 2)) || !(t.kb[(i + n - 1) % n] & (sd < 0 ? 1 : 2));
        for (const [e1, h] of prf) {
          const e = end ? e1 * 0.22 : e1;
          t.at(s, sd * hw, o);
          const y = o.y;
          t.at(s, sd * (hw + e), o);
          b.p.push(o.x, y - t.bank[i] * sd * e * 0.55 + (end ? h * 0.1 : h), o.z);
          b.g.push(sd * (hw + e), s, t.off[i], ws[i]);
          b.h.push(end ? 1 : 0, 0, 0, 0);
          b.k.push(1, e);
        }
        if (prev >= 0)
          for (let j = 0; j < 4; j++) {
            const p = prev + j,
              q = st + j;
            sd > 0 ? b.ix.push(p, p + 1, q, p + 1, q + 1, q) : b.ix.push(p, q, p + 1, p + 1, q, q + 1);
          }
        prev = st;
      }
    }
    // start line and grid boxes
    const paint = (s0, s1, d0, d1) => {
      const st = b.p.length / 3;
      for (const [s, d] of [
        [s0, d0],
        [s0, d1],
        [s1, d0],
        [s1, d1],
      ]) {
        t.at(s, d, o);
        b.p.push(o.x, o.y + 0.012, o.z);
        b.g.push(d, s, 0, 0);
        b.h.push(0, 0, 0, 0);
        b.k.push(2, 0);
      }
      b.ix.push(st, st + 1, st + 2, st + 1, st + 3, st + 2);
    };
    if (c === 0) paint(-0.3, 0.3, -hw, hw);
    if (c === chunks - 1)
      for (let i = 0; i < 24; i++) {
        const g = gridSlot(i, t),
          s = g.s + t.len + 1.3,
          d = g.d;
        paint(s, s + 0.12, d - 0.75, d + 0.75);
        paint(s - 1.4, s, d - 0.75, d - 0.63);
        paint(s - 1.4, s, d + 0.63, d + 0.75);
      }
    // each simpler strip is used from where it is less than a pixel off
    if (!whole) {
      const P = b.p,
        off = step => {
          let e = 0;
          for (let r = 0; r <= a1 - a0; r++) {
            const lo = r - (r % step),
              hi = Math.min(lo + step, a1 - a0),
              f = hi > lo ? (r - lo) / (hi - lo) : 0;
            for (let j = 4; j < W - 4; j++) {
              let q = 0;
              for (let k = 0; k < 3; k++)
                q += (P[(r * W + j) * 3 + k] - P[(lo * W + j) * 3 + k] * (1 - f) - P[(hi * W + j) * 3 + k] * f) ** 2;
              e = Math.max(e, q);
            }
          }
          return Math.sqrt(e);
        };
      let m = 40;
      b.far = [2, 4, 8].map(k => [(m = Math.max(m, off(k) * 1100)), strip(k).concat(b.ix.slice(strips))]);
    }
    fin(b);
  }
  // the land beyond, as a grid that dips under the strips above
  const [x0, x1, z0, z1] = land.box,
    pad = 900,
    cell = 24,
    X0 = x0 - pad,
    Z0 = z0 - pad,
    nx = Math.ceil((x1 - x0 + 2 * pad) / cell),
    nz = Math.ceil((z1 - z0 + 2 * pad) / cell),
    H = new Float32Array((nx + 1) * (nz + 1));
  for (let j = 0; j <= nz; j++)
    for (let i = 0; i <= nx; i++) {
      const x = X0 + i * cell,
        z = Z0 + j * cell,
        r = land.near(x, z);
      H[j * (nx + 1) + i] = land.h(x, z, r) - (r.out < 14 ? 5 : 0) - (low && Math.hypot(x - low.x, z - low.z) < 55 ? 7 : 0);
    }
  land.grid = { X0, Z0, nx, nz, cell, H };
  const TC = 16;
  for (let cj = 0; cj < nz; cj += TC)
    for (let ci = 0; ci < nx; ci += TC) {
      const b = mk(),
        w = Math.min(TC, nx - ci),
        h = Math.min(TC, nz - cj);
      for (let j = 0; j <= h; j++)
        for (let i = 0; i <= w; i++) {
          const x = X0 + (ci + i) * cell,
            z = Z0 + (cj + j) * cell;
          b.p.push(x, H[(cj + j) * (nx + 1) + ci + i], z);
          b.g.push(999, 0, 0, 0);
          b.h.push(0, 0, 0, 0);
          b.k.push(3, 0);
        }
      for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
          const p = j * (w + 1) + i,
            q = p + w + 1;
          b.ix.push(p, q, p + 1, p + 1, q, q + 1);
        }
      fin(b);
    }
  group.add(new Pack(parts, mat));
  if (theme.water) {
    const w = new T.Mesh(new T.PlaneGeometry(16000, 16000).rotateX(-Math.PI / 2), waterMaterial());
    w.position.set((x0 + x1) / 2, theme.water, (z0 + z1) / 2);
    w.renderOrder = 40;
    group.add(w);
  }
  return group;
}
const waterMaterial = () =>
  new T.ShaderMaterial({
    uniforms: U,
    vertexShader: `varying vec3 vW; void main(){ vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`,
    fragmentShader: `precision highp float; ${LIGHT} uniform sampler2D uNoi; varying vec3 vW; void main(){ vec3 t=vW-cameraPosition; float D=length(t); t/=D; vec2 q=vW.xz; vec2 r=(texture2D(uNoi,q*.021+uTime*.012).rg+texture2D(uNoi,q.yx*.053-uTime*.017).gr-1.)*.16/(1.+D*.004); vec3 n=normalize(vec3(r.x,1.,r.y)); float f=.03+.97*pow(clamp(1.-dot(n,-t),0.,1.),5.); vec3 R=reflect(t,n); R.y=abs(R.y); vec3 c=mix(vec3(.018,.045,.05)*uSky*2.,skyRefl(R),f)+uSunCol*pow(max(dot(R,uSun),0.),220.)*1.6; c=haze(c,t,D*.6); gl_FragColor=vec4(c,1.); ${OUT} }`,
  });
export function gridSlot(i, t) {
  const row = (i / 3) | 0,
    col = i % 3,
    pole = t.lerp(t.off, 0) >= 0 ? 1 : -1;
  return { s: -9 - row * 9 - col * 3, d: pole * (1 - col) * Math.min(3.6, t.hw * 0.55) };
}
