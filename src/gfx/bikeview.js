// Draws a bike and rider: team colours, painted panels, sky reflections and a projected shadow.
import { MAKES } from '../makes.js';
import * as T from '../../vendor/three.min.js';
import { U, lin } from './common.js';
import { buildBike, buildGlass, NB } from './bikemesh.js';
import { liveryTexture } from './livery.js';
import { makePose, poseBike, poseLoose } from './pose.js';
import * as look from './looks.js';
import { TOP } from '../classes.js';
const NO = 10;
const OCC = /* glsl */ `uniform vec4 uOc[${NO}]; uniform vec3 uSB; varying vec2 vA; varying vec3 vP;
void occl(vec3 q,vec3 n){ float a=1.,s=1.; for(int i=0;i<${NO};i++){ vec4 o=uOc[i]; vec3 d=o.xyz-q; float l=length(d), f=smoothstep(o.w*.92,o.w*1.35,l); a*=1.-f*min(.75,max(0.,dot(n,d)/l+.25)*o.w*o.w/(l*l)*.95); float t=dot(d,uSB); if(t>0.){ float h=length(d-uSB*t); s*=mix(1.,smoothstep(o.w*.55,o.w*1.12,h),f); } } vA=vec2(a,s); }
`;
const VERT = /* glsl */ `uniform mat4 uB[${NB}]; attribute vec4 aC; attribute vec2 aM; attribute vec3 aB; varying vec4 vC; varying vec2 vM,vU; varying vec3 vN,vW; varying float vY;
void main(){ mat4 b0=uB[int(aB.x+.5)], b1=uB[int(aB.y+.5)]; HEAD vec4 p=vec4(position,1.); vec3 q=mix((b0*p).xyz,(b1*p).xyz,aB.z); vec3 n=mix(mat3(b0)*normal,mat3(b1)*normal,aB.z); vY=q.y;
`;
const mainMat = () =>
  new T.ShaderMaterial({
    side: T.DoubleSide,
    vertexShader:
      OCC +
      // seen from the helmet, head, torso and upper arms are left out of the picture but keep their shadow: each upper arm (bones 7 and 9)
      // shrinks to its elbow, where the forearm starts
      ('uniform float uNoHead,uFar,uTime; ' + look.AIR_IN + 'uniform vec3 uSun;' + VERT).replace(
        'HEAD',
        'if(uNoHead>.5){ if(abs(aB.x-5.)<1.5) b0*=0.; if(abs(aB.y-5.)<1.5) b1*=0.; if(abs(aB.x-8.)==1.) b0=mat4(vec4(0.),vec4(0.),vec4(0.),uB[int(aB.x+1.5)][3]); if(abs(aB.y-8.)==1.) b1=mat4(vec4(0.),vec4(0.),vec4(0.),uB[int(aB.y+1.5)][3]); }',
      ) +
      `vA=vec2(1.); if(uFar<1.){ occl(q,normalize(n)); vA=mix(vA,vec2(1.),uFar); } vP=position; vC=aC; vM=aM; vU=uv; vN=mat3(modelMatrix)*n; vW=(modelMatrix*vec4(q,1.)).xyz; ${look.AIR_AT} gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`,
    fragmentShader: look.bikes,
  });
const shadowMat = () =>
  new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -6,
    polygonOffsetUnits: -20,
    stencilWrite: true,
    stencilFunc: T.EqualStencilFunc,
    stencilRef: 0,
    stencilZPass: T.IncrementStencilOp,
    vertexShader:
      VERT.replace('HEAD', '') +
      // In the rain there is no sun to cast it. The same shape is then laid down as what the wet road mirrors: each point as far below the
      // road as it stands above, moved along the line to the eye until it meets the surface. It fades from the wheels upwards
      `vec3 w=(modelMatrix*vec4(q,1.)).xyz; float up=max(dot(w,uPl.xyz)-uPl.w,0.); if(uMirror>0.){ float e=max(dot(cameraPosition,uPl.xyz)-uPl.w,.2); up*=1.15; vec3 m=w-uPl.xyz*(dot(w,uPl.xyz)-uPl.w+up); vW=m+(cameraPosition-m)*(up/(up+e)); vK=e; } else { float k=up/max(.2,dot(uSun,uPl.xyz)); vW=w-uSun*k; vK=0.; } vAt=modelMatrix[3].xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vW+uPl.xyz*.015,1.); gl_Position.z-=.075/max(gl_Position.w,.5); }`, // nudged towards the eye, so that it also falls across raised kerbs
    fragmentShader: `precision highp float; uniform float uSh,uMirror; varying float vK; varying vec3 vW,vAt; void main(){ float a=uSh; if(vK>0.){ float h=vK*distance(vW.xz,vAt.xz)/max(distance(vW.xz,cameraPosition.xz),.5); a=.58*uMirror*pow(1.-smoothstep(.0,1.65,h),1.6); } gl_FragColor=vec4(.01,.012,.02,a); }`,
  });
// Detail of a bike right in front of you while riding. In golden haze it covers so few pixels that a quarter of its triangles can go unnoticed;
// replays, the podium, the front page and the helmet view still get all of it
export const NEAR = 0.71;
const GLASS = {};
let GEO = {};
export const geometry = (q, wings = true, make = 'felsina') => {
  const k = make + q + (wings ? '' : 'n');
  if (!GEO[k]) {
    GEO[k] = buildBike(q, wings, make);
    GEO[k].userData.keep = true;
  }
  return GEO[k];
};
// the marking on the sidewall tells the compound
const BAND = { soft: '#d8202a', medium: '#f0c21c', hard: '#e9e9e4', wet: '#2f7fe0' };
export class BikeView {
  constructor(team, { hero = false, ghost = false, spec = TOP } = {}) {
    this.spec = spec;
    this.wings = spec === TOP;
    this.make = MAKES[team.make] ? team.make : 'felsina';
    this.pose = makePose();
    this.g = new T.Group();
    this.g.matrixAutoUpdate = false;
    const cv = v => {
      const c = lin(v);
      return c;
    };
    const u = {
      ...U,
      uB: { value: this.pose.m },
      uLiv: { value: liveryTexture(team, hero ? 2048 : 512) },
      uPal: {
        value: [
          new T.Vector3(1, 1, 1),
          lin(BAND.medium),
          cv(team.main),
          cv(team.second),
          cv(team.accent),
          cv(team.suit),
          cv(team.suit2),
          cv(team.boot || team.suit2),
          cv(team.boot || team.suit2), // passed through where a boot meets painted leather
        ],
      },
      uHeat: { value: 0 },
      uBrakeL: { value: 0 },
      uCock: { value: 0 },
      uMet: { value: team.metal || 0 },
      uNoHead: { value: 0 },
      uShade: { value: 0 },
      uPl: { value: new T.Vector4(0, 1, 0, 0) },
      uSh: { value: 0.5 },
      uSolid: { value: 1 },
      uMirror: { value: 0 },
      uFar: { value: 0 }, // too far off for the shadows of its own parts to show
      uOc: { value: Array.from({ length: NO }, () => new T.Vector4(0, -9, 0, 0.01)) },
      uSB: { value: new T.Vector3(0, 1, 0) },
      uFlash: { value: new T.Vector4() }, // where the exhaust has just spat fire, and how bright it still is
    };
    this.u = u;
    const mm = mainMat();
    if (ghost) {
      mm.defines = { GHOST: 1 };
      mm.transparent = true;
      mm.depthWrite = false;
    }
    mm.uniforms = u;
    const sm = shadowMat();
    sm.vertexShader =
      'uniform vec4 uPl; uniform vec3 uSun; uniform float uMirror; varying float vK; varying vec3 vAt;\n' + sm.vertexShader;
    sm.uniforms = u;
    this.mesh = new T.Mesh(geometry(hero ? 1 : 0.5, this.wings, this.make), mm);
    if (!hero && !ghost) {
      // A rival right behind you is seen through; see near(). Its surface is laid down first without any colour, so that only
      // the side facing you shows, not the engine and the far side behind it
      this.mats = [mm, mainMat(), mainMat()];
      for (const m of this.mats.slice(1)) {
        m.defines = { CLOSE: 1 };
        m.uniforms = u;
        m.transparent = true;
      }
      this.mats[2].colorWrite = false;
    }
    this.mesh.renderOrder = ghost ? 85 : -2; // solid bikes first so the road behind them is never worked out
    this.sh = new T.Mesh(geometry(0.25, this.wings, this.make), sm);
    this.sh.renderOrder = 8;
    this.hero = hero;
    const L = [this.mesh, this.sh];
    if (hero) {
      const gm = mainMat();
      gm.defines = { GLASS: 1 };
      gm.uniforms = u;
      gm.transparent = true;
      gm.depthWrite = false;
      const pane = (GLASS[this.make] ||= buildGlass(this.make));
      pane.userData.keep = true;
      const gl = new T.Mesh(pane, gm);
      gl.renderOrder = 90;
      L.push(gl);
      const c = (this.dc = document.createElement('canvas'));
      c.width = 384;
      c.height = 200;
      this.dctx = c.getContext('2d');
      this.dt = new T.CanvasTexture(c);
      this.dt.colorSpace = T.SRGBColorSpace;
      const pg = new T.PlaneGeometry(0.2, 0.104),
        pm = (this.dash = new T.Mesh(
          pg,
          new T.ShaderMaterial({
            uniforms: { m: { value: this.dt } },
            vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
            fragmentShader: `varying vec2 v; uniform sampler2D m; void main(){ vec2 q=abs(v-.5)*vec2(384.,200.)-vec2(172.,80.); if(length(max(q,0.))>20.) discard; gl_FragColor=vec4(texture2D(m,v).rgb*1.25,1.); 
#include <colorspace_fragment>
 }`,
          }),
        ));
      pm.position.set(0.43, 1.125, 0);
      pm.rotation.set(0, -Math.PI / 2, 0);
      pm.rotateX(-0.42);
      pm.updateMatrix();
      pm.visible = false;
      this.dash0 = pm.matrix.clone();
      this.dT = 0;
      L.push(pm);
    }
    for (const m of L) {
      m.matrixAutoUpdate = false;
      this.g.add(m);
    }
    this.spinF = 0;
    this.spinR = 0;
    this.sm = { hang: 0, tuck: 0, brake: 0, leg: 0, look: 0 };
    this.m4 = new T.Matrix4();
    this.e = new T.Euler(0, 0, 0, 'YZX');
  }
  // the rider's display: revs, gear, speed, lean, tyre state, lap time
  dashboard(b, dt, mph, time) {
    this.dash.visible = true;
    this.u.uCock.value = 1;
    if ((this.dT -= dt) > 0) return;
    this.dT = 0.07;
    const rpm = (b.rpm * 18000) / this.spec.redline,
      g = this.dctx,
      k = Math.max(0, Math.min(1, (rpm - 3000) / 15000)),
      F = (w, px) => {
        g.font = `${w} ${px}px Saira, Arial`;
      },
      tx = (t, x, y, al, c) => {
        g.textAlign = al;
        g.fillStyle = c;
        g.fillText(t, x, y);
      },
      ink = '#eef3f4',
      dim = '#8b98a3',
      hot = rpm > 16900;
    g.fillStyle = '#15181c';
    g.fillRect(0, 0, 384, 200);
    g.strokeStyle = 'rgba(255,255,255,.14)';
    g.lineWidth = 2;
    g.strokeRect(4, 4, 376, 192);
    g.fillStyle = '#06080a';
    g.beginPath();
    g.roundRect(12, 12, 360, 176, 12);
    g.fill();
    // top shift-light LED row (flashes blue/red near redline)
    for (let i = 0; i < 7; i++) {
      const lit = k > 0.72 + i * 0.036;
      g.fillStyle = lit ? (hot ? '#58b8ff' : i > 4 ? '#ff3824' : '#f4b740') : '#161b20';
      g.beginPath();
      g.arc(96 + i * 32, 19, 3.6, 0, 6.283);
      g.fill();
    }
    g.textBaseline = 'alphabetic';
    for (let i = 0; i < 24; i++) {
      const on = i / 24 < k;
      g.fillStyle = on ? (hot ? '#ff4b2e' : i > 20 ? '#ff4b2e' : i > 16 ? '#f4b740' : '#5fd08a') : '#1b2127';
      g.fillRect(24 + i * 14.1, 30, 11.5, 20);
    }
    F('750 semi-expanded', 102);
    tx(b.gear, 192, 160, 'center', ink);
    F('700 semi-expanded', 56);
    tx(Math.round(b.vx * (mph ? 2.23694 : 3.6)), 146, 120, 'right', ink);
    F('500', 24);
    tx(mph ? 'mph' : 'km/h', 146, 146, 'right', dim);
    F('600', 38);
    tx(`${(Math.abs(b.phi) * 57.3).toFixed(0)}°`, 360, 102, 'right', ink);
    F('500', 24);
    tx(time, 360, 176, 'right', dim);
    tx('TC', 360, 138, 'right', b.tcCut > 0.1 ? '#f4b740' : '#2b333b');
    if (b.ty)
      for (let i = 0; i < 2; i++) {
        const T = i ? b.ty.tr : b.ty.tf;
        tx(`${i ? 'R' : 'F'} ${Math.round(T)}°`, 24 + i * 66, 176, 'left', T < 70 ? '#5fa8f5' : T > 134 ? '#ff4b2e' : dim);
      }
    this.dt.needsUpdate = true;
  }
  plain() {
    if (this.dash) {
      this.dash.visible = false;
      this.u.uCock.value = 0;
    }
  }
  lod(d, near = 1) {
    if (this.hero) {
      this.mesh.geometry = this.shape(near);
      return;
    }
    // how finely the bike and its shadow are built, by distance in metres
    const [q, k] = d < 3 ? [near, 0.16] : d < 5 ? [0.5, 0.16] : d < 16 ? [0.25, 0.08] : [0.08, 0.08],
      g = this.shape(q);
    this.u.uFar.value = Math.max(0, Math.min(1, d * 0.5 - 2.5)); // fades out from 5 to 7 metres
    if (this.mesh.geometry !== g) {
      this.mesh.geometry = g;
      this.sh.geometry = geometry(k, this.wings, this.make);
    }
    this.sh.visible = d < 95;
    if (this.pre) this.pre.geometry = this.mesh.geometry;
  }
  shoe(kind) {
    this.u.uPal.value[1] = lin(BAND[kind] || BAND.medium);
  }
  // full detail for a rival close by is built ahead of time; until then the simpler one does
  shape(q) {
    return q > 0.5 && !this.hero && !GEO[this.make + q + (this.wings ? '' : 'n')]
      ? geometry(0.5, this.wings, this.make)
      : geometry(q, this.wings, this.make);
  }
  // d: distance from the camera; solid: 1 for a whole bike, less where it would hide the road ahead
  near(d, solid) {
    const thin = solid < 0.995 || d < 1.6;
    if (thin && !this.pre) {
      this.pre = new T.Mesh(this.mesh.geometry, this.mats[2]);
      this.pre.renderOrder = 86;
      this.pre.matrixAutoUpdate = false;
      this.pre.frustumCulled = false;
      this.g.add(this.pre);
    }
    if (this.pre) this.pre.visible = thin;
    this.mesh.material = this.mats[thin ? 1 : 0];
    this.mesh.renderOrder = thin ? 87 : -2;
    this.u.uSolid.value = solid;
  }
  // the height to draw a bike at: riding onto a kerb takes the springs a moment, not a single picture
  ride(b, dt, fresh) {
    if (fresh) {
      this.up = this.odd = 0;
      this.v0 = b.vx * (b.slope || 0);
      this.y0 = b.y - b.vx * (b.slope || 0) * dt;
    }
    const v = (b.y - (this.y0 ?? b.y)) / dt,
      jump = Math.abs(v - (this.v0 || 0)) > 0.7 && Math.abs(v) < 12 && this.odd < 2; // a step lasts a moment; what goes on is a slope
    this.odd = jump ? (this.odd || 0) + 1 : 0;
    if (jump) this.up = (this.up || 0) - (v - (this.v0 || 0)) * dt;
    else this.v0 = v;
    this.y0 = b.y;
    this.up = Math.max(-0.12, Math.min(0.12, (this.up || 0) * Math.exp(-dt * 13)));
    return b.y + this.up;
  }
  // b: physics state (Bike or anything with the same fields); gy: ground height, n: ground tilt
  update(b, dt, gy = b.y) {
    const s = this.sm,
      k = (c, t, r) => c + (t - c) * Math.min(1, dt * r),
      ph = b.phi,
      one = v => Math.max(-1, Math.min(1, v)),
      // smooth in both position and speed, as a body with weight is
      spring = (q, to, w) => {
        const d = (s['v' + q] = ((s['v' + q] || 0) + (to - (s[q] || 0)) * w * w * dt) / (1 + 2 * w * dt + w * w * dt * dt));
        s[q] = (s[q] || 0) + d * dt;
      };
    {
      const deltaPhi = b.phiT - ph,
        flick = Math.sign(b.phiT) !== Math.sign(ph) && Math.abs(deltaPhi) > 0.14 ? 0.72 : 0.42,
        h = b.crashed ? 0 : Math.sign(ph) * (Math.abs(ph) / 0.95) ** 0.8 + deltaPhi * flick,
        // out of a corner the rider stands the bike up and stays hung off beside it
        lift =
          !b.crashed && b.thr > 0.4 && Math.abs(ph) > 0.12 && Math.abs(b.phiT) < Math.abs(ph) ? Math.sign(ph) * 0.22 * b.thr : 0,
        // hard on the brakes and still upright: off the seat already, on the side of the corner to come
        set = b.brk > 0.3 && b.vx > 18 && b.legHint && Math.abs(ph) < 0.5 ? b.legHint * 0.48 : 0;
      spring('hang', one(h + lift), 11.5);
      spring('hip', one(set && Math.abs(h) < 0.62 ? set : h * 1.08 + lift), 8.8);
      s.rise = k(s.rise || 0, Math.min(0.065, Math.abs(s.vhip) * 0.02), 13); // changing sides, the weight pops through the pegs
    }
    const str =
        b.vx > 42 && Math.abs(ph) < 0.35 && b.brk < 0.05 ? 1 : b.vx > 25 && b.thr > 0.6 && Math.abs(ph) < 0.3 ? 0.6 : 0.12,
      airPop = b.vx > 58 && b.brk > 0.35 && !b.crashed; // MotoGP air-brake pop out of the bubble above ~210 km/h
    s.tuck = k(s.tuck, airPop ? 0 : str, airPop ? 11.5 : 3.2);
    s.brake = k(s.brake, b.brk > 0.15 ? Math.min(1, 0.42 + b.brk) : 0, airPop ? 11 : 6);
    const side = Math.sign(b.phiT || ph) || 1;
    // how far the tail hangs out, outwards positive; a big slide brings the inside foot off its peg
    const out = b.crashed || b.vx < 7 ? 0 : -Math.atan2(b.vy || 0, b.vx) * side;
    s.out = k(s.out || 0, Math.max(0, out - 0.03), 14);
    const drift = s.out > 0.13 && Math.abs(ph) > 0.35 ? 1 : 0,
      legT = drift || (b.brk > 0.45 && b.vx > 18 && Math.abs(ph) < 0.62 && (b.legHint || 0) !== 0) ? 1 : 0;
    s.leg = k(s.leg, legT, drift ? 9 : 4.5);
    if (legT) this.legSide = drift ? side : Math.sign(b.legHint);
    s.stand = k(s.stand || 0, b.vx < 2.6 && !b.crashed ? 1 : 0, b.vx < 2.6 ? 6 : 3.2);
    s.look = k(s.look, b.lookYaw || 0, 5.5);
    s.cheer = k(s.cheer || 0, b.cheer && Math.abs(ph) < 0.5 && b.brk < 0.1 ? 1 : 0, 3.5);
    // hard on the gas with the front wheel skimming the road, the bars shake
    {
      const light = b.crashed || b.vx < 28 || b.thr < 0.5 || b.nf === undefined ? 0 : Math.max(0, 1 - b.nf / (b.S.m * 1.1));
      s.shake = k(s.shake || 0, light, light ? 3 : 7);
    }
    // past a point the picture could not keep up with the spokes, and they would seem to jump about or turn backwards
    const seen = w => 17 * Math.tanh(w / 17);
    this.spinF -= seen(b.vx / 0.3) * dt;
    this.spinR -= seen(b.w) * dt;
    if (b.vx > 30) {
      this.spinF %= 6.2832;
      this.spinR %= 6.2832;
    }
    poseBike(this.pose, {
      lean: ph,
      hang: s.hang,
      hip: s.hip,
      rise: s.rise,
      tuck: s.tuck,
      brake: s.brake,
      cheer: s.cheer,
      stand: s.stand,
      time: U.uTime.value + (this.t0 ??= Math.random() * 9),
      leg: s.leg,
      legSide: this.legSide || 1,
      look: s.look,
      steer: Math.max(
        -0.5,
        Math.min(
          0.5,
          b.delta * 1.6 -
            s.out * side * 0.5 +
            (b.crashed ? 0 : (b.bumpV || 0) * 0.03) +
            // the bars go light and tremble when the front tyre is nearly out of grip
            (b.crashed || b.vx < 12
              ? 0
              : Math.min(0.022, Math.max(0, (b.usedF || 0) - 0.9, (b.snatch || 0) * 0.18) * 0.12) *
                Math.sin(U.uTime.value * 71)) +
            s.shake * 0.045 * Math.sin(U.uTime.value * 58) * (0.7 + 0.3 * Math.sin(U.uTime.value * 7.3)),
        ),
      ),
      spinF: this.spinF,
      spinR: this.spinR,
      speed: b.vx,
      dive: b.crashed ? 0 : b.squat,
      low: b.crashed || !b.S?.drop ? 0 : b.low || 0,
      sink: b.crashed ? 0 : 0.026 * Math.min(1, 1 / Math.max(0.4, Math.cos(ph)) - 1), // a corner presses the bike into its springs
      bump: b.crashed ? 0 : (b.bumpV || 0) * 0.014 * Math.min(1, b.vx / 30),
    });
    if (this.dash?.visible) {
      const { pt, down } = this.pose;
      this.dash.matrix
        .makeRotationZ(pt)
        .setPosition(0.45 * Math.sin(pt), 0.45 - 0.45 * Math.cos(pt) + down, 0)
        .multiply(this.dash0);
    }
    // placement: roll on the round tyre, pitch about the loaded wheel
    const rt = 0.085,
      sph = Math.sin(ph),
      pit = b.pitch;
    const m = this.m4;
    // slides are drawn a little wider than they are, or a phone screen would hide the start of one
    const psi = b.psi + s.out * side * 0.45;
    m.makeRotationFromEuler(this.e.set(ph, -psi, pit + (b.slope || 0) * 1, 'YZX'));
    const el = m.elements,
      sz = this.spec.size;
    if (sz !== 1) for (let i = 0; i < 11; i++) el[i] *= i < 8 ? sz : sz * this.spec.slim; // the smaller classes are shorter and slimmer
    const px = pit > 0 ? -this.spec.lr / sz : pit < 0 ? this.spec.lf / sz : 0;
    const ox = el[0] * px + el[4] * rt,
      oy = el[1] * px + el[5] * rt,
      oz = el[2] * px + el[6] * rt;
    const c = Math.cos(psi),
      sn = Math.sin(psi);
    el[12] = b.x + px * sz * c - ox;
    el[13] = gy + rt * sz + px * sz * (b.slope || 0) - oy + (b.crashed ? 0.16 * Math.abs(sph) : 0);
    el[14] = b.z + px * sz * sn - oz;
    if (b.crashed && b.rider) {
      const r = b.rider,
        a = this.m5 || (this.m5 = new T.Matrix4()),
        e = this.e2 || (this.e2 = new T.Euler(0, 0, 0, 'YXZ')),
        q = this.m6 || (this.m6 = new T.Matrix4());
      e.set(r.roll, -r.yaw, 0);
      a.makeRotationFromEuler(e);
      a.setPosition(r.x, r.y, r.z);
      q.copy(m).invert().multiply(a);
      poseLoose(this.pose, q.elements, r.t, Math.min(1, Math.max(0, 1 - Math.hypot(r.vx, r.vz) / 12)));
      this.u.uB.value = this.pose.m;
    }
    if (this.u.uFar.value < 1) {
      // blockers for soft self-shadowing: wheels, tank, screen, hips, chest, head, thighs
      const o = this.u.uOc.value,
        B = this.pose.m,
        at = (i, b, x, y, z, r) => {
          const k = b * 16;
          o[i].set(
            B[k] * x + B[k + 4] * y + B[k + 8] * z + B[k + 12],
            B[k + 1] * x + B[k + 5] * y + B[k + 9] * z + B[k + 13],
            B[k + 2] * x + B[k + 6] * y + B[k + 10] * z + B[k + 14],
            r,
          );
        };
      o[0].set(-0.715, 0.325, 0, 0.27);
      at(1, 1, 0.735, 0.3, 0, 0.25);
      o[2].set(0.12, 0.86, 0, 0.16);
      o[3].set(0.55, 0.92, 0, 0.17);
      at(4, 4, -0.02, 0, 0, 0.165);
      at(5, 5, 0, 0.3, 0, 0.175);
      at(6, 6, 0.02, 0.11, 0, 0.125);
      at(7, 13, 0, -0.24, 0, 0.085);
      at(8, 15, 0, -0.24, 0, 0.085);
      o[9].set(-0.6, 0.93, 0, 0.1);
      const e = m.elements,
        s0 = U.uSun.value;
      this.u.uSB.value.set(
        e[0] * s0.x + e[1] * s0.y + e[2] * s0.z,
        e[4] * s0.x + e[5] * s0.y + e[6] * s0.z,
        e[8] * s0.x + e[9] * s0.y + e[10] * s0.z,
      );
    }
    this.g.matrix.copy(m);
    this.g.matrixWorldNeedsUpdate = true;
    const bank = b.bank || 0,
      sl = b.slope || 0;
    const nx = -sl * c - bank * sn,
      nz = -sl * sn + bank * c,
      l = Math.hypot(nx, 1, nz);
    this.u.uPl.value.set(nx / l, 1 / l, nz / l, (nx * b.x + gy + nz * b.z) / l);
    this.u.uMirror.value = U.uNight.value ? 0 : Math.max(0, U.uRain.value * 2 - 1);
    this.u.uSh.value = U.uNight.value
      ? 0.42
      : 0.6 * (1 - U.uCloud.value * 0.45) * (1 - U.uRain.value * 0.7) * (1 - 0.8 * this.u.uShade.value); // in the shade of a stand or a tree there is little sun left to block
    this.u.uHeat.value = k(this.u.uHeat.value, b.brk > 0.3 && b.vx > 20 ? 1 : 0, b.brk > 0.3 ? 0.9 : 0.45);
    const brkL = b.brk > 0.03 ? 1.25 + Math.min(1, b.brk) * 0.95 : 0;
    this.u.uBrakeL.value = Math.max(brkL, U.uWet.value > 0.25 ? 1.25 : 0, U.uNight.value > 0.5 ? 0.38 : 0); // brake, rain, and night tail LED
  }
}
