// Riding by tilting the phone: turns the way it is held into lean, gas and brake. All angles are in radians.
const { abs, min, max, sign, PI, sin, cos, asin, atan2, hypot, sqrt } = Math,
  clamp = (x, a, b) => (x < a ? a : x > b ? b : x),
  DEG = PI / 180,
  part = a => atan2(sin(a), cos(a)); // the short way round

// How the phone is held, from the angles it reports and the way its screen is turned. `roll`: how far its right side hangs lower than its left.
// `lay`: how far its top is tipped away, from 0 upright to a quarter turn lying flat. Turning the phone to steer hardly moves `lay`, whether it is
// turned like a wheel or tipped like a bike, because the sideways part of gravity counts for about a third.
export const held = (beta, gamma, angle) => {
  const x = cos(beta * DEG) * sin(gamma * DEG),
    y = -sin(beta * DEG),
    out = cos(beta * DEG) * cos(gamma * DEG), // gravity into the back of the phone
    q = angle * DEG,
    right = x * cos(q) - y * sin(q),
    down = -y * cos(q) - x * sin(q),
    flat = sqrt(down * down + 0.35 * right * right);
  return {
    roll: asin(clamp(right / max(0.6, hypot(right, down)), -1, 1)),
    lay: atan2(out, down < 0 ? -flat : flat),
  };
};

// Takes the tremble out of a hand held still, and gets out of the way of a hand that moves: the faster it goes, the less it smooths.
class Steady {
  constructor() {
    this.x = null;
    this.v = 0;
  }
  push(x, dt) {
    if (this.x === null) return (this.x = x);
    const gap = part(x - this.x),
      pass = hz => 1 - Math.exp(-2 * PI * hz * dt);
    this.v += (gap / dt - this.v) * pass(3);
    return (this.x += gap * pass(3 + 11 * abs(this.v)));
  }
}

const TURN = { rest: 0.9 * DEG, all: 28 * DEG, bend: 1.2 }, // nothing up to `rest`, everything at `all`
  GAS = { rest: 2.2 * DEG, all: 16 * DEG, bend: 1.25 },
  BRAKE = { rest: 2.2 * DEG, all: 18 * DEG, bend: 1.3 },
  SPARE = 4 * DEG, // tipped further than this past the end, the middle comes along
  DRAG = 7 * DEG; // but never more than this
// the first part of the way counts for less, so a small movement is a small change
const bent = (a, m) => clamp((a - m.rest) / (m.all - m.rest), 0, 1) ** m.bend;

export class Tilt {
  constructor() {
    this.forget();
    this.flat = 0; // the lay that means neither gas nor brake
    this.settle = 0;
  }
  forget() {
    this.a = new Steady();
    this.b = new Steady();
    this.roll = this.lay = null;
    this.t = 0;
    this.drag = 0;
  }
  // a new reading of the sensor, with its time in ms
  sense(beta, gamma, angle, t) {
    const h = held(beta, gamma, angle),
      dt = clamp((t - this.t) / 1000, 0.004, 0.1);
    this.t = t;
    this.roll = this.a.push(h.roll, dt);
    this.lay = this.b.push(h.lay, dt);
  }
  // take the way the phone is held over the next moments as the middle between gas and brake
  level(t = 0.7) {
    this.settle = max(this.settle, t);
  }
  // -1 to 1: how much of the lean it asks for
  turn(k) {
    const a = this.roll * k;
    return sign(a) * bent(abs(a), TURN);
  }
  // how the phone would be held to ask for this much, for a demonstration
  static pose(steer, pull) {
    return { roll: steer * TURN.all, lay: pull * (pull > 0 ? GAS : BRAKE).all };
  }
  // 1 is all of the gas, -1 all of the brake
  pull(k, dt) {
    if (this.settle > 0) {
      this.settle -= dt;
      this.flat = this.lay;
      this.drag = 0;
    }
    let a = part(this.lay - this.flat - this.drag) * k;
    const m = a > 0 ? GAS : BRAKE,
      over = abs(a) - m.all - SPARE;
    if (over > 0) {
      // Tipped well past the end: the middle follows, so changing your mind takes effect at once
      const d = clamp(this.drag + (sign(a) * over) / k, -DRAG, DRAG);
      a = part(this.lay - this.flat - d) * k;
      this.drag = d;
    } else this.drag -= clamp(this.drag, -0.035 * dt, 0.035 * dt); // and creeps back to where you set it
    // steering hard tips most hands a little as well: the middle that does nothing gets wider with it
    const rest = m.rest + 0.07 * min(abs(this.roll || 0), 0.6);
    return sign(a) * bent(abs(a), { ...m, rest });
  }
}
