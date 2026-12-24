// How fast the road ahead can be taken. The racing line on the road and the speed guide at the top of the screen both read this, so they always
// say the same thing.
export const STEP = 4, // metres between marks on the line
  MARKS = 46,
  LATE = 0.22; // from here on the marks are red and it is time to brake
export class Advice {
  constructor(race) {
    this.r = race;
    this.x = new Float32Array(MARKS); // at each mark, how much too fast you'd be if you went on as now: above 0 is too fast, 1 far too fast
    this.s0 = 0; // where the first mark lies
    this.v = -1;
    this.slow = 0; // how hard the bike is slowing down
    this.hold = 0;
    this.need = 0; // brake now: 0 no, 1 as hard as you can
    this.time = 9; // seconds until braking has to start
    this.aim = 0; // speed for the next corner, or 0 when none is near
  }
  // The speeds of the reference lap with braking that anyone can do, less of it on a wet road
  curve(brake) {
    const t = this.r.track,
      n = t.n,
      v = Float32Array.from(this.r.refLap);
    for (let l = 0; l < 2; l++)
      for (let i = n - 1; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[(i + 1) % n] ** 2 + 2 * brake * t.ds));
    this.brake = brake;
    return v;
  }
  update(b, dt) {
    const r = this.r,
      t = r.track,
      // a race that starts wet has a reference lap for the wet; `fast` is what weather and tyres have taken since
      grip = (r.mixed ? 1 : r.grip) * r.fast * r.fast,
      want = 9.4 * grip;
    if (!this.safe || Math.abs(want - this.brake) > 0.35) this.safe = this.curve(want);
    const k = 0.97 * r.fast,
      v = b.vx,
      now = this.v < 0 || !dt ? 0 : Math.max(0, Math.min(14, (this.v - v) / dt));
    this.v = v;
    this.slow += (now - this.slow) * Math.min(1, dt * 9);
    this.s0 = Math.ceil((b.p.s - 3) / STEP) * STEP; // from under the bike, where the rider does not hide it
    let first = MARKS,
      need = 0;
    for (let i = 0; i < MARKS; i++) {
      const s = this.s0 + i * STEP,
        d = Math.max(v * 0.22, s - b.p.s), // marks already reached say what to do now
        there = Math.sqrt(Math.max(0, v * v - 2 * this.slow * d)),
        x = Math.max(-1, Math.min(1, (there - t.lerp(this.safe, b.p.s + d) * k - 0.5) / 6));
      this.x[i] = x;
      if (x > LATE && first === MARKS) first = i;
      if (d < v * 0.9 + 6) need = Math.max(need, x);
    }
    this.time = first === MARKS ? 9 : Math.max(0, (this.s0 + first * STEP - b.p.s) / Math.max(5, v) - 0.3);
    // once it says brake it says so for a moment, or it would flicker for anyone riding right at the edge of it
    this.hold = this.time > 0 ? this.hold - dt : 0.3;
    this.need = this.hold > 0 && need > 0.03 ? need : 0;
    // The slowest point of the next corner. While you are still too fast for this one, it is this one's
    let was = t.lerp(r.refLap, b.p.s),
      low = this.need ? was : 1e9,
      falls = this.need > 0;
    for (let d = 6; d < 360; d += 6) {
      const u = t.lerp(r.refLap, b.p.s + d);
      if (u < was - 0.05) falls = true;
      was = u;
      if (!falls) continue;
      if (u < low) low = u;
      else if (u > low * 1.04) break;
    }
    this.aim = falls && low < 86 ? low * k : 0;
  }
}
