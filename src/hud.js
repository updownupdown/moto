import { LAUNCH } from './classes.js';
import { store, fmt, gap } from './store.js';
import { score } from './school.js';
import { beside } from './gfx/beside.js';
import { tickBuzz } from './input.js';
// the arrow that floats over the road beside the back wheel, seen from the saddle: the same outline several times, one on top of the other, makes it solid
const CHEVRONS =
    '<b>' +
    '<svg viewBox="-23 -23 46 46"><path d="M-22-19h15L6 0-7 19h-15L-9 0zM-5-19h15L23 0 10 19H-5L8 0z"/></svg>'.repeat(4) +
    '</b>',
  NONE = [0, 0, 0, 0],
  N_LEDS = 12;
const $ = h => {
  const t = document.createElement('template');
  t.innerHTML = h.trim();
  return t.content.firstChild;
};
export const ICON = {
  cup: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 4h8v5.500a4 4 0 0 1-8 0zM8 5.500H4.500c0 3 1.200 4.700 3.700 5M16 5.500h3.500c0 3-1.200 4.700-3.700 5M12 13.500V17M8.500 20h7M9.500 17h5v3h-5z"/></svg>',
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.500v13l11-6.500z"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/></svg>',
  pause:
    '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6.5" y="5" width="3.6" height="14" rx="1"/><rect x="13.9" y="5" width="3.6" height="14" rx="1"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4.500 12a7.500 7.500 0 1 0 2.400-5.500L4 9.200M4 4.500v4.700h4.700"/></svg>',
  retry: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M19.500 12a7.500 7.500 0 1 1-2.400-5.500L20 9.200M20 4.500v4.700h-4.700"/></svg>',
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
  SWAY = 54; // lean bar half-width, styled to match the vertical throttle/brake peripheral gauge
// attributes, like move() below: written only when they change
const put = (e, k, v) => {
  if (e['_' + k] !== v) e.setAttribute(k, (e['_' + k] = v));
};
const fill = (e, v) => put(e, 'stroke-dasharray', `${v < 0.012 ? 0 : v.toFixed(2)} 2`),
  shift = (e, x, y) => put(e, 'transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
export class Hud {
  constructor(el, on) {
    this.el = el;
    // Detached plain translucent black HUD (Option 2 floating pills + Option 4 stacked narrow bottom pod + throttle-matched lean bar)
    el.innerHTML = `<div class="edge"></div>
<div class="tc"><div class="row num"><div class="pos"></div><div class="lapn"></div><div class="lt"></div><div class="gapbox"><span class="dl"></span><span class="gv"></span><span class="best"></span></div></div></div><div class="ldel num"></div>
<div class="bc"><div class="b-main"><div class="rpm"><i></i></div><div class="b-nums"><div class="gr num"></div><div class="sp num"><span></span><small class="unit"></small></div></div></div><div class="tyres"><i><b></b><u></u></i><i><b></b><u></u></i></div><div class="tow">Slipstream</div></div>
<div class="gau st"><svg width="132" height="24" viewBox="-66 -12 132 24"><path class="tr" d="M-${SWAY} 0H${SWAY}"/><path class="a" pathLength="1" d="M0 0H-${SWAY}"/><path class="a" pathLength="1" d="M0 0H${SWAY}"/><path class="v" pathLength="1" d="M0 0H-${SWAY}"/><path class="v" pathLength="1" d="M0 0H${SWAY}"/><path class="mid" d="M0 -7V7"/><path class="now" d="M0 -7.5V7.5"/></svg></div>
<div class="pad st"><div class="rail st-rail"><div class="r-dz"></div><div class="r-fill fl"></div><div class="r-fill fr"></div><i class="r-end e0"></i><i class="r-tk t1"></i><i class="r-tk t2"></i><i class="r-tk t3"></i><i class="r-mid"></i><i class="r-tk t4"></i><i class="r-tk t5"></i><i class="r-tk t6"></i><i class="r-end e1"></i></div><div class="kn"></div></div>
<div class="pad gb"><div class="rail gb-rail"><div class="r-gzone"></div><div class="r-bzone"></div><div class="r-dz"></div><div class="r-fill fg"></div><div class="r-fill fk"></div><i class="r-cap cg"></i><i class="r-tk t1"></i><i class="r-tk t2"></i><i class="r-tk t3"></i><i class="r-mid"></i><i class="r-tk t4"></i><i class="r-tk t5"></i><i class="r-tk t6"></i><i class="r-cap ck"></i></div><div class="kn"></div></div>
<div class="gau gb"><svg width="40" height="180" viewBox="-20 -90 40 180"><path class="tr" d="M0 -${PULL}V${PULL}"/><path class="zone" d="M0 0"/><path class="a g" pathLength="1" d="M0 0V-${PULL}"/><path class="v g" pathLength="1" d="M0 0V-${PULL}"/><path class="a k" pathLength="1" d="M0 0V${PULL}"/><path class="v k" pathLength="1" d="M0 0V${PULL}"/><path class="mid" d="M-7 0H7"/><path class="lim g" d="M-10 0H10"/><path class="lim k" d="M-10 0H10"/></svg></div>
<div class="phone"><i></i></div><div class="fps num"></div><div class="lights off"><i></i><i></i><i></i><i></i><i></i></div><div class="side l">${CHEVRONS}</div><div class="side r">${CHEVRONS}</div><div class="note"></div>
<div class="coach off"><div><svg viewBox="0 0 92 40" fill="none" stroke="#f3f1ec" stroke-width="2.500" stroke-linecap="round" stroke-linejoin="round"><circle cx="46" cy="20" r="11"/><path d="M27 20H7m6-6-6 6 6 6M65 20h20m-6-6 6 6-6 6"/></svg><span></span></div><div><svg viewBox="0 0 92 92" fill="none" stroke="#f3f1ec" stroke-width="2.500" stroke-linecap="round" stroke-linejoin="round" style="width:70px"><circle cx="46" cy="46" r="11"/><path d="M46 27V7m-6 6 6-6 6 6M46 65v20m-6-6 6 6 6-6"/></svg><span></span></div></div><div class="fade"></div>`;
    this.pauseB = $(`<button id="pauseb" class="ic" aria-label="Pause">${ICON.pause}</button>`);
    this.camB = $(`<button id="camb" class="ic" aria-label="Change camera">${ICON.cam}</button>`);
    this.mapB = $(`<button id="mapb" aria-label="Toggle track map"></button>`);
    this.retryB = $(`<button id="retryb" class="ic" aria-label="Restart" hidden>${ICON.retry}</button>`);
    this.backB = $(`<button id="backb" aria-label="Rewind" hidden>${ICON.back}<small class="num"></small></button>`);
    this.backB.addEventListener('pointerdown', e => {
      e.preventDefault();
      on.back();
    });
    const tr = $('<div class="tr-acts"></div>');
    tr.append(this.retryB, this.backB, this.pauseB);
    el.append(this.camB, this.mapB, tr);
    this.pauseB.onclick = on.pause;
    this.camB.onclick = on.cam;
    this.mapB.onclick = on.map;
    this.retryB.onclick = on.retry;
    const q = s => el.querySelector(s);
    Object.assign(this, {
      pos: q('.pos'),
      lapn: q('.lapn'),
      gv: q('.gv'),
      lt: q('.lt'),
      dl: q('.dl'),
      ldel: q('.ldel'),
      gr: q('.gr'),
      sp: q('.sp span'),
      spU: q('.sp .unit'),
      best: q('.best'),
      tow: q('.tow'),
      ty: q('.tyres'),
      tyB: [...el.querySelectorAll('.tyres b')],
      rpm: q('.rpm'),
      rpmBar: q('.rpm i'),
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
      stFillL: q('.st-rail .fl'),
      stFillR: q('.st-rail .fr'),
      gbFillG: q('.gb-rail .fg'),
      gbFillK: q('.gb-rail .fk'),
      gbGzone: q('.gb-rail .r-gzone'),
      stB: q('.gau.st'),
      gbB: q('.gau.gb'),
      asked: [q('.gau.gb .a.k'), q('.gau.gb .a.g')],
      given: [q('.gau.gb .v.k'), q('.gau.gb .v.g')],
      limB: q('.gau.gb .lim.k'),
      limG: q('.gau.gb .lim.g'),
      band: q('.gau.gb .zone'),
      leanA: [...el.querySelectorAll('.gau.st .a')],
      leanV: [...el.querySelectorAll('.gau.st .v')],
      leanD: q('.gau.st .now'),
    });
    this.t = {};
    this.dlT = 0;
    this.mail = []; // messages that wait for a straight
    this.gone = 0;
    this.last = 0;
  }
  syncStyle(input) {
    const rails = store.set.ctrlStyle === 'rails';
    this.el.classList.toggle('rails', rails);
    if (input) {
      const rh = input.railHalf,
        dz = Math.max(0, Math.min(0.18, store.set.deadzone ?? 0.06)),
        gdz = Math.max(0.02, dz * 1.15);
      this.el.style.setProperty('--rx', `${rh.x}px`);
      this.el.style.setProperty('--ry', `${rh.y}px`);
      this.el.style.setProperty('--dz', `${(dz * 100).toFixed(1)}%`);
      this.el.style.setProperty('--gdz', `${(gdz * 100).toFixed(1)}%`);
    }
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
  show(v) {
    this.el.hidden = !v;
  }
  begin(race, input, canRetry = false) {
    this.race = race;
    this.t = {};
    this.ty.hidden = race.level === 'rookie';
    this.retryB.hidden = !canRetry;
    this.syncStyle(input);
    this.place(input);
    this.el.classList.toggle('bare', !store.set.gauge);
    // a race needs your place and the gap to the next bike; riding alone, the clock
    this.el.classList.toggle('duel', race.mode === 'race');
    this.dl.textContent = '';
    this.ldel.textContent = '';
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
  // gas and brake stand beside the thumb that works them, and the lean bar floats cleanly above the steering controls
  place(input) {
    this.syncStyle(input);
    const rails = store.set.ctrlStyle === 'rails';
    {
      const { x0, y0 } = input.rest(0);
      move(this.phone, `translate(${Math.max(8, x0 - 50)}px,${y0 - 34}px)`);
      move(this.stB, `translate(${x0}px,${y0 - (rails ? 40 : 60)}px)`);
    }
    const { x0, y0 } = input.rest(1),
      { b } = input.inset,
      off = rails ? 48 : 122;
    this.gx = x0 + (store.set.swap ? 1 : -1) * off;
    this.gy = rails ? y0 : Math.min(y0, input.h - b - PULL - 14);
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
        if (w === 'over' && this.t.bw !== 'over') tickBuzz(12);
        this.t.bw = w;
        this.el.dataset.brake = w;
      }
      if (on) shift(this.limB, 0, this.bk * PULL);
    }
    // and the most gas the rear can use: little while leaned over, more as the bike stands up
    {
      const on = go && !down && b.a.deep && b.brk < 0.03 && b.vx > 7 && b.gasMax < 0.97 && (o.thr || 0) > 0.03;
      const gCap = go && !down && b.vx > 7 ? Math.max(0.18, Math.min(1, b.gasMax)) : 1;
      this.gk0 = (this.gk0 ?? 1) + (gCap - (this.gk0 ?? 1)) * Math.min(1, dt * 14);
      const w = on ? (b.greed > 0.15 ? 'over' : 'on') : '';
      if (w !== this.t.gw) {
        if (w === 'over' && this.t.gw !== 'over') tickBuzz(12);
        this.t.gw = w;
        this.el.dataset.gas = w;
      }
      if (on) shift(this.limG, 0, -this.gk0 * PULL);
      // Style 3 live traction-ceiling amber zone at the top of the gas rail
      const gzH = Math.max(0, Math.min(50, (1 - this.gk0) * 50));
      const gzKey = gzH.toFixed(1);
      if (this.t.gzH !== gzKey) {
        this.t.gzH = gzKey;
        this.gbGzone.style.height = `${gzKey}%`;
        this.gbGzone.style.opacity = gzH > 2.5 ? '1' : '0';
      }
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
    // Rail live fills (horizontal steering + vertical gas/brake)
    const stU = Math.max(-1, Math.min(1, o.steer || 0));
    const flW = stU < -0.01 ? (-stU * 50).toFixed(1) : '0',
      frW = stU > 0.01 ? (stU * 50).toFixed(1) : '0';
    if (this.t.flW !== flW) this.stFillL.style.width = `${(this.t.flW = flW)}%`;
    if (this.t.frW !== frW) this.stFillR.style.width = `${(this.t.frW = frW)}%`;
    const fgH = (Math.max(0, Math.min(1, ask[1])) * 50).toFixed(1),
      fkH = (Math.max(0, Math.min(1, ask[0])) * 50).toFixed(1);
    if (this.t.fgH !== fgH) this.gbFillG.style.height = `${(this.t.fgH = fgH)}%`;
    if (this.t.fkH !== fkH) this.gbFillK.style.height = `${(this.t.fkH = fkH)}%`;
    const gbMode = ask[1] > 0.03 ? 'gas' : ask[0] > 0.03 ? 'brk' : '';
    if (this.t.gbMode !== gbMode) {
      this.t.gbMode = gbMode;
      this.gb.dataset.act = gbMode;
    }
    // how far the bike leans, and the requested lean ghost — matching the vertical throttle/brake gauge
    const lm = 1.12,
      of = v => Math.max(-1, Math.min(1, v / lm)),
      lean = of(b.phi),
      req = of(b.phiT);
    fill(this.leanA[0], -req);
    fill(this.leanA[1], req);
    fill(this.leanV[0], -lean);
    fill(this.leanV[1], lean);
    shift(this.leanD, lean * SWAY, 0);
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
  // show the rewind button with the count, or hide it with 0. Unlimited rewind (Free Ride / Time Trial) uses the compact square icon
  offer(n, stay = false) {
    const k = `${n}${stay}`;
    if (this.offered === k) return;
    this.offered = k;
    this.backB.hidden = !n && !stay;
    this.backB.classList.toggle('mini', !n || n >= 99);
    this.backB.lastChild.textContent = n && n < 99 ? String(n) : '';
  }
  delta(d) {
    this.dl._h = '';
    this.dl.innerHTML = d == null ? '' : `<span class="${d <= 0 ? 'good' : 'bad'}">${gap(d)}</span>`;
    this.dlT = 3.2;
  }
  update(dt, race, input) {
    // Update thumb knob positions at full frame rate (compositor-only transforms) so the white circle stays glued 1:1 under your thumb
    const rails = store.set.ctrlStyle === 'rails',
      rh = input.railHalf,
      tr = input.travel,
      cl = (v, l) => Math.max(-l, Math.min(l, v));
    const pad = (el, p, rest, knob, kx, ky) => {
      const q = rails ? rest : p || rest,
        on = p ? (knob ? 'on' : 'on tilt') : `on rest${knob ? '' : ' tilt'}`;
      if (on !== el._on) {
        el.classList.remove('on', 'rest', 'tilt');
        el.classList.add(...(el._on = on).split(' '));
      }
      move(el, `translate(${q.x0}px,${q.y0}px)`);
      move(el.lastChild, `translate(${kx.toFixed(1)}px,${ky.toFixed(1)}px)`);
    };
    const stKx = input.L ? cl(input.L.x - input.L.x0, rails ? rh.x : tr.x) : 0,
      gbKy = input.R
        ? rails
          ? cl(input.R.y - input.R.y0, rh.y)
          : Math.max(-tr.y, Math.min(input.R.dn || tr.y, input.R.y - input.R.y0))
        : 0;
    pad(this.st, input.L, input.rest(0), rails ? !store.set.lean : !!input.L, stKx, 0);
    pad(this.gb, input.R, input.slot, rails ? !store.set.pitch : !!input.R || (store.set.slider && !store.set.pitch), 0, gbKy);
    // Thirty times a second is all the numeric gauges need, and on a phone each text write costs layout/paint
    this.fn = (this.fn || 0) + 1;
    this.due = (this.due || 0) + dt;
    if (dt && this.due < 0.031) return;
    dt = this.due;
    this.due = 0;
    const m = race.me,
      b = m.b,
      mph = store.set.units === 'mph';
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
    const o = input.o || {};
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
    // in Classic mode a thumb landing close to the gas gauge pushes it further in; in Rails mode it stays neatly mirrored beside the rail
    {
      const d = store.set.swap ? 1 : -1,
        x = !rails && input.R && (input.R.x0 - this.gx) * -d < 100 ? input.R.x0 + d * 122 : this.gx;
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
    this.by ||= [0, 0, 0, 0];
    // from the saddle the chevrons on the road are out of sight, so they show at the edge of the screen
    const by = store.set.cam < 2 ? NONE : beside(race, this.by);
    [this.sL, this.sR].forEach((el, i) => {
      const k = Math.round(by[i] * 10) / 10;
      if (k !== el._k) el.style.opacity = el._k = k;
      const a = Math.round(by[i + 2] * 14) * 4;
      if (k && a !== el._a) el.style.setProperty('--a', (el._a = a) + 'deg');
    });
    {
      const c = store.set.cam === 2 && !b.crashed;
      if (c !== this.t.cp) {
        this.t.cp = c;
        this.el.classList.toggle('cockpit', c);
      }
    }
    this.txt('sp', String(Math.round(b.vx * (mph ? 2.23694 : 3.6))));
    this.txt('spU', mph ? 'mph' : 'km/h');
    this.txt('gr', race.phase === 'grid' ? 'N' : String(b.gear));
    // Continuous color-changing RPM bar spanning the stacked Gear + Speed block (green -> amber -> red -> redline flash)
    {
      const red = b.spec?.redline || 14500,
        f = Math.max(0, Math.min(1, (b.rpm / red - 0.35) / 0.63)),
        pct = `${(f * 100).toFixed(1)}%`,
        flash = b.rpm > red * 0.965 && Math.floor(now * 16) % 2 === 0,
        zone = flash ? 'flash' : f > 0.82 ? 'red' : f > 0.56 ? 'amber' : 'green';
      if (this.t.rpmW !== pct) this.rpmBar.style.width = this.t.rpmW = pct;
      if (this.t.rpmZ !== zone) {
        this.t.rpmZ = zone;
        this.rpm.dataset.z = zone;
      }
    }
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
            e.style.height = `${Math.round((1 - w * 0.9) * 20) * 5}%`;
          }
        }
    }
    const tw = b.drag < 0.84 && b.vx > 38 && b.thr > 0.5;
    if (tw !== this.t.tw) {
      this.t.tw = tw;
      this.tow.classList.toggle('on', tw);
    }
    const lap = Math.max(1, m.lap);
    // Label-free lap counter: "2/3" in races, bare "2" in solo
    this.html(
      'lapn',
      race.mode === 'race'
        ? `${Math.min(lap, race.laps)}<small>/${race.laps}</small>`
        : race.stretch
          ? ''
          : `${lap}`,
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
            ? '0:00.00'
            : fmt(race.t - m.lapStart, 2),
    );
    if (race.mode === 'race') {
      const o = race.order,
        P = m.pos;
      if (this.t.P !== P) {
        this.t.P = P;
        // Label-free position: "3/12" (no "P")
        this.pos.innerHTML = `${P}<sup>/${o.length}</sup>`;
      }
      // Simplified live gap to nearest rival ahead/behind
      const ah = o[P - 2],
        bh = o[P],
        go = race.phase !== 'grid' && !m.done,
        T = ah && !ah.done ? (ah.prog - m.prog) / Math.max(12, b.vx) : 99,
        U = bh ? (m.prog - bh.prog) / Math.max(12, bh.b.vx) : 99;
      if (!go || Math.min(T, U) > 9.9) this.html('gv', '');
      else {
        const ahead = T < 3 || T < U,
          val = ahead ? `+${Math.max(0, T).toFixed(2)}` : `−${Math.max(0, U).toFixed(2)}`;
        this.html('gv', `<span class="${ahead ? 'bad' : 'good'}">${val}</span>`);
      }
    } else if (st) {
      const G = st.done ? null : st.gap(),
        b = store.dares[`${race.dare.id}.${race.level}`];
      this.gapLine(
        G == null || Math.abs(G) > 20
          ? st.marks && !st.done
            ? `<span class="num soft">${score(race.dare, st.marks[2], mph)}</span>`
            : ''
          : `<span class="num ${G <= 0 ? 'good' : 'bad'}">${gap(G)}</span>`,
      );
      this.html('best', b ? score(race.dare, b.x, store.set.units === 'mph') : '');
    } else {
      const G = this.q?.ghostGap?.(race);
      if (G != null && this.dlT <= 0.01) {
        const w = Math.abs(G) < 9.95 ? gap(G) : '';
        this.gapLine(w ? `<span class="num ${G <= 0 ? 'good' : 'bad'}">${w}</span>` : '');
      }
      const best = store.best[race.key()];
      this.html('best', best ? fmt(best.t, 2) : '');
    }
    // Live continuous lap-delta pill below top clock (session best trace in Race/Free/Trial, or ghost in Trial during sector flashes)
    {
      const ghostG = race.mode === 'trial' ? this.q?.ghostGap?.(race) : null,
        hideDup = race.mode === 'trial' && ghostG != null && this.dlT <= 0.01,
        liveG =
          st || race.phase === 'grid' || m.done || m.lap < 1 || b.crashed || hideDup
            ? null
            : (ghostG ?? race.liveDelta?.());
      this.html(
        'ldel',
        liveG != null && Math.abs(liveG) < 19.95
          ? `<span class="${liveG <= 0 ? 'good' : 'bad'}">${gap(liveG)}</span>`
          : '',
      );
    }
  }
}
