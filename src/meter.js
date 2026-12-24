// How hard the phone works: the processor's share of a frame, and the graphics chip's where the browser is willing to say.
export class Meter {
  constructor(gl) {
    this.gl = gl;
    this.x = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    this.q = null; // the measurement under way
    this.wait = 0;
    this.n = 0;
    this.gpu = 0; // ms a frame, smoothed; 0 while unknown
    this.cpu = 0;
  }
  start(now) {
    this.t = now;
  }
  // round the drawing of one frame in twelve
  draw(f) {
    const { gl, x } = this;
    if (!x || this.q || this.n++ % 12) return f();
    const q = gl.createQuery();
    gl.beginQuery(x.TIME_ELAPSED_EXT, q);
    f();
    gl.endQuery(x.TIME_ELAPSED_EXT);
    this.q = q;
    this.wait = 0;
  }
  end(now) {
    const c = now - this.t;
    if (c < 60) this.cpu += (c - this.cpu) * (this.cpu ? 0.05 : 1);
    const { gl, x, q } = this;
    if (!q) return;
    const odd = gl.getParameter(x.GPU_DISJOINT_EXT),
      done = gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE);
    if (!done && ++this.wait < 90) return;
    if (done && !odd) {
      const ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
      if (ms > 0.05 && ms < 200) this.gpu += (ms - this.gpu) * (this.gpu ? 0.2 : 1);
    }
    gl.deleteQuery(q);
    this.q = null;
  }
}
