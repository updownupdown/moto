import { RideCore, RIDE } from './ride-core.js';
registerProcessor(
  'moto-ride',
  class extends AudioWorkletProcessor {
    constructor() {
      super();
      this.r = new RideCore(sampleRate);
      this.port.onmessage = m => {
        const d = m.data;
        if (d === 'shift') this.r.shift();
        else RIDE.forEach((k, i) => (this.r.t[k] = d[i] || 0));
      };
    }
    process(_, outs) {
      const o = outs[0];
      if (o?.[1]) this.r.render(o[0], o[1], o[0].length);
      return true;
    }
  },
);
