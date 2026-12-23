// All sound: engines, wind, tyres, surface, crashes and crowd. Nothing is sampled; no music.
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export class Sound {
  constructor() { this.ok = false; this.vol = 1; this.muted = false; this.riv = []; }
  async init(ctx) {
    if (this.ctx) { this.ctx.resume(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C && !ctx) return; const c = this.ctx = ctx || new C({ latencyHint: 'interactive' });
    try { await c.audioWorklet.addModule(new URL('./engine-worklet.js', import.meta.url)); } catch (e) { console.warn('no worklet', e); return; }
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = .004; comp.release.value = .16; this.master = c.createGain(); this.master.gain.value = 0; this.bus = c.createGain(); this.bus.connect(comp); const lim = c.createDynamicsCompressor(); lim.threshold.value = -5; lim.knee.value = 2; lim.ratio.value = 20; lim.attack.value = .001; lim.release.value = .08; comp.connect(lim); lim.connect(this.master); this.master.connect(c.destination);
    // engine: near-field voice with a touch of slap-back from the track walls
    this.eng = this.engine(false); this.engG = c.createGain(); this.engG.gain.value = 0; this.engLP = c.createBiquadFilter(); this.engLP.type = 'lowpass'; this.engLP.frequency.value = 12000; this.eng.connect(this.engLP); this.engLP.connect(this.engG); this.engG.connect(this.bus);
    this.echo = c.createDelay(.5); this.echo.delayTime.value = .11; const eg = c.createGain(); eg.gain.value = .13; const ef = c.createBiquadFilter(); ef.type = 'bandpass'; ef.frequency.value = 900; ef.Q.value = .5; this.engG.connect(this.echo); this.echo.connect(ef); ef.connect(eg); eg.connect(this.bus); this.echoG = eg;
    const nb = c.createBuffer(2, c.sampleRate * 3, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = nb.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } this.nb = nb;
    this.wind = this.noise('bandpass', 420, .5); this.wind2 = this.noise('highpass', 2600, .3); this.tyre = this.noise('bandpass', 850, 2.4); this.squeal = this.noise('bandpass', 1450, 14); this.dirt = this.noise('lowpass', 520, .4); this.brake = this.noise('bandpass', 3400, 3); this.scrape = this.noise('bandpass', 1900, .8); this.crowd = this.noise('bandpass', 640, .6); this.rain = this.noise('highpass', 1800, .2);
    this.crowdLfo = 0; this.kerbO = c.createOscillator(); this.kerbO.type = 'sawtooth'; this.kerbO.frequency.value = 30; this.kerbF = c.createBiquadFilter(); this.kerbF.type = 'lowpass'; this.kerbF.frequency.value = 260; this.kerbG = c.createGain(); this.kerbG.gain.value = 0; this.kerbO.connect(this.kerbF); this.kerbF.connect(this.kerbG); this.kerbG.connect(this.bus); this.kerbO.start();
    for (let i = 0; i < 3; i++) { const e = this.engine(true), g = c.createGain(), p = c.createStereoPanner ? c.createStereoPanner() : null, f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 5000; g.gain.value = 0; e.connect(f); f.connect(g); if (p) { g.connect(p); p.connect(this.bus); } else g.connect(this.bus); this.riv.push({ e, g, p, f, id: -1 }); }
    this.ok = true; this.setVolume(this.vol); if (!ctx && c.state !== 'running') c.resume();
  }
  engine(lite) { return new AudioWorkletNode(this.ctx, 'moto-engine', { numberOfInputs: 0, outputChannelCount: [1], processorOptions: { lite } }); }
  noise(type, f, q) { const c = this.ctx, s = c.createBufferSource(); s.buffer = this.nb; s.loop = true; const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(b); b.connect(g); g.connect(this.bus); s.start(0, Math.random() * 2); return { b, g, s }; }
  setVolume(v) { this.vol = v; if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : v, this.ctx.currentTime, .05); }
  mute(m) { this.muted = m; this.setVolume(this.vol); }
  pause(p) { if (!this.ctx) return; p ? this.ctx.suspend() : this.ctx.resume(); }
  set(par, v, t = .03) { par.setTargetAtTime(v, this.ctx.currentTime, t); }
  // b: player's bike; env: {rivals:[{dx,dz,vr,rpm,thr,id}], crowd, onboard, rain}
  update(b, env) {
    if (!this.ok) return; const v = b.vx, S = this.set.bind(this), slide = b.crashed ? 0 : clamp(Math.max(b.usedR - .82, b.usedF - .84) * 2.2, 0, 1) * clamp(v / 9, 0, 1), road = b.surf <= 2;
    const cut = b.shiftT > 0 && b.shiftDir > 0 ? 1 : b.limiter ? 1 : b.tcCut > .25 && Math.sin(b.time * 190) > .2 ? .8 : 0; const blip = b.shiftT > 0 && b.shiftDir < 0 ? .75 : 0;
    this.eng.port.postMessage([b.rpm, b.crashed ? .02 : Math.max(b.thr, blip), cut, 380 + v * 21, 1]); S(this.engG.gain, env.engine === false ? 0 : env.onboard ? .80 : .70); S(this.engLP.frequency, env.onboard ? 7000 : 13000); S(this.echoG.gain, .05 + .2 * (env.walls || 0), .2);
    const w = clamp(v / 95, 0, 1); S(this.wind.g.gain, w * w * (env.onboard ? .62 : .34)); S(this.wind.b.frequency, 260 + 760 * w); S(this.wind2.g.gain, w * w * w * (env.onboard ? .10 : .05));
    S(this.tyre.g.gain, road ? (.05 * w + slide * 1.1) : 0); S(this.tyre.b.frequency, 620 + 5 * v + 350 * slide); S(this.squeal.g.gain, road && slide > .25 ? (slide - .25) * 3.0 : 0); S(this.squeal.b.frequency, 1050 + 260 * clamp(b.slipR * 3, 0, 1) + 3 * v);
    const dirt = b.surf >= 3 ? clamp(v / 25, 0, 1) : 0; S(this.dirt.g.gain, dirt * (b.surf === 4 ? 1.5 : 1.1)); S(this.dirt.b.frequency, b.surf === 4 ? 1500 : 480); S(this.brake.g.gain, b.brk > .2 && v > 6 && !b.crashed ? .11 * b.brk : 0);
    S(this.kerbG.gain, b.surf === 1 && v > 3 && !b.crashed ? .30 : 0, .012); S(this.kerbO.frequency, clamp(v / 1.25, 6, 90)); S(this.scrape.g.gain, b.crashed && b.cv > 1 && b.surf < 3 ? clamp(b.cv / 30, 0, 1) * .55 : 0);
    this.crowdLfo += .016; S(this.crowd.g.gain, (env.crowd || 0) * (.24 + .08 * Math.sin(this.crowdLfo * 1.7)), .3); S(this.rain.g.gain, (env.rain || 0) * .07, .3);
    const R = env.rivals || []; for (let i = 0; i < 3; i++) { const q = this.riv[i], r = R[i]; if (!r) { S(q.g.gain, 0); continue; } const d = Math.hypot(r.dx, r.dz); q.e.port.postMessage([r.rpm, r.thr, 0, 300, clamp(340 / (340 + r.vr), .6, 1.6)]); S(q.g.gain, clamp(1.9 / (2.6 + d * .42) - .035, 0, .6), .04); S(q.f.frequency, clamp(9000 - d * 55, 1200, 9000), .1); if (q.p) S(q.p.pan, clamp(r.dx / (d + 3), -.85, .85), .05); }
  }
  quiet() { if (!this.ok) return; for (const n of [this.engG, this.wind.g, this.wind2.g, this.tyre.g, this.squeal.g, this.dirt.g, this.brake.g, this.kerbG, this.scrape.g, this.crowd.g, this.rain.g, ...this.riv.map(r => r.g)]) this.set(n.gain, 0, .08); }
  hit(force = .5, tone = 90) { if (!this.ok) return; const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(tone * 1.8, t); o.frequency.exponentialRampToValueAtTime(tone * .5, t + .16); g.gain.setValueAtTime(clamp(force, 0, 1) * .8, t); g.gain.exponentialRampToValueAtTime(.001, t + .3); o.connect(g); g.connect(this.bus); o.start(t); o.stop(t + .32); const s = c.createBufferSource(), f = c.createBiquadFilter(), h = c.createGain(); s.buffer = this.nb; f.type = 'bandpass'; f.frequency.value = 1300; f.Q.value = .7; h.gain.setValueAtTime(clamp(force, 0, 1) * .7, t); h.gain.exponentialRampToValueAtTime(.001, t + .22); s.connect(f); f.connect(h); h.connect(this.bus); s.start(t, Math.random()); s.stop(t + .25); }
  tick(f = 880, d = .06, v = .10) { if (!this.ok) return; const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0008, t + d); o.connect(g); g.connect(this.bus); o.start(t); o.stop(t + d + .02); }
}
