// A clumsy human stand-in: 150-200 ms late, noisy thumbs, coarse braking. Tells us how forgiving each level is.
import fs from 'fs';
import { Track } from '../src/track.js';
import { Bike, LEVELS, STEP } from '../src/bike.js';
import { CLASSES } from '../src/classes.js';
import { Race } from '../src/race.js';
import { TEAMS } from '../src/gfx/teams.js';
import { store } from '../src/store.js';
if (process.env.SETUP) store.setup[process.env.CLS || '1000'] = JSON.parse(process.env.SETUP); // garage settings, such as {"gears":2}
globalThis.localStorage = { getItem() {}, setItem() {} };
const ids = (process.argv[2] || 'mugello,catalunya,cota,portimao').split(','),
  lv = (process.argv[3] || 'rookie,club,pro,elite').split(','),
  skill = +(process.argv[4] || 0.8),
  wet = +(process.argv[5] || 0);
const cl = (x, a, b) => (x < a ? a : x > b ? b : x);
let seed = 5;
const rnd = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647 - 0.5;
};
Math.random = () => rnd() + 0.5; // the same rider every time
for (const id of ids) {
  const t = new Track(JSON.parse(fs.readFileSync(new URL(`../src/data/tracks/${id}.json`, import.meta.url))));
  for (const l of lv) {
    const r = new Race(t, { mode: 'trial', level: l, teams: TEAMS, wet, cls: process.env.CLS || '1000' }),
      b = r.me.b,
      q = [],
      falls = {},
      late = [];
    let T = 0,
      ns = 0,
      nb = 0,
      off = 0,
      slide = 0,
      calm = 0,
      was = false,
      s2 = 0,
      th = 0,
      br = 0;
    while (T < 300 && r.me.laps.length < 2) {
      T += 1 / 60;
      if (Math.random() < 0.08) ns = rnd() * 0.22;
      if (Math.random() < 0.03) nb = rnd() * 0.3;
      const lm = 1.1,
        lean = b.lineLean(0, 0.8, 1.0),
        need = r.needBrake(b, skill * (1 + nb * 0.1));
      q.push([cl((lean / lm) * (1 - LEVELS[l].steer * 0.5) + ns, -1, 1), need]);
      const [st, nd] = q.length > 10 ? q.shift() : [0, 0];
      s2 += (st - s2) * 0.35;
      if (nd > 7.5) br = cl(nd / 13, 0.3, 1);
      else if (nd < 4.5) br = 0;
      const lk = Math.abs(b.phi) / 1.1;
      const vt = t.lerp(r.refLap, b.p.s + b.vx * 0.3) * skill;
      th = br ? 0 : cl((vt - b.vx) * 0.18, 0, 1 - lk * 0.35);
      // a quarter of a second after a slide starts, both thumbs ease off
      late.push(Math.max(b.usedF, b.usedR) > 1.3 ? 1 : 0);
      if (late.length > 15) calm += (late.shift() - calm) * 0.12;
      r.update(1 / 60, { steer: s2 * (1 - 0.22 * calm), thr: th * (1 - 0.6 * calm), brk: br * (1 - 0.5 * calm) });
      if (b.crashed && !was) falls[b.crashed] = (falls[b.crashed] || 0) + 1;
      was = !!b.crashed;
      if (Math.abs(b.p.d) > t.hw + 0.5) off += 1 / 60;
      if (b.usedR > 1.1) slide += 1 / 60;
      r.events.length = 0;
    }
    console.log(
      id.padEnd(11),
      l.padEnd(7),
      r.me.laps.map(x => x.toFixed(1)).join(' '),
      'ref',
      r.refTime.toFixed(1),
      'falls',
      JSON.stringify(falls),
      'off',
      off.toFixed(1),
      'slide',
      slide.toFixed(1),
    );
  }
}
