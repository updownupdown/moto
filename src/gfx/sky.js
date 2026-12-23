import * as T from '../../vendor/three.min.js';
import { U, LIGHT, OUT, lin, fbm2 } from './common.js';
// the last hour of daylight: low warm sun, long shadows, cooler shade
const dusk = th => ({
  ...th,
  sun: [th.sun[0], 12],
  sunCol: '#ffcb94',
  sunI: 3.7,
  sky: '#9db4e0',
  skyI: 0.92,
  zen: '#3566aa',
  hor: '#efcfa8',
  fogC: '#cfbcac',
  fogS: '#ffb56e',
  cloud: Math.min(0.5, th.cloud),
  fog: th.fog * 1.25,
  dusk: 1,
});
// the first hour: a pale sun from the other side of the sky, with mist lying in the low ground
const dawn = th => ({
  ...th,
  sun: [th.sun[0] + 180, 15],
  sunCol: '#ffdcae',
  sunI: 3.5,
  sky: '#a9c1e6',
  skyI: 0.95,
  zen: '#3b7ac8',
  hor: '#e4e4da',
  fogC: '#dad9d3',
  fogS: '#ffdfb0',
  cloud: Math.min(0.34, th.cloud),
  fog: th.fog * 1.2,
  dawn: 1,
});
// a race under floodlights: masts light the road, and everything beyond them is dark
const shade = (h, k) =>
  '#' +
  [1, 3, 5]
    .map(i =>
      Math.round(parseInt(h.slice(i, i + 2), 16) * k)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');
export const night = th =>
  th.night
    ? th
    : {
        ...th,
        night: 1,
        sun: [140, 62],
        sunCol: '#f4f6ff',
        sunI: 2.3,
        sky: '#4f5b78',
        skyI: 0.5,
        gnd: '#3c3b38',
        zen: '#03050c',
        hor: '#141a2a',
        fogC: '#121826',
        fogS: '#182032',
        fog: Math.min(th.fog, 0.0009),
        cloud: Math.min(0.32, th.cloud),
        hills: th.hills.map(([c, ...r]) => [shade(c, 0.17), ...r]),
        exp: 0.98,
      };
export function applyTheme(th0, hour, track) {
  const th = th0.night ? th0 : hour === 'late' ? dusk(th0) : hour === 'dawn' ? dawn(th0) : th0;
  if (th.dawn && track) {
    let lo = 1e9,
      hi = -1e9;
    for (const y of track.y) {
      lo = Math.min(lo, y);
      hi = Math.max(hi, y);
    }
    const r = hi - lo;
    U.uMist.value.set(0.005, lo + r * 0.3 + 1, 1 / Math.max(5, Math.min(20, r * 0.36)));
  } else U.uMist.value.set(0, 0, 1);
  if (th.dusk) U.uTint.value.set(1, 0.84, 0.76);
  else if (th.dawn) U.uTint.value.set(1, 0.95, 0.89);
  else U.uTint.value.set(1, 1, 1);
  const a = (th.sun[0] * Math.PI) / 180,
    e = (th.sun[1] * (th.night || th.dusk || th.dawn ? 1 : 0.8) * Math.PI) / 180; // by day, a sun low enough to light up the road ahead
  U.uSun.value.set(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e));
  const s = (k, h, m = 1) => U[k].value.copy(lin(h)).multiplyScalar(m);
  s('uSunCol', th.sunCol, th.sunI);
  s('uSky', th.sky, th.skyI);
  s('uGnd', th.gnd, 0.42 * th.skyI);
  s('uZen', th.zen, 1.0);
  s('uHor', th.hor, 1.0);
  s('uFogCol', th.fogC, 1);
  s('uFogSun', th.fogS, 1.12);
  U.uFogD.value = th.fog;
  U.uCloud.value = th.cloud;
  U.uNight.value = th.night ? 1 : 0;
}
// Far hills. With relief on, gullies run down from the crest, lit on the side the sun is on, with woods low down and bare ground above.
const ridgeMat = (relief = false) =>
  new T.ShaderMaterial({
    uniforms: U,
    side: T.DoubleSide,
    depthWrite: false,
    vertexColors: true,
    vertexShader: `${relief ? 'attribute vec4 aM; varying vec4 vM;' : ''} varying vec3 vC,vD; void main(){ ${relief ? 'vM=aM;' : ''} vC=color; vD=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*(position-vec3(0.,cameraPosition.y*.9,0.)),1.); gl_Position=p.xyww; }`,
    fragmentShader: `precision highp float; ${LIGHT} uniform vec3 uTint; uniform sampler2D uNoi; ${relief ? 'varying vec4 vM;' : ''} varying vec3 vC,vD; void main(){ float s=pow(max(dot(normalize(vD),uSun),0.),4.); vec3 k=vC; ${
      relief
        ? `{ // vM: metres along the ridge, height, height of the crest here, how much shows through the haze
        float dn=(vM.z-vM.y)/vM.w; vec2 q=vec2(vM.x+dn*.0,vM.y/vM.w*.55); float bend=texture2D(uNoi,q*vec2(.55,.5)).r-.5;
        vec2 g=vec2(q.x*1.5+bend*.13,q.y*1.05+bend*.10), e=vec2(.012,0.); float a=texture2D(uNoi,g).r, b=texture2D(uNoi,g+e).r, a2=texture2D(uNoi,g*2.7).r, b2=texture2D(uNoi,g*2.7+e).r;
        vec3 o=normalize(vec3(vD.x,0.,vD.z)); float side=dot(uSun,vec3(-o.z,0.,o.x)); float rel=((a-b)*5.5+(a2-b2)*2.2)*(side*1.3+.35);
        float wood=smoothstep(.42,.6,texture2D(uNoi,vec2(q.x*2.3,q.y*3.1)).g+.35*(.5-vM.y/max(vM.z,1.)));
        k*=1.+clamp(rel*clamp(vM.w/420.,.3,1.),-.38,.36*clamp(vM.w/420.,.3,1.))*VIS-.13*wood*VIS; }`.replaceAll(
            'VIS',
            'smoothstep(0.,.35,vM.y/max(vM.z,1.))',
          )
        : ''
    } vec3 c=mix(k*uTint,uFogSun,s*.45); c=mix(c,uFogCol*.62,uRain*.7); if(uMist.x>0.) c=mix(c,uFogCol,.85*mist(normalize(vD),2600.)); gl_FragColor=vec4(c,1.); ${OUT} }`,
  });
export function buildSky(th, relief = true) {
  const g = new T.Group(),
    geo = new T.BufferGeometry(),
    P = [],
    I = [],
    A = 40,
    B = 16;
  for (let j = 0; j <= B; j++)
    for (let i = 0; i <= A; i++) {
      const y = -0.12 + 1.12 * Math.pow(j / B, 1.5),
        r = Math.sqrt(Math.max(0, 1 - Math.min(1, y * y))),
        a = (i / A) * 6.28319;
      P.push(Math.cos(a) * r, y, Math.sin(a) * r);
    }
  for (let j = 0; j < B; j++)
    for (let i = 0; i < A; i++) {
      const p = j * (A + 1) + i,
        q = p + A + 1;
      I.push(p, p + 1, q, p + 1, q + 1, q);
    }
  geo.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  geo.setIndex(I);
  const m = new T.Mesh(
    geo,
    new T.ShaderMaterial({
      uniforms: U,
      side: T.DoubleSide,
      depthWrite: false,
      vertexShader: `varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position*100.,1.); gl_Position=p.xyww; }`,
      fragmentShader: /* glsl */ `precision highp float; ${LIGHT} uniform sampler2D uNoi; uniform float uCloud; uniform vec3 uTint; varying vec3 vD;
void main(){ vec3 d=normalize(vD); float h=max(d.y,0.); float away=(1.-uTint.z)*4.*(.5-.5*dot(normalize(d.xz+1e-4),normalize(uSun.xz))); vec3 c=mix(mix(uHor,uHor*vec3(.66,.80,1.12),away),uZen,pow(h,.52)); float sd=max(dot(d,uSun),0.); c=mix(c,uFogCol,exp(-h*16.)*.8);
  if(uNight<.5){ c+=uFogSun*(pow(sd,9.)*.20+pow(sd,90.)*.35)*(1.-uCloud*.5); }
  vec2 uv=d.xz/(d.y+.16); vec4 n1=texture2D(uNoi,uv*.075+uTime*.00035), n2=texture2D(uNoi,uv*.21-uTime*.0005), n3=texture2D(uNoi,uv*.55+.2);
  float den=n1.r*.62+n2.g*.28+n3.g*.10; float cl=smoothstep(1.-uCloud*.92-.12,1.-uCloud*.92+.20,den+.12)*smoothstep(.015,.16,d.y);
  float th=smoothstep(.45,.95,den); vec3 lit=uNight>.5?uHor*1.6:mix(uSunCol*.30+uSky*.45,uSky*.55+uFogCol*.18,th*.8)+uSunCol*pow(sd,5.)*.12;
  lit*=mix(1.,.70+.52*smoothstep(.25,.75,n1.g*.55+n2.r*.45)-.10*n3.r,smoothstep(.35,.8,uCloud)); // heavy cloud has bellies and bright gaps
  c=mix(c,lit,cl*.86); if(uNight<.5) c+=uSunCol*smoothstep(.99972,.99994,sd)*6.*(1.-cl*.96)+uFogSun*(1.-uTint.z)*(pow(sd,900.)*2.2+pow(sd,20.)*.24)*(1.-cl*.6);
  else { vec3 g=d*190.; vec3 id=floor(g); float h3=fract(sin(dot(id,vec3(12.9,78.2,37.7)))*43758.5); float r=length(fract(g)-.5); c+=vec3(.75,.85,1.)*step(.9962,h3)*(1.-smoothstep(.0,.34,r))*.8*smoothstep(.12,.6,d.y)*(1.-cl); c+=vec3(.10,.085,.07)*exp(-h*7.); }
  if(uMist.x>0.) c=mix(c,mix(uFogCol,uFogSun,pow(sd,6.)*.6),.6*mist(d,1500.));
  c=mix(c,vec3(dot(c,vec3(.33)))*.62,uRain*.75);
  gl_FragColor=vec4(c,1.); ${OUT} }`,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = 50;
  g.add(m);
  if (!th.night) {
    // glare: light from the sun spills over whatever stands in front of it
    const m = new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        uniforms: U,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: 5, // like light on film: it brightens without burning out to yellow
        blendSrc: 201,
        blendDst: 203,
        vertexShader: `uniform vec3 uSun; varying vec2 v; void main(){ v=position.xy; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*uSun*100.,1.); p.xyz/=max(p.w,1e-3); float a=projectionMatrix[1][1]/projectionMatrix[0][0]; gl_Position=p.w>0.?vec4(p.xy+position.xy*vec2(1./a,1.)*.95,0.,1.):vec4(9.,9.,9.,1.); }`,
        fragmentShader: `precision highp float; ${LIGHT} uniform vec3 uTint; uniform float uCloud; varying vec2 v; void main(){ float r=length(v); if(r>1.) discard; float k=(1.-r)*(1.-r); gl_FragColor=vec4(uFogSun*(k*.20+k*k*k*k*.62)*(.35+2.6*(1.-uTint.z))*(1.-uRain)*(1.-uCloud*.5),1.); 
#include <colorspace_fragment>
}`,
      }),
    );
    m.frustumCulled = false;
    m.renderOrder = 95;
    g.add(m);
  }
  if (th.night && (th.city || !th.hills.length)) {
    // a lit city on the horizon
    const p = [],
      u = [],
      ix = [];
    let sd = 7;
    const rn = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 74; i++) {
      const c = 5.35 + (rn() + rn() + rn() - 1.5) * 0.62,
        w = 0.006 + rn() * 0.013,
        h = 60 + rn() * rn() * 430 * Math.exp(-((c - 5.35) ** 2) * 5),
        R = 5200 + i,
        k = p.length / 3;
      for (const [a, y] of [
        [c - w, -60],
        [c + w, -60],
        [c + w, h],
        [c - w, h],
      ])
        p.push(Math.cos(a) * R, y, Math.sin(a) * R);
      const nx = Math.max(3, Math.round(w * 900)),
        ny = Math.max(4, Math.round(h / 13));
      u.push(i * 40, 0, i * 40 + nx, 0, i * 40 + nx, ny, i * 40, ny);
      ix.push(k, k + 1, k + 2, k, k + 2, k + 3);
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(u, 2));
    geo.setIndex(ix);
    const m = new T.Mesh(
      geo,
      new T.ShaderMaterial({
        uniforms: U,
        side: T.DoubleSide,
        depthWrite: false,
        vertexShader:
          'varying vec2 v; varying float y; void main(){ v=uv; y=position.y; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*(position-vec3(0.,cameraPosition.y*.9,0.)),1.); gl_Position=p.xyww; }',
        fragmentShader: `precision highp float; ${LIGHT} varying vec2 v; varying float y; void main(){ vec2 c=floor(v); float h=fract(sin(dot(c,vec2(12.98,78.23)))*43758.54), b=fract(sin(floor(v.x/40.)*91.7)*4375.8); vec2 f=abs(fract(v)-.5); float fw=fwidth(v.y); float w=mix(step(.45,h)*step(f.x,.32)*step(f.y,.30),.16,clamp(fw*1.4-.3,0.,1.)); vec3 k=mix(vec3(1.,.78,.45),vec3(.65,.82,1.),step(.6,b)); gl_FragColor=vec4(vec3(.012,.016,.028)+k*w*(.10+.35*b)+uFogCol*.6*exp(-max(y,0.)*.012),1.); ${OUT} }`,
      }),
    );
    m.frustumCulled = false;
    m.renderOrder = 61;
    g.add(m);
  }
  if (th.city && !th.night) {
    // a daytime skyline in the haze: [direction, spread, height, colour]
    const [a0, sp, H, col] = th.city,
      p = [],
      c = [],
      ix = [],
      base = lin(col),
      hz = lin(th.fogC);
    let sd = 11;
    const rn = () => (sd = (sd * 16807) % 2147483647) / 2147483647,
      N = 150;
    for (let i = 0; i < N; i++) {
      const u = (rn() + rn() + rn()) / 1.5 - 1,
        a = a0 + u * sp * 0.5,
        w = 0.0035 + rn() * 0.0085,
        h = 25 + (18 + rn() * rn() * H) * Math.exp(-u * u * 3.2),
        R = 4300,
        k = p.length / 3,
        m = 0.52 + (i / N) * 0.34,
        l = 0.82 + rn() * 0.4;
      for (const [q, y] of [
        [a - w, -160],
        [a + w, -160],
        [a + w, h],
        [a - w, h],
      ]) {
        p.push(Math.cos(q) * R, y, Math.sin(q) * R);
        const r = base
          .clone()
          .multiplyScalar(l * (q > a ? 0.86 : 1.05))
          .lerp(hz, Math.min(0.9, 1.12 - m));
        c.push(r.x, r.y, r.z);
      }
      ix.push(k, k + 1, k + 2, k, k + 2, k + 3);
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(c, 3));
    geo.setIndex(ix);
    const m = new T.Mesh(geo, ridgeMat());
    m.frustumCulled = false;
    m.renderOrder = 62;
    g.add(m);
  }
  // distant ridges
  th.hills.forEach(([col, H, fr, R, snow], k) => {
    const N = 960,
      p = [],
      c = [],
      ix = [],
      M = [],
      base = lin(col),
      hz = lin(th.fogC),
      S = 3;
    const hh = i => {
      const a = (i / N) * 6.28319,
        x = Math.cos(a) * fr * 2 + k * 9,
        y = Math.sin(a) * fr * 2 + k * 5;
      return Math.max(0.03, (fbm2(x + 30, y + 30, 5) - 0.28) * 1.5) * H;
    };
    const H1 = Float32Array.from({ length: N }, (_, i) => hh(i));
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * 6.28319,
        h = H1[i % N],
        dh = H1[(i + 3) % N] - H1[(i + N - 3) % N],
        sl = Math.max(-1, Math.min(1, (dh / H) * 9));
      for (let j = 0; j <= S; j++) {
        const v = j / S;
        p.push(Math.cos(a) * R, h * Math.pow(v, 0.8) - (j ? 0 : 160), Math.sin(a) * R);
        M.push((a * R) / 1000 / Math.max(0.75, H / 260), h * Math.pow(v, 0.8) - (j ? 0 : 160), h, H);
        const l = 0.86 + 0.2 * sl * v,
          f = (1 - v) * 0.36 + 0.24 + k * 0.14;
        let r = base.clone().multiplyScalar(l);
        if (snow && v > 0.6 && h > H * 0.5)
          r.lerp(new T.Vector3(0.8, 0.84, 0.9), (v - 0.6) * 1.6 * Math.min(1, (h / H - 0.5) * 3));
        r.lerp(hz, Math.min(0.8, f));
        c.push(r.x, r.y, r.z);
      }
    }
    for (let i = 0; i < N; i++)
      for (let j = 0; j < S; j++) {
        const a = i * (S + 1) + j,
          b = a + S + 1;
        ix.push(a, a + 1, b, b, a + 1, b + 1);
      }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(c, 3));
    geo.setAttribute('aM', new T.Float32BufferAttribute(M, 4));
    geo.setIndex(ix);
    const m = new T.Mesh(geo, ridgeMat(relief));
    m.frustumCulled = false;
    m.renderOrder = 60 - k;
    g.add(m);
  });
  return g;
}
