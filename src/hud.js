import { LAUNCH } from './classes.js';
import { store, fmt, gap } from './store.js';
import { score } from './school.js';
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
  cam: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="3" y="7" width="12.5" height="10" rx="2"/><path d="m15.500 10.500 5-2.700v8.400l-5-2.700"/></svg>',
  full: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
};
// how warm one shoulder of a tyre is, against the least it needs
const shade = (T, lo) => (T < lo - 22 ? 'cold' : T < lo - 9 ? 'cool' : T > 134 ? 'hot' : 'ok');
// move an element, but only when it has somewhere to go: every write makes the browser work out styles again and paint
const move = (e, v) => {
  if (e._m !== v) e.style.transform = e._m = v;
};
export class Hud {
  constructor(el, on) {
    this.el = el;
    el.innerHTML = `<div class="edge"></div><div class="tl"><div class="pos num"></div><div class="lapbox"><div class="k">Lap</div><div class="v num lapn"></div></div><div class="gapbox"><div class="k gk"></div><div class="v num gv"></div></div><div class="gapbox b2"><div class="k gk2"></div><div class="v num gv2"></div></div></div>
<div class="tc"><div class="lt num"></div><div class="dl num"></div><div class="aim"><u></u><b class="num"></b><u></u><i><s></s></i></div></div><canvas id="map" width="208" height="168"></canvas>
<svg class="lean" width="150" height="26" viewBox="0 0 150 26"><path d="M8 5Q75 34 142 5" fill="none" stroke="rgba(243,241,236,.28)" stroke-width="2.5" stroke-linecap="round"/><path class="ask" d="M0 -8V8" stroke="#f3f1ec" stroke-width="2.5" stroke-linecap="round"/><circle r="5" fill="#f3f1ec"/></svg>
<div class="bc"><div class="rev"><i></i></div><div class="gr num"></div><div class="sp num"></div><div class="un"></div><div class="ped"><i class="k"><b></b><s></s><var></var></i><i class="g"><b></b><em></em><s></s><var></var></i></div><div class="tow">Slipstream</div><div class="tyres"><i><b></b></i><i><b></b></i></div></div>
<div class="pad st"><div class="ga"><i></i><b></b><u></u></div><div class="kn"></div></div><div class="pad gb"><div class="ga"><i></i><b></b><u></u><em></em><var></var><var class="g"></var></div><div class="kn"></div></div>
<div class="fps num"></div><div class="lights off"><i></i><i></i><i></i><i></i><i></i></div><div class="side l"></div><div class="side r"></div><div class="flag"></div><div class="note"></div>
<div class="coach off"><div><svg viewBox="0 0 92 40" fill="none" stroke="#f3f1ec" stroke-width="2.500" stroke-linecap="round" stroke-linejoin="round"><circle cx="46" cy="20" r="11"/><path d="M27 20H7m6-6-6 6 6 6M65 20h20m-6-6 6 6-6 6"/></svg>Slide your left thumb to lean into corners</div><div><svg viewBox="0 0 92 92" fill="none" stroke="#f3f1ec" stroke-width="2.500" stroke-linecap="round" stroke-linejoin="round" style="width:70px"><circle cx="46" cy="46" r="11"/><path d="M46 27V7m-6 6 6-6 6 6M46 65v20m-6-6 6 6 6-6"/></svg>Slide your right thumb up for gas, down to brake</div></div><div class="fade"></div>`;
    this.pauseB = $(`<button id="pauseb" class="ic" aria-label="Pause">${ICON.pause}</button>`);
    this.camB = $(`<button id="camb" class="ic" aria-label="Change camera">${ICON.cam}</button>`);
    this.shifters = $(
      '<div class="shifters"><button aria-label="Shift up">+</button><button aria-label="Shift down">−</button></div>',
    );
    this.backB = $(`<button id="backb" aria-label="Rewind" hidden>${ICON.back}<span>Rewind</span><small></small></button>`);
    this.backB.addEventListener('pointerdown', e => {
      e.preventDefault();
      on.back();
    });
    el.append(this.pauseB, this.camB, this.shifters, this.backB);
    [1, -1].forEach((d, i) =>
      this.shifters.children[i].addEventListener('pointerdown', e => {
        e.preventDefault();
        on.shift(d);
      }),
    );
    this.pauseB.onclick = on.pause;
    this.camB.onclick = on.cam;
    const q = s => el.querySelector(s);
    Object.assign(this, {
      pos: q('.pos'),
      lapn: q('.lapn'),
      lapbox: q('.lapbox'),
      gk: q('.gk'),
      gv: q('.gv'),
      gk2: q('.gk2'),
      gv2: q('.gv2'),
      lt: q('.lt'),
      dl: q('.dl'),
      rev: q('.rev'),
      revI: q('.rev i'),
      gr: q('.gr'),
      sp: q('.sp'),
      un: q('.un'),
      tow: q('.tow'),
      ty: q('.tyres'),
      tyB: [...el.querySelectorAll('.tyres b')],
      fps: q('.fps'),
      lights: q('.lights'),
      note: q('.note'),
      flagE: q('.flag'),
      sL: q('.side.l'),
      sR: q('.side.r'),
      coach: q('.coach'),
      fade: q('.fade'),
      leanD: q('.lean circle'),
      leanQ: q('.lean .ask'),
      ped: q('.ped'),
      pedE: [...el.querySelectorAll('.ped b, .ped s')], // brake: given, asked; gas: given, asked
      st: q('.pad.st'),
      gb: q('.pad.gb'),
      map: q('#map'),
      aim: q('.aim'),
      aimN: q('.aim b'),
      aimS: q('.aim s'),
      bkE: [q('.ped .k var'), q('.pad.gb .ga var:not(.g)')],
      gkE: [q('.ped .g var'), q('.pad.gb .ga var.g')],
    });
    this.t = {};
    this.dlT = 0;
    this.noteT = 0;
    this.last = 0;
  }
  // where the tyre runs out: a mark in the pedal gauge and one beside the thumb
  limit([ped, pad], v, dir, ty) {
    move(ped, `translateY(${(-v * 48).toFixed(1)}px)`);
    move(pad, `translateY(${(dir * v * ty).toFixed(1)}px)`);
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
  // mark an element with a tyre compound, or clear it
  shoe(e, c) {
    if ((e.dataset.t || '') !== (c || '')) c ? (e.dataset.t = c) : delete e.dataset.t;
  }
  show(v) {
    this.el.hidden = !v;
  }
  begin(race, input) {
    this.race = race;
    this.tip = null;
    this.t = {};
    this.lapbox.style.display = race.stretch ? 'none' : '';
    this.ty.hidden = race.level === 'rookie';
    this.shoe(this.ty, race.dot(race.me));
    this.shoe(this.gk, 0);
    this.shoe(this.gk2, 0);
    // the gauge beside the right thumb stands on the side nearer the middle, where the hand doesn't cover it
    this.gb.classList.toggle('flip', !!store.set.swap);
    this.el.classList.toggle('bare', !store.set.gauge);
    this.el.style.setProperty('--tx', `${input.travel.x}px`);
    this.el.style.setProperty('--ty', `${input.travel.y}px`);
    this.shifters.hidden = store.set.gears !== 'manual';
    this.shifters.classList.toggle('l', !store.set.swap);
    this.pos.style.display = race.mode === 'race' ? '' : 'none';
    this.dl.textContent = '';
    this.dlT = 0;
    this.drawMap(race.track);
    this.un.innerHTML = store.set.units === 'mph' ? 'mph' : 'km/h';
    const first = !store.seen.coach;
    this.coach.classList.toggle('off', !first);
    this.coachT = first ? 9 : 0;
    this.offer(0);
    this.setLights(race.mode === 'race' && !race.intro ? 0 : -1);
    this.say('', '');
    const z = LAUNCH[race.spec.id] || LAUNCH[1000];
    this.zone = race.mode === 'race' && race.level !== 'rookie' ? z : null;
    this.el.style.setProperty('--za', z.from);
    this.el.style.setProperty('--zb', z.to);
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
      if (on) this.limit(this.bkE, this.bk, 1, input.travel.y);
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
      if (on) this.limit(this.gkE, this.gk0, -1, input.travel.y);
    }
    for (let i = 0; i < 2; i++) {
      s[i] += (give[i] - s[i]) * k;
      const e = this.pedE[i * 2],
        m = this.pedE[i * 2 + 1],
        held = ask[i] - s[i] > 0.14 && !down ? 1 : s[i] - ask[i] > 0.14 && race.helping && !i ? 1 : 0;
      move(e, `scaleY(${Math.max(0, Math.min(1, s[i])).toFixed(2)})`);
      move(m, `translateY(${(-ask[i] * 44).toFixed(1)}px)`);
      const seen = ask[i] > 0.02 ? 1 : 0;
      if (this.t['as' + i] !== seen) m.style.opacity = this.t['as' + i] = seen;
      if (this.t['hd' + i] !== held) {
        this.t['hd' + i] = held;
        e.parentNode.classList.toggle('held', !!held);
      }
    }
    // beside the thumbs: a bar from the middle to where the thumb is
    if (input.R || store.set.slider) {
      const [f, m] = this.gb.firstChild.children,
        g = ask[1] > 0 ? ask[1] : -ask[0],
        d = ask[1] > 0 ? s[1] : -s[0];
      move(f, `scaleY(${(-g).toFixed(2)})`);
      move(m, `scaleY(${(-d).toFixed(2)})`);
      const c = g < 0 ? 'k' : 'g';
      if (this.t.gc !== c) {
        this.t.gc = c;
        this.gb.dataset.c = c;
      }
    }
    const lm = 1.12,
      want = Math.max(-1, Math.min(1, b.phiT / lm));
    if (input.L || store.set.lean) {
      const [f, m] = this.st.firstChild.children;
      move(f, `scaleX(${(o.steer || 0).toFixed(2)})`);
      move(m, `translateX(${(input.travel.x * Math.max(-1, Math.min(1, b.phi / Math.max(0.3, b.most || lm)))).toFixed(1)}px)`);
    }
    const u = (75 + want * 67 - 8) / 134,
      y = 5 * (1 - u) ** 2 + 34 * 2 * u * (1 - u) + 5 * u * u;
    move(this.leanQ, `translate(${(75 + want * 67).toFixed(1)}px,${y.toFixed(1)}px) rotate(${(-want * 21).toFixed(1)}deg)`);
    const nudge = !down && go && (b.nudge || 0) > 0.12;
    if (nudge !== this.t.ng) {
      this.t.ng = nudge;
      this.leanQ.setAttribute('stroke', nudge ? '#6db8ff' : '#f3f1ec');
      this.st.classList.toggle('held', nudge);
    }
  }
  // The speed guide. The number is the speed for the next corner. The bar shrinks towards the middle as the place to brake comes near, and grows
  // out again in red with every bit of speed you carry past it
  advise(race, b, mph) {
    const a = race.advice,
      st =
        !race.tell || race.auto || race.phase !== 'go' || b.crashed || b.vx < 6
          ? ''
          : a.need
            ? 'stop'
            : a.time < 0.8
              ? 'soon'
              : 'go';
    if (st !== this.t.aim) this.aim.dataset.s = this.t.aim = st;
    if (!st) return;
    move(this.aimS, `scaleX(${(st === 'stop' ? Math.min(1, 0.25 + a.need * 0.75) : Math.min(1, a.time / 2)).toFixed(2)})`);
    // rounded to fives: a corner is not taken to the kilometre, and a number that flickers can't be read
    this.txt('aimN', a.aim ? String(Math.round((a.aim * (mph ? 2.23694 : 3.6)) / 5) * 5) : '');
  }
  mark(tip) {
    this.tip = tip ? this.race.track.at(tip.s, 0, {}) : null;
  }
  setLights(n) {
    this.lights.classList.toggle('off', n < 0);
    [...this.lights.children].forEach((e, i) => e.classList.toggle('on', i < n));
  }
  flag(t, good) {
    this.flagE.textContent = t;
    this.flagE.classList.toggle('good2', !!good);
    this.flagE.classList.add('on');
    clearTimeout(this.fT);
    this.fT = setTimeout(() => this.flagE.classList.remove('on'), 4200);
  }
  say(a, b = '', t = 2) {
    this.note.innerHTML = a + (b ? `<small>${b}</small>` : '');
    this.note.classList.toggle('on', !!(a || b));
    this.noteT = t;
  }
  // show the rewind button with the number left, or hide it with 0
  offer(n) {
    if (this.offered === n) return;
    this.offered = n;
    this.backB.hidden = !n;
    if (n) this.backB.lastChild.textContent = `${n} left`;
  }
  delta(d, pre = '') {
    this.dl._h = '';
    this.dl.innerHTML = `<span class="soft">${pre}</span> ${d == null ? '' : `<span class="${d <= 0 ? 'good' : 'bad'}">${gap(d)}</span>`}`;
    this.dlT = 3.2;
  }
  drawMap(t) {
    const c = this.map,
      g = c.getContext('2d'),
      W = c.width,
      H = c.height,
      x0 = Math.min(...t.x),
      x1 = Math.max(...t.x),
      z0 = Math.min(...t.z),
      z1 = Math.max(...t.z),
      s = Math.min((W - 24) / (x1 - x0), (H - 24) / (z1 - z0));
    this.mp = { s, ox: (W - (x1 - x0) * s) / 2 - x0 * s, oz: (H - (z1 - z0) * s) / 2 - z0 * s };
    const b = (this.mb = document.createElement('canvas'));
    b.width = W;
    b.height = H;
    const k = b.getContext('2d');
    k.lineJoin = 'round';
    for (const [w, col] of [
      [8, 'rgba(8,9,11,.5)'],
      [4, 'rgba(243,241,236,.9)'],
    ]) {
      k.lineWidth = w;
      k.strokeStyle = col;
      k.beginPath();
      for (let i = 0; i <= t.n; i += 3) {
        const j = i % t.n;
        k.lineTo(t.x[j] * s + this.mp.ox, t.z[j] * s + this.mp.oz);
      }
      k.closePath();
      k.stroke();
    }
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
    move(this.revI, `scaleX(${Math.max(0.02, Math.min(1, (rpm - 3000) / 15000)).toFixed(2)})`);
    const hi = rpm > 16900;
    if (hi !== this.t.hi) {
      this.t.hi = hi;
      this.rev.classList.toggle('hi', hi);
    }
    const a = Math.max(-1, Math.min(1, b.phi / 1.12)),
      x = 75 + a * 67,
      u = (x - 8) / 134;
    move(this.leanD, `translate(${x.toFixed(1)}px,${(5 * (1 - u) ** 2 + 34 * 2 * u * (1 - u) + 5 * u * u).toFixed(1)}px)`);
    this.controls(dt, race, input, b);
    this.advise(race, b, mph);
    const lc = b.usedF > 0.85 || b.usedR > 0.9 ? '#f4b740' : '#f3f1ec';
    if (lc !== this.t.lc) {
      this.t.lc = lc;
      this.leanD.setAttribute('fill', lc);
    }
    if (race.phase === 'grid' && race.intro && !this.t.lit && race.count > race.intro + 1.1) {
      this.t.lit = 1;
      this.setLights(race.lights);
    }
    const pad = (el, p, kx, ky) => {
      const on = !!p && input.on;
      if (on !== el._on) {
        el._on = on;
        el.classList.toggle('on', on);
      }
      if (on) {
        move(el, `translate(${p.x0}px,${p.y0}px)`);
        move(el.lastChild, `translate(${kx.toFixed(1)}px,${ky.toFixed(1)}px)`);
      }
    };
    const tr = input.travel,
      cl = (v, l) => Math.max(-l, Math.min(l, v));
    // steering by tilt: the gauge stays, without a thumb
    const tilt = !input.L && store.set.lean && input.roll !== null;
    if (tilt !== this.t.tilt) {
      this.t.tilt = tilt;
      this.st.classList.toggle('tilt', tilt);
    }
    pad(this.st, tilt ? input.level : input.L, input.L ? cl(input.L.x - input.L.x0, tr.x) : 0, 0);
    const rest = !input.R && store.set.slider && input.used !== 'mouse';
    pad(this.gb, rest ? input.slot : input.R, 0, input.R ? cl(input.R.y - input.R.y0, tr.y) : 0);
    if (rest !== this.t.rest) {
      this.t.rest = rest;
      this.gb.classList.toggle('rest', rest);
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
    if (this.noteT > 0 && (this.noteT -= dt) <= 0) this.note.classList.remove('on');
    if (this.dlT > 0 && (this.dlT -= dt) <= 0) this.dl.textContent = '';
    if (this.coachT > 0 && race.phase !== 'grid') {
      this.coachT -= dt;
      if (this.coachT <= 0) {
        this.coach.classList.add('off');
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
    if ((race.mode === 'race' && store.set.cam < 2) || this.t.nl > 0 || this.t.nr > 0) {
      let l = 0,
        r = 0;
      const c = Math.cos(b.psi),
        s = Math.sin(b.psi);
      if (!b.crashed && race.phase === 'go')
        for (const o of race.riders)
          if (o !== m && !o.b.crashed) {
            const x = o.b.x - b.x,
              z = o.b.z - b.z,
              f = x * c + z * s,
              d = -x * s + z * c;
            if (f > -9 && f < 1.6 && Math.abs(d) < 3.6) {
              const k = Math.min(1, (f + 9) / 6) * (f > 0.4 ? (1.6 - f) / 1.2 : 1);
              if (d < 0) l = Math.max(l, k);
              else r = Math.max(r, k);
            }
          }
      l = Math.round(l * 10) / 10;
      r = Math.round(r * 10) / 10;
      if (l !== this.t.nl) {
        this.t.nl = l;
        this.sL.style.opacity = l;
      }
      if (r !== this.t.nr) {
        this.t.nr = r;
        this.sR.style.opacity = r;
      }
    }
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
    this.txt('lapn', race.mode === 'race' ? `${Math.min(lap, race.laps)}/${race.laps}` : String(lap));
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
      const ah = o[P - 2],
        bh = o[P],
        q = ah && !ah.done ? ah : bh;
      if (q && race.phase !== 'grid') {
        const T = (q.prog - m.prog) / Math.max(12, (q === ah ? b : q.b).vx);
        this.txt('gk', `${q === ah ? 'Ahead' : 'Behind'}: ${q.team.name}`);
        this.shoe(this.gk, race.dot(q));
        this.txt('gv', Math.abs(T).toFixed(1));
      }
      const z = ah && !ah.done && bh && race.phase !== 'grid' ? bh : null;
      this.txt('gk2', z ? `Behind: ${z.team.name}` : '');
      this.shoe(this.gk2, race.dot(z));
      this.txt('gv2', z ? Math.abs((m.prog - z.prog) / Math.max(12, z.b.vx)).toFixed(1) : '');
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
      this.txt('gk2', '');
      this.txt('gv2', '');
      this.txt('gk', 'Best');
      this.txt('gv', b ? score(race.dare, b.x, store.set.units === 'mph') : 'None yet');
    } else {
      const G = this.q?.ghostGap?.(race);
      if (G != null && this.dlT <= 0.01) {
        const w = Math.abs(G) < 9.95 ? gap(G) : '';
        this.gapLine(`<span class="num ${G <= 0 ? 'good' : 'bad'}">${w}</span>`);
      }
      const best = store.best[race.key()];
      this.txt('gk2', '');
      this.txt('gv2', '');
      this.txt('gk', 'Best');
      this.txt('gv', best ? fmt(best.t, 2) : 'None yet');
    }
    this.mapN = (this.mapN || 0) + 1;
    if (this.mapN % 3 && race.phase !== 'grid') return; // the dots crawl: five pictures a second will do
    const g = this.map.getContext('2d'),
      p = this.mp;
    g.clearRect(0, 0, 208, 168);
    g.drawImage(this.mb, 0, 0);
    if (this.tip) {
      g.beginPath();
      g.arc(this.tip.x * p.s + p.ox, this.tip.z * p.s + p.oz, 10 + Math.sin(performance.now() / 260) * 1.6, 0, 7);
      g.lineWidth = 4;
      g.strokeStyle = '#f4b740';
      g.stroke();
    }
    for (const r of [...race.order].reverse()) {
      g.beginPath();
      g.arc(r.b.x * p.s + p.ox, r.b.z * p.s + p.oz, r.me ? 8 : 5.5, 0, 7);
      g.fillStyle = r.me ? '#ff5436' : '#14161a';
      g.fill();
      g.lineWidth = 2;
      g.strokeStyle = r.me ? '#fff' : 'rgba(243,241,236,.95)';
      g.stroke();
    }
  }
}
