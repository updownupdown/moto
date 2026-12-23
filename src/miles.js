// Milestones: small long-term goals, checked when a lap or a race ends. Each one is kept once reached.
import { store, save, rank } from './store.js';
import { CLASSES } from './classes.js';
import { LEVELS } from './bike.js';
import { DARES } from './dares.js';
import { SCHOOL } from './school.js';
import { SPECIAL } from './gfx/teams.js';
const RANK = Object.keys(LEVELS),
  kmh = v => v * 3.6,
  mph = () => store.set.units === 'mph';
const win = c => c.end && c.P === 1 && c.n > 4; // a real field, not a duel
export const MILES = [
  ['first', 'Finish a race', c => c.end],
  ['podium', 'Finish on the podium', c => c.end && c.P <= 3 && c.n > 4],
  ['win', 'Win a race against five or more', win],
  ['clean', 'Win without leaving the track or falling', c => win(c) && !c.me.ever],
  ['close', 'Win by less than a quarter of a second', c => win(c) && c.margin < 0.25],
  ['quick', 'Set the fastest lap of a race', c => c.end && c.n > 4 && c.race.quickId === c.me.id],
  ['six', 'Gain six places in one race', c => c.end && c.me.stat.up >= 6],
  ['rain', 'Win in the rain', c => win(c) && c.race.rain > 0.5 && !c.race.mixed],
  ['mixed', 'Win a race with changing weather', c => win(c) && c.race.mixed],
  ['sunset', 'Win at sunset', c => win(c) && c.late],
  ['morning', 'Win on a misty morning', c => win(c) && c.dawn],
  ['night', 'Win under the lights at Lusail', c => win(c) && c.race.track.id === 'lusail'],
  ['pro', 'Win on Pro', c => win(c) && c.rank >= 2],
  ['elite', 'Win on Elite', c => win(c) && c.rank >= 3],
  ['small', 'Win on the 250', c => win(c) && c.race.spec.id === '250'],
  ['middle', 'Win on the 765', c => win(c) && c.race.spec.id === '765'],
  ['soft', 'Win on soft tyres on Club or above', c => win(c) && c.race.choice && c.me.tyre === 'soft'],
  ['hard', 'Win on hard tyres on Club or above', c => win(c) && c.race.choice && c.me.tyre === 'hard'],
  ['manual', 'Win with manual gears', c => win(c) && store.set.gears === 'manual'],
  ['helmet', 'Win in helmet view', c => win(c) && store.set.cam === 2 && !c.me.swapped],
  ['long', 'Finish a race of ten laps or more', c => c.end && c.race.laps >= 10],
  ['lean', 'Lean past 57 degrees', c => c.me.stat.lean > 0.9948],
  ['fast', () => `Reach ${mph() ? '205 mph' : '330 km/h'}`, c => kmh(c.me.stat.v) >= 330],
  ['wheelie', 'Hold a wheelie for two seconds', c => (c.me.stat.wh || 0) >= 2],
  ['school', 'Win a medal in all four lessons', () => SCHOOL.every(d => RANK.some(l => store.dares[`${d.id}.${l}`]?.m))],
  ['dares', 'Win a medal in every challenge', () => DARES.every(d => RANK.some(l => store.dares[`${d.id}.${l}`]?.m))],
  [
    'tengold',
    'Win gold in ten challenges',
    () => DARES.filter(d => RANK.some(l => store.dares[`${d.id}.${l}`]?.m > 2)).length >= 10,
  ],
  ['ghost', 'Beat your own ghost', c => c.ghost],
  ['pole', 'Qualify first for a season round', c => c.pole],
  ['champ', 'Win a season', c => c.champ],
  ['all', 'Set a time at every circuit', c => c.tracks && c.tracks.every(t => timed(t.id))],
  ['medals', 'Win a medal at every circuit', c => c.tracks && c.tracks.every(t => top(t.id) > 0)],
  ['golds', 'Win gold at every circuit', c => c.tracks && c.tracks.every(t => top(t.id) > 2)],
  ['km', () => `Ride ${mph() ? '300 miles' : '500 km'}`, () => (store.km || 0) >= (mph() ? 482.8 : 500)],
];
const KEYS = RANK.flatMap(l => Object.keys(CLASSES).map(c => rank(l, c))), // any level, any bike
  timed = id => KEYS.some(k => store.best[`${id}.${k}`]),
  top = id => Math.max(0, ...KEYS.map(k => store.best[`${id}.${k}`]?.m || 0));
// can this paint be used yet, and if not, what earns it
export const owned = p => !p.need || !!store.miles[p.need];
export const price = p => label(MILES.find(m => m[0] === p.need));
export const label = m => (typeof m[1] === 'function' ? m[1]() : m[1]);
// returns the names of the goals just reached
export function check(c) {
  c.rank = RANK.indexOf(c.race?.level);
  const got = [];
  got.paint = [];
  for (const m of MILES)
    if (!store.miles[m[0]]) {
      let ok = false;
      try {
        ok = m[2](c);
      } catch {}
      if (ok) {
        store.miles[m[0]] = 1;
        got.push(label(m));
        const p = SPECIAL.find(p => p.need === m[0]);
        if (p) got.paint.push(p.title);
      }
    }
  if (got.length) save();
  return got;
}
