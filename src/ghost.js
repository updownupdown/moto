// A ghost for each medal: the rival rider brain laps the circuit once, and its lap is stretched to the medal time.
import { Bike, LEVELS } from './bike.js';
import { Pilot } from './pilot.js';
const cache = new Map();
export function medalGhost(race, target, medal) {
  const t = race.track,
    key = `${t.id}.${race.level}.${race.wet}.${race.spec.id}`;
  let L = cache.get(key);
  if (!L) {
    const b = new Bike(t, { ...LEVELS[race.level], tc: 3, abs: 1, save: 2600, hold: 0, kick: 0, steer: 0, brake: 0 }, race.spec);
    b.wet = race.grip;
    const p = new Pilot(b, { profile: race.refLap, pace: 0.94 }),
      dt = 1 / 60,
      n = 4,
      a = [];
    b.reset(-260, t.lerp(t.off, -260), 45);
    let T = 0,
      on = false;
    for (let i = 0; i < 60 * 240; i++) {
      const c = p.control(dt);
      for (let k = 0; k < n; k++) b.step(dt / n, c);
      b.post(dt);
      const d = b.dist - 260;
      if (d >= 0 && !on) {
        on = true;
        T = d / Math.max(b.vx, 1);
      }
      if (on) {
        if (d >= t.len) {
          T -= (d - t.len) / Math.max(b.vx, 1);
          break;
        }
        a.push([T, b.x, b.z, b.y, b.psi, b.phi, b.vx, b.pitch]);
        T += dt;
      }
      if (b.crashed) return null;
    }
    if (a.length < 200) return null;
    L = { a, T };
    if (cache.size > 5) cache.clear();
    cache.set(key, L);
  }
  // resample to ten a second at the medal's pace
  const f = L.T / target,
    out = [];
  let j = 0;
  for (let i = 0; i * 0.1 < target; i++) {
    const u = i * 0.1 * f;
    while (j < L.a.length - 2 && L.a[j + 1][0] < u) j++;
    const A = L.a[j],
      B = L.a[j + 1],
      k = Math.max(0, Math.min(1, (u - A[0]) / Math.max(1e-3, B[0] - A[0])));
    let dp = B[4] - A[4];
    dp = Math.atan2(Math.sin(dp), Math.cos(dp));
    out.push([1, 2, 3, 4, 5, 6, 7].map(q => (q === 4 ? A[4] + dp * k : A[q] + (B[q] - A[q]) * k)));
    out[i][5] *= f;
  }
  return { a: out, t: target, medal };
}
