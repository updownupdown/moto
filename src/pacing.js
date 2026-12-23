// How riders of different ability get round a lap: nearly the same straights, slower corners, earlier and softer braking.
// Speed profiles are worked out for a few levels of corner speed when a race is set up, and everything between is interpolated.
const CORNER = [0.4, 0.5, 0.6, 0.7, 0.8, 0.88, 0.95, 1, 1.05]; // share of the corner speed the tyres allow
const { floor, max, min } = Math,
  clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export class Pacing {
  constructor(track, { mu, brake, power, m, cda, pull }) {
    this.t = track;
    this.prof = CORNER.map(c =>
      track.speedProfile({
        mu: mu * c * c,
        brake: brake * (0.4 + 0.6 * c),
        power: power * (0.7 + 0.3 * min(1, c)),
        m,
        cda,
        pull,
      }),
    );
    const ref = this.prof[CORNER.indexOf(1)].lap;
    this.share = this.prof.map(p => ref / p.lap); // lap speed as a share of the reference lap
    this.cum = this.prof.map(p => {
      const c = new Float32Array(track.n + 1);
      for (let i = 0; i < track.n; i++) c[i + 1] = c[i] + track.ds / p[i];
      return c;
    });
  }
  // corner speed that gives a lap at this share of the reference speed
  corner(x) {
    const S = this.share;
    let i = 0;
    while (i < S.length - 2 && S[i + 1] < x) i++;
    return clamp(CORNER[i] + ((x - S[i]) / (S[i + 1] - S[i])) * (CORNER[i + 1] - CORNER[i]), 0.35, 1.06);
  }
  // target speed at a point of the lap for a given corner speed
  at(s, c) {
    let i = 0;
    while (i < CORNER.length - 2 && CORNER[i + 1] < c) i++;
    const u = clamp((c - CORNER[i]) / (CORNER[i + 1] - CORNER[i]), -0.3, 1),
      a = this.t.lerp(this.prof[i], s);
    return a + (this.t.lerp(this.prof[i + 1], s) - a) * u;
  }
  time(k, a, b) {
    const C = this.cum[k],
      { len, ds, n } = this.t,
      f = s => {
        const l = floor(s / len),
          u = (s - l * len) / ds,
          i = min(n - 1, floor(u));
        return l * C[n] + C[i] + (C[i + 1] - C[i]) * (u - i);
      };
    return f(b) - f(a);
  }
  // What a stretch ridden in T seconds says about the rider: the share of the reference speed it stands for, and how much it can
  // tell, from 0 on a straight, where everybody is as fast, to 1 and more through corners.
  judge(a, b, T) {
    const S = this.share,
      N = S.length;
    let i = 0,
      t0 = this.time(0, a, b),
      t1 = this.time(1, a, b);
    while (i < N - 2 && t1 > T) {
      i++;
      t0 = t1;
      t1 = this.time(i + 1, a, b);
    }
    const lap = this.cum.map(c => c[this.t.n]),
      told = (t0 - t1) / t1 / max(1e-6, (lap[i] - lap[i + 1]) / lap[i + 1]);
    return [S[i] + clamp((t0 - T) / max(1e-4, t0 - t1), -1, 1) * (S[i + 1] - S[i]), clamp(told, 0, 1.5)];
  }
}
