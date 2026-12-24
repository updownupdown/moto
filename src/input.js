// Two thumbs: left slides sideways to lean, right slides up for gas and down for brake. The neutral point is wherever the thumb
// lands (or fixed near the corner, if chosen in Settings), and it follows a thumb that runs past the end of travel, so changing your mind is always immediate.
import { store } from './store.js';
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
// from the side and the bottom of the screen to a thumb at rest
const HOLD = { low: [92, 112], mid: [98, 146], high: [104, 181] };
// How the phone is held, from the angles it reports and the way its screen is turned, in radians. `roll`: how far its right side hangs lower than
// its left. `lay`: how far its top is tipped away, from 0 upright to a quarter turn lying flat. Turning the phone to steer hardly moves `lay`,
// whether it is turned like a wheel or tipped like a bike, because the sideways part of gravity counts for about a third.
export const held = (beta, gamma, angle) => {
  const k = Math.PI / 180,
    x = Math.cos(beta * k) * Math.sin(gamma * k),
    y = -Math.sin(beta * k),
    out = Math.cos(beta * k) * Math.cos(gamma * k), // gravity into the back of the phone
    q = angle * k,
    right = x * Math.cos(q) - y * Math.sin(q),
    down = -y * Math.cos(q) - x * Math.sin(q),
    flat = Math.sqrt(down * down + 0.35 * right * right);
  return {
    roll: Math.asin(clamp(right / Math.max(0.6, Math.hypot(right, down)), -1, 1)),
    lay: Math.atan2(out, down < 0 ? -flat : flat),
  };
};
const part = a => Math.atan2(Math.sin(a), Math.cos(a)); // the short way round
// how a touch presses, as far as the phone says: the size of the contact in pixels, and a force from 0 to 1
export const touchOf = e => ({ size: ((e.width || 0) + (e.height || 0)) / 2, force: e.pressure || 0 });
export class Input {
  constructor(el) {
    this.el = el;
    this.L = null;
    this.R = null;
    this.steer = 0;
    this.thr = 0;
    this.brk = 0;
    this.key = {};
    this.shift = 0;
    this.on = false;
    this.used = 'touch';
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
      if (!e.repeat) {
        this.key[e.code] = 1;
        if (e.code === 'KeyE' || e.code === 'ShiftLeft') this.shift = 1;
        if (e.code === 'KeyQ' || e.code === 'ControlLeft') this.shift = -1;
      }
      if (this.on && /Arrow|Space/.test(e.code)) e.preventDefault();
    });
    addEventListener('keyup', e => {
      this.key[e.code] = 0;
    });
    // tilting the phone, whichever way round it is held
    this.roll = this.lay = null;
    this.flat = 0; // the lay that means neither gas nor brake
    this.settle = 0;
    addEventListener('deviceorientation', e => {
      if (!(store.set.lean || store.set.pitch) || e.beta == null) return;
      const h = held(e.beta, e.gamma, screen.orientation?.angle ?? 90);
      this.roll = this.roll === null ? h.roll : this.roll + (h.roll - this.roll) * 0.5;
      this.lay = this.lay === null ? h.lay : this.lay + part(h.lay - this.lay) * 0.5;
    });
    addEventListener('blur', () => {
      this.key = {};
      this.L = this.R = null;
    });
  }
  // take the way the phone is held over the next moments as the middle between gas and brake
  level(t = 0.7) {
    this.settle = Math.max(this.settle, t);
  }
  // how far each thumb slides from its neutral point to everything there is
  get travel() {
    return { x: 66 / store.set.sens, y: store.set.slider ? 74 : 66 / Math.sqrt(store.set.sens) };
  }
  // Where a thumb rests, close to the corner: `side` is 0 for steering, 1 for gas and brake. Full brake still has to fit under it, clear of the
  // strip along the edge that belongs to the phone
  rest(side) {
    const [dx, dy] = HOLD[store.set.reach] || HOLD.low,
      { l, r, b } = this.inset,
      y0 = Math.round(innerHeight - b - dy);
    return !side !== store.set.swap ? { x0: l + dx, y0 } : { x0: innerWidth - r - dx, y0 };
  }
  // the fixed slider for gas and brake: always in the same place, so the thumb learns it like a real grip
  get slot() {
    return { ...this.rest(1), fixed: 1 };
  }
  // a demonstration: the thumbs on screen follow the controls given
  play(o) {
    const t = this.travel,
      a = this.rest(0),
      { x0, y0 } = this.slot;
    this.L = { id: -1, ...a, x: a.x0 + o.steer * t.x, y: a.y0 };
    this.R = { id: -1, x0, y0, fixed: 1, x: 0, y: y0 + (o.brk - o.thr) * t.y };
    this.o = o;
    return o;
  }
  down(e) {
    if (!this.on) return;
    e.preventDefault();
    if (this.tap) return this.tap();
    this.used = e.pointerType === 'mouse' ? 'mouse' : 'touch';
    const left = e.clientX < innerWidth / 2 !== store.set.swap,
      p = {
        id: e.pointerId,
        x0: e.clientX,
        y0: e.clientY,
        x: e.clientX,
        y: e.clientY,
        sx: e.clientX,
        sy: e.clientY,
        at: touchOf(e),
      };
    try {
      this.el.setPointerCapture(e.pointerId);
    } catch {}
    const t = this.travel,
      { l, r, b } = this.inset;
    // A thumb that lands close to an edge has less room to slide, so there it takes less of a slide to get everything. Steering stays the
    // same both ways.
    if (left) {
      p.tx = clamp(Math.min(e.clientX - l, innerWidth - r - e.clientX) - 10, 36, t.x);
      this.L = p;
    } else {
      p.dn = clamp(innerHeight - b - 12 - e.clientY, 34, t.y);
      this.R = store.set.slider ? Object.assign(p, this.slot, { dn: t.y }) : p;
    }
  }
  move(e) {
    const p = this.L?.id === e.pointerId ? this.L : this.R?.id === e.pointerId ? this.R : null;
    if (!p) return;
    e.preventDefault();
    p.x = e.clientX;
    // fine trim: the further the thumb is out to the side of where it landed, the less a slide up or down does
    if (p === this.R && store.set.touch === 'trim')
      p.y += (e.clientY - p.sy) / (1 + Math.max(0, Math.abs(e.clientX - p.sx) - 22) / 28);
    else p.y = e.clientY;
    p.sy = e.clientY;
    p.at = touchOf(e);
    const t = this.travel;
    if (p === this.L) {
      if (p.x - p.x0 > p.tx) p.x0 = p.x - p.tx;
      if (p.x0 - p.x > p.tx) p.x0 = p.x + p.tx;
    } else if (!p.fixed) {
      if (p.y - p.y0 > p.dn) p.y0 = p.y - p.dn;
      if (p.y0 - p.y > t.y) p.y0 = p.y + t.y;
    }
  }
  up(e) {
    if (this.L?.id === e.pointerId) this.L = null;
    if (this.R?.id === e.pointerId) this.R = null;
  }
  // how hard the thumb presses, from 0 for its lightest to 1 for its firmest, once the readout in Settings has measured both
  press(p) {
    const c = store.press;
    if (!c || !p?.at) return 0;
    const u = clamp((p.at[c.src] - c.lo) / (c.hi - c.lo), 0, 1);
    p.pr = (p.pr ?? 0) + (u - (p.pr ?? 0)) * 0.35;
    return p.pr < 0.12 ? 0 : (p.pr - 0.12) / 0.88;
  }
  read(dt) {
    const t = this.travel,
      k = this.key;
    let s = 0,
      th = 0,
      br = 0;
    if (this.L) {
      const u = clamp((this.L.x - this.L.x0) / (this.L.tx || t.x), -1, 1),
        a = Math.abs(u),
        z = 0.04;
      s = a < z ? 0 : Math.sign(u) * Math.pow((a - z) / (1 - z), 1.3);
    }
    if (this.R) {
      const q = this.R.y0 - this.R.y,
        u = clamp(q / (q < 0 ? this.R.dn || t.y : t.y), -1, 1);
      const soft = store.set.touch === 'soft',
        more = store.set.touch === 'press' ? 0.5 * this.press(this.R) : 0;
      if (u > 0.08) th = Math.min(1, Math.pow((u - 0.08) / 0.92, soft ? 1.9 : 1.12) + more);
      else if (u < -0.08) br = Math.min(1, Math.pow((-u - 0.08) / 0.92, soft ? 1.7 : 1.15) + more);
    } else if (store.set.pitch && this.lay !== null) {
      // The top of the phone away from you is gas, towards you is brake: all of it at 17 degrees, with 2.5 in the middle that do nothing. A thumb
      // on that side still wins
      if (this.settle > 0) {
        this.settle -= dt;
        this.flat = this.lay;
      }
      const a = part(this.lay - this.flat) * store.set.tsens,
        u = clamp((Math.abs(a) - 0.044) / 0.253, 0, 1);
      if (a > 0) th = Math.pow(u, 1.25);
      else br = Math.pow(u, 1.25);
    }
    const kx = (k.ArrowRight || k.KeyD ? 1 : 0) - (k.ArrowLeft || k.KeyA ? 1 : 0);
    this.ks = (this.ks || 0) + clamp(kx * 0.92 - (this.ks || 0), -4.2 * dt, 4.2 * dt);
    if (Math.abs(this.ks) > 0.001 && !this.L) s = this.ks;
    else if (store.set.lean && this.roll !== null && !this.L) {
      // full lean at 28 degrees; a thumb on the steering side still wins
      const u = clamp((this.roll * store.set.tsens) / 0.49, -1, 1),
        a = Math.abs(u);
      s = a < 0.035 ? 0 : Math.sign(u) * Math.pow((a - 0.035) / 0.965, 1.15);
    }
    // a key is all or nothing, so the race turns it into the most the tyres can use
    const ku = k.ArrowUp || k.KeyW,
      kd = k.ArrowDown || k.KeyS || k.Space;
    if (ku) th = 1;
    if (kd) br = 1;
    const g = navigator.getGamepads ? [...navigator.getGamepads()].find(p => p && p.connected) : null;
    if (g) {
      const x = g.axes[0] || 0;
      if (Math.abs(x) > 0.08) s = Math.sign(x) * Math.pow((Math.abs(x) - 0.08) / 0.92, 1.4);
      const a = g.buttons[7]?.value || 0,
        b = g.buttons[6]?.value || 0;
      if (a > 0.03) th = a;
      if (b > 0.03) br = b;
      const up = g.buttons[5]?.pressed,
        dn = g.buttons[4]?.pressed;
      if (up && !this.gu) this.shift = 1;
      if (dn && !this.gd) this.shift = -1;
      this.gu = up;
      this.gd = dn;
    }
    this.steer = s;
    this.thr = th;
    this.brk = br;
    const o = this.o || (this.o = {});
    o.steer = s;
    o.thr = th;
    o.brk = br;
    o.keyed = !!(ku || kd);
    o.shift = this.shift;
    this.shift = 0;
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
