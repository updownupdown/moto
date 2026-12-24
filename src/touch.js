// The thumb readout: what this phone tells a web page about how a thumb presses. Browsers pass on a force and the size of the contact, but
// whether either follows a real press is up to the phone, so it is measured with the thumb that will use it.
import { ui } from './game.js';
import { store, save } from './store.js';
import { el } from './ui.js';
import { touchOf } from './input.js';

const MM = 25.4 / 160, // a pixel of the page, near enough
  HOLD = 1.4; // seconds of steady touch for each measurement
const ROWS = [
  ['force', 'Pressure', v => v.toFixed(2), '#ff5533'],
  ['size', 'Touch size', v => `${(v * MM).toFixed(1)} mm`, '#7fd069'],
  ['angle', 'Thumb angle', v => `${Math.round(v)}\u00b0`, '#8ec5ff'],
];
const mean = a => a.reduce((x, y) => x + y, 0) / a.length,
  spread = a => {
    const m = mean(a);
    return Math.sqrt(mean(a.map(x => (x - m) ** 2)));
  };
// the firmest part of a press, because nobody presses the moment they are asked to
const top = a => a.sort((x, y) => y - x).slice(0, Math.ceil(a.length * 0.4));
// which reading tells a light thumb from a firm one, if any does: the change has to stand well clear of the flicker
export function judge(light, firm) {
  let best = null;
  for (const src of ['size', 'force']) {
    const a = light.map(x => x[src]),
      b = top(firm.map(x => x[src])),
      lo = mean(a),
      hi = mean(b),
      clear = (hi - lo) / (spread(a) + spread(b) + 0.02 * Math.abs(hi) + 1e-6);
    if (hi > lo * 1.12 && clear > 2 && (!best || clear > best.clear)) best = { src, lo, hi, clear };
  }
  return best && { src: best.src, lo: best.lo, hi: best.hi };
}

export function readout() {
  const v = el(
      `<div class="veil wide"><div class="sheet full lab"><div class="hd"><h2>Thumb readout</h2><button class="btn hot">Done</button></div><div class="two"><div class="pad0"><p></p><div class="meter"><i></i></div></div><div><table>${ROWS.map(([k, t, , c]) => `<tr data-k="${k}"><th style="color:${c}">${t}</th><td class="num">-</td><td class="num"></td></tr>`).join('')}<tr data-k="rate"><th>Updates a second</th><td class="num">-</td><td></td></tr></table><canvas width="660" height="190"></canvas><p class="say"></p><button class="btn again">Measure again</button></div></div></div></div>`,
    ),
    pad = v.querySelector('.pad0'),
    ask = pad.querySelector('p'),
    meter = pad.querySelector('i'),
    say = v.querySelector('.say'),
    cv = v.querySelector('canvas'),
    c = cv.getContext('2d'),
    cell = k => v.querySelector(`[data-k=${k}]`).children;
  const seen = { force: new Set(), size: new Set(), angle: new Set() },
    log = [];
  let now = null, // the latest touch
    id = null,
    n = 0,
    rate = 0,
    t0 = performance.now(),
    last = t0,
    step = 0,
    got = [],
    took = 0,
    light = [];
  const STEPS = [
    'Rest your right thumb here as lightly as when you ride',
    'Now press firmly, and hold it',
    'Done. Press, roll and slide your thumb to see what changes',
  ];
  const restart = () => {
    step = took = 0;
    got = [];
    ask.textContent = STEPS[0];
    say.textContent = '';
  };
  const done = () => {
    const f = judge(light, got);
    store.press = f;
    save();
    say.textContent = f
      ? `Your ${f.src === 'size' ? 'touch size' : 'pressure'} follows how hard you press, so the Press style can work here.`
      : "Light and firm look the same to this phone, so the Press style won't do anything here.";
  };
  const take = e => {
    if (e.pointerId !== id) return;
    now = { ...now, ...touchOf(e) };
    n += e.getCoalescedEvents?.().length || 1;
    for (const k of ['force', 'size']) seen[k].add(now[k].toFixed(3));
  };
  pad.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (id !== null) return;
    id = e.pointerId;
    pad.setPointerCapture?.(id);
    now = { angle: 0 };
    took = 0;
    got = [];
    take(e);
  });
  pad.addEventListener('pointermove', take);
  for (const k of ['pointerup', 'pointercancel'])
    pad.addEventListener(k, e => {
      if (e.pointerId === id) id = now = null;
    });
  // the angle comes only with the older kind of touch event
  for (const k of ['touchstart', 'touchmove'])
    pad.addEventListener(
      k,
      e => {
        e.preventDefault();
        const a = e.targetTouches[0]?.rotationAngle;
        if (now && a !== undefined) {
          now.angle = a;
          seen.angle.add(a.toFixed(0));
        }
      },
      { passive: false },
    );
  const draw = t => {
    if (!v.isConnected) return;
    requestAnimationFrame(draw);
    const dt = (t - last) / 1000;
    last = t;
    if (t - t0 > 500) {
      rate = Math.round((n * 1000) / (t - t0));
      n = 0;
      t0 = t;
      if (now) cell('rate')[1].textContent = rate;
    }
    log.push(now && { ...now });
    if (log.length > 330) log.shift();
    for (const [k, , f] of ROWS) {
      const s = [...seen[k]].map(Number);
      if (now) cell(k)[1].textContent = f(now[k] || 0);
      if (s.length) {
        const a = Math.min(...s),
          b = Math.max(...s);
        cell(k)[2].textContent = s.length < 2 || f(a) === f(b) ? 'never changes' : `${f(a)} to ${f(b)}, ${s.length} steps`;
      }
    }
    if (step < 2 && now && (took += dt) > 0.35) {
      got.push({ ...now });
      if (took > HOLD + step * 1.6) {
        if (!step) {
          light = got;
          navigator.vibrate?.(12);
        } else done();
        step++;
        ask.textContent = STEPS[step];
        got = [];
        took = -0.6; // time to press harder
      }
    }
    const p = store.press;
    meter.style.transform = `scaleX(${step === 2 && p && now ? Math.max(0, Math.min(1, (now[p.src] - p.lo) / (p.hi - p.lo))) : step < 2 && now ? Math.max(0, took / (HOLD + step * 1.6)) : 0})`;
    c.clearRect(0, 0, 660, 190);
    c.lineWidth = 3;
    for (const [k, , , col] of ROWS) {
      const s = [...seen[k]].map(Number),
        a = Math.min(...s),
        b = Math.max(...s, a + 1e-3);
      c.strokeStyle = col;
      c.beginPath();
      log.forEach((o, i) => {
        if (!o) return;
        const y = 180 - (((o[k] || 0) - a) / (b - a)) * 170;
        log[i - 1] ? c.lineTo(i * 2, y) : c.moveTo(i * 2, y);
      });
      c.stroke();
    }
  };
  v.querySelector('.again').onclick = restart;
  v.querySelector('.hd .btn').onclick = () => v.remove();
  restart();
  ui.append(v);
  requestAnimationFrame(draw);
}
