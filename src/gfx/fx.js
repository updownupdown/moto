// Smoke, dust, sparks, rubber marks and the braking line.
import * as T from '../../vendor/three.min.js';
import { U, LIGHT, OUT } from './common.js';
import { MARKS, STEP } from '../advice.js';
export class Particles {
  constructor(n = 1100) {
    this.n = n;
    this.i = 0;
    this.a = new Float32Array(n * 4);
    this.c = new Float32Array(n * 4);
    this.v = new Float32Array(n * 5);
    this.life = new Float32Array(n * 2);
    const g = (this.geo = new T.BufferGeometry());
    // a number of its own for each puff: which way round it lies and how it curls
    g.setAttribute('position', new T.BufferAttribute(Float32Array.from({ length: n * 3 }, Math.random), 3));
    this.pa = new T.BufferAttribute(this.a, 4).setUsage(T.DynamicDrawUsage);
    this.pc = new T.BufferAttribute(this.c, 4).setUsage(T.DynamicDrawUsage);
    g.setAttribute('aP', this.pa);
    g.setAttribute('aC', this.pc);
    g.boundingSphere = new T.Sphere(new T.Vector3(), 1e9);
    this.mesh = new T.Points(
      g,
      new T.ShaderMaterial({
        uniforms: { ...U, uPx: { value: 400 } },
        transparent: true,
        depthWrite: false,
        vertexShader: `attribute vec4 aP,aC; varying vec4 vC; varying vec3 vL; varying vec2 vR; uniform vec3 uSun; uniform float uPx; void main(){ vC=aC; vR=position.xy*6.28; vL=mat3(viewMatrix)*uSun; vec4 p=viewMatrix*vec4(aP.xyz,1.); gl_Position=projectionMatrix*p; gl_PointSize=min(uPx*aP.w/max(.4,-p.z),220.); if(aC.a<.99) vC.a*=smoothstep(1.,5.,-p.z); if(aC.a<=0.) gl_Position=vec4(2.,2.,2.,1.); }`,
        // sparks, flames, stones and confetti are the same everywhere; smoke and spray are soft round breaths, lit once for the whole
        // puff. They overlap a lot, so each of their pixels counts many times over
        fragmentShader: `precision highp float; ${LIGHT} varying vec4 vC; varying vec3 vL; varying vec2 vR; void main(){ vec2 q=gl_PointCoord-.5; float r=dot(q,q)*4.; if(r>1.) discard; if(vC.a>.985){ r=sqrt(r); if(vC.a>3.5){ // a burst: white hot, torn at its edge, in a glow of its own
 float an=atan(q.y,q.x), s=r*(1.75+.20*sin(an*3.+vR.x)+.16*sin(an*7.-vR.y*2.)+.10*sin(an*13.+vR.x*3.)), g=1.-r; gl_FragColor=vec4(mix(vec3(3.3,2.7,1.7),vec3(3.,.85,.10),smoothstep(.55,1.05,s)),max(smoothstep(1.1,.8,s),g*g*.55)); } else if(vC.a>2.5){ float s=pow(1.-r,1.6); gl_FragColor=vec4(mix(vec3(3.2,.95,.18),vec3(2.4,2.5,3.2),smoothstep(.40,.95,s)),min(1.,s*1.3)); } else if(vC.a>1.5) gl_FragColor=vec4(vec3(1.,.62,.22)*2.5,smoothstep(1.,.0,r)); else gl_FragColor=vec4(vC.rgb*(uSunCol*.34+uSky*.75),vC.a*smoothstep(1.,.15,r)); }
 else { // each one torn in its own way, so that many together stay wispy
 float s=(1.-r)*clamp(1.15-r*(1.+1.1*sin(q.x*9.+vR.x)*sin(q.y*8.+vR.y))-.3*sin(q.x*7.+q.y*(vR.y*2.-6.3)+vR.x*2.),0.,1.3); gl_FragColor=vec4(vC.rgb*(uSunCol*(.24+.16*(q.x*vL.x-q.y*vL.y))+uSky*.6),vC.a*s*s*1.15); } ${OUT} }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 110;
    this.mesh.visible = false;
  }
  add(x, y, z, vx, vy, vz, size, grow, life, r, g, b, al) {
    const i = (this.i = (this.i + 1) % this.n),
      o = i * 4,
      p = i * 5,
      q = i * 2;
    this.a[o] = x;
    this.a[o + 1] = y;
    this.a[o + 2] = z;
    this.a[o + 3] = size;
    this.c[o] = r;
    this.c[o + 1] = g;
    this.c[o + 2] = b;
    this.c[o + 3] = al;
    this.v[p] = vx;
    this.v[p + 1] = vy;
    this.v[p + 2] = vz;
    this.v[p + 3] = grow;
    this.v[p + 4] = life;
    this.life[q] = life;
    this.life[q + 1] = al;
  }
  update(dt) {
    const { a, c, v, life } = this;
    let lo = this.n,
      hi = -1;
    for (let i = 0; i < this.n; i++) {
      const o = i * 4;
      if (c[o + 3] <= 0) continue;
      if (i < lo) lo = i;
      hi = i;
      const q = i * 2,
        rem = (life[q] -= dt);
      if (rem <= 0) {
        c[o + 3] = 0;
        continue;
      }
      const p = i * 5,
        al0 = life[q + 1],
        sp = al0 > 1.5;
      a[o] += v[p] * dt;
      a[o + 1] += v[p + 1] * dt;
      a[o + 2] += v[p + 2] * dt;
      a[o + 3] += v[p + 3] * dt;
      if (sp || al0 === 0.998)
        v[p + 1] -= 9.8 * dt; // sparks, stones and turf fall
      else if (al0 === 0.999)
        a[o] += Math.sin(rem * 5 + i) * 0.5 * dt; // confetti flutters down at its own pace
      else {
        a[o + 1] += v[p + 3] * dt * 0.38; // it swells upwards from the road, which would cut it off in a straight line
        const f = Math.exp(-dt * 1.8);
        v[p] *= f;
        v[p + 1] *= f;
        v[p + 2] *= f;
        c[o + 3] = (al0 * rem) / v[p + 4];
      }
    }
    // only the stretch of the list with something alive in it is sent and drawn, which on most of a dry lap is nothing
    if (!(this.mesh.visible = hi >= 0)) return;
    this.geo.setDrawRange(lo, hi - lo + 1);
    for (const q of [this.pa, this.pc]) {
      q.clearUpdateRanges();
      q.addUpdateRange(lo * 4, (hi - lo + 1) * 4);
      q.needsUpdate = true;
    }
  }
}
export class Contacts {
  // soft darkening where the tyres and the belly meet the road
  constructor(n = 13) {
    this.n = n;
    const g = new T.BufferGeometry(),
      q = new Float32Array(n * 36),
      ix = [];
    this.p = new Float32Array(n * 36);
    this.al = new Float32Array(n * 12);
    for (let i = 0; i < n * 3; i++) {
      q.set([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], i * 12);
      ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
    }
    this.pa = new T.BufferAttribute(this.p, 3).setUsage(T.DynamicDrawUsage);
    this.aa = new T.BufferAttribute(this.al, 1).setUsage(T.DynamicDrawUsage);
    g.setAttribute('position', this.pa);
    g.setAttribute('aA', this.aa);
    g.setAttribute('aQ', new T.BufferAttribute(q, 3));
    g.setIndex(ix);
    this.mesh = new T.Mesh(
      g,
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -6,
        polygonOffsetUnits: -18,
        vertexShader: `attribute float aA; attribute vec3 aQ; varying vec3 v; void main(){ v=vec3(aQ.xy,aA); gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
        fragmentShader: `varying vec3 v; void main(){ float r=clamp(1.-dot(v.xy,v.xy),0.,1.); gl_FragColor=vec4(.008,.009,.012,r*r*v.z); }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 7;
  }
  begin() {
    this.k = 0;
  }
  quad(x, y, z, c, s, sl, bk, L, W, a) {
    const k = this.k++;
    if (k >= this.n * 3) return;
    let o = k * 12;
    for (const [u, w] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ]) {
      this.p[o++] = x + c * u * L - s * w * W;
      this.p[o++] = y + 0.012 + sl * u * L - bk * w * W * 0;
      this.p[o++] = z + s * u * L + c * w * W;
    }
    this.al.fill(a, k * 4, k * 4 + 4);
  }
  bike(b) {
    const c = Math.cos(b.psi),
      s = Math.sin(b.psi),
      y = b.y,
      sl = b.slope || 0,
      up = Math.max(0, b.pitch),
      dn = Math.max(0, -b.pitch);
    this.quad(b.x + c * 0.735, y + sl * 0.735, b.z + s * 0.735, c, s, sl, 0, 0.3, 0.13, 0.8 * Math.max(0, 1 - up * 6));
    this.quad(b.x - c * 0.715, y - sl * 0.715, b.z - s * 0.715, c, s, sl, 0, 0.32, 0.17, 0.85 * Math.max(0, 1 - dn * 6));
    const h = Math.sin(b.phi) * 0.3;
    this.quad(b.x - s * h, y, b.z + c * h, c, s, sl, 0, 0.95, 0.42, 0.42);
  }
  end() {
    const k = Math.min(this.k, this.n * 3);
    if (!(this.mesh.visible = k > 0)) return;
    this.mesh.geometry.setDrawRange(0, k * 6);
    for (const [q, w] of [
      [this.pa, 12],
      [this.aa, 4],
    ]) {
      q.clearUpdateRanges();
      q.addUpdateRange(0, k * w);
      q.needsUpdate = true;
    }
  }
}
// the light a burst of flame throws on the road: a few soft warm patches, drawn only while one is lit
export class Glow {
  constructor(n = 3) {
    this.g = new T.Group();
    const geo = new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.p = Array.from({ length: n }, () => {
      const m = new T.Mesh(
        geo,
        new T.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          blending: T.AdditiveBlending,
          polygonOffset: true,
          polygonOffsetFactor: -6,
          polygonOffsetUnits: -18,
          uniforms: { uK: { value: 0 } },
          vertexShader:
            'varying vec2 v; void main(){ v=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
          fragmentShader:
            'precision mediump float; uniform float uK; varying vec2 v; void main(){ float r=max(0.,1.-dot(v,v)); gl_FragColor=vec4(vec3(1.,.42,.13)*r*r*uK,1.); }',
        }),
      );
      m.visible = false;
      m.renderOrder = 9;
      this.g.add(m);
      return m;
    });
  }
  // a patch for one frame. k: how bright
  at(i, x, y, z, psi, slope, k) {
    const m = this.p[i];
    if (!m) return;
    m.visible = true;
    m.position.set(x, y + 0.015, z);
    m.rotation.set(0, -psi, Math.atan(slope || 0), 'YZX');
    m.scale.set(0.6, 1, 0.42);
    m.material.uniforms.uK.value = k;
  }
  clear() {
    for (const m of this.p) m.visible = false;
  }
}
export class Skids {
  constructor(soil, n = 900) {
    this.n = n;
    this.k = 0;
    this.p = new Float32Array(n * 12);
    this.al = new Float32Array(n * 4);
    const g = new T.BufferGeometry();
    this.pa = new T.BufferAttribute(this.p, 3).setUsage(T.DynamicDrawUsage);
    this.aa = new T.BufferAttribute(this.al, 1).setUsage(T.DynamicDrawUsage);
    g.setAttribute('position', this.pa);
    g.setAttribute('aA', this.aa);
    const ix = new Uint16Array(n * 6);
    for (let i = 0; i < n; i++) ix.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2], i * 6);
    g.setIndex(new T.BufferAttribute(ix, 1));
    this.mesh = new T.Mesh(
      g,
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -10,
        uniforms: { uSunCol: U.uSunCol, uGrav: { value: soil || new T.Vector3(0.3, 0.24, 0.15) } },
        vertexShader: `attribute float aA; varying float v,w; void main(){ v=aA; w=float(gl_VertexID%2)*2.-1.; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
        // rubber is laid on flat; a wheel in gravel digs a dark groove and heaps what it moved along both sides
        fragmentShader: `precision highp float; uniform vec3 uSunCol,uGrav; varying float v,w; void main(){ if(v>=0.) gl_FragColor=vec4(.012,.012,.014,v); else { float s=abs(w), g=smoothstep(.66,.2,s), h=smoothstep(.55,.75,s)*smoothstep(1.,.75,s);
      gl_FragColor=vec4(mix(uGrav*(uSunCol*.55+.3),uGrav*(uSunCol*.22+.06),g),-v*max(g*.8,h*.28)); } }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    this.last = new Map();
    this.used = 0; // marks laid so far, up to the most it can hold
    this.mesh.visible = false;
  }
  mark(id, x, y, z, rx, rz, w, a, rut) {
    const L = this.last.get(id);
    if (a <= 0.02) {
      if (L) this.last.delete(id);
      return;
    }
    if (rut) a = -a; // a groove in soft ground, not rubber on the road
    const cur = [x - rx * w, y, z - rz * w, x + rx * w, y, z + rz * w, a];
    if (L) {
      const d = Math.hypot(x - (L[0] + L[3]) / 2, z - (L[2] + L[5]) / 2);
      if (d < (rut ? 0.28 : 0.35)) return;
      if (d < 6 && L[6] < 0 === a < 0) {
        const i = this.k,
          o = i * 12,
          oa = i * 4;
        this.k = (this.k + 1) % this.n;
        const p = this.p,
          al = this.al;
        for (let m = 0; m < 6; m++) {
          p[o + m] = L[m];
          p[o + 6 + m] = cur[m];
        }
        al[oa] = L[6];
        al[oa + 1] = L[6];
        al[oa + 2] = a;
        al[oa + 3] = a;
        this.used = Math.max(this.used, i + 1);
        this.mesh.visible = true;
        this.mesh.geometry.setDrawRange(0, this.used * 6);
        if (!this.pa.needsUpdate) this.pa.clearUpdateRanges();
        if (!this.aa.needsUpdate) this.aa.clearUpdateRanges();
        this.pa.addUpdateRange(o, 12);
        this.aa.addUpdateRange(oa, 4);
        this.pa.needsUpdate = this.aa.needsUpdate = true;
      }
    }
    this.last.set(id, cur);
  }
  clear() {
    this.used = this.k = 0;
    this.pa.clearUpdateRanges();
    this.aa.clearUpdateRanges();
    this.mesh.visible = false;
    this.last.clear();
  }
}
export class Guide {
  // the line to follow, in the colours of a traffic light: green while your speed is right for it, red where you'd be too fast
  constructor(track) {
    this.t = track;
    const N = (this.N = MARKS);
    this.p = new Float32Array(N * 12 * 3);
    this.c = new Float32Array(N * 12 * 4);
    const g = new T.BufferGeometry(),
      q = new Float32Array(N * 12 * 3);
    this.pa = new T.BufferAttribute(this.p, 3).setUsage(T.DynamicDrawUsage);
    this.ca = new T.BufferAttribute(this.c, 4).setUsage(T.DynamicDrawUsage);
    g.setAttribute('position', this.pa);
    g.setAttribute('aC', this.ca);
    const ix = [];
    // each mark is a dark arrow with a bright one inside it: left, middle and right, at its back and its front
    for (let i = 0; i < N * 2; i++) {
      const k = i * 6;
      for (let j = 0; j < 6; j++) q[(k + j) * 3 + 2] = i & 1;
      for (const [a, b] of [
        [0, 1],
        [1, 2],
      ])
        ix.push(k + a, k + b, k + a + 3, k + b, k + b + 3, k + a + 3);
    }
    g.setAttribute('aQ', new T.BufferAttribute(q, 3));
    g.setIndex(ix);
    this.mesh = new T.Mesh(
      g,
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -5,
        polygonOffsetUnits: -16,
        vertexShader: `attribute vec4 aC; attribute vec3 aQ; varying vec4 v; varying vec3 q; void main(){ v=aC; q=aQ; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
        // paint with a soft dark edge, so that it can be told from pale road, dark rubber and haze alike
        fragmentShader: `precision mediump float; varying vec4 v; varying vec3 q; void main(){ gl_FragColor=vec4(mix(vec3(.03,.03,.04),v.rgb,q.z),v.a*mix(.45,1.,q.z)); }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    // where a bike is in the way the line shows through it, faintly
    const m = this.mesh.material.clone();
    m.depthFunc = 6; // GreaterDepth
    m.fragmentShader = m.fragmentShader.replace('v.a*mix(.45,1.,q.z)', 'v.a*.42*q.z');
    this.through = new T.Mesh(g, m);
    this.through.frustumCulled = false;
    this.through.renderOrder = 109;
    this.mesh.add(this.through);
  }
  // mode: 0 no line, 1 only where to brake, 2 all of it. While your speed is right the line keeps to the background; it grows stronger with the
  // need to brake
  update(advice, mode, glow) {
    this.mesh.visible = this.through.visible = mode > 0;
    if (!mode) return;
    const t = this.t,
      o = (this.o ||= {}),
      calm = { faint: 0.22, bright: 0.86 }[glow] || 0.42,
      loud = { faint: 0.5, bright: 0.95 }[glow] || 0.7;
    let k = 0;
    for (let i = 0; i < this.N; i++) {
      const s = advice.s0 + i * STEP,
        x = advice.x[i],
        // green, through amber, to red; and the redder, the wider the arrow
        h = Math.max(0, Math.min(1, x * 3)),
        r = x > 0 ? 0.96 : 0.36,
        gr = x > 0 ? 0.7 - 0.58 * h : 0.86,
        B = x > 0 ? 0.1 : 0.48,
        al = (mode === 1 && x <= 0 ? 0 : calm + (loud - calm) * h) * Math.min(1, (this.N - i) / 14),
        wide = 0.165 + 0.24 * h,
        tip = 0.35 + 0.75 * h;
      for (let n = 0; n < 2; n++) {
        const e = n ? 0 : 0.075; // the dark edge
        for (let j = 0; j < 6; j++, k++) {
          const side = (j % 3) - 1,
            at = s + (j > 2 ? 2.2 + e : -e) + (side ? 0 : tip);
          t.at(at, t.lerp(t.off, at) + side * (wide + e), o);
          this.p[k * 3] = o.x;
          this.p[k * 3 + 1] = o.y + 0.02 + n * 0.004;
          this.p[k * 3 + 2] = o.z;
          this.c[k * 4] = r;
          this.c[k * 4 + 1] = gr;
          this.c[k * 4 + 2] = B;
          this.c[k * 4 + 3] = al;
        }
      }
    }
    this.pa.needsUpdate = this.ca.needsUpdate = true;
  }
}

// Riding towards the sun, a real lens throws a few faint spots across to the other side of the picture
export class Ghosts {
  constructor() {
    // how far past the middle each one lies, its size, colour
    const L = [
        [0.34, 0.035, 0.5, 0.9, 0.35],
        [0.62, 0.075, 0.95, 0.55, 0.2],
        [0.86, 0.022, 0.4, 0.8, 0.6],
        [1.2, 0.12, 0.45, 0.75, 0.35],
      ],
      p = [],
      c = [],
      ix = [];
    L.forEach(([k, r, ...col], i) => {
      for (const [x, y] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ]) {
        p.push(x, y, k);
        c.push(...col, r);
      }
      ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
    });
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.setAttribute('aC', new T.Float32BufferAttribute(c, 4));
    g.setIndex(ix);
    this.at = { value: new T.Vector3() }; // where the sun is on the screen, and how strong they are
    this.asp = { value: 2 };
    this.mesh = new T.Mesh(
      g,
      new T.ShaderMaterial({
        uniforms: { uAt: this.at, uAsp: this.asp },
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: T.AdditiveBlending,
        vertexShader: `attribute vec4 aC; uniform vec3 uAt; uniform float uAsp; varying vec2 v; varying vec3 vC; void main(){ v=position.xy; vC=aC.rgb*uAt.z; gl_Position=vec4(-uAt.xy*position.z+position.xy*aC.w*vec2(1./uAsp,1.)*2.,0.,1.); }`,
        // a disc with a brighter rim, as the opening of a lens is
        fragmentShader: `precision mediump float; varying vec2 v; varying vec3 vC; void main(){ float r=length(v); gl_FragColor=vec4(vC*(1.-smoothstep(.86,1.,r))*(.45+.55*smoothstep(.4,.95,r)),1.); }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 139;
    this.v = new T.Vector3();
    this.k = 0;
  }
  // want: how much of the sun gets through, 0 to 1
  update(cam, sun, want, dt) {
    const v = this.v.copy(sun).multiplyScalar(500).add(cam.position).project(cam),
      seen = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.15;
    this.k += ((seen ? want : 0) - this.k) * Math.min(1, dt * 5);
    this.mesh.visible = this.k > 0.02;
    this.at.value.set(v.x, v.y, this.k * 0.085);
    this.asp.value = cam.aspect;
  }
}
export class Drops {
  // Rain on the glass, a visor or the camera's lens: most are specks that sit still, a few are beads that the wind pushes off to the side.
  // They keep to the top and the edges, uneven in size and shape, and the middle, where you look, stays clear. A real lens would need a copy of the whole picture, which costs a phone dearly. So each bead works
  // out for itself what it would show: the sky and the road around it, upside down
  constructor(n = 80) {
    const p = new Float32Array(n * 12),
      q = new Float32Array(n * 8),
      ix = [];
    for (let i = 0; i < n; i++) {
      const a = [Math.random(), Math.random(), Math.random()];
      for (let k = 0; k < 4; k++) {
        p.set(a, (i * 4 + k) * 3);
        q.set([k & 1 ? 1 : -1, k >> 1 ? 1 : -1], (i * 4 + k) * 2);
      }
      ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(p, 3));
    g.setAttribute('aQ', new T.BufferAttribute(q, 2));
    g.setIndex(ix);
    this.asp = { value: 2 };
    this.tan = { value: 0.6 }; // how wide the view is
    this.mesh = new T.Mesh(
      g,
      new T.ShaderMaterial({
        uniforms: { ...U, uAsp: this.asp, uTan: this.tan },
        transparent: true,
        depthWrite: false,
        depthTest: false,
        side: T.DoubleSide,
        vertexShader: `attribute vec2 aQ; uniform float uTime,uSpeed,uRain,uAsp; varying vec2 vQ,vP; varying float vA,vS; float h(float x){ return fract(sin(x*127.1)*43758.5); }
      void main(){ float big=step(.86,position.z), mid=step(.52,position.z)*(1.-big), rate=mix(.10,.24,position.x), t=uTime*rate+position.x*7., c=floor(t), f=t-c;
      vec2 o=vec2(h(c+position.x*91.),h(c*1.7+position.y*57.))*2.-1.; float r=max(abs(o.x)*.98,max(o.y+.16,-o.y*.72));
      float sz=mix(mix(.0045,.0085,h(c+position.z*33.)),mix(.011,.019,h(c+position.z*33.)),mid); sz=mix(sz,mix(.018,.034,h(c+position.y*9.)),big);
      float run=smoothstep(.55,1.,f)*(mid+big); run*=run*(.1+uSpeed*.008); vec2 dir=normalize(o*vec2(1.,.8)+vec2(0.,.12)); vec2 q=o+dir*run;
      sz*=smoothstep(0.,.02,f)*(1.-smoothstep(.93,1.,f))*step(h(position.x*51.+position.y*13.),uRain*1.05); float len=1.+min(run*1.6,.7);
      vec2 e=(dir*aQ.y*len+vec2(-dir.y,dir.x)*aQ.x)*sz; vQ=dir*aQ.y+vec2(-dir.y,dir.x)*aQ.x; vS=position.x*40.; vP=q; vA=smoothstep(mix(.42,.62,max(mid,big)),mix(.78,.86,max(mid,big)),r)*mix(.7,1.,max(mid,big)); gl_Position=vec4(q+e*vec2(2./uAsp,2.),0.,1.); }`,
        fragmentShader: `precision highp float; ${LIGHT} uniform float uAsp,uTan; varying vec2 vQ,vP; varying float vA,vS;
      void main(){ float an=atan(vQ.y,vQ.x), r=dot(vQ,vQ)*(1.34+.30*sin(an*2.+vS)+.20*sin(an*3.+vS*2.3)+.08*sin(an*5.+vS*3.7)); if(r>1.) discard;
      vec3 d=normalize(vec3((vP.x-vQ.x*1.5)*uTan*uAsp,(vP.y-vQ.y*1.5)*uTan,-1.)); d=(vec4(d,0.)*viewMatrix).xyz; float s=max(dot(d,uSun),0.); s*=s;
      vec3 c=d.y>0.?mix(mix(uHor,uFogSun,s*.8),uMid,smoothstep(0.,.35,d.y)):mix(mix(uHor,uFogSun,s)*.72,uGnd*.6+uMid*.30,smoothstep(0.,-.22,d.y));
      float rim=smoothstep(.45,1.,r), hi=1.-smoothstep(.0,.10,dot(vQ-vec2(-.32,.42),vQ-vec2(-.32,.42))); c=c*(1.12-.58*rim*(1.-.7*uNight))+(uHor+.22*uNight)*hi*.7; float a=mix(.46,.72,rim)*(1.-smoothstep(.80,1.,r)); gl_FragColor=vec4(c,a*vA); ${OUT} }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 140;
    this.mesh.visible = false;
  }
}
export class Rain {
  // streaks in a box that travels with the camera
  constructor(n = 200) {
    const p = new Float32Array(n * 12),
      q = new Float32Array(n * 8),
      ix = [];
    for (let i = 0; i < n; i++) {
      const a = [Math.random(), Math.random(), Math.random()];
      for (let k = 0; k < 4; k++) {
        p.set(a, (i * 4 + k) * 3);
        q.set([k & 1 ? 1 : -1, k >> 1], (i * 4 + k) * 2);
      }
      ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(p, 3));
    g.setAttribute('aQ', new T.BufferAttribute(q, 2));
    g.setIndex(ix);
    this.v = new T.Vector3();
    this.o = new T.Vector3();
    this.mesh = new T.Mesh(
      g,
      new T.ShaderMaterial({
        uniforms: { ...U, uV: { value: this.v }, uO: { value: this.o } },
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        vertexShader: `attribute vec2 aQ; uniform vec3 uV,uO,uSun,uHor,uFogSun; varying float vA; varying vec2 vQ; varying vec3 vC; void main(){ vec3 B=vec3(22.,12.,22.); float zoom=max(1.,projectionMatrix[1][1]/1.7); vec3 rel=(mod(position*B-uO,B)-B*.5)*zoom, p=rel+cameraPosition; /* seen through a long lens, the drops are further off */ vec3 d=normalize(uV); vec3 e=p-d*aQ.y*(.30+length(uV)*.011); vec3 s=normalize(cross(d,p-cameraPosition)); float D=length(rel)/zoom; e+=s*aQ.x*(.0022+D*.00135)*1.5; vQ=aQ; vA=smoothstep(1.8,4.2,D)*(1.-smoothstep(8.5,12.,D)); float lit=max(dot(rel/(D*zoom),uSun),0.); vC=mix(uHor*1.3+.10,uFogSun*1.25,lit*lit); gl_Position=projectionMatrix*viewMatrix*vec4(e,1.); }`,
        fragmentShader: `precision highp float; ${LIGHT} varying float vA; varying vec2 vQ; varying vec3 vC; void main(){ gl_FragColor=vec4(vC,vA*.26*uRain*(1.-vQ.x*vQ.x)*smoothstep(0.,.18,vQ.y)*(1.-vQ.y)*1.3); ${OUT} }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 130;
  }
  update(dt, vx, vz, dx, dz) {
    this.v.set(1.2 - vx, -10.5, 0.6 - vz);
    this.o.x += dx - 1.2 * dt;
    this.o.y += 10.5 * dt;
    this.o.z += dz - 0.6 * dt;
  }
}

// Flags in the hands of marshals: yellow before a fallen rider, chequered once the winner is home.
export class Flags {
  constructor() {
    const v = [],
      ix = [],
      W = 10,
      H = 4;
    for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) v.push(i / W, j / H, 0);
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++) {
        const a = j * (W + 1) + i;
        ix.push(a, a + 1, a + W + 2, a, a + W + 2, a + W + 1);
      }
    const n = v.length / 3; // the stick
    for (const [x, y] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ])
      v.push(x, y, 1);
    ix.push(n, n + 1, n + 2, n, n + 2, n + 3);
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(v, 3));
    geo.setIndex(ix);
    geo.boundingSphere = new T.Sphere(new T.Vector3(), 1e9);
    this.mesh = new T.Group();
    this.list = [0, 0, 1].map(kind => {
      const m = new T.Mesh(
        geo,
        new T.ShaderMaterial({
          side: T.DoubleSide,
          uniforms: { ...U, uP: { value: new T.Vector3() }, uD: { value: new T.Vector3(1, 0, 1) }, uK: { value: kind } },
          vertexShader: `uniform vec3 uP,uD; uniform float uTime; varying vec2 vU; varying float vS,vL; varying vec3 vW;
void main(){ float w=uTime*5.5, a=sin(w)*.62; vec2 side=vec2(-uD.y,uD.x)*-uD.z; // swings between the road and straight up
 vec2 stick=vec2(sin(a+.35),cos(a+.35)); vS=position.z; vU=position.xy; vec2 q;
 if(position.z>.5) q=stick*(position.y*1.55)+vec2(stick.y,-stick.x)*(position.x-.5)*.035;
 else { float x=position.x; vec2 trail=vec2(cos(a),-sin(a))*mix(-1.,1.,smoothstep(-.6,.6,-cos(w))); q=stick*(.72+position.y*.80)+trail*x*1.05+vec2(0.,-.35*x*x); }
 float r=position.z>.5?0.:sin(position.x*7.-uTime*13.)*.10*position.x; vL=.82+.9*r/.1*.16; vec3 p=uP+vec3(side.x*q.x,1.25+q.y,side.y*q.x)+vec3(uD.x,0.,uD.y)*r; vW=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
          fragmentShader: `precision highp float; ${LIGHT} uniform float uK; varying vec2 vU; varying float vS,vL; varying vec3 vW; void main(){ vec3 a=vS>.5?vec3(.55):vec3(.95,.66,.02); if(vS<.5&&uK>.5){ vec2 g=floor(vU*vec2(6.,5.)); a=mod(g.x+g.y,2.)<.5?vec3(.02):vec3(.85); } vec3 t=vW-cameraPosition; float D=length(t); vec3 c=a*vL*(uSunCol*.42+uSky*.75+vec3(.06)); c=haze(c,t/D,D); gl_FragColor=vec4(c,1.); ${OUT} }`,
        }),
      );
      m.frustumCulled = false;
      m.visible = false;
      this.mesh.add(m);
      return m;
    });
  }
  place(m, q) {
    m.visible = !!q;
    if (!q) return;
    m.material.uniforms.uP.value.fromArray(q.p);
    m.material.uniforms.uD.value.set(q.tx, q.tz, q.side);
  }
  update(track, riders) {
    const L = track.len,
      hit = [];
    let won = false;
    for (const r of riders) {
      if (r.done) won = true;
      if (!r.b.crashed || hit.length > 1 || !track.posts?.length) continue;
      const s = r.b.p.s ?? 0;
      let best = null,
        bd = 1e9;
      for (const q of track.posts) {
        const d = (s - q.s - 15 + 2 * L) % L;
        if (d < bd) {
          bd = d;
          best = q;
        }
      }
      if (best && !hit.includes(best)) hit.push(best);
    }
    this.place(this.list[0], hit[0]);
    this.place(this.list[1], hit[1]);
    this.place(this.list[2], won ? track.finishPost : null);
  }
}
// The pit board: your place, the gap and the laps to go, held over the wall once a lap
export class PitBoard {
  constructor(at) {
    this.at = at;
    const c = (this.c = document.createElement('canvas'));
    c.width = 192;
    c.height = 256;
    this.tex = new T.CanvasTexture(c);
    this.tex.colorSpace = T.SRGBColorSpace;
    this.mesh = new T.Mesh(
      new T.PlaneGeometry(1.9, 2.53),
      new T.ShaderMaterial({
        side: T.DoubleSide,
        uniforms: { ...U, uMap: { value: this.tex } },
        vertexShader:
          'varying vec2 vU; varying vec3 vW; void main(){ vU=uv; vec4 p=modelMatrix*vec4(position,1.); vW=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }',
        fragmentShader: `precision highp float; ${LIGHT} uniform sampler2D uMap; varying vec2 vU; varying vec3 vW; void main(){ vec3 a=gl_FrontFacing?texture2D(uMap,vU).rgb:vec3(.05); vec3 t=vW-cameraPosition; float D=length(t); vec3 c=a*(uSunCol*.30+uSky*.62+vec3(.10)); c=haze(c,t/D,D); gl_FragColor=vec4(c,1.); ${OUT} }`,
      }),
    );
    this.mesh.visible = !!at;
    if (!at) return;
    this.mesh.position.set(at.p[0], at.p[1] + 1.27, at.p[2]);
    this.mesh.rotation.y = Math.atan2(-at.tx, -at.tz);
    this.write(['MOTO']);
  }
  write(L) {
    const key = L.join('|');
    if (key === this.key) return;
    this.key = key;
    const g = this.c.getContext('2d');
    g.fillStyle = '#0c0d10';
    g.fillRect(0, 0, 192, 256);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    L.forEach((x, i) => {
      g.fillStyle = i ? '#f4f2ea' : '#ffd21f';
      g.font = `700 condensed ${x.length > 5 ? 62 : 84}px Saira, sans-serif`;
      g.fillText(x, 96, L.length === 1 ? 128 : 48 + i * 80, 176);
    });
    this.tex.needsUpdate = true;
  }
  // the crew chalks it up as you come round the last part of the lap
  update(race, track) {
    if (!this.at || !race.me?.b.p) return;
    const m = race.me,
      d = (this.at.s - (m.b.p.s ?? 0) + track.len) % track.len;
    if (d > 520 || d < 90 || m.lap < 1 || m.done || m.b.crashed) return;
    if (race.mode === 'race') {
      const P = race.order.indexOf(m),
        o = race.order[P ? P - 1 : 1],
        gap = o ? Math.abs(o.prog - m.prog) / Math.max(20, m.b.vx) : null,
        left = race.laps - m.lap;
      if (this.lap === m.lap) return;
      this.lap = m.lap;
      this.write([`P${P + 1}`, gap === null ? '' : `${P ? '+' : '−'}${gap.toFixed(1)}`, left > 0 ? `L${left}` : 'LAST']);
    } else if (this.lap !== m.lap) {
      this.lap = m.lap;
      const t = m.laps[m.laps.length - 1];
      this.write([`L${m.lap}`, ...(t ? [`${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`] : [])]);
    }
  }
}
