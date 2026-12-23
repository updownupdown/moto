// Rider and bike posing: a handful of targets blended by lean, tuck and braking, then two-bone limb solving.
import { BONE as B, NB, DIM } from './bikemesh.js';
const { sin, cos, hypot, sqrt, max, min, abs, atan2 } = Math, mix = (a, b, t) => a + (b - a) * t, mx = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)], clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const norm = v => { const l = hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }, sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// column-major 4x4 from axes and origin
const put = (o, i, x, y, z, p) => { const k = i * 16; o[k] = x[0]; o[k + 1] = x[1]; o[k + 2] = x[2]; o[k + 3] = 0; o[k + 4] = y[0]; o[k + 5] = y[1]; o[k + 6] = y[2]; o[k + 7] = 0; o[k + 8] = z[0]; o[k + 9] = z[1]; o[k + 10] = z[2]; o[k + 11] = 0; o[k + 12] = p[0]; o[k + 13] = p[1]; o[k + 14] = p[2]; o[k + 15] = 1; };
const spinZ = (o, i, a, cx, cy, s = 1) => { const c = cos(a) * s, d = sin(a) * s; put(o, i, [c, d, 0], [-d, c, 0], [0, 0, s], [cx - c * cx + d * cy, cy - d * cx - c * cy, 0]); };
// limb: root a, target t, lengths, pole direction, bones; bind is straight down -y with +x to the pole
function limb(o, bu, bl, a, t, L1, L2, pole) {
  let d = sub(t, a), l = hypot(...d); const m = (L1 + L2) * .995; if (l > m) { d = d.map(v => v * m / l); l = m; t = [a[0] + d[0], a[1] + d[1], a[2] + d[2]]; } l = max(l, abs(L1 - L2) + .02); const u = norm(d), q = dot(pole, u); let w = norm([pole[0] - u[0] * q, pole[1] - u[1] * q, pole[2] - u[2] * q]);
  const c = (L1 * L1 + l * l - L2 * L2) / (2 * L1 * l), s = sqrt(max(0, 1 - c * c)), j = [a[0] + (u[0] * c + w[0] * s) * L1, a[1] + (u[1] * c + w[1] * s) * L1, a[2] + (u[2] * c + w[2] * s) * L1];
  const seg = (i, p, e, off) => { const y = norm(sub(p, e)); let x = sub(w, y.map(v => v * dot(w, y))); x = norm(x); const z = cross(x, y); put(o, i, x, y, z, [p[0] + y[0] * off, p[1] + y[1] * off, p[2] + y[2] * off]); return { x, y, z }; };
  seg(bu, a, j, 0); const f = seg(bl, j, t, L1); return { j, t, f };
}
const basis = (up, fwd) => { const y = norm(up); let x = sub(fwd, y.map(v => v * dot(fwd, y))); x = norm(x); return { x, y, z: cross(x, y) }; };
export function makePose() { return { m: new Float32Array(NB * 16), hang: 0, tuck: 0, sit: 0, leg: 0, look: 0, spin: 0, spinF: 0 }; }
// st: {lean (rad), steer (rad), spinF, spinR, speed, tuck 0..1, brake 0..1, leg 0..1, look, bob}
export function poseBike(P, st) {
  const o = P.m, I = [1, 0, 0], J = [0, 1, 0], K = [0, 0, 1], h = clamp(st.hang, -1, 1), a = abs(h), s = h < 0 ? -1 : 1, tk = st.tuck * (1 - a * .85), br = st.brake;
  put(o, B.body, I, J, K, [0, 0, 0]); { const sq = st.squat || 0; put(o, B.swing, I, J, K, [0, 0, 0]); }
  // steering about the raked axis through the head
  const ax = norm([-sin(DIM.rake), cos(DIM.rake), 0]), c = cos(-st.steer), sn = sin(-st.steer), rot = v => { const d = dot(ax, v), x = cross(ax, v); return [v[0] * c + x[0] * sn + ax[0] * d * (1 - c), v[1] * c + x[1] * sn + ax[1] * d * (1 - c), v[2] * c + x[2] * sn + ax[2] * d * (1 - c)]; }; const hp = [DIM.head[0], DIM.head[1], 0], fd = -(st.dive || 0) * .035, X = rot(I), Y = rot(J), Z = rot(K), sp = v => { const r = rot(sub(v, hp)); return [r[0] + hp[0], r[1] + hp[1], r[2] + hp[2]]; }; const org = sp([0, 0, 0]); put(o, B.steer, X, Y, Z, org);
  const blur = st.speed > 13; { const cw = cos(st.spinF), sw = sin(st.spinF), [fx, fy] = DIM.fw, lx = [cw, sw, 0], ly = [-sw, cw, 0], q = [fx - cw * fx + sw * fy, fy - sw * fx - cw * fy, 0]; const R = v => [X[0] * v[0] + Y[0] * v[1] + Z[0] * v[2], X[1] * v[0] + Y[1] * v[1] + Z[1] * v[2], X[2] * v[0] + Y[2] * v[1] + Z[2] * v[2]], t = R(q); put(o, B.wf, R(lx), R(ly), Z, [t[0] + org[0], t[1] + org[1], t[2] + org[2]]); if (blur) put(o, B.blurF, X, Y, Z, org); else put(o, B.blurF, [0, 0, 0], [0, 0, 0], [0, 0, 0], sp([fx, fy, 0])); }
  spinZ(o, B.wr, st.spinR, ...DIM.rw); if (blur) put(o, B.blurR, I, J, K, [0, 0, 0]); else put(o, B.blurR, [0, 0, 0], [0, 0, 0], [0, 0, 0], [DIM.rw[0], DIM.rw[1], 0]);
  // rider: hips slide off the seat, chest follows down and in, head stays level with the road
  const bob = st.bob || 0; let hip = [mix(mix(-.31, -.40, tk), -.35, br), .925 - .015 * a + bob * .3, h * .205], neck = mx(mx([.055, 1.245, 0], [.135, 1.085, 0], tk), [-.005, 1.285, 0], br * (1 - .55 * a)); neck = mx(neck, [.115, 1.075, h * .385], a * .97); neck[1] += bob;
  const pe = basis(sub(mx(hip, neck, .5), mx([hip[0] - .10, hip[1] - .06, hip[2] * .8], hip, .25)), [1, -.2, h * .10]), up = norm(sub(neck, hip)); const pv = basis([up[0] * .8 + .0, up[1] + .12, up[2] * .7], [1, -.6, h * .25]); put(o, B.pelvis, pv.x, pv.y, pv.z, hip); const ch = basis(up, [.55, -.9, h * .55]);
  const cb = [neck[0] - ch.y[0] * .50, neck[1] - ch.y[1] * .50, neck[2] - ch.y[2] * .50]; put(o, B.chest, ch.x, ch.y, ch.z, cb);
  { const roll = -st.lean * .42, yaw = h * .42 + (st.look || 0), pit = mix(mix(.12, .30, tk), .10, br); const f = norm([cos(yaw) * cos(pit * .3), -sin(pit * .35), sin(yaw)]); const u = norm([sin(pit) * .35, cos(roll), sin(roll)]); const hb = basis(u, f), hx = [neck[0] + ch.y[0] * .035 + .035, neck[1] + ch.y[1] * .02 - .005, neck[2] + ch.y[2] * .03]; put(o, B.head, hb.x, hb.y, hb.z, hx); }
  const loc = (b, v) => [b.x[0] * v[0] + b.y[0] * v[1] + b.z[0] * v[2], b.x[1] * v[0] + b.y[1] * v[1] + b.z[1] * v[2], b.x[2] * v[0] + b.y[2] * v[1] + b.z[2] * v[2]];
  for (const r of [-1, 1]) { const R = r > 0, ins = r * h, inn = max(0, ins), out = max(0, -ins); const sh = loc(ch, [.005, .425, r * .165]), S = [cb[0] + sh[0], cb[1] + sh[1], cb[2] + sh[2]], g = sp([DIM.head[0] - .088, DIM.head[1] - .028, r * .285]), wr = [g[0] - .055, g[1] + .022, g[2] + r * .012];
    const el = limb(o, R ? B.uaR : B.uaL, R ? B.faR : B.faL, S, wr, DIM.L1a, DIM.L2a, norm([-.25 - .3 * tk, -.75 - inn * .5 + out * .5, r * (.75 + .3 * inn - .3 * tk)])); const hf = basis([.15, 1, r * .1], [1, -.12, -r * .12]); put(o, R ? B.haR : B.haL, hf.x, hf.y, hf.z, [g[0], g[1] + .01, g[2]]);
    const hj = loc(pv, [.01, -.045, r * .095]), H = [hip[0] + hj[0], hip[1] + hj[1], hip[2] + hj[2]]; const dang = clamp(st.leg * r * (st.legSide || 0), 0, 1); let ft = [-.335 - .02 * inn, .475 + .015 * inn, r * .195]; ft = mx(ft, [-.10, .235, r * .43], dang);
    const ld = st.lean, cl = cos(ld), sl = sin(ld), above = p => p[1] * cl - p[2] * sl; let io = inn; const dn = norm(sub(ft, H)), mid = mx(H, ft, .5); for (let q = 0; q < 7 && io > 0; q++) { const pz = norm([1 - .72 * io, .28 - .55 * io, r * (.16 + 1.25 * io)]), e = sqrt(max(0, DIM.L1l ** 2 - (hypot(...sub(ft, H)) / 2) ** 2)); if (above([mid[0] + pz[0] * e, mid[1] + pz[1] * e, mid[2] + pz[2] * e]) > .075) break; io -= inn * .12; }
    const pole = norm([1 - .72 * io - .2 * dang, .28 - .55 * io + .1 * out, r * (.16 + 1.25 * io - .10 * out + .35 * dang)]); const kn = limb(o, R ? B.thR : B.thL, R ? B.shR : B.shL, H, ft, DIM.L1l, DIM.L2l, pole); const fb = basis([.12 - .3 * dang, 1, -r * .12], [1, -.12 - .3 * dang - .1 * inn, r * (.10 + .35 * inn)]); put(o, R ? B.ftR : B.ftL, fb.x, fb.y, fb.z, [kn.t[0], kn.t[1], kn.t[2]]); if (R) P.kneeR = kn.j; else P.kneeL = kn.j; }
  return P;
}
