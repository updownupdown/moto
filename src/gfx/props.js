// Trackside: barriers, tyre walls, fences, boards, stands, pit building, gantries, trees and their shadows.
import * as T from '../../vendor/three.min.js';
import { Casts, DARKEN } from './casts.js';
import { Pack } from './pack.js';
import { AW, AH, CELL, Builder } from './builder.js';
import * as look from './looks.js';
import { U, LIGHT, DRIFT, OUT, lin, rng, fbm2 } from './common.js';
// Invented sponsors only.
export const BRANDS = [
  ['NORVANE', '#0e2a5c', '#ffffff'],
  ['QUILLON', '#d9e021', '#17181c'],
  ['TORVANE', '#b3161b', '#ffffff'],
  ['HALDREN', '#f2f2ee', '#12306b'],
  ['ZEPHRA', '#0b7a6f', '#ffffff'],
  ['LUMAREL', '#f26a1b', '#ffffff'],
  ['PARALLAX TYRES', '#17181c', '#ffd21f'],
  ['OSTERA FUEL', '#ffffff', '#c3141c'],
  ['KESTRAN', '#3b1a66', '#ffffff'],
  ['BRIOLENE', '#cfe3ee', '#0d3a57'],
  ['VANTRO OIL', '#ffd21f', '#1b1b1b'],
  ['MOTO', '#101114', '#ff4b2e'],
];
export function makeAtlas(tex, theme) {
  const c = document.createElement('canvas');
  c.width = AW;
  c.height = AH;
  const g = c.getContext('2d'),
    R = rng(5);
  g.fillStyle = '#fff';
  g.fillRect(0, 0, 64, 36);
  BRANDS.forEach(([n, bg, fg], i) => {
    const [x, y, w, h] = CELL.board(i);
    g.fillStyle = bg;
    g.fillRect(x, y, w, h);
    g.fillStyle = fg;
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    const font = px => (g.font = `italic 900 ${px}px Arial, sans-serif`);
    font(78);
    font(Math.min(78, (78 * (w - 120)) / g.measureText(n).width));
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    // a plain mark in front of the name, a different one for each
    const tw = g.measureText(n).width,
      r = 25,
      cx = x + w / 2 - tw / 2 - 8,
      cy = y + h / 2;
    g.fillText(n, x + w / 2 + r + 8, cy + 4);
    g.strokeStyle = fg;
    g.lineWidth = 9;
    g.beginPath();
    if (i % 6 === 0) {
      g.moveTo(cx - r, cy + r);
      g.lineTo(cx, cy - r);
      g.lineTo(cx + r, cy + r);
      g.stroke();
    } else if (i % 6 === 1) {
      g.arc(cx, cy, r - 5, 0.9, 5.9);
      g.stroke();
    } else if (i % 6 === 2) for (const k of [-1, 0, 1]) g.fillRect(cx - r + 6 - k * 6, cy + k * 17 - 5, 40, 10);
    else if (i % 6 === 3) {
      g.moveTo(cx, cy - r);
      g.lineTo(cx + r * 0.8, cy);
      g.lineTo(cx, cy + r);
      g.lineTo(cx - r * 0.8, cy);
      g.fill();
    } else if (i % 6 === 4) {
      g.arc(cx, cy, r - 5, 0, 7);
      g.stroke();
      g.beginPath();
      g.arc(cx, cy, 7, 0, 7);
      g.fill();
    } else
      for (const k of [-1, 1]) {
        g.beginPath();
        g.moveTo(cx - 8 + k * 11, cy + r);
        g.lineTo(cx + 8 + k * 11, cy - r);
        g.stroke();
      }
    g.restore();
    // subtle frame bevel & vertical lighting gradient so sponsor boards read as mounted panels
    const bgG = g.createLinearGradient(0, y, 0, y + h);
    bgG.addColorStop(0, 'rgba(255,255,255,.10)');
    bgG.addColorStop(0.75, 'rgba(0,0,0,0)');
    bgG.addColorStop(1, 'rgba(0,0,0,.22)');
    g.fillStyle = bgG;
    g.fillRect(x, y, w, h);
    g.strokeStyle = 'rgba(20,22,26,.45)';
    g.lineWidth = 4;
    g.strokeRect(x + 2, y + 2, w - 4, h - 4);
  });
  let [x, y, w, h] = CELL.tyre;
  g.fillStyle = '#0c0c0d';
  g.fillRect(x, y, w, h);
  for (let r = 0; r < 4; r++)
    for (let i = 0; i < 6; i++) {
      const X = x + ((i + 0.5) * w) / 6,
        Y = y + ((r + 0.5) * h) / 4;
      g.fillStyle = r === 0 ? '#c9c6bd' : i % 2 ? '#232325' : '#1b1b1d';
      g.beginPath();
      g.roundRect(X - 20, Y - 14, 40, 28, 9);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,.11)';
      g.fillRect(X - 16, Y - 12, 32, 4);
      g.fillStyle = 'rgba(0,0,0,.28)';
      g.fillRect(X - 16, Y + 8, 32, 4);
    }
  [x, y, w, h] = CELL.pad;
  for (let i = 0; i < 4; i++) {
    g.fillStyle = theme.pad[i % theme.pad.length];
    g.fillRect(x + i * 64, y, 64, h);
    const q = g.createLinearGradient(x + i * 64, 0, x + i * 64 + 64, 0);
    q.addColorStop(0, 'rgba(0,0,0,.42)');
    q.addColorStop(0.22, 'rgba(255,255,255,.15)');
    q.addColorStop(0.78, 'rgba(255,255,255,.04)');
    q.addColorStop(1, 'rgba(0,0,0,.36)');
    g.fillStyle = q;
    g.fillRect(x + i * 64, y, 64, h);
    // stitched vertical seam & retaining straps
    g.fillStyle = 'rgba(0,0,0,.35)';
    g.fillRect(x + i * 64 + 62, y, 2, h);
  }
  const padDirt = g.createLinearGradient(0, y + h * 0.65, 0, y + h);
  padDirt.addColorStop(0, 'rgba(18,16,14,0)');
  padDirt.addColorStop(1, 'rgba(18,16,14,.38)');
  g.fillStyle = padDirt;
  g.fillRect(x, y + h * 0.65, w, h * 0.35);
  [x, y, w, h] = CELL.armco;
  for (let r = 0; r < 3; r++) {
    const q = g.createLinearGradient(0, y + (r * h) / 3, 0, y + ((r + 1) * h) / 3);
    [
      ['0', '#54585c'],
      ['.2', '#c8cccf'],
      ['.45', '#84888c'],
      ['.6', '#d6d9db'],
      ['.9', '#6e7276'],
      ['1', '#2e3135'],
    ].forEach(([a, k]) => q.addColorStop(+a, k));
    g.fillStyle = q;
    g.fillRect(x, y + (r * h) / 3, w, h / 3);
  }
  // splice plates, bolts, and trackside grime/tyre rubs along the bottom rail
  for (const sx of [0, w / 2]) {
    g.fillStyle = 'rgba(0,0,0,.42)';
    g.fillRect(x + sx, y, 6, h);
    g.fillStyle = 'rgba(220,224,228,.55)';
    for (let by = 14; by < h; by += 28) {
      g.fillRect(x + sx + 8, y + by, 4, 4);
      g.fillRect(x + sx + 16, y + by, 4, 4);
    }
  }
  g.fillStyle = 'rgba(18,16,15,.22)';
  for (let s = 0; s < 5; s++) g.fillRect(x + 28 + s * 46, y + h * 0.64 + (s % 2) * 8, 32, 6);
  const armDirt = g.createLinearGradient(0, y + h * 0.68, 0, y + h);
  armDirt.addColorStop(0, 'rgba(22,20,16,0)');
  armDirt.addColorStop(1, 'rgba(22,20,16,.44)');
  g.fillStyle = armDirt;
  g.fillRect(x, y + h * 0.68, w, h * 0.32);
  [x, y, w, h] = CELL.glass;
  const q = g.createLinearGradient(0, y, 0, y + h);
  q.addColorStop(0, '#7c9cb8');
  q.addColorStop(0.35, '#466178');
  q.addColorStop(0.65, '#253340');
  q.addColorStop(1, '#161e26');
  g.fillStyle = q;
  g.fillRect(x, y, w, h);
  // subtle diagonal sky sheen across the pit-suite glass
  g.fillStyle = 'rgba(255,255,255,.09)';
  g.beginPath();
  g.moveTo(x + w * 0.12, y);
  g.lineTo(x + w * 0.34, y);
  g.lineTo(x + w * 0.14, y + h);
  g.lineTo(x, y + h);
  g.fill();
  g.fillStyle = '#d4d8dc';
  for (let i = 0; i <= 8; i++) g.fillRect(x + (i * w) / 8 - 2, y, 4, h);
  g.fillRect(x, y, w, 7);
  g.fillRect(x, y + h * 0.52, w, 3);
  g.fillRect(x, y + h - 7, w, 7);
  [x, y, w, h] = CELL.garage;
  g.fillStyle = '#d2d5d7';
  g.fillRect(x, y, w, h);
  const gIn = g.createLinearGradient(0, y + 30, 0, y + h);
  gIn.addColorStop(0, '#101216');
  gIn.addColorStop(0.6, '#1e2127');
  gIn.addColorStop(1, '#2c3037');
  g.fillStyle = gIn;
  g.fillRect(x + 14, y + 30, w - 28, h - 30);
  // recessed ceiling fluorescent tubes & garage toolboxes/tyre warmers
  g.fillStyle = '#f4f7fb';
  g.fillRect(x + 24, y + 38, w - 48, 4);
  g.fillStyle = 'rgba(230,242,255,.22)';
  g.fillRect(x + 20, y + 42, w - 40, 12);
  g.fillStyle = '#b3161b';
  g.fillRect(x + 36, y + 90, 28, 38);
  g.fillStyle = 'rgba(255,255,255,.22)';
  g.fillRect(x + 38, y + 96, 24, 2);
  g.fillRect(x + 38, y + 104, 24, 2);
  g.fillStyle = '#1d4fa3';
  g.fillRect(x + 158, y + 86, 36, 42);
  g.fillStyle = '#242930';
  g.fillRect(x + 86, y + 76, 48, 52);
  g.fillStyle = '#55b8f0';
  g.fillRect(x + 94, y + 82, 32, 16); // pit telemetry monitor
  [x, y, w, h] = CELL.roof;
  g.fillStyle = '#b9bdc0';
  g.fillRect(x, y, w, h);
  for (let i = 0; i < 32; i++) {
    g.fillStyle = i % 2 ? '#a0a4a8' : '#c6cacd';
    g.fillRect(x + i * 8, y, 8, h);
  }
  [x, y, w, h] = CELL.check;
  for (let i = 0; i < 16; i++)
    for (let j = 0; j < 8; j++) {
      g.fillStyle = (i + j) & 1 ? '#111' : '#f4f4f0';
      g.fillRect(x + i * 16, y + j * 16, 16, 16);
    }
  ['300', '200', '100'].forEach((n, i) => {
    const [x, y, w, h] = CELL.n(i);
    g.fillStyle = '#f6f5ef';
    g.fillRect(x, y, w, h);
    // GP-style high-contrast top accent bar (black / amber / red for 300 / 200 / 100m)
    g.fillStyle = ['#18191e', '#e0961a', '#c91b18'][i];
    g.fillRect(x, y, w, 12);
    g.strokeStyle = '#14151a';
    g.lineWidth = 3;
    g.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
    g.fillStyle = '#14151a';
    g.font = '900 48px Arial';
    g.textAlign = 'center';
    g.fillText(n, x + w / 2, y + h / 2 + 9);
  });
  [x, y, w, h] = CELL.crowd;
  g.drawImage(tex.crowd.image, x, y, w, h);
  [x, y, w, h] = CELL.seats;
  for (let r = 0; r < 8; r++)
    for (let i = 0; i < 32; i++) {
      g.fillStyle = ['#38618f', '#40699a', '#345a85'][(R() * 3) | 0];
      g.fillRect(x + i * 16 + 1, y + r * 25 + 6, 14, 15);
      g.fillStyle = '#5c6066';
      g.fillRect(x, y + r * 25 + 21, w, 4);
    }
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  return t;
}
export const propMaterial = atlas =>
  new T.ShaderMaterial({
    uniforms: { ...U, uMap: { value: atlas }, uSmear: { value: 0 } },
    side: T.DoubleSide,
    vertexShader: `precision highp float; uniform sampler2D uNoi; uniform float uTime,uCloud,uNight,uRain; varying float vCl; ${look.AIR_IN} uniform vec3 uSun; ${DRIFT}
attribute vec4 aC; varying vec4 vC; varying vec2 vU; varying vec3 vN,vW; uniform float uSmear; varying float vSm; void main(){ vC=aC; vU=uv; vSm=uSmear*(uv.y>.586&&uv.y<.961?.25:uv.y>.444&&uv.y<.571&&uv.x<.375?.125:0.); vN=normal; vW=(modelMatrix*vec4(position,1.)).xyz; vCl=drift(vW.xz); ${look.AIR_AT} gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`,
    fragmentShader: look.props,
  });
export const fenceMaterial = () =>
  new T.ShaderMaterial({
    uniforms: U,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    vertexShader: `varying vec2 vU; varying vec3 vW; void main(){ vU=uv; vW=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
    fragmentShader: `precision highp float; ${LIGHT} varying vec2 vU; varying vec3 vW; float ln(float x,float w){ float f=fwidth(x)+1e-4; float d=abs(fract(x-.5)-.5); return mix(1.-smoothstep(w-f,w+f,d),w*2.,smoothstep(.25,.9,f)); }
void main(){ vec3 t=vW-cameraPosition; float D=length(t); t/=D; vec2 q=vU*vec2(9.,9.); float a=max(ln(q.x+q.y,.055),ln(q.x-q.y,.055))*.62; float post=ln(vU.x/4.,.012); float rail=max(ln(vU.y/3.02,.012),0.); a=max(a,max(post,rail)); vec3 c=mix(vec3(.22,.23,.24),vec3(.10),post)*(uSunCol*.32+uSky*.7); c=haze(c,t,D); gl_FragColor=vec4(c,a*.85*(1.-smoothstep(260.,420.,D))); ${OUT} }`,
  });

// What carries a bridge over the road, in the manner of the country: [style, colour of the posts, colour of what tops it]
function gate(b, [style, postC, topC = postC], l, r, tt, rr, y0, y) {
  const c3 = h => lin(h).toArray(),
    post = c3(postC),
    top = c3(topC),
    w = Math.hypot(r[0] - l[0], r[2] - l[2]) / 2,
    cx = (l[0] + r[0]) / 2,
    cz = (l[2] + r[2]) / 2,
    Y = y + 1.7,
    // u: across the road from its middle, h: above the beam, v: along the road
    P = (u, h, v) => [cx + rr[0] * u + tt[0] * v, Y + h, cz + rr[1] * u + tt[1] * v],
    wide = { stone: 2.6, timber: 1.2, swept: 1.1, masts: 1, arch: 1.3 }[style] || 0.9;
  for (const p of [l, r]) b.box([p[0], y0, p[2]], tt, rr, wide, y - y0 + 1.7, wide, post);
  if (style === 'stone') {
    // two towers with battlements
    for (const p of [l, r]) {
      b.box([p[0], Y, p[2]], tt, rr, 3, 1.6, 3, post);
      for (const u of [-1.1, 1.1])
        for (const v of [-1.1, 1.1])
          b.box([p[0] + rr[0] * u + tt[0] * v, Y + 1.6, p[2] + rr[1] * u + tt[1] * v], tt, rr, 0.8, 0.8, 0.8, top);
    }
  } else if (style === 'timber') {
    // a pitched roof with deep eaves
    for (const f of [-1, 1])
      b.quad(P(-w - 1.4, -0.1, f * 1.7), P(w + 1.4, -0.1, f * 1.7), P(w + 1, 1.5, 0), P(-w - 1, 1.5, 0), top);
    for (const s of [-1, 1])
      b.quad(P(s * w, -3.6, 0.1), P(s * (w - 2.6), -1.7, 0.1), P(s * (w - 2.9), -1.7, 0.1), P(s * w, -4.2, 0.1), post);
  } else if (style === 'swept') {
    // a roof whose ends turn up
    const N = 10,
      lift = u => 2 * Math.abs(u) ** 4;
    for (let i = 0; i < N; i++) {
      const u = -1 + (2 * i) / N,
        v = u + 2 / N,
        W = w + 1.8;
      for (const f of [-1, 1])
        b.quad(
          P(u * W, lift(u), f * 1.7),
          P(v * W, lift(v), f * 1.7),
          P(v * W * 0.95, lift(v) + 1.3, 0),
          P(u * W * 0.95, lift(u) + 1.3, 0),
          top,
        );
    }
  } else if (style === 'masts') {
    // two masts and the cables they hold it by
    for (const s of [-1, 1]) {
      const p = s < 0 ? l : r;
      b.box([p[0], Y, p[2]], tt, rr, 0.6, 8, 0.6, post);
      for (const u of [0.72, 0.42, 0.12])
        b.quad(P(s * w, 7.9 - u, 0.05), P(s * w, 7.6 - u, 0.05), P(s * w * u, 0, 0.05), P(s * w * u + s * 0.3, 0, 0.05), top);
    }
  } else if (style === 'arch') {
    // a wide bow over the beam
    const N = 14;
    for (let i = 0; i < N; i++) {
      const q = j => (j / N) * Math.PI,
        a = q(i),
        e = q(i + 1),
        H = Math.min(6.5, w * 0.42);
      for (const v of [-0.5, 0.5])
        b.quad(
          P(-Math.cos(a) * w, Math.sin(a) * H - 0.1, v),
          P(-Math.cos(e) * w, Math.sin(e) * H - 0.1, v),
          P(-Math.cos(e) * (w + 0.5), Math.sin(e) * (H + 0.9), v),
          P(-Math.cos(a) * (w + 0.5), Math.sin(a) * (H + 0.9), v),
          top,
        );
      b.quad(
        P(-Math.cos(a) * w, Math.sin(a) * H - 0.1, -0.5),
        P(-Math.cos(e) * w, Math.sin(e) * H - 0.1, -0.5),
        P(-Math.cos(e) * w, Math.sin(e) * H - 0.1, 0.5),
        P(-Math.cos(a) * w, Math.sin(a) * H - 0.1, 0.5),
        top,
      );
    }
  }
}

export function buildProps(track, theme, land, tex) {
  const t = track,
    g = new T.Group(),
    atlas = makeAtlas(tex, theme),
    mat = propMaterial(atlas),
    fmat = fenceMaterial(),
    hw = t.hw,
    R = rng(t.n * 7 + 3),
    o = {},
    CH = 64,
    nCh = Math.ceil(t.n / CH),
    B = Array.from({ length: nCh }, () => new Builder()),
    F = Array.from({ length: nCh }, () => new Builder());
  g.userData = { mat, atlas };
  const casts = theme.night ? null : new Casts((x, z) => shadowY(t, land, x, z), U.uSun.value);
  const at = (s, d) => {
      t.at(s, d, o);
      return [o.x, o.y, o.z];
    },
    ch = i => B[Math.floor((((i % t.n) + t.n) % t.n) / CH)],
    up = (p, h) => [p[0], p[1] + h, p[2]],
    W = [1, 1, 1];
  const lim = (i, sd) => hw + (sd < 0 ? t.rl[i] : t.rr[i]),
    taken = []; // [x,z,r] keep-outs for trees
  const straight0 = [];
  for (let i = -Math.round(330 / t.ds); i < Math.round(260 / t.ds); i++) {
    const k = (i + t.n) % t.n;
    if (Math.abs(t.k[k]) < 1 / 700) straight0.push(i);
  }
  const pitSide = (() => {
    let a = 0;
    for (let i = 0; i < t.n; i++) a += t.k[i];
    return a > -1 ? 1 : -1; // a figure of eight adds up to nothing: pits on the right
  })();
  // --- barriers: 2 nodes per panel
  for (const sd of [-1, 1])
    for (let i = 0; i < t.n; i += 2) {
      const j = (i + 2) % t.n,
        a = at(i * t.ds, sd * lim(i, sd)),
        b = at((i + 2) * t.ds, sd * lim(j, sd)),
        trap = (sd < 0 ? t.tl : t.tr)[i],
        wide = (sd < 0 ? t.rl : t.rr)[i],
        bb = ch(i);
      let cell = CELL.armco,
        h = 0.95,
        onPit = sd === pitSide && (i * t.ds < 200 || i * t.ds > t.len - 260);
      if (trap > 0.5 && wide > 16) {
        cell = (i >> 1) % 40 < 26 ? CELL.pad : CELL.tyre;
        h = 1.15;
      }
      // here and there a long white wall takes the place of the rails
      const white = !onPit && trap < 0.5 && ((((i + (sd > 0 ? 30 : 0)) / 84) | 0) * 5 + (sd > 0 ? 1 : 0)) % 4 === 1;
      if (onPit || white) {
        cell = CELL.white;
        h = 1.0;
      }
      const boards = !onPit && trap < 0.5 && (white ? (i >> 1) % 3 === 0 : (((i / 28) | 0) * 7 + (sd > 0 ? 3 : 0)) % 5 < 3);
      const q = (A, B2, h0, h1, c, col = W) =>
        sd > 0
          ? bb.quad(up(B2, h0), up(A, h0), up(A, h1), up(B2, h1), col, c)
          : bb.quad(up(A, h0), up(B2, h0), up(B2, h1), up(A, h1), col, c);
      q(a, b, -0.4, h, cell, onPit ? [0.82, 0.82, 0.8] : white ? [0.56, 0.55, 0.52] : W);
      if (boards)
        q(
          at(i * t.ds, sd * (lim(i, sd) - 0.07)),
          at((i + 2) * t.ds, sd * (lim(j, sd) - 0.07)),
          0.15,
          1.12,
          CELL.board((((i / 28) | 0) * 5 + (sd > 0 ? 6 : 0)) % 12),
        );
      // top cap for thickness
      const a2 = at(i * t.ds, sd * (lim(i, sd) + 0.45)),
        b2 = at((i + 2) * t.ds, sd * (lim(j, sd) + 0.45));
      bb.quad(
        up(a, h),
        up(b, h),
        up(b2, h),
        up(a2, h),
        cell === CELL.armco ? [0.5, 0.5, 0.52] : cell === CELL.tyre ? [0.05, 0.05, 0.05] : [0.7, 0.7, 0.72],
      );
      if (!onPit && (fbm2(i * 0.02, sd * 3 + 9, 2) > 0.4 || trap > 0.5)) {
        const fb = F[(i / CH) | 0],
          l = ((i / 2) * (2 * t.ds)) / 1;
        const k = fb.p.length / 3,
          a3 = at(i * t.ds, sd * (lim(i, sd) + 0.6)),
          b3 = at((i + 2) * t.ds, sd * (lim(j, sd) + 0.6));
        for (const [p, u, v] of [
          [up(a3, 0.5), l, 0],
          [up(b3, 0.5), l + 2 * t.ds, 0],
          [up(b3, 3.5), l + 2 * t.ds, 3],
          [up(a3, 3.5), l, 3],
        ]) {
          fb.p.push(...p);
          fb.n.push(0, 1, 0);
          fb.c.push(1, 1, 1, 1);
          fb.u.push(u, v);
        }
        fb.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
      }
    }
  if (casts)
    for (const sd of [-1, 1]) {
      let run = [];
      const flush = () => {
        if (run.length > 1) casts.strip(run, 2, 0.12);
        run = [];
      };
      for (let i = 0; i <= t.n; i += 2) {
        const k = i % t.n,
          p = at(k * t.ds, sd * lim(k, sd));
        // only where it falls on the side you ride
        if (casts.along(o.tz * sd, -o.tx * sd) < 0.08) flush();
        else run.push([p[0], p[2], 0, p[0], p[2], 1]);
      }
      flush();
    }
  // --- braking boards before slow corners
  const prof = t.speedProfile();
  t.brakes = [];
  for (let i = 0; i < t.n; i++) {
    // brake zones: speed falls by more than 60 km/h
    const a = prof[i],
      b = prof[(i + 1) % t.n];
    if (b < a - 0.02 && prof[(i - 1 + t.n) % t.n] <= a + 0.02) {
      let j = i,
        m = 0;
      while (m < 160 && prof[(j + 1) % t.n] < prof[j % t.n] + 0.01) {
        j++;
        m++;
      }
      const drop = a - prof[j % t.n];
      if (drop > 13) t.brakes.push({ s: i * t.ds, end: j * t.ds, from: a, to: prof[j % t.n] });
      i += Math.max(0, m - 1);
    }
  }
  for (const z of t.brakes)
    if (z.from - z.to > 25) {
      const cs = z.end,
        k = Math.round(cs / t.ds) % t.n,
        turn = Math.sign(t.kl[k] || 1);
      [300, 200, 100].forEach((m, q) => {
        const s = cs - m,
          i = Math.round(t.wrap(s) / t.ds) % t.n,
          sd = -turn;
        if (z.end - z.s < m - 60) return;
        const e = Math.min(lim(i, sd) - 1.0, hw + 5.5),
          p = at(s, sd * e),
          tt = [o.tx, o.tz],
          rr = [-o.tz, o.tx];
        const b = ch(i);
        b.box(p, tt, rr, 0.1, 1.3, 0.1, [0.25, 0.25, 0.26]);
        const c = up([p[0] - tt[0] * 0.09, p[1], p[2] - tt[1] * 0.09], 0.75),
          w = 0.62;
        const L = [c[0] - rr[0] * w, c[1], c[2] - rr[1] * w],
          Q = [c[0] + rr[0] * w, c[1], c[2] + rr[1] * w];
        b.quad(up(L, 0), up(Q, 0), up(Q, 0.72), up(L, 0.72), W, CELL.n(q));
      });
    }
  // --- grandstands
  const stand = (s, sd, len, rows, gap = 9) => {
    const i0 = Math.round(t.wrap(s) / t.ds) % t.n,
      b = ch(i0 + ((len / t.ds / 2) | 0));
    const mid = t.wrap(s + len / 2),
      im = Math.round(mid / t.ds) % t.n,
      c = at(mid, sd * (lim(im, sd) + gap)),
      tt = [o.tx, o.tz],
      rr = [-o.tz * sd, o.tx * sd];
    const D = rows * 0.85,
      H0 = 1.8,
      H1 = H0 + rows * 0.52;
    const rn = land.near(c[0] + rr[0] * D, c[2] + rr[1] * D);
    if (rn.edge < 4 || rn.i !== rn.i) return false;
    for (const a of [-0.5, -0.25, 0.25, 0.5])
      for (const d of [1, D * 0.5, D + 3])
        if (land.near(c[0] + tt[0] * a * len + rr[0] * d, c[2] + tt[1] * a * len + rr[1] * d).edge < 4.5) return false;
    const y0 = Math.min(c[1], land.h(c[0], c[2])) - 1.5,
      base = c[1];
    const P = (a, h, d) => [c[0] + tt[0] * a + rr[0] * d, base + h, c[2] + tt[1] * a + rr[1] * d];
    const seg = Math.max(1, Math.round(len / 26));
    const F1 = (a, b2, c2, d2, col, cell) => (sd > 0 ? b.quad(b2, a, d2, c2, col, cell) : b.quad(a, b2, c2, d2, col, cell));
    for (let k = 0; k < seg; k++) {
      const a0 = -len / 2 + (k * len) / seg + 0.6,
        a1 = -len / 2 + ((k + 1) * len) / seg - 0.6;
      const full = R() < 0.95;
      F1(P(a0, H0, 0), P(a1, H0, 0), P(a1, H1, D), P(a0, H1, D), full ? [1, 1, 1] : [1, 1, 1], full ? CELL.crowd : CELL.seats);
      if (full)
        for (let q = 0; q < rows; q++) {
          // people stand up in rows, so the stands have depth from the saddle
          const h = H0 + q * 0.52 - 0.04,
            d = q * 0.85 + 0.22,
            m = (a0 + a1) / 2,
            sh = (1.9 - (0.7 * q) / rows) * (theme.night ? 1.7 : 1);
          for (const [l, r] of [
            [a0, m],
            [m, a1],
          ]) {
            const [x, y] = CELL.crowd,
              cell = [x + ((R() * 512) | 0), y + ((R() * 8) | 0) * 50 + 1, 512, 41];
            F1(P(l, h, d), P(r, h, d), P(r, h + 0.92, d + 0.1), P(l, h + 0.92, d + 0.1), [sh, sh, sh], cell);
          }
        }
      F1(P(a0, y0 - base, 0), P(a1, y0 - base, 0), P(a1, H0, 0), P(a0, H0, 0), [0.62, 0.63, 0.66], CELL.white);
      F1(
        P(a0, H0 - 1.1, -0.05),
        P(a1, H0 - 1.1, -0.05),
        P(a1, H0 - 0.1, -0.05),
        P(a0, H0 - 0.1, -0.05),
        W,
        CELL.board((k * 5 + rows) % 12),
      );
      for (const a of [a0, a1]) b.quad(P(a, y0 - base, 0), P(a, y0 - base, D), P(a, H1, D), P(a, H0, 0), [0.42, 0.43, 0.46]);
    }
    const rh = H1 + 3.4;
    // The roof hangs from a row of steel frames: a stout column behind the top row, a beam that runs out under the roof and grows thinner
    // towards the front, and a brace from the column up to the middle of the beam
    const under = d => rh - 0.06 + (1.5 * (d + 1.5)) / (D + 2.5), // the lower side of the roof
      STEEL = [0.56, 0.58, 0.61],
      bays = Math.max(2, Math.round(len / 13));
    for (let k = 0; k <= bays; k++) {
      const a = (k / bays - 0.5) * (len - 0.5),
        // a bar between two points of the frame [height, depth], its thickness at either end; seen from both sides and from below
        bar = ([h0, d0], [h1, d1], t0, t1, w) => {
          const l = P(a - w, h0, d0),
            m = P(a + w, h0, d0),
            q = P(a + w, h1, d1),
            n = P(a - w, h1, d1),
            dn = (v, t) => [v[0], v[1] - t, v[2]];
          b.quad(dn(l, t0), dn(n, t1), n, l, STEEL);
          b.quad(dn(q, t1), dn(m, t0), m, q, STEEL);
          F1(dn(l, t0), dn(m, t0), dn(q, t1), dn(n, t1), [0.4, 0.42, 0.45]);
        };
      b.box(P(a, y0 - base, D + 0.45), tt, rr, 0.42, under(D + 0.45) - y0 + base, 0.6, STEEL);
      bar([under(D + 0.4), D + 0.4], [under(-1.3), -1.3], 0.85, 0.22, 0.13);
      bar([H1 + 1.1, D + 0.3], [under(D * 0.5) - 0.3, D * 0.5], 0.34, 0.34, 0.1);
    }
    // the ends of the roof, and a purlin along its back edge, give it some thickness
    for (const e of [-len / 2, len / 2])
      b.quad(P(e, rh - 0.5, -1.5), P(e, rh + 1, D + 1), P(e, rh + 1.5, D + 1), P(e, rh, -1.5), [0.62, 0.64, 0.68]);
    F1(
      P(len / 2, rh + 1, D + 1),
      P(-len / 2, rh + 1, D + 1),
      P(-len / 2, rh + 1.5, D + 1),
      P(len / 2, rh + 1.5, D + 1),
      [0.5, 0.53, 0.58],
    );
    b.quad(
      P(-len / 2, rh, -1.5),
      P(len / 2, rh, -1.5),
      P(len / 2, rh + 1.5, D + 1),
      P(-len / 2, rh + 1.5, D + 1),
      [0.9, 0.9, 0.92],
      CELL.roof,
    );
    F1(P(-len / 2, rh - 0.5, -1.5), P(len / 2, rh - 0.5, -1.5), P(len / 2, rh, -1.5), P(-len / 2, rh, -1.5), [0.75, 0.12, 0.1]);
    F1(
      P(-len / 2, y0 - base, D + 0.5),
      P(len / 2, y0 - base, D + 0.5),
      P(len / 2, H1 + 1, D + 0.5),
      P(-len / 2, H1 + 1, D + 0.5),
      [0.5, 0.53, 0.58],
      CELL.roof,
    );
    if (casts && casts.along(-rr[0], -rr[1]) > 0.1) {
      const rows = [];
      for (let k = 0; k <= 10; k++) {
        const a = (k / 10 - 0.5) * len,
          f = P(a, 0, 0),
          e = P(a, 0, -1.5);
        rows.push([f[0], f[2], 0, e[0], e[2], rh]);
      }
      casts.strip(rows, 9, 0.06);
    }
    for (let a = -len / 2; a <= len / 2; a += 12) {
      const q = P(a, 0, D / 2);
      taken.push([q[0], q[2], D / 2 + 7]);
    }
    return true;
  };
  t.stands = [];
  const st = (s, sd, l, r, gp) => {
    if (stand(s, sd, l, r, gp)) t.stands.push({ s: t.wrap(s + l / 2), d: sd, l });
  };
  if (straight0.length > 40) {
    const s0 = straight0[0] * t.ds,
      s1 = straight0[straight0.length - 1] * t.ds;
    for (let s = Math.max(s0, -200); s + 78 < Math.min(s1, 230); s += 84) st(s, -pitSide, 78, 18);
  }
  const cs = [...t.data.corners].sort((a, b) => a.r - b.r).slice(0, 7);
  cs.forEach((c, q) => {
    st(c.s - 60, -c.d, 60, 12 + (q % 3) * 3, 8);
    if (q < 4) st(c.s + 25, -c.d, 52, 12, 10);
  });
  // somebody standing: shoes, legs, body, arms in one of a few poses, neck, head and cap. rr points to where they look.
  let folk = 0;
  const person = (b, u, tt, rr, col, cap = [0.85, 0.85, 0.82], legs = [0.1, 0.1, 0.13]) => {
    const n = folk++,
      rnd = k => {
        const v = Math.sin(n * 12.9898 + k * 78.233) * 43758.5453;
        return v - Math.floor(v);
      },
      H = 0.95 + rnd(1) * 0.1,
      wide = 0.92 + rnd(2) * 0.2,
      turn = (rnd(3) - 0.5) * 0.9,
      c = Math.cos(turn),
      sn = Math.sin(turn),
      A = [tt[0] * c + rr[0] * sn, tt[1] * c + rr[1] * sn],
      F = [rr[0] * c - tt[0] * sn, rr[1] * c - tt[1] * sn],
      P = (a, y, f) => [u[0] + A[0] * a + F[0] * f, u[1] + y * H, u[2] + A[1] * a + F[1] * f],
      S = [A[0], 0, A[1]],
      dark = col.map(v => v * 0.72),
      skin = [
        [0.72, 0.52, 0.4],
        [0.5, 0.33, 0.23],
        [0.8, 0.62, 0.5],
        [0.34, 0.22, 0.16],
      ][(rnd(4) * 4) | 0],
      pose = (rnd(5) * 4) | 0;
    for (const e of [-1, 1]) {
      const a = e * (0.1 + rnd(6) * 0.03);
      b.tube(
        [
          [P(a, 0, -0.08), 0.045, 0.05],
          [P(a, 0.02, 0.17), 0.04, 0.05],
        ],
        S,
        [0.06, 0.06, 0.07],
        5,
      );
      b.tube(
        [
          [P(a, 0.06, 0), 0.055],
          [P(a * 0.98, 0.46, 0.015), 0.068],
          [P(a * 0.85, 0.86, 0), 0.088],
        ],
        S,
        legs,
        6,
      );
      const sh = P(e * 0.2 * wide, 1.38, -0.01),
        el =
          pose === 1
            ? P(e * 0.26 * wide, 1.12, 0.07)
            : pose === 2 && e > 0
              ? P(0.34, 1.24, 0.12)
              : P(e * 0.27 * wide, 1.12, -0.02),
        ha =
          pose === 1
            ? P(-e * 0.1, 1.13, 0.19)
            : pose === 2 && e > 0
              ? P(0.13, 1.55, 0.05)
              : pose === 3
                ? P(e * 0.2, 0.98, 0.24)
                : P(e * 0.28, 0.86, 0.05);
      b.tube(
        [
          [sh, 0.058],
          [el, 0.048],
          [ha, 0.036],
        ],
        S,
        dark,
        6,
      );
      b.tube(
        [
          [ha, 0.036],
          [ha.map((v, q) => v + (v - el[q]) * 0.3), 0.03],
        ],
        S,
        skin,
        5,
      );
    }
    b.tube(
      [
        [P(0, 0.82, 0), 0.105, 0.155 * wide],
        [P(0, 1.05, 0.01), 0.112, 0.165 * wide],
        [P(0, 1.28, 0.005), 0.12, 0.2 * wide],
        [P(0, 1.42, -0.005), 0.085, 0.17 * wide],
        [P(0, 1.47, 0), 0.05, 0.07],
      ],
      S,
      col,
      8,
    );
    b.tube(
      [
        [P(0, 1.46, 0), 0.05],
        [P(0, 1.53, 0.01), 0.055],
      ],
      S,
      skin,
      6,
    );
    b.tube(
      [
        [P(0, 1.51, 0.02), 0.05, 0.045],
        [P(0, 1.58, 0.01), 0.098, 0.078],
        [P(0, 1.66, 0), 0.102, 0.082],
        [P(0, 1.72, 0), 0.08, 0.066],
      ],
      S,
      skin,
      7,
    );
    b.tube(
      [
        [P(0, 1.665, 0), 0.109, 0.089],
        [P(0, 1.72, -0.005), 0.098, 0.08],
        [P(0, 1.765, -0.01), 0.05, 0.042],
      ],
      S,
      cap,
      7,
    );
    b.tube(
      [
        [P(0, 1.685, 0.07), 0.012, 0.075],
        [P(0, 1.67, 0.185), 0.008, 0.055],
      ],
      S,
      cap.map(v => v * 0.8),
      5,
    );
  };
  // --- pit building and wall details
  if (straight0.length > 30) {
    const a = -200,
      b2 = 90,
      d0 = lim(0, pitSide) + 17,
      segs = 10,
      L = (b2 - a) / segs;
    for (let k = 0; k < segs; k++) {
      const s = a + (k + 0.5) * L,
        i = Math.round(t.wrap(s) / t.ds) % t.n;
      if (Math.abs(t.k[i]) > 1 / 500) continue;
      const p = at(s, pitSide * (d0 + 7)),
        tt = [o.tx, o.tz],
        rr = [-o.tz * pitSide, o.tx * pitSide],
        b = ch(i),
        y = p[1];
      if (land.near(p[0], p[2]).edge < 8) continue;
      const base = [p[0], y - 0.6, p[2]];
      b.box([base[0], base[1] - 1, base[2]], tt, rr, L, 5.6, 14, W, {
        front: CELL.garage,
        back: CELL.garage,
        top: CELL.roof,
        side: CELL.roof,
      });
      b.box(up(base, 4.6), tt, rr, L, 3.6, 13, W, { front: CELL.glass, back: CELL.glass, top: CELL.roof, side: CELL.glass });
      b.box(up(base, 8.2), tt, rr, L + 0.1, 0.5, 16, [0.85, 0.86, 0.88]);
      if (theme.night)
        b.box([base[0] - rr[0] * 7.25, base[1] + 4.35, base[2] - rr[1] * 7.25], tt, rr, L - 0.8, 0.14, 0.22, [1, 0.88, 0.68], {}, 1.25);
      for (let j = 0; j < 3; j++) {
        // a team colour over every garage
        const c = lin(['#c9141c', '#1c4fa8', '#e9e6dc', '#0f8a6a', '#f0a21c', '#6a2f9c', '#20242c', '#e2571d'][(k * 3 + j) % 8]),
          f = ((j - 1) * L) / 3;
        b.box(
          [base[0] - rr[0] * 7.05 + tt[0] * f, base[1] + 3.5, base[2] - rr[1] * 7.05 + tt[1] * f],
          tt,
          rr,
          L / 3 - 0.5,
          0.85,
          0.14,
          [c.x, c.y, c.z],
        );
      }
      if (k % 3 === 1) {
        const q = up([base[0] - rr[0] * 8.05, 0, base[2] - rr[1] * 8.05], base[1] + 8.1);
        const u = L * 0.42;
        const A = [q[0] - tt[0] * u, q[1], q[2] - tt[1] * u],
          Z = [q[0] + tt[0] * u, q[1], q[2] + tt[1] * u];
        pitSide > 0
          ? b.quad(Z, A, up(A, 1.6), up(Z, 1.6), W, CELL.board(k % 12))
          : b.quad(A, Z, up(Z, 1.6), up(A, 1.6), W, CELL.board(k % 12));
      }
      taken.push([p[0], p[2], 26]);
      if (casts && casts.along(-rr[0], -rr[1]) > 0.1) {
        const f = u => [base[0] - rr[0] * 7 + tt[0] * u, base[2] - rr[1] * 7 + tt[1] * u];
        casts.strip(
          [-0.5, 0, 0.5].map(u => {
            const [x, z] = f(u * L * 1.01);
            return [x, z, 0, x, z, 8.2];
          }),
          8,
          0.06,
        );
      }
    }
    // the pit wall: a painted top rail, crews leaning over it, and a covered desk for every other team
    const TEAM = ['#c9141c', '#1c4fa8', '#e9e6dc', '#0f8a6a', '#f0a21c', '#6a2f9c', '#20242c', '#e2571d'].map(lin);
    t.board = null;
    for (let k = 0, s = -188; s < 84; s += 11.5, k++) {
      const i = Math.round(t.wrap(s) / t.ds) % t.n;
      if (Math.abs(t.k[i]) > 1 / 700) continue;
      const D = lim(i, pitSide),
        c = TEAM[((k >> 1) + t.n) % TEAM.length],
        col = [c.x, c.y, c.z],
        b = ch(i),
        w = at(s, pitSide * (D + 0.22)),
        tt = [o.tx, o.tz],
        rr = [-o.tz * pitSide, o.tx * pitSide],
        by = (f, a) => [w[0] + rr[0] * a + tt[0] * f, w[1], w[2] + rr[1] * a + tt[1] * f];
      b.box(up(w, 1.0), tt, rr, 11.4, 0.09, 0.5, col);
      if (k % 2) {
        const q = by(0, 1.7);
        b.box(up(q, 0.45), tt, rr, 4.2, 0.95, 0.5, [0.16, 0.17, 0.2]);
        for (const f of [-2, 2]) b.box([q[0] + tt[0] * f, q[1], q[2] + tt[1] * f], tt, rr, 0.09, 2.95, 0.09, [0.5, 0.51, 0.54]);
        b.box(up(by(0, 1.9), 2.95), tt, rr, 4.7, 0.16, 2.1, col);
        for (const f of [-1.1, 0.2, 1.3]) person(b, up(by(f, 2.35), 0.4), tt, rr, col, col);
      } else
        for (const f of [-3.2, -1.1, 2.6]) person(b, up(by(f + ((k * 5) % 7) * 0.2, 0.75), 0.42), tt, rr, col, [0.9, 0.9, 0.88]);
      if (!t.board && s > -72) {
        const q = up(by(5.4, 0.5), 0.42);
        person(b, q, tt, rr, [0.75, 0.05, 0.06], [0.9, 0.9, 0.88]);
        t.board = { s: t.wrap(s + 5.4), p: up(by(5.2, 0.35), 2.0), tx: tt[0], tz: tt[1] };
      }
    }
    // paddock floor strip in front of the garages is part of the verge; a few trucks behind
    for (let k = 0; k < 9; k++) {
      const s = a + 20 + k * 30,
        p = at(s, pitSide * (d0 + 26)),
        tt = [o.tx, o.tz],
        rr = [-o.tz, o.tx];
      if (land.near(p[0], p[2]).edge < 12) continue;
      const col = lin(['#d8dadd', '#1f3f7a', '#a32620', '#2b2d33', '#dddccf'][k % 5]);
      p[1] = land.h(p[0], p[2]);
      ch(Math.round(t.wrap(s) / t.ds) % t.n).box(p, rr, tt, 13, 4, 2.6, [col.x, col.y, col.z]);
      taken.push([p[0], p[2], 12]);
    }
  }
  // --- start gantry and advertising bridges
  t.gates = []; // where something spans the road, for the sound of riding under it
  const gantry = (s, h, txt, light) => {
    t.gates.push(t.wrap(s));
    const i = Math.round(t.wrap(s) / t.ds) % t.n,
      b = ch(i),
      w = Math.min(lim(i, -1), lim(i, 1)) + 1.2,
      l = at(s, -w),
      tt = [o.tx, o.tz],
      rr = [-o.tz, o.tx],
      r = at(s, w),
      y = Math.max(l[1], r[1]) + h,
      y0 = Math.min(l[1], r[1]) - 1;
    gate(b, theme.gate || ['plain', '#5a5c66'], l, r, tt, rr, y0, y);
    if (casts) {
      const rows = [],
        legs = Math.abs(casts.along(rr[0], rr[1]));
      for (let k = 0; k <= 12; k++) {
        const u = k / 12,
          x = l[0] + (r[0] - l[0]) * u,
          z = l[2] + (r[2] - l[2]) * u;
        rows.push([x, z, h, x, z, h + 1.7]);
      }
      if (legs < 0.96) casts.strip(rows, 3, 0.25);
    }
    const c = [(l[0] + r[0]) / 2, y, (l[2] + r[2]) / 2];
    b.box(c, tt, rr, 1.0, 1.7, w * 2, [0.12, 0.12, 0.14]);
    const n = Math.max(2, Math.round((w * 2) / 7));
    for (let k = 0; k < n; k++)
      for (const f of [-1, 1]) {
        const q0 = -w + (k * 2 * w) / n + 0.15,
          q1 = q0 + (2 * w) / n - 0.3,
          P = (q, h2) => [c[0] + rr[0] * q + tt[0] * 0.53 * f, y + h2, c[2] + rr[1] * q + tt[1] * 0.53 * f];
        f < 0
          ? b.quad(
              P(q0, 0.1),
              P(q1, 0.1),
              P(q1, 1.6),
              P(q0, 1.6),
              W,
              light && (k === 0 || k === n - 1) ? CELL.check : CELL.board(txt(k)),
            )
          : b.quad(P(q1, 0.1), P(q0, 0.1), P(q0, 1.6), P(q1, 1.6), W, CELL.board(txt(k)));
      }
  };
  gantry(4, 6.6, () => 11, 1);
  {
    const L = t.len;
    let c = 0;
    for (const f of [0.27, 0.52, 0.77]) {
      let s = f * L;
      for (let k = 0; k < 60 && Math.abs(t.lerp(t.k, s)) > 1 / 900; k++) s += 12;
      const b = c * 5 + 2;
      gantry(s, 6.2, k => (b + k * 0) % 12);
      c++;
    }
  }
  // --- marshal posts
  t.posts = []; // where a flag can be waved: position and road direction
  const marshal = (s, d, col, rise = 0) => {
    const u = at(s, d),
      tt = [o.tx, o.tz],
      rr = [-o.tz, o.tx],
      b = ch(Math.round(t.wrap(s) / t.ds) % t.n);
    if (rise) {
      b.box([u[0], u[1] - 0.5, u[2]], tt, rr, 1.3, 0.5 + rise, 1.2, [0.62, 0.63, 0.66]); // a stand to be seen from
      u[1] += rise;
    }
    person(b, u, tt, rr, col);
    return { s: t.wrap(s), p: u, side: Math.sign(d), tx: tt[0], tz: tt[1] };
  };
  let vans = 0;
  const van = (s, sd, off, body, band, l, h) => {
    const i = Math.round(t.wrap(s) / t.ds) % t.n,
      p = at(s, sd * (lim(i, sd) + off)),
      tt = [o.tx, o.tz],
      rr = [-o.tz, o.tx],
      n = land.near(p[0], p[2]),
      b = ch(i);
    if (n.edge < 4 || taken.some(k => (k[0] - p[0]) ** 2 + (k[1] - p[2]) ** 2 < (k[2] + 3) ** 2)) return;
    p[1] = land.h(p[0], p[2], n) - 0.1;
    b.box(up(p, 0.35), tt, rr, l, h - 0.35, 2.2, body);
    b.box(up(p, 0.95), tt, rr, l + 0.03, 0.32, 2.23, band);
    b.box(up(p, h * 0.58), tt, rr, l * 0.72, h * 0.22, 2.24, [0.06, 0.08, 0.1]);
    for (const u of [-0.3, 0.3])
      b.box([p[0] + tt[0] * l * u, p[1] - 0.1, p[2] + tt[1] * l * u], tt, rr, 0.7, 0.62, 2.1, [0.03, 0.03, 0.03]);
    taken.push([p[0], p[2], 4]);
  };
  t.finishPost = marshal(7, -pitSide * Math.min(lim(2, -pitSide) + 0.9, hw + 9), [0.86, 0.87, 0.88], 0.95);
  for (const c of t.data.corners) {
    const s = c.a - (t.over && Math.abs(c.a - 10 - t.over[1]) < 32 ? 60 : 10), // not on the bridge
      i = Math.round(t.wrap(s) / t.ds) % t.n,
      sd = -c.d,
      p = at(s, sd * (lim(i, sd) + 2.6)),
      tt = [o.tx, o.tz],
      rr = [-o.tz, o.tx];
    ch(i).box(p, tt, rr, 2.2, 2.7, 2.0, [0.75, 0.3, 0.06]);
    ch(i).box(up(p, 2.7), tt, rr, 2.8, 0.15, 2.6, [0.8, 0.8, 0.8]);
    // modern MotoGP trackside LED flag panel on a slim post facing approaching riders
    {
      const lp = at(s - 3.2, sd * (lim(i, sd) + 1.4));
      ch(i).box(lp, tt, rr, 0.09, 2.1, 0.09, [0.16, 0.17, 0.19]);
      ch(i).box(up(lp, 1.85), tt, rr, 0.14, 0.95, 0.72, [0.05, 0.05, 0.06]);
      ch(i).box([lp[0] - tt[0] * 0.08, lp[1] + 1.94, lp[2] - tt[1] * 0.08], tt, rr, 0.04, 0.76, 0.56, [0.12, 0.88, 0.36], {}, theme.night ? 1.15 : 0.45);
    }
    taken.push([p[0], p[2], 5]);
    t.posts.push(marshal(s + 4.2, sd * (lim(i, sd) + 1.1), [0.92, 0.32, 0.05]));
    if (R() < 0.6) marshal(s + 5.6, sd * (lim(i, sd) + 1.1), [0.92, 0.32, 0.05]);
    // what stands behind the rails: a rescue van at some posts, campers in a row at others
    if (vans % 2 === 0) van(s + 13, sd, 5.4, [0.86, 0.86, 0.83], [0.75, 0.1, 0.05], 5.4, 2.5);
    if (vans % 3 === 1)
      for (let k = 0; k < 5; k++)
        van(
          c.b + 24 + k * 9.5,
          sd,
          13 + 2 * (k % 2),
          [0.84, 0.83, 0.79],
          [
            [0.12, 0.25, 0.5],
            [0.6, 0.32, 0.1],
            [0.3, 0.33, 0.3],
          ][k % 3],
          6.4,
          2.9,
        );
    vans++;
    if (R() < 0.55) {
      const q = at(c.s + 12, sd * (lim(i, sd) + 6.5)),
        t2 = [o.tx, o.tz],
        r2 = [-o.tz, o.tx],
        b = ch(Math.round(t.wrap(c.s) / t.ds));
      if (land.near(q[0], q[2]).edge > 4) {
        for (const [u, v] of [
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ])
          b.box(
            [q[0] + t2[0] * u + r2[0] * v, q[1] - 0.6, q[2] + t2[1] * u + r2[1] * v],
            t2,
            r2,
            0.09,
            5.2,
            0.09,
            [0.55, 0.57, 0.6],
          );
        for (const h of [1.6, 3.1, 4.4]) b.box(up(q, h), t2, r2, 2.2, 0.1, 2.2, [0.42, 0.44, 0.47]);
        b.box(up(q, 4.5), t2, r2, 0.34, 1.5, 0.34, [0.12, 0.12, 0.15]);
        b.box(up(q, 5.6), r2, t2, 0.9, 0.34, 0.36, [0.16, 0.17, 0.2]);
        taken.push([q[0], q[2], 5]);
      }
    }
  }
  // --- houses on the land around, and one landmark per circuit
  const H = {
    tuscany: [26, '#c9a679', '#9c4f33'],
    catalan: [18, '#d8cdb8', '#a55a3a'],
    alpine: [22, '#d9d0bf', '#5b4030'],
    england: [14, '#a86a50', '#4b4a50'],
    algarve: [24, '#ece8df', '#b05f3e'],
    tropic: [10, '#d5cfc0', '#7a3f35'],
    texas: [10, '#c4b59c', '#6d6a68'],
    sintra: [26, '#ece6da', '#b0603f'],
    emilia: [28, '#d3a878', '#9a5136'],
    nivernais: [14, '#d6ccb8', '#5a4c48'],
    lombardy: [8, '#d9b98a', '#8d4c36'],
  }[t.data.theme];
  const LB = new Builder(),
    box = land.box;
  if (H)
    for (let q = 0, made = 0; q < 400 && made < H[0]; q++) {
      const x = box[0] - 320 + R() * (box[1] - box[0] + 640),
        z = box[2] - 320 + R() * (box[3] - box[2] + 640),
        n = land.near(x, z);
      if (n.out < 95 || n.out > 520) continue;
      made++;
      const y = land.h(x, z, n) - 0.6,
        a = R() * 3.14,
        tt = [Math.cos(a), Math.sin(a)],
        rr = [-tt[1], tt[0]],
        l = 9 + R() * 9,
        w = 7 + R() * 4,
        h = 4.5 + R() * 3.5,
        c = lin(H[1]),
        k = 0.8 + R() * 0.3,
        rf = lin(H[2]);
      LB.box([x, y, z], tt, rr, l, h, w, [c.x * k, c.y * k, c.z * k]);
      const P = (u, v, e) => [x + tt[0] * u + rr[0] * v, y + e, z + tt[1] * u + rr[1] * v],
        L2 = l / 2 + 0.5,
        W2 = w / 2 + 0.6,
        rh = h + w * 0.38,
        C = [rf.x, rf.y, rf.z];
      LB.quad(P(-L2, -W2, h - 0.2), P(L2, -W2, h - 0.2), P(L2, 0, rh), P(-L2, 0, rh), C);
      LB.quad(P(L2, W2, h - 0.2), P(-L2, W2, h - 0.2), P(-L2, 0, rh), P(L2, 0, rh), C);
      for (const e of [-l / 2, l / 2])
        LB.quad(P(e, -w / 2, h), P(e, w / 2, h), P(e, 0, rh), P(e, 0, rh), [c.x * k, c.y * k, c.z * k]);
      for (let g = 0; g < 3; g++)
        for (const f of [-1, 1])
          LB.quad(
            P(-l * 0.3 + g * l * 0.3 - 0.5, f * (w / 2 + 0.04), h * 0.45),
            P(-l * 0.3 + g * l * 0.3 + 0.5, f * (w / 2 + 0.04), h * 0.45),
            P(-l * 0.3 + g * l * 0.3 + 0.5, f * (w / 2 + 0.04), h * 0.75),
            P(-l * 0.3 + g * l * 0.3 - 0.5, f * (w / 2 + 0.04), h * 0.75),
            [0.1, 0.12, 0.15],
          );
      taken.push([x, z, 13]);
    }
  const clear = (s, sd, e0, need) => {
    for (let e = e0; e < 170; e += 8) {
      const i = Math.round(t.wrap(s) / t.ds) % t.n,
        p = at(s, sd * (lim(i, sd) + e));
      if (land.near(p[0], p[2]).edge > need) return [p[0], land.h(p[0], p[2]) - 0.5, p[2]];
    }
    return null;
  };
  const ring = (c, r0, y0, r1, y1, n, col, em = 0) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.2832,
        b = ((i + 1) / n) * 6.2832,
        P = (r, y, q) => [c[0] + Math.cos(q) * r, c[1] + y, c[2] + Math.sin(q) * r];
      LB.quad(P(r0, y0, b), P(r0, y0, a), P(r1, y1, a), P(r1, y1, b), col, CELL.white, em);
    }
  };
  if (t.id === 'sepang')
    for (let k = 0; k < 11; k++) {
      const s = -190 + k * 38,
        c = clear(s, -pitSide, 34, 14);
      if (!c) continue;
      ring(c, 0.7, 0, 0.7, 24, 8, [0.8, 0.8, 0.82]);
      ring(c, 0.8, 20, 15, 29, 14, [0.93, 0.93, 0.9]);
      ring(c, 15, 29, 15.2, 28.4, 14, [0.7, 0.7, 0.7]);
      taken.push([c[0], c[2], 17]);
    }
  if (t.id === 'spielberg') {
    const s = 2700,
      i = Math.round(s / t.ds),
      c = clear(s, -Math.sign(t.k[i] || 1), 30, 26);
    if (c) {
      for (let k = 0; k < 22; k++) {
        const a = (k / 22) * Math.PI,
          b = ((k + 1) / 22) * Math.PI,
          P = (q, o, w) => [c[0] + Math.cos(q) * (17 + o), c[1] + Math.sin(q) * (24 + o), c[2] + w];
        for (const w of [-1.6, 1.6]) LB.quad(P(a, 0, w), P(b, 0, w), P(b, 2.4, w), P(a, 2.4, w), [0.42, 0.24, 0.13]);
        LB.quad(P(a, 2.4, -1.6), P(b, 2.4, -1.6), P(b, 2.4, 1.6), P(a, 2.4, 1.6), [0.52, 0.3, 0.16]);
        LB.quad(P(a, 0, -1.6), P(b, 0, -1.6), P(b, 0, 1.6), P(a, 0, 1.6), [0.3, 0.17, 0.1]);
      }
      taken.push([c[0], c[2], 24]);
    }
  }
  // some things light up after dark
  const glow = (from, v) => {
    if (theme.night) for (let k = from + 3; k < LB.c.length; k += 4) LB.c[k] = v;
  };
  const n0 = LB.c.length;
  if (t.id === 'silverstone' || t.id === 'mugello')
    for (let k = 0; k < 4; k++) {
      const c = [box[0] + (box[1] - box[0]) * (R() * 1.4 - 0.2), 95 + R() * 110, box[2] + (box[3] - box[2]) * (R() * 1.4 - 0.2)],
        q = [
          ['#c8161d', '#f2c21a'],
          ['#0d3b9e', '#ffffff'],
          ['#f26a1b', '#17181c'],
          ['#1c7a3a', '#d9e021'],
        ][k].map(lin);
      const pr = [
        [1.6, -9],
        [5, -5],
        [8.2, 1],
        [8.8, 5],
        [7.2, 9.5],
        [4, 12.2],
        [0.1, 13],
      ];
      for (let j = 0; j < pr.length - 1; j++)
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * 6.2832,
            b = ((i + 1) / 16) * 6.2832,
            P = (r, y, w) => [c[0] + Math.cos(w) * r, c[1] + y, c[2] + Math.sin(w) * r],
            m = q[(i >> 1) & 1];
          LB.quad(
            P(pr[j][0], pr[j][1], b),
            P(pr[j][0], pr[j][1], a),
            P(pr[j + 1][0], pr[j + 1][1], a),
            P(pr[j + 1][0], pr[j + 1][1], b),
            [m.x, m.y, m.z],
          );
        }
      LB.box([c[0], c[1] - 13.5, c[2]], [1, 0], [0, 1], 1.8, 1.6, 1.8, [0.32, 0.2, 0.1]);
    }
  glow(n0, 0.8); // balloons
  const sun = U.uSun.value;
  // where the lap crosses over itself: a deck, walls that carry it, and its shade on the road below
  if (t.over) {
    const [s0, s1] = t.over,
      lo = t.at(s0, 0, {}),
      hi = t.at(s1, 0, {}),
      half = hw + 8,
      wall = [0.5, 0.5, 0.48],
      i0 = Math.round(s0 / t.ds) % t.n,
      i1 = Math.round(s1 / t.ds) % t.n;
    for (const sd of [-1, 1]) {
      // edge beam with a painted band, from wall to wall
      const a = t.at(s1, sd * (lim(i1, sd) + 0.32), {}),
        u = q => Math.abs(-(a.x + hi.tx * q - lo.x) * lo.tz + (a.z + hi.tz * q - lo.z) * lo.tx) < hw + 3.6;
      let e0 = -30,
        e1 = 30;
      while (!u(e0) && e0 < 30) e0 += 0.5;
      while (!u(e1) && e1 > -30) e1 -= 0.5;
      const mid = (e0 + e1) / 2,
        beam = (out, y, l, h, w, col) =>
          LB.box(
            [a.x + hi.tx * mid - hi.tz * sd * out, y, a.z + hi.tz * mid + hi.tx * sd * out],
            [hi.tx, hi.tz],
            [-hi.tz, hi.tx],
            l,
            h,
            w,
            col,
          );
      beam(0, hi.y - 1.45, e1 - e0, 1.75, 0.55, [0.62, 0.62, 0.6]);
      beam(0.3, hi.y - 0.95, e1 - e0 - 1.5, 0.75, 0.06, [0.62, 0.05, 0.04]);
      // abutment, just as long as the deck above it
      const dd = sd * (lim(i0, sd) + 0.6),
        w = t.at(s0, dd, {}),
        v = q => Math.abs(-(w.x + lo.tx * q - hi.x) * hi.tz + (w.z + lo.tz * q - hi.z) * hi.tx) < hw + 3;
      let q0 = -30,
        q1 = 30;
      while (!v(q0) && q0 < 30) q0 += 0.5;
      while (!v(q1) && q1 > -30) q1 -= 0.5;
      const c = t.at(s0, dd + sd * 2.75, {}),
        m = (q0 + q1) / 2;
      LB.box([c.x + lo.tx * m, lo.y - 1, c.z + lo.tz * m], [lo.tx, lo.tz], [-lo.tz, lo.tx], q1 - q0 + 2, hi.y - lo.y, 5.5, wall);
      // wing walls: they fall away from each end of it and hold the bank back
      for (const [q, k] of [
        [q0 - 1, -1],
        [q1 + 1, 1],
      ]) {
        const N = 6,
          at = (u, y) => {
            const l = q + k * u * 15,
              o = sd * (u * u * 4.5 - 0.25);
            return [w.x + lo.tx * l - lo.tz * o, y, w.z + lo.tz * l + lo.tx * o];
          },
          top = u => lo.y + 0.9 + (hi.y - lo.y - 0.9) * (1 - u) ** 1.15;
        for (let j = 0; j < N; j++) {
          const a = j / N,
            b = (j + 1) / N,
            A = at(a, lo.y - 1.5),
            B = at(b, lo.y - 1.5),
            C = at(b, top(b)),
            D = at(a, top(a));
          LB.quad(A, B, C, D, wall);
          LB.quad(B, A, D, C, wall);
        }
      }
    }
    // underside
    const U4 = (a, b) => {
      const p = t.at(s1 + a * half, b * (hw + 2), {});
      return [p.x, hi.y - 1.2, p.z];
    };
    LB.quad(U4(-1, -1), U4(1, -1), U4(1, 1), U4(-1, 1), [0.16, 0.16, 0.16]);
    LB.quad(U4(-1, 1), U4(1, 1), U4(1, -1), U4(-1, -1), [0.16, 0.16, 0.16]);
    taken.push([lo.x, lo.z, 34]);
    // shade: straight below the deck, and where the sun throws it
    const p = [],
      a = [],
      ix = [],
      N = 60,
      M = 16,
      L0 = -lim(i0, -1),
      L1 = lim(i0, 1),
      f = (hi.y - lo.y) / Math.max(0.35, sun.y);
    for (let r = 0; r <= N; r++)
      for (let q = 0; q <= M; q++) {
        const d = L0 + ((L1 - L0) * q) / M,
          w = t.at(s0 + r - N / 2, d, {}),
          off = (x, z) => Math.abs(-(x - hi.x) * hi.tz + (z - hi.z) * hi.tx),
          soft = v => Math.max(0, Math.min(1, (hw + 2.3 - v) / 0.9 + 0.5));
        p.push(w.x, w.y + 0.03, w.z);
        a.push(1 - (1 - 0.5 * soft(off(w.x + sun.x * f, w.z + sun.z * f))) * (1 - 0.45 * soft(off(w.x, w.z))));
        if (r < N && q < M) {
          const k = r * (M + 1) + q;
          ix.push(k, k + 1, k + M + 1, k + 1, k + M + 2, k + M + 1);
        }
      }
    const sg = new T.BufferGeometry();
    sg.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    sg.setAttribute('aA', new T.Float32BufferAttribute(a, 1));
    sg.setIndex(ix);
    const m = new T.Mesh(
      sg,
      new T.ShaderMaterial({
        uniforms: U,
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -8,
        vertexShader:
          'attribute float aA; varying float vA; void main(){ vA=aA; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
        fragmentShader:
          'precision highp float; uniform float uRain; varying float vA; void main(){ gl_FragColor=vec4(0.,0.,0.,vA*(1.-.35*uRain)); }',
      }),
    );
    m.matrixAutoUpdate = false;
    m.renderOrder = 4;
    g.add(m);
  }
  // the big wheel of the amusement park next door
  if (t.id === 'suzuka') {
    const c = clear(5560, -1, 60, 34);
    if (c) {
      const P = (q, r, w) => [c[0] + Math.cos(q) * r * 0.8, c[1] + 30 + Math.sin(q) * r, c[2] + Math.cos(q) * r * 0.6 + w],
        wh = [0.85, 0.85, 0.87],
        K = 24,
        n1 = LB.c.length;
      for (let k = 0; k < K; k++) {
        const a = (k / K) * 6.2832,
          b = ((k + 1) / K) * 6.2832;
        for (const w of [-1.2, 1.2]) {
          LB.quad(P(a, 25.4, w), P(b, 25.4, w), P(b, 26, w), P(a, 26, w), wh);
          LB.quad(P(b, 25.4, w), P(a, 25.4, w), P(a, 26, w), P(b, 26, w), wh);
          LB.quad(P(a - 0.006, 0, w), P(a - 0.006, 26, w), P(a + 0.006, 26, w), P(a + 0.02, 0, w), wh);
          LB.quad(P(a + 0.02, 0, w), P(a + 0.006, 26, w), P(a - 0.006, 26, w), P(a - 0.006, 0, w), wh);
        }
        const q = P(a, 26.4, 0),
          col = [
            [0.75, 0.06, 0.05],
            [0.9, 0.62, 0.05],
            [0.05, 0.32, 0.62],
            [0.1, 0.45, 0.18],
          ][k & 3];
        LB.box([q[0], q[1] - 2.6, q[2]], [1, 0], [0, 1], 2.1, 2.3, 2.1, col);
      }
      glow(n1, 0.9);
      for (const w of [-4, 4])
        for (const x of [-9, 9])
          for (const e of [0, 1]) {
            const A = [c[0] + x, c[1] - 2, c[2] + w * 1.6],
              T0 = [c[0], c[1] + 30, c[2] + w * 0.4],
              v = [
                [A[0] - 0.6, A[1], A[2]],
                [A[0] + 0.6, A[1], A[2]],
                [T0[0] + 0.5, T0[1], T0[2]],
                [T0[0] - 0.5, T0[1], T0[2]],
              ];
            LB.quad(...(e ? v : v.reverse()), wh);
          }
      taken.push([c[0], c[2], 30]);
    }
  }
  // the ruined castle on its hill, a kilometre north of the start
  if (t.id === 'nurburgring') {
    const c = [330, 40, -1120],
      g = [0.075, 0.125, 0.05],
      rock = [0.36, 0.34, 0.31];
    ring(c, 540, -80, 250, 48, 28, g);
    ring(c, 250, 48, 95, 112, 28, [0.085, 0.135, 0.055]);
    ring(c, 95, 112, 34, 126, 28, [0.13, 0.15, 0.08]);
    ring(c, 34, 126, 0.1, 128, 20, [0.16, 0.16, 0.1]);
    ring(c, 10, 122, 9.4, 168, 14, rock);
    ring(c, 10.4, 164, 10.4, 169, 14, [0.42, 0.4, 0.36]);
    ring([c[0] - 24, c[1], c[2] + 12], 4.6, 118, 4.3, 138, 10, rock);
    ring([c[0] + 26, c[1], c[2] + 4], 4, 118, 3.8, 133, 10, rock);
    for (const [x, z, w, h] of [
      [-12, 14, 11, 8],
      [13, 15, 12, 6],
      [15, -8, 9, 11],
    ])
      LB.box([c[0] + x, c[1] + 120, c[2] + z], [1, 0], [0, 1], w, h, 1.4, rock);
  }
  // blocks of flats along the sea front, beyond the dunes
  if (t.id === 'zandvoort')
    for (let k = 0; k < 9; k++) {
      const x = -640 - 34 * k + R() * 30,
        z = 420 + k * 105 + R() * 40,
        h = 24 + R() * 34,
        q = 0.62 + R() * 0.16,
        y = land.h(x, z) - 4;
      const w = 24 + R() * 22;
      LB.box([x, y, z], [0.31, 0.95], [0.95, -0.31], w, h, 13, [q, q * 0.97, q * 0.9]);
      for (let j = 1; j < h / 3.4 - 1; j++)
        LB.box([x, y + 4 + j * 3.3, z], [0.31, 0.95], [0.95, -0.31], w - 2, 1.4, 13.3, [0.16, 0.2, 0.25]);
    }
  // the old banked oval, long out of use, standing in the woods
  if (t.id === 'monza') {
    const R0 = 330,
      cx = 445,
      cz = 150,
      N = 40;
    let last = null;
    for (let k = 0; k <= N; k++) {
      const a = Math.PI - 0.52 + (1.04 * k) / N,
        P = (r, h) => {
          const x = cx + Math.cos(a) * r,
            z = cz + Math.sin(a) * r;
          return [x, land.h(x, z) + h, z];
        },
        r = [P(R0 - 11, 0.1), P(R0 - 7, 0.9), P(R0 - 3, 3.2), P(R0, 6.6), P(R0 + 0.5, 6.6), P(R0 + 1.5, -1)],
        b = P(R0 - 5, 0),
        ok = [r[0], r[5]].every(p => land.near(p[0], p[2]).edge > 9);
      if (ok && last)
        for (let q = 0; q < 5; q++) {
          const s = q === 4 ? 0.42 : 0.6 - (k % 4 ? 0 : 0.1) + q * 0.02;
          for (const f of [0, 1])
            f
              ? LB.quad(last[q], r[q], r[q + 1], last[q + 1], [s, s * 0.98, s * 0.93])
              : LB.quad(r[q], last[q], last[q + 1], r[q + 1], [s, s * 0.98, s * 0.93]);
        }
      if (ok) taken.push([b[0], b[2], 11]);
      last = ok ? r : null;
    }
  }
  // --- behind the banks a dark line of trees closes the view: crowns side by side, and between them a plain dark shape. That is drawn ahead of the
  // ground, which it hides: the land behind it costs nothing any more
  const rows = [],
    line = [];
  if (theme.dense >= 0.75 && !/dunes|texas|desert/.test(t.data.theme)) {
    const tall = theme.trees.filter(k => k[2] > 7),
      wt = tall.reduce((a, k) => a + k[3], 0),
      leaf = theme.leaf || [1, 1, 1],
      low = [0.05 * leaf[0], 0.052 * leaf[1], 0.022 * leaf[2]];
    for (const sd of [-1, 1]) {
      let last = null,
        b = null,
        run = 0;
      for (let i = 0; i <= t.n; i++) {
        if (i % CH === 0) rows.push((b = new Builder()));
        const k = i % t.n,
          p = at(k * t.ds, sd * (lim(k, sd) + 28 + 34 * fbm2(k * 0.021 + 5, sd * 9 + 2, 2))),
          n = land.near(p[0], p[2]);
        if (
          fbm2((k * t.ds) / 130 + 11, sd * 5 + 3, 2) < 0.62 - 0.16 * theme.dense ||
          n.edge < 22 ||
          (theme.water && n.out > 50) ||
          taken.some(q => (q[0] - p[0]) ** 2 + (q[1] - p[2]) ** 2 < (q[2] + 8) ** 2)
        ) {
          last = null;
          continue;
        }
        p[1] = land.h(p[0], p[2], n) - 0.6;
        if (last) {
          b.quad(up(last, -1), up(p, -1), up(p, 4.6), up(last, 4.6), low);
          const l = Math.hypot(p[0] - last[0], p[2] - last[2]);
          for (run += l; run > 0; run -= 4.4 + R() * 3) {
            const f = Math.min(1, run / l);
            let u = R() * wt,
              m = 0;
            while (u > tall[m][3]) u -= tall[m++][3];
            line.push([
              p[0] + (last[0] - p[0]) * f + R() - 0.5,
              p[1] + (last[1] - p[1]) * f,
              p[2] + (last[2] - p[2]) * f + R() - 0.5,
              (tall[m][1] + (tall[m][2] - tall[m][1]) * R()) * 0.9,
              tall[m][0],
            ]);
          }
        }
        last = p;
      }
    }
  }
  const marks = land.marks.build(taken),
    near = t.over ? [...B, LB] : B; // the bridge at a crossing needs the light of the lamps
  if (!t.over) marks.push(LB);
  // --- floodlights for a night race; where they are part of the circuit they stand unlit by day
  const lamps = [],
    aims = []; // where each one points
  if (theme.night || theme.masts)
    for (let s = 0; s < t.len; s += 58)
      for (const sd of [-1, 1]) {
        const i = Math.round(s / t.ds) % t.n;
        if ((Math.round(s / 58) & 1) === (sd > 0 ? 1 : 0)) continue;
        const p = at(s, sd * (lim(i, sd) + 4)),
          tt = [o.tx, o.tz],
          rr = [-o.tz * sd, o.tx * sd],
          b = ch(i),
          H = 15;
        if (land.near(p[0], p[2]).edge < 2) continue;
        b.box(up(p, -1), tt, rr, 0.3, H + 1, 0.3, [0.3, 0.31, 0.33]);
        const h = up(p, H);
        h[0] -= rr[0] * 1;
        h[2] -= rr[1] * 1;
        const n0 = b.c.length;
        b.box(h, tt, rr, 5, 0.9, 0.5, [1, 1, 1]);
        taken.push([p[0], p[2], 6]);
        if (!theme.night) continue;
        for (let k = n0 + 3; k < b.c.length; k += 4) b.c[k] = 7;
        lamps.push(h);
        aims.push(at(s, sd * (hw * 0.5 + lim(i, sd) * 0.12)));
      }
  {
    const full = L => L.filter(b => b.i.length).map(b => b.geometry()),
      solid = new Pack(full(near), mat),
      wire = full(F);
    solid.renderOrder = -1; // before the ground, which it hides a good part of
    g.add(solid);
    const plain = new T.ShaderMaterial({
        uniforms: U,
        side: T.DoubleSide,
        vertexShader: look.marksAt,
        fragmentShader: look.marks,
      }),
      wood = full(rows);
    if (wood.length) {
      const m = new Pack(wood, plain);
      m.renderOrder = -0.5;
      g.add(m);
    }
    if (marks.length) {
      const m = new Pack(full(marks), plain);
      m.renderOrder = 45; // after whatever stands in front of them, before the sky behind
      g.add(m);
    }
    if (wire.length) {
      const f = new Pack(wire, fmat);
      f.renderOrder = 100;
      g.add(f);
    }
  }
  if (lamps.length) {
    g.add(glows(lamps));
    g.userData.lamps = lamps;
    pools(t, lamps, aims, land.box);
  }
  const cm = casts?.mesh();
  if (cm) g.add(cm);
  g.add(buildTrees(track, theme, land, tex, taken, R, line));
  if (casts) shadeStrips(track, casts);
  return g;
}
// The light on the ground, drawn once from above: a wide pool in front of every mast, nothing out in the fields.
function pools(t, ps, aims, [x0, x1, z0, z1]) {
  const m = 150,
    W = x1 - x0 + 2 * m,
    H = z1 - z0 + 2 * m,
    c = Math.max(5, Math.max(W, H) / 512),
    w = Math.ceil(W / c),
    h = Math.ceil(H / c),
    a = new Float32Array(w * h),
    far = 95,
    R = 400;
  // dx, dz: the way the light leans, l metres long
  const pool = (cx, cz, dx, dz, l, k) => {
    for (let j = Math.max(0, ((cz - far - z0 + m) / c) | 0); j < Math.min(h, (cz + far - z0 + m) / c); j++)
      for (let i = Math.max(0, ((cx - far - x0 + m) / c) | 0); i < Math.min(w, (cx + far - x0 + m) / c); i++) {
        const x = (i + 0.5) * c + x0 - m - cx,
          z = (j + 0.5) * c + z0 - m - cz,
          u = (x * dx + z * dz) / (1 + l / 60),
          v = z * dx - x * dz,
          d = u * u + v * v;
        a[j * w + i] += k * Math.pow(R / (R + d), 1.5) * Math.max(0, 1 - d / (far * far));
      }
  };
  ps.forEach((p, i) => {
    const dx = aims[i][0] - p[0],
      dz = aims[i][2] - p[2],
      l = Math.hypot(dx, dz) || 1;
    pool(p[0] + dx * 0.62, p[2] + dz * 0.62, dx / l, dz / l, l, 1.08);
  });
  // no stretch of road is left in the dark where masts had to be skipped
  for (let i = 0; i < t.n; i += Math.round(24 / t.ds)) {
    const l = a[(((t.z[i] - z0 + m) / c) | 0) * w + (((t.x[i] - x0 + m) / c) | 0)];
    if (l < 0.75) pool(t.x[i], t.z[i], 1, 0, 0, 0.8 - l);
  }
  const px = new Uint8Array(w * h);
  for (let i = 0; i < px.length; i++) px[i] = Math.min(255, (0.03 + a[i]) * 127.5);
  U.uLamp.value?.dispose();
  const q = new T.DataTexture(px, w, h, 1028); // one channel
  q.magFilter = q.minFilter = 1006; // linear
  q.unpackAlignment = 1;
  q.needsUpdate = true;
  U.uLamp.value = q;
  U.uLampB.value.set(x0 - m, z0 - m, 1 / (w * c), 1 / (h * c));
}
function glows(ps) {
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('iP', new T.InstancedBufferAttribute(new Float32Array(ps.flat()), 3));
  g.instanceCount = ps.length;
  const m = new T.Mesh(
    g,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `attribute vec3 iP; varying vec2 v; void main(){ v=position.xy; vec4 p=viewMatrix*vec4(iP,1.); p.xy+=position.xy*(6.5+length(p.xyz)*.016); p.z+=2.; gl_Position=projectionMatrix*p; }`,
      fragmentShader: `varying vec2 v; void main(){ float r=length(v); float a=pow(max(0.,1.-r),3.)*.55+pow(max(0.,1.-r*2.6),2.)*.65; gl_FragColor=vec4(mix(vec3(1.,.74,.44),vec3(1.,.97,.90),min(1.,a*1.8))*a,1.); }`,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = 120;
  return m;
}

function buildTrees(t, th, land, tex, taken, R, line) {
  const g = new T.Group(),
    buckets = new Map(),
    [x0, x1, z0, z1] = land.box,
    pad = 420,
    tot = th.trees.reduce((a, b) => a + b[3], 0),
    casts = [];
  let made = 0;
  const want = 5200 * th.dense,
    sun = U.uSun.value;
  for (let q = 0; q < want; q++) {
    let x, z;
    if (q % 3 === 0) {
      x = x0 - pad + R() * (x1 - x0 + 2 * pad);
      z = z0 - pad + R() * (z1 - z0 + 2 * pad);
    } else {
      const i = (R() * t.n) | 0,
        sd = R() < 0.5 ? -1 : 1,
        lim = t.hw + (sd < 0 ? t.rl[i] : t.rr[i]),
        e = lim + 7 + R() * R() * 90;
      x = t.x[i] - t.tz[i] * sd * e;
      z = t.z[i] + t.tx[i] * sd * e;
    }
    const cl = fbm2(x / 150 + 3, z / 150 + 8, 3);
    if (cl < (q % 3 === 0 ? 0.5 : 0.455) - (th.wood || 0) + R() * 0.08) continue;
    const n = land.near(x, z);
    if (n.out < 6.5 || n.edge < 5) continue;
    if (line.length && n.out > 72 && R() < 0.65) continue; // the line of trees stands in front of these
    if (taken.some(k => (k[0] - x) ** 2 + (k[1] - z) ** 2 < k[2] * k[2])) continue;
    let u = R() * tot,
      k = 0;
    while (u > th.trees[k][3]) u -= th.trees[k++][3];
    const [cell, a, b] = th.trees[k],
      h = a + (b - a) * R(),
      y = land.h(x, z, n) - 0.25,
      key = `${Math.floor(x / 380)},${Math.floor(z / 380)}`;
    if (!buckets.has(key)) buckets.set(key, []);
    const sl = (h / Math.max(0.35, sun.y)) * Math.hypot(sun.x, sun.z),
      dark = n.out < 46 && !th.night && !(th.wood && R() < 0.5),
      ys = [];
    if (dark) {
      casts.push([x, z, h, sl, n.i]);
      const qx = ((sun.x / Math.hypot(sun.x, sun.z)) * sl) / 7,
        qz = ((sun.z / Math.hypot(sun.x, sun.z)) * sl) / 7;
      // two edges, eight steps along each
      const ex = (sun.z / Math.hypot(sun.x, sun.z)) * h * 0.4,
        ez = (-sun.x / Math.hypot(sun.x, sun.z)) * h * 0.4;
      for (const e of [-1, 1]) for (let k = 0; k < 8; k++) ys.push(shadowY(t, land, x - qx * k + ex * e, z - qz * k + ez * e));
    }
    buckets.get(key).push([x, y, z, h, cell, 0.78 + R() * 0.42, R() < 0.5 ? -1 : 1, sl, ys]);
    made++;
  }
  shadeRoad(t, casts, sun);
  for (const q of line) {
    const key = `${Math.floor(q[0] / 380)},${Math.floor(q[2] / 380)}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push([...q, 0.62 + R() * 0.3, R() < 0.5 ? -1 : 1, 0, 0]);
  }
  // spectators on the banks near the corners
  const add = (x, y, z, h, cell, v) => {
    const key = `${Math.floor(x / 380)},${Math.floor(z / 380)}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push([x, y, z, h, cell, v, R() < 0.5 ? -1 : 1, 0, 0]);
  };
  const o = {};
  for (const c of t.data.corners)
    for (const sd of [-c.d, c.d]) {
      if (R() < (sd === c.d ? 0.55 : 0.12)) continue;
      const a = c.a - 25 - R() * 30,
        b = c.b + 10 + R() * 50;
      t.stands.push({ s: t.wrap((a + b) / 2), d: sd, l: b - a });
      for (let s = a; s < b; s += 6.5 + R() * 5) {
        const i = Math.round(t.wrap(s) / t.ds) % t.n,
          lim = t.hw + (sd < 0 ? t.rl[i] : t.rr[i]);
        for (let q = 0; q < 3; q++) {
          if (R() < 0.34 + q * 0.18) continue;
          const e = 5.5 + q * 4.2 + R() * 3;
          t.at(s + R() * 4, sd * (lim + e), o);
          const n = land.near(o.x, o.z);
          if (n.edge < 4.2 || taken.some(k => (k[0] - o.x) ** 2 + (k[1] - o.z) ** 2 < (k[2] + 1) ** 2)) continue;
          add(o.x, land.h(o.x, o.z, n) - 0.05, o.z, 10, [12, 14, 12, 14, 13, 15][(R() * 6) | 0], 0.85 + R() * 0.3);
          made++;
        }
      }
    }
  const mk = sh =>
    new T.ShaderMaterial({
      uniforms: { ...U, uMap: { value: tex.trees }, uLeaf: { value: new T.Vector3(...(th.leaf || [1, 1, 1])) } },
      transparent: sh,
      depthWrite: !sh,
      alphaToCoverage: true,
      side: T.DoubleSide,
      polygonOffset: sh,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -12,
      ...(sh
        ? {
            ...DARKEN,
          }
        : { blending: 5, blendSrc: 201, blendDst: 200, blendSrcAlpha: 200, blendDstAlpha: 201 }), // soft edges must not make the picture itself see-through
      defines: sh ? { SH: 1 } : {},
      vertexShader: `precision highp float; attribute vec4 iA; attribute vec4 iB; uniform sampler2D uNoi; uniform float uCloud,uNight,uRain; varying float vCl;
varying vec2 vU,vL; varying float vT,vH,vC,vSh,vB; uniform float uMove; varying vec3 vW; uniform vec3 uSun; uniform float uTime; ${look.AIR_IN} ${DRIFT}
void main(){ vec3 p; vCl=drift(iA.xz); vec2 q=position.xy; if(iB.x>11.5) q.y*=.52; else if(iB.x>8.5&&iB.x<10.5) q.y*=.5; vH=q.y;
#ifdef SH
 vec2 sd=-normalize(uSun.xz), sr=vec2(-sd.y,sd.x); float L=iA.w/max(.35,uSun.y)*length(uSun.xz); p=vec3(iA.x+sr.x*q.x*iA.w+sd.x*q.y*L,position.z,iA.z+sr.y*q.x*iA.w+sd.y*q.y*L);
#else
 vec2 v=normalize(cameraPosition.xz-iA.xz); vec2 r=vec2(v.y,-v.x); float sw=iB.x>11.5?0.:sin(uTime*1.3+iA.x*.3)*.012*q.y*q.y; p=vec3(iA.x+r.x*(q.x+sw)*iA.w,iA.y+q.y*iA.w,iA.z+r.y*(q.x+sw)*iA.w);
 vec2 sh=normalize(uSun.xz+1e-4); vL=iB.x>11.5||uNight>.5?vec2(0.):vec2(dot(sh,r)*q.x*2.6,dot(sh,v)); // which side of the crown the sun is on
#endif
 float c=iB.x; vC=c; vec2 u=vec2((q.x*iB.z+.5)*.984+.008,q.y*.984+.008); vU=vec2((mod(c,4.)+u.x)/4.,1.-(floor(c/4.)+1.-u.y)/4.); vT=iB.y; vW=p; vSh=1.;
 // how far it runs across the picture while the shutter is open: close by and to the side, a blur; ahead and far off, nothing
 { vec3 e=vW-cameraPosition; float D=max(length(e),2.), z=dot(e,vec3(viewMatrix[0].z,viewMatrix[1].z,viewMatrix[2].z))/D; vB=clamp(log2(1.+uMove*.8*sqrt(max(0.,1.-z*z))/D)-.5,0.,1.6); } ${sh ? '{ vec3 t=vW-cameraPosition; float D=length(t); t/=D; float g=max(dot(vec3(t.x,-t.y,t.z),uSun),0.); g*=g*g; vSh=1.-(.42+.24*g*g*(1.-smoothstep(.45,.8,uCloud)))*max(0.,1.-1.12*uRain)*(1.-smoothstep(130.,220.,D)); }' : ''} ${look.AIR_AT} gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: sh
        ? `precision highp float; uniform sampler2D uMap; varying vec2 vU; varying float vH,vSh; void main(){
 // skip texture fetch and blending once distant shadows have faded out
 if(vSh>.995) discard;
 // the higher the branch, the softer its shadow. Coverage counts each sample once, so shadows that overlap don't add up
 float a=texture2D(uMap,vU,.5+vH*2.6).a, w=.10+.55*vH, k=clamp((a-.45)/max(fwidth(a),w)+.5,0.,1.); k+=(fract(52.98*fract(dot(floor(gl_FragCoord.xy),vec2(.0671,.00584))))-.5)*.22*step(.02,k)*step(k,.98); if(k<.12) discard; gl_FragColor=vec4(vec3(vSh),k); }`
        : look.trees,
    });
  const mt = mk(false),
    ms = mk(true);
  // every tree is a flat picture that turns to face you: four corners, each knowing the whole tree
  const quads = (L, corners, ix, at) => {
      const n = corners.length,
        P = new Float32Array(L.length * n * 3),
        A = new Float32Array(L.length * n * 4),
        B = new Float32Array(L.length * n * 4),
        I = new Uint32Array(L.length * ix.length);
      L.forEach((q, i) => {
        for (let k = 0; k < n; k++) {
          const v = i * n + k;
          P.set([corners[k][0], corners[k][1], at ? at(q, k) : 0], v * 3);
          A.set([q[0], q[1], q[2], q[3]], v * 4);
          B.set([q[4], q[5], q[6], q[7]], v * 4);
        }
        for (let k = 0; k < ix.length; k++) I[i * ix.length + k] = ix[k] + i * n;
      });
      const ge = new T.BufferGeometry();
      ge.setAttribute('position', new T.BufferAttribute(P, 3));
      ge.setAttribute('iA', new T.BufferAttribute(A, 4));
      ge.setAttribute('iB', new T.BufferAttribute(B, 4));
      ge.setIndex(new T.BufferAttribute(I, 1));
      return ge;
    },
    card = [
      [-0.5, 0],
      [0.5, 0],
      [0.5, 1],
      [-0.5, 1],
    ],
    strip = [],
    six = [],
    crowns = [],
    shadows = [];
  // shadows lie on the ground in seven steps, so they follow banks, ditches and the road
  for (let k = 0; k < 8; k++) {
    strip.push([-0.5, k / 7], [0.5, k / 7]);
    if (k < 7) six.push(k * 2, k * 2 + 1, k * 2 + 3, k * 2, k * 2 + 3, k * 2 + 2);
  }
  for (const L of buckets.values()) {
    const c = new T.Vector3();
    for (const q of L) c.add(new T.Vector3(q[0], q[1] + 6, q[2]));
    c.divideScalar(L.length);
    let r = 0;
    for (const q of L) r = Math.max(r, Math.hypot(q[0] - c.x, q[2] - c.z) + 34);
    const ge = quads(L, card, [0, 1, 2, 0, 2, 3]);
    ge.boundingSphere = new T.Sphere(c, r);
    crowns.push(ge);
    const D = L.filter(q => q[8]?.length);
    if (D.length) {
      // the heights were taken along the two edges of the shadow; the picture is a little wider than that
      const gs = quads(D, strip, six, (q, k) => {
        const st = k >> 1,
          a = q[8][st],
          b = q[8][st + 8];
        return a + (b - a) * (k & 1 ? 1.125 : -0.125);
      });
      gs.boundingSphere = new T.Sphere(c, r + 30);
      shadows.push(gs);
    }
  }
  if (crowns.length) g.add(new Pack(crowns, mt));
  if (shadows.length) {
    const s = new Pack(shadows, ms);
    s.renderOrder = 5;
    s.reach = 320 ** 2; // where they have faded out
    s.onBeforeRender = function (...a) {
      // under a sky full of rain there is no sun to cast one
      if (U.uRain.value > 0.97) this._multiDrawCount = 0;
      else Pack.prototype.onBeforeRender.apply(this, a);
    };
    g.add(s);
  }
  g.userData.count = made;
  return g;
}
// how deep in tree shade each stretch of road is, so riders flicker through light and dark like the ground does
function shadeRoad(t, casts, sun) {
  const M = 9,
    S = (t.shade = new Float32Array(t.n * M)),
    q = Math.hypot(sun.x, sun.z) || 1,
    dx = -sun.x / q,
    dz = -sun.z / q,
    W = t.hw + 5;
  t.shadeW = W;
  for (const [x, z, h, sl, i0] of casts) {
    const m = Math.min(60, Math.ceil(sl / t.ds) + 6);
    for (let k = -m; k <= m; k++) {
      const i = (((i0 + k) % t.n) + t.n) % t.n;
      for (let j = 0; j < M; j++) {
        const d = ((j / (M - 1)) * 2 - 1) * W,
          px = t.x[i] - t.tz[i] * d - x,
          pz = t.z[i] + t.tx[i] * d - z,
          a = (px * dx + pz * dz) / sl + 0.8 / h,
          c = (-px * dz + pz * dx) / h,
          e = Math.hypot((a - 0.62) / 0.37, c / 0.33),
          v = Math.max(0, Math.min(1, (1.12 - e) * 3));
        if (v > S[i * M + j]) S[i * M + j] = v;
      }
    }
  }
}
// the same for the shadows of stands, walls and gantries, from the strips laid on the ground
function shadeStrips(t, c) {
  const M = 9,
    S = t.shade,
    H = (t.hard = new Float32Array(S.length)), // these alone: they are solid, where trees let light through
    W = t.shadeW,
    G = 12,
    cell = new Map(),
    { p, e, i: ix } = c;
  for (let i = 0; i < t.n; i++)
    for (let j = 0; j < M; j++) {
      const d = ((j / (M - 1)) * 2 - 1) * W,
        x = t.x[i] - t.tz[i] * d,
        z = t.z[i] + t.tx[i] * d,
        k = `${Math.floor(x / G)},${Math.floor(z / G)}`;
      if (!cell.has(k)) cell.set(k, []);
      cell.get(k).push([x, z, i * M + j]);
    }
  for (let q = 0; q < ix.length; q += 3) {
    const [A, B, C] = [ix[q], ix[q + 1], ix[q + 2]],
      ax = p[A * 3],
      az = p[A * 3 + 2],
      bx = p[B * 3] - ax,
      bz = p[B * 3 + 2] - az,
      cx = p[C * 3] - ax,
      cz = p[C * 3 + 2] - az,
      D = bx * cz - bz * cx;
    if (Math.abs(D) < 1e-6) continue;
    const X = [0, bx, cx].map(v => v + ax),
      Z = [0, bz, cz].map(v => v + az);
    for (let gx = Math.floor(Math.min(...X) / G); gx <= Math.max(...X) / G; gx++)
      for (let gz = Math.floor(Math.min(...Z) / G); gz <= Math.max(...Z) / G; gz++)
        for (const [x, z, k] of cell.get(`${gx},${gz}`) || []) {
          const u = ((x - ax) * cz - (z - az) * cx) / D,
            v = (bx * (z - az) - bz * (x - ax)) / D;
          if (u < 0 || v < 0 || u + v > 1) continue;
          const edge = e[A * 2] * (1 - u - v) + e[B * 2] * u + e[C * 2] * v;
          H[k] = Math.max(H[k], Math.min(1, edge / Math.max(0.05, e[A * 2 + 1])));
          S[k] = Math.max(S[k], H[k]);
        }
  }
}
export function shadeAt(t, b, S = t.shade) {
  if (!S || b.i < 0 || b.i === undefined) return 0;
  const i = b.i % t.n,
    X = b.x - t.x[i],
    Z = b.z - t.z[i],
    f = (X * t.tx[i] + Z * t.tz[i]) / t.ds,
    d = ((-X * t.tz[i] + Z * t.tx[i]) / t.shadeW) * 4 + 4,
    j = Math.max(0, Math.min(7.999, d)),
    k = j | 0,
    g = j - k,
    at = q => {
      const o = (((q % t.n) + t.n) % t.n) * 9 + k;
      return S[o] * (1 - g) + S[o + 1] * g;
    },
    i0 = Math.floor(i + f),
    h = i + f - i0;
  return at(i0) * (1 - h) + at(i0 + 1) * h;
}
function shadowY(t, land, x, z) {
  const n = land.near(x, z);
  let i = n.i,
    b = 1e9;
  for (let k = -4; k <= 4; k++) {
    const q = (n.i + k + t.n) % t.n,
      e = (x - t.x[q]) ** 2 + (z - t.z[q]) ** 2;
    if (e < b) {
      b = e;
      i = q;
    }
  }
  const X = x - t.x[i],
    Z = z - t.z[i],
    d = -X * t.tz[i] + Z * t.tx[i],
    lim = t.hw + (d < 0 ? t.rl[i] : t.rr[i]);
  return Math.abs(d) < lim ? t.heightAt(i * t.ds + X * t.tx[i] + Z * t.tz[i], d) + 0.05 : land.h(x, z, n) + 0.35;
}
