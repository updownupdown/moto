import { EngineCore } from './engine-core.js';
registerProcessor(
  'moto-engine',
  class extends AudioWorkletProcessor {
    constructor(o) {
      super();
      this.e = new EngineCore(sampleRate, !!(o.processorOptions && o.processorOptions.lite));
      this.on = true;
      this.port.onmessage = m => {
        const d = m.data,
          e = this.e;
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
      };
    }
    process(_, outs) {
      const o = outs[0];
      if (!o || !o[0]) return this.on;
      this.e.render(o[0], o[0].length);
      for (let c = 1; c < o.length; c++) o[c].set(o[0]);
      return this.on;
    }
  },
);
