// After a podium finish: the first three parked in front of the pits, arms up, with confetti for the winner.
import * as T from '../../vendor/three.min.js';
import { U, LIGHT, OUT } from './common.js';
const { sin, cos, atan2, min, PI } = Math;
const COL = [
  [0.95, 0.72, 0.1],
  [0.9, 0.12, 0.1],
  [0.95, 0.95, 0.95],
  [0.1, 0.45, 0.9],
  [0.1, 0.7, 0.35],
];

// a numbered board standing in front of each bike
function board(n, x, y, z, yaw) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = ['#d9a21b', '#a9b2ba', '#b0703c'][n - 1];
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#15181c';
  g.fillRect(6, 6, 116, 116);
  g.fillStyle = '#f3f1ec';
  g.font = "italic 700 104px 'Barlow Condensed', BC, Arial";
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(n), 60, 70);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  const m = new T.Mesh(
    new T.PlaneGeometry(0.42, 0.42),
    new T.ShaderMaterial({
      side: T.DoubleSide,
      uniforms: { ...U, m: { value: t } },
      vertexShader:
        'varying vec2 v; varying vec3 vW; void main(){ v=uv; vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }',
      fragmentShader: `precision highp float; ${LIGHT} varying vec2 v; varying vec3 vW; uniform sampler2D m; void main(){ gl_FragColor=vec4(texture2D(m,v).rgb*(uSunCol*.28+uSky*.55+vec3(.08)),1.); ${OUT} }`,
    }),
  );
  m.position.set(x, y + 0.21, z);
  m.rotation.set(-0.2, yaw, 0, 'YXZ');
  return m;
}

export class Podium {
  // top: the first riders in order. Behaves like a race for World.frame: riders, me, rain, wet.
  constructor(track, top, race) {
    this.track = track;
    this.wet = race.wet;
    this.rain = race.rain ?? race.wet;
    this.mode = 'podium';
    this.t = 0;
    this.g = new T.Group();
    const pit = -(track.finishPost?.side || 1),
      s0 = -38,
      ground = { p: {} };
    const put = (ds, inward) => track.at(s0 + ds, pit * (track.hw - 3.2 - inward), {});
    this.riders = top.map((r, i) => {
      const q = put([0, 2.4, -2.4][i], [1.1, 0.25, 0.1][i]),
        out = atan2(-q.tx * pit, q.tz * pit), // from the pits towards the road
        yaw = out + [0.3, 0.05, 0.55][i],
        p = track.project(q.x, q.z, -1, {});
      const slope = track.lerp(track.slope, p.s),
        bank = track.lerp(track.bank, p.s),
        rel = yaw - atan2(q.tz, q.tx);
      const b = {
        x: q.x,
        y: q.y,
        z: q.z,
        psi: yaw,
        phi: 0.02,
        phiT: 0.02,
        vx: 0,
        vy: 0,
        ax: 0,
        w: 0,
        thr: 0,
        brk: 0,
        rpm: 3600,
        delta: 0.12,
        squat: 0,
        heave: 0,
        pitch: 0,
        gear: 1,
        usedF: 0,
        usedR: 0,
        slipR: 0,
        tcCut: 0,
        shiftT: 0,
        lookYaw: 0,
        legHint: 0,
        slope: slope * cos(rel) + bank * sin(rel),
        bank: bank * cos(rel) - slope * sin(rel),
        slopeP: 0,
        surf: 0,
        crashed: null,
        rider: null,
        cheer: 0,
        i: p.i,
        p,
        t: track,
      };
      const nx = q.x + cos(out) * 1.15 + cos(yaw - PI / 2) * 0.4,
        nz = q.z + sin(out) * 1.15 + sin(yaw - PI / 2) * 0.4;
      this.g.add(board(i + 1, nx, track.heightAt(p.s, p.d), nz, PI / 2 - out));
      return { id: r.id, team: r.team, view: r.view, me: r.me, b };
    });
    this.me = this.riders[0];
    this.out = atan2(-this.riders[0].b.p.tx * pit, this.riders[0].b.p.tz * pit);
    this.g.updateMatrixWorld(true);
  }
  camera(dt, C) {
    this.t += dt;
    const b = this.me.b,
      e = 1 - Math.exp(-this.t * 0.55),
      a = this.out - 0.75 + 1.0 * e + sin(this.t * 0.13) * 0.18,
      D = 7.2 - 1.7 * e;
    C.position.set(b.x + cos(a) * D, b.y + 0.7 + 0.5 * e, b.z + sin(a) * D);
    C.up.set(0, 1, 0);
    C.lookAt(b.x, b.y + 0.88, b.z);
    C.fov = innerWidth / innerHeight > 1.9 ? 38 : 46;
    C.updateProjectionMatrix();
    // arms go up one after the other
    this.riders.forEach((r, i) => {
      r.b.cheer = sin(this.t * 0.8 + i * 2.1) > (i ? 0.35 : -0.55) ? 1 : 0;
    });
  }
  confetti(dt, fx) {
    if (this.t > 14) return;
    const b = this.me.b;
    for (let k = min(4, dt * 70); k > 0; k--)
      if (Math.random() < k) {
        const c = COL[(Math.random() * COL.length) | 0],
          a = Math.random() * 6.28,
          d = Math.random() ** 0.5 * 4.5;
        fx.add(
          b.x + cos(a) * d,
          b.y + 3.6 + Math.random(),
          b.z + sin(a) * d,
          sin(a * 7) * 0.5,
          -1.1 - Math.random() * 0.8,
          cos(a * 5) * 0.5,
          0.05,
          0,
          4,
          ...c,
          0.999,
        );
      }
  }
  dispose() {
    this.g.traverse(m => {
      if (!m.isMesh) return;
      m.geometry.dispose();
      m.material.uniforms.m.value.dispose();
      m.material.dispose();
    });
  }
}
