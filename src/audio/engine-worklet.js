import { EngineCore, Doubled } from './engine-core.js';
import { PassCore } from './ride-core.js';
registerProcessor(
  'moto-engine',
  class extends AudioWorkletProcessor {
    constructor(o) {
      super();
      const lite = !!(o.processorOptions && o.processorOptions.lite);
      this.e = new EngineCore(sampleRate / 2, lite);
      this.d = new Doubled(this.e);
      if (lite) this.p = new PassCore(sampleRate / 2);
      this.left = 0; // how much longer to run once nobody listens
      this.port.onmessage = m => {
        const d = m.data,
          e = this.e;
        if (d === 'rest') {
          this.rest = true;
          return;
        }
        if (d.tone !== undefined) {
          e.voice(d.tone);
          return;
        }
        if (!d.every(Number.isFinite)) return; // one bad number would echo in the pipes for ever
        this.rest = false;
        this.left = sampleRate * 0.4;
        // a voice that starts on another bike starts at that bike's revs
        if (d[10]) {
          e.rpm = d[0];
          e.load = d[1];
          e.pitch = d[4];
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
          this.p.wet = d[11] || 0;
        }
      };
    }
    process(_, outs) {
      const o = outs[0];
      if (!o?.[0]) return true;
      if (this.rest) this.left -= o[0].length;
      if (this.left > 0) this.d.render(o[0], o[1], this.p);
      return true;
    }
  },
);
