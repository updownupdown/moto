// Shadows of walls, stands, gantries and the pit building: strips laid on the ground, away from the sun. Trees draw their own.
import * as T from '../../vendor/three.min.js';
import { U, LIGHT } from './common.js';
// Darkens whatever is on the ground. Looking towards a low sun, the glint on the road goes too.
export const SHADE = /* glsl */ `
float shade(vec3 t,float D){ float g=pow(max(dot(vec3(t.x,-t.y,t.z),uSun),0.),6.)*(1.-smoothstep(.45,.8,uCloud)); return 1.-(.42+.24*g)*max(0.,1.-1.12*uRain)*(1.-smoothstep(180.,320.,D)); }`;
export const DARKEN = {
  stencilWrite: true,
  stencilFunc: T.EqualStencilFunc,
  stencilRef: 0,
  stencilZPass: T.IncrementStencilOp,
  alphaToCoverage: true,
  blending: 5,
  blendSrc: 200,
  blendDst: 202,
  blendSrcAlpha: 200,
  blendDstAlpha: 201,
};
export class Casts {
  constructor(ground, sun) {
    this.ground = ground;
    const h = Math.hypot(sun.x, sun.z) || 1;
    this.d = [-sun.x / h, -sun.z / h];
    this.run = h / Math.max(0.12, sun.y); // metres of shadow for each metre of height
    this.p = [];
    this.e = [];
    this.i = [];
  }
  // how squarely the shadow falls along a direction
  along(x, z) {
    return this.d[0] * x + this.d[1] * z;
  }
  // A strip: for every pair in `rows` ([x, z] and heights), from the shadow of the low edge to the shadow of the high one.
  strip(rows, n, soft = 1) {
    const b = this.p.length / 3,
      [dx, dz] = this.d;
    for (const [x0, z0, h0, x1, z1, h1] of rows)
      for (let k = 0; k <= n; k++) {
        const u = k / n,
          a0 = Math.min(60, h0 * this.run),
          a1 = Math.min(60, h1 * this.run),
          x = (x0 + dx * a0) * (1 - u) + (x1 + dx * a1) * u,
          z = (z0 + dz * a0) * (1 - u) + (z1 + dz * a1) * u;
        this.p.push(x, this.ground(x, z), z);
        this.e.push(h0 > 0.5 ? Math.min(u, 1 - u) * 2 : 1 - u, soft);
      }
    for (let r = 0; r + 1 < rows.length; r++)
      for (let k = 0; k < n; k++) {
        const q = b + r * (n + 1) + k,
          w = q + n + 1;
        this.i.push(q, q + 1, w + 1, q, w + 1, w);
      }
  }
  mesh() {
    if (!this.i.length) return null;
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
    g.setAttribute('aE', new T.Float32BufferAttribute(this.e, 2));
    g.setIndex(this.i);
    const m = new T.Mesh(
      g,
      new T.ShaderMaterial({
        uniforms: U,
        transparent: false,
        depthWrite: false,
        side: T.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -12,
        ...DARKEN,
        vertexShader: `attribute vec2 aE; varying vec2 vE; varying vec3 vW; void main(){ vE=aE; vW=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
        fragmentShader: `precision highp float; ${LIGHT} uniform float uCloud; ${SHADE} varying vec2 vE; varying vec3 vW;
void main(){ vec3 t=vW-cameraPosition; float D=length(t); t/=D; float k=clamp(vE.x/max(vE.y,fwidth(vE.x)),0.,1.); if(k<.12) discard; gl_FragColor=vec4(vec3(shade(t,D)),k); }`,
      }),
    );
    m.renderOrder = 5;
    m.userData.cast = 1; // heavy rain has no shadows, and needn't pay for them
    m.matrixAutoUpdate = false;
    return m;
  }
}
