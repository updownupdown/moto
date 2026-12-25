// Someone is beside you: two thick blue chevrons on the road by your back wheel, close enough to read as one arrow, pointing at them. From the saddle, where you can't see
// that spot, the HUD shows the same shape at the edge of the screen.
import * as T from '../../vendor/three.min.js';
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
// how close the nearest rival is on each side, 0 to 1: nothing for those you can see in front of you
export function beside(race, out) {
  const m = race.me,
    b = m.b,
    c = Math.cos(b.psi),
    s = Math.sin(b.psi);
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
    const k = clamp((f + 9) / 6, 0, 1) * clamp((1.6 - f) / 1.2, 0, 1) * clamp((4.4 - a) / 2.2, 0.3, 1),
      i = d < 0 ? 0 : 1;
    if (k > out[i]) out[i] = k;
  }
  return out;
}
const AHEAD = 0.1,
  LONG = 0.54, // out from the wheel, and along the road
  WIDE = 0.56;
export class Beside {
  constructor(track) {
    this.t = track;
    this.k = [0, 0];
    this.to = [0, 0];
    this.p = new Float32Array(8 * 3);
    this.a = new Float32Array(8);
    const g = new T.BufferGeometry(),
      q = [];
    for (let i = 0; i < 2; i++) for (let j = 0; j < 4; j++) q.push(j & 1, j & 2 ? 1 : -1);
    this.pa = new T.BufferAttribute(this.p, 3).setUsage(T.DynamicDrawUsage);
    this.aa = new T.BufferAttribute(this.a, 1).setUsage(T.DynamicDrawUsage);
    g.setAttribute('position', this.pa);
    g.setAttribute('aA', this.aa);
    g.setAttribute('aQ', new T.Float32BufferAttribute(q, 2));
    g.setIndex([0, 1, 2, 1, 3, 2, 4, 5, 6, 5, 7, 6]);
    this.mesh = new T.Mesh(
      g,
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -6,
        polygonOffsetUnits: -20,
        vertexShader:
          'attribute vec2 aQ; attribute float aA; varying vec2 q; varying float a; void main(){ q=aQ; a=aA; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
        // pale blue at the edge nearest to you, deeper at the far one, and a fine line between the two
        fragmentShader: `precision highp float; varying vec2 q; varying float a; void main(){ float y=abs(q.y), u=q.x+y*.42, w=fwidth(u)+.004, e=fwidth(q.y)+.01;
      float in1=smoothstep(.40-w,.40+w,u)*(1.-smoothstep(1.-2.*w,1.,u))*(1.-smoothstep(1.-2.*e,1.,y)), gap=1.-smoothstep(.012,.012+w*1.5,abs(u-.70));
      vec3 c=mix(vec3(.47,.70,.95),vec3(.20,.31,.74),smoothstep(-.9,.9,q.y)); gl_FragColor=vec4(c*(1.-.32*gap),a*in1); }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4.5; // the shadows fall on it as on the road
    this.mesh.visible = false;
  }
  update(race, dt, on) {
    const { k, to, p, a, t } = this,
      b = race.me.b,
      o = (this.o ||= {});
    if (on) beside(race, to);
    else to[0] = to[1] = k[0] = k[1] = 0;
    for (const i of [0, 1]) k[i] += (to[i] - k[i]) * (1 - Math.exp(-dt * (to[i] > k[i] ? 14 : 7)));
    this.mesh.visible = k[0] > 0.02 || k[1] > 0.02;
    if (!this.mesh.visible) return;
    for (const i of [0, 1]) {
      const sg = i ? 1 : -1,
        near = 0.25 + 0.85 * Math.max(0, Math.sin(b.phi) * sg); // out from under a bike that leans this way
      for (let j = 0; j < 4; j++) {
        const n = i * 4 + j;
        t.at(b.p.s + AHEAD + (j & 2 ? 0.5 : -0.5) * WIDE, b.p.d + sg * (near + (j & 1) * LONG), o);
        p[n * 3] = o.x;
        p[n * 3 + 1] = o.y + 0.022;
        p[n * 3 + 2] = o.z;
        a[n] = Math.min(1, k[i] * 1.1) * 0.95;
      }
    }
    this.pa.needsUpdate = this.aa.needsUpdate = true;
  }
}
