// Full races with an automatic player: spread of the field, falls, contacts, overtakes.
import fs from 'fs';
import { Track } from '../src/track.js';
import { Race } from '../src/race.js';
import { Pilot } from '../src/pilot.js';
import { TEAMS } from '../src/gfx/teams.js';
const ids = (process.argv[2] || 'mugello').split(','),
  level = process.argv[3] || 'club',
  laps = +(process.argv[4] || 2),
  wet = +(process.argv[5] || 0);
for (const id of ids) {
  const t = new Track(JSON.parse(fs.readFileSync(new URL(`../src/data/tracks/${id}.json`, import.meta.url)))),
    r = new Race(t, { mode: 'race', level, laps, rivals: 11, teams: TEAMS, wet, cls: process.env.CLS || '1000' });
  r.auto = new Pilot(r.me.b, { profile: r.refLap });
  let T = 0,
    falls = {},
    touch = 0,
    passes = 0,
    prev = null,
    off = 0;
  const t0 = performance.now(),
    was = new Map(),
    tl = [];
  while (T < 420 * Math.max(1, laps / 2) && !r.riders.every(x => x.done)) {
    r.update(1 / 60, { steer: 0, thr: 0, brk: 0 });
    T += 1 / 60;
    for (const e of r.events) if (e[0] === 'touch') touch++;
    r.events.length = 0;
    for (const x of r.riders) {
      if (x.b.crashed && !was.get(x)) {
        const k = x.b.crashed + (x.me ? '*' : '');
        falls[k] = (falls[k] || 0) + 1;
        tl.push(`${x.b.p.s | 0}`);
      }
      was.set(x, !!x.b.crashed);
      if (Math.abs(x.b.p.d) > t.hw + 0.8) off += 1 / 60;
    }
    if (r.phase !== 'grid' && r.t > 15) {
      const o = r.order.map(x => x.id).join();
      if (prev && o !== prev) passes++;
      prev = o;
    }
  }
  const L = r.order[0],
    Z = r.order[r.order.length - 1];
  console.log(
    id.padEnd(11),
    level,
    'winner',
    L.team.name,
    L.time.toFixed(1),
    'last',
    (Z.time - L.time).toFixed(1),
    'me P' + r.me.pos,
    'best laps',
    Math.min(...r.riders.map(x => x.best)).toFixed(1),
    Math.max(...r.riders.map(x => x.best)).toFixed(1),
    'falls',
    JSON.stringify(falls),
    tl.join(','),
    'touch',
    touch,
    'passes',
    passes,
    'off',
    off.toFixed(0),
    'cpu',
    ((performance.now() - t0) / T / 10).toFixed(2) + '%',
  );
}
