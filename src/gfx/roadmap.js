// The road ahead as a drone sees it, high up behind the bike: one white ribbon at the left of the picture that thins out into the distance. It is
// drawn with the rest of the picture, in two small strips of triangles, so it costs next to nothing.
import * as T from '../../vendor/three.min.js';
import { U } from './common.js';
import { store } from '../store.js';

const N = 90, // steps along the road
  BACK = 22, // metres shown behind the bike
  REACH = 440, // and ahead of it
  WIDE = 7.2, // half the width of the ribbon, compact enough not to crowd the sky
  UP = 150, // where the drone flies: metres above the bike
  BEHIND = 95, // and behind it
  // On the screen, in shares of its height: where the bike stands (from the left edge and at most this far down), where the far end lands, how far the ribbon
  // may stray to the sides, and how far the held-back band reaches past it
  X = 0.28,
  Y = 0.41,
  TOP = 0.08, // where its far end is
  SIDE = 0.28,
  BAND = 0.055;
const TILT = Math.atan2(UP, BEHIND + REACH * 0.3),
  CT = Math.cos(TILT),
  ST = Math.sin(TILT),
  deep = z => (z + BEHIND) * CT + UP * ST, // how far from the drone a point on the ground is
  high = z => (z + BEHIND) * ST - UP * CT, // and how far up its picture
  Y0 = high(0) / deep(0),
  RISE = high(REACH) / deep(REACH) - Y0;
// each strip: across and up the screen, how much shows, and -1 to 1 from edge to edge
const strip = (rows, across) => {
  const g = new T.BufferGeometry(),
    a = new T.BufferAttribute(new Float32Array(rows * across * 4), 4).setUsage(T.DynamicDrawUsage),
    ix = [];
  g.setAttribute('aM', a);
  for (let i = 0; i < rows - 1; i++)
    for (let j = 0; j < across - 1; j++) {
      const k = i * across + j;
      ix.push(k, k + 1, k + across, k + 1, k + across + 1, k + across);
    }
  g.setIndex(ix);
  return [g, a];
};
const FLAT = { transparent: true, depthTest: false, depthWrite: false, side: T.DoubleSide },
  VERT = 'attribute vec4 aM; varying vec2 v; void main(){ v=aM.zw; gl_Position=vec4(aM.xy,0.,1.); }';

// Build a static closed loop in normalized circuit-local coords (-1..1 around center) for the flat overhead map.
function buildFull(track) {
  const n = track.n;
  let minX = 1e9,
    maxX = -1e9,
    minZ = 1e9,
    maxZ = -1e9;
  for (let i = 0; i < n; i++) {
    const x = track.x[i],
      z = track.z[i];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  const cx = (minX + maxX) / 2,
    cz = (minZ + maxZ) / 2,
    span = Math.max(maxX - minX, maxZ - minZ, 1),
    sc = 2 / span,
    step = Math.max(1, Math.floor(n / 360)),
    idx = [];
  for (let i = 0; i < n; i += step) idx.push(i);
  const m = idx.length,
    mkLoop = halfW => {
      const g = new T.BufferGeometry(),
        p = new Float32Array((m + 1) * 2 * 4),
        ix = [];
      for (let i = 0; i <= m; i++) {
        const k = idx[i % m],
          nx = (track.x[k] - cx) * sc,
          ny = -(track.z[k] - cz) * sc,
          // screen-space normal to tangent (tx, -tz)
          rx = track.tz[k],
          ry = track.tx[k];
        for (let e = 0; e < 2; e++) {
          const s = e ? 1 : -1,
            o = (i * 2 + e) * 4;
          p[o] = nx + rx * halfW * s;
          p[o + 1] = ny + ry * halfW * s;
          p[o + 2] = 1;
          p[o + 3] = s;
        }
        if (i < m) {
          const a = i * 2;
          ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
      }
      g.setAttribute('aM', new T.BufferAttribute(p, 4));
      g.setIndex(ix);
      return g;
    };
  // start/finish black-and-white checkerboard bar across index 0
  const sx = (track.x[0] - cx) * sc,
    sy = -(track.z[0] - cz) * sc,
    srx = track.tz[0],
    sry = track.tx[0],
    stx = track.tx[0],
    sty = -track.tz[0],
    tg = new T.BufferGeometry(),
    tp = new Float32Array(4 * 4);
  for (const [k, u, w, uu, vv] of [
    [0, -1, -1, 0, 0],
    [1, -1, 1, 0, 1],
    [2, 1, -1, 1, 0],
    [3, 1, 1, 1, 1],
  ]) {
    tp[k * 4] = sx + stx * u * 0.032 + srx * w * 0.072;
    tp[k * 4 + 1] = sy + sty * u * 0.032 + sry * w * 0.072;
    tp[k * 4 + 2] = uu;
    tp[k * 4 + 3] = vv;
  }
  tg.setAttribute('aM', new T.BufferAttribute(tp, 4));
  tg.setIndex([0, 1, 2, 1, 3, 2]);
  // Subtle anti-aliased dark outline around crisp white circuit loop so track reads smoothly over sky at mobile DPR
  return { cx, cz, sc, w: (maxX - minX) * sc, h: (maxZ - minZ) * sc, edge: mkLoop(0.038), road: mkLoop(0.026), start: tg };
}

export class RoadMap {
  constructor(track) {
    this.t = track;
    const [road, a] = strip(N, 2),
      [band, b] = strip(N, 3);
    this.a = a;
    this.b = b;
    // Behind the ribbon bright sky is held back a little, close to it only, so that white can be read. This sets a ceiling and leaves alone
    // whatever is darker than that, so it goes unseen over trees and road, and doesn't add up where the ribbon doubles back
    const dim = new T.ShaderMaterial({
        ...FLAT,
        blending: 5,
        blendEquation: 103, // MinEquation (not exported by slim three.min.js): keeps only the darker of dst and src
        blendSrc: 201, // OneFactor
        blendDst: 201, // OneFactor
        uniforms: { uFogSun: U.uFogSun },
        vertexShader: VERT,
        fragmentShader:
          'precision mediump float; uniform vec3 uFogSun; varying vec2 v; void main(){ float r=1.-abs(v.y); r*=r*(3.-2.*r); gl_FragColor=vec4(mix(vec3(1.),pow(uFogSun/max(max(uFogSun.r,uFogSun.g),max(uFogSun.b,.05)),vec3(.8))*.62,v.x*r),1.); }',
      }),
      white = new T.ShaderMaterial({
        ...FLAT,
        vertexShader: VERT,
        fragmentShader:
          'precision highp float; varying vec2 v; void main(){ float e=1.-abs(v.y); gl_FragColor=vec4(1.,1.,1.,smoothstep(0.,fwidth(v.y)*1.2,e)*v.x*.82); }',
      }),
      // analytical SDF player dart: identical crisp black fill with white border on both ribbon and full maps
      me = new T.ShaderMaterial({
        ...FLAT,
        uniforms: { uB: { value: new T.Vector4() }, uA: { value: 1 } },
        vertexShader:
          'uniform vec4 uB; uniform float uA; varying vec2 vP; void main(){ vP=position.xy; vec2 p=vec2(vP.x*uB.z+vP.y*uB.w,vP.y*uB.z-vP.x*uB.w)*.044; gl_Position=vec4(uB.x+p.x/uA,uB.y+p.y,0.,1.); }',
        fragmentShader: `precision highp float; varying vec2 vP;
float sdSeg(vec2 p,vec2 a,vec2 b){ vec2 pa=p-a,ba=b-a; return length(pa-ba*clamp(dot(pa,ba)/dot(ba,ba),0.,1.)); }
void main(){
  vec2 p=vec2(abs(vP.x),vP.y), v0=vec2(0.,1.12), v1=vec2(.80,-.86), v2=vec2(0.,-.42);
  float d=min(sdSeg(p,v0,v1),sdSeg(p,v1,v2));
  vec2 n1=normalize(vec2(2.00,.80)), n2=normalize(vec2(-.44,-.80));
  float sd=(dot(p-v0,n1)<0.&&dot(p-v1,n2)<0.?-1.:1.)*d;
  float fw=max(fwidth(sd),.002)*1.2, bw=.24;
  float fillM=smoothstep(fw,-fw,sd), outM=smoothstep(bw+fw,bw-fw,sd);
  if(outM<.01) discard;
  gl_FragColor=vec4(mix(vec3(1.),vec3(.05,.055,.07),fillM),outM);
}`,
      }),
      arrow = new T.BufferGeometry()
        .setAttribute('position', new T.Float32BufferAttribute([-1.55, -1.55, 0, 1.55, -1.55, 0, 1.55, 1.55, 0, -1.55, 1.55, 0], 3))
        .setIndex([0, 1, 2, 0, 2, 3]);
    this.u = me.uniforms;
    this.g = new T.Group();
    this.ribbon = new T.Group();
    [
      [band, dim],
      [road, white],
    ].forEach(([g, m], i) => {
      const o = new T.Mesh(g, m);
      o.frustumCulled = false;
      o.renderOrder = 200 + i;
      this.ribbon.add(o);
    });
    // Flat overhead circuit map group (box-free, fwidth anti-aliased outline & road, checkerboard start/finish)
    const F = (this.F = buildFull(track));
    this.full = new T.Group();
    const uO = { uOff: { value: new T.Vector4(0, 0, 1, 1) } },
      fVert = 'attribute vec4 aM; uniform vec4 uOff; varying vec2 v; void main(){ v=aM.zw; gl_Position=vec4(uOff.x+aM.x*uOff.z,uOff.y+aM.y*uOff.w,0.,1.); }',
      fMat = (col, a) =>
        new T.ShaderMaterial({
          ...FLAT,
          uniforms: { ...uO, uC: { value: new T.Vector4(...col, a) } },
          vertexShader: fVert,
          fragmentShader:
            'precision highp float; uniform vec4 uC; varying vec2 v; void main(){ float fw=max(fwidth(v.y),.001)*1.3; float e=smoothstep(0.,fw,1.-abs(v.y)); gl_FragColor=vec4(uC.rgb,uC.a*e); }',
        }),
      chkMat = new T.ShaderMaterial({
        ...FLAT,
        uniforms: { ...uO },
        vertexShader: fVert,
        fragmentShader:
          'precision highp float; varying vec2 v; void main(){ vec2 fw=max(fwidth(v),vec2(.001)); float ea=smoothstep(0.,fw.x*1.2,v.x)*smoothstep(0.,fw.x*1.2,1.-v.x)*smoothstep(0.,fw.y*1.2,v.y)*smoothstep(0.,fw.y*1.2,1.-v.y); float b=smoothstep(.08-fw.x,.08+fw.x,v.x)*smoothstep(.08-fw.x,.08+fw.x,1.-v.x)*smoothstep(.06-fw.y,.06+fw.y,v.y)*smoothstep(.06-fw.y,.06+fw.y,1.-v.y); float ck=mod(floor(v.x*2.)+floor(v.y*4.),2.); gl_FragColor=vec4(vec3(mix(.05,mix(.06,.98,ck),b)),.98*ea); }',
      });
    this.fOff = uO.uOff;
    [
      [F.edge, fMat([0.04, 0.05, 0.07], 0.84)],
      [F.road, fMat([1, 1, 1], 0.96)],
      [F.start, chkMat],
    ].forEach(([g, m], i) => {
      const o = new T.Mesh(g, m);
      o.frustumCulled = false;
      o.renderOrder = 200 + i;
      this.full.add(o);
    });
    this.dotArr = new Float32Array(16 * 3);
    const dg = (this.dotGeo = new T.BufferGeometry());
    this.dotAttr = new T.BufferAttribute(this.dotArr, 3).setUsage(T.DynamicDrawUsage);
    dg.setAttribute('position', this.dotAttr);
    this.dots = new T.Points(
      dg,
      new T.ShaderMaterial({
        ...FLAT,
        uniforms: { uOff: uO.uOff, uPt: { value: 9 } },
        vertexShader: 'uniform vec4 uOff; uniform float uPt; void main(){ gl_Position=vec4(uOff.x+position.x*uOff.z,uOff.y+position.y*uOff.w,0.,1.); gl_PointSize=uPt; }',
        fragmentShader:
          'precision highp float; void main(){ float r=length(gl_PointCoord-.5), fw=max(fwidth(r),.04)*1.3; float outA=smoothstep(.5,.5-fw,r); if(outA<.01) discard; float inM=smoothstep(.34+fw,.34-fw,r); gl_FragColor=vec4(mix(vec3(.04,.05,.07),vec3(.28,.66,1.),inM),mix(.92,.98,inM)*outA); }',
      }),
    );
    this.uPt = this.dots.material.uniforms.uPt;
    this.dots.frustumCulled = false;
    this.dots.renderOrder = 203;
    this.full.add(this.dots);
    this.arrow = new T.Mesh(arrow, me);
    this.arrow.frustumCulled = false;
    this.arrow.renderOrder = 204;
    this.g.add(this.ribbon, this.full, this.arrow);
    this.yaw = null;
    this.floor = 1e9; // the lowest the arrow may stand, in pixels from the top: the gauge of the thumb below it needs its room
    this.insetL = 0;
  }
  // w, h: the size of the screen
  update(b, w, h, dt, riders = null) {
    const full = store.set.map === 'full',
      asp = w / h;
    this.ribbon.visible = !full;
    this.full.visible = full;
    if (full) {
      const F = this.F,
        gapTop = 12,
        gapLeft = 64, // clears top-left 42px camera button (12px + 42px + 10px)
        // 2x larger box-free overhead map anchored beside top-left camera button
        availH = Math.max(0.24, Math.min(0.42, ((this.floor - gapTop - 14) / Math.max(1, h)) * 0.92)),
        box = Math.min(availH, 0.25 * asp),
        sx = box / asp,
        sy = box,
        leftNDC = -1 + (2 * (gapLeft + (this.insetL || 0))) / Math.max(1, w),
        topNDC = 1 - (2 * gapTop) / Math.max(1, h),
        cx = leftNDC + sx * (F.w * 0.5 + 0.045),
        cy = topNDC - sy * (F.h * 0.5 + 0.045);
      this.fOff.value.set(cx, cy, sx, sy);
      this.uPt.value = Math.max(7, Math.min(14, (h / 412) * 8.5));
      const px = cx + (b.x - F.cx) * F.sc * sx,
        py = cy - (b.z - F.cz) * F.sc * sy;
      this.u.uB.value.set(px, py, -Math.sin(b.psi), Math.cos(b.psi));
      this.u.uA.value = asp;
      let k = 0;
      if (riders)
        for (let i = 0; i < riders.length && k < 16; i++) {
          const r = riders[i];
          if (r.b === b || r.b.crashed) continue;
          this.dotArr[k * 3] = (r.b.x - F.cx) * F.sc;
          this.dotArr[k * 3 + 1] = -(r.b.z - F.cz) * F.sc;
          this.dotArr[k * 3 + 2] = 0;
          k++;
        }
      this.dots.visible = k > 0;
      if (k > 0) {
        this.dotGeo.setDrawRange(0, k);
        this.dotAttr.needsUpdate = true;
      }
      return;
    }
    const { t } = this,
      p = this.a.array,
      n = t.n,
      s = b.p.s,
      y0 = Math.min(Y, this.floor / h),
      size = (y0 - TOP) / RISE;
    // the drone looks where the bike is going, so the arrow points up and the road bends away from it
    const i0 = Math.floor(t.wrap(s) / t.ds) % n,
      i1 = Math.floor(t.wrap(s + 14) / t.ds) % n,
      want = Math.atan2(t.tz[i0] + t.tz[i1], t.tx[i0] + t.tx[i1]);
    if (this.yaw === null) this.yaw = want;
    const off = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw));
    this.yaw += Math.abs(off) > 1 ? off : off * Math.min(1, dt * 5);
    const c = Math.cos(this.yaw),
      sn = Math.sin(this.yaw);
    for (let i = 0; i < N; i++) {
      const d = -BACK + (REACH + BACK) * (i / (N - 1)) ** 1.25, // finer steps close by
        u = t.wrap(s + d) / t.ds,
        k = Math.floor(u) % n,
        f = u - Math.floor(u),
        l = (k + 1) % n,
        tx = t.tx[k] + (t.tx[l] - t.tx[k]) * f,
        tz = t.tz[k] + (t.tz[l] - t.tz[k]) * f,
        x = t.x[k] + (t.x[l] - t.x[k]) * f - b.x,
        z = t.z[k] + (t.z[l] - t.z[k]) * f - b.z,
        show = Math.min(1, (d + BACK) / (BACK * 0.8)) * Math.min(1, ((REACH - d) / (REACH * 0.5)) ** 1.2);
      for (let e = -1; e < 2; e += 2) {
        const px = x - tz * WIDE * e,
          pz = z + tx * WIDE * e,
          ahead = px * c + pz * sn,
          q = (i * 2 + (e > 0 ? 1 : 0)) * 4,
          far = deep(ahead),
          at = far < 8 ? 9 : ((-px * sn + pz * c) / far) * size;
        p[q] = ((X + at) / asp) * 2 - 1;
        p[q + 1] = 1 - (y0 - (far < 8 ? 0 : high(ahead) / far - Y0) * size) * 2;
        p[q + 2] = show * Math.min(1, Math.max(0, (SIDE - Math.abs(at)) / (SIDE * 0.45)));
        p[q + 3] = e;
      }
    }
    this.hug(asp);
    this.a.needsUpdate = this.b.needsUpdate = true;
    const a = b.psi - this.yaw;
    this.u.uB.value.set((X / asp) * 2 - 1, 1 - y0 * 2, Math.cos(a), Math.sin(a));
    this.u.uA.value = asp;
  }
  // the held-back band follows the ribbon on the screen, a set distance wider
  hug(asp) {
    const p = this.a.array,
      q = this.b.array;
    for (let i = 0; i < N; i++) {
      const a = Math.max(0, i - 2) * 8,
        b = Math.min(N - 1, i + 2) * 8,
        k = i * 8,
        x = (p[k] + p[k + 4]) / 2,
        y = (p[k + 1] + p[k + 5]) / 2,
        dx = (p[b] + p[b + 4] - p[a] - p[a + 4]) * asp,
        dy = p[b + 1] + p[b + 5] - p[a + 1] - p[a + 5],
        w = (BAND + Math.hypot((p[k] - p[k + 4]) * asp, p[k + 1] - p[k + 5]) / 2) / (Math.hypot(dx, dy) || 1);
      for (let j = 0; j < 3; j++) {
        const m = (i * 3 + j) * 4;
        q[m] = x - (dy * w * (j - 1)) / asp;
        q[m + 1] = y + dx * w * (j - 1);
        q[m + 2] = Math.min(p[k + 2], p[k + 6]);
        q[m + 3] = j - 1;
      }
    }
  }
}
