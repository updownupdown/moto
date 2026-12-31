import * as T from '../../vendor/three.min.js';
import { U, grade, getGradeMode, calm, LIGHT, OUT, lin, fbm2 } from './common.js';
import * as look from './looks.js';
const mixHex = (a, b, k) =>
  '#' +
  [1, 3, 5]
    .map(i =>
      Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');
// full day: deep blue overhead, dusty light low down
const noon = th => {
  const clear = Math.max(0, Math.min(1, 1.25 - th.cloud * 1.5));
  return {
    ...th,
    zen: mixHex(th.zen, '#154a86', 0.62 * clear + 0.14),
    mid: mixHex(th.zen, '#a3c0d6', 0.5),
    hor: mixHex(th.hor, '#efdcbc', 0.2 + 0.3 * clear),
    fogC: mixHex(th.fogC, '#ddcfb6', 0.12 + 0.2 * clear),
  };
};
// the last hour of daylight: low warm sun, long shadows, cooler shade
const dusk = th => ({
  ...th,
  sun: [th.sun[0], 11],
  sunCol: '#ffbe80',
  sunI: 3.9,
  sky: '#93a6d8',
  skyI: 0.9,
  zen: '#1d4a80',
  mid: '#b48f92',
  hor: '#ffc083',
  fogC: '#d0a68c',
  fogS: '#ff9d4e',
  cloud: Math.min(0.5, th.cloud),
  fog: th.fog * 1.25,
  dusk: 1,
});
// the first hour: a pale sun from the other side of the sky, with mist lying in the low ground
const dawn = th => ({
  ...th,
  sun: [th.sun[0] + 180, 14],
  sunCol: '#ffd6a2',
  sunI: 3.5,
  sky: '#a9c1e6',
  skyI: 0.95,
  zen: '#2e69b4',
  mid: '#a9bcd8',
  hor: '#ffe2bd',
  fogC: '#dfd3c6',
  fogS: '#ffd69c',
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
        zen: '#050a1a',
        mid: '#0b1430',
        hor: '#141a2a',
        fogC: '#121826',
        fogS: '#182032',
        fog: Math.min(th.fog, 0.0009),
        cloud: Math.min(0.32, th.cloud),
        hills: th.hills.map(([c, ...r]) => [shade(c, 0.17), ...r]),
        exp: 0.98,
        ...th.dark, // what a circuit built for the night brings itself
      };
export const dress = (th, hour) =>
  look.restyle(th.night ? { mid: '#0a1128', ...th } : hour === 'late' ? dusk(th) : hour === 'dawn' ? dawn(th) : noon(th));
export function applyTheme(th0, hour, track) {
  const th = dress(th0, hour);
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
  s('uMid', th.mid || '#6f9cd0', 1.0);
  s('uHor', th.hor, 1.0);
  s('uFogCol', th.fogC, 1);
  s('uFogSun', th.fogS, 1.12);
  U.uFogD.value = th.fog;
  U.uCloud.value = th.cloud;
  {
    const a = 3.6 + ((th.sun[0] * 7) % 5) * 0.2,
      e = 0.42;
    U.uMoon.value.set(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e));
  }
  const mode = getGradeMode();
  if (!th.night && (mode === 'film' || (mode === 'auto' && hour === 'late'))) {
    U.uSunCol.value.multiply({ x: 1.03, y: 1.0, z: 0.94 });
    U.uZen.value.multiply({ x: 0.9, y: 0.96, z: 1.06 });
    U.uFogSun.value.multiply({ x: 1.04, y: 0.99, z: 0.91 });
  }
  U.uNight.value = th.night ? 1 : 0;
  calm();
  grade(U.uRain.value, U.uNight.value, th.night ? 'night' : hour || 'day');
}
// Far hills, and a city's skyline by day
// They stand just in front of the sky and are drawn before it, nearest first, so that no pixel is worked out twice. `n`: how far in front
const far = n => ({ ...U, uAhead: { value: 1 - n * 1e-5 } });
const ridgeMat = n =>
  new T.ShaderMaterial({
    uniforms: far(n),
    side: T.DoubleSide,
    vertexColors: true,
    vertexShader:
      'uniform float uAhead; varying vec3 vC,vD; void main(){ vC=color; vD=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*(position-vec3(0.,cameraPosition.y*.9,0.)),1.); gl_Position=vec4(p.xy,p.w*uAhead,p.w); }',
    fragmentShader: `precision highp float; ${LIGHT} uniform vec3 uTint; varying vec3 vC,vD; void main(){ vec3 d=normalize(vD); float s=max(dot(d,uSun),0.), s4=s*s; s4*=s4; float peak=smoothstep(.02,.18,d.y); vec3 c=mix(vC*uTint,uFogCol,(1.-peak)*.24*(1.-uNight*.5)); c=mix(c,uFogSun,s4*(.38+.24*peak)*(1.-uNight*.85)); c=mix(c,uFogCol*vec3(.50,.56,.56),uRain*.85); if(uMist.x>0.) c=mix(c,uFogCol,.85*mist(d,2600.)); gl_FragColor=vec4(c,1.); ${OUT} }`,
  });
export function buildSky(th) {
  const g = new T.Group(),
    geo = new T.BufferGeometry(),
    P = [],
    I = [],
    W = [], // where in the picture of the clouds each corner lies
    A = 48,
    B = 22;
  for (let j = 0; j <= B; j++)
    for (let i = 0; i <= A; i++) {
      const y = -0.12 + 1.12 * Math.pow(j / B, 1.5),
        r = Math.sqrt(Math.max(0, 1 - Math.min(1, y * y))),
        a = (i / A) * 6.28319;
      P.push(Math.cos(a) * r, y, Math.sin(a) * r);
      W.push(i / A + 0.5, Math.max(0, y) ** (1 / 1.4));
    }
  for (let j = 0; j < B; j++)
    for (let i = 0; i < A; i++) {
      const p = j * (A + 1) + i,
        q = p + A + 1;
      I.push(p, p + 1, q, p + 1, q + 1, q);
    }
  geo.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(W, 2));
  geo.setIndex(I);
  const m = new T.Mesh(
    geo,
    new T.ShaderMaterial({
      uniforms: U,
      side: T.DoubleSide,
      depthWrite: false,
      vertexShader: look.skyAt,
      fragmentShader: look.sky,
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
        uniforms: far(5),
        side: T.DoubleSide,
        vertexShader:
          'uniform float uAhead; varying vec2 v; varying float y; void main(){ v=uv; y=position.y; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*(position-vec3(0.,cameraPosition.y*.9,0.)),1.); gl_Position=vec4(p.xy,p.w*uAhead,p.w); }',
        fragmentShader: `precision highp float; ${LIGHT} varying vec2 v; varying float y; void main(){ vec2 c=floor(v); float h=fract(sin(dot(c,vec2(12.98,78.23)))*43758.54), b=fract(sin(floor(v.x/40.)*91.7)*4375.8); vec2 f=abs(fract(v)-.5); float fw=fwidth(v.y); float w=mix(step(.45,h)*step(f.x,.32)*step(f.y,.30),.16,clamp(fw*1.4-.3,0.,1.)); vec3 k=mix(vec3(1.,.78,.45),vec3(.65,.82,1.),step(.6,b)); gl_FragColor=vec4(vec3(.012,.016,.028)+k*w*(.10+.35*b)+uFogCol*.6*exp(-max(y,0.)*.012),1.); ${OUT} }`,
      }),
    );
    m.frustumCulled = false;
    m.renderOrder = 46;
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
    const m = new T.Mesh(geo, ridgeMat(5));
    m.frustumCulled = false;
    m.renderOrder = 46;
    g.add(m);
  }
  // distant ridges
  th.hills.forEach(([col, H, fr, R, snow], k) => {
    const N = 960,
      p = [],
      c = [],
      ix = [],
      base = lin(col),
      hz = lin(th.fogC),
      S = 3;
    const lumps = Array.from({ length: 26 }, (_, i) => {
      const q = Math.abs(Math.sin(i * 78.2 + k * 31 + th.sun[0]) * 43.7585);
      return [(i + (q % 1) * 0.9) * (6.28319 / 26), 0.035 + 0.11 * ((q * 7) % 1), 0.3 + 0.7 * ((q * 13) % 1)];
    });
    const hh = i => {
      const a = (i / N) * 6.28319,
        x = Math.cos(a) * fr * 2 + k * 9,
        y = Math.sin(a) * fr * 2 + k * 5;
      const n = fbm2(x + 30, y + 30, 5);
      // the shape of the country: sharp peaks, flat-topped hills, or domes of rock
      if (th.ridge === 'peaks')
        return (
          (0.1 +
            0.95 * (1 - Math.min(1, Math.abs(fbm2(x * 0.8 + 9, y * 0.8 + 4, 2) - 0.5) * 4)) * (0.35 + n) +
            0.26 * (0.5 - Math.abs(fbm2(x * 2.6, y * 2.6 + 5, 3) - 0.5) * 3.4)) *
          H
        );
      if (th.ridge === 'tables') {
        const f = q => Math.max(0, Math.min(1, (n - q) * 22));
        return (0.06 + 0.35 * f(0.42) + 0.42 * f(0.52) + 0.12 * n) * H;
      }
      if (th.ridge === 'domes') {
        let h = 0.05 + 0.25 * n;
        for (const [c, w, t] of lumps) {
          const d = (((a - c + 9.42478) % 6.28319) - 3.14159) / w;
          if (Math.abs(d) < 1) h = Math.max(h, t * Math.pow(1 - d * d, 0.55));
        }
        return h * H;
      }
      return Math.max(0.03, (n - 0.28) * 1.5) * H;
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
    geo.setIndex(ix);
    const m = new T.Mesh(geo, ridgeMat(4 - k));
    m.frustumCulled = false;
    m.renderOrder = 47 + k;
    g.add(m);
  });
  return g;
}
