// All sound: engines, brakes, tyres, wind, surface, crashes and crowd. Nothing is sampled; no music.
import { params } from './params.js';
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export class Sound {
  constructor() {
    this.ok = false;
    this.vol = 1;
    this.riv = [];
  }
  async init(ctx) {
    if (this.ctx) {
      this.ctx.resume();
      return;
    }
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C && !ctx) return;
    const c = (this.ctx = ctx || new C({ latencyHint: 'interactive' }));
    try {
      await Promise.all(['engine', 'ride'].map(n => c.audioWorklet.addModule(new URL(`./${n}-worklet.js`, import.meta.url))));
    } catch (e) {
      console.warn('no worklet', e);
      return;
    }
    const comp = c.createDynamicsCompressor();
    // a light hand: slow enough to let the crack of a gear change through, and loud stays louder than quiet
    comp.threshold.value = -13;
    comp.knee.value = 14;
    comp.ratio.value = 2.4;
    comp.attack.value = 0.014;
    comp.release.value = 0.22;
    this.master = c.createGain();
    this.master.gain.value = 0;
    this.bus = c.createGain();
    this.bus.connect(comp);
    const lim = c.createDynamicsCompressor();
    lim.threshold.value = -5;
    lim.knee.value = 2;
    lim.ratio.value = 20;
    lim.attack.value = 0.001;
    lim.release.value = 0.08;
    comp.connect(lim);
    lim.connect(this.master);
    this.master.connect(c.destination);
    // engine: near-field voice with a touch of slap-back from the track walls
    this.eng = this.engine(false);
    this.engG = c.createGain();
    this.engG.gain.value = 0;
    this.engLP = c.createBiquadFilter();
    this.engLP.type = 'lowpass';
    this.engLP.frequency.value = 12000;
    this.eng.connect(this.engLP);
    this.engLP.connect(this.engG);
    this.engG.connect(this.bus);
    this.echo = c.createDelay(0.5);
    this.echo.delayTime.value = 0.11;
    const eg = c.createGain();
    eg.gain.value = 0.13;
    const ef = c.createBiquadFilter();
    ef.type = 'bandpass';
    ef.frequency.value = 900;
    ef.Q.value = 0.5;
    this.engG.connect(this.echo);
    this.echo.connect(ef);
    ef.connect(eg);
    eg.connect(this.bus);
    this.echoG = eg;
    // open-air reverb: a few hard slaps off barriers and stands, then a soft dark tail
    {
      const sr = c.sampleRate,
        n = (sr * 0.95) | 0,
        ir = c.createBuffer(2, n, sr);
      for (let ch = 0; ch < 2; ch++) {
        const d = ir.getChannelData(ch);
        let lp = 0;
        for (let i = 0; i < n; i++) {
          const t = i / sr,
            k = 0.42 * Math.exp(-t * 3) + 0.05;
          lp += (Math.random() * 2 - 1 - lp) * k;
          d[i] = t < 0.018 ? 0 : lp * Math.exp(-t * 6.2) * 0.5;
        }
        for (const [t, a] of [
          [0.031, 0.5],
          [0.047, 0.42],
          [0.074, 0.34],
          [0.118, 0.26],
          [0.171, 0.18],
        ]) {
          const at = ((t + ch * 0.0043) * sr) | 0;
          for (let j = 0; j < 90; j++) d[at + j] += (Math.random() * 2 - 1) * a * Math.exp(-j / 26);
        }
      }
      this.verb = c.createConvolver();
      this.verb.buffer = ir;
      this.verbIn = c.createGain();
      this.verbIn.gain.value = 0.12;
      this.verbIn.connect(this.verb);
      this.verb.connect(this.bus);
      this.engG.connect(this.verbIn);
    }
    const nb = c.createBuffer(2, c.sampleRate * 3, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = nb.getChannelData(ch);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    this.nb = nb;
    // brakes, tyres, wind and road
    this.ride = new AudioWorkletNode(c, 'moto-ride', { numberOfInputs: 0, outputChannelCount: [2] });
    this.rideG = c.createGain();
    this.rideG.gain.value = 0;
    this.ride.connect(this.rideG);
    this.rideG.connect(this.bus);
    const rv = c.createGain();
    rv.gain.value = 0.25;
    this.rideG.connect(rv);
    rv.connect(this.verbIn);
    this.crowd = this.noise('bandpass', 640, 0.6);
    this.crowdLfo = 0;
    for (let i = 0; i < 3; i++) {
      const e = this.engine(true),
        g = c.createGain(),
        p = c.createStereoPanner ? c.createStereoPanner() : null,
        f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 5000;
      g.gain.value = 0;
      e.connect(f);
      f.connect(g);
      if (p) {
        g.connect(p);
        p.connect(this.bus);
        p.connect(this.verbIn);
      } else g.connect(this.bus);
      this.riv.push({ e, g, p, f, id: -1 });
    }
    this.ok = true;
    this.setVolume(this.vol);
    if (!ctx && c.state !== 'running') c.resume();
  }
  engine(lite) {
    return new AudioWorkletNode(this.ctx, 'moto-engine', {
      numberOfInputs: 0,
      outputChannelCount: [lite ? 1 : 2],
      processorOptions: { lite },
    });
  }
  noise(type, f, q) {
    const c = this.ctx,
      s = c.createBufferSource();
    s.buffer = this.nb;
    s.loop = true;
    const b = c.createBiquadFilter();
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    const g = c.createGain();
    g.gain.value = 0;
    s.connect(b);
    b.connect(g);
    g.connect(this.bus);
    s.start(0, Math.random() * 2);
    return { b, g, s };
  }
  setVolume(v) {
    this.vol = v;
    if (this.master) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
  }
  pause(p) {
    if (!this.ctx) return;
    p ? this.ctx.suspend() : this.ctx.resume();
  }
  set(par, v, t = 0.03) {
    par.setTargetAtTime(v, this.ctx.currentTime, t);
  }
  // b: player's bike; env: {rivals:[{dx,dz,vr,rpm,thr,id}], crowd, onboard, rain}
  update(b, env) {
    if (!this.ok) return;
    const S = this.set.bind(this),
      q = params(b, env);
    this.eng.port.postMessage(q.engine);
    this.ride.port.postMessage(q.ride);
    const gear = b.shiftT > 0 ? b.shiftDir : 0;
    if (gear && gear !== this.gear) this.ride.port.postMessage('shift');
    this.gear = gear;
    S(this.rideG.gain, 1, 0.05);
    S(this.engG.gain, env.engine === false ? 0 : env.onboard ? 0.8 : 0.7);
    S(this.engLP.frequency, env.onboard ? 7000 : 13000);
    S(this.echoG.gain, 0.05 + 0.2 * (env.walls || 0), 0.2);
    S(this.verbIn.gain, (env.onboard ? 0.07 : 0.11) + 0.1 * (env.walls || 0) + 0.12 * Math.min(1, env.crowd || 0), 0.25);
    this.crowdLfo += 0.016;
    this.joy = Math.max(0, (this.joy || 0) - 0.0028);
    const near = Math.max(env.crowd || 0, this.joy * 0.6);
    S(this.crowd.g.gain, near * (0.24 + 0.08 * Math.sin(this.crowdLfo * 1.7) + this.joy * 0.5), 0.3);
    S(this.crowd.b.frequency, 640 + this.joy * 420, 0.4);
    if (near > 0.35 && Math.random() < 0.0022 + this.joy * 0.012) this.horn(near);
    const R = env.rivals || [];
    for (let i = 0; i < 3; i++) {
      const q = this.riv[i],
        r = R[i];
      if (!r) {
        S(q.g.gain, 0);
        continue;
      }
      const d = Math.hypot(r.dx, r.dz);
      q.e.port.postMessage([
        r.rpm,
        r.thr,
        r.cut || 0,
        300,
        clamp(340 / (340 + r.vr), 0.6, 1.6),
        r.kind || 0,
        r.face || 0,
        r.blip || 0,
      ]);
      // pipes point backwards, so a bike gets louder the moment it has gone by
      const face = r.face || 0;
      S(q.g.gain, clamp((1.9 / (2.6 + d * 0.42) - 0.035) * (1 - 0.3 * face) * (env.engine === false ? 1.8 : 1), 0, 1), 0.04);
      S(q.f.frequency, clamp((9000 - d * 55) * (1 - 0.25 * face), 1200, 10000), 0.1);
      if (q.p) S(q.p.pan, clamp(r.dx / (d + 3), -0.85, 0.85), 0.05);
    }
  }
  quiet() {
    if (!this.ok) return;
    for (const n of [this.engG, this.rideG, this.crowd.g, ...this.riv.map(r => r.g)]) this.set(n.gain, 0, 0.08);
  }
  // the crowd reacts: a win, a podium, a crash in front of the stands
  cheer(k = 1) {
    this.joy = Math.max(this.joy || 0, k);
  }
  // a fan's air horn somewhere in the stands
  horn(k = 1) {
    if (!this.ok || this.ctx.currentTime < (this.hornT || 0)) return;
    const c = this.ctx,
      t = c.currentTime,
      n = 1 + ((Math.random() * 3) | 0),
      g = c.createGain(),
      f = c.createBiquadFilter(),
      p = c.createStereoPanner?.(),
      base = 330 + Math.random() * 150;
    this.hornT = t + 1.2 + Math.random() * 3;
    f.type = 'bandpass';
    f.frequency.value = 1100;
    f.Q.value = 0.7;
    g.gain.value = 0;
    let e = t;
    for (let i = 0; i < n; i++) {
      const d = i === n - 1 ? 0.5 + Math.random() * 0.5 : 0.16;
      g.gain.setTargetAtTime(0.055 * k, e, 0.012);
      g.gain.setTargetAtTime(0, e + d, 0.03);
      e += d + 0.11;
    }
    for (const r of [1, 1.26]) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(base * r * 0.94, t);
      o.frequency.linearRampToValueAtTime(base * r, t + 0.05);
      o.connect(f);
      o.start(t);
      o.stop(e + 0.2);
    }
    f.connect(g);
    if (p) {
      p.pan.value = Math.random() * 1.6 - 0.8;
      g.connect(p);
      p.connect(this.bus);
      p.connect(this.verbIn);
    } else g.connect(this.bus);
  }
  hit(force = 0.5, tone = 90) {
    if (!this.ok) return;
    const c = this.ctx,
      t = c.currentTime,
      o = c.createOscillator(),
      g = c.createGain();
    o.frequency.setValueAtTime(tone * 1.8, t);
    o.frequency.exponentialRampToValueAtTime(tone * 0.5, t + 0.16);
    g.gain.setValueAtTime(clamp(force, 0, 1) * 0.8, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    o.connect(g);
    g.connect(this.bus);
    o.start(t);
    o.stop(t + 0.32);
    const s = c.createBufferSource(),
      f = c.createBiquadFilter(),
      h = c.createGain();
    s.buffer = this.nb;
    f.type = 'bandpass';
    f.frequency.value = 1300;
    f.Q.value = 0.7;
    h.gain.setValueAtTime(clamp(force, 0, 1) * 0.7, t);
    h.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    s.connect(f);
    f.connect(h);
    h.connect(this.bus);
    s.start(t, Math.random());
    s.stop(t + 0.25);
  }
  // a soft rush of air for the picture running backwards
  rush(d = 0.95) {
    if (!this.ok) return;
    const c = this.ctx,
      t = c.currentTime,
      s = c.createBufferSource(),
      f = c.createBiquadFilter(),
      g = c.createGain();
    s.buffer = this.nb;
    s.loop = true;
    f.type = 'bandpass';
    f.Q.value = 1.1;
    f.frequency.setValueAtTime(2600, t);
    f.frequency.exponentialRampToValueAtTime(420, t + d);
    g.gain.setValueAtTime(0.001, t);
    g.gain.exponentialRampToValueAtTime(0.3, t + d * 0.7);
    g.gain.exponentialRampToValueAtTime(0.001, t + d + 0.12);
    s.connect(f);
    f.connect(g);
    g.connect(this.bus);
    s.start(t);
    s.stop(t + d + 0.15);
  }
  tick(f = 880, d = 0.06, v = 0.1) {
    if (!this.ok) return;
    const c = this.ctx,
      t = c.currentTime,
      o = c.createOscillator(),
      g = c.createGain();
    o.type = 'sine';
    o.frequency.value = f;
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + d);
    o.connect(g);
    g.connect(this.bus);
    o.start(t);
    o.stop(t + d + 0.02);
  }
}
