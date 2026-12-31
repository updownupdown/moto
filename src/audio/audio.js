// All sound: engines, brakes, tyres, surface, crashes and crowd. Nothing is sampled; no music.
import { params } from './params.js';
import { knock, KINDS, Babble } from './knocks.js';
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export class Sound {
  constructor() {
    this.ok = false;
    this.vol = 1;
    this.riv = [];
    this.voices = 2; // how many bikes around you have an engine of their own; the rest share one
    this.late = 0; // how often the phone couldn't make the sound in time
    this.live = new Set(); // sounds that end by themselves: horns, blows
    this.out = false; // nobody is riding: nothing may be heard
  }
  async init(ctx) {
    if (this.ctx) {
      // the first tap of a ride wakes the sound; what there is to hear comes with enter()
      clearTimeout(this.hush);
      this.ctx.resume();
      return;
    }
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C && !ctx) return;
    // A twentieth of a second of slack: too short to notice, and long enough for a busy phone to keep up without gaps
    const c = (this.ctx = ctx || new C({ latencyHint: 0.05 }));
    try {
      await Promise.all(['engine', 'ride'].map(n => c.audioWorklet.addModule(new URL(`./${n}-worklet.js`, import.meta.url))));
    } catch (e) {
      console.warn('no worklet', e);
      return;
    }
    const comp = c.createDynamicsCompressor();
    // a light hand: preserves dynamic punch between partial throttle, full gas and shift cracks
    comp.threshold.value = -9;
    comp.knee.value = 16;
    comp.ratio.value = 1.75;
    comp.attack.value = 0.018;
    comp.release.value = 0.24;
    this.master = c.createGain();
    this.master.gain.value = 0;
    this.bus = c.createGain();
    // roll off sub-audible rumble while keeping warm chest on headphones and desktop speakers
    const cutLow = c.createBiquadFilter(),
      shelf = c.createBiquadFilter();
    cutLow.type = 'highpass';
    cutLow.frequency.value = 36;
    shelf.type = 'lowshelf';
    shelf.frequency.value = 160;
    shelf.gain.value = -1.5;
    this.bus.connect(cutLow);
    cutLow.connect(shelf);
    shelf.connect(comp);
    const lim = c.createDynamicsCompressor();
    lim.threshold.value = -2.5;
    lim.knee.value = 4;
    lim.ratio.value = 12;
    lim.attack.value = 0.002;
    lim.release.value = 0.09;
    comp.connect(lim);
    lim.connect(this.master);
    this.master.connect(c.destination);
    // engine: near-field voice with a touch of slap-back from the track walls
    this.eng = this.engine(false);
    this.engG = c.createGain();
    this.engG.gain.value = 0;
    this.engLP = c.createBiquadFilter();
    this.engLP.type = 'lowpass';
    this.engLP.frequency.value = 8200; // heard from the saddle, the very top is lost in the helmet
    this.eng.connect(this.engLP);
    this.engLP.connect(this.engG);
    this.engG.connect(this.bus);
    // The barriers on either side throw the sound back. The nearer the wall, the sooner and the louder: a pit wall answers at once,
    // a far one like a second bike.
    this.side = [-0.8, 0.8].map(pan => {
      const d = c.createDelay(0.5),
        f = c.createBiquadFilter(),
        g = c.createGain(),
        p = c.createStereoPanner?.();
      d.delayTime.value = 0.1;
      f.type = 'bandpass';
      f.frequency.value = 1500;
      f.Q.value = 0.35;
      g.gain.value = 0;
      this.engG.connect(d);
      d.connect(f);
      f.connect(g);
      if (p) {
        p.pan.value = pan;
        g.connect(p);
      }
      (p || g).connect(this.bus);
      return { d, f, g };
    });
    // tight overhead concrete/steel slap when passing under a bridge or start gantry
    {
      const d = c.createDelay(0.05),
        f = c.createBiquadFilter(),
        fb = c.createGain(),
        g = c.createGain();
      d.delayTime.value = 0.014;
      f.type = 'bandpass';
      f.frequency.value = 980;
      f.Q.value = 0.55;
      fb.gain.value = 0.34;
      g.gain.value = 0;
      this.engG.connect(d);
      d.connect(f);
      f.connect(fb);
      fb.connect(d);
      f.connect(g);
      g.connect(this.bus);
      this.roof = { d, g };
    }
    // open-air reverb: deterministic seeded IR with damped early wall slaps and a soft dark tail
    {
      const sr = c.sampleRate,
        n = (sr * 0.65) | 0,
        ir = c.createBuffer(2, n, sr);
      let seed = 0x51a7c3d1;
      const irRnd = () => {
        seed ^= seed << 13;
        seed ^= seed >>> 17;
        seed ^= seed << 5;
        return seed / 2147483648;
      };
      for (let ch = 0; ch < 2; ch++) {
        const d = ir.getChannelData(ch);
        let lp = 0;
        for (let i = 0; i < n; i++) {
          const t = i / sr,
            k = 0.4 * Math.exp(-t * 3.2) + 0.045;
          lp += (irRnd() - lp) * k;
          d[i] = t < 0.018 ? 0 : lp * Math.exp(-t * 5.8) * 0.48 * Math.min(1, (0.65 - t) * 7);
        }
        for (const [t, a, damp] of [
          [0.031, 0.46, 0.32],
          [0.047, 0.39, 0.27],
          [0.074, 0.31, 0.22],
          [0.118, 0.24, 0.17],
          [0.171, 0.16, 0.13],
        ]) {
          const at = ((t + ch * 0.0043) * sr) | 0;
          let er = 0;
          for (let j = 0; j < 110 && at + j < n; j++) {
            er += (irRnd() - er) * damp;
            d[at + j] += er * a * Math.exp(-j / 28);
          }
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
    // brakes, tyres and the ground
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
    // a hiss at first, until the voices are ready
    const talk = new Babble(c.sampleRate);
    this.crowdLfo = 0;
    for (let i = 0; i < 2; i++) {
      const e = this.engine(true),
        g = c.createGain(),
        rvSend = c.createGain(),
        p = c.createStereoPanner ? c.createStereoPanner() : null,
        f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 5000;
      g.gain.value = 0;
      rvSend.gain.value = 0.4;
      e.connect(f);
      f.connect(g);
      if (p) {
        g.connect(p);
        p.connect(this.bus);
        p.connect(rvSend);
      } else {
        g.connect(this.bus);
        g.connect(rvSend);
      }
      rvSend.connect(this.verbIn);
      this.riv.push({ e, g, rv: rvSend, p, f, id: -1, free: 0 });
    }
    // The rest of the field: stereo-decorrelated taps with gentle drift so it sounds like a wide pack rather than a mono chorus
    {
      const e = this.engine(true),
        g = c.createGain(),
        f = c.createBiquadFilter(),
        merge = c.createChannelMerger(2),
        p = c.createStereoPanner?.();
      g.gain.value = 0;
      f.type = 'lowpass';
      f.frequency.value = 3800;
      [0.009, 0.017, 0.029, 0.043].forEach((d, i) => {
        const l = c.createDelay(0.1),
          o = c.createOscillator(),
          m = c.createGain(),
          tg = c.createGain();
        l.delayTime.value = d;
        o.frequency.value = [0.23, 0.17, 0.31, 0.13][i];
        m.gain.value = [0.0014, 0.0021, 0.0017, 0.0024][i];
        tg.gain.value = 0.52;
        o.connect(m);
        m.connect(l.delayTime);
        o.start();
        e.connect(l);
        l.connect(tg);
        tg.connect(merge, 0, i & 1);
      });
      merge.connect(f);
      f.connect(g);
      if (p) g.connect(p);
      (p || g).connect(this.bus);
      (p || g).connect(this.verbIn);
      this.pack = { e, g, f, p };
    }
    // blows are made one at a time while nothing much is going on, three of each kind
    this.knocks = {};
    const todo = [0, 1, 2].flatMap(() => KINDS),
      make = () => {
        const k = todo.shift(),
          o = knock(k, c.sampleRate),
          b = c.createBuffer(1, o.length, c.sampleRate);
        b.copyToChannel(o, 0);
        (this.knocks[k] ||= []).push(b);
        if (todo.length) next(make);
        else next(voices);
      },
      voices = () => {
        if (talk.more()) return next(voices);
        const b = c.createBuffer(2, talk.n, c.sampleRate);
        for (const ch of [0, 1]) b.copyToChannel(talk.ear[ch], ch);
        this.crowd.swap(b);
      },
      next = f => (ctx ? f() : setTimeout(f, f === voices ? 25 : 40));
    make();
    // tone controls that move once a block and not once a sample cost far less and sound the same
    for (const n of [this.engLP, this.crowd.b, this.pack.f, ...this.side.map(s => s.f), ...this.riv.map(q => q.f)])
      for (const k of ['frequency', 'Q', 'gain', 'detune'])
        try {
          n[k].automationRate = 'k-rate';
        } catch {
          // an older browser keeps doing it the slow way
        }
    this.offline = !!ctx;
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
      b = c.createBiquadFilter();
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    const g = c.createGain();
    g.gain.value = 0;
    const p = c.createStereoPanner?.();
    b.connect(g);
    if (p) g.connect(p);
    (p || g).connect(this.bus);
    let curS = c.createBufferSource(),
      curG = c.createGain();
    curS.buffer = this.nb;
    curS.loop = true;
    curS.connect(curG);
    curG.connect(b);
    curS.start(0, Math.random() * 2);
    const swap = to => {
      const now = c.currentTime,
        oldS = curS,
        oldG = curG,
        ns = c.createBufferSource(),
        ng = c.createGain();
      ns.buffer = to;
      ns.loop = true;
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(1, now + 0.35);
      ns.connect(ng);
      ng.connect(b);
      ns.start(now, Math.random() * 2);
      oldG.gain.setValueAtTime(oldG.gain.value, now);
      oldG.gain.linearRampToValueAtTime(0.0001, now + 0.35);
      oldS.stop(now + 0.4);
      curS = ns;
      curG = ng;
    };
    return { b, g, get s() { return curS; }, p, swap };
  }
  setVolume(v) {
    this.vol = v;
    if (this.master && !this.out) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
  }
  // `after`: how long to wait before the sound is put to sleep, once nothing is heard any more
  pause(p, after = 90) {
    if (!this.ctx || (!p && this.out)) return;
    // out in a breath and not in a click
    clearTimeout(this.hush);
    this.mark = null;
    if (p) {
      this.master?.gain.setTargetAtTime(0, this.ctx.currentTime, 0.012);
      this.hush = setTimeout(() => this.ctx.suspend(), after);
    } else {
      this.ctx.resume();
      this.setVolume(this.vol);
    }
  }
  // A ride is left, whichever way: silent at once, also when it was paused. Echoes and pipes run empty unheard.
  leave() {
    this.out = true;
    clearTimeout(this.hush);
    this.mark = null;
    this.joy = 0;
    if (!this.ok) return;
    const t = this.ctx.currentTime,
      g = this.master.gain;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(0, t, 0.012);
    this.quiet(0.012);
    this.empty = t + 0.45;
    if (!this.offline) this.ctx.resume();
  }
  // and here the next one begins
  enter() {
    this.out = false;
    clearTimeout(this.hush);
    this.mark = null;
    if (!this.ok) return;
    this.ctx.resume();
    this.master.gain.setTargetAtTime(this.vol, Math.max(this.ctx.currentTime, this.empty || 0), 0.05);
  }
  // Glides to a value, unless it is all but there already: every glide costs a little, and there are some forty of them a frame.
  set(par, v, t = 0.03) {
    if (!Number.isFinite(v)) return;
    const was = par.to;
    if (was !== undefined && Math.abs(v - was) <= Math.abs(was) * 0.004) return;
    par.to = v;
    par.setTargetAtTime(v, this.ctx.currentTime, t);
  }
  // seconds from a call to update() to the sound leaving the phone, where it says so
  get lag() {
    const l = this.ctx?.outputLatency || this.ctx?.baseLatency || 0.06;
    return clamp(l, 0.03, 0.14);
  }
  // The sound clock falls behind the real one whenever the phone couldn't make the sound in time, and each time is a gap you hear. After a few
  // of them the field around you gets fewer voices of its own, which is the first thing to go unnoticed.
  watch() {
    const c = this.ctx,
      now = performance.now() / 1000;
    if (c.state !== 'running') {
      // a phone call or another app can take the sound away without telling the game to stop
      if (now > (this.again || 0)) {
        this.again = now + 1;
        c.resume().catch(() => {});
      }
      this.mark = null;
      return;
    }
    const lag = now - c.currentTime,
      m = this.mark;
    if (!m || now - m.at > 1.5) {
      this.mark = { at: now, from: now + 2, low: Infinity, was: [] };
      return;
    }
    m.at = now;
    if (now < m.from) return;
    m.low = Math.min(m.low, lag); // the clock moves in steps, so go by the least it was behind
    if (now - m.from < 1) return;
    const w = m.was;
    w.push(m.low);
    m.low = Infinity;
    m.from = now;
    if (w.length < 3) return;
    const base = w.shift();
    if (Math.min(...w) - base > 0.012) {
      this.good = 0;
      if (++this.late >= 3 && this.voices > 1) {
        this.voices--;
        this.late = 0;
      }
    } else if (this.voices < this.riv.length && ++this.good >= 12) {
      this.voices++;
      this.good = 0;
    }
  }
  // b: player's bike; env: {rivals:[{dx,dz,vr,dop,rpm,thr,id}], crowd, onboard, rain}
  update(b, env) {
    if (!this.ok || this.out) return;
    const S = this.set.bind(this),
      q = params(b, env);
    if (!this.offline) this.watch();
    this.eng.port.postMessage(q.engine);
    this.ride.port.postMessage(q.ride);
    const gear = b.shiftT > 0 ? b.shiftDir : 0;
    if (gear && gear !== this.gear) this.ride.port.postMessage(gear < 0 ? 'shift-' : 'shift+');
    this.gear = gear;
    S(this.rideG.gain, 0.5, 0.05); // well behind the engine
    // a bike on its side cuts its own engine
    S(this.engG.gain, env.engine === false || b.crashed ? 0 : env.onboard ? 0.8 : 0.7, b.crashed ? 0.28 : 0.03);
    S(this.engLP.frequency, env.onboard ? 7200 : 9800);
    (env.sides || [30, 30]).forEach((d, i) => {
      const q = this.side[i];
      S(q.d.delayTime, clamp((2 * d) / 340, 0.006, 0.4), 0.12);
      S(q.f.frequency, clamp(2200 * Math.exp(-d * 0.018), 750, 2200), 0.15);
      S(q.g.gain, clamp(1.9 / (3 + d * 0.55), 0.02, 0.42) * (env.engine === false ? 0 : 1), 0.08);
    });
    S(this.roof.g.gain, (env.engine === false ? 0 : 0.26) * (env.roof || 0), 0.04);
    S(this.verbIn.gain, (env.onboard ? 0.07 : 0.11) + 0.09 * (env.walls || 0) + 0.12 * Math.min(1, env.crowd || 0), 0.25);
    this.crowdLfo += 0.016;
    this.joy = Math.max(0, (this.joy || 0) - 0.0028);
    const near = Math.max(env.crowd || 0, this.joy * 0.6);
    S(this.crowd.g.gain, near * (0.24 + 0.08 * Math.sin(this.crowdLfo * 1.7) + this.joy * 0.5), 0.3);
    S(this.crowd.b.frequency, 640 + this.joy * 420, 0.4);
    if (this.crowd.p) S(this.crowd.p.pan, env.crowdAt || 0, 0.08);
    if (near > 0.35 && Math.random() < 0.0022 + this.joy * 0.012) this.horn(near);
    // The nearest rivals get their own voice updated every frame for smooth Doppler & panning during overtakes.
    const near3 = env.rivals || [],
      nv = this.voices,
      t = this.ctx.currentTime,
      keep = new Set(),
      rainAir = 0.01 + 0.006 * (env.rain || 0);
    for (const [i, q] of this.riv.entries()) {
      const at = q.id < 0 ? -1 : near3.findIndex(r => r.id === q.id);
      q.r = null;
      if (i < nv && at >= 0 && at < nv + 2) keep.add((q.r = near3[at]).id);
      else if (q.id >= 0) {
        q.id = -1;
        q.free = t + 0.16;
        S(q.g.gain, 0, 0.03);
        q.e.port.postMessage('rest');
      }
    }
    const open = this.riv.slice(0, nv).filter(q => q.id < 0 && t >= q.free);
    for (const r of near3.slice(0, nv)) {
      if (keep.has(r.id) || !open.length) continue;
      const q = open.shift();
      q.id = r.id;
      q.r = r;
      q.fresh = 1;
      keep.add(r.id);
    }
    for (const q of this.riv) {
      const r = q.r;
      if (!r) continue;
      const d = Math.hypot(r.dx, r.dz),
        dop = clamp(r.dop ?? 340 / (340 + r.vr), 0.6, 1.6);
      q.e.port.postMessage([
        r.rpm,
        r.thr,
        r.cut || 0,
        380 + (r.v || 0) * 21,
        dop,
        r.kind || 0,
        r.face || 0,
        r.blip || 0,
        r.v || 0,
        r.brk || 0,
        q.fresh || 0,
        env.wet || 0,
      ]);
      q.fresh = 0;
      // pipes point backwards, so a bike gets louder the moment it has gone by
      const face = r.face || 0;
      const far = clamp(1 - d / (env.engine === false ? 225 : 132), 0, 1) ** 0.7;
      S(q.g.gain, clamp((1.9 / (2.6 + d * 0.42)) * far * (1 - 0.3 * face) * (env.engine === false ? 1.8 : 1), 0, 1), 0.03);
      S(q.rv.gain, 0.22 + 0.78 * clamp(d / 65, 0, 1), 0.12);
      // exponential atmospheric HF absorption + forward-facing exhaust shading
      S(q.f.frequency, clamp(10800 * Math.exp(-d * rainAir) * (1 - 0.24 * face), 1100, 10800), 0.06);
      if (q.p) S(q.p.pan, clamp(r.dx / (d + 2.4), -0.88, 0.88), 0.03);
    }
    // everyone else is one stereo pack of engines behind them (updated at half rate)
    if ((this.odd = !this.odd)) return;
    {
      const L = near3.filter(r => !keep.has(r.id)),
        q = this.pack;
      let k = 0,
        x = 0,
        rpm = 0,
        thr = 0,
        vSum = 0,
        dopSum = 0,
        dSum = 0;
      for (const r of L) {
        const g = 1 / (4 + r.d * 0.5);
        k += g;
        x += g * clamp(r.dx / (r.d + 3), -1, 1);
        rpm += g * r.rpm;
        thr += g * r.thr;
        vSum += g * (r.v || 0);
        dopSum += g * clamp(r.dop ?? 340 / (340 + r.vr), 0.65, 1.5);
        dSum += g * r.d;
      }
      // one kind of engine stands for all of them, and only changes while nobody hears it
      if (k > 0) {
        const fresh = !q.on ? 1 : 0;
        if (fresh) q.kind = L[0].kind || 0;
        const avgV = vSum / k,
          avgD = dSum / k;
        q.e.port.postMessage([
          rpm / k,
          thr / k,
          0,
          380 + avgV * 21,
          dopSum / k,
          q.kind,
          -0.3,
          0,
          avgV,
          0,
          fresh,
          env.wet || 0,
        ]);
        S(q.f.frequency, clamp(6800 * Math.exp(-avgD * rainAir), 1200, 6800), 0.14);
      } else if (q.on) q.e.port.postMessage('rest');
      q.on = k > 0;
      S(q.g.gain, Math.min(0.48, k * 0.72) * (env.engine === false ? 1.5 : 1), 0.12);
      if (q.p && k > 0) S(q.p.pan, clamp(x / k, -0.7, 0.7), 0.2);
    }
  }
  quiet(t = 0.08) {
    if (!this.ok) return;
    for (const n of [this.engG, this.rideG, this.crowd.g, this.pack.g, this.roof.g, ...this.side.map(s => s.g), ...this.riv.map(r => r.g)])
      this.set(n.gain, 0, t);
    for (const n of [this.eng, this.ride, this.pack.e, ...this.riv.map(r => r.e)]) n.port.postMessage('rest');
    for (const q of this.riv) q.id = -1;
    this.pack.on = false;
    // a horn has its next notes planned already, and a blow its echo
    const now = this.ctx.currentTime;
    for (const { g, src } of this.live) {
      g.gain.cancelScheduledValues(now);
      g.gain.setTargetAtTime(0, now, t);
      for (const s of src) s.stop(now + t * 6);
    }
    this.live.clear();
  }
  // keeps hold of a sound that ends by itself, so that it can be cut short
  once(g, ...src) {
    const q = { g, src };
    this.live.add(q);
    src[0].onended = () => this.live.delete(q);
  }
  // the crowd reacts: a win, a podium, a crash in front of the stands
  cheer(k = 1) {
    this.joy = Math.max(this.joy || 0, k);
  }
  // a fan's air horn somewhere in the stands
  horn(k = 1) {
    if (!this.ok || this.out || this.ctx.currentTime < (this.hornT || 0)) return;
    const c = this.ctx,
      t = c.currentTime,
      n = 1 + ((Math.random() * 3) | 0),
      g = c.createGain(),
      f = c.createBiquadFilter(),
      p = c.createStereoPanner?.(),
      base = 330 + Math.random() * 150;
    this.hornT = t + 1.2 + Math.random() * 3;
    f.type = 'bandpass';
    f.frequency.value = base * 2.4;
    f.Q.value = 0.85;
    g.gain.value = 0;
    let e = t;
    for (let i = 0; i < n; i++) {
      const d = i === n - 1 ? 0.5 + Math.random() * 0.5 : 0.16;
      g.gain.setTargetAtTime(0.055 * k, e, 0.012);
      g.gain.setTargetAtTime(0, e + d, 0.03);
      e += d + 0.11;
    }
    const reeds = [1, 1.26].map(r => {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(base * r * 0.94, t);
      o.frequency.linearRampToValueAtTime(base * r, t + 0.05);
      o.connect(f);
      o.start(t);
      o.stop(e + 0.2);
      return o;
    });
    this.once(g, ...reeds);
    f.connect(g);
    if (p) {
      p.pan.value = Math.random() * 1.6 - 0.8;
      g.connect(p);
      p.connect(this.bus);
      p.connect(this.verbIn);
    } else g.connect(this.bus);
  }
  // A blow against another bike, a barrier or the ground. The harder it is, the louder, the brighter and the deeper.
  hit(kind, force = 0.5, pan = 0) {
    const L = this.ok && !this.out && this.knocks[kind];
    if (!L) return;
    const c = this.ctx,
      t = c.currentTime,
      k = clamp(force, 0.05, 1),
      w = (this.struck ||= {});
    // leaning on a barrier is one blow and not sixty a second
    if (t - (w[kind]?.t ?? -9) < 0.16 && k < w[kind].k * 1.5) return;
    w[kind] = { t, k };
    const s = c.createBufferSource(),
      f = c.createBiquadFilter(),
      g = c.createGain(),
      p = pan ? c.createStereoPanner?.() : null;
    s.buffer = L.splice((Math.random() * Math.max(1, L.length - 1)) | 0, 1)[0];
    L.push(s.buffer); // to the back, and the last one is never picked
    s.playbackRate.value = 1.16 - 0.26 * k + (Math.random() - 0.5) * 0.14;
    f.type = 'lowpass';
    f.frequency.value = 600 + 5000 * k * k;
    g.gain.value = 0.18 + 0.68 * k ** 1.2;
    s.connect(f);
    f.connect(g);
    if (p) {
      p.pan.value = clamp(pan, -0.7, 0.7);
      g.connect(p);
    }
    (p || g).connect(this.bus);
    (p || g).connect(this.verbIn);
    s.start();
    this.once(g, s);
  }
  // a soft rush of air for the picture running backwards
  rush(d = 0.95) {
    if (!this.ok || this.out) return;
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
    this.once(g, s);
  }
}
