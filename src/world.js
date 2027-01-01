// Scene: circuit, bikes, camera and effects. Turns the race state into pictures.
import * as T from '../vendor/three.min.js';
import { Track } from './track.js';
import { dryLine } from './race.js';
import { THEMES } from './gfx/themes.js';
import { U, lin, grade, setGradeMode, loadTextures, refused } from './gfx/common.js';
import { Land, buildLand } from './gfx/land.js';
import { Landmarks } from './gfx/landmarks.js';
import { applyTheme, buildSky, dress, night } from './gfx/sky.js';
import { buildProps, shadeAt } from './gfx/props.js';
import { RoadMap } from './gfx/roadmap.js';
import { BikeView, NEAR, geometry } from './gfx/bikeview.js';
import { SHAPES } from './gfx/bikemesh.js';
import { Beside } from './gfx/beside.js';
import { Particles, Glow, Skids, Guide, Rain, Drops, Ghosts, Contacts, Flags, PitBoard } from './gfx/fx.js';
import { TEAMS } from './gfx/teams.js';
import { Meter } from './meter.js';
import { store, save, fmt } from './store.js';
const { sin, cos, abs, max, min, atan2, hypot, exp, sign, PI } = Math,
  clamp = (x, a, b) => (x < a ? a : x > b ? b : x),
  lerp = (a, b, t) => a + (b - a) * t;
// Three.js deletes a shader program with its last material, and rebuilding them all at each change of circuit takes a phone seconds.
// So the first retired material of each kind is kept, empty, to hold its program.
const kinds = new Map();
const retire = (M, r) => {
  for (const u of Object.values(M.uniforms || {}))
    if (u && u.value && u.value.isCanvasTexture) {
      u.value.dispose();
      u.value = null;
    }
  const k = [
    M.vertexShader,
    M.fragmentShader,
    JSON.stringify(M.defines),
    M.side,
    M.transparent,
    M.alphaToCoverage,
    M.vertexColors,
  ].join('|');
  const live = m => m && r.properties.get(m).currentProgram;
  if (kinds.get(k) === M) return;
  if (live(kinds.get(k)) || !live(M)) M.dispose();
  else kinds.set(k, M);
};
const dispose = (o, r) =>
  o.traverse(m => {
    if (m.geometry && !m.geometry.userData.keep) m.geometry.dispose();
    if (m.material) retire(m.material, r);
  });
// where each kind of exhaust ends, and the size of the flame that a shut throttle sends out of it
const MOUTHS = {
  under: [
    [-0.95, 0.93, 0.05, 0.13],
    [-0.48, 0.3, 0.18, 0.1],
  ],
  twin: [
    [-0.95, 0.93, 0.045, 0.11],
    [-0.95, 0.93, -0.045, 0.11],
  ],
  low: [[-0.56, 0.37, 0.205, 0.15]],
  side: [
    [-0.54, 0.33, 0.17, 0.1],
    [-0.62, 0.62, 0.205, 0.12],
  ],
  high: [
    [-0.95, 0.93, -0.055, 0.12],
    [-0.64, 0.7, 0.185, 0.12],
  ],
};
export const CAMS = ['Chase', 'Far', 'Helmet', 'Nose'];
export class World {
  constructor(canvas) {
    if (!canvas.ownerDocument.createElement('canvas').getContext('webgl2')) throw new Error('WebGL2 is not available');
    const r = (this.r = new T.WebGLRenderer({
      canvas,
      antialias: true,
      stencil: true,
      powerPreference: 'high-performance',
      alpha: false,
    }));
    r.debug.onShaderError = refused;
    r.toneMapping = T.NeutralToneMapping;
    r.info.autoReset = true;
    this.meter = new Meter(r.getContext());
    this.scene = new T.Scene();
    this.scene.matrixWorldAutoUpdate = true;
    this.cam = new T.PerspectiveCamera(62, 2, 0.18, 9000);
    this.q = { scale: clamp(store.scale || 1, 0.6, 1), n: 0, hz: 16.9, good: 0, slow: 0, hold: 0, top: 1 };
    this.views = [];
    this.lag = 0.06; // seconds from picture to sound, as the phone reports it
    this.sm = { x: 0, y: 0, z: 0, yaw: 0, roll: 0, fov: 60, shake: 0, h: 0 };
    this.orbit = 0;
    this.aside = this.side = 0; // 1 moves the bike over to the right, beside a page
    this.cache = new Map();
    setGradeMode(store.set.grade);
    this.resize();
  }
  async init() {
    this.tex = await loadTextures();
    this.resize();
  }
  resize() {
    const w = innerWidth,
      h = innerHeight,
      c = this.q,
      mobile = typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches,
      cap = mobile ? 1.35 : 1.6; // cuts ~40% GPU fill-rate on high-DPR phones vs 1.75x while staying crisp with MSAA
    this.dpr = min(devicePixelRatio || 1, cap) * c.scale;
    this.r.setPixelRatio(this.dpr);
    this.r.setSize(w, h, false);
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
    this.vo = null;
    this.px = h * this.dpr;
    U.uVig.value.x = 1 / max(1, w * this.dpr);
    U.uVig.value.y = 1 / max(1, h * this.dpr);
    U.uDetail.value = c.scale >= 0.78 ? 1 : 0;
  }
  async load(id, wet = 0, hour = 'day') {
    if (this.id === id && this.hour === hour) {
      this.setWet(wet);
      return this.track;
    }
    const d = await (await fetch(new URL(`./data/tracks/${id}.json`, import.meta.url))).json(),
      breathe = () => new Promise(r => setTimeout(r)); // taps get in between the parts
    this.loading = true; // nothing is drawn from a half built circuit
    if (this.env) {
      this.scene.remove(this.env);
      dispose(this.env, this.r);
    }
    const tr = (this.track = new Track(d)),
      at = THEMES[d.theme],
      th = (this.theme = hour === 'night' ? night(at) : { ...at, ...at[hour] });
    this.id = id;
    this.hour = hour;
    U.uSeed.value = ([...id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 97) / 97;
    applyTheme(th, hour, tr);
    this.r.toneMappingExposure = th.exp;
    const g = (this.env = new T.Group()),
      land = (this.land = new Land(tr, th));
    land.marks = new Landmarks(tr, th, land);
    const landG = buildLand(tr, th, land);
    g.add(landG);
    await breathe();
    const props = buildProps(tr, th, land, this.tex);
    g.add(props);
    this.lamps = props.userData.lamps || null;
    this.propMat = props.userData.mat;
    await breathe();
    this.sky = buildSky(dress(th, hour));
    g.add(this.sky);
    this.fx = new Particles();
    this.skids = new Skids(lin(th.gravel));
    this.glow = new Glow();
    this.guide = new Guide(tr);
    this.beside = new Beside(tr);
    this.guide.mesh.visible = false;
    this.map = new RoadMap(tr);
    this.rain = new Rain();
    this.drops = new Drops();
    this.ghosts = new Ghosts();
    this.contacts = new Contacts();
    this.flags = new Flags();
    this.board = new PitBoard(tr.board);
    g.add(
      this.board.mesh,
      this.flags.mesh,
      this.contacts.mesh,
      this.skids.mesh,
      this.glow.g,
      this.guide.mesh,
      this.beside.mesh,
      this.map.g,
      this.fx.mesh,
      this.rain.mesh,
      this.drops.mesh,
      this.ghosts.mesh,
    );
    this.scene.add(g);
    g.updateMatrixWorld(true);
    for (const s of [landG, props, this.sky])
      s.traverse(o => {
        o.matrixAutoUpdate = false;
        o.matrixWorldAutoUpdate = false;
      });
    this.setWet(wet);
    this.loading = false;
    return tr;
  }
  setGrade(mode) {
    setGradeMode(mode);
    if (this.theme) this.setWet(this.wet || 0, this.rainAmt ?? (this.wet || 0));
  }
  // w: how wet the road is, rain: how hard it falls (both 0 to 1)
  setWet(w, rain = w) {
    applyTheme(this.theme, this.hour, this.track);
    this.wet = w;
    this.air = U.uFogD.value * lerp(1, 1.9, rain);
    U.uDry.value = dryLine(w, rain);
    this.rainAmt = rain;
    if (this.rain) {
      this.rain.mesh.visible = rain > 0.02;
      this.rain.mesh.material.uniforms.uAmt && (this.rain.mesh.material.uniforms.uAmt.value = rain);
    }
    this.env?.traverse(o => (o.userData.cast || o.material?.defines?.SH) && (o.visible = rain < 0.9));
    U.uWet.value = w;
    U.uRain.value = rain;
    grade(rain, U.uNight.value, this.theme.night ? 'night' : this.hour || 'day');
    if (!rain) return;
    const mx = (u, x, y, z) => {
      const c = u.value;
      c.set(lerp(c.x, x, rain), lerp(c.y, y, rain), lerp(c.z, z, rain));
    };
    U.uCloud.value = lerp(U.uCloud.value, 0.95, min(1, rain * 1.6));
    U.uSunCol.value.multiplyScalar(lerp(1, this.theme.night ? 0.84 : 0.42, rain));
    U.uSky.value.multiplyScalar(lerp(1, 0.82, rain));
    U.uGnd.value.multiplyScalar(lerp(1, 0.72, rain));
    if (!this.theme.night) {
      // a cool slate lid of raincloud: soft diffuse light and crisp sky contrast on wet tarmac
      mx(U.uHor, 0.44, 0.48, 0.52);
      mx(U.uMid, 0.23, 0.27, 0.31);
      mx(U.uZen, 0.12, 0.15, 0.18);
      mx(U.uFogCol, 0.34, 0.39, 0.43);
      mx(U.uFogSun, 0.43, 0.47, 0.5);
      mx(U.uSunCol, 0.62, 0.67, 0.71);
      mx(U.uSky, 0.68, 0.75, 0.81);
      mx(U.uGnd, 0.19, 0.21, 0.215);
    }
    U.uMist.value.x *= 1 - rain;
  }
  // the podium scene takes over the first three bikes; null puts it away
  setPodium(p) {
    if (this.pod) {
      this.scene.remove(this.pod.g);
      this.pod.dispose();
    }
    this.pod = p;
    if (p) this.scene.add(p.g);
  }
  setRace(race) {
    this.setPodium(null);
    for (const v of this.views) {
      this.scene.remove(v.g);
      for (const m of new Set([...v.g.children.map(m => m.material), ...(v.mats || [])])) retire(m, this.r);
    }
    this.views = race.riders.map(r => {
      const v = new BikeView(r.team, { hero: r.me, spec: race.spec });
      v.shoe(race.wet || r.gum === 'rain' ? 'wet' : r.tyre);
      this.scene.add(v.g);
      r.view = v;
      return v;
    });
    // one make at a time, while nothing much is moving
    clearTimeout(this.warm);
    const seen = new Map();
    for (const v of this.views) seen.set(v.make + (v.wings ? 'w' : ''), [v.make, v.wings]);
    const todo = [...seen.values()].flatMap(([m, w]) => [
        [1, m, w],
        ...(NEAR < 1
          ? [
              [0.08, m, w],
              [NEAR, m, w],
            ]
          : []),
      ]),
      next = () => {
        if (!todo.length) return;
        const [q, make, wings] = todo.pop();
        geometry(q, wings, make);
        this.warm = setTimeout(next, 220);
      };
    this.warm = setTimeout(next, 400);
    this.race = race;
    this.skids.clear();
    this.snap = true;
    if (this.ghostV) {
      this.scene.remove(this.ghostV.g);
      this.ghostV = null;
    }
  }
  setGhost(g) {
    this.ghost = g;
    const [ca, cb] = [
      ['#9fb4c4', '#c9d6df'],
      ['#b9733f', '#d59a6b'],
      ['#aeb7c0', '#e3e9ee'],
      ['#e2ab22', '#f6d67a'],
    ][g?.medal || 0];
    if (this.ghostV && this.ghostC !== ca) {
      this.scene.remove(this.ghostV.g);
      this.ghostV.u.uLiv.value.dispose();
      this.ghostV = null;
    }
    if (g && !this.ghostV) {
      this.ghostC = ca;
      this.ghostV = new BikeView(
        { ...TEAMS[4], main: ca, second: cb, accent: '#ffffff', suit: ca, suit2: cb, helm: cb, num: '' },
        { ghost: true, spec: this.race.spec },
      );
      this.scene.add(this.ghostV.g);
    }
    if (this.ghostV) this.ghostV.g.visible = !!g;
  }
  frame(dt, race, mode, dry) {
    if (
      race.rain !== undefined &&
      (abs(race.rain - this.rainAmt) > 0.008 ||
        abs(race.wet - this.wet) > 0.008 ||
        (race.rain % 1 === 0 && race.rain !== this.rainAmt))
    )
      this.setWet(race.wet, race.rain);
    const me = race.me.b,
      tr = this.track;
    U.uTime.value += dt;
    if (this.lamps) this.mast(me);
    this.px2 = this.px / (2 * Math.tan((this.cam.fov * PI) / 360));
    this.fx.mesh.material.uniforms.uPx.value = this.px2;
    if (this.pod) this.pod.g.visible = mode === 'podium';
    if (mode === 'podium') for (const v of this.views) v.g.visible = false;
    this.riding = mode === 'ride';
    // a long lens brings a far bike close, so it needs the detail of a near one
    const near = mode === 'ride' ? 1 : min(1, Math.tan((this.cam.fov * PI) / 360) * 1.75);
    // and it looks through a lot of air, which would hide the colours
    U.uFogD.value = this.air * near;
    // riders behind your back are neither posed nor drawn; the margin leaves room for a long evening shadow
    const close = mode === 'ride' && store.set.cam < 2 && !me.crashed ? NEAR : 1;
    const seen = mode === 'ride' && !this.snap && this.sees();
    this.contacts.begin();
    this.glow.clear();
    this.lit = 0;
    for (const r of race.riders) {
      const q = r.b,
        v = r.view;
      const d = hypot(q.x - this.cam.position.x, q.z - this.cam.position.z);
      const was = v.g.visible;
      v.g.visible = r.me || (d < 900 && (!seen || seen.intersectsSphere(this.ball.set(q, 9))));
      if (!v.g.visible) continue;
      const fresh = !was && !r.me; // back in the picture: straight into the right pose, not on the way to it
      if (!r.me) v.near(d, close < 1 && d < 4.5 ? this.solid(q, me) : 1);
      v.lod(d * near, close);
      v.update(q, fresh ? 1 : dt, r.me || mode !== 'ride' ? q.y : v.ride(q, dt, fresh));
      {
        const s = v.u.uShade,
          k = d < 160 ? shadeAt(this.track, q) * (1 - this.rainAmt * 0.8) : 0;
        s.value += (k - s.value) * (fresh ? 1 : Math.min(1, dt * 34));
      }
      if (d * near < 60 && !q.crashed) this.contacts.bike(q);
      if (d < 90) this.effects(r, dt);
    }
    this.contacts.end();
    this.flags.update(this.track, race.riders);
    if (race.order) this.board.update(race, this.track);
    const hide = mode === 'ride' && store.set.cam >= 2 && !me.crashed;
    {
      const v = race.me.view;
      v.u.uNoHead.value = hide ? 1 : 0;
      v.sh.visible = true;
      v.sh.geometry = geometry(0.25, v.wings, v.make); // the shadow is right in front of the camera
      if (!hide) v.plain();
    }
    if (this.ghostV && this.ghost && race.mode === 'trial') this.playGhost(race, dt);
    this.fx.update(dt);
    if (mode === 'ride' && race.advice && race.line) {
      race.advice.update(me, dt);
      this.guide.update(race.advice, race.auto ? 0 : race.line, store.set.glow);
      this.guide.through.visible &&= !hide; // from the saddle nothing is in the way
    } else this.guide.mesh.visible = false;
    this.beside.update(race, dt, mode === 'ride' && !hide);
    this.map.g.visible = mode === 'ride' && !me.crashed;
    if (this.map.g.visible) this.map.update(me, innerWidth, innerHeight, dt, race.riders);
    if (mode === 'ride') this.ride(dt, me, race);
    else if (mode === 'orbit') this.orbitCam(dt, me);
    else if (mode === 'replay') this.replayCam(dt, me, race);
    else if (mode === 'podium') {
      race.camera(dt, this.cam);
      race.confetti(dt, this.fx);
    } else this.tv(dt, me);
    {
      const w = innerWidth,
        h = innerHeight,
        ox = mode === 'orbit' ? -w * (0.19 + 0.14 * (this.side += (this.aside - this.side) * min(1, dt * 5))) : 0,
        oy = mode === 'ride' ? (store.set.cam < 2 ? h * 0.12 : 0) : mode === 'orbit' ? h * 0.05 : 0,
        vo = this.vo;
      if (!vo || vo[0] !== w || vo[1] !== h || abs(vo[2] - ox) > 0.25 || abs(vo[3] - oy) > 0.25) {
        this.vo = [w, h, ox, oy];
        this.cam.setViewOffset(w, h, ox, oy, w, h);
      }
    }
    this.drops.mesh.visible = mode === 'ride' && !me.crashed && this.rainAmt > 0.05;
    this.drops.asp.value = this.cam.aspect;
    this.drops.tan.value = Math.tan((this.cam.fov * PI) / 360);
    if (dt > 0) {
      // what hangs or falls in the air stays where it is while the camera moves through it
      const c = this.cam.position,
        l = this.lc || (this.lc = c.clone());
      let dx = c.x - l.x,
        dz = c.z - l.z;
      if (hypot(dx, dz) > 140 * dt) dx = dz = 0;
      l.copy(c);
      this.rvx = lerp(this.rvx || 0, dx / dt, 0.15);
      this.rvz = lerp(this.rvz || 0, dz / dt, 0.15);
      const y = U.uWay.value,
        v = hypot(this.rvx, this.rvz);
      if (v > 0.5) {
        y.x = this.rvx / v;
        y.y = this.rvz / v;
      }
      // the pattern repeats every 5000, so the numbers can stay small
      y.z = (y.z + dz * y.x - dx * y.y) % 5000;
      y.w = (y.w + dx * y.x + dz * y.y) % 5000;
      if (this.rainAmt > 0.02) this.rain.update(dt, this.rvx, this.rvz, dx, dz);
    }
    U.uSpeed.value = lerp(U.uSpeed.value, mode === 'ride' ? me.vx : me.vx * 0.5, 0.2);
    {
      // a camera standing by the track sees the road sharp; one that rides along sees it streak
      const p = this.cam.position,
        o = (this.eye ||= p.clone()),
        e = mode === 'ride' ? me.vx : dt > 0 ? min(100, hypot(p.x - o.x, p.z - o.z) / dt) : 0;
      o.copy(p);
      U.uMove.value = lerp(U.uMove.value, e, mode === 'ride' ? 0.2 : 0.35);
    }
    {
      const m = this.propMat?.uniforms.uSmear;
      if (m) m.value = (U.uMove.value * 0.008) / (2 * tr.ds);
    }
    if (dt > 0)
      this.ghosts.update(
        this.cam,
        U.uSun.value,
        this.theme.night || (mode !== 'ride' && mode !== 'replay') || me.crashed
          ? 0
          : (1 - this.rainAmt) * (1 - 0.8 * (this.views[0]?.u.uShade.value || 0)),
        dt,
      );
    // the eye adapts: it closes a little when the sun is in the picture, and opens in the shade of the trees
    if (!this.theme.night) {
      const m = this.cam.matrixWorld.elements,
        u = U.uSun.value,
        look = -(m[8] * u.x + m[9] * u.y + m[10] * u.z),
        into = clamp((look - 0.72) / 0.26, 0, 1) * (1 - U.uCloud.value * 0.7) * (1 - this.rainAmt),
        want = this.theme.exp * (1 + 0.34 * this.rainAmt - 0.17 * into + 0.1 * (this.views[0]?.u.uShade.value || 0));
      this.r.toneMappingExposure = this.snap ? want : lerp(this.r.toneMappingExposure, want, min(1, dt * 2.2));
    }
    if (!dry) {
      this.meter.draw(() => this.r.render(this.scene, this.cam));
      this.meter.end(performance.now());
    }
  }
  // what the camera had in view a moment ago
  // builds every program ahead of the start, the one for a rival close by included
  compile() {
    const v = this.views.find(v => v.mats);
    v?.near(1, 0.5);
    this.r.compile(this.scene, this.cam);
    v?.near(99, 1);
  }
  // How solid a rival between the camera and your own bike is drawn: right behind you it would hide the road,
  // so it turns to glass there, and only there: a hand's breadth to the side and it is whole. Only its place counts, so nothing pops
  solid(q, me) {
    const c = this.cam.position,
      ax = me.x - c.x,
      az = me.z - c.z,
      l = hypot(ax, az) || 1,
      along = ((q.x - c.x) * ax + (q.z - c.z) * az) / l,
      off = abs((q.x - c.x) * az - (q.z - c.z) * ax) / l,
      s = (a, b, v) => ((v = clamp((v - a) / (b - a), 0, 1)), v * v * (3 - 2 * v));
    return max(0.3, s(0.3, 0.7, off), s(l - 1.3, l - 0.3, along));
  }
  sees() {
    this.ball ||= new T.Sphere();
    this.fr ||= new T.Frustum();
    return this.fr.setFromProjectionMatrix(
      (this.pm ||= new T.Matrix4()).multiplyMatrices(this.cam.projectionMatrix, this.cam.matrixWorldInverse),
    );
  }
  // at night shadows fall away from the nearest masts, and swing round as they go by
  mast(b) {
    let x = 0,
      z = 0;
    for (const p of this.lamps) {
      const dx = p[0] - b.x,
        dz = p[2] - b.z,
        d = dx * dx + dz * dz;
      if (d > 14400) continue;
      const w = 1 / (d + 500) ** 1.5;
      x += dx * w;
      z += dz * w;
    }
    const l = hypot(x, z);
    if (l > 1e-6) U.uSun.value.set((x / l) * 0.58, 0.8146, (z / l) * 0.58);
  }
  // where the ghost was at this point of the lap: seconds ahead (+) or behind (-)
  ghostGap(race) {
    const g = this.ghost,
      me = race.me;
    if (!g || me.lap < 1 || me.b.crashed) return null;
    if (!g.s) {
      let i = -1,
        base = 0,
        last = 0;
      const L = this.track.len;
      g.s = g.a.map((q, n) => {
        const p = this.track.project(q[0], q[1], i, {});
        i = p.i;
        if (n && p.s - last < -L / 2) base += L;
        if (!n && p.s > L / 2) base = -L;
        last = p.s;
        return p.s + base;
      });
    }
    const s = me.prog - (me.lap - 1) * this.track.len,
      S = g.s;
    let k = this.gk || 0;
    if (k >= S.length || S[k] > s) k = 0;
    while (k < S.length - 2 && S[k + 1] < s) k++;
    this.gk = k;
    const f = (s - S[k]) / Math.max(0.1, S[k + 1] - S[k]);
    return race.t - me.lapStart - (k + clamp(f, 0, 1)) * 0.1;
  }
  playGhost(race, dt) {
    const g = this.ghost,
      a = g.a,
      u = (race.t - race.me.lapStart) * 10,
      i = Math.floor(u),
      f = u - i,
      v = this.ghostV;
    if (race.me.lap < 1 || i < 0 || i >= a.length - 1) {
      v.g.visible = false;
      return;
    }
    const A = a[i],
      B = a[i + 1],
      L = k => A[k] + (B[k] - A[k]) * f;
    let dp = B[3] - A[3];
    dp = atan2(sin(dp), cos(dp));
    const o = this.gb || (this.gb = { brk: 0, thr: 1, delta: 0, squat: 0, heave: 0, slope: 0, bank: 0 });
    o.x = L(0);
    o.z = L(1);
    o.y = L(2);
    o.psi = A[3] + dp * f;
    o.phi = o.phiT = L(4);
    o.vx = L(5);
    o.pitch = L(6);
    o.w = o.vx / 0.325;
    const d = hypot(o.x - race.me.b.x, o.z - race.me.b.z);
    v.g.visible = d > 3.2 && d < 500;
    v.sh.visible = false;
    if (v.g.visible) v.update(o, dt, o.y);
  }
  effects(r, dt) {
    const b = r.b,
      c = cos(b.psi),
      s = sin(b.psi),
      v = b.vx,
      F = this.fx,
      y = b.y;
    const rx = b.x - c * 0.715,
      rz = b.z - s * 0.715,
      fx = b.x + c * 0.735,
      fz = b.z + s * 0.735,
      road = b.surf <= 2;
    if (b.crashed) {
      this.skids.mark(r.id * 2, 0, 0, 0, 0, 0, 0, 0);
      if (b.cv > 4) {
        if (road)
          for (let i = 0; i < 2; i++)
            F.add(
              b.x + (Math.random() - 0.5),
              y + 0.05,
              b.z + (Math.random() - 0.5),
              cos(b.cpsi) * b.cv * 0.6 + (Math.random() - 0.5) * 5,
              1 + Math.random() * 3.5,
              sin(b.cpsi) * b.cv * 0.6 + (Math.random() - 0.5) * 5,
              0.035,
              0,
              0.5,
              1,
              1,
              1,
              2,
            );
        else {
          // a sliding bike ploughs the ground up: a cloud behind it and stones or turf thrown ahead
          const k = clamp(b.cv / 25, 0.2, 1);
          for (let i = 0; i < 2; i++) this.dust(b.x, y, b.z, b, 0.6 + 0.5 * k);
          for (let i = 0; i < 3; i++) this.clod(b.x, y, b.z, b.cpsi, b.cv * 0.7, b.surf === 4, 1.4);
        }
      }
      return;
    }
    this.flames(r, dt);
    // #5: soft ruby-red brake-light reflection pool on wet or night tarmac behind braking bikes
    const brkLit = b.brk > 0.14 ? Math.min(1, b.brk * 1.15) : this.wet > 0.25 ? 0.35 : 0;
    if (brkLit > 0.1 && (this.wet > 0.18 || U.uNight.value > 0.35)) {
      const dCam = r.me ? 0 : hypot(b.x - this.cam.position.x, b.z - this.cam.position.z);
      if (dCam < 50) {
        const k = brkLit * (0.28 + 0.42 * this.wet + 0.48 * U.uNight.value) * (1 - dCam / 55);
        this.glow.at(this.lit++, b.x - c * 1.35, y, b.z - s * 1.35, b.psi, b.slope, k, [1.15, 0.04, 0.015], 0.85, 0.55);
      }
    }
    const slideR = clamp((b.usedR - 1.0) * 0.8, 0, 1) * clamp(v / 8, 0, 1),
      // a grabbed brake leaves a broken line: the front tyre skips along the road; pressured rivals also puff lock-up smoke
      skip = (b.snatch || 0) > 0.25 && sin(b.dist * 2.4) > 0 ? b.snatch * 0.7 : 0,
      lockPuff = b.lockSmoke > 0 ? clamp(b.lockSmoke, 0, 1) : 0,
      slideF = max(clamp((b.usedF - 1.05) * 0.8, 0, 1), skip, lockPuff * 0.85) * clamp(v / 8, 0, 1);
    if (road) {
      this.skids.mark(r.id * 2, rx, y + 0.008, rz, -s, c, 0.075, this.wet < 0.4 ? slideR * 0.55 : 0);
      this.skids.mark(r.id * 2 + 1, fx, y + 0.008, fz, -s, c, 0.045, this.wet < 0.4 ? slideF * 0.45 : 0);
    } else {
      // soft ground keeps the line of both wheels: a groove in gravel, a faint one in grass
      const k = clamp(v / 4, 0, 1) * (b.surf === 4 ? 0.9 : 0.4) * (0.7 + 0.4 * Math.random());
      this.skids.mark(r.id * 2, rx, y + 0.012, rz, -s, c, 0.13, k, true);
      this.skids.mark(r.id * 2 + 1, fx, y + 0.012, fz, -s, c, 0.1, k * 0.8, true);
    }
    if (road && this.wet < 0.4 && (slideR > 0.28 || slideF > 0.36)) {
      // rubber smoke: many thin wisps strung out between this frame and the last, so that they join up into a trail
      const f = slideF > slideR,
        q = max(slideR, slideF),
        n = 2 + Math.round(v / 16); // the faster, the more of them and the fainter, so no gaps open up
      for (let i = 0; i < n; i++)
        if (Math.random() < 0.1 + 0.6 * q) {
          const u = Math.random() * v * dt,
            j = () => (Math.random() - 0.5) * 0.22;
          F.add(
            (f ? fx : rx) - c * u + j(),
            y + 0.08 + Math.random() * 0.12,
            (f ? fz : rz) - s * u + j(),
            c * v * 0.36 + j() * 6,
            0.3 + Math.random() * 0.7,
            s * v * 0.36 + j() * 6,
            0.25 + Math.random() * 0.3,
            1 + 2.2 * q * Math.random(),
            0.35 + (0.4 + 0.6 * q * q) * Math.random(),
            0.86,
            0.86,
            0.88,
            (0.03 + 0.15 * q * q) * (0.4 + 1.2 * Math.random()) * min(1, 2.6 / n),
          );
        }
    }
    if (!road && v > 3) {
      // the back wheel throws up what it runs over, more with speed and most of all on the gas
      const g = b.surf === 4,
        gas = b.thr > 0.1 ? b.thr : 0,
        k = clamp(v / 28, 0, 1) * 0.6 + gas * 0.5;
      // several puffs strung out between this picture and the last, so that they join up
      for (let n = dt * (g ? 60 + v * 3.5 : 24) * (0.3 + k); n > 0; n--)
        if (Math.random() < n) {
          const u = Math.random() * v * dt;
          this.dust(rx - c * u, y, rz - s * u, b, min(1, k + 0.15) * (g ? 0.75 : 0.5));
        }
      for (let n = dt * (g ? 340 : 70) * k; n > 0; n--)
        if (Math.random() < n) this.clod(rx, y, rz, b.psi, v * (1 - 0.35 * gas), g, 0.6 + k);
    }
    // #4: light earthy dust puffs when skimming a kerb or the outer dirt verge in dry conditions
    if (road && this.wet < 0.25 && v > 14 && (b.surf === 1 || abs(b.p.d) > this.track.hw - 0.15) && Math.random() < dt * (b.surf === 1 ? 14 : 9)) {
      const k = clamp((v - 12) / 40, 0.2, 1);
      F.add(
        rx + (Math.random() - 0.5) * 0.25,
        y + 0.06,
        rz + (Math.random() - 0.5) * 0.25,
        c * v * 0.32 + (Math.random() - 0.5) * 1.4,
        0.35 + Math.random() * 0.55,
        s * v * 0.32 + (Math.random() - 0.5) * 1.4,
        0.24 + Math.random() * 0.18,
        1.4 + 0.8 * k,
        0.45 + 0.35 * Math.random(),
        0.58,
        0.49,
        0.36,
        0.16 * k,
      );
    }
    // #6: wet-weather roost spray plumes — rival bikes kick up denser, taller spray wakes while player's stays clear
    if (this.wet > 0.15 && road && v > 14) {
      const own = r.me && this.riding,
        k = clamp((v - 14) / 46, 0, 1),
        rate = own ? 40 : 54 + 34 * k,
        nPuff = dt * rate * this.wet * (1 - U.uDry.value);
      for (let n = nPuff; n > 0; n--)
        if (Math.random() < n) {
          const u = Math.random() * v * dt,
            spread = own ? 1.8 : 2.6 + 1.2 * k;
          F.add(
            rx - c * (0.35 + u),
            y + (own ? 0.2 : 0.24 + 0.22 * k * Math.random()),
            rz - s * (0.35 + u),
            c * v * (own ? 0.6 : 0.72 + 0.12 * Math.random()) + (Math.random() - 0.5) * spread,
            (own ? 0.4 + 0.6 * k : 0.75 + 1.35 * k) * (0.5 + 0.5 * Math.random()),
            s * v * (own ? 0.6 : 0.72 + 0.12 * Math.random()) + (Math.random() - 0.5) * spread,
            own ? 0.4 + 0.45 * Math.random() : 0.5 + 0.65 * Math.random(),
            own ? 1.8 : (2.1 + 2.4 * k) * (0.55 + 0.85 * Math.random()),
            own ? 0.45 : 0.55 + 0.55 * k * Math.random(),
            0.96,
            1.0,
            1.05,
            own ? 0.11 * clamp(v / 40, 0.3, 1) : (0.14 + 0.22 * k) * (0.55 + 0.7 * Math.random()),
          );
        }
    }
    // #4: titanium knee/peg-slider sparks at max lean (>54°) or clipping an apex kerb (>45°)
    const kerbHit = b.surf === 1 && abs(b.phi) > 0.78 && v > 16;
    if (road && this.wet < 0.35 && ((abs(b.phi) > 0.94 && v > 20) || kerbHit)) {
      const rate = kerbHit ? 28 : 16 + 24 * clamp((abs(b.phi) - 0.94) / 0.14, 0, 1);
      if (Math.random() < dt * rate) {
        const g = sign(b.phi),
          j = () => Math.random() - 0.5;
        for (let i = 0; i < (kerbHit ? 2 : 1); i++)
          F.add(
            b.x - s * g * 0.54 + j() * 0.08,
            y + 0.03,
            b.z + c * g * 0.54 + j() * 0.08,
            c * v * (0.42 + 0.22 * Math.random()) - s * g * (0.8 + Math.random() * 1.4) + j() * 2.2,
            0.7 + Math.random() * 2.1,
            s * v * (0.42 + 0.22 * Math.random()) + c * g * (0.8 + Math.random() * 1.4) + j() * 2.2,
            0.022 + Math.random() * 0.012,
            0,
            0.16 + Math.random() * 0.22,
            1,
            0.72,
            0.28,
            2,
          );
      }
    }
  }
  // fuel burning in the exhaust: small flickers whenever the gas is shut at high revs, and with each gear taken down on the way into a corner
  // one short blue-orange burst, which lights the back tyre and the road and leaves a few sparks
  flames(r, dt) {
    const b = r.b,
      v = b.vx,
      c = cos(b.psi),
      s = sin(b.psi),
      L = this.race.spec.redline,
      f = (r.view.flash ||= { gear: b.gear, k: 0, u: r.view.u.uFlash.value }),
      down = b.gear < f.gear;
    f.gear = b.gear;
    const near = r.me || hypot(b.x - this.cam.position.x, b.z - this.cam.position.z) < 48,
      burst = near && down && v > 14 && b.thr < 0.35 && b.rpm > 0.48 * L,
      pop = !burst && near && b.thr < 0.14 && b.rpm > 0.5 * L && v > 18 && Math.random() < dt * 4.5;
    if (burst) f.k = 1;
    if (!burst && !pop && f.k < 0.02) {
      f.u.w = 0;
      return;
    }
    const m = r.view.g.matrix.elements,
      mouths = MOUTHS[SHAPES[r.team.make]?.pipes] || MOUTHS.under,
      P = (X, Y, Z, back) => [
        m[0] * X + m[4] * Y + m[8] * Z + m[12] - c * back,
        m[1] * X + m[5] * Y + m[9] * Z + m[13],
        m[2] * X + m[6] * Y + m[10] * Z + m[14] - s * back,
      ];
    for (const [X, Y, Z, z] of mouths) {
      if (pop && Math.random() < 0.78) {
        const p = P(X, Y, Z, v * 0.96 * dt);
        this.fx.add(...p, c * v * 0.96, 0.1, s * v * 0.96, z * 1.15, 0.5, 0.036 + Math.random() * 0.024, 1, 1, 1, 3);
      }
      if (burst) {
        // blue-white inner flame tongue + bright orange core that keeps up with the pipe
        this.fx.add(...P(X - 0.05, Y, Z, v * dt), c * v, 0, s * v, z * 2.6, -1, 0.09, 1, 1, 1, 4);
        this.fx.add(...P(X - 0.14, Y - 0.01, Z, v * dt), c * v * 0.985, 0, s * v * 0.985, z * 1.9, -0.7, 0.07, 1, 1, 1, 3);
        for (let i = 0; i < 3; i++) {
          const j = () => Math.random() - 0.5;
          this.fx.add(
            ...P(X - 0.1, Y, Z, v * dt),
            c * v * (0.86 + 0.1 * Math.random()) + j() * 3,
            0.6 + j() * 3,
            s * v * (0.86 + 0.1 * Math.random()) + j() * 3,
            0.014,
            0,
            0.12 + Math.random() * 0.2,
            1,
            1,
            1,
            2,
          );
        }
      }
    }
    const [X, Y, Z] = mouths[0];
    f.u.set(...P(X - 0.06, Y - 0.05, Z, 0), f.k * 2.3);
    if (f.k > 0.02) this.glow.at(this.lit++, b.x - c * 1.25, b.y, b.z - s * 1.25, b.psi, b.slope, f.k * 0.48);
    f.k *= exp(-dt * 17);
  }
  // one stone or lump of turf, thrown up from the ground. k: how hard
  clod(x, y, z, dir, v, stones, k = 1) {
    const j = () => Math.random() - 0.5,
      l = 0.4 + Math.random() * 0.5,
      u = v * (0.35 + 0.65 * Math.random()),
      t = 0.2 + 0.4 * Math.random(); // no two the same shade
    this.fx.add(
      x + j() * 0.3,
      y + 0.05,
      z + j() * 0.3,
      cos(dir) * u + j() * 5 * k,
      1 + Math.random() * 3.4 * k,
      sin(dir) * u + j() * 5 * k,
      stones ? 0.018 + 0.034 * Math.random() ** 2 : 0.045,
      0,
      l,
      stones ? 0.78 * t : 0.12 * t,
      stones ? 0.68 * t : 0.13 * t,
      stones ? 0.52 * t : 0.06 * t,
      0.998,
    );
  }
  dust(x, y, z, b, k) {
    const g = b.surf === 4,
      v = b.crashed ? b.cv : b.vx,
      dir = b.crashed ? b.cpsi : b.psi;
    // it billows out to both sides and hangs back, so it trails along behind
    const e = (Math.random() - 0.5) * (1.6 + v * 0.13),
      u = v * (0.3 + 0.3 * Math.random()),
      t = 0.9 + 0.25 * Math.random();
    this.fx.add(
      x - sin(dir) * e * 0.15,
      y + 0.08,
      z + cos(dir) * e * 0.15,
      cos(dir) * u - sin(dir) * e,
      0.4 + 0.7 * Math.random(),
      sin(dir) * u + cos(dir) * e,
      0.35,
      2.6,
      0.8 + 0.6 * Math.random(),
      (g ? 0.84 : 0.5) * t,
      (g ? 0.66 : 0.46) * t,
      (g ? 0.43 : 0.3) * t,
      0.6 * k,
    );
  }
  ride(dt, b, race) {
    const m = this.sm,
      C = this.cam,
      k = r => 1 - exp(-dt * r),
      v = b.vx,
      mode = b.crashed ? 1 : (this.camMode ?? store.set.cam),
      tr = this.track;
    if (this.snap) {
      m.yaw = b.psi;
      m.roll = 0;
      m.y = b.y;
      m.pitch = 0;
      m.lx = m.lz = 0;
      this.snap = false;
      m.fov = 60;
      m.nod = m.nv = 0;
    }
    const hd = b.crashed ? b.cpsi : b.psi;
    let dy = atan2(sin(hd - m.yaw), cos(hd - m.yaw));
    const slip = b.crashed ? 0 : atan2(b.vy, max(v, 6));
    dy += slip * 0.7;
    m.yaw += dy * k(b.crashed ? 1.5 : mode < 2 ? 7.5 : 26);
    m.y += (b.y - m.y) * k(24);
    m.sl = lerp(m.sl || 0, b.slope, k(7));
    const w = clamp(v / 92, 0, 1);
    m.shake = lerp(
      m.shake,
      (b.surf === 1 ? 0.5 : b.surf >= 3 ? 1 : 0) * clamp(v / 25, 0, 1) +
        (b.crashed
          ? 0.3
          : (b.snap || 0) * 1.6 + clamp(max(b.usedR - 1.2, b.usedF - 1.2, 0) * 0.25, 0, 0.35) + abs(b.bumpV || 0) * 0.3),
      k(12),
    );
    // A gear change is felt as a soft nudge of the view, two centimetres that build up over several pictures. It waits for the sound,
    // which a phone plays a moment after the picture
    if (b.gear !== m.gear) {
      if (m.gear && !b.crashed) {
        m.gearUp = b.gear > m.gear;
        m.gearIn = this.lag;
      }
      m.gear = b.gear;
    }
    if (m.gearIn > 0 && (m.gearIn -= dt) <= 0) m.push = m.gearUp ? -0.15 : 0.12;
    m.push = lerp(m.push || 0, 0, k(9));
    m.nudge = lerp(m.nudge || 0, m.push, k(16));
    const tow = clamp((1 - (b.drag ?? 1)) * 3.2, 0, 1) * w;
    const sh = m.shake * 0.035 + w * w * 0.007 + tow * 0.004,
      t = U.uTime.value,
      heave = (sin(t * 5.3) + sin(t * 8.9 + 1.3) * 0.7 + sin(t * 13.7) * 0.4) * (tow * 0.028 + w * w * 0.006),
      jx = (sin(t * 71) + sin(t * 43.7)) * sh,
      jy = (sin(t * 63) + sin(t * 97.3)) * sh;
    m.ax = lerp(m.ax || 0, clamp(b.ax / 12, -1.3, 1.1), k(5));
    // the view nods with the weight: down on the brakes, up on the gas, and once past before it settles
    {
      const to = b.crashed ? 0 : clamp(-(b.moved ?? b.axf ?? 0) / 10, -1, 1.3),
        h = min(dt, 0.033);
      m.nv = ((m.nv || 0) + (to - (m.nod || 0)) * 90 * h) * exp(-10 * h);
      m.nod = clamp((m.nod || 0) + m.nv * h, -1.5, 1.8);
    }
    const c = cos(m.yaw),
      s = sin(m.yaw),
      lk = b.lookYaw || 0;
    if (mode < 2) {
      // #3: Optional Apex Look-Ahead ('off' / 'partial' / 'on') anticipates upcoming corner curvature so exits read earlier
      const apexAmt =
          store.set.apexCam === 'partial' ? 0.5 : store.set.apexCam && store.set.apexCam !== 'off' ? 1 : 0,
        apex =
          apexAmt && !b.crashed && b.p?.s != null
            ? clamp(tr.lerp(tr.kl, b.p.s + clamp(v * 0.85, 22, 52)) * 13.5, -0.24, 0.24) *
              clamp(v / 20, 0, 1) *
              apexAmt
            : 0;
      const D = (mode ? 5 : 3.5) + (m.ax - m.nudge) * 0.3 - w * 0.2,
        H = (mode ? 2.05 : 1.62) - w * w * (mode ? 0.3 : 0.14) * max(0, 1 - abs(b.phi) * 2.5); // nearer the road on a fast straight, where it rushes by
      m.lat = lerp(m.lat || 0, b.crashed ? 0 : sin(b.phi) * 0.38 - apex * 0.42, k(5.5));
      const x = b.x - c * D - s * m.lat,
        z = b.z - s * D + c * m.lat;
      let y = m.y - m.sl * D * 0.85 + H + abs(m.lk || 0) * 0.55; // a little higher in tight corners, to see over the rider
      const p = tr.project(x, z, b.i, this._p || (this._p = {}));
      y = max(y, tr.heightAt(p.s, p.d) + 0.6);
      C.position.set(x - s * heave * 0.6, y + jy + heave * 0.35 - m.nod * 0.05, z + c * heave * 0.6);
      m.lk = lerp(m.lk || 0, lk * 0.68 + apex, k(3.4));
      const ya = m.yaw + m.lk,
        L = 9;
      C.up.set(0, 1, 0);
      C.lookAt(b.x + cos(ya) * L + jx, m.y + m.sl * L + (mode ? 0.75 : 0.82) - m.nod * 0.17, b.z + sin(ya) * L);
      // the horizon stays almost level, which makes the bike's own lean look as deep as it is
      m.roll = lerp(m.roll, b.crashed ? 0 : b.phi * [0, 0.08, 0.24][store.set.tilt] - slip * 0.5, k(6));
      C.rotateZ(-m.roll);
      m.fov = lerp(m.fov, 55 + 13 * w ** 1.15 + (b.thr > 0.9 ? 1.5 : 0), k(3));
      if (race.intro && race.phase === 'grid' && race.count < race.intro + 1.3) {
        // a sweep from the front wheel round to the riding view while the grid settles
        const u = clamp(race.count / (race.intro + 1.3), 0, 1),
          e = u * u * (3 - 2 * u),
          a = m.yaw + 0.42 + (PI - 0.42) * e,
          R = 3.1 + (D - 3.1) * e,
          V = this._i || (this._i = new T.Vector3());
        V.set(b.x + cos(a) * R, m.y + 0.62 + (H - 0.62) * e, b.z + sin(a) * R);
        C.position.lerpVectors(V, C.position, e ** 3);
        C.up.set(0, 1, 0);
        V.set(b.x + cos(m.yaw) * L * e ** 2, m.y + 0.74 + 0.08 * e, b.z + sin(m.yaw) * L * e ** 2);
        C.lookAt(V);
      }
    } else {
      // on the bike: the rider's own eyes, or the nose of the fairing
      const h = mode === 2,
        view = race.me.view,
        M = view.g.matrix,
        V = this._v || (this._v = new T.Vector3());
      if (h) {
        // the eyes stay nearer to the middle of the bike than the head you see from outside, which hangs far down beside it
        const g = view.sm.hang || 0,
          p = [view.pose.m[108], view.pose.m[109], sign(g) * 0.4 * abs(g) ** 2.5],
          q = this._h || (this._h = new Float32Array(3));
        if (this.snap2 !== race) {
          q[0] = p[0];
          q[1] = p[1];
          q[2] = p[2];
          this.snap2 = race;
        }
        for (let i = 0; i < 3; i++) q[i] = lerp(q[i], p[i], k(14));
        V.set(min(q[0] - 0.02, -0.07), max(q[1] + 0.13, 1.3), q[2] * 0.62);
        view.dashboard(b, dt, store.set.units === 'mph', fmt(race.t - race.me.lapStart, 1));
      } else {
        V.set(0.64, 1.2, 0);
        view.plain();
      }
      V.applyMatrix4(M);
      C.position.set(V.x + jx * 0.3, V.y + jy * 0.3 + heave * 0.25, V.z);
      m.lk = lerp(m.lk || 0, lk * (h ? 0.55 : 0.5), k(4));
      const ya = b.psi + m.lk;
      m.pt = lerp(m.pt || 0, b.pitch, k(12));
      C.up.set(0, 1, 0);
      C.lookAt(
        C.position.x + cos(ya) * 10,
        C.position.y + b.slope * 10 - (h ? 1.5 : 0.7) + (m.ax + m.nudge * 0.6) * 0.35 + heave * 3 + sin(m.pt) * 7,
        C.position.z + sin(ya) * 10,
      );
      m.roll = lerp(m.roll, b.phi * (h ? [0.1, 0.3, 0.6] : [0.2, 0.5, 0.78])[store.set.tilt] + heave * 0.35, k(16));
      C.rotateZ(-m.roll);
      m.fov = lerp(m.fov, (h ? 72 : 61) + 13 * w ** 1.15, k(3));
    }
    if (abs(C.fov - m.fov) > 0.05) {
      C.fov = m.fov;
      C.updateProjectionMatrix();
    }
  }
  // replay: a small director that mixes trackside, onboard, bike-to-bike and aerial shots
  replayCam(dt, b, race) {
    const D = this.dir || (this.dir = { kind: 'tv', t: 0 }),
      C = this.cam;
    D.t -= dt;
    const want = race.shot || 'auto';
    if (want !== 'auto') {
      if (D.kind !== want) {
        D.kind = want;
        this.snap = true;
      }
    } else if (D.t <= 0 || D.who !== race.me || (b.crashed && D.kind !== 'tv' && D.kind !== 'heli')) {
      const r = Math.random(),
        was = D.kind;
      D.kind = b.crashed ? 'heli' : was !== 'tv' ? 'tv' : r < 0.5 ? 'tv' : r < 0.66 ? 'front' : r < 0.82 ? 'nose' : 'heli';
      D.t = D.kind === 'tv' ? 11 : 5.5;
      if (D.kind !== was || D.who !== race.me) this.snap = true;
      D.who = race.me;
    }
    const k = r => 1 - exp(-dt * r);
    if (D.kind === 'tv') {
      this.camMode = undefined;
      this.tv(dt, b);
      return;
    }
    if (D.kind === 'nose' || D.kind === 'chase') {
      this.camMode = D.kind === 'nose' ? 3 : 1;
      this.ride(dt, b, race);
      this.camMode = undefined;
      return;
    }
    if (D.kind === 'free') {
      // the viewer's own camera: drag to go round, pinch to come closer
      const f = race.free,
        R = f.d * cos(f.p),
        a = b.psi + f.a,
        q = b.crashed && b.rider ? b.rider : b;
      C.position.set(q.x + cos(a) * R, b.y + 0.62 + f.d * sin(f.p), q.z + sin(a) * R);
      const p = this.track.project(C.position.x, C.position.z, b.i, this._p || (this._p = {}));
      C.position.y = max(C.position.y, this.track.heightAt(p.s, p.d) + 0.12);
      C.up.set(0, 1, 0);
      C.lookAt(q.x, b.y + 0.62, q.z);
      if (C.fov !== 42) {
        C.fov = 42;
        C.updateProjectionMatrix();
      }
      return;
    }
    const m = this.sm;
    if (this.snap) {
      m.yaw = b.crashed ? b.cpsi : b.psi;
      m.y = b.y;
      this.snap = false;
    }
    const h = b.crashed ? b.cpsi : b.psi;
    m.yaw += atan2(sin(h - m.yaw), cos(h - m.yaw)) * k(D.kind === 'heli' ? 1.2 : 9);
    m.y += (b.y - m.y) * k(8);
    const c = cos(m.yaw),
      s = sin(m.yaw),
      t = U.uTime.value;
    C.up.set(0, 1, 0);
    if (D.kind === 'heli') {
      C.position.set(b.x - c * 17 + sin(t * 0.4) * 0.5, m.y + 10.5, b.z - s * 17);
      C.lookAt(b.x + c * 5, m.y + 0.5, b.z + s * 5);
      m.fov = 29;
    } else {
      const a = 0.28 * sin(t * 0.35) + 0.1;
      C.position.set(b.x + cos(m.yaw + a) * 4.3, m.y + 0.85 + sin(t * 37) * 0.006, b.z + sin(m.yaw + a) * 4.3);
      C.lookAt(b.x, m.y + 0.72, b.z);
      C.rotateZ(b.phi * 0.1);
      m.fov = 46;
    }
    const p = this.track.project(C.position.x, C.position.z, b.i, this._p || (this._p = {}));
    C.position.y = max(C.position.y, this.track.heightAt(p.s, p.d) + 0.45);
    if (C.fov !== m.fov) {
      C.fov = m.fov;
      C.updateProjectionMatrix();
    }
  }
  orbitCam(dt, b) {
    const C = this.cam;
    this.orbit += dt * 0.1;
    const a = this.orbit + b.psi + 2.45,
      D = 3.7;
    C.position.set(b.x + cos(a) * D, b.y + 1.12, b.z + sin(a) * D);
    C.up.set(0, 1, 0);
    C.lookAt(b.x, b.y + 0.62, b.z);
    const f = 44;
    if (C.fov !== f) {
      C.fov = f;
      C.updateProjectionMatrix();
    }
    const w = innerWidth,
      h = innerHeight;
  }
  tv(dt, b) {
    let cut = this.snap; // a new camera starts with its lens already set
    const C = this.cam,
      tr = this.track;
    if (
      !this.tvs ||
      abs(((((b.p.s - this.tvs.s) % tr.len) + tr.len * 1.5) % tr.len) - tr.len / 2) > 130 ||
      this.tvid !== this.id
    ) {
      const s = b.p.s + 95,
        k = tr.lerp(tr.k, s),
        sd = k > 0 ? -1 : 1,
        o = tr.at(s, sd * (tr.hw + min(8, tr.runoff(s, sd) - 1.5)), {});
      // on a tower, to see over the boards and barriers
      this.tvs = { s: tr.wrap(s), x: o.x, y: o.y + 3.4 + Math.random() * 1.6, z: o.z };
      this.tvid = this.id;
      cut = true;
    }
    const t = this.tvs;
    C.position.set(t.x, t.y, t.z);
    C.up.set(0, 1, 0);
    C.lookAt(b.x + cos(b.psi) * b.vx * 0.06, b.y + 0.7, b.z + sin(b.psi) * b.vx * 0.06);
    const d = hypot(b.x - t.x, b.z - t.z),
      f = clamp(344 / max(d, 7), 3.4, 46), // about six metres of height in the frame, as a cameraman would
      nf = cut ? f : lerp(C.fov, f, 0.12);
    if (abs(C.fov - nf) > 0.05) {
      C.fov = nf;
      C.updateProjectionMatrix();
    }
  }
  // one sharp still of the current view
  photo() {
    const w = innerWidth,
      h = innerHeight;
    this.r.setPixelRatio(Math.min(4, 2400 / w));
    this.r.setSize(w, h, false);
    this.px = h * this.r.getPixelRatio();
    this.r.render(this.scene, this.cam);
    return new Promise(ok => {
      this.r.domElement.toBlob(
        b => {
          this.resize();
          ok(b);
        },
        'image/jpeg',
        0.93,
      );
    });
  }
  // Keeps the picture smooth: sharpness steps down when frames are missed, creeps back up when there is room, and remembers what
  // this phone can hold. Works from missed frames, not averages, so a 90 Hz screen gets even pacing too.
  // `cap` is the time between pictures when their number is limited, or 0.
  pace(ms, cap = 0) {
    const q = this.q;
    if (ms > 90) return;
    const N = 60,
      b = q.buf || (q.buf = new Float32Array(N));
    b[q.n++] = ms;
    if (q.n < N) return;
    q.n = 0;
    let a = 0;
    for (const x of b) a += x / N;
    b.sort();
    q.avg = a;
    const hz = clamp(b[8], 6.5, 16.9);
    q.hz = hz < q.hz ? hz : lerp(q.hz, hz, 0.25);
    if (cap) q.hz = cap;
    let miss = 0;
    for (const x of b) if (x > q.hz * 1.45) miss++;
    miss /= N;
    if (!cap && b[54] - b[6] < 2.5 && a < 17.6) {
      miss = 0;
      q.hz = clamp(a, 6.5, 16.9);
    }
    q.miss = miss;
    let s = q.scale;
    // How much of its time the graphics chip is busy. Keeping up is not enough: a chip that is always busy is what heats the phone and drains
    // it, so sharpness only goes up while there is plenty of room.
    const busy = this.meter.gpu / Math.max(q.hz, a);
    q.hold = Math.max(0, q.hold - 1);
    const floor = 0.6;
    if ((miss > 0.12 || a > Math.max(19.5, cap * 1.12) || busy > 0.9) && s > floor) {
      if (++q.slow > 1 || a > Math.max(20.5, cap * 1.25)) {
        q.top = s * 0.97;
        q.hold = 60;
        s = Math.max(floor, s * (a > Math.max(24, cap * 1.45) ? 0.84 : 0.9));
        q.good = q.slow = 0;
      }
    } else {
      q.slow = 0;
      if (miss < 0.04 && s < 1 && busy < 0.55 && ++q.good > 4) {
        q.good = 0;
        if (!q.hold || s * 1.06 < q.top) s *= 1.06;
      }
    }
    s = clamp(s, floor, 1);
    if (abs(s - q.scale) > 0.03) {
      q.scale = s;
      store.scale = s;
      save();
      this.resize();
    }
  }
}
