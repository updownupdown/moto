// Challenges: one famous stretch of road against the clock, or a short race with a job to do. Built for a spare minute.
import { targets } from './race.js';
export const DARES = [
  {
    id: 'arrabbiata',
    name: 'Arrabbiata',
    track: 'mugello',
    from: 2210,
    to: 2960,
    about: 'Two blind uphill rights, flat out if you dare',
  },
  {
    id: 'eau',
    name: 'Eau Rouge',
    track: 'spa',
    from: 520,
    to: 1620,
    about: 'Down the hill, through the dip and up the other side',
  },
  { id: 'dip', name: 'The first dip', track: 'portimao', from: 230, to: 1150, about: 'Turn one falls away beneath you' },
  { id: 'esses', name: 'The esses', track: 'cota', from: 700, to: 1950, about: 'Side to side, seven corners in a row' },
  {
    id: 'charge',
    name: 'Charge',
    track: 'catalunya',
    race: 1,
    laps: 1,
    slot: 11,
    rivals: 11,
    goal: [8, 5, 3],
    about: 'One lap from last place on the grid',
  },
  {
    id: 'downhill',
    name: 'Downhill rights',
    track: 'spielberg',
    from: 3380,
    to: 4200,
    about: 'The last two corners decide the lap',
  },
  { id: 'long', name: 'The long left', track: 'istanbul', from: 2200, to: 2900, about: 'One corner, four apexes' },
  { id: 'becketts', name: 'Becketts', track: 'silverstone', from: 640, to: 1560, about: 'Five bends that tighten as you go' },
  {
    id: 'hold',
    name: 'Hold them off',
    track: 'spielberg',
    race: 1,
    laps: 2,
    slot: 0,
    rivals: 11,
    goal: [4, 2, 1],
    about: 'Start first, two laps, stay there',
  },
  { id: 'island', name: 'Wet island', track: 'montreal', from: 1310, to: 2400, wet: 1, about: 'Kerbs, walls and standing water' },
  { id: 'maze', name: 'The maze', track: 'sepang', from: 2160, to: 3420, about: 'Every corner sets up the next' },
  {
    id: 'ess',
    name: 'The downhill S',
    track: 'interlagos',
    from: 170,
    to: 1050,
    late: 1,
    about: 'Drop left, flick right, then full gas',
  },
  {
    id: 'rain',
    name: 'Rain charge',
    track: 'silverstone',
    race: 1,
    laps: 1,
    slot: 11,
    rivals: 11,
    wet: 1,
    goal: [8, 5, 3],
    about: 'One wet lap from the back',
  },
  {
    id: 'stadium',
    name: 'Last sector',
    track: 'catalunya',
    from: 3230,
    to: 4480,
    about: 'Two tight ones, then two on the throttle',
  },
  {
    id: 'lights',
    name: 'Under the lights',
    track: 'lusail',
    from: 3370,
    to: 4420,
    night: 1,
    about: 'Three fast rights and a sting on the end',
  },
  {
    id: 'night',
    name: 'Night sprint',
    track: 'lusail',
    night: 1,
    race: 1,
    laps: 2,
    slot: 6,
    rivals: 11,
    goal: [5, 3, 1],
    about: 'Two laps from the middle of the pack',
  },
  { id: 'parabolica', name: 'Parabolica', track: 'monza', from: 4500, to: 5480, about: 'From top speed into one long right' },
  {
    id: 'minerali',
    name: 'Acque Minerali',
    track: 'imola',
    from: 2230,
    to: 3190,
    about: 'Over the crest, down the valley, back up',
  },
  {
    id: 'adelaide',
    name: 'Adelaide',
    track: 'magnycours',
    from: 1150,
    to: 1800,
    about: 'Flat out, then the slowest hairpin in the game',
  },
  {
    id: 'chicane',
    name: 'Chicane and out',
    track: 'estoril',
    from: 3080,
    to: 4150,
    about: 'Walking pace, then a corner that never ends',
  },
  {
    id: 'tow',
    name: 'In the tow',
    track: 'monza',
    cls: '250',
    race: 1,
    laps: 1,
    slot: 11,
    rivals: 11,
    goal: [8, 5, 2],
    about: 'One lap on the 250, where the slipstream is everything',
  },
  {
    id: 'momentum',
    name: 'Momentum',
    track: 'portimao',
    cls: '250',
    from: 3250,
    to: 4350,
    about: 'Sixty horsepower: every bit of speed you lose stays lost',
  },
  {
    id: 'triple',
    name: 'Middle of the pack',
    track: 'silverstone',
    cls: '765',
    race: 1,
    laps: 2,
    slot: 7,
    rivals: 11,
    goal: [6, 3, 1],
    about: 'Two laps on the 765, from eighth place',
  },
  {
    id: 'hill',
    name: 'Uphill battle',
    track: 'spielberg',
    cls: '765',
    from: 230,
    to: 1500,
    about: 'A short braking zone, then the long climb on the 765',
  },
  {
    id: 'banking',
    name: 'The banking',
    track: 'zandvoort',
    from: 560,
    to: 1420,
    about: 'Eighteen degrees of tilt: pick the high line and trust it',
  },
  {
    id: 'mineshaft',
    name: 'Mineshaft',
    track: 'kyalami',
    from: 2700,
    to: 3860,
    about: 'Over the top, then straight down the hill',
  },
  {
    id: 'scurves',
    name: 'The S curves',
    track: 'suzuka',
    from: 780,
    to: 1950,
    about: 'Five corners uphill in one breath: miss one and you miss them all',
  },
  {
    id: 'boot',
    name: 'Into the boot',
    track: 'watkinsglen',
    from: 2560,
    to: 4160,
    about: 'Down to the toe, back up to the heel',
  },
  {
    id: 'eifel',
    name: 'Eifel weather',
    track: 'nurburgring',
    race: 1,
    wet: 1,
    laps: 1,
    slot: 9,
    rivals: 11,
    goal: [7, 4, 2],
    about: 'One lap in the rain, from tenth place',
  },
  {
    id: 'snail',
    name: 'The snail',
    track: 'shanghai',
    from: 60,
    to: 1000,
    about: 'A corner that keeps tightening, then two that let you out',
  },
  {
    id: 'signes',
    name: 'Signes',
    track: 'ricard',
    from: 3250,
    to: 4600,
    about: 'Flat out down the Mistral, and hardly any brake at the end of it',
  },
  {
    id: 'carnival',
    name: 'Carnival',
    track: 'rio',
    race: 1,
    dawn: 1,
    laps: 2,
    slot: 11,
    rivals: 11,
    goal: [6, 3, 1],
    about: 'Two morning laps in Rio, from the back to the front',
  },
  {
    id: 'midnight',
    name: 'Midnight at Ise Bay',
    track: 'suzuka',
    race: 1,
    night: 1,
    laps: 2,
    slot: 8,
    rivals: 11,
    goal: [6, 3, 1],
    about: 'Two laps under floodlights, from ninth place',
  },
  {
    id: 'pouhon',
    name: 'Pouhon in the dark',
    track: 'spa',
    night: 1,
    from: 3330,
    to: 4180,
    about: 'Downhill into the fast double left, lit by the masts',
  },
];
// one more race that changes every day: circuit, weather and grid place are drawn from the date, the same for everyone
let day = null;
export function today(ids, date = new Date()) {
  const id = `day-${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  if (day?.id === id) return day;
  let h = 2166136261;
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const R = () => {
    h = Math.imul(h ^ (h >>> 15), 2246822519);
    h = Math.imul(h ^ (h >>> 13), 3266489917);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
  R();
  const track = ids[(R() * ids.length) | 0],
    w = R(),
    slot = 5 + ((R() * 7) | 0),
    late = w > 0.7 && w < 0.8,
    dawn = w >= 0.8 && w < 0.9,
    night = w >= 0.9 || (track === 'lusail' && w >= 0.26 && w <= 0.7), // under lights a plain dry race is a night race
    wet = w < 0.26;
  const c = R(),
    cls = c < 0.4 ? '1000' : c < 0.7 ? '765' : '250';
  const nth = `${slot + 1}th`;
  return (day = {
    id,
    name: 'Today’s race',
    daily: 1,
    track,
    cls,
    race: 1,
    laps: 2,
    slot,
    rivals: 11,
    wet: wet ? 1 : 0,
    late: late ? 1 : 0,
    dawn: dawn ? 1 : 0,
    night: night ? 1 : 0,
    goal: [Math.round(slot * 0.75), Math.round(slot * 0.45), Math.max(1, Math.round(slot * 0.2))],
    about: `Two ${wet ? 'wet ' : late ? 'evening ' : dawn ? 'morning ' : night ? 'floodlit ' : ''}laps on the ${cls}, from ${nth} place`,
  });
}
export const dareKey = (d, level) => `${d.id}.${level}`;
// medal goals: times for a stretch (its share of the lap goals), places for a race
export function dareGoals(d, race) {
  if (d.race) return d.goal;
  const k = race.refBetween(d.from, d.to) / race.refBetween(0, race.track.len);
  return targets(race.track, race.level, d.wet, d.cls).map(t => t * k);
}
export const dareMedal = (goals, x) => goals.reduce((n, g) => n + (x <= g + 1e-9 ? 1 : 0), 0);
// the clock for a stretch: rolls in before the start, stops at the end
export class Stretch {
  constructor(d, race) {
    this.d = d;
    this.r = race;
    this.goals = dareGoals(d, race);
    this.t = null;
    this.done = 0;
    const b = race.me.b,
      L = race.track,
      at = s => Math.round(L.wrap(s) / L.ds) % L.n;
    // roll in from a straight piece of road, not half-way round a corner
    let s = d.from - 210;
    for (let k = 0, q = s, least = 1; k < 60 && least > 0.003; k++, q -= 6) {
      const bend = Math.max(...[0, 20, 40, 60, 80].map(e => Math.abs(L.kl[at(q + e)])));
      if (bend < least) {
        least = bend;
        s = q;
      }
    }
    const i = at(s);
    b.reset(s, L.lerp(L.off, s), Math.min(62, race.refLap[i] * 0.8));
    b.psi += Math.atan((L.lerp(L.off, s + 6) - L.lerp(L.off, s - 6)) / 12); // pointing along the racing line
    this.base = s;
    race.me.prog0 = s;
    race.me.prog = s;
    race.me.lap = 1;
  }
  // returns 'go', 'done' or 'fail' at the moment it happens
  tick() {
    if (this.done) return null;
    const r = this.r,
      b = r.me.b,
      s = this.base + b.dist;
    this.s = s;
    if (this.t === null) {
      if (s >= this.d.from) {
        this.t0 = r.t - (s - this.d.from) / Math.max(b.vx, 1);
        this.t = r.t - this.t0;
        return 'go';
      }
      if (b.crashed) return this.end('fail');
      return null;
    }
    this.t = r.t - this.t0;
    this.slowest = Math.min(this.slowest ?? 999, b.vx);
    this.out = b.vx;
    if (s >= this.d.to) {
      this.t -= (s - this.d.to) / Math.max(b.vx, 1);
      return this.end('done');
    }
    if (b.crashed) return this.end('fail');
    if (Math.abs(b.p.d) > r.track.hw + 1.6) return this.end('wide');
    if (this.t > 180) return this.end('fail');
    return null;
  }
  end(k) {
    this.done = k;
    return k;
  }
  // the slowest and the last speed of this run, and of a gold one, in metres a second
  speeds() {
    const { from, to } = this.d,
      L = this.r.track,
      k = this.r.refBetween(from, to) / this.goals[2],
      at = s => this.r.refLap[Math.round(L.wrap(s) / L.ds) % L.n] * k;
    let low = 999;
    for (let s = from; s <= to; s += L.ds) low = Math.min(low, at(s));
    return [this.slowest, low, this.out, at(to)];
  }
  // seconds behind (+) or ahead (-) of the gold pace right now
  gap() {
    const f = this.r.refBetween(this.d.from, Math.max(this.d.from, this.s)) / this.r.refBetween(this.d.from, this.d.to);
    return this.t === null ? null : this.t - this.goals[2] * f;
  }
}
