// The garage: who built your bike, and five adjustments to it. Each is a trade.
import { Bike, LEVELS, STEP } from './bike.js';
import { CLASSES } from './classes.js';
import { store, save } from './store.js';
import { MAKES, mine } from './makes.js';
import { owned, price } from './miles.js';
import { PAINTS } from './gfx/teams.js';
import { sign, flag, bikeSilhouette } from './icons.js';
import { el, seg, step, line, page } from './ui.js';

// Every adjustment has five settings, from -2 to 2, and 0 is how the bike arrives.
export const PARTS = [
  {
    id: 'gears',
    name: 'Gearing',
    what: 'Short gears for tight circuits, long ones for fast circuits.',
    say: ['Very short', 'Short', 'Standard', 'Long', 'Very long'],
    less: 'Pulls harder out of corners, runs out of revs sooner.',
    more: 'More speed on long straights, slower to get there.',
    fit: (s, k) => ({ gears: s.gears.map(g => g * (1 - 0.024 * k)) }),
  },
  {
    id: 'wing',
    name: 'Wings',
    what: 'Small to slip through the air, large to keep the front down.',
    say: ['Tiny', 'Small', 'Standard', 'Large', 'Huge'],
    less: 'Faster on the straights, lifts the front more easily.',
    more: 'Holds the front down, costs speed on the straights.',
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
    less: 'More rear grip on the gas, but slower to turn.',
    more: 'Turns in quickly, but the rear lets go sooner.',
    fit: (s, k) => ({ lf: s.lf - 0.016 * k, lr: s.lr + 0.016 * k, flick: s.flick * (1 + 0.02 * k) }),
  },
  {
    id: 'ebrake',
    name: 'Engine braking',
    what: 'How much the bike slows when you let go of the gas.',
    say: ['Very light', 'Light', 'Standard', 'Strong', 'Very strong'],
    less: 'Rolls freely into corners, so the brakes do all the work.',
    more: 'Slows the bike off the gas, and can loosen the rear.',
    fit: (s, k) => ({ drag: s.drag * (1 + 0.28 * k), clutch: 1 + 0.28 * k }),
  },
];
const SIGN = { gears: 'gears', wing: 'slide', ride: 'reach', bias: 'half', ebrake: 'brake' };
export const PRESETS = [
  ['tight', 'Tight', { gears: -2, wing: 1, ride: 1, bias: 1, ebrake: 1 }],
  ['balanced', 'Balanced', {}],
  ['fast', 'High speed', { gears: 2, wing: -1, ride: -1, bias: -1, ebrake: -1 }],
];
export const setup = (cls, trackId) =>
  trackId && Object.prototype.hasOwnProperty.call(store.setup, `${trackId}.${cls}`)
    ? store.setup[`${trackId}.${cls}`] || {}
    : store.setup[cls] || {};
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
// whose class is being chosen: a season keeps its own, which is fixed once it is under way
const own = () => (store.set.mode === 'season' && store.season) || store.set,
  fixed = () => own() !== store.set && (store.season.round > 0 || !!store.season.grid);

// `now` puts a change on the bike in the picture beside the page
export function garage(now, done, trackInfo = null) {
  const mph = store.set.units === 'mph';
  let std,
    set,
    base,
    late = 0;
  const setupKey = () => (trackInfo?.id ? `${trackInfo.id}.${base.id}` : base.id),
    persist = () => {
      const k = setupKey(),
        any = PARTS.some(p => (!p.only || p.only(base)) && set[p.id]);
      if (any) store.setup[k] = { ...set };
      else if (trackInfo?.id && store.setup[base.id] && Object.values(store.setup[base.id]).some(x => x)) store.setup[k] = {};
      else delete store.setup[k];
      save();
    },
    load = () => {
      base = CLASSES[own().cls || '1000'];
      set = { ...setup(base.id, trackInfo?.id) };
      std = figures(base);
    };
  load();
  // what the bike can do, against the standard one of its class
  const figs = el('<div class="figs"></div>'),
    count = () => {
      const f = figures(tuned(base, set, mine())),
        cell = (name, a, b, dec, unit, up) => {
          const d = +(a - b).toFixed(dec);
          return `<div><small>${name}</small><b class="num">${a.toFixed(dec)}<i> ${unit}</i></b><em class="num ${d && up !== null ? (d > 0 === up ? 'up' : 'dn') : ''}">${d ? (d > 0 ? '+' : '−') + Math.abs(d).toFixed(dec) : ''}</em></div>`;
        },
        k = mph ? 2.23694 : 3.6,
        m = mph ? 3.281 : 1,
        n = x => (mph ? Math.round((x * 0.6214) / 5) * 5 : x);
      figs.innerHTML =
        cell('Top speed', f.top * k, std.top * k, 0, mph ? 'mph' : 'km/h', true) +
        cell(`${n(f.lo)} to ${n(f.hi)}`, f.pull, std.pull, 2, 's', false) +
        cell('Braking', f.stop * m, std.stop * m, 0, mph ? 'ft' : 'm', false) +
        cell('Off the gas', f.roll, std.roll, 1, 's', null) +
        cell('Side to side', f.flip, std.flip, 2, 's', false);
    };
  const bike = g => {
    const locked = fixed();
    const clsHead = el(
      `<div class="gsec-head"><b>Class</b><span>${locked ? `${sign('lock')} Season class locked` : 'Engine size & power'}</span></div>`,
    );
    const clsGrid = el('<div class="cls-grid"></div>');
    const CLS_META = {
      250: { tag: 'Single', pct: 24, top: mph ? '150 mph' : '240 km/h' },
      765: { tag: 'Triple', pct: 54, top: mph ? '185 mph' : '295 km/h' },
      1000: { tag: 'Prototype', pct: 100, top: mph ? '218 mph' : '350 km/h' },
    };
    const markCls = () =>
      [...clsGrid.children].forEach(b => {
        const on = b.dataset.c === base.id;
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', on);
      });
    for (const c of Object.values(CLASSES)) {
      const m = CLS_META[c.id] || { tag: '', pct: 50, top: '' };
      const b = el(
        `<button class="cls-card" data-c="${c.id}" ${locked ? 'disabled' : ''}>
          <div class="cls-top"><strong>${c.id}<small>cc</small></strong><em>${m.tag}</em></div>
          <div class="cls-mid">${bikeSilhouette(c.id)}<div class="cls-spec"><b class="num">${c.hp} <i>HP</i></b><span class="num">${m.top}</span></div></div>
          <div class="cls-bar"><i style="width:${m.pct}%"></i></div>
        </button>`,
      );
      b.onclick = () => {
        if (locked) return;
        own().cls = c.id;
        save();
        load();
        markCls();
        count();
        now();
      };
      clsGrid.append(b);
    }
    if (locked) clsGrid.classList.add('off');
    markCls();

    const mkHead = el('<div class="gsec-head"><b>Factory</b><span>Chassis, aero &amp; engine character</span></div>');
    const list = el('<div class="picks"></div>'),
      mark = () =>
        [...list.children].forEach(b => {
          const on = b.dataset.k === mine();
          b.classList.toggle('on', on);
          b.setAttribute('aria-pressed', on);
        });
    const bar = n => `<span class="mbar"><i style="width:${(n / 5) * 100}%"></i></span>`;
    Object.keys(MAKES).forEach(k => {
      const M = MAKES[k],
        st = M.stats || { pwr: 3, agi: 3, brk: 3 },
        b = el(
          `<button class="mk-card" data-k="${k}" style="--mk:${M.color || 'var(--hot)'}">
            <div class="mk-left">
              <div class="mk-head">
                ${flag(M.code || M.from, 'flg-md')}
                <div class="mk-id"><b>${M.name}</b><i>${M.from}</i></div>
                <em class="mk-eng">${M.engine}</em>
              </div>
              <small>${M.what}</small>
            </div>
            <div class="mk-bars">
              <div><span>PWR</span>${bar(st.pwr)}</div>
              <div><span>AGI</span>${bar(st.agi)}</div>
              <div><span>BRK</span>${bar(st.brk)}</div>
            </div>
          </button>`,
        );
      b.onclick = () => {
        store.make = k;
        save();
        mark();
        count();
        now();
      };
      list.append(b);
    });
    mark();
    count();
    g.append(clsHead, clsGrid, figs, mkHead, list);
  };
  const parts = g => {
    const scope = trackInfo?.name ? `<b>${trackInfo.name}</b><span>Saved per circuit · ${base.id}cc</span>` : `<b>${base.id}cc setup</b><span>Each change is a trade</span>`,
      bar = el(`<div class="setup-bar"><div class="setup-who">${scope}</div><div class="seg" role="group">${PRESETS.map(([id, label]) => `<button type="button" data-p="${id}">${label}</button>`).join('')}</div></div>`),
      pBtns = [...bar.querySelectorAll('[data-p]')],
      activeParts = PARTS.filter(p => !p.only || p.only(base)),
      markPresets = () => {
        for (const b of pBtns) {
          const [, , vals] = PRESETS.find(x => x[0] === b.dataset.p),
            on = activeParts.every(p => (set[p.id] || 0) === (vals[p.id] || 0));
          b.classList.toggle('on', on);
          b.setAttribute('aria-pressed', on);
        }
      };
    for (const b of pBtns)
      b.onclick = () => {
        const [, , vals] = PRESETS.find(x => x[0] === b.dataset.p);
        for (const k in set) delete set[k];
        for (const p of activeParts) if (vals[p.id]) set[p.id] = vals[p.id];
        persist();
        show(1);
      };
    g.append(bar, figs);
    const reset = el('<button class="btn">Back to standard</button>'),
      tidy = () => {
        reset.disabled = !activeParts.some(p => set[p.id]);
        markPresets();
      };
    for (const p of activeParts) {
      const say = () => {
          const k = set[p.id] || 0;
          r.querySelector('small').textContent = k < 0 ? p.less : k > 0 ? p.more : p.what;
        },
        r = line(
          g,
          SIGN[p.id],
          p.name,
          step(
            () => set[p.id] || 0,
            d => {
              set[p.id] = Math.max(-2, Math.min(2, (set[p.id] || 0) + d));
              persist();
              say();
              count();
              tidy();
            },
            k => p.say[k + 2],
          ),
          ' ',
        );
      say();
    }
    reset.onclick = () => {
      for (const k in set) delete set[k];
      persist();
      show(1);
    };
    g.append(reset);
    tidy();
    count();
  };
  // earned paint can be tried on here before it's won; riding needs the real thing
  const rider = g => {
    let look = store.team || 0;
    const list = el('<div class="paints"></div>'),
      told = el('<p class="earn"></p>'),
      pick = i => {
        look = i;
        const t = PAINTS[i],
          w = t.need && price(t);
        [...list.children].forEach((b, k) => b.classList.toggle('on', k === i));
        if (owned(t)) {
          store.team = i;
          save();
        }
        told.textContent = !t.need
          ? ''
          : owned(t)
            ? `${t.title} paint, earned`
            : `${t.title} paint. To earn it: ${w[0].toLowerCase()}${w.slice(1)}`;
        now(look);
      };
    PAINTS.forEach((t, i) => {
      const ok = owned(t),
        b = el(
          `<button aria-label="${t.title || `Colours ${i + 1}`}" class="${ok ? '' : 'locked'}">${[t.main, t.second, t.accent].map(c => `<i style="background:${c}"></i>`).join('')}${ok ? '' : sign('lock')}</button>`,
        );
      b.onclick = () => pick(i);
      list.append(b);
    });
    g.append(list, told);
    pick(look);
    line(
      g,
      'number',
      'Your number',
      step(
        () => store.num || PAINTS[store.team || 0].num,
        d => {
          store.num = (((store.num || PAINTS[store.team || 0].num) + d + 98) % 99) + 1;
          clearTimeout(late);
          late = setTimeout(now, 350, look);
        },
        v => String(v),
      ),
    );
    const f = el(
      '<input class="tag" maxlength="12" autocomplete="off" autocapitalize="words" spellcheck="false" placeholder="You" aria-label="Name on your leathers">',
    );
    f.value = store.tag || '';
    f.onchange = () => {
      store.tag = f.value.trim().slice(0, 12);
      save();
      now(look);
    };
    f.onkeydown = e => {
      e.stopPropagation();
      if (e.key === 'Enter') f.blur();
    };
    line(g, 'tag', 'Name on your leathers', f);
  };
  const { show } = page(
    'Garage',
    [
      ['bike', 'Bike', bike, 'Who built it, and how big'],
      ['spanner', 'Setup', parts, 'Each change is a trade'],
      ['person', 'Rider', rider, 'Colours, number and name'],
    ],
    {
      cls: 'garage',
      done: () => {
        clearTimeout(late);
        done?.();
      },
    },
  );
}
