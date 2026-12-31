import { RideCore, RIDE } from './ride-core.js';
registerProcessor(
  'moto-ride',
  class extends AudioWorkletProcessor {
    constructor() {
      super();
      this.r = new RideCore(sampleRate);
      this.left = 0; // how much longer to run once nobody listens
      this.port.onmessage = m => {
        const d = m.data;
        if (d === 'rest') {
          this.rest = true;
          return;
        }
        if (d === 'shift' || d === 'shift+' || d === 'shift-') {
          this.r.shift(d === 'shift-' ? -1 : 1);
          return;
        }
        if (!Array.isArray(d)) return;
        this.rest = false;
        this.left = sampleRate * 0.4;
        RIDE.forEach((k, i) => (this.r.t[k] = Number.isFinite(d[i]) ? d[i] : 0));
      };
    }
    process(_, outs) {
      const o = outs[0];
      if (!o?.[1]) return true;
      if (this.rest) this.left -= o[0].length;
      if (this.left > 0) this.r.render(o[0], o[1], o[0].length);
      return true;
    }
  },
);
