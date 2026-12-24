import * as T from '../../vendor/three.min.js';
import { U, LIGHT, PICTURE, OUT, lin, fbm2 } from './common.js';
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
    fragmentShader: `precision highp float; ${LIGHT} uniform vec3 uTint; uniform sampler2D uNoi; ${relief ? 'varying vec4 vM;' : ''} varying vec3 vC,vD; float spur(vec2 p){ return 1.-abs(clamp((texture2D(uNoi,p).r-.5)*1.7,-.5,.5)*2.); } void main(){ float s=pow(max(dot(normalize(vD),uSun),0.),4.); vec3 k=vC; ${
      relief
        ? `{ // vM: metres along the ridge, height, height of the crest here, how much shows through the haze
        // spurs run down from the crest and split as they go; between them lie gullies that the sun reaches late
        float dn=(vM.z-vM.y)/vM.w; vec2 q=vec2(vM.x,vM.y/vM.w*.55); float bend=texture2D(uNoi,vec2(vM.x*.5,dn*.30)).r-.5;
        vec2 g=vec2(vM.x*.72+bend*.09*dn+bend*.04,dn*.25), e=vec2(.006,0.);
        float h=spur(g)*.64+spur(g*2.3+.31)*.27+spur(g*5.3+.67)*.09, h2=spur(g+e)*.64+spur((g+e)*2.3+.31)*.27+spur((g+e)*5.3+.67)*.09;
        vec3 o=normalize(vec3(vD.x,0.,vD.z)); float side=dot(uSun,vec3(-o.z,0.,o.x)), rel=(h-h2)*9.*(side*1.5+(side<0.?-.35:.35)); rel=rel/(1.+abs(rel));
        float wood=smoothstep(.40,.62,texture2D(uNoi,vec2(q.x*2.3,q.y*3.1)).g+.35*(.5-vM.y/max(vM.z,1.))), far=clamp(vM.w/420.,.5,1.);
        vec3 lit=k*(1.+.40*rel*far)*mix(.80,1.06,smoothstep(.15,.85,h)); lit=mix(lit,lit*vec3(1.10,1.03,.88),max(rel,0.)*.8); lit=mix(lit,lit*vec3(.80,.88,.98),max(-rel,0.)*.7);
        k=mix(k,lit*(1.-.16*wood),VIS); }`.replaceAll('VIS', 'smoothstep(-.05,.42,vM.y/max(vM.z,1.))')
        : ''
    } vec3 c=mix(k*uTint,uFogSun,s*.45); c=mix(c,uFogCol*.62,uRain*.7); if(uMist.x>0.) c=mix(c,uFogCol,.85*mist(normalize(vD),2600.)); gl_FragColor=vec4(c,1.); ${OUT} }`,
  });
// what kind of clouds stand over a place. Towers: [km east, km south, how wide, how tall]
export function cloudscape(th, id, storm) {
  let sd = [...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 2147483647, 7);
  const rn = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 5; i++) rn();
  const s0 = Math.atan2(U.uSun.value.z, U.uSun.value.x),
    c = th.cloud,
    at = (a, r, w, h) => [Math.cos(a) * r, Math.sin(a) * r, w, h],
    side = rn() < 0.5 ? -1 : 1;
  return {
    seed: rn(),
    cover: storm ? 1.02 : th.night ? c * 0.5 - 0.05 : -0.02 + c * 0.95,
    tall: storm ? 2.2 : 1.1 + c * 2.4,
    high: storm ? 0 : 0.95 - c * 0.7,
    thick: storm ? 1.25 : 1,
    towers: [
      at(s0 + side * (0.62 + rn() * 0.3), 27 + rn() * 8, 5.5 + rn() * 2, storm ? 5 : 7 + rn() * 2.5), // beside the sun, rimmed with light
      at(s0 + 3.14 + (rn() - 0.5) * 1.3, 25 + rn() * 8, 7 + rn() * 2, storm ? 6 : 8.5 + rn() * 2.5), // facing it, lit all over
      at(s0 - side * (1.5 + rn() * 0.6), 34 + rn() * 9, 5 + rn() * 2.5, storm ? 5 : 6 + rn() * 3),
    ],
  };
}
export function buildSky(th, relief = true) {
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
      vertexShader: `varying vec3 vD; varying vec2 vU; void main(){ vD=position; vU=uv; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position*100.,1.); gl_Position=p.xyww; }`,
      fragmentShader: !look.real
        ? look.sky
        : /* glsl */ `precision highp float; ${LIGHT} ${PICTURE} uniform sampler2D uNoi; uniform float uCloud; uniform vec3 uTint,uMoon; varying vec3 vD; varying vec2 vU;
void main(){ vec3 d=normalize(vD); float h=max(d.y,0.), sd=max(dot(d,uSun),0.), low=(1.-smoothstep(.16,.36,uSun.y))*(1.-uNight);
  vec2 f=normalize(d.xz+1e-4); float toward=.5+.5*dot(f,normalize(uSun.xz+1e-4));
  vec3 c=mix(mix(uHor,uMid,smoothstep(0.,.26,h)),uZen,smoothstep(.10,.82,h));
  c=mix(c,c*vec3(.72,.80,1.02),low*(1.-toward)*.75*(1.-h)); // the side the light has left turns cool
  c+=vec3(.20,.07,.10)*low*(1.-toward)*smoothstep(.02,.12,h)*(1.-smoothstep(.12,.34,h))*(1.-uRain); // and the shadow of the earth has a rosy edge
  c=mix(c,uFogCol,exp(-h*17.)*.75);
  // the clouds, from the picture made for this place
  vec4 k=pictureAt(vU);
  #ifdef PLAIN
  { vec2 q=d.xz/(d.y+.16); float n=texture2D(uNoi,q*.075).r*.62+texture2D(uNoi,q*.21).g*.38; k=vec4(.8,.8,1.,smoothstep(1.-uCloud*.92-.12,1.-uCloud*.92+.20,n+.12)*smoothstep(.015,.16,d.y)*.86); }
  #endif
  float shaft=mix(1.,.30+.95*k.b,exp(-h*2.2));
  if(uNight<.5){ float g=1.-uRain*.92;
    c+=uFogSun*g*shaft*((pow(sd,7.)*.17+pow(sd,60.)*.40)+low*(pow(toward,3.)*.28*exp(-h*5.)+pow(sd,18.)*.26));
    c+=uSunCol*g*smoothstep(.99972,.99994,sd)*6.*(1.-k.a)*(1.-k.a); }
  else { vec3 e=vec3(d.x,abs(d.y),d.z)*190., id=floor(e); float q=fract(sin(dot(id,vec3(12.9,78.2,37.7)))*43758.5), r=length(fract(e)-.5), clear=smoothstep(.06,.45,d.y)*(1.-uRain);
    c+=mix(vec3(.62,.78,1.),vec3(1.,.86,.66),fract(q*917.))*step(.990,q)*(1.-smoothstep(.0,.34,r))*(.5+1.8*pow(fract(q*331.),5.))*clear;
    float bd=dot(d,vec3(.52,.42,-.744)), mw=exp(-bd*bd*13.); vec2 w=vec2(dot(d,vec3(.82,0.,.572)),bd); float n=texture2D(uNoi,w*.55).r*.6+texture2D(uNoi,w*1.7+.3).g*.4; // the milky way, with dust across it
    c+=vec3(.075,.085,.125)*mw*(.25+1.7*n*n)*(1.-.75*smoothstep(.50,.66,texture2D(uNoi,w*vec2(.8,1.9)+.6).r)*exp(-bd*bd*60.))*clear;
    float md=dot(d,uMoon); c+=(vec3(.86,.9,1.)*(smoothstep(.99990,.99994,md)*(1.1+.5*(texture2D(uNoi,(d.xy-uMoon.xy)*9.).r-.5))+pow(max(md,0.),1400.)*.30+pow(max(md,0.),60.)*.045))*(1.-uRain)*(1.-k.a*.9);
    c+=vec3(.075,.054,.040)*exp(-h*8.); }
  k.a*=1.-uRain*.85*exp(-h*11.); // rain hides the far end of the storm
  if(k.a>.003){ vec3 warm=mix(vec3(1.),vec3(1.06,.70,.47),low*(1.-smoothstep(.05,.62,h))*(.45+.55*toward));
    vec3 l=uNight>.5?vec3(.115,.13,.175)*k.r+(uMid*1.1+vec3(.020,.018,.018))*k.g+vec3(.10,.074,.052)*exp(-h*7.)*k.g:uSunCol*warm*k.r*mix(.60,.56,low)+(uSky*mix(.60,.40,low)+uMid*.12+uFogSun*low*.07)*k.g; l=mix(l,vec3(dot(l,vec3(.3,.5,.2)))*vec3(1.02,1.03,1.06)*1.6,uRain*.7*(1.-uNight));
    c=mix(c,l,k.a); }
  if(uMist.x>0.) c=mix(c,mix(uFogCol,uFogSun,pow(sd,6.)*.6),.6*mist(d,1500.));
  gl_FragColor=vec4(c,1.); ${OUT} }`,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = 50;
  g.add(m);
  if (!th.night && (look.real || look.dust)) {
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
