// Many pieces of scenery that share a material, drawn with one command. Handing work to the graphics chip costs the processor far more than the
// triangles do, and a circuit has a few hundred pieces. The pieces in view go nearest first, so that what they hide is never worked out.
import * as T from '../../vendor/three.min.js';
const F = new T.Frustum(),
  M = new T.Matrix4();
export class Pack extends T.Mesh {
  // parts: geometries with the same attributes, each with an index and a bounding sphere
  constructor(parts, mat) {
    super(join(parts), mat);
    this.matrixAutoUpdate = false;
    this.frustumCulled = false; // it does its own, piece by piece
    const n = parts.length;
    this.at = parts.map(p => ({ s: p.boundingSphere, start: 0, count: p.index.count, d: 0 }));
    let k = 0;
    for (const a of this.at) {
      a.start = k * 4;
      k += a.count;
    }
    this.seen = [];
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
        a.d = a.s.center.distanceToSquared(c) - a.s.radius * a.s.radius;
        L.push(a);
      }
    L.sort((a, b) => a.d - b.d);
    for (let i = 0; i < L.length; i++) {
      this._multiDrawStarts[i] = L[i].start;
      this._multiDrawCounts[i] = L[i].count;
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
  let v = 0,
    o = 0;
  for (const p of parts) {
    const a = p.index.array;
    for (let i = 0; i < a.length; i++) ix[o + i] = a[i] + v;
    o += a.length;
    v += p.attributes.position.count;
  }
  g.setIndex(new T.BufferAttribute(ix, 1));
  return g;
}
