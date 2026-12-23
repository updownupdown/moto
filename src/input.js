// Two thumbs: left slides sideways to lean, right slides up for gas and down for brake. The neutral point is wherever the thumb
// lands (or fixed, if chosen in Settings), and it follows a thumb that runs past the end of travel, so changing your mind is always immediate.
import { store } from './store.js';
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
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
    // tilting the phone: how far its right side hangs lower than its left, whichever way round it is held
    this.roll = null;
    addEventListener('deviceorientation', e => {
      if (!store.set.lean || e.beta == null) return;
      // gravity along the two edges of the phone, turned to the way the screen is held
      const k = Math.PI / 180,
        x = Math.cos(e.beta * k) * Math.sin(e.gamma * k),
        y = -Math.sin(e.beta * k),
        q = (screen.orientation?.angle ?? 90) * k,
        right = x * Math.cos(q) - y * Math.sin(q),
        down = -y * Math.cos(q) - x * Math.sin(q),
        r = Math.asin(clamp(right / Math.max(0.6, Math.hypot(right, down)), -1, 1));
      this.roll = this.roll === null ? r : this.roll + (r - this.roll) * 0.5;
    });
    addEventListener('blur', () => {
      this.key = {};
      this.L = this.R = null;
    });
  }
  get travel() {
    return { x: 66 / store.set.sens, y: store.set.slider ? 92 : 66 / Math.sqrt(store.set.sens) };
  }
  // where the lean gauge sits while the phone itself does the steering
  get level() {
    return { x0: innerWidth * (store.set.swap ? 0.83 : 0.17), y0: innerHeight * 0.86 };
  }
  // the fixed slider for gas and brake: always in the same place, so the thumb learns it like a real grip
  get slot() {
    return { x0: store.set.swap ? 104 : innerWidth - 104, y0: Math.round(innerHeight * 0.56), fixed: 1 };
  }
  // a demonstration: the thumbs on screen follow the controls given
  play(o) {
    const t = this.travel,
      x0 = innerWidth * (store.set.swap ? 0.83 : 0.17),
      y = innerHeight * 0.66,
      { y0 } = this.slot;
    this.L = { id: -1, x0, y0: y, x: x0 + o.steer * t.x, y };
    this.R = { id: -1, ...this.slot, x: 0, y: y0 + (o.brk - o.thr) * t.y };
    this.o = o;
    return o;
  }
  down(e) {
    if (!this.on) return;
    e.preventDefault();
    if (this.tap) return this.tap();
    this.used = e.pointerType === 'mouse' ? 'mouse' : 'touch';
    const left = e.clientX < innerWidth / 2 !== store.set.swap,
      p = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY };
    try {
      this.el.setPointerCapture(e.pointerId);
    } catch {}
    if (left) this.L = p;
    else this.R = store.set.slider ? Object.assign(p, this.slot) : p;
  }
  move(e) {
    const p = this.L?.id === e.pointerId ? this.L : this.R?.id === e.pointerId ? this.R : null;
    if (!p) return;
    e.preventDefault();
    p.x = e.clientX;
    p.y = e.clientY;
    const t = this.travel;
    if (p === this.L) {
      if (p.x - p.x0 > t.x) p.x0 = p.x - t.x;
      if (p.x0 - p.x > t.x) p.x0 = p.x + t.x;
    } else if (!p.fixed) {
      if (p.y - p.y0 > t.y) p.y0 = p.y - t.y;
      if (p.y0 - p.y > t.y) p.y0 = p.y + t.y;
    }
  }
  up(e) {
    if (this.L?.id === e.pointerId) this.L = null;
    if (this.R?.id === e.pointerId) this.R = null;
  }
  read(dt) {
    const t = this.travel,
      k = this.key;
    let s = 0,
      th = 0,
      br = 0;
    if (this.L) {
      const u = clamp((this.L.x - this.L.x0) / t.x, -1, 1),
        a = Math.abs(u),
        z = 0.04;
      s = a < z ? 0 : Math.sign(u) * Math.pow((a - z) / (1 - z), 1.3);
    }
    if (this.R) {
      const u = clamp((this.R.y0 - this.R.y) / t.y, -1, 1);
      if (u > 0.08) th = Math.pow((u - 0.08) / 0.92, 1.12);
      else if (u < -0.08) br = Math.pow((-u - 0.08) / 0.92, 1.15);
    }
    const kx = (k.ArrowRight || k.KeyD ? 1 : 0) - (k.ArrowLeft || k.KeyA ? 1 : 0);
    this.ks = (this.ks || 0) + clamp(kx * 0.92 - (this.ks || 0), -4.2 * dt, 4.2 * dt);
    if (Math.abs(this.ks) > 0.001 && !this.L) s = this.ks;
    else if (store.set.lean && this.roll !== null && !this.L) {
      // full lean at 28 degrees; a thumb on the steering side still wins
      const u = clamp((this.roll * store.set.sens) / 0.49, -1, 1),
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
