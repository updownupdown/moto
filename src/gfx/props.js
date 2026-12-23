// Trackside: barriers, tyre walls, fences, boards, stands, pit building, gantries, trees and their shadows.
import * as T from '../../vendor/three.min.js';
import { U, LIGHT, OUT, lin, rng, smooth, fbm2 } from './common.js';
// Invented sponsors only.
export const BRANDS = [['NORVANE', '#0e2a5c', '#ffffff'], ['QUILLON', '#d9e021', '#17181c'], ['TORVEX', '#b3161b', '#ffffff'], ['HALDREN', '#f2f2ee', '#12306b'], ['ZEPHRA', '#0b7a6f', '#ffffff'], ['LUMARK', '#f26a1b', '#ffffff'], ['PARALLAX TYRES', '#17181c', '#ffd21f'], ['OSTERA FUEL', '#ffffff', '#c3141c'], ['KESTRAN', '#3b1a66', '#ffffff'], ['BRIOVA', '#cfe3ee', '#0d3a57'], ['VANTRO OIL', '#ffd21f', '#1b1b1b'], ['MOTO', '#101114', '#ff4b2e']];
const AW = 2048, AH = 1024;
// atlas cells (x,y,w,h in px)
const CELL = { white: [2, 2, 28, 28], board: i => [(i % 4) * 512, 40 + (i / 4 | 0) * 128, 512, 128], tyre: [0, 440, 256, 128], pad: [256, 440, 256, 128], armco: [512, 440, 256, 128], glass: [768, 440, 256, 128], garage: [1024, 440, 256, 128], roof: [1280, 440, 256, 128], check: [1536, 440, 256, 128], n: i => [1792 + (i % 2) * 128, 440 + (i / 2 | 0) * 64, 128, 64], crowd: [0, 600, 1024, 400], seats: [1024, 600, 512, 200] };
export function makeAtlas(tex, theme) {
  const c = document.createElement('canvas'); c.width = AW; c.height = AH; const g = c.getContext('2d'), R = rng(5); g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 36);
  BRANDS.forEach(([n, bg, fg], i) => { const [x, y, w, h] = CELL.board(i); g.fillStyle = bg; g.fillRect(x, y, w, h); g.fillStyle = fg; g.font = `italic 900 ${n.length > 9 ? 54 : 78}px Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, x + w / 2, y + h / 2 + 4); g.globalAlpha = .9; g.fillRect(x + 18, y + 12, 60, 6); g.fillRect(x + w - 78, y + h - 18, 60, 6); g.globalAlpha = 1; });
  let [x, y, w, h] = CELL.tyre; g.fillStyle = '#0c0c0d'; g.fillRect(x, y, w, h); for (let r = 0; r < 4; r++) for (let i = 0; i < 6; i++) { const X = x + (i + .5) * w / 6, Y = y + (r + .5) * h / 4; g.fillStyle = r === 0 ? '#c9c6bd' : i % 2 ? '#232325' : '#1b1b1d'; g.beginPath(); g.roundRect(X - 20, Y - 14, 40, 28, 9); g.fill(); g.fillStyle = 'rgba(255,255,255,.10)'; g.fillRect(X - 16, Y - 12, 32, 4); }
  [x, y, w, h] = CELL.pad; for (let i = 0; i < 4; i++) { g.fillStyle = theme.pad[i % theme.pad.length]; g.fillRect(x + i * 64, y, 64, h); const q = g.createLinearGradient(x + i * 64, 0, x + i * 64 + 64, 0); q.addColorStop(0, 'rgba(0,0,0,.35)'); q.addColorStop(.25, 'rgba(255,255,255,.12)'); q.addColorStop(1, 'rgba(0,0,0,.28)'); g.fillStyle = q; g.fillRect(x + i * 64, y, 64, h); }
  [x, y, w, h] = CELL.armco; for (let r = 0; r < 3; r++) { const q = g.createLinearGradient(0, y + r * h / 3, 0, y + (r + 1) * h / 3); [['0', '#5d6165'], ['.2', '#c3c7ca'], ['.45', '#8a8e92'], ['.6', '#d2d5d7'], ['.9', '#74787c'], ['1', '#33363a']].forEach(([a, k]) => q.addColorStop(+a, k)); g.fillStyle = q; g.fillRect(x, y + r * h / 3, w, h / 3); } g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(x, y, 5, h); g.fillRect(x + w / 2, y, 5, h);
  [x, y, w, h] = CELL.glass; const q = g.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, '#6f8ba3'); q.addColorStop(.6, '#2c3b48'); q.addColorStop(1, '#1b242c'); g.fillStyle = q; g.fillRect(x, y, w, h); g.fillStyle = '#d9dcde'; for (let i = 0; i <= 8; i++) g.fillRect(x + i * w / 8 - 2, y, 4, h); g.fillRect(x, y, w, 7); g.fillRect(x, y + h - 7, w, 7);
  [x, y, w, h] = CELL.garage; g.fillStyle = '#d6d8d9'; g.fillRect(x, y, w, h); g.fillStyle = '#1a1c20'; g.fillRect(x + 14, y + 30, w - 28, h - 30); g.fillStyle = '#e9ecee'; g.fillRect(x + 24, y + 40, w - 48, 3); g.fillStyle = '#b3161b'; g.fillRect(x + 40, y + 92, 26, 36); g.fillStyle = '#1d4fa3'; g.fillRect(x + 160, y + 88, 34, 40); g.fillStyle = '#888'; g.fillRect(x + 90, y + 84, 40, 44);
  [x, y, w, h] = CELL.roof; g.fillStyle = '#b9bdc0'; g.fillRect(x, y, w, h); for (let i = 0; i < 32; i++) { g.fillStyle = i % 2 ? '#a3a7ab' : '#c6cacd'; g.fillRect(x + i * 8, y, 8, h); }
  [x, y, w, h] = CELL.check; for (let i = 0; i < 16; i++) for (let j = 0; j < 8; j++) { g.fillStyle = (i + j) & 1 ? '#111' : '#f4f4f0'; g.fillRect(x + i * 16, y + j * 16, 16, 16); }
  ['300', '200', '100'].forEach((n, i) => { const [x, y, w, h] = CELL.n(i); g.fillStyle = '#f6f5ef'; g.fillRect(x, y, w, h); g.fillStyle = '#14151a'; g.font = '900 52px Arial'; g.textAlign = 'center'; g.fillText(n, x + w / 2, y + h / 2 + 4); });
  [x, y, w, h] = CELL.crowd; g.drawImage(tex.crowd.image, x, y, 512, h); g.drawImage(tex.crowd.image, x + 512, y, 512, h);
  [x, y, w, h] = CELL.seats; for (let r = 0; r < 8; r++) for (let i = 0; i < 32; i++) { g.fillStyle = ['#38618f', '#40699a', '#345a85'][R() * 3 | 0]; g.fillRect(x + i * 16 + 1, y + r * 25 + 6, 14, 15); g.fillStyle = '#5c6066'; g.fillRect(x, y + r * 25 + 21, w, 4); }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; return t;
}
// growing vertex buffer with textured quads and boxes
export class Builder {
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; this.i = []; }
  quad(a, b, c, d, col = [1, 1, 1], cell = CELL.white, em = 0) { // a,b bottom left/right; c,d top right/left (seen from the front, counter-clockwise)
    const k = this.p.length / 3, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const [x, y, w, h] = cell, u0 = (x + 1) / AW, u1 = (x + w - 1) / AW, v0 = 1 - (y + h - 1) / AH, v1 = 1 - (y + 1) / AH;
    for (const [q, uu, vv] of [[a, u0, v0], [b, u1, v0], [c, u1, v1], [d, u0, v1]]) { this.p.push(q[0], q[1], q[2]); this.n.push(nx, ny, nz); this.c.push(col[0], col[1], col[2], em); this.u.push(uu, vv); }
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  // oriented box: centre-bottom o, axes t (length) and r (depth), size l,h,w
  box(o, t, r, l, h, w, col, cells = {}) {
    const P = (a, b, c) => [o[0] + t[0] * a * l / 2 + r[0] * c * w / 2, o[1] + b * h, o[2] + t[1] * a * l / 2 + r[1] * c * w / 2];
    this.quad(P(1, 0, -1), P(-1, 0, -1), P(-1, 1, -1), P(1, 1, -1), col, cells.front); this.quad(P(-1, 0, 1), P(1, 0, 1), P(1, 1, 1), P(-1, 1, 1), col, cells.back);
    this.quad(P(-1, 0, -1), P(-1, 0, 1), P(-1, 1, 1), P(-1, 1, -1), col, cells.side); this.quad(P(1, 0, 1), P(1, 0, -1), P(1, 1, -1), P(1, 1, 1), col, cells.side); this.quad(P(1, 1, -1), P(-1, 1, -1), P(-1, 1, 1), P(1, 1, 1), col, cells.top); this.quad(P(1, 0, 1), P(-1, 0, 1), P(-1, 0, -1), P(1, 0, -1), col);
  }
  mesh(mat) { if (!this.i.length) return null; const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3)); g.setAttribute('aC', new T.Float32BufferAttribute(this.c, 4)); g.setAttribute('uv', new T.Float32BufferAttribute(this.u, 2)); g.setIndex(this.i); g.computeBoundingSphere(); const m = new T.Mesh(g, mat); m.matrixAutoUpdate = false; return m; }
}
export const propMaterial = atlas => new T.ShaderMaterial({ uniforms: { ...U, uMap: { value: atlas } }, side: T.DoubleSide, vertexShader: `attribute vec4 aC; varying vec4 vC; varying vec2 vU; varying vec3 vN,vW; void main(){ vC=aC; vU=uv; vN=normal; vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`,
  fragmentShader: `precision highp float; ${LIGHT} uniform sampler2D uMap; varying vec4 vC; varying vec2 vU; varying vec3 vN,vW; void main(){ vec3 t=vW-cameraPosition; float D=length(t); t/=D; vec3 n=normalize(vN); bool bk=dot(n,t)>0.; if(bk) n=-n; vec3 a=texture2D(uMap,vU).rgb*vC.rgb; if(bk&&vU.y>.586&&vU.y<.961) a=vec3(.30,.31,.33); float nl=max(dot(n,uSun),0.); vec3 c=a*(uSunCol*nl+ambient(n))+a*vC.a; c=haze(c,t,D); gl_FragColor=vec4(c,1.); ${OUT} }` });
export const fenceMaterial = () => new T.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: T.DoubleSide, vertexShader: `varying vec2 vU; varying vec3 vW; void main(){ vU=uv; vW=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
  fragmentShader: `precision highp float; ${LIGHT} varying vec2 vU; varying vec3 vW; float ln(float x,float w){ float f=fwidth(x)+1e-4; float d=abs(fract(x-.5)-.5); return mix(1.-smoothstep(w-f,w+f,d),w*2.,smoothstep(.25,.9,f)); }
void main(){ vec3 t=vW-cameraPosition; float D=length(t); t/=D; vec2 q=vU*vec2(9.,9.); float a=max(ln(q.x+q.y,.055),ln(q.x-q.y,.055))*.62; float post=ln(vU.x/4.,.012); float rail=max(ln(vU.y/3.02,.012),0.); a=max(a,max(post,rail)); vec3 c=mix(vec3(.22,.23,.24),vec3(.10),post)*(uSunCol*.32+uSky*.7); c=haze(c,t,D); gl_FragColor=vec4(c,a*.85*(1.-smoothstep(260.,420.,D))); ${OUT} }` });

export function buildProps(track, theme, land, tex) {
  const t = track, g = new T.Group(), atlas = makeAtlas(tex, theme), mat = propMaterial(atlas), fmat = fenceMaterial(), hw = t.hw, R = rng(t.n * 7 + 3), o = {}, CH = 40, nCh = Math.ceil(t.n / CH), B = Array.from({ length: nCh }, () => new Builder()), F = Array.from({ length: nCh }, () => new Builder());
  g.userData = { mat, atlas }; const at = (s, d) => { t.at(s, d, o); return [o.x, o.y, o.z]; }, ch = i => B[Math.floor(((i % t.n) + t.n) % t.n / CH)], up = (p, h) => [p[0], p[1] + h, p[2]], W = [1, 1, 1];
  const lim = (i, sd) => hw + (sd < 0 ? t.rl[i] : t.rr[i]), taken = []; // [x,z,r] keep-outs for trees
  const straight0 = []; for (let i = -Math.round(330 / t.ds); i < Math.round(260 / t.ds); i++) { const k = (i + t.n) % t.n; if (Math.abs(t.k[k]) < 1 / 700) straight0.push(i); }
  const pitSide = (() => { let a = 0; for (let i = 0; i < t.n; i++) a += t.k[i]; return a > 0 ? 1 : -1; })();
  // --- barriers: 2 nodes per panel
  for (const sd of [-1, 1]) for (let i = 0; i < t.n; i += 2) {
    const j = (i + 2) % t.n, a = at(i * t.ds, sd * lim(i, sd)), b = at((i + 2) * t.ds, sd * lim(j, sd)), trap = (sd < 0 ? t.tl : t.tr)[i], wide = (sd < 0 ? t.rl : t.rr)[i], bb = ch(i); let cell = CELL.armco, h = .95, onPit = sd === pitSide && (i * t.ds < 200 || i * t.ds > t.len - 260);
    if (trap > .5 && wide > 16) { cell = (i >> 1) % 40 < 26 ? CELL.pad : CELL.tyre; h = 1.15; } if (onPit) { cell = CELL.white; h = 1.0; }
    const boards = !onPit && trap < .5 && ((i / 28 | 0) * 7 + (sd > 0 ? 3 : 0)) % 5 < 2; const q = (A, B2, h0, h1, c, col = W) => sd > 0 ? bb.quad(up(B2, h0), up(A, h0), up(A, h1), up(B2, h1), col, c) : bb.quad(up(A, h0), up(B2, h0), up(B2, h1), up(A, h1), col, c);
    q(a, b, -.4, h, cell, onPit ? [.82, .82, .80] : W); if (boards) q(a, b, .15, 1.12, CELL.board(((i / 28 | 0) * 5 + (sd > 0 ? 6 : 0)) % 12));
    // top cap for thickness
    const a2 = at(i * t.ds, sd * (lim(i, sd) + .45)), b2 = at((i + 2) * t.ds, sd * (lim(j, sd) + .45)); bb.quad(up(a, h), up(b, h), up(b2, h), up(a2, h), cell === CELL.armco ? [.5, .5, .52] : cell === CELL.tyre ? [.05, .05, .05] : [.7, .7, .72]);
    if (!onPit && (fbm2(i * .02, sd * 3 + 9, 2) > .40 || trap > .5)) { const fb = F[i / CH | 0], l = i / 2 * (2 * t.ds) / 1; const k = fb.p.length / 3, a3 = at(i * t.ds, sd * (lim(i, sd) + .6)), b3 = at((i + 2) * t.ds, sd * (lim(j, sd) + .6)); for (const [p, u, v] of [[up(a3, .5), l, 0], [up(b3, .5), l + 2 * t.ds, 0], [up(b3, 3.5), l + 2 * t.ds, 3], [up(a3, 3.5), l, 3]]) { fb.p.push(...p); fb.n.push(0, 1, 0); fb.c.push(1, 1, 1, 1); fb.u.push(u, v); } fb.i.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  }
  // --- braking boards before slow corners
  const prof = t.speedProfile(); t.brakes = [];
  for (let i = 0; i < t.n; i++) { // brake zones: speed falls by more than 60 km/h
    const a = prof[i], b = prof[(i + 1) % t.n]; if (b < a - .02 && prof[(i - 1 + t.n) % t.n] <= a + .02) { let j = i, m = 0; while (m < 160 && prof[(j + 1) % t.n] < prof[j % t.n] + .01) { j++; m++; } const drop = a - prof[j % t.n]; if (drop > 13) t.brakes.push({ s: i * t.ds, end: j * t.ds, from: a, to: prof[j % t.n] }); i += Math.max(0, m - 1); }
  }
  for (const z of t.brakes) if (z.from - z.to > 25) { const cs = z.end, k = Math.round(cs / t.ds) % t.n, turn = Math.sign(t.kl[k] || 1); [300, 200, 100].forEach((m, q) => { const s = cs - m, i = Math.round(t.wrap(s) / t.ds) % t.n, sd = -turn; if (z.end - z.s < m - 60) return; const e = Math.min(lim(i, sd) - 1.0, hw + 5.5), p = at(s, sd * e), tt = [o.tx, o.tz], rr = [-o.tz, o.tx]; const b = ch(i); b.box(p, tt, rr, .1, 1.3, .1, [.25, .25, .26]); const c = up(p, .75), w = .62; const L = [c[0] - rr[0] * w, c[1], c[2] - rr[1] * w], Q = [c[0] + rr[0] * w, c[1], c[2] + rr[1] * w]; b.quad(up(L, 0), up(Q, 0), up(Q, .72), up(L, .72), W, CELL.n(q)); }); }
  // --- grandstands
  const stand = (s, sd, len, rows, gap = 9) => { const i0 = Math.round(t.wrap(s) / t.ds) % t.n, b = ch(i0 + (len / t.ds / 2 | 0)); const mid = t.wrap(s + len / 2), im = Math.round(mid / t.ds) % t.n, c = at(mid, sd * (lim(im, sd) + gap)), tt = [o.tx, o.tz], rr = [-o.tz * sd, o.tx * sd]; const D = rows * .85, H0 = 1.8, H1 = H0 + rows * .52;
    const rn = land.near(c[0] + rr[0] * D, c[2] + rr[1] * D); if (rn.edge < 4 || rn.i !== rn.i) return false; const y0 = Math.min(c[1], land.h(c[0], c[2])) - 1.5, base = c[1]; const P = (a, h, d) => [c[0] + tt[0] * a + rr[0] * d, base + h, c[2] + tt[1] * a + rr[1] * d]; const seg = Math.max(1, Math.round(len / 26));
    const F1 = (a, b2, c2, d2, col, cell) => sd > 0 ? b.quad(b2, a, d2, c2, col, cell) : b.quad(a, b2, c2, d2, col, cell);
    for (let k = 0; k < seg; k++) { const a0 = -len / 2 + k * len / seg + .6, a1 = -len / 2 + (k + 1) * len / seg - .6; const full = R() < .82; F1(P(a0, H0, 0), P(a1, H0, 0), P(a1, H1, D), P(a0, H1, D), full ? [1, 1, 1] : [1, 1, 1], full ? CELL.crowd : CELL.seats); F1(P(a0, y0 - base, 0), P(a1, y0 - base, 0), P(a1, H0, 0), P(a0, H0, 0), [.62, .63, .66], CELL.white); F1(P(a0, H0 - 1.1, -.05), P(a1, H0 - 1.1, -.05), P(a1, H0 - .1, -.05), P(a0, H0 - .1, -.05), W, CELL.board((k * 5 + rows) % 12));
      for (const a of [a0, a1]) b.quad(P(a, y0 - base, 0), P(a, y0 - base, D), P(a, H1, D), P(a, H0, 0), [.42, .43, .46]); b.box(P(a0, y0 - base, D + .3), tt, rr, .35, H1 + 4.6 - y0 + base, .35, [.5, .52, .55]); }
    const rh = H1 + 3.4; b.quad(P(-len / 2, rh, -1.5), P(len / 2, rh, -1.5), P(len / 2, rh + 1.5, D + 1), P(-len / 2, rh + 1.5, D + 1), [.9, .9, .92], CELL.roof); F1(P(-len / 2, rh - .5, -1.5), P(len / 2, rh - .5, -1.5), P(len / 2, rh, -1.5), P(-len / 2, rh, -1.5), [.75, .12, .10]); F1(P(-len / 2, y0 - base, D + .5), P(len / 2, y0 - base, D + .5), P(len / 2, H1 + 1, D + .5), P(-len / 2, H1 + 1, D + .5), [.45, .46, .5]);
    for (let a = -len / 2; a <= len / 2; a += 12) { const q = P(a, 0, D / 2); taken.push([q[0], q[2], D / 2 + 7]); } return true; };
  t.stands = []; const st = (s, sd, l, r, gp) => { if (stand(s, sd, l, r, gp)) t.stands.push({ s: t.wrap(s + l / 2), d: sd, l }); };
  if (straight0.length > 40) { const s0 = straight0[0] * t.ds, s1 = straight0[straight0.length - 1] * t.ds; for (let s = Math.max(s0, -200); s + 78 < Math.min(s1, 230); s += 84) st(s, -pitSide, 78, 18); }
  const cs = [...t.data.corners].sort((a, b) => a.r - b.r).slice(0, 7); cs.forEach((c, q) => { st(c.s - 60, -c.d, 60, 12 + q % 3 * 3, 8); if (q < 4) st(c.s + 25, -c.d, 52, 12, 10); });
  // --- pit building and wall details
  if (straight0.length > 30) { const a = -200, b2 = 90, d0 = lim(0, pitSide) + 17, segs = 10, L = (b2 - a) / segs; for (let k = 0; k < segs; k++) { const s = a + (k + .5) * L, i = Math.round(t.wrap(s) / t.ds) % t.n; if (Math.abs(t.k[i]) > 1 / 500) continue; const p = at(s, pitSide * (d0 + 7)), tt = [o.tx, o.tz], rr = [-o.tz * pitSide, o.tx * pitSide], b = ch(i), y = p[1]; if (land.near(p[0], p[2]).edge < 8) continue; const base = [p[0], y - .6, p[2]]; b.box([base[0], base[1] - 1, base[2]], tt, rr, L, 5.6, 14, W, { front: CELL.garage, back: CELL.garage, top: CELL.roof }); b.box(up(base, 4.6), tt, rr, L, 3.6, 13, W, { front: CELL.glass, back: CELL.glass, top: CELL.roof }); b.box(up(base, 8.2), tt, rr, L + .1, .5, 16, [.85, .86, .88]); if (k % 3 === 1) { const q = up([base[0] - rr[0] * 8.05, 0, base[2] - rr[1] * 8.05], base[1] + 8.1); const u = L * .42; const A = [q[0] - tt[0] * u, q[1], q[2] - tt[1] * u], Z = [q[0] + tt[0] * u, q[1], q[2] + tt[1] * u]; pitSide > 0 ? b.quad(Z, A, up(A, 1.6), up(Z, 1.6), W, CELL.board(k % 12)) : b.quad(A, Z, up(Z, 1.6), up(A, 1.6), W, CELL.board(k % 12)); } taken.push([p[0], p[2], 26]); }
    // paddock floor strip in front of the garages is part of the verge; a few trucks behind
    for (let k = 0; k < 9; k++) { const s = a + 20 + k * 30, p = at(s, pitSide * (d0 + 26)), tt = [o.tx, o.tz], rr = [-o.tz, o.tx]; if (land.near(p[0], p[2]).edge < 12) continue; const col = lin(['#d8dadd', '#1f3f7a', '#a32620', '#2b2d33', '#dddccf'][k % 5]); p[1] = land.h(p[0], p[2]); ch(Math.round(t.wrap(s) / t.ds) % t.n).box(p, rr, tt, 13, 4, 2.6, [col.x, col.y, col.z]); taken.push([p[0], p[2], 12]); } }
  // --- start gantry and advertising bridges
  const gantry = (s, h, txt, light) => { const i = Math.round(t.wrap(s) / t.ds) % t.n, b = ch(i), w = Math.min(lim(i, -1), lim(i, 1)) + 1.2, l = at(s, -w), tt = [o.tx, o.tz], rr = [-o.tz, o.tx], r = at(s, w), y = Math.max(l[1], r[1]) + h, y0 = Math.min(l[1], r[1]) - 1; b.box([l[0], y0, l[2]], tt, rr, .9, y - y0 + 1.7, .9, [.35, .36, .4]); b.box([r[0], y0, r[2]], tt, rr, .9, y - y0 + 1.7, .9, [.35, .36, .4]); const c = [(l[0] + r[0]) / 2, y, (l[2] + r[2]) / 2]; b.box(c, tt, rr, 1.0, 1.7, w * 2, [.12, .12, .14]);
    const n = Math.max(2, Math.round(w * 2 / 7)); for (let k = 0; k < n; k++) for (const f of [-1, 1]) { const q0 = -w + k * 2 * w / n + .15, q1 = q0 + 2 * w / n - .3, P = (q, h2) => [c[0] + rr[0] * q + tt[0] * .53 * f, y + h2, c[2] + rr[1] * q + tt[1] * .53 * f]; f < 0 ? b.quad(P(q0, .1), P(q1, .1), P(q1, 1.6), P(q0, 1.6), W, light && (k === 0 || k === n - 1) ? CELL.check : CELL.board(txt(k))) : b.quad(P(q1, .1), P(q0, .1), P(q0, 1.6), P(q1, 1.6), W, CELL.board(txt(k))); } };
  gantry(4, 6.6, () => 11, 1); { const L = t.len; let c = 0; for (const f of [.27, .52, .77]) { let s = f * L; for (let k = 0; k < 60 && Math.abs(t.lerp(t.k, s)) > 1 / 900; k++) s += 12; const b = c * 5 + 2; gantry(s, 6.2, k => (b + k * 0) % 12); c++; } }
  // --- marshal posts
  for (const c of t.data.corners) { const s = c.a - 10, i = Math.round(t.wrap(s) / t.ds) % t.n, sd = -c.d, p = at(s, sd * (lim(i, sd) + 2.6)), tt = [o.tx, o.tz], rr = [-o.tz, o.tx]; ch(i).box(p, tt, rr, 2.2, 2.7, 2.0, [.75, .30, .06]); ch(i).box(up(p, 2.7), tt, rr, 2.8, .15, 2.6, [.8, .8, .8]); taken.push([p[0], p[2], 5]); }
  // --- floodlights for the night race
  const lamps = []; if (theme.night) for (let s = 0; s < t.len; s += 58) for (const sd of [-1, 1]) { const i = Math.round(s / t.ds) % t.n; if ((Math.round(s / 58) & 1) === (sd > 0 ? 1 : 0)) continue; const p = at(s, sd * (lim(i, sd) + 4)), tt = [o.tx, o.tz], rr = [-o.tz * sd, o.tx * sd], b = ch(i), H = 15; if (land.near(p[0], p[2]).edge < 2) continue; b.box(up(p, -1), tt, rr, .3, H + 1, .3, [.3, .31, .33]); const h = up(p, H); h[0] -= rr[0] * 1; h[2] -= rr[1] * 1; const n0 = b.c.length; b.box(h, tt, rr, 5, .9, .5, [1, 1, 1]); for (let k = n0 + 3; k < b.c.length; k += 4) b.c[k] = 7; lamps.push(h); taken.push([p[0], p[2], 6]); }
  for (let c = 0; c < nCh; c++) { const m = B[c].mesh(mat); if (m) g.add(m); if (F[c].i.length) { const f = F[c].mesh(fmat); f.renderOrder = 100; g.add(f); } }
  if (lamps.length) g.add(glows(lamps));
  g.add(buildTrees(track, theme, land, tex, taken, R)); return g;
}
function glows(ps) { const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iP', new T.InstancedBufferAttribute(new Float32Array(ps.flat()), 3)); g.instanceCount = ps.length; const m = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, vertexShader: `attribute vec3 iP; varying vec2 v; void main(){ v=position.xy; vec4 p=viewMatrix*vec4(iP,1.); p.xy+=position.xy*(4.5+length(p.xyz)*.012); p.z+=2.; gl_Position=projectionMatrix*p; }`, fragmentShader: `varying vec2 v; void main(){ float r=length(v); float a=pow(max(0.,1.-r),3.)*.55+pow(max(0.,1.-r*2.6),2.)*.6; gl_FragColor=vec4(vec3(.85,.92,1.)*a,1.); }` })); m.frustumCulled = false; m.renderOrder = 120; return m; }

function buildTrees(t, th, land, tex, taken, R) {
  const g = new T.Group(), buckets = new Map(), [x0, x1, z0, z1] = land.box, pad = 420, tot = th.trees.reduce((a, b) => a + b[3], 0); let made = 0; const want = 5200 * th.dense, sun = U.uSun.value;
  for (let q = 0; q < want; q++) {
    let x, z; if (q % 3 === 0) { x = x0 - pad + R() * (x1 - x0 + 2 * pad); z = z0 - pad + R() * (z1 - z0 + 2 * pad); } else { const i = R() * t.n | 0, sd = R() < .5 ? -1 : 1, lim = t.hw + (sd < 0 ? t.rl[i] : t.rr[i]), e = lim + 7 + R() * R() * 90; x = t.x[i] - t.tz[i] * sd * e; z = t.z[i] + t.tx[i] * sd * e; }
    const cl = fbm2(x / 150 + 3, z / 150 + 8, 3); if (cl < (q % 3 === 0 ? .50 : .455) + R() * .08) continue; const n = land.near(x, z); if (n.out < 6.5 || n.edge < 5) continue; if (taken.some(k => (k[0] - x) ** 2 + (k[1] - z) ** 2 < k[2] * k[2])) continue;
    let u = R() * tot, k = 0; while (u > th.trees[k][3]) u -= th.trees[k++][3]; const [cell, a, b] = th.trees[k], h = a + (b - a) * R(), y = land.h(x, z, n) - .25, key = `${Math.floor(x / 260)},${Math.floor(z / 260)}`; if (!buckets.has(key)) buckets.set(key, []);
    const sl = h / Math.max(.35, sun.y) * Math.hypot(sun.x, sun.z), sx = x - sun.x / Math.hypot(sun.x, sun.z) * sl, sz = z - sun.z / Math.hypot(sun.x, sun.z) * sl; buckets.get(key).push([x, y, z, h, cell, .78 + R() * .42, R() < .5 ? -1 : 1, n.out < 46 && !th.night ? shadowY(t, land, sx, sz) : -999, sl]); made++;
  }
  const quad = [-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], mk = sh => new T.ShaderMaterial({ uniforms: { ...U, uMap: { value: tex.trees } }, transparent: sh, depthWrite: !sh, alphaToCoverage: !sh, side: T.DoubleSide, polygonOffset: sh, polygonOffsetFactor: -4, polygonOffsetUnits: -12, defines: sh ? { SH: 1 } : {}, vertexShader: `attribute vec4 iA; attribute vec4 iB; varying vec2 vU; varying float vT,vH; varying vec3 vW; uniform vec3 uSun; uniform float uTime;
void main(){ vec3 p; vec2 q=position.xy; vH=q.y;
#ifdef SH
 if(iB.w<-900.){ gl_Position=vec4(2.,2.,2.,1.); return; } vec2 sd=-normalize(uSun.xz), sr=vec2(-sd.y,sd.x); float L=iA.w/max(.35,uSun.y)*length(uSun.xz); p=vec3(iA.x+sr.x*q.x*iA.w+sd.x*q.y*L,mix(iA.y+.35,iB.w,q.y),iA.z+sr.y*q.x*iA.w+sd.y*q.y*L);
#else
 vec2 v=normalize(cameraPosition.xz-iA.xz); vec2 r=vec2(v.y,-v.x); float sw=sin(uTime*1.3+iA.x*.3)*.012*q.y*q.y; p=vec3(iA.x+r.x*(q.x+sw)*iA.w,iA.y+q.y*iA.w,iA.z+r.y*(q.x+sw)*iA.w);
#endif
 float c=iB.x; vec2 u=vec2((q.x*iB.z+.5)*.984+.008,q.y*.984+.008); vU=vec2((mod(c,4.)+u.x)/4.,1.-(floor(c/4.)+1.-u.y)/3.); vT=iB.y; vW=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: `precision highp float; ${LIGHT} uniform sampler2D uMap; varying vec2 vU; varying float vT,vH; varying vec3 vW; void main(){ vec4 x=texture2D(uMap,vU); vec3 t=vW-cameraPosition; float D=length(t); t/=D;
#ifdef SH
 gl_FragColor=vec4(0.,0.,0.,x.a*.42*(1.-smoothstep(180.,320.,D)));
#else
 float a=x.a; a=clamp((a-.42)/max(fwidth(a),.0001)+.5,0.,1.); if(a<.02) discard; float back=max(dot(t,uSun),0.); vec3 c=x.rgb*vT*(uSunCol*(.52+.30*back)*mix(.72,1.,vH)+uSky*.78*mix(.55,1.,vH)); c=haze(c,t,D); gl_FragColor=vec4(c,a); ${OUT}
#endif
 }` });
  const mt = mk(false), ms = mk(true); for (const L of buckets.values()) { const ge = new T.InstancedBufferGeometry(); ge.setAttribute('position', new T.Float32BufferAttribute(quad, 3)); ge.setIndex([0, 1, 2, 0, 2, 3]); const A = new Float32Array(L.length * 4), B = new Float32Array(L.length * 4), c = new T.Vector3(); L.forEach((q, i) => { A.set([q[0], q[1], q[2], q[3]], i * 4); B.set([q[4], q[5], q[6], q[7]], i * 4); c.add(new T.Vector3(q[0], q[1] + 6, q[2])); }); c.divideScalar(L.length); let r = 0; L.forEach(q => { r = Math.max(r, Math.hypot(q[0] - c.x, q[2] - c.z) + 34); }); ge.setAttribute('iA', new T.InstancedBufferAttribute(A, 4)); ge.setAttribute('iB', new T.InstancedBufferAttribute(B, 4)); ge.instanceCount = L.length; ge.boundingSphere = new T.Sphere(c, r); const m = new T.Mesh(ge, mt); m.matrixAutoUpdate = false; g.add(m); if (L.some(q => q[7] > -900)) { const s = new T.Mesh(ge, ms); s.renderOrder = 5; s.matrixAutoUpdate = false; g.add(s); } }
  g.userData.count = made; return g;
}
function shadowY(t, land, x, z) { const n = land.near(x, z), lim = t.hw + (n.sd < 0 ? t.rl[n.i] : t.rr[n.i]); if (Math.abs(n.sd) < lim) return t.heightAt(n.i * t.ds, n.sd) + .04; return land.h(x, z, n) + .35; }
