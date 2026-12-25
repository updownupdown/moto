// Someone is beside you: a small solid arrow, two thick blue chevrons close together, floats over the road by your back wheel and turns to face them.
// From the saddle, where you can't see that spot, the HUD shows the same arrow at the edge of the screen.
import * as T from '../../vendor/three.min.js';
import { U } from './common.js';
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
// for each side, left then right: how close the nearest rival is, 0 to 1, and after those two, which way they are: 0 is straight beside you, more is further back.
// Nothing for those you can see in front of you
export function beside(race, out) {
  const m = race.me,
    b = m.b,
    c = Math.cos(b.psi),
    s = Math.sin(b.psi),
    was = (out.was ||= new Map());
  out[0] = out[1] = 0;
  if (race.mode !== 'race' || b.crashed || race.phase !== 'go') return out;
  for (const { b: q } of race.riders) {
    if (q === b || q.crashed) continue;
    const x = q.x - b.x,
      z = q.z - b.z,
      f = x * c + z * s,
      d = -x * s + z * c,
      a = Math.abs(d);
    if (f < -9 || f > 1.6 || a > 3.8) continue;
    // one who sits right behind you keeps the side they were on
    if (a > 0.4 || !was.has(q)) was.set(q, d < 0 ? 0 : 1);
    const k = clamp((f + 9) / 6, 0, 1) * clamp((1.6 - f) / 1.2, 0, 1) * clamp((4.4 - a) / 2.2, 0.3, 1),
      i = was.get(q);
    if (k > out[i]) {
      out[i] = k;
      out[i + 2] = clamp(Math.atan2(-f, a), -0.6, 1.2);
    }
  }
  return out;
}
const AHEAD = 0.1, // where the back wheel stands
  ARM = 0.12, // each chevron: along the arrow, how far its tip reaches out, half its width, and how thick it is
  TIP = 0.14,
  HALF = 0.175,
  TALL = 0.065,
  OVER = 0.05; // above the road
// the two chevrons as one solid, pointing along x
function arrow() {
  const p = [],
    n = [],
    tri = (a, b, c, m) => {
      p.push(...a, ...b, ...c);
      n.push(...m, ...m, ...m);
    };
  for (const x of [0, ARM + 0.045]) {
    // round the outline, seen from above
    const o = [
      [x, -HALF],
      [x + ARM, -HALF],
      [x + ARM + TIP, 0],
      [x + ARM, HALF],
      [x, HALF],
      [x + TIP, 0],
    ];
    const top = o.map(([u, w]) => [u, OVER + TALL, w]),
      low = o.map(([u, w]) => [u, OVER, w]);
    for (const [a, b, c] of [
      [0, 5, 1],
      [1, 5, 2],
      [2, 5, 3],
      [3, 5, 4],
    ])
      tri(top[a], top[b], top[c], [0, 1, 0]);
    for (let i = 0; i < 6; i++) {
      const j = (i + 1) % 6,
        du = o[j][0] - o[i][0],
        dw = o[j][1] - o[i][1],
        l = Math.hypot(du, dw),
        m = [dw / l, 0, -du / l];
      tri(top[i], top[j], low[i], m);
      tri(low[i], top[j], low[j], m);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(n, 3));
  return g;
}
export class Beside {
  constructor(track) {
    this.t = track;
    this.k = [0, 0];
    this.turn = [0, 0];
    this.to = [0, 0, 0, 0];
    this.mesh = new T.Group();
    const g = arrow();
    this.arms = [0, 1].map(() => {
      const m = new T.Mesh(
        g,
        new T.ShaderMaterial({
          transparent: true,
          uniforms: { uSun: U.uSun, uK: { value: 0 } },
          vertexShader: `uniform vec3 uSun; varying vec3 vC; void main(){ vec3 n=normalize(mat3(modelMatrix)*normal);
      float l=dot(n,normalize(uSun+vec3(0.,.35,0.))); vC=mix(vec3(.07,.15,.62),vec3(.36,.63,1.),smoothstep(-.25,.95,l)); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
          fragmentShader: 'precision mediump float; uniform float uK; varying vec3 vC; void main(){ gl_FragColor=vec4(vC,uK); }',
        }),
      );
      m.matrixAutoUpdate = false;
      m.frustumCulled = false;
      m.renderOrder = 8.5; // after the shadows on the road, so it stays bright in the shade
      this.mesh.add(m);
      return m;
    });
    this.mesh.visible = false;
  }
  update(race, dt, on) {
    const { k, to, t, turn } = this,
      b = race.me.b,
      o = (this.o ||= {}),
      e = (this.e ||= {}),
      h = (this.h ||= {});
    if (on) beside(race, to);
    else to[0] = to[1] = k[0] = k[1] = 0;
    for (const i of [0, 1]) {
      if (k[i] < 0.03) turn[i] = to[i + 2];
      k[i] += (to[i] - k[i]) * (1 - Math.exp(-dt * (to[i] > k[i] ? 14 : 7)));
      turn[i] += (to[i + 2] - turn[i]) * (1 - Math.exp(-dt * 10));
      this.arms[i].visible = k[i] > 0.02;
    }
    this.mesh.visible = k[0] > 0.02 || k[1] > 0.02;
    if (!this.mesh.visible) return;
    const c = Math.cos(b.psi),
      s = Math.sin(b.psi);
    for (const i of [0, 1]) {
      const m = this.arms[i];
      if (!m.visible) continue;
      const sg = i ? 1 : -1,
        lean = Math.max(0, Math.sin(b.phi) * sg), // out from under a bike that leans this way
        ca = Math.cos(turn[i]),
        sa = Math.sin(turn[i]),
        // the way the arrow points, on the ground
        x = -c * sa - s * sg * ca,
        z = -s * sa + c * sg * ca,
        out = 0.25 + 0.3 * lean;
      // the road slopes, so its height is taken at the arrow's root and one step along and across it
      const rel = (q, r, w) => t.at(b.p.s + AHEAD - sa * r - ca * sg * w, b.p.d + sg * (ca * r + 0.55 * lean) - sa * w, q);
      rel(o, out, 0);
      const along = rel(e, out + 0.5, 0).y - o.y,
        across = rel(h, out, 0.5).y - o.y;
      m.matrix.set(x, 0, -z, o.x, along * 2, 1, across * 2, o.y, z, 0, x, o.z, 0, 0, 0, 1);
      m.material.uniforms.uK.value = Math.min(1, k[i] * 1.6);
    }
  }
}
