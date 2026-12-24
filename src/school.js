// Riding school: six short lessons, each about one skill, scored by the thing it teaches and not by the clock.
import { Stretch } from './dares.js';
import { store } from './store.js';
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
      [
        -6,
        'Now',
        'Right thumb down to the white mark, and stay with it',
        {
          easy: 'Right thumb all the way down, and hold it',
          tip: 'Tip the phone towards you up to the white mark, and stay with it',
          tipEasy: 'Tip the phone well towards you, and hold it',
        },
      ],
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
      [4385, '', 'Lean in and hold it there, with a little gas', { turn: 'Turn the phone, hold it there, and add a little gas' }],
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
      [
        3530,
        'Gas',
        'Follow the white mark up as the bike stands up',
        {
          easy: 'Slide up bit by bit as the bike stands up',
          tip: 'Tip the phone away little by little, and follow the white mark up',
          tipEasy: 'Tip the phone away little by little as the bike stands up',
        },
      ],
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
      [
        1000,
        '',
        'Smooth from side to side. Being early beats being fast',
        { turn: 'Turn the phone smoothly from side to side, and start early' },
      ],
    ],
  },
  {
    id: 'school-trail',
    name: 'Lesson 5: braking into the corner',
    track: 'mugello',
    from: 440,
    to: 800,
    lesson: 'trail',
    unit: 'm',
    more: 1,
    aids: { brake: 0 },
    about: 'Keep some brake on while you lean in: the loaded front tyre turns the bike quicker',
    hints: [
      [250, 'Braking into the corner', 'Brake hard while upright, as you know it'],
      [
        560,
        '',
        'Now lean in and let the brake off slowly, not all at once',
        { tip: 'Now lean in, and bring the phone back to the middle slowly' },
      ],
    ],
  },
  {
    id: 'school-slide',
    name: 'Lesson 6: sliding',
    track: 'mugello',
    from: 4400,
    to: 4860,
    lesson: 'slide',
    unit: 'm',
    more: 1,
    aids: { steer: 0, guard: 0, brake: 0 },
    about: 'Break the rear loose with a little gas, and hold it there for as many metres as you can',
    hints: [
      [4195, 'Sliding', 'Settle into the long left first, at a calm pace'],
      [
        4450,
        '',
        'Add gas until the rear steps out, then hold that much',
        { tip: 'Tip the phone away until the rear steps out, then hold it there' },
      ],
    ],
  },
];
// bronze, silver and gold for a lesson. The braking distances follow from the speed at the line
export function marks(d, race, v) {
  const at = race.refLap[Math.round(race.track.wrap(d.lesson === 'brake' ? d.from : d.to) / race.track.ds) % race.track.n];
  if (d.lesson === 'brake') {
    v ||= at * 0.9; // before riding: a fair guess
    const D = ((v * v - 625) / 31) * (race.level === 'rookie' ? 1.08 : 1);
    return [1.45 * D + 0.35 * v, 1.18 * D + 0.18 * v, 1.1 * D + 0.08 * v];
  }
  return {
    lean: [1.5, 3.5, 6],
    drive: [0.8, 0.88, 0.94].map(f => Math.round(at * 3.6 * f)),
    link: [2.5, 1.6, 0.9],
    trail: [45, 90, 130],
    slide: race.level === 'elite' ? [6, 13, 22] : [25, 60, 95],
  }[d.lesson];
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
    if (d.lesson === 'slide') race.me.b.a.tc = Math.min(race.me.b.a.tc, 0.6); // full traction control would not let it slide
  }
  // the next thing to say, when it is due
  hint() {
    const h = this.d.hints[this.k];
    if (!h || this.base + this.r.me.b.dist < h[0]) return null;
    this.k++;
    // the words fit the level and the control in use: a thumb, or the phone itself
    const { easy, tip, tipEasy, turn } = h[3] || {},
      calm = this.r.level === 'rookie',
      { pitch, lean } = store.set;
    return [h[0], h[1], (pitch && ((calm && tipEasy) || tip)) || (lean && turn) || (calm && !pitch && easy) || h[2]];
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
    else if (L === 'trail') {
      if (b.brk > 0.1 && Math.abs(b.phi) > 0.4 && b.vx > 14) this.x += b.vx * dt;
    } else if (L === 'slide') {
      if (b.usedR > 1.12 && b.thr > 0.15 && Math.abs(b.vy) > 0.05 * b.vx && b.vx > 14) this.x += b.vx * dt;
    } else {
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
    return (this.d.lesson === 'link' || this.d.lesson === 'trail') && this.t > this.goals[0] * 1.12;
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
  if (d.lesson === 'trail' || d.lesson === 'slide') return `${Math.round(x)} m`;
  return `${x.toFixed(1)} ${d.unit}`;
};
