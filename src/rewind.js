// A second chance: the last few seconds of a race are kept in memory, so a fall can be undone. The race runs backwards on screen,
// then carries on from a moment before the mistake. Every rider goes back, not only the player.
const EVERY = 0.2, // seconds of race between two kept moments
  SHOW = 0.95, // seconds the picture takes to run backwards
  BACK = 4, // how long before the fall to start again
  { atan2, cos, floor, hypot, max, min, sin } = Math;
// plain values are copied field by field; these hold objects and are looked after by hand
const HELD = new Set(['pacing', 'rider', 'stat', 'pilot', 'auto', 'rec', 'mp']);
const names = o => Object.keys(o).filter(k => !HELD.has(k) && (o[k] === null || !/object|function/.test(typeof o[k])));

export class Rewind {
  // left: how often it may be used, keep: how many seconds are remembered
  constructor(race, left, keep = 9) {
    this.keep = keep / EVERY;
    this.race = race;
    this.left = left;
    this.used = 0;
    this.at = -99; // race time of the latest fall
    this.run = null;
    // each group is an object and the names of its plain fields; a kept moment is one long list of their values
    this.groups = [race, ...race.riders.flatMap(r => [r, r.b, r.b.p, r.b.ty, r.pilot])].filter(Boolean).map(o => [o, names(o)]);
    this.f = [];
    this.spare = [];
  }
  // call once per frame while the race runs
  push() {
    const { race, f } = this,
      me = race.me;
    if (!this.left || race.phase !== 'go' || race.auto || race.t < 0.5) return;
    if (me.b.crashed && me.b.crashT < 0.1) this.at = race.t;
    if (f.length && race.t - f[f.length - 1].t < EVERY) return;
    const m = this.spare.pop() || (f.length >= this.keep ? f.shift() : { v: [] });
    m.t = race.t;
    let i = 0;
    for (const [o, k] of this.groups) for (const n of k) m.v[i++] = o[n];
    m.mp = race.mp && { ...race.mp };
    m.stat = me.stat && { ...me.stat };
    m.sect = me.sect.slice();
    m.laps = race.riders.map(r => r.laps.length);
    m.thrown = race.riders.map(r => r.b.rider && { ...r.b.rider });
    f.push(m);
  }
  put(m) {
    const { race } = this;
    let i = 0;
    for (const [o, k] of this.groups) for (const n of k) o[n] = m.v[i++];
    race.mp = m.mp && { ...m.mp };
    race.me.stat = m.stat && { ...m.stat };
    race.me.sect = m.sect.slice();
    race.riders.forEach((r, j) => {
      r.laps.length = min(r.laps.length, m.laps[j]);
      r.b.rider = m.thrown[j] && { ...m.thrown[j] };
    });
    race.order.sort((a, b) => a.pos - b.pos);
  }
  // may the player go back now? After a fall the offer stands until a moment after rejoining
  get offered() {
    const t = this.race.t - this.at;
    return this.ready && t > 0.45 && t < 6.5;
  }
  get ready() {
    return this.left > 0 && !this.run && !this.race.me.done && this.f.length > 8;
  }
  start() {
    if (!this.ready) return false;
    const { race, f } = this,
      to = (race.t - this.at < 6.5 ? this.at : race.t) - BACK;
    let i = 0;
    while (i < f.length - 1 && f[i + 1].t <= to) i++;
    this.run = { u: 0, a: f.length - 1, b: i };
    return true;
  }
  // one frame of running backwards; true once the race can go on
  tick(dt) {
    const { run, race, f } = this;
    run.u = min(1, run.u + dt / SHOW);
    const e = run.u * run.u * (3 - 2 * run.u),
      x = run.a + (run.b - run.a) * e,
      i = min(floor(x), f.length - 1),
      u = x - i;
    this.put(f[i]);
    if (run.u < 1) {
      if (u > 0 && f[i + 1]) this.blend(f[i + 1], u);
      return false;
    }
    this.spare.push(...f.splice(run.b + 1));
    this.run = null;
    this.left--;
    this.used++;
    this.at = -99;
    race.events.length = 0;
    race.me.ever = race.me.again = true;
    return true;
  }
  // between two kept moments, slide every bike part of the way to the later one
  blend(m, u) {
    let i = 0;
    for (const [o, k] of this.groups) {
      if (o.psi !== undefined) {
        const g = n => m.v[i + k.indexOf(n)],
          x = g('x') - o.x,
          z = g('z') - o.z,
          t = g('psi') - o.psi;
        if (hypot(x, z) < 6 + max(o.vx, 0) * EVERY * 2) {
          o.x += x * u;
          o.z += z * u;
          o.y += (g('y') - o.y) * u;
          o.psi += atan2(sin(t), cos(t)) * u;
          o.phi += (g('phi') - o.phi) * u;
          o.pitch += (g('pitch') - o.pitch) * u;
        }
      }
      i += k.length;
    }
  }
}
