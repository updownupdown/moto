// Real blades of grass along the edge of the track, close to the rider only: they break the hard line where the tarmac ends
// and give the eye something to measure speed by. One instanced draw; tufts are laid ahead and picked up behind as you go.
import * as T from '../../vendor/three.min.js';
import { U, LIGHT, DRIFT, OUT, lin, rng } from './common.js';
import { shadeAt } from './props.js';
const CELL = 0.17,
  BACK = 14,
  AHEAD = 62;
const hash = (a, b) => {
  const h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return h - Math.floor(h);
};
export class Grass {
  constructor(track, theme) {
    this.t = track;
    this.K = Math.ceil((BACK + AHEAD) / CELL);
    this.at = new Int32Array(this.K).fill(-1e9); // which cell of the track each slot holds
    const n = this.K * 2,
      r = rng(7),
      p = [],
      f = [],
      g = new T.InstancedBufferGeometry();
    // a tuft: thin blades, each one triangle, leaning every way
    for (let i = 0; i < 34; i++) {
      const a = r() * 6.283,
        q = Math.sqrt(r()) * 0.42,
        x = Math.cos(a) * q,
        z = Math.sin(a) * q,
        b = r() * 6.283,
        w = 0.004 + r() * 0.0045,
        h = 0.03 + r() * 0.055,
        l = h * (0.25 + r() * 0.7),
        c = r() * 6.283;
      f.push(-Math.cos(b), -Math.sin(b), Math.cos(b), Math.sin(b), 0, 0);
      p.push(
        x - Math.cos(b) * w,
        0,
        z - Math.sin(b) * w,
        x + Math.cos(b) * w,
        0,
        z + Math.sin(b) * w,
        x + Math.cos(c) * l,
        h,
        z + Math.sin(c) * l,
      );
    }
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.setAttribute('aS', new T.Float32BufferAttribute(f, 2));
    this.p = new Float32Array(n * 4);
    this.a = new T.InstancedBufferAttribute(this.p, 4).setUsage(T.DynamicDrawUsage);
    g.setAttribute('aT', this.a);
    g.instanceCount = n;
    this.me = { value: new T.Vector3() };
    this.mesh = new T.Mesh(
      g,
      new T.ShaderMaterial({
        side: T.DoubleSide,
        uniforms: { ...U, uG1: { value: lin(theme.grass[0]) }, uG2: { value: lin(theme.grass[1]) }, uMe: this.me },
        // aT: where the tuft stands, then its size in whole thousandths plus how much shade it is in
        vertexShader: /* glsl */ `precision highp float; attribute vec4 aT; uniform sampler2D uNoi; uniform vec3 uMe; uniform float uTime,uCloud,uNight,uRain,uMove; varying float vCl; ${DRIFT}
 varying vec3 vW,vC; varying float vSh; uniform vec3 uG1,uG2; attribute vec2 aS;
void main(){
  float size=floor(aT.w)*.001, sh=fract(aT.w); vec3 o=aT.xyz; float D=distance(o,cameraPosition);
  size*=(1.-smoothstep(34.,58.,D))*(1.-.6*smoothstep(18.,60.,uMove)*(1.-smoothstep(5.,16.,D))); // close by, speed smears the blades into the turf
  float an=fract(o.x*3.7+o.z*5.3)*6.283, c=cos(an), s=sin(an); vec3 q=position*size; q.xz+=aS*D*.0007*step(.01,size); // far blades stay about a pixel wide, or they would shimmer
  q.xz=mat2(c,-s,s,c)*q.xz;
  float up=position.y*8.;
  q.x+=up*up*size*.02*sin(uTime*2.6+o.x*.6+o.z*.4);
  vec2 aw=o.xz-uMe.xz; float l=length(aw); q.xz+=aw/max(l,.1)*up*.07*size*(1.-smoothstep(.6,2.4,l)); q.y*=1.-.45*(1.-smoothstep(.5,2.,l));
  vW=o+q; vec4 mac=textureLod(uNoi,o.xz*.011,0.), m2=textureLod(uNoi,o.xz*.0023+.4,1.);
  float gm=clamp(mac.r*.75+m2.g*.85-.3,0.,1.); vC=mix(uG1,uG2,clamp(gm+(fract(an*7.)-.5)*.3,0.,1.))*mix(.80,1.20,clamp(up,0.,1.)); // dark at the root, like the turf it grows out of
  vCl=drift(o.xz); vSh=sh; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);
}`,
        fragmentShader: /* glsl */ `precision highp float; ${LIGHT} varying vec3 vW,vC; varying float vSh,vCl;
void main(){ vec3 t=vW-cameraPosition; float D=length(t); t/=D; float L=lamps(vW), nl=lit(vec3(0.,1.,0.),L)*vCl; vec3 c=vC*(1.-.05*uWet)*(uSunCol*nl*(1.+1.1*pow(max(dot(t,uSun),0.),3.))+ambient(vec3(0.,1.,0.))*dim(L))*(1.-.66*vSh*(1.-.85*uRain)); if(uWet>.01) c=mix(c,skyRefl(vec3(t.x,abs(t.y)+.02,t.z))*.8,(.09+.85*pow(max(1.+t.y,0.),5.))*uWet*.21); gl_FragColor=vec4(haze(c,t,D),1.); ${OUT} }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6; // after the shadows on the ground, as each tuft knows its own shade
    this.o = {};
  }
  // s: how far round the lap the rider is
  update(s, x, y, z) {
    this.me.value.set(x, y, z);
    const { K, at, p, t, o } = this,
      k0 = Math.floor((s - BACK) / CELL);
    let lo = 1e9,
      hi = -1;
    for (let q = 0; q < K; q++) {
      const k = k0 + q,
        j = ((k % K) + K) % K;
      if (at[j] === k) continue;
      at[j] = k;
      for (let e = 0; e < 2; e++) {
        const sd = e ? 1 : -1,
          h = hash(k, e),
          sq = t.wrap((k + hash(k, e + 5)) * CELL);
        let d = t.hw + (t.surfaceAt(sq, sd * (t.hw + 0.9)) === 1 ? 1.75 : 1.1) + h * h * 3.4; // thickest along the edge
        if (t.surfaceAt(sq, sd * d) !== 3) d = t.hw + 3.6 + h * 2;
        const i = (j * 2 + e) * 4;
        if (t.surfaceAt(sq, sd * d) !== 3) p[i + 3] = 0;
        else {
          t.at(sq, sd * d, o);
          o.i = Math.floor(sq / t.ds) % t.n;
          p[i] = o.x;
          p[i + 1] = o.y - 0.012;
          p[i + 2] = o.z;
          p[i + 3] =
            Math.floor((0.62 + hash(k, e + 9) * 0.7) * 1000) +
            Math.min(0.98, Math.max(0, Math.max(shadeAt(t, o, t.hard), shadeAt(t, o) * 0.3)));
        }
      }
      lo = Math.min(lo, j);
      hi = Math.max(hi, j);
    }
    if (hi < 0) return;
    this.a.addUpdateRange(lo * 8, (hi - lo + 1) * 8);
    this.a.needsUpdate = true;
  }
}
