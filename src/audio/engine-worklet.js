import { EngineCore } from './engine-core.js';
import { PassCore } from './ride-core.js';
registerProcessor(
  'moto-engine',
  class extends AudioWorkletProcessor {
    constructor(o) {
      super();
      this.e = new EngineCore(sampleRate, !!(o.processorOptions && o.processorOptions.lite));
      if (this.e.lite) this.p = new PassCore(sampleRate);
      this.on = true;
      this.port.onmessage = m => {
        const d = m.data,
          e = this.e;
        if (d !== 'stop' && !d.every(Number.isFinite)) return; // one bad number would echo in the pipes for ever
        if (d === 'stop') {
          this.on = false;
          return;
        }
        e.trpm = d[0];
        e.tload = d[1];
        e.tcut = d[2];
        e.gearw = d[3];
        e.tp = d[4];
        e.kind(d[5] | 0);
        e.tface = d[6] || 0;
        e.tblip = d[7] || 0;
        if (this.p) {
          this.p.tv = d[8] || 0;
          this.p.tbrk = d[9] || 0;
        }
      };
    }
    process(_, outs) {
      const o = outs[0];
      if (!o || !o[0]) return this.on;
      this.e.render(o[0], o[0].length, o[1]);
      if (this.p) this.p.render(o[0], o[0].length, this.e.pitch);
      return this.on;
    }
  },
);
