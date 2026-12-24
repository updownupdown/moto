// Many pieces of scenery that share a material, drawn with one command. Handing work to the graphics chip costs the processor far more than the
// triangles do, and a circuit has a few hundred pieces. The pieces in view go nearest first, so that what they hide is never worked out.
import * as T from '../../vendor/three.min.js';
const F = new T.Frustum(),
  M = new T.Matrix4();
export class Pack extends T.Mesh {
  // parts: geometries with the same attributes, each with an index and a bounding sphere. One may also have simpler versions of itself for far
  // away, in p.far: [metres, index], nearest first
  constructor(parts, mat) {
    super(join(parts), mat);
    this.matrixAutoUpdate = false;
    this.frustumCulled = false; // it does its own, piece by piece
    const n = parts.length;
    let k = 0;
    const span = count => ({ start: (k += count) * 4 - count * 4, count });
    this.at = parts.map(p => ({ s: p.boundingSphere, d: 0, full: span(p.index.count), far: null }));
    parts.forEach((p, i) => {
      if (p.far) this.at[i].far = p.far.map(([m, ix]) => ({ d2: m * m, ...span(ix.length) }));
    });
    this.seen = [];
    this.reach = 1e9; // pieces farther off than this are left out
    // three.js draws a list of ranges for anything that says it is a batch
    this.isBatchedMesh = true;
    this._matricesTexture = this._indirectTexture = this._colorsTexture = null;
    this._multiDrawStarts = new Int32Array(n);
    this._multiDrawCounts = new Int32Array(n);
    this._multiDrawCount = 0;
  }
  onBeforeRender(r, scene, cam) {
    F.setFromProjectionMatrix(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const c = cam.position,
      L = this.seen;
    L.length = 0;
    for (const a of this.at)
      if (F.intersectsSphere(a.s)) {
        a.d = Math.max(0, a.s.center.distanceTo(c) - a.s.radius) ** 2;
        if (a.d < this.reach) L.push(a);
      }
    L.sort((a, b) => a.d - b.d);
    for (let i = 0; i < L.length; i++) {
      let q = L[i].full;
      if (L[i].far) for (const f of L[i].far) if (L[i].d > f.d2) q = f;
      this._multiDrawStarts[i] = q.start;
      this._multiDrawCounts[i] = q.count;
    }
    this._multiDrawCount = L.length;
  }
}
function join(parts) {
  const g = new T.BufferGeometry();
  let nv = 0,
    ni = 0;
  for (const p of parts) {
    nv += p.attributes.position.count;
    ni += p.index.count;
    for (const f of p.far || []) ni += f[1].length;
  }
  for (const k in parts[0].attributes) {
    const s = parts[0].attributes[k].itemSize,
      a = new Float32Array(nv * s);
    let o = 0;
    for (const p of parts) {
      a.set(p.attributes[k].array, o);
      o += p.attributes[k].array.length;
    }
    g.setAttribute(k, new T.BufferAttribute(a, s));
  }
  const ix = new Uint32Array(ni);
  let o = 0;
  const put = (a, v) => {
    for (let i = 0; i < a.length; i++) ix[o + i] = a[i] + v;
    o += a.length;
  };
  const first = [];
  let v = 0;
  for (const p of parts) {
    put(p.index.array, v);
    first.push(v);
    v += p.attributes.position.count;
  }
  parts.forEach((p, i) => {
    for (const f of p.far || []) put(f[1], first[i]);
  });
  g.setIndex(new T.BufferAttribute(ix, 1));
  return g;
}
