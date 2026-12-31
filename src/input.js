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
    return {
      x: ((rails ? 72 : 66) * span) / store.set.sens,
      y: ((rails || store.set.slider ? 76 : 66) * span) / store.set.gsens,
    };
  }
  // visual half-span of the precision rails in CSS pixels (scales directly with railSpan)
  get railHalf() {
    const span = store.set.railSpan || 1;
    return { x: Math.round(72 * span), y: Math.round(76 * span) };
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
      this._sz = 0;
    }
    if (this.R?.id === e.pointerId) {
      this.R = null;
      this._gz = 0;
    }
  }
  read(dt) {
    this.pose = null;
    const t = this.travel,
      k = this.key,
      dz = clamp(store.set.deadzone ?? 0.06, 0, 0.18),
      gdz = Math.max(0.02, dz * 1.15);
    let s = 0,
      th = 0,
      br = 0;
    if (this.L) {
      const u = clamp((this.L.x - this.L.x0) / (this.L.tx || t.x), -1, 1),
        a = Math.abs(u);
      s = a < dz ? 0 : Math.sign(u) * Math.pow((a - dz) / (1 - dz), 1.3);
      // Optional crisp haptic tick when crossing center neutral or reaching full lock
      const sz = a < dz ? 0 : a >= 0.97 ? Math.sign(u) * 2 : Math.sign(u);
      if (this._sz !== undefined && sz !== this._sz && this.L.id !== -1) {
        if (sz === 0 || (this._sz !== 0 && Math.sign(sz) !== Math.sign(this._sz))) tickBuzz(7);
        else if (Math.abs(sz) === 2) tickBuzz(11);
      }
      this._sz = sz;
    }
    if (this.R) {
      const q = this.R.y0 - this.R.y,
        u = clamp(q / (q < 0 ? this.R.dn || t.y : t.y), -1, 1);
      if (u > gdz) th = Math.pow((u - gdz) / (1 - gdz), 1.12);
      else if (u < -gdz) br = Math.pow((-u - gdz) / (1 - gdz), 1.15);
      const gz = Math.abs(u) <= gdz ? 0 : Math.abs(u) >= 0.97 ? Math.sign(u) * 2 : Math.sign(u);
      if (this._gz !== undefined && gz !== this._gz && this.R.id !== -1) {
        if (gz === 0 || (this._gz !== 0 && Math.sign(gz) !== Math.sign(this._gz))) tickBuzz(7);
        else if (Math.abs(gz) === 2) tickBuzz(11);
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
export const buzz = p => {
  if (store.set.vib && navigator.vibrate)
    try {
      navigator.vibrate(p);
    } catch {}
};
let lastTick = 0;
export const tickBuzz = (ms = 8) => {
  if (!store.set.hapticTick || !navigator.vibrate) return;
  const now = performance.now();
  if (now - lastTick < 48) return;
  lastTick = now;
  try {
    navigator.vibrate(ms);
  } catch {}
};
