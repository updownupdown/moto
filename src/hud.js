import { LAUNCH } from './classes.js';
import { store, fmt, gap } from './store.js';
import { score } from './school.js';
import { beside } from './gfx/beside.js';
const CHEVRONS = '<svg viewBox="0 0 27 40"><path d="M4 4l8 16-8 16M15 4l8 16-8 16"/></svg>',
  NONE = [0, 0];
const $ = h => {
  const t = document.createElement('template');
  t.innerHTML = h.trim();
  return t.content.firstChild;
};
export const ICON = {
  cup: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 4h8v5.500a4 4 0 0 1-8 0zM8 5.500H4.500c0 3 1.200 4.700 3.700 5M16 5.500h3.500c0 3-1.200 4.700-3.700 5M12 13.500V17M8.500 20h7M9.500 17h5v3h-5z"/></svg>',
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.500v13l11-6.500z"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/></svg>',
  ear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.500v5h3.500l5 4V5.500l-5 4zM16 9a4.200 4.200 0 0 1 0 6M18.500 6a8.500 8.500 0 0 1 0 12"/></svg>',
  pause:
    '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6.5" y="5" width="3.6" height="14" rx="1"/><rect x="13.9" y="5" width="3.6" height="14" rx="1"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4.500 12a7.500 7.500 0 1 0 2.400-5.500L4 9.200M4 4.500v4.700h4.700"/></svg>',
  cam: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="3" y="7" width="12.5" height="10" rx="2"/><path d="m15.500 10.500 5-2.700v8.400l-5-2.700"/></svg>',
  full: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
};
// how warm one shoulder of a tyre is, against the least it needs
const shade = (T, lo) => (T < lo - 22 ? 'cold' : T < lo - 9 ? 'cool' : T > 134 ? 'hot' : 'ok');
// move an element, but only when it has somewhere to go: every write makes the browser work out styles again and paint
const move = (e, v) => {
  if (e._m !== v) e.style.transform = e._m = v;
};
const PULL = 74, // pixels from rest to full gas or full brake
  SWAY = 75; // and from upright to full lean
// attributes, like move() below: written only when they change
const put = (e, k, v) => {
  if (e['_' + k] !== v) e.setAttribute(k, (e['_' + k] = v));
};
const fill = (e, v) => put(e, 'stroke-dasharray', `${v < 0.012 ? 0 : v.toFixed(2)} 2`),
  shift = (e, x, y) => put(e, 'transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
export class Hud {
  constructor(el, on) {
    this.el = el;
    // The gauges are straight and stand clear of the hands: gas and brake inwards of the right thumb, lean above the speed. Lengths go from 0 to 1
    el.innerHTML = `<div class="edge"></div><div class="tc"><div class="row num"><div class="lapn"></div><div class="pos"></div><div class="lt"></div><div class="best"></div></div><div class="sub num"><div class="dl"></div><div class="gv"></div></div></div>
<div class="bc"><div class="gr num"></div><div class="sp num"><span></span><small></small></div><div class="rev"><i></i></div><div class="tow">Slipstream</div><div class="tyres"><i><b></b></i><i><b></b></i></div></div>
<div class="pad st"><div class="kn"></div></div><div class="pad gb"><div class="kn"></div></div>
<div class="gau st"><svg width="170" height="24" viewBox="-85 -12 170 24"><path class="case" d="M-${SWAY} 0H${SWAY}"/><path class="tr" d="M-${SWAY} 0H${SWAY}"/><path class="v" pathLength="1" d="M0 0H-${SWAY}"/><path class="v" pathLength="1" d="M0 0H${SWAY}"/><path class="mid" d="M0 -3V3"/><path class="tick" d="M0 -10V-5"/><path class="now" d="M0 -6V6"/></svg></div>
<div class="gau gb"><svg width="40" height="180" viewBox="-20 -90 40 180"><path class="tr" d="M0 -${PULL}V${PULL}"/><path class="zone" d="M0 0"/><path class="a g" pathLength="1" d="M0 0V-${PULL}"/><path class="v g" pathLength="1" d="M0 0V-${PULL}"/><path class="a k" pathLength="1" d="M0 0V${PULL}"/><path class="v k" pathLength="1" d="M0 0V${PULL}"/><path class="mid" d="M-7 0H7"/><path class="lim g" d="M-10 0H10"/><path class="lim k" d="M-10 0H10"/></svg></div>
<div class="phone"><i></i></div><div class="fps num"></div><div class="lights off"><i></i><i></i><i></i><i></i><i></i></div><div class="side l">${CHEVRONS}</div><div class="side r">${CHEVRONS}</div><div class="note"></div>
<div class="coach off"><div><svg viewBox="0 0 92 40" fill="none" stroke="#f3f1ec" stroke-width="2.500" stroke-linecap="round" stroke-linejoin="round"><circle cx="46" cy="20" r="11"/><path d="M27 20H7m6-6-6 6 6 6M65 20h20m-6-6 6 6-6 6"/></svg><span></span></div><div><svg viewBox="0 0 92 92" fill="none" stroke="#f3f1ec" stroke-width="2.500" stroke-linecap="round" stroke-linejoin="round" style="width:70px"><circle cx="46" cy="46" r="11"/><path d="M46 27V7m-6 6 6-6 6 6M46 65v20m-6-6 6 6 6-6"/></svg><span></span></div></div><div class="fade"></div>`;
    this.pauseB = $(`<button id="pauseb" class="ic" aria-label="Pause">${ICON.pause}</button>`);
    this.camB = $(`<button id="camb" class="ic" aria-label="Change camera">${ICON.cam}</button>`);
    this.earB = $(`<button id="earb" class="ic" aria-label="Change engine sound" hidden>${ICON.ear}</button>`);
    this.shifters = $(
      '<div class="shifters"><button aria-label="Shift up">+</button><button aria-label="Shift down">−</button></div>',
    );
    this.backB = $(`<button id="backb" aria-label="Rewind" hidden>${ICON.back}<span>Rewind</span><small></small></button>`);
    this.backB.addEventListener('pointerdown', e => {
      e.preventDefault();
      on.back();
    });
    el.append(this.pauseB, this.camB, this.earB, this.shifters, this.backB);
    [1, -1].forEach((d, i) =>
      this.shifters.children[i].addEventListener('pointerdown', e => {
        e.preventDefault();
        on.shift(d);
      }),
    );
    this.pauseB.onclick = on.pause;
    this.camB.onclick = on.cam;
    this.earB.onclick = on.ear;
    const q = s => el.querySelector(s);
    Object.assign(this, {
      pos: q('.pos'),
      lapn: q('.lapn'),
      gv: q('.gv'),
      lt: q('.lt'),
      dl: q('.dl'),
      rev: q('.rev'),
      revI: q('.rev i'),
      gr: q('.gr'),
      sp: q('.sp span'),
      unit: q('.sp small'),
      best: q('.best'),
      tow: q('.tow'),
      ty: q('.tyres'),
      tyB: [...el.querySelectorAll('.tyres b')],
      fps: q('.fps'),
      lights: q('.lights'),
      note: q('.note'),
      sL: q('.side.l'),
      sR: q('.side.r'),
      coach: q('.coach'),
      phone: q('.phone'),
      fade: q('.fade'),
      st: q('.pad.st'),
      gb: q('.pad.gb'),
      stB: q('.gau.st'),
      gbB: q('.gau.gb'),
      asked: [q('.gau.gb .a.k'), q('.gau.gb .a.g')],
      given: [q('.gau.gb .v.k'), q('.gau.gb .v.g')],
      limB: q('.gau.gb .lim.k'),
      limG: q('.gau.gb .lim.g'),
      band: q('.gau.gb .zone'),
      leanV: [...el.querySelectorAll('.gau.st .v')],
      leanQ: q('.gau.st .tick'),
      leanD: q('.gau.st .now'),
    });
    this.t = {};
    this.dlT = 0;
    this.mail = []; // messages that wait for a straight
    this.gone = 0;
    this.last = 0;
  }
  gapLine(h) {
    if (this.dl._h !== h || !this.dl.firstChild) this.dl.innerHTML = this.dl._h = h;
  }
  txt(k, v) {
    if (this.t[k] !== v) {
      this.t[k] = v;
      this[k].textContent = v;
    }
  }
  html(k, v) {
    if (this.t[k] !== v) {
      this.t[k] = v;
      this[k].innerHTML = v;
    }
  }
  // Shifting by hand takes two buttons, and a bar that says when. The automatic box needs neither
  gears(manual) {
    this.shifters.hidden = this.rev.hidden = !manual;
  }
  show(v) {
    this.el.hidden = !v;
  }
  begin(race, input) {
    this.race = race;
    this.t = {};
    this.ty.hidden = race.level === 'rookie';
    this.ty.dataset.t = race.dot(race.me) || '';
    this.place(input);
    this.el.classList.toggle('bare', !store.set.gauge);
    this.gears(store.set.gears === 'manual');
    this.unit.textContent = store.set.units === 'mph' ? 'mph' : 'km/h';
    this.shifters.classList.toggle('l', !store.set.swap);
    // a race needs your place and the gap to the next bike; riding alone, the clock
    this.el.classList.toggle('duel', race.mode === 'race');
    this.dl.textContent = '';
    this.dlT = 0;
    const first = !store.seen.coach;
    this.coach.classList.toggle('off', !first);
    this.el.classList.toggle('teach', first);
    {
      const [a, b] = this.coach.querySelectorAll('span');
      a.textContent = store.set.lean ? 'Turn the phone to lean into corners' : 'Slide your left thumb to lean into corners';
      b.textContent = store.set.pitch
        ? 'Tip the top of the phone away for gas, towards you to brake'
        : 'Slide your right thumb up for gas, down to brake';
    }
    this.coachT = first ? 9 : 0;
    this.offer(0);
    this.setLights(race.mode === 'race' && !race.intro ? 0 : -1);
    this.say('', '');
    const z = LAUNCH[race.spec.id] || LAUNCH[1000];
    this.zone = race.mode === 'race' && race.level !== 'rookie' ? z : null;
    put(this.band, 'd', `M0 ${-z.from * PULL}V${-z.to * PULL}`);
  }
  // gas and brake stand beside the thumb that works them, towards the middle of the screen, a good way off from where the hand lies
  place(input) {
    {
      const { x0, y0 } = input.rest(0);
      move(this.phone, `translate(${Math.max(8, x0 - 50)}px,${y0 - 34}px)`);
    }
    const { x0, y0 } = input.rest(1),
      { b } = input.inset;
    this.gx = x0 + (store.set.swap ? 1 : -1) * 122;
    this.gy = Math.min(y0, input.h - b - PULL - 14);
  }
  // What the thumbs ask for, and what the bike makes of it. Green is gas, red is brake, amber is grip running out, and blue is
  // help: electronics holding gas or brake back, or a hand on the steering.
  controls(dt, race, input, b) {
    const o = input.o || {},
      go = race.phase !== 'grid',
      down = !!b.crashed,
      k = Math.min(1, dt * 18),
      s = this.sm || (this.sm = [0, 0, 0, 0]);
    // on the grid, the span of gas that gets this bike away best
    const zone = !this.zone || go ? '' : o.thr >= this.zone.from && o.thr <= this.zone.to ? 'in' : 'on';
    if (zone !== this.t.zone) {
      this.t.zone = zone;
      this.el.dataset.zone = zone;
    }
    const ask = [o.brk || 0, o.thr || 0],
      give = down
        ? [0, 0]
        : [
            go ? (b.brk * (1 - 0.95 * (b.eases || 0))) / (b.a.deep || 1) : ask[0],
            b.brk > 0.05 ? 0 : b.thr * (1 - (go ? b.tcCut || 0 : 0)),
          ];
    // The most brake the front tyre can use this moment. It climbs as the weight arrives on it, so the thumb can follow it down.
    {
      const on = go && !down && b.a.deep && b.brk > 0.03 && b.vx > 7;
      this.bk = on ? (this.bk || 0.6) + (Math.min(1, b.best / b.a.deep) - (this.bk || 0.6)) * Math.min(1, dt * 14) : 0.6;
      const w = on ? (b.snatch > 0.12 ? 'over' : 'on') : '';
      if (w !== this.t.bw) {
        this.t.bw = w;
        this.el.dataset.brake = w;
      }
      if (on) shift(this.limB, 0, this.bk * PULL);
    }
    // and the most gas the rear can use: little while leaned over, more as the bike stands up
    {
      const on = go && !down && b.a.deep && b.brk < 0.03 && b.vx > 7 && b.gasMax < 0.97 && (o.thr || 0) > 0.03;
      this.gk0 = on ? (this.gk0 || b.gasMax) + (b.gasMax - (this.gk0 || b.gasMax)) * Math.min(1, dt * 14) : 0;
      const w = on ? (b.greed > 0.15 ? 'over' : 'on') : '';
      if (w !== this.t.gw) {
        this.t.gw = w;
        this.el.dataset.gas = w;
      }
      if (on) shift(this.limG, 0, -this.gk0 * PULL);
    }
    for (let i = 0; i < 2; i++) {
      s[i] += (give[i] - s[i]) * k;
      const held = ask[i] - s[i] > 0.14 && !down ? 1 : s[i] - ask[i] > 0.14 && race.helping && !i ? 1 : 0;
      fill(this.asked[i], ask[i]);
      fill(this.given[i], s[i]);
      if (this.t['hd' + i] !== held) {
        this.t['hd' + i] = held;
        this.gbB.classList.toggle(i ? 'heldg' : 'heldk', !!held);
      }
    }
    // how far the bike leans, and a mark at the lean the thumb asks for
    const lm = 1.12,
      of = v => Math.max(-1, Math.min(1, v / lm)),
      lean = of(b.phi);
    fill(this.leanV[0], -lean);
    fill(this.leanV[1], lean);
    shift(this.leanD, lean * SWAY, 0);
    shift(this.leanQ, of(b.phiT) * SWAY, 0);
    const nudge = !down && go && (b.nudge || 0) > 0.12;
    if (nudge !== this.t.ng) {
      this.t.ng = nudge;
      this.stB.classList.toggle('held', nudge);
    }
  }
  setLights(n) {
    this.lights.classList.toggle('off', n < 0);
    [...this.lights.children].forEach((e, i) => e.classList.toggle('on', i < n));
  }
  // Messages show one at a time, above the road and never on it. What a rider has to know now goes first; what is only nice to hear waits its
  // turn for a straight, and is forgotten if none comes.
  flag(text, good) {
    this.say('', text, 2.8, true, good);
  }
  say(a, b = '', t = 2, calm = false, good = false) {
    if (!a && !b) {
      this.mail = [];
      this.told = null;
      this.note.classList.remove('on');
      this.el.classList.remove('told');
      return;
    }
    const m = { a, b, t, good, till: performance.now() + 15000 };
    if (calm) this.mail = [...this.mail.slice(-3), m];
    else this.tell(m);
  }
  tell(m) {
    this.told = m;
    m.at = performance.now();
    this.note.innerHTML = (m.a ? `<b>${m.a}</b>` : '') + (m.b ? `<small>${m.b}</small>` : '');
    this.note.classList.toggle('good2', !!m.good);
    this.note.classList.add('on');
    this.el.classList.add('told');
  }
  // is there time to read? Standing still, or with the gas open and no corner for the next three seconds
  easy(race, b) {
    if (race.phase !== 'go' || race.me.done || b.crashed) return true;
    if (b.brk > 0.05 || Math.abs(b.phi) > 0.3) return false;
    for (const t of [1, 2, 3]) if (race.track.lerp(race.refLap, b.p.s + b.vx * t) < b.vx * 0.94) return false;
    return true;
  }
  post(dt, race, b) {
    // big and in the middle only when there is no road to look at. A tip from before a fall has nothing left to say
    const still = !!race.me.done || !!b.crashed;
    if (still !== this.t.still) {
      this.el.classList.toggle('still', (this.t.still = still));
      if (still && this.told && performance.now() - this.told.at > 400) {
        this.told.t = 0;
        this.note.innerHTML = '';
      }
    }
    if (this.told) {
      if ((this.told.t -= dt) > 0) return;
      this.told = null;
      this.gone = 0.35;
      this.note.classList.remove('on');
      this.el.classList.remove('told');
      return;
    }
    if ((this.gone -= dt) > 0 || !this.mail.length || !this.easy(race, b)) return;
    const now = performance.now();
    this.mail = this.mail.filter(m => m.till > now);
    if (this.mail.length) this.tell(this.mail.shift());
  }
  // show the rewind button with the number left, or hide it with 0. On a free ride a small one stays in the corner
  offer(n, stay = false) {
    const k = `${n}${stay}`;
    if (this.offered === k) return;
    this.offered = k;
    this.backB.hidden = !n && !stay;
    this.backB.classList.toggle('mini', !n);
    this.backB.lastChild.textContent = n && n < 99 ? `${n} left` : '';
  }
  delta(d, pre = '') {
    this.dl._h = '';
    this.dl.innerHTML = `<span class="soft">${pre}</span> ${d == null ? '' : `<span class="${d <= 0 ? 'good' : 'bad'}">${gap(d)}</span>`}`;
    this.dlT = 3.2;
  }
  update(dt, race, input) {
    // Thirty times a second is all a gauge needs, and on a phone each change costs a layout and a paint of its own
    this.fn = (this.fn || 0) + 1;
    this.due = (this.due || 0) + dt;
    if (dt && this.due < 0.031) return;
    dt = this.due;
    this.due = 0;
    const m = race.me,
      b = m.b,
      mph = store.set.units === 'mph';
    const rpm = (b.rpm * 18000) / race.spec.redline;
    if (!this.rev.hidden) move(this.revI, `scaleX(${Math.max(0.02, Math.min(1, (rpm - 3000) / 15000)).toFixed(2)})`);
    const hi = rpm > 16700 ? 'now' : rpm > 14800 ? 'soon' : ''; // time to shift
    if (hi !== this.t.hi) {
      this.t.hi = hi;
      this.rev.dataset.shift = hi;
    }
    this.controls(dt, race, input, b);
    const lc = b.usedF > 0.85 || b.usedR > 0.9 ? '#f4b740' : '#f3f1ec';
    if (lc !== this.t.lc) {
      this.t.lc = lc;
      this.stB.style.setProperty('--now', lc);
    }
    if (race.phase === 'grid' && race.intro && !this.t.lit && race.count > race.intro + 1.1) {
      this.t.lit = 1;
      this.setLights(race.lights);
    }
    // a knob goes where its thumb is, and waits near the corner when there is none
    const pad = (el, p, rest, knob, kx, ky) => {
      const q = p || rest,
        on = p ? (knob ? 'on' : 'on tilt') : `on rest${knob ? '' : ' tilt'}`;
      if (on !== el._on) {
        el.classList.remove('on', 'rest', 'tilt');
        el.classList.add(...(el._on = on).split(' '));
      }
      move(el, `translate(${q.x0}px,${q.y0}px)`);
      move(el.lastChild, `translate(${kx.toFixed(1)}px,${ky.toFixed(1)}px)`);
    };
    const o = input.o || {},
      tr = input.travel,
      cl = (v, l) => Math.max(-l, Math.min(l, v));
    pad(this.st, input.L, input.rest(0), !!input.L, input.L ? cl(input.L.x - input.L.x0, tr.x) : 0, 0);
    pad(
      this.gb,
      input.R,
      input.slot,
      !!input.R || (store.set.slider && !store.set.pitch),
      0,
      input.R ? cl(input.R.y - input.R.y0, tr.y) : 0,
    );
    // a demonstration of tilting: a small phone, held the way yours would be
    {
      const p = input.pose,
        on = !!p;
      if (on !== this.t.pose) {
        this.t.pose = on;
        this.phone.classList.toggle('on', on);
      }
      if (on) {
        const D = 57.3 * 1.35; // a little more than life, to be seen from the corner of an eye
        move(
          this.phone.firstChild,
          `perspective(260px) rotateX(${(20 + p.lay * D * 1.4).toFixed(1)}deg) rotateZ(${(p.roll * D).toFixed(1)}deg)`,
        );
      }
    }
    // tilting, there is no thumb to feel the middle with: the notch lights up while the phone asks for neither gas nor brake
    const idle = input.tipping && !(o.thr || o.brk);
    if (idle !== this.t.idle) {
      this.t.idle = idle;
      this.gbB.classList.toggle('idle', idle);
    }
    // a thumb that lands close to the gas gauge pushes it further in
    {
      const d = store.set.swap ? 1 : -1,
        x = input.R && (input.R.x0 - this.gx) * -d < 100 ? input.R.x0 + d * 122 : this.gx;
      this.gxs = this.gxs === undefined || Math.abs(x - this.gxs) < 1 ? x : this.gxs + (x - this.gxs) * Math.min(1, dt * 12);
      move(this.gbB, `translate(${this.gxs.toFixed(1)}px,${this.gy}px)`);
    }
    // each thumb is told about its own tyre: the front answers to steering, the rear to gas and brake
    const grip = (el, k, u, a, z) => {
      const g = b.crashed || b.vx < 8 ? 0 : u > z ? 2 : u > a ? 1 : 0;
      if (g !== this.t[k]) {
        this.t[k] = g;
        el.classList.toggle('near', g === 1);
        el.classList.toggle('over', g === 2);
      }
    };
    grip(this.st, 'gF', b.usedF, 0.9, 1.08);
    // under braking the right thumb hears about the brake instead
    grip(this.gb, 'gR', b.brk < 0.05 ? b.usedR : b.snatch > 0.12 ? 2 : b.brk > b.best * 0.94 ? 1.1 : 0, 1.0, 1.3);
    this.post(dt, race, b);
    if (this.dlT > 0 && (this.dlT -= dt) <= 0) this.dl.textContent = '';
    if (this.coachT > 0 && race.phase !== 'grid') {
      this.coachT -= dt;
      if (this.coachT <= 0) {
        this.coach.classList.add('off');
        this.el.classList.remove('teach');
        store.seen.coach = 1;
      }
    }
    this.last += dt;
    const now = performance.now() / 1000;
    this.ft = now - (this.f0 ??= now);
    if (this.ft > 0.5) {
      if (store.set.fps) {
        const m = this.q?.meter,
          ms = v => v.toFixed(1);
        this.txt(
          'fps',
          `${Math.round(this.fn / this.ft)} fps, ${Math.round(this.q?.dpr * 100) / 100}x${m?.gpu ? `, graphics ${ms(m.gpu)} ms` : ''}${m?.cpu ? `, processor ${ms(m.cpu)} ms` : ''}`,
        );
      } else this.txt('fps', '');
      this.fn = 0;
      this.f0 = now;
    }
    if (this.last < 0.06) return;
    this.last = 0;
    this.by ||= [0, 0];
    // from the saddle the chevrons on the road are out of sight, so they show at the edge of the screen
    const by = store.set.cam < 2 ? NONE : beside(race, this.by);
    [this.sL, this.sR].forEach((el, i) => {
      const k = Math.round(by[i] * 10) / 10;
      if (k !== el._k) el.style.opacity = el._k = k;
    });
    {
      const c = store.set.cam === 2 && !b.crashed;
      if (c !== this.t.cp) {
        this.t.cp = c;
        this.el.classList.toggle('cockpit', c);
      }
    }
    this.txt('sp', String(Math.round(b.vx * (mph ? 2.23694 : 3.6))));
    this.txt('gr', race.phase === 'grid' ? 'N' : String(b.gear));
    {
      const y = b.ty;
      if (y && !this.ty.hidden)
        for (let i = 0; i < 2; i++) {
          const T = i ? y.tr : y.tf,
            w = i ? y.wr : y.wf,
            d = i ? y.dr : y.df,
            k = `${shade(T - d, y.lo)} ${shade(T + d, y.lo)} ${Math.round((1 - w) * 20)}`;
          if (this.t['ty' + i] !== k) {
            this.t['ty' + i] = k;
            const e = this.tyB[i];
            const [a, c] = k.split(' ');
            e.className = `l${a} r${c}`; // left half and right half of the tyre
            this.t['tq' + i] = a !== 'ok' || c !== 'ok' || w > 0.5;
            e.style.height = `${Math.round((1 - w * 0.9) * 20) * 5}%`;
            this.ty.classList.toggle('quiet', !this.t.tq0 && !this.t.tq1); // seen only when there is something to say
          }
        }
    }
    const tw = b.drag < 0.84 && b.vx > 38 && b.thr > 0.5;
    if (tw !== this.t.tw) {
      this.t.tw = tw;
      this.tow.classList.toggle('on', tw);
    }
    const lap = Math.max(1, m.lap);
    this.html(
      'lapn',
      race.mode === 'race'
        ? `${Math.min(lap, race.laps)}/${race.laps} <small>laps</small>`
        : race.stretch
          ? ''
          : `<small>Lap</small> ${lap}`,
    );
    const st = race.stretch;
    this.txt(
      'lt',
      st?.marks !== undefined
        ? st.t === null
          ? ''
          : score(race.dare, st.x, mph)
        : st
          ? (st.t || 0).toFixed(1)
          : m.lap < 1
            ? '0:00.0'
            : fmt(race.t - m.lapStart, 1),
    );
    if (race.mode === 'race') {
      const o = race.order,
        P = m.pos;
      if (this.t.P !== P) {
        const was = this.t.P;
        this.t.P = P;
        if (was && race.phase !== 'grid') {
          this.pos.classList.remove('up', 'down');
          void this.pos.offsetWidth;
          this.pos.classList.add(P < was ? 'up' : 'down');
        }
        this.pos.innerHTML = `${P}<sup>/${o.length}</sup>`;
      }
      // the bike that matters now: the one ahead when it is within reach, or the one closing in from behind
      const ah = o[P - 2],
        bh = o[P],
        go = race.phase !== 'grid' && !m.done,
        T = ah && !ah.done ? (ah.prog - m.prog) / Math.max(12, b.vx) : 99,
        U = bh ? (m.prog - bh.prog) / Math.max(12, bh.b.vx) : 99;
      this.txt(
        'gv',
        !go || Math.min(T, U) > 9.9 ? '' : T < 3 || T < U ? `+${Math.max(0, T).toFixed(1)}` : `-${Math.max(0, U).toFixed(1)}`,
      );
    } else if (st) {
      const G = st.done ? null : st.gap(),
        b = store.dares[`${race.dare.id}.${race.level}`];
      this.gapLine(
        G == null || Math.abs(G) > 20
          ? st.marks && !st.done
            ? `<span class="soft">Gold</span> <span class="num">${score(race.dare, st.marks[2], mph)}</span>`
            : ''
          : `<span class="soft">Gold</span> <span class="num ${G <= 0 ? 'good' : 'bad'}">${gap(G)}</span>`,
      );
      this.html('best', b ? `<small>Best</small> ${score(race.dare, b.x, store.set.units === 'mph')}` : '');
    } else {
      const G = this.q?.ghostGap?.(race);
      if (G != null && this.dlT <= 0.01) {
        const w = Math.abs(G) < 9.95 ? gap(G) : '';
        this.gapLine(`<span class="num ${G <= 0 ? 'good' : 'bad'}">${w}</span>`);
      }
      const best = store.best[race.key()];
      this.html('best', best ? `<small>Best</small> ${fmt(best.t, 2)}` : '');
    }
  }
}
