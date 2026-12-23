// The garage: who built your bike, and five adjustments to it. Each is a trade.
import { Bike, LEVELS, STEP } from './bike.js';
import { CLASSES } from './classes.js';
import { store, save } from './store.js';
import { MAKES, mine } from './makes.js';
import { $, el, step } from './ui.js';

// Every adjustment has five settings, from -2 to 2, and 0 is how the bike arrives.
export const PARTS = [
  {
    id: 'gears',
    name: 'Gearing',
    what: 'Short gears for tight circuits, long ones for fast circuits.',
    say: ['Very short', 'Short', 'Standard', 'Long', 'Very long'],
    less: 'Pulls harder out of corners, runs out of revs sooner.',
    more: 'More speed at the end of a long straight, slower to get there.',
    fit: (s, k) => ({ gears: s.gears.map(g => g * (1 - 0.024 * k)) }),
  },
  {
    id: 'wing',
    name: 'Wings',
    what: 'Small to slip through the air, large to keep the front down.',
    say: ['Tiny', 'Small', 'Standard', 'Large', 'Huge'],
    less: 'Slips through the air on the straights, lifts the front more easily.',
    more: 'Holds the front down on the gas and under braking, costs speed on the straights.',
    fit: (s, k) => ({ wing: s.wing * (1 + 0.36 * k), cda: s.cda * (1 + 0.03 * k) }),
    only: s => s.id !== '250',
  },
  {
    id: 'ride',
    name: 'Ride height',
    what: 'Low to brake and drive hard, high to change direction.',
    say: ['Very low', 'Low', 'Standard', 'High', 'Very high'],
    less: 'Brakes and drives harder before a wheel lifts, slower to turn.',
    more: 'Quick from side to side, lifts a wheel sooner.',
    fit: (s, k) => ({ h: s.h * (1 + 0.022 * k), flick: s.flick * (1 + 0.05 * k) }),
  },
  {
    id: 'bias',
    name: 'Balance',
    what: 'Which wheel carries more of the weight.',
    say: ['Far back', 'Back', 'Standard', 'Forward', 'Far forward'],
    less: 'The rear holds better on the gas in corners. Slower to turn, and the front lifts sooner.',
    more: 'Turns in quickly and holds its line, and the rear lets go sooner on the gas.',
    fit: (s, k) => ({ lf: s.lf - 0.016 * k, lr: s.lr + 0.016 * k, flick: s.flick * (1 + 0.02 * k) }),
  },
  {
    id: 'ebrake',
    name: 'Engine braking',
    what: 'How much the bike slows when you let go of the gas.',
    say: ['Very light', 'Light', 'Standard', 'Strong', 'Very strong'],
    less: 'Rolls freely into corners, so the brakes do all the work.',
    more: 'Slows the bike as you let go of the gas, and can loosen the rear.',
    fit: (s, k) => ({ drag: s.drag * (1 + 0.28 * k), clutch: 1 + 0.28 * k }),
  },
];
export const setup = cls => store.setup[cls] || {};
export const tuned = (spec, set, make) => {
  let s = make ? { ...spec, ...MAKES[make].fit(spec) } : spec;
  for (const p of PARTS) if (set[p.id] && (!p.only || p.only(spec))) s = { ...s, ...p.fit(s, set[p.id]) };
  return s;
};
// How it goes in a straight line: the real riding model on an endless flat road.
const flat = {
  n: 1,
  ds: 1,
  len: 1e9,
  hw: 6,
  wrap: s => s,
  lerp: () => 0,
  runoff: () => 20,
  heightAt: () => 0,
  surfaceAt: () => 0,
  at: (s, d, o = {}) => Object.assign(o, { x: s, y: 0, z: d, tx: 1, tz: 0 }),
  project: (x, z, i, o = {}) => Object.assign(o, { s: x, d: z, i: 0, tx: 1, tz: 0 }),
};
const RANGE = { 250: [60, 160], 765: [80, 200], 1000: [80, 220] }; // km/h
export function figures(spec) {
  const b = new Bike(flat, { ...LEVELS.club, steer: 0 }, spec),
    [lo, hi] = RANGE[spec.id],
    run = (inp, end) => {
      let t = 0;
      while (t < 45 && !end(b.vx * 3.6, t)) {
        for (let k = 0; k < 8; k++) b.step(STEP, inp);
        b.dist += b.vx * 8 * STEP;
        t += 8 * STEP;
      }
      return t;
    },
    at = v => b.reset(0, 0, v / 3.6),
    gas = { steer: 0, thr: 1, brk: 0 };
  at(lo);
  run(gas, v => v >= hi * 0.5); // settle into the drive before the clock starts
  at(lo);
  const pull = run(gas, v => v >= hi);
  let top = 0;
  run(gas, (v, t) => {
    top = Math.max(top, v);
    return t > 38;
  });
  at(hi);
  run({ steer: 0, thr: 0, brk: 1 }, v => v <= lo);
  const stop = b.dist;
  at(hi);
  const roll = run({ steer: 0, thr: 0, brk: 0 }, v => v <= lo);
  // from 45 degrees of lean on one side to 45 on the other
  const mid = (lo + hi) / 2;
  at(mid);
  const keep = { steer: 0.8, thr: 0.25, brk: 0 };
  run(keep, (v, t) => t > 1.2);
  keep.steer = -0.8;
  const flip = run(keep, () => b.phi < -0.75);
  return { top: top / 3.6, lo, hi, pull, stop, roll, flip };
}
export function garage(cls, done) {
  const base = CLASSES[cls],
    set = (store.setup[cls] = { ...setup(cls) }),
    std = figures(base),
    mph = store.set.units === 'mph',
    v = el(
      `<div class="veil"><div class="sheet garage"><h2></h2><div class="seg makes" role="group"></div><p class="what"></p><div class="figs"></div><div class="parts"></div><div class="acts"><button class="btn">Back to standard</button><button class="btn hot">Done</button></div></div></div>`,
    ),
    list = v.querySelector('.parts');
  const show = () => {
    const f = figures(tuned(base, set, mine())),
      cell = (name, a, b, dec, unit, up) => {
        const d = +(a - b).toFixed(dec);
        return `<div><small>${name}</small><b class="num">${a.toFixed(dec)} <i>${unit}</i></b><em class="num ${d && up !== null ? (d > 0 === up ? 'up' : 'dn') : ''}">${d ? (d > 0 ? '+' : '−') + Math.abs(d).toFixed(dec) : 'standard'}</em></div>`;
      },
      k = mph ? 2.23694 : 3.6,
      n = x => (mph ? Math.round((x * 0.6214) / 5) * 5 : x);
    v.querySelector('.figs').innerHTML =
      cell('Top speed', f.top * k, std.top * k, 0, mph ? 'mph' : 'km/h', true) +
      cell(`${n(f.lo)} to ${n(f.hi)}`, f.pull, std.pull, 2, 's', false) +
      cell('Off the gas', f.roll, std.roll, 1, 's', null) +
      cell(
        `Brakes, ${n(f.hi)} to ${n(f.lo)}`,
        f.stop * (mph ? 3.281 : 1),
        std.stop * (mph ? 3.281 : 1),
        0,
        mph ? 'ft' : 'm',
        false,
      ) +
      cell('Side to side', f.flip, std.flip, 2, 's', false);
    v.querySelector('.btn').disabled = !PARTS.some(p => set[p.id]);
  };
  const draw = () => {
    list.innerHTML = '';
    for (const p of PARTS) {
      if (p.only && !p.only(base)) continue;
      const r = el(`<div><b>${p.name}</b><p></p></div>`),
        say = () => {
          const k = set[p.id] || 0;
          r.querySelector('p').textContent = k < 0 ? p.less : k > 0 ? p.more : p.what;
        };
      r.insertBefore(
        step(
          () => set[p.id] || 0,
          d => {
            set[p.id] = Math.max(-2, Math.min(2, (set[p.id] || 0) + d));
            say();
            show();
          },
          k => p.say[k + 2],
        ),
        r.lastChild,
      );
      say();
      list.append(r);
    }
    show();
  };
  const makes = v.querySelector('.makes'),
    brand = () => {
      const M = MAKES[mine()];
      v.querySelector('h2').innerHTML = `${M.name} ${cls}<small>${M.from}</small>`;
      v.querySelector('.what').textContent = `${cls === '1000' ? `${M.engine}. ` : ''}${M.what}`;
      [...makes.children].forEach(
        b => (b.classList.toggle('on', b.dataset.k === mine()), b.setAttribute('aria-pressed', b.dataset.k === mine())),
      );
    };
  for (const k in MAKES) {
    const b = el(`<button data-k="${k}">${MAKES[k].name}</button>`);
    b.onclick = () => {
      store.make = k;
      save();
      brand();
      show();
    };
    makes.append(b);
  }
  brand();
  const [reset, ok] = v.querySelectorAll('.acts .btn');
  reset.onclick = () => {
    for (const k in set) delete set[k];
    save();
    draw();
  };
  ok.onclick = () => {
    v.remove();
    done?.();
  };
  draw();
  $('#ui').append(v);
}
