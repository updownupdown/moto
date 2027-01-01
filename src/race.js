// A session on track: riders, traffic, laps, positions, ghosts. Knows nothing about drawing.
import { way } from './field.js';
import { setup, tuned } from './garage.js';
import { Advice } from './advice.js';
import { Bike, LEVELS, STEP, TYRES, WORN } from './bike.js';
import { CLASSES, TOP, forProfile, LAUNCH } from './classes.js';
import { Pilot } from './pilot.js';
import { Pacing } from './pacing.js';
import { gridSlot } from './gfx/land.js';
import { store, rank } from './store.js';
const { abs, max, min, sin, cos, sign, round, floor, random, pow } = Math,
  clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const POINTS = [25, 20, 16, 13, 11, 10, 9, 8, 7, 6, 5, 4];
// is somebody pushing this rider? 1 when a bike sits right behind
const near2 = (R, r) => {
  for (const o of R.riders)
    if (o !== r) {
      const d = r.prog - o.prog;
      if (d > 0 && d < 12) return 1;
    }
  return 0;
};
// Changing weather is a gamble on Club and above: slicks or wets, chosen on the grid. [grip in the dry, grip lost when soaked]
const PUSH = { rookie: 0.05, club: 0.042, pro: 0.02, elite: 0 }, // how much the front runners can add to their pace, or hold back
  STARS = [230, 165, 100]; // metres each of them would like to have in hand early on
const GUM = { same: [1, 0.28], slick: [1, 0.3], rain: [0.94, 0.17] };
// after rain the racing line dries before the rest of the road: 0 is no difference, 1 is bone dry
export const dryLine = (wet, rain) => clamp(1 - rain * 3.4, 0, 1) * clamp((1 - wet) * 1.9, 0, 0.88);
// How rivals race, by level: how often they try a move into a corner, shut the door, or crack with somebody on their back wheel, and
// how much they find for a while after losing a place
const NERVE = {
  rookie: { move: 0.3, cover: 0.12, crack: 0.12, fight: 0.012 },
  club: { move: 0.6, cover: 0.3, crack: 0.11, fight: 0.022 },
  pro: { move: 0.75, cover: 0.45, crack: 0.085, fight: 0.024 },
  elite: { move: 0.85, cover: 0.55, crack: 0.06, fight: 0.02 },
};
// How fast the field is, given how fast you are. Each level has a standard of its own. If you're slower, the field waits for you: nearly all
// the way on Rookie, less on the levels above. If you're faster, it follows only part of the way, so that riding better wins more races.
const FIELD = {
  rookie: { par: 0.665, slower: 1, faster: 0.85, k: 0.996 },
  club: { par: 0.782, slower: 0.96, faster: 0.8, k: 0.986 },
  pro: { par: 0.883, slower: 0.9, faster: 0.76, k: 0.985 },
  elite: { par: 0.945, slower: 0.88, faster: 0.7, k: 0.968 },
};
export const fieldPace = (level, you) => {
  const f = FIELD[level];
  return (f.par + (you - f.par) * (you > f.par ? f.faster : f.slower)) * f.k;
};
// Season pressure: whoever leads the points has the most to lose and rides a little within themselves, and those just behind have nothing
// to lose. -1 for a rider far ahead of the front runners' average, 1 for one far behind. `table`: points so far, by name
const chase = (table, name) => {
  const L = Object.entries(table || {})
      .filter(e => e[0] !== 'You')
      .map(e => e[1])
      .sort((a, b) => b - a),
    top = (L[0] + L[1] + L[2] + L[3]) / 4;
  return L.length < 5 ? 0 : clamp((top - (table[name] || 0)) / (10 + top * 0.18), -1, 1);
};
const astray = (t, b) => b.p.d - t.lerp(t.off, b.p.s); // metres off the racing line
const EDGE = 1; // how far inside the white line rivals aim to keep their wheels, in metres
export class Race {
  constructor(
    track,
    {
      mode = 'race',
      level = 'club',
      laps = 3,
      rivals = 11,
      wet = 0,
      mixed = false,
      teams,
      aids = {},
      slot: grid = null,
      intro = 0,
      cls = '1000',
      tyre = null,
      table = null, // the season's points so far
      stock = false, // ride the standard bike whatever the garage says
    } = {},
  ) {
    Object.assign(this, { track, mode, level, laps, wet });
    const spec = (this.spec = CLASSES[cls] || TOP);
    const A = LEVELS[level];
    this.t = 0;
    this.phase = mode === 'race' ? 'grid' : 'go';
    this.count = 0;
    this.riders = [];
    this.events = [];
    this.mixed = mixed;
    this.rain = wet;
    this.fast = 1;
    this.lost = this.wide = this.rest = this.turned = 0;
    this.worn = this.helping = false;
    this.cool = 1;
    this.quick = Infinity; // fastest lap of the race so far, and who holds it
    this.quickId = -1;
    if (mixed) {
      this.toRain = random() < 0.6;
      this.rain = this.wet = this.toRain ? 0 : 1;
    }
    this.grip = 1 - 0.28 * this.wet;
    const nR = mode === 'race' ? rivals : 0;
    // a choice of tyres for dry races above Rookie. Wear is scaled so that a medium is well used by the flag, however short the race
    this.choice = !!tyre && mode === 'race' && level !== 'rookie' && !wet && !mixed;
    const pick = () => {
        const u = random();
        return u < 0.38 ? 'soft' : u < 0.74 ? 'medium' : 'hard';
      },
      rate = (spec.wear || 1) * clamp({ rookie: 1, club: 170000, pro: 118000, elite: 71000 }[level] / (laps * track.len), 1, 16);
    const limit = { mu: 1.5 * A.grip * (mixed ? 1 : this.grip), brake: 1.12, ...forProfile(spec) },
      ref = (this.refLap = track.speedProfile(limit));
    this.pacing = mode === 'race' ? new Pacing(track, limit) : null;
    this.refTime = ref.lap * 1.03;
    if (mixed) {
      this.turnAt = this.refTime * laps * (0.16 + 0.34 * random());
      this.gamble = mode === 'race' && level !== 'rookie';
      if (this.gamble) this.turnAt = this.refTime * laps * (this.toRain ? 0.2 + 0.6 * random() : 0.05 + 0.62 * random());
    }
    const skill = paceOf(level);
    this.guess = store.skill[level] == null; // nothing known about the player here, so settle quicker
    this.skill = fieldPace(level, skill);
    {
      const n = track.n,
        c = (this.refCum = new Float32Array(n + 1));
      for (let i = 0; i < n; i++) c[i + 1] = c[i] + track.ds / max(8, ref[i]);
    }
    // the player starts mid-grid; rivals are spread around the player's own recent pace
    const slot = mode === 'race' ? min(nR, grid ?? floor(nR * 0.6)) : 0;
    let k = 0;
    for (let g = 0; g <= nR; g++) {
      const me = g === slot;
      const team = me ? teams[0] : teams[1 + k++];
      const b = new Bike(
        track,
        me ? { ...A, ...aids } : { ...A, tc: 3, abs: 1, snatch: 0, greed: 0, save: 2600, hold: 0, kick: 0, steer: 0, brake: 0 },
        me && !stock ? tuned(spec, setup(spec.id, track.id), team.make) : spec,
      );
      b.wet = this.grip;
      const r = {
        b,
        team,
        me,
        prog0: 0,
        prog: 0,
        lap: 0,
        lapStart: 0,
        laps: [],
        best: Infinity,
        done: false,
        time: 0,
        pos: g + 1,
        id: g,
        sect: [],
        hold: 0,
        contact: 0,
        safe: 0,
        // everything a rider will ever carry is declared here, so all twelve keep one shape and the engine can run them fast
        talent: 1,
        pilot: null,
        prey: null, // who a move is aimed at
        base: 0,
        react: 0,
        tyre: 'medium',
        stat: null,
        sec: 0,
        zone: 0,
        dirty: false,
        ever: false,
        cool: 1,
        fall: 0,
        err: 0,
        dive: 0, // seconds left of a move on the brakes
        plan: 0, // seconds until the next corner is thought about
        fight: 0, // seconds left of wanting a place back
        press: 0, // how long somebody has been right behind: 0 calm, 1 rattled
        cover: 0, // seconds left on the inside line, to shut the door
        rest: 0, // seconds before the next move
        run: 0, // seconds of drifting wide after a move that carried too much speed
        out: 0, // and on which side
        slip: 0, // seconds of too much gas on the way out
        kick: 0, // seconds left of the tail stepping out
        px: 0, // the push of the bikes around, now and as it has built up, in metres a second
        pz: 0,
        sx: 0,
        sz: 0,
        off: 0,
        pen: 0,
        gum: 'same', // tyres for changing weather
        fast: 1, // corner speed left in this weather
        way: way(me ? '' : team?.name), // how this rival likes to ride
        again: false, // went back in time during this lap
      };
      if (mode === 'race') {
        const s = gridSlot(g, track);
        b.reset(s.s, s.d, 0);
        r.prog0 = s.s;
      } else {
        b.reset(-220, track.lerp(track.off, -220), 45);
        r.prog0 = -220;
      }
      r.prog = r.prog0;
      if (!me) {
        const u = nR > 1 ? (g < slot ? g / nR : (g - 1) / nR) : 0.5;
        r.talent = 1.022 - 0.044 * clamp(u + (random() - 0.5) * 0.5, 0, 1) + r.way.talent + 0.007 * chase(table, team.name);
        r.pilot = new Pilot(b, { profile: ref, pacing: this.pacing });
        r.pilot.loose = r.way.loose;
        b.a.paint *= 0.4; // they know where the paint is
        if (r.way.loose) b.a.tc = 1.3;
        if (random() > 0.18) b.a.burn = 0; // now and then a rival lights up the rear at the start too
        r.base = (random() - 0.5) * 0.8;
        r.react = { rookie: 0.12, club: 0.06, pro: 0.02, elite: 0 }[level] + random() * 0.2; // thumbs already on the gas
        r.react = max(0, r.react + r.way.start);
        b.power = clamp(0.95 + (skill - 0.75) * 0.2, 0.93, 1.0) + r.way.power;
      } else {
        this.me = r;
        b.fitTyres(mode === 'trial', TYRES[this.choice ? tyre : 'medium'], wet || mixed ? 1 : rate);
      }
      r.tyre = this.choice ? (me ? tyre : pick()) : 'medium';
      this.riders.push(r);
    }
    [...this.riders]
      .filter(r => !r.me)
      .sort((a, b) => b.talent - a.talent)
      .slice(0, 3)
      .forEach((r, i) => (r.star = i));
    if (mixed)
      for (const r of this.riders) this.shoe(r, this.gamble ? this.guessGum(random() < r.way.sky ? 1 : r.way.sky) : 'same');
    this.seed = floor(random() * 3);
    this.auto = null;
    this.order = [...this.riders];
    if (mode === 'race') {
      this.lights = 0;
      this.intro = intro;
      this.lightAt = 1.4 + intro;
      this.goAt = this.lightAt + 5 * 0.62 + 0.7 + random() * 1.3;
    }
    this.rec = null;
    this.line = store.set.line === 'on' ? 2 : store.set.line === 'brake' ? 1 : 0;
    this.advice = new Advice(this);
  }
  emit(t, d) {
    this.events.push([t, d]);
  }
  shoe(r, gum) {
    r.gum = gum;
    const [g, w] = GUM[gum];
    r.b.wet = g - w * this.wet;
    r.fast = Math.sqrt(r.b.wet);
    if (r.me) this.fast = r.fast;
    r.view?.shoe(gum === 'rain' ? 'wet' : r.tyre);
  }
  // which tyre looks right from a forecast that may be off by this share of the race
  guessGum(err) {
    const x = this.turnAt / (this.refTime * this.laps) + (random() - 0.5) * 2 * err;
    return (this.toRain ? x < 0.53 : x > 0.36) ? 'rain' : 'slick';
  }
  // the lap the weather should turn on, as far as anyone can tell
  forecast() {
    const lap = this.turnAt / (this.refTime / this.skill) + (random() - 0.5) * 0.24 * this.laps;
    return clamp(floor(lap) + 1, 1, this.laps);
  }
  // the coloured dot shown for a rider's tyres, where there was a choice
  dot(r) {
    return !r ? '' : this.gamble ? r.gum : this.choice ? r.tyre : '';
  }
  // changing weather: rain fades in or out, and the track follows more slowly
  sky(dt) {
    if (this.t < this.turnAt) return;
    if (!this.turned) {
      this.turned = 1;
      this.emit('sky', this.toRain);
    }
    const w = this.toRain ? 1 : 0,
      m = (x, r) => x + clamp(w - x, -r * dt, r * dt);
    this.rain = m(this.rain, 1 / 22);
    if (this.toRain ? this.rain > 0.3 : this.rain < 0.5) this.wet = m(this.wet, this.toRain ? 1 / 45 : 1 / 80);
    const dry = dryLine(this.wet, this.rain);
    for (const r of this.riders) {
      const off = (r.b.p.d - this.track.lerp(this.track.off, r.b.p.s)) / 1.9;
      const [g, w] = GUM[r.gum];
      r.b.wet = g - w * this.wet * (1 - dry * Math.exp(-off * off));
      r.fast = Math.sqrt(g - w * this.wet * (1 - dry));
    }
    this.fast = this.me.fast;
  }
  // braking help: how hard must we brake now to make the next slow point?
  needBrake(b, grip = 1) {
    const t = this.track,
      v = b.vx;
    let need = 0;
    grip *= this.fast;
    for (let d = 4; d < 260; d += 6) {
      const w = t.lerp(this.refLap, b.p.s + d) * grip;
      if (w < v) need = max(need, (v * v - w * w) / (2 * max(1, d - v * 0.12)));
    }
    return need;
  }
  update(dt, inp) {
    this.t += dt;
    const me = this.me,
      A = me.b.a;
    if (this.phase === 'grid') {
      this.count += dt;
      const n = clamp(floor((this.count - this.lightAt) / 0.62) + 1, 0, 5);
      if (n !== this.lights) {
        this.lights = n;
        this.emit('light', n);
      }
      if (this.count >= this.goAt) {
        this.phase = 'go';
        this.lights = 0;
        this.emit('go');
        this.t = 0;
        for (const r of this.riders) r.lapStart = 0;
      }
    }
    const go = this.phase !== 'grid';
    let n = 0;
    if (go) {
      this._acc = (this._acc || 0) + dt;
      while (this._acc >= STEP - 1e-7) {
        this._acc = max(0, this._acc - STEP);
        n++;
      }
      if (n > 24) n = 24;
    }
    // --- player
    const b = me.b;
    let I = inp;
    if (this.auto) {
      this.auto.pace = min(1, this.skill + 0.05) * this.fast;
      if (this.phase === 'end') {
        this.cool = max(0.66, this.cool - dt * 0.05);
        this.auto.pace *= this.cool;
        this.auto.offset *= 1 - min(1, dt * 0.35);
      }
      I = this.auto.control(dt);
    }
    const J = this._j || (this._j = {});
    Object.assign(J, { lean: undefined }, I);
    if (!this.auto) J.brk = (I.brk || 0) * (b.a.deep || 1); // the thumb can ask for more than the bike can use
    if (I.keyed) {
      if (I.keyedThr) J.thr = min(J.thr, b.gasMax);
      if (I.keyedBrk) J.brk = min(J.brk, b.best * 0.98);
      if (I.keyedThr === undefined && I.keyedBrk === undefined) {
        J.brk = min(J.brk, b.best * 0.98);
        J.thr = min(J.thr, b.gasMax);
      }
    }
    // back on the bike after a fall, often in mid-corner: for a moment the gas is held to what the rear tyre can take
    if (go && me.safe > 0 && b.a.deep) J.thr = min(J.thr, b.gasMax);
    if (!go) {
      J.brk = 0;
      J.thr = I.keyed && I.thr ? (LAUNCH[this.spec.id].from + LAUNCH[this.spec.id].to) / 2 : I.thr;
    }
    if (A.brake && !this.auto && go && !me.done) {
      const need = this.needBrake(b, 0.93 * (1 - 0.06 * abs(b.phi))),
        lim = 7.2;
      if (need > lim) J.brk = max(J.brk, clamp((need - lim + 2.2) / 9.5, 0.15, 1));
      if (need > lim - 2.5) J.thr *= clamp((lim - need) / 2.5, 0, 1);
      this.helping = J.brk > (I.brk || 0) * (b.a.deep || 1) + 0.05;
    } else this.helping = false;
    b.legHint = b.brk > 0.4 ? sign(this.track.lerp(this.track.kl, b.p.s + 60 + b.vx)) : 0;
    let sideLook = 0;
    if (!b.crashed && abs(b.phi) < 0.22 && b.vx > 18 && this.mode === 'race') {
      for (const o of this.riders)
        if (!o.me && !o.b.crashed && abs(o.prog - me.prog) < 2.8 && abs(o.b.p.d - b.p.d) < 3.4) {
          sideLook = sign(o.b.p.d - b.p.d) * 0.34;
          break;
        }
    }
    b.lookYaw = clamp(this.track.lerp(this.track.k, b.p.s + 12 + b.vx * 0.5) * 26 + sideLook, -0.68, 0.68);
    if (go) {
      for (let i = 0; i < n; i++) b.step(STEP, J);
      b.post(dt);
      if (b.a.deep) b.room(dt);
    } else {
      b.thr += (J.thr - b.thr) * min(1, dt * 9);
      b.rpm += (b.k * (3600 + b.thr * 8400 + (b.thr > 0.7 ? sin(this.count * 60) * 500 : 0)) - b.rpm) * min(1, dt * 7);
    }
    // --- rivals
    const n2 = max(0, Math.floor(n / 2)),
      rem = n & 1;
    for (const r of this.riders)
      if (!r.me) {
        const q = r.b;
        if (!go) {
          q.rpm = q.k * (9000 + sin(this.count * 9 + r.id) * 1500);
          q.thr = 0.4;
          continue;
        }
        this.brain(r, dt);
        if (this.t < r.react) {
          q.thr = 0.9; // held on the clutch
          q.rpm = q.k * 11000;
          continue;
        }
        const c = r.pilot.control(dt);
        for (let i = 0; i < n2; i++) q.step(STEP * 2, c);
        if (rem) q.step(STEP, c);
        q.post(dt);
        q.legHint = q.brk > 0.4 ? sign(this.track.lerp(this.track.kl, q.p.s + 60 + q.vx)) : 0;
        const glance = r.glanceT > 0 ? (r.glanceSide || 1) * 0.78 * min(1, r.glanceT * 4) : 0;
        q.lookYaw = clamp(this.track.lerp(this.track.k, q.p.s + 12 + q.vx * 0.5) * 26 + glance, -0.82, 0.82);
      }
    if (!go) return;
    if (this.mixed) this.sky(dt);
    if (!me.done && !this.auto) this.unstick(dt);
    if (this.mode === 'race' && !me.done && !this.auto) this.matchPace(dt);
    if (this.mode === 'race') this.limits(dt);
    this.contacts(dt);
    this.tow(dt);
    for (const r of this.riders) {
      this.book(r);
      if (r.b.crashed) this.recover(r, dt);
      // a rival who is back from a fall can't be run into until up to speed
      if (r.me || r.b.vx > this.track.lerp(this.refLap, r.b.p.s) * r.fast * 0.7) r.safe = max(0, r.safe - dt);
    }
    this.order.sort((a, c) => (a.done && c.done ? a.time - c.time : a.done ? -1 : c.done ? 1 : c.prog - a.prog));
    this.order.forEach((r, i) => {
      // lost a place on the road, and not by falling: it hurts for a lap's worth of corners
      if (
        i + 1 > r.pos &&
        !r.me &&
        !r.done &&
        this.t > 9 &&
        !r.b.crashed &&
        !r.safe &&
        r.err <= 0 &&
        i &&
        this.order[i - 1].prog - r.prog < 12
      )
        r.fight = (9 + 9 * random()) * r.way.heart;
      r.pos = i + 1;
    });
    {
      const q = me.stat || (me.stat = { v: 0, lean: 0, up: 0, p: me.pos }),
        b = me.b;
      if (!me.done && !b.crashed) {
        q.v = max(q.v, b.vx);
        q.lean = max(q.lean, abs(b.phi));
        if (this.t > 6 && me.pos < q.p) q.up += q.p - me.pos;
        q.p = me.pos;
        q.w = b.pitch > 0.03 && b.vx > 8 ? (q.w || 0) + dt : 0;
        q.wh = max(q.wh || 0, q.w);
      }
      if (b.crashed) me.ever = true;
    }
    // how the bike got off the line: the time to 100 km/h, and how long the rear wheel span
    if (this.mode === 'race' && !this.away && !this.auto) {
      const q = this.off || (this.off = { spin: 0, gas: 0 }),
        b = me.b;
      if (b.slipR > 0.3) q.spin += dt;
      if (this.t < 0.6) q.gas = max(q.gas, b.thr);
      if (b.vx > 27.8 || b.crashed || this.t > 9 || b.brk > 0.2) {
        this.away = true;
        if (b.vx > 27.8) this.emit('launch', { t: this.t, spin: q.spin, gas: q.gas });
      }
    }
    // a corner coming up that leans on a shoulder with no heat in it
    if (!me.done && this.t > 25 && !this.wet && !this.mixed && me.b.ty && (LEVELS[this.level].tyre ?? 1) >= 0.5) {
      const y = me.b.ty,
        s = me.b.p.s,
        c = this.track.data.corners.find(c => this.track.wrap(c.a - s) < me.b.vx * 2.2);
      if (c && c !== this.next) {
        this.next = c;
        if (y.tf + y.df * c.d < y.lo - 11) this.emit('cold', c.d);
      }
    }
    if (this.choice && !this.worn && max(me.b.ty.wf, me.b.ty.wr) > 0.75) {
      this.worn = true;
      if (!me.done) this.emit('worn', me.b.ty.wr >= me.b.ty.wf);
    }
    this.record(dt);
  }
  book(r) {
    const L = this.track.len,
      q = r.b;
    r.prog = r.prog0 + q.dist;
    const lap = floor(r.prog / L) + 1;
    const sec = clamp(floor(((r.prog - (lap - 1) * L) / L) * 3), 0, 2);
    // #2: record 120-bin distance-indexed lap trace for continuous live delta across Race, Trial, and Free Ride
    if (r.me && r.lap >= 1 && r.lap === lap && !r.done && !q.crashed && L > 1) {
      const tr = (this.curTrace ||= new Float32Array(120).fill(-1)),
        bin = clamp(floor(((r.prog - (r.lap - 1) * L) / L) * 120), 0, 119),
        elap = this.t - r.lapStart;
      if (this.curBin == null || bin < this.curBin) {
        tr[bin] = elap;
      } else if (bin > this.curBin) {
        const prevT = tr[this.curBin] >= 0 ? tr[this.curBin] : 0;
        for (let k = this.curBin + 1; k <= bin; k++)
          tr[k] = prevT + ((elap - prevT) * (k - this.curBin)) / (bin - this.curBin);
      } else if (tr[bin] < 0) tr[bin] = elap;
      this.curBin = bin;
    }
    if (r.me && r.lap === lap && sec !== r.sec && lap > 0) {
      if (sec > r.sec) {
        const T = this.t - r.lapStart;
        r.sect[sec - 1] = T;
        const bs = store.best[this.key()]?.sect;
        this.emit('sector', { i: sec, t: T, d: bs?.[sec - 1] != null ? T - bs[sec - 1] : null });
      }
      r.sec = sec;
    }
    if (lap > r.lap) {
      const f = this.track.len ? (r.prog - (lap - 1) * L) / max(q.vx, 1) : 0,
        now = this.t - f;
      if (r.lap >= 1 && !r.done) {
        const T = now - r.lapStart;
        r.laps.push(T);
        const clean = !r.dirty;
        if (r.me && this.curTrace && (!this.bestTrace || T < this.bestTraceT) && (clean || this.mode === 'race') && !r.again) {
          this.curTrace[119] = T;
          this.bestTrace = new Float32Array(this.curTrace);
          this.bestTraceT = T;
        }
        if (T < r.best) r.best = T;
        if (this.mode === 'race' && T < this.quick && !(r.me && r.again)) {
          this.quick = T;
          this.quickId = r.id;
          if (r.laps.length > 1 && this.laps > 2) this.emit('quick', { r, t: T });
        }
        if (r.me) this.emit('lap', { t: T, n: r.lap, clean, rec: this.rec, again: r.again });
        if (this.mode === 'race' && r.laps.length >= this.laps) {
          r.done = true;
          r.time = now + (r.pen || 0);
          if (this.order.filter(o => o.done).length <= 3) q.cheer = 1;
          if (r.me) {
            this.emit('finish', { pos: this.order.filter(o => o.done && o !== r).length + 1 });
            this.auto = new Pilot(q, { profile: this.refLap });
            this.auto.offset = this.auto.offT = q.p.d - this.track.lerp(this.track.off, q.p.s);
            this.cool = 1;
            this.phase = 'end';
          }
        }
      }
      r.lap = lap;
      r.lapStart = now;
      r.sec = 0;
      r.sect = [];
      r.dirty = r.again = false;
      if (r.me) {
        if (this.curTrace) this.curTrace.fill(-1);
        this.curBin = -1;
      }
      if (r.me && this.mode === 'trial') this.rec = { t: 0, a: [], s0: now };
    }
    if (r.me && abs(q.p.d) > this.track.hw + 1.6 && !q.crashed) {
      if (!r.dirty && r.lap > 0 && this.mode === 'trial') this.emit('dirty');
      r.dirty = r.ever = true;
    }
  }
  // continuous lap delta (seconds ahead < 0, behind > 0) against your fastest session lap
  liveDelta() {
    const bt = this.bestTrace,
      m = this.me,
      L = this.track.len;
    if (!bt || !m || m.lap < 1 || m.done || m.b.crashed || L <= 1) return null;
    const u = clamp((m.prog - (m.lap - 1) * L) / L, 0, 0.999) * 119,
      i = floor(u),
      a = bt[i],
      b = bt[min(119, i + 1)];
    if (a < 0 || b < 0) return null;
    const ref = a + (b - a) * (u - i);
    return this.t - m.lapStart - ref;
  }
  // track limits on Pro and Elite: running wide onto the paved run-off is noted, the fourth time costs three seconds
  limits(dt) {
    const m = this.me,
      q = m.b;
    if (q.a.save > 1400 || q.crashed || m.done || this.auto) return;
    const wide = q.surf === 2 && abs(q.p.d) > this.track.hw + 1.1 && q.vx > 14 && !m.safe;
    this.wide = wide ? this.wide + dt : 0;
    this.rest = max(0, this.rest - dt);
    if (this.wide > 0.3 && !this.rest) {
      this.rest = 6;
      m.off = m.off + 1;
      if (m.off > 3) {
        m.off = 0;
        m.pen = m.pen + 3;
      }
      this.emit('limits', { n: m.off, pen: m.pen || 0 });
    }
  }
  // reference time between two points of the lap, for judging pace from part of a lap
  refBetween(a, b) {
    const L = this.track.len,
      C = this.refCum,
      n = this.track.n,
      f = s => {
        const l = floor(s / L),
          u = (s - l * L) / this.track.ds,
          i = min(n - 1, floor(u));
        return l * C[n] + C[i] + (C[i + 1] - C[i]) * (u - i);
      };
    return f(b) - f(a);
  }
  // stuck against a barrier or turned the wrong way: put the bike back on the road
  unstick(dt) {
    const m = this.me,
      q = m.b;
    if (q.crashed || this.t < 6) {
      this.lost = 0;
      return;
    }
    const p = q.p,
      wrong = cos(q.psi) * p.tx + sin(q.psi) * p.tz < -0.25,
      slow = (q.vx < 4 && abs(p.d) > this.track.hw + 0.5) || (q.vx < 1.5 && q.thr > 0.3);
    this.lost = wrong || slow ? this.lost + dt : 0;
    if (this.lost > (wrong ? 1.8 : 3)) {
      this.lost = 0;
      const s = p.s,
        d = q.dist,
        k = this.track.lerp(this.track.off, s + 6);
      q.reset(s + 2, k, 13);
      q.dist = d + 2;
      m.safe = 2.5;
      m.dirty = true;
      this.emit('back', 1);
    }
  }
  // what a rival's tyres are worth at this point of the race, from the same figures as the player's
  fade(r) {
    if (this.mode !== 'race') return 1;
    const c = TYRES[r.tyre],
      w = min(1, 0.75 * c.wear * (0.85 + (r.id % 5) * 0.075) * r.way.wear * clamp(r.prog / (this.laps * this.track.len), 0, 1)),
      k = (this.wet || this.mixed ? 0.25 : 0.5) * (LEVELS[this.level].tyre ?? 1);
    return 1 + k * (c.grip - WORN * w ** 1.25);
  }
  // rivals settle around the pace the player is really riding, checked every few hundred metres
  matchPace(dt) {
    const me = this.me,
      m = this.mp || (this.mp = { p: me.prog, t: this.t, bad: 1 });
    if (me.b.crashed || abs(me.b.p.d) > this.track.hw + 2) m.bad = 1;
    if (me.prog - m.p < 420) return;
    if (!m.bad && this.t > 14) {
      const [x, told] = this.pacing.judge(m.p, me.prog, ((this.t - m.t) * this.fast) / 1.03),
        p = min(1, fieldPace(this.level, match(this.level, x))),
        k = { rookie: 0.2, club: 0.13, pro: 0.06, elite: 0.0 }[this.level] * (this.guess ? 1.8 : 1) * told;
      this.skill += (p - this.skill) * k;
    }
    m.p = me.prog;
    m.t = this.t;
    m.bad = 0;
  }
  key() {
    return `${this.track.id}.${rank(this.level, this.spec.id)}${this.mixed ? '.mix' : this.wet ? '.wet' : ''}`;
  }
  recover(r, dt) {
    const q = r.b;
    // a rival gets going again once you have gone by, not in front of your eyes
    const me = this.me,
      ahead = r.prog - me.prog,
      watched = !r.me && !me.done && !this.auto && ahead > -6 && ahead < 320 && q.crashT < 14;
    if (!watched && q.crashT > (r.me ? 3.1 : 3.4) && (q.cv < 6 || q.crashT > 4.5)) {
      const s = q.p.s,
        k = this.track.lerp(this.track.kl, s + 10);
      let d = this.track.lerp(this.track.off, s + 6);
      if (!r.me) d *= 0.6;
      const dist = q.dist,
        i = q.i;
      const g = Math.max(12, Math.min(26, this.track.lerp(this.refLap, s + 40) * 0.55));
      const old = q.p.s;
      q.reset(s + 4, d, g);
      q.dist = dist + 4;
      r.safe = 2.5;
      if (r.me) {
        r.dirty = true;
        this.emit('back');
      }
    }
  }
  // simple racecraft: look for gaps, don't run into people, hold a side once chosen
  brain(r, dt) {
    const q = r.b,
      p = r.pilot,
      t = this.track,
      me = this.me;
    const racing = !me.done && !me.b.crashed && me.b.vx > 8;
    const band = this.level === 'elite' ? 0.0 : this.level === 'pro' ? 0.014 : this.level === 'club' ? 0.035 : 0.05;
    let lead = racing ? clamp((me.prog - r.prog) / 500, -1, 1) * band : 0;
    const run = clamp(r.prog / (this.laps * t.len), 0, 1); // share of the race ridden
    // The three strongest get away early and come back to you as the race goes on, so that it is settled near the end and not in the
    // first corners. How far they can stretch their pace is limited, and on Elite they don't.
    const push = PUSH[this.level];
    if (r.star !== undefined && push && racing && this.mode === 'race' && this.t > 6) {
      const c = run < 0.3 ? min(1, run / 0.12) : 1 - (run - 0.3) / 0.5,
        want = STARS[r.star] * min(1, this.laps / 3) * max(c, -0.3);
      lead = clamp((me.prog + want - r.prog) / 110, -0.6, 1) * push;
    }
    p.pace =
      this.pacing.corner(
        clamp(
          this.skill *
            (r.talent + r.way.rain * this.wet + r.way.late * (run - 0.4)) *
            (1 + lead + (r.fight > 0 ? NERVE[this.level].fight : 0) + 0.013 * sin(this.t / (9 + r.id) + r.id * 2.1)),
          0.45,
          1.03,
        ),
      ) *
      r.fast *
      this.fade(r);
    p.limit = 1e9;
    p.edge = r.err > 0 ? 0 : EDGE;
    if (r.done) {
      r.cool = max(0.66, r.cool - dt * 0.05);
      p.pace *= r.cool;
    }
    // #8: visible rival pressure tells — front-tyre lock-up smoke on late braking, and periodic shoulder-glances on straights
    q.lockSmoke = max(0, (q.lockSmoke || 0) - dt * 1.8);
    r.glanceT = max(0, (r.glanceT || 0) - dt);
    if (r.err > 0) {
      r.err -= dt;
      p.pace *= 1.0 + 0.1 * min(1, r.err);
      r.hold = max(r.hold, 0.2);
      if (q.brk > 0.35 && q.vx > 18) q.lockSmoke = max(q.lockSmoke, 0.85);
      const o = sign(t.lerp(t.kl, q.p.s + 20)) || 1;
      p.offset += (-o * 3.4 - p.offset) * min(1, dt * 1.2);
      if (r.err <= 0) p.offset *= 0.5;
    } else if (q.brk > 0.5 && q.vx > 30) {
      if (r.press > 0.5 && q.brk > 0.78 && random() < dt * 2.4) q.lockSmoke = max(q.lockSmoke, 0.78);
      if (!r.zone) {
        r.zone = 1;
        const wild = (0.5 + this.wet + near2(this, r) * 0.8) * r.way.slips,
          crack = NERVE[this.level].crack * r.press * r.way.slips ** 0.6, // nobody rides their best with a wheel in the mirror for long
          u = random();
        if (this.t > 12 && u < 0.0012 * wild) {
          r.fall = 0.9 + random() * 0.8;
        } else if (this.t > 12 && u < 0.012 * wild + crack) {
          if (random() < 0.62) {
            r.err = 2.2;
            q.lockSmoke = 0.95;
          } else r.slip = 9; // this time it is the exit
          r.press *= 0.3;
        }
      }
    } else if (q.brk < 0.1 && q.vx > 45) r.zone = 0;
    r.press = clamp(r.press + (near2(this, r) ? dt / 9 : -dt / 9), 0, 1);
    if (r.press > 0.32 && abs(q.phi) < 0.22 && q.vx > 30 && r.glanceT <= 0 && random() < dt * 0.55) {
      r.glanceT = 0.55;
      r.glanceSide = sign(me.b.p.d - q.p.d) || 1;
    }
    r.fight = max(0, r.fight - dt);
    // too much gas too soon: the rear steps out, and the drive is gone for a moment
    if (r.slip > 0) {
      r.slip -= dt;
      if (r.slip > 1 && q.thr > 0.25 && abs(q.phi) > 0.45 && q.vx > 16 && q.brk < 0.05) {
        r.slip = 1;
        r.kick = 0.25;
      }
      if (r.slip <= 1) p.pace *= 0.94;
      if (r.kick > 0 && !q.crashed) {
        // over a quarter of a second, as a tyre lets go
        const h = min(dt, r.kick);
        r.kick -= h;
        q.vy += sign(q.phi) * 0.4 * h * q.vx * (q.a.slide ?? 1);
      }
    }
    if (r.fall > 0) {
      r.fall -= dt;
      if (r.fall <= 0 && abs(q.phi) > 0.5) {
        q.crash(random() < 0.6 ? 'lowside-front' : 'lowside');
        if (!me.done && abs(me.prog - r.prog) < 700) this.emit('down', r);
      } else if (r.fall <= 0) r.fall = r.fall > -0.05 && q.vx > 20 ? 0.3 : 0;
    }
    p.haste = r.dive > 0 ? 1 : 0;
    p.floor = 0;
    r.hold -= dt;
    const ln = t.lerp(t.off, q.p.s + 8);
    let near = null,
      nd = 1e9;
    for (const o of this.riders)
      if (o !== r && !o.b.crashed) {
        let ds = (o.prog - r.prog) % t.len;
        if (ds < -t.len / 2) ds += t.len;
        if (ds > t.len / 2) ds -= t.len;
        const la = q.p.d - o.b.p.d;
        if (abs(ds) < 2.9 && abs(la) < (o.me ? 1.75 : 1.35) && this.t > (o.me ? 2 : 4)) {
          p.offset += (sign(la) || 1) * dt * (o.me ? 5 : 2.2);
          if (o.me && ds > 0.6 && abs(la) < 1.1 && o.b.vx > 4) p.limit = min(p.limit, o.b.vx - 1.5);
          r.hold = max(r.hold, 0.4);
        }
        if (ds > 0.2 && ds < max(16, 6 + q.vx * 0.55) && ds < nd && abs(o.b.p.d - q.p.d) < 3) {
          nd = ds;
          near = o;
        }
      }
    const stalled = near && near.b.vx < 4 && (this.t > 0.15 || q.vx > 1.5);
    if (this.t < 7 && !stalled) {
      p.offset = clamp(q.p.d - ln, -9, 9) * (this.t < 3.2 ? 1 : 0.985 ** (this.t * 2));
      if (this.t < 0.6) p.offT = p.offset;
    }
    if (near) {
      const o = near.b,
        cl = q.vx - o.vx,
        lat = r.dive > 0 && near === r.prey ? abs(astray(t, o) - astray(t, q)) : abs(o.p.d - q.p.d);
      if (stalled) {
        // Steer decisively around a stalled/stopped bike (e.g. player sitting on grid) without clipping or parking behind it
        const lim = t.hw - 1.1,
          a = o.p.d - 2.6,
          c = o.p.d + 2.6,
          pickD = a < -lim ? c : c > lim ? a : abs(a - q.p.d) < abs(c - q.p.d) ? a : c;
        p.offset = clamp(pickD, -lim, lim) - ln;
        p.offT = p.offset;
        if (abs(o.p.d - q.p.d) < 1.8 && nd < 6.5) p.limit = min(p.limit, max(6, nd * 2.2));
        r.hold = max(r.hold, 1.6);
      } else {
        if (r.hold <= 0 && (cl > 0.4 || nd < 9) && nd < 5 + max(3, cl) * 2.2) {
          const k = t.lerp(t.kl, q.p.s + 30 + q.vx * 0.5),
            lim = t.hw - 0.9,
            a = o.p.d - 1.75,
            c = o.p.d + 1.75;
          let ca = abs(a - ln) + (a < -lim ? 9 : 0) + k * 60 + abs(a - q.p.d) * 0.4,
            cc = abs(c - ln) + (c > lim ? 9 : 0) - k * 60 + abs(c - q.p.d) * 0.4;
          p.offset = (ca < cc ? a : c) - ln;
          r.hold = 1.5 + random();
        }
        const bold = r.dive > 0 && near === r.prey, // on the way past there is less air between the two
          room = bold ? (near.me ? 3.3 : 2.7) : near.me ? 4.6 : 3.4;
        if (lat < (bold ? (near.me ? 1.2 : 0.95) : near.me ? 1.3 : 0.95) && nd < room + 1.6 + max(0, cl) * (near.me ? 1.35 : 1.1))
          p.limit = o.vx + (nd - room) * 1.1;
      }
    } else if (r.hold <= 0 && this.t > 7) {
      p.offset += (r.base - p.offset) * min(1, dt * 0.7);
    }
    // racecraft: sit in the tow on the straights, cover the inside when somebody is close behind, dive late if that's your style
    if (this.t > 9 && !r.done && r.err <= 0) {
      const s = q.p.s,
        v = q.vx,
        soon = t.lerp(this.refLap, s + v * 1.3) * r.fast < v * 0.93,
        k = t.lerp(t.kl, s + v * 1.9),
        str = abs(t.lerp(t.kl, s + 10)) < 0.0016 && abs(t.lerp(t.kl, s + v * 0.8)) < 0.0016,
        how = r.way.how;
      r.dive = max(0, r.dive - dt);
      r.cover = max(0, r.cover - dt);
      r.rest = max(0, r.rest - dt);
      r.run = max(0, r.run - dt);
      const nerve = NERVE[this.level],
        ahead = near && nd < 24 ? near : null;
      if (r.dive > 0) {
        const o = r.prey,
          gap = o ? o.prog - r.prog : 0;
        // brakes later the more there is to make up, as far as the tyres allow
        if (o) p.floor = o.b.vx + clamp(1.5 + 0.7 * gap, 1.5, 6.5);
        p.most = r.fast * this.fade(r) * 1.01;
        if (o && !o.b.crashed && gap > -1) p.offset += (astray(t, o.b) + r.out * (o.me ? 2.3 : 2) - p.offset) * min(1, dt * 8);
        if (o && (r.prog - o.prog > 3.4 || o.b.crashed)) {
          // through, but with more speed than the corner takes: it drifts wide on the way out, and the door stands open again
          r.dive = 0;
          if (o.me && !o.b.crashed) this.emit('dived', r);
          r.run = 1.1 + random() * 0.6;
          r.out = -r.out;
        }
      } else if (r.run > 0) {
        p.offset += (r.out * 2.6 - p.offset) * min(1, dt * 1.3);
        r.hold = max(r.hold, 0.3);
      } else if (r.cover > 0)
        p.pace *= 0.985; // the tight line costs speed on the way out
      else if (str && v > 45 && !soon) {
        let ah = null,
          ad = 34;
        for (const o of this.riders)
          if (o !== r && !o.b.crashed) {
            const d = o.prog - r.prog;
            if (d > 5 && d < ad && abs(o.b.p.d - q.p.d) < 5) {
              ad = d;
              ah = o;
            }
          }
        const eager = ah && ad < 20 && t.lerp(this.refLap, s + v * 2.5) * r.fast < v * 0.9 && (how === 'dive' || r.fight > 0);
        if (eager && r.hold <= 0) {
          // out of the tow and towards the inside, before the brakes
          const side = sign(t.lerp(t.kl, s + v * 3)) || 1;
          if (ah.b.p.d * side < t.hw - 2.5) p.offset += (astray(t, ah.b) + side * 1.7 - p.offset) * min(1, dt * 2.5);
        } else if (ah && r.hold <= 0 && ad > 8) p.offset += (ah.b.p.d - ln - p.offset) * min(1, dt * 1.6);
      } else if (soon && abs(q.phi) < 0.45 && v > 28 && !r.plan) {
        r.plan = 1.6;
        const side = sign(k) || 1,
          will = nerve.move * (how === 'dive' ? 1.5 : how === 'guard' ? 0.6 : 0.9) * (r.fight > 0 ? 1.5 : 1);
        // a move up the inside, as long as there is room for a bike there: whoever covers that side is safe from it
        if (ahead && nd < 12 && !r.rest && abs(k) > 0.004 && ahead.b.p.d * side < t.hw - 2.5 && random() < will) {
          r.dive = 3.2;
          r.rest = 9;
          r.prey = ahead;
          r.out = side;
          p.offset = astray(t, ahead.b) + side * 2;
          p.haste = 1;
          r.hold = 3.2;
        } else if (!near && near2(this, r) && random() < nerve.cover * (how === 'guard' ? 2.2 : 0.8) * (1 + r.press * 0.85)) {
          r.cover = 1.4;
          p.offset = side * t.hw * 0.38 - ln * 0.6;
          r.hold = 1.4;
        }
      }
      r.plan = max(0, r.plan - dt);
    }
    {
      const m = t.hw - (r.err > 0 ? -1.5 : 0.8);
      p.offset = clamp(ln + p.offset, -m, m) - ln;
    }
  }
  tow(dt = 1 / 60) {
    const R = this.riders,
      L = this.track.len,
      k = 1 - Math.exp(-dt * 7.67);
    for (const a of R) {
      let d = 1;
      for (const b of R)
        if (a !== b && !b.b.crashed) {
          let ds = (b.prog - a.prog) % L;
          if (ds < 0) ds += L;
          if (ds > 1.5 && ds < 38) {
            const lat = abs(a.b.p.d - b.b.p.d);
            if (lat < 1.5) d = min(d, 1 - this.spec.tow * (1 - ds / 38) * (1 - lat / 1.5));
          }
        }
      a.b.drag += (d - a.b.drag) * k;
    }
  }
  // Bikes that come too close lean on each other. It is a push that builds up and dies away, never a jump: nobody changes speed or
  // direction faster than a real shove could make them, whatever the frame rate.
  contacts(dt) {
    const R = this.riders,
      W = 0.72, // handlebar to handlebar
      AIR = 1.02; // from here on they feel each other coming
    for (const r of R) r.px = r.pz = 0;
    for (let i = 0; i < R.length; i++)
      for (let j = i + 1; j < R.length; j++) {
        const A = R[i],
          B = R[j],
          a = A.b,
          b = B.b,
          dx = b.x - a.x,
          dz = b.z - a.z;
        if (dx * dx + dz * dz > 9 || a.crashed || b.crashed || A.safe > 0 || B.safe > 0) continue;
        const c = cos(a.psi),
          s = sin(a.psi),
          f = dx * c + dz * s,
          l = -dx * s + dz * c,
          al = abs(l),
          af = abs(f);
        if (af > 2.5 || al > AIR) continue;
        const sg = sign(l) || 1,
          rel = abs(a.vx - b.vx),
          // whoever comes from behind has to live with it: the bike in front is hardly moved
          mine = A.me ? -f : B.me ? f : 0, // how far in front of the other one the player is
          spare = mine > 0.7 ? 0.25 : 1,
          ma = A.me ? 0.35 * spare : B.me ? 1 - 0.35 * spare : 0.5,
          touch = al < W && af < 1.95;
        if (af < 2.1) {
          // apart, metres a second between the two, less where only a wheel overlaps
          const u = min(4, (AIR - al) * 8) * min(1, (2.1 - af) / 0.5) * sg;
          A.px += s * u * ma;
          A.pz -= c * u * ma;
          B.px -= s * u * (1 - ma);
          B.pz += c * u * (1 - ma);
        }
        // a shoulder in the ribs stands one bike up and tips the other
        if (touch && af < 1.3) {
          const imp = min(1.2, 0.35 + (W - al) * 2) * sg * dt * 6;
          a.dphi -= imp * (A.me ? spare * 0.5 : 1);
          b.dphi += imp * (B.me ? spare * 0.5 : 1);
        }
        // into the back of somebody: the one behind is held up, the one in front gets a little of it
        if (al < 0.8 && af > 1.1) {
          const F = f > 0 ? [A, B] : [B, A],
            hit = F[0].b.vx - F[1].b.vx;
          if (hit > 0) {
            F[0].b.vx -= min(hit, min(hit * 7, 13) * dt);
            F[1].b.vx += min(hit * 3, 6) * dt;
            if (hit > 9 && touch && this.level !== 'rookie') F[0].b.crash('tangle');
          }
        }
        const me = A.me ? A : B.me ? B : null;
        if (me && touch && this.t - me.contact > 0.35) {
          me.contact = this.t;
          // how hard, and on which side of you
          this.emit('touch', { k: min(1, rel * 0.12 + 0.3), x: (me === A ? 1 : -1) * sg * 0.6 });
        }
      }
    const k = 1 - Math.exp(-dt * 11);
    for (const r of R) {
      r.sx += (r.px - r.sx) * k;
      r.sz += (r.pz - r.sz) * k;
      if (r.b.crashed) r.sx = r.sz = 0;
      r.b.x += r.sx * dt;
      r.b.z += r.sz * dt;
    }
  }
  record(dt) {
    const r = this.rec;
    if (!r || this.mode !== 'trial') return;
    r.t += dt;
    const b = this.me.b;
    while (r.a.length * 0.1 <= this.t - r.s0)
      r.a.push([
        round(b.x * 100) / 100,
        round(b.z * 100) / 100,
        round(b.y * 100) / 100,
        round(b.psi * 1e3) / 1e3,
        round(b.phi * 100) / 100,
        round(b.vx * 10) / 10,
        round(b.pitch * 100) / 100,
      ]);
  }
}
// Rival pace that would match a lap ridden at this share of the reference speed. Measured: lap time follows pace almost exactly, and
// falls a little behind near the limit. Rivals then ease off a touch on the lower levels, so that a rider having a normal day can win.
const EASE = { rookie: 0.95, club: 0.966, pro: 0.966, elite: 1 };
const match = (level, x) => clamp((x - max(0, x - 0.7) * 0.055) * EASE[level], 0.45, 1.02);
export const paceFor = (race, lap) => match(race.level, race.refTime / lap);
// the pace to expect of the player: what the last laps showed, or, on a level not raced yet, a little above the level below
export const paceOf = level => {
  const L = Object.keys(LEVELS);
  for (let i = L.indexOf(level), up = 0; i >= 0; i--, up += 0.04)
    if (store.skill[L[i]] != null) return up ? min(LEVELS[level].pace, store.skill[L[i]] + up) : store.skill[level];
  return LEVELS[level].pace;
};
// and the other way round: the lap a rival rides at a given pace
export const lapAt = (race, pace) => race.refTime / (pace > 0.7 ? (pace - 0.0385) / 0.945 : pace);
// medal times for a circuit and level: bronze, silver, gold
const MEDAL = { rookie: [0.72, 0.81, 0.9], club: [0.79, 0.87, 0.94], pro: [0.86, 0.92, 0.97], elite: [0.88, 0.935, 0.98] };
export const targets = (track, level, wet, cls) => {
  const ref =
    track.speedProfile({ mu: 1.5 * LEVELS[level].grip * (wet ? 0.72 : 1), brake: 1.12, ...forProfile(CLASSES[cls] || TOP) }).lap *
    1.03;
  return MEDAL[level].map(p => ref / pow(p, 1 / 1.25));
};
export const medalFor = (T, t) => T.reduce((n, x) => n + (t <= x ? 1 : 0), 0);
