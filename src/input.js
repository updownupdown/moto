// Two thumbs: left slides sideways to lean, right slides up for gas and down for brake. The neutral point is wherever the thumb
// lands (or fixed near the corner, if chosen in Settings), and it follows a thumb that runs past the end of travel, so changing your mind is always immediate.
import { store } from './store.js';
import { Tilt } from './tilt.js';
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
// from the side and the bottom of the screen to a thumb at rest
const HOLD = { low: [92, 112], mid: [98, 146], high: [104, 181] };
export class Input {
  constructor(el) {
    this.el = el;
    this.L = null;
    this.R = null;
    this.steer = 0;
    this.thr = 0;
    this.brk = 0;
    this.key = {};
    this.on = false;
    this.used = 'touch';
    this.h = innerHeight;
    this.inset = { l: 0, r: 0, b: 0 }; // what a camera hole or a bar of the phone takes from the screen
    const o = { passive: false };
    el.addEventListener('pointerdown', e => this.down(e), o);
    el.addEventListener('pointermove', e => this.move(e), o);
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, e => this.up(e), o);
    el.addEventListener('contextmenu', e => e.preventDefault());
    for (const n of ['touchstart', 'touchmove'])
      el.addEventListener(
        n,
        e => {
          if (this.on) e.preventDefault();
        },
        o,
      );
    addEventListener('keydown', e => {
      if (!e.repeat) this.key[e.code] = 1;
      if (this.on && /Arrow|Space/.test(e.code)) e.preventDefault();
    });
    addEventListener('keyup', e => {
      this.key[e.code] = 0;
    });
    // tilting the phone, whichever way round it is held
    this.tilt = new Tilt();
    this.pose = null; // in a demonstration: how the phone would be held
    addEventListener('deviceorientation', e => {
      if (!(store.set.lean || store.set.pitch) || e.beta == null) return;
      this.tilt.sense(e.beta, e.gamma, screen.orientation?.angle ?? 90, e.timeStamp);
    });
    addEventListener('blur', () => {
      this.key = {};
      this.L = this.R = null;
    });
  }
  level(t) {
    this.tilt.level(t);
  }
  // is the phone itself the control for gas and brake at this moment?
  get tipping() {
    return !!store.set.pitch && !this.R && this.tilt.lay !== null;
  }
  // how far each thumb slides from its neutral point to everything there is
  get travel() {
    const span = store.set.railSpan || 1,
      rails = store.set.ctrlStyle === 'rails';
    if (rails) return this.railHalf;
    return {
      x: (66 * span) / store.set.sens,
      y: ((store.set.slider ? 76 : 66) * span) / store.set.gsens,
    };
  }
  // visual half-span of the precision rails in CSS pixels — matches exact 1:1 thumb travel in Rails mode
  get railHalf() {
    const span = store.set.railSpan || 1;
    return {
      x: Math.round(clamp((72 * span) / (store.set.sens || 1), 38, 128)),
      y: Math.round(clamp((76 * span) / (store.set.gsens || 1), 38, 128)),
    };
  }
  // Where a thumb rests, close to the corner: `side` is 0 for steering, 1 for gas and brake. Full brake still has to fit under it, clear of the
  // strip along the edge that belongs to the phone
  rest(side) {
    const [dx0, dy0] = HOLD[store.set.reach] || HOLD.low,
      { l, r, b } = this.inset,
      rails = store.set.ctrlStyle === 'rails',
      rh = this.railHalf;
    // In rails mode, steer rail sits horizontally low in the left thumb zone; gas/brake rail sits vertically with generous bottom clearance
    const dx = rails ? (side === 0 ? Math.max(dx0, rh.x + 34) : Math.max(46, Math.min(dx0, 62))) : dx0,
      dy = rails ? (side === 0 ? Math.max(54, Math.min(dy0, 74)) : Math.max(dy0, rh.y + 34)) : dy0,
      y0 = Math.round(this.h - b - dy);
    return !side !== store.set.swap ? { x0: Math.round(l + dx), y0 } : { x0: Math.round(innerWidth - r - dx), y0 };
  }
  // the fixed slider for gas and brake: always in the same place, so the thumb learns it like a real grip
  get slot() {
    return { ...this.rest(1), fixed: 1 };
  }
  // fixed horizontal steering rail center
  get steerSlot() {
    return { ...this.rest(0), fixed: 1 };
  }
  // a demonstration: the thumbs on screen, or a small phone, follow the controls given
  play(o) {
    const t = this.travel,
      a = this.rest(0),
      { x0, y0 } = this.slot;
    const { lean, pitch } = store.set;
    this.L = lean ? null : { id: -1, ...a, x: a.x0 + o.steer * t.x, y: a.y0 };
    this.R = pitch ? null : { id: -1, x0, y0, fixed: 1, x: 0, y: y0 + (o.brk - o.thr) * t.y };
    this.pose = lean || pitch ? Tilt.pose(lean ? o.steer : 0, pitch ? o.thr - o.brk : 0) : null;
    return o;
  }
  // on the side that steers
  left(e) {
    return e.clientX < innerWidth / 2 !== store.set.swap;
  }
  down(e) {
    if (!this.on) return;
    e.preventDefault();
    if (this.tap) return this.tap();
    this.used = e.pointerType === 'mouse' ? 'mouse' : 'touch';
    const left = this.left(e),
      rails = store.set.ctrlStyle === 'rails',
      p = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY };
    try {
      this.el.setPointerCapture(e.pointerId);
    } catch {}
    const t = this.travel,
      { l, r, b } = this.inset;
    // A thumb that lands close to an edge has less room to slide, so there it takes less of a slide to get everything. Steering stays the
    // same both ways. In rails mode, both controls anchor cleanly to their visible rail bounds for predictable edge-to-edge precision.
    if (left) {
      if (rails) {
        const s = this.steerSlot;
        p.x0 = s.x0;
        p.y0 = s.y0;
        p.tx = t.x;
        p.fixed = 1;
      } else {
        p.tx = Math.min(t.x, Math.max(36, Math.min(e.clientX - l, innerWidth - r - e.clientX) - 10));
      }
      this.L = p;
    } else {
      const avail = this.h - b - 12 - e.clientY;
      p.dn = Math.min(t.y, Math.max(46, avail));
      this.R = rails || store.set.slider ? Object.assign(p, this.slot, { dn: t.y }) : p;
      // if the thumb lands very near the bottom edge, nudge the neutral point slightly upward so braking keeps usable travel
      if (!rails && !store.set.slider && avail < 46) p.y0 = this.h - b - 12 - 46;
    }
  }
  move(e) {
    const p = this.L?.id === e.pointerId ? this.L : this.R?.id === e.pointerId ? this.R : null;
    if (!p) {
      // a thumb that stayed on the screen while a new ride began: it lands where it is now
      if (this.on && !this.tap && e.buttons && !(this.left(e) ? this.L : this.R)) this.down(e);
      return;
    }
    e.preventDefault();
    p.x = e.clientX;
    p.y = e.clientY;
    const t = this.travel;
    if (p === this.L) {
      if (!p.fixed) {
        if (p.x - p.x0 > p.tx) p.x0 = p.x - p.tx;
        if (p.x0 - p.x > p.tx) p.x0 = p.x + p.tx;
      }
    } else if (!p.fixed) {
      if (p.y - p.y0 > p.dn) p.y0 = p.y - p.dn;
      if (p.y0 - p.y > t.y) p.y0 = p.y + t.y;
    }
  }
  up(e) {
    if (this.L?.id === e.pointerId) {
      this.L = null;
      this._sz = undefined;
    }
    if (this.R?.id === e.pointerId) {
      this.R = null;
      this._gz = undefined;
    }
  }
  read(dt) {
    this.pose = null;
    const t = this.travel,
      k = this.key,
      dz = clamp(store.set.deadzone ?? 0.06, 0, 0.18),
      gdz = Math.max(0.025, dz * 1.15);
    let s = 0,
      th = 0,
      br = 0;
    if (this.L) {
      const u = clamp((this.L.x - this.L.x0) / (this.L.tx || t.x), -1, 1),
        a = Math.abs(u),
        prev = this._sz,
        exp = { linear: 1, smooth: 1.3, progressive: 1.65 }[store.set.steerCurve] || 1.3;
      s = a < dz ? 0 : Math.sign(u) * Math.pow((a - dz) / (1 - dz), exp);
      // Hysteretic zone detection so riding near center or lock gives one clean subtle detent, never chatter
      let sz;
      if (prev === 0 && a < dz + 0.035) sz = 0;
      else if (Math.abs(prev) === 2 && Math.sign(u) === Math.sign(prev) && a > 0.89) sz = prev;
      else sz = a < dz ? 0 : a >= 0.96 ? Math.sign(u) * 2 : Math.sign(u);
      if (prev !== undefined && sz !== prev && this.L.id !== -1) {
        if (sz === 0 || (prev !== 0 && Math.sign(sz) !== Math.sign(prev))) tickBuzz(4, 2);
        else if (Math.abs(sz) === 2) tickBuzz(7, 2);
      }
      this._sz = sz;
    }
    if (this.R) {
      const q = this.R.y0 - this.R.y,
        u = clamp(q / (q < 0 ? this.R.dn || t.y : t.y), -1, 1),
        a = Math.abs(u),
        prev = this._gz;
      if (u > gdz) th = Math.pow((u - gdz) / (1 - gdz), 1.12);
      else if (u < -gdz) br = Math.pow((-u - gdz) / (1 - gdz), 1.15);
      let gz;
      if (prev === 0 && a < gdz + 0.035) gz = 0;
      else if (Math.abs(prev) === 2 && Math.sign(u) === Math.sign(prev) && a > 0.89) gz = prev;
      else gz = a <= gdz ? 0 : a >= 0.96 ? Math.sign(u) * 2 : Math.sign(u);
      if (prev !== undefined && gz !== prev && this.R.id !== -1) {
        if (gz === 0 || (prev !== 0 && Math.sign(gz) !== Math.sign(prev))) tickBuzz(5, 2);
        else if (Math.abs(gz) === 2) tickBuzz(7, 2);
      }
      this._gz = gz;
    } else if (this.tipping) {
      // a thumb on that side still wins
      const p = this.tilt.pull(store.set.tsens, dt);
      if (p > 0) th = p;
      else br = -p;
    }
    const kx = (k.ArrowRight || k.KeyD ? 1 : 0) - (k.ArrowLeft || k.KeyA ? 1 : 0),
      prev = this.ks || 0,
      flip = kx && prev && Math.sign(kx) !== Math.sign(prev) ? 1.65 : 1,
      rate = 4.6 * flip * dt;
    this.ks = prev + clamp(kx * 0.96 - prev, -rate, rate);
    if (Math.abs(this.ks) > 0.001 && !this.L) s = this.ks;
    else if (store.set.lean && this.tilt.roll !== null && !this.L) s = this.tilt.turn(store.set.tsens);
    // a key is all or nothing, so the race turns it into the most the tyres can use
    const ku = !!(k.ArrowUp || k.KeyW),
      kd = !!(k.ArrowDown || k.KeyS || k.Space);
    let keyedThr = false,
      keyedBrk = false;
    if (ku) {
      th = 1;
      keyedThr = true;
    }
    if (kd) {
      br = 1;
      keyedBrk = true;
    }
    let g = null;
    if (navigator.getGamepads) {
      const pads = navigator.getGamepads();
      for (let i = 0; i < pads.length; i++)
        if (pads[i]?.connected) {
          g = pads[i];
          break;
        }
    }
    if (g) {
      const x = g.axes[0] || 0;
      if (Math.abs(x) > 0.08) s = Math.sign(x) * Math.pow((Math.abs(x) - 0.08) / 0.92, 1.4);
      const a = g.buttons[7]?.value || 0,
        b = g.buttons[6]?.value || 0;
      if (a > 0.03) {
        th = a;
        keyedThr = false;
      }
      if (b > 0.03) {
        br = b;
        keyedBrk = false;
      }
    }
    this.steer = s;
    this.thr = th;
    this.brk = br;
    const o = this.o || (this.o = {});
    o.steer = s;
    o.thr = th;
    o.brk = br;
    o.keyed = keyedThr || keyedBrk;
    o.keyedThr = keyedThr;
    o.keyedBrk = keyedBrk;
    return o;
  }
}
// some phones ask before they share how they are held; the answer has to follow a tap
export const askTilt = () => window.DeviceOrientationEvent?.requestPermission?.().catch(() => {});

// Priority-aware, intensity-scaled haptics: shorter pulses stay crisp on linear actuators,
// and background road/tyre rumbles never mask higher-priority shift, detent or limit cues.
let busyUntil = 0,
  busyPrio = 0,
  lastTick = 0;
const scaleVib = (p, strength) => {
  const k = 0.4 + 0.6 * clamp(strength, 0.1, 1);
  const one = ms => (ms <= 0 ? 0 : Math.max(3, Math.round(ms * k)));
  return Array.isArray(p) ? p.map((v, i) => (i % 2 === 0 ? one(v) : v)) : one(p);
};
const totalMs = p => (Array.isArray(p) ? p.reduce((a, b) => a + b, 0) : p);
const emitVib = (p, prio, force = false) => {
  if (!navigator.vibrate) return;
  const strength = store.set.vibStrength ?? 0.6;
  if (strength <= 0) return;
  const now = performance.now();
  if (!force && now < busyUntil && prio < busyPrio) return;
  const scaled = scaleVib(p, strength);
  busyUntil = now + totalMs(scaled) + (prio >= 2 ? 20 : 8);
  busyPrio = prio;
  try {
    navigator.vibrate(scaled);
  } catch {}
};
export const buzz = (p, prio = 1) => {
  if (store.set.vib) emitVib(p, prio);
};
export const tickBuzz = (p = 4, prio = 2) => {
  if (!store.set.hapticTick || !store.set.vib) return;
  const now = performance.now();
  if (now - lastTick < 42) return;
  lastTick = now;
  emitVib(p, prio);
};
export const previewBuzz = () => {
  if (!store.set.vib) return;
  emitVib([5, 28, 8], 3, true);
};
