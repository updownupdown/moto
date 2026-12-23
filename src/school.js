// Riding school: four short lessons, each about one skill, scored by the thing it teaches and not by the clock.
import { Stretch } from './dares.js';
export const SCHOOL = [
  {
    id: 'school-brake',
    name: 'Lesson 1: braking',
    track: 'catalunya',
    from: 0,
    to: 580,
    lesson: 'brake',
    unit: 'm',
    aids: { brake: 0 },
    about: 'From the start line, slow to 90 km/h in as few metres as you can',
    hints: [
      [-190, 'Braking', 'Stay on the gas until you reach the start line'],
      [-6, 'Now', 'Right thumb all the way down, and hold it'],
    ],
  },
  {
    id: 'school-lean',
    name: 'Lesson 2: leaning',
    track: 'mugello',
    from: 4375,
    to: 4700,
    lesson: 'lean',
    unit: 's',
    more: 1,
    about: 'One long left: hold more than 40 degrees of lean for as long as you can',
    hints: [
      [4195, 'Leaning', 'Slow down first. The bike turns by leaning, not by steering'],
      [4385, '', 'Lean in and hold it there, with a little gas'],
    ],
  },
  {
    id: 'school-drive',
    name: 'Lesson 3: gas',
    track: 'estoril',
    from: 3350,
    to: 4000,
    lesson: 'drive',
    unit: 'km/h',
    more: 1,
    about: 'Leave the last corner fast: only your speed far down the straight counts',
    hints: [
      [3080, 'Gas', 'Enter calmly. The exit is what counts'],
      [3530, '', 'Slide up bit by bit as the bike stands up'],
    ],
  },
  {
    id: 'school-link',
    name: 'Lesson 4: linking corners',
    track: 'suzuka',
    from: 820,
    to: 1430,
    lesson: 'link',
    unit: 'm',
    about: 'Four corners in a row: stay close to the marked line, at a fair pace',
    hints: [
      [600, 'Linking corners', 'Look past this corner to the next one'],
      [1000, '', 'Smooth from side to side. Being early beats being fast'],
    ],
  },
];
// bronze, silver and gold for a lesson. The braking distances follow from the speed at the line
export function marks(d, race, v) {
  const at = race.refLap[Math.round(race.track.wrap(d.lesson === 'brake' ? d.from : d.to) / race.track.ds) % race.track.n];
  if (d.lesson === 'brake') {
    v ||= at * 0.9; // before riding: a fair guess
    const D = (v * v - 625) / 27;
    return [1.6 * D + 0.4 * v, 1.3 * D + 0.2 * v, 1.12 * D + 0.1 * v];
  }
  return { lean: [1.5, 3.5, 6], drive: [0.8, 0.88, 0.94].map(f => Math.round(at * 3.6 * f)), link: [2.5, 1.6, 0.9] }[d.lesson];
}
export class Lesson extends Stretch {
  constructor(d, race) {
    super(d, race);
    this.k = 0;
    this.x = 0;
    this.sum = 0;
    this.n = 0;
    race.line = 2; // the line is always drawn at school
    this.marks = marks(d, race);
  }
  // the next thing to say, when it is due
  hint() {
    const h = this.d.hints[this.k];
    if (!h || this.base + this.r.me.b.dist < h[0]) return null;
    this.k++;
    return h;
  }
  tick() {
    const b = this.r.me.b,
      L = this.d.lesson,
      dt = this.r.t - (this.was ?? this.r.t);
    this.was = this.r.t;
    const e = super.tick();
    if (this.t === null || (e && e !== 'go' && e !== 'done')) return e;
    if (L === 'brake') {
      if (e === 'go') {
        this.marks = marks(this.d, this.r, b.vx);
      }
      this.x = this.s - this.d.from;
      if (b.vx < 25 && !this.done) return this.end('done');
      if (e === 'done') this.x = 999;
    } else if (L === 'lean') {
      this.now = Math.abs(b.phi) > 0.698 ? (this.now || 0) + dt : 0;
      this.x = Math.max(this.x, this.now);
    } else if (L === 'drive') this.x = b.vx * 3.6;
    else {
      this.sum += Math.abs(b.p.d - this.r.track.lerp(this.r.track.off, b.p.s)) * b.vx * dt;
      this.n += b.vx * dt;
      this.x = this.n ? this.sum / this.n : 0;
    }
    return e;
  }
  get medal() {
    const m = this.marks.filter(g => (this.d.more ? this.x >= g : this.x <= g)).length;
    return this.slow ? Math.min(m, 1) : m;
  }
  // creeping round is no way to win
  get slow() {
    return this.d.lesson === 'link' && this.t > this.goals[0] * 1.12;
  }
  gap() {
    return null;
  }
}
// a score with its unit, in the player's own units
export const score = (d, x, mph) => {
  if (!d.lesson) return `${x.toFixed(2)} s`;
  if (d.unit === 'km/h') return mph ? `${Math.round(x / 1.609)} mph` : `${Math.round(x)} km/h`;
  if (d.lesson === 'brake') return x > 900 ? 'Too far' : `${Math.round(x)} m`;
  return `${x.toFixed(1)} ${d.unit}`;
};
