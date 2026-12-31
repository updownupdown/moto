// Collisions. Each kind of blow is built from what gets struck: a heavy body gives a thud, a fairing claps, a barrier booms and crunches, pegs
// and levers ring. Every one is made in a few versions, so the same knock is never heard twice in a row.
const rnd = () => Math.random() * 2 - 1,
  near = (x, k) => x * (1 + rnd() * k);
// something struck `at` seconds in, ringing at f and dying away by `die` a second
function ring(o, sr, at, f, die, amp) {
  const s = (at * sr) | 0,
    n = Math.min(o.length, (s + (6.5 / die) * sr) | 0),
    r = Math.exp(-die / sr),
    c = 2 * r * Math.cos((6.2832 * f) / sr);
  // a pair of samples is all a pure tone needs to know to go on by itself
  let a = 0,
    b = amp * Math.sin((6.2832 * f) / sr);
  for (let i = s; i < n; i++) {
    o[i] += a;
    const x = c * b - r * r * a;
    a = b;
    b = x;
  }
}
// the moment of contact: a puff of noise, darker the softer the thing is
function puff(o, sr, at, long, dark, amp) {
  const s = (at * sr) | 0,
    n = Math.min(o.length, (s + long * 5 * sr) | 0),
    k = Math.exp(-1 / (long * sr));
  let e = amp,
    y = 0;
  for (let i = s; i < n; i++) {
    y += (rnd() - y) * dark;
    o[i] += y * e * Math.min(1, (i - s) / 24);
    e *= k;
  }
}
const clap = (o, sr, at, a) => {
  ring(o, sr, at, near(135, 0.2), 30, 0.5 * a);
  ring(o, sr, at, near(235, 0.2), 34, 0.42 * a);
  for (const [f, d, k] of [
    [430, 48, 0.34],
    [690, 62, 0.28],
    [905, 85, 0.2],
    [1240, 100, 0.17],
    [1900, 140, 0.1],
  ])
    ring(o, sr, at + Math.random() * 0.004, near(f, 0.17), near(d, 0.25), k * a * (0.6 + 0.8 * Math.random()));
  puff(o, sr, at, 0.007, 0.45, 1.5 * a);
  puff(o, sr, at, 0.028, 0.14, 1.5 * a);
};
const metal = (o, sr, at, a) => {
  const f = near(1500, 0.35);
  for (const [m, k] of [
    [1, 0.2],
    [1.71, 0.15],
    [2.54, 0.08],
  ])
    ring(o, sr, at, near(f * m, 0.05), near(32, 0.4), k * a);
  puff(o, sr, at, 0.004, 0.6, 0.35 * a);
};
const MAKE = {
  // bike against bike: a clap of plastic and leather, then often a second one as they part
  bike: [
    0.45,
    (o, sr) => {
      clap(o, sr, 0, 1);
      if (Math.random() < 0.7) clap(o, sr, 0.045 + Math.random() * 0.07, 0.3 + 0.3 * Math.random());
      puff(o, sr, 0.01, 0.06, 0.12, 0.7);
    },
  ],
  // a barrier: it gives, booms, and whatever hit it breaks up against it
  wall: [
    0.9,
    (o, sr) => {
      ring(o, sr, 0, near(82, 0.12), 13, 0.8);
      ring(o, sr, 0.003, near(158, 0.15), 17, 0.6);
      ring(o, sr, 0.004, near(310, 0.15), 24, 0.4);
      clap(o, sr, 0, 0.8);
      puff(o, sr, 0, 0.09, 0.15, 2.2);
      puff(o, sr, 0.004, 0.035, 0.4, 0.9);
      for (let i = 0, t = 0.02; i < 9; i++, t += 0.015 + 0.05 * Math.random())
        (Math.random() < 0.4 ? metal : clap)(o, sr, t, 0.5 * Math.exp(-t * 4) * Math.random());
    },
  ],
  // a fall: one slam, then the bike tumbles, each landing lighter than the last
  fall: [
    1.7,
    (o, sr) => {
      // mostly weight: a deep, dull whump that takes a fifth of a second to go, with the plastic somewhere inside it
      ring(o, sr, 0, near(88, 0.12), 13, 0.9);
      ring(o, sr, 0.002, near(150, 0.15), 17, 0.7);
      ring(o, sr, 0.003, near(245, 0.15), 20, 0.45);
      puff(o, sr, 0, 0.055, 0.06, 5);
      clap(o, sr, 0.004, 0.55);
      metal(o, sr, 0.012, 0.25);
      for (let t = 0.05 + 0.08 * Math.random(); t < 1.35; t += 0.05 + 0.24 * Math.random()) {
        const a = Math.exp(-t * 1.5) * (0.35 + 0.65 * Math.random());
        clap(o, sr, t, 0.4 * a);
        puff(o, sr, t, 0.03, 0.08, 1.6 * a);
        if (Math.random() < 0.4) metal(o, sr, t + 0.01 * Math.random(), 0.35 * a);
      }
      // the rider rolls along beside it: leather and pads, soft and low
      for (let t = 0.12 + 0.1 * Math.random(); t < 1.1; t += 0.09 + 0.2 * Math.random()) {
        const a = Math.exp(-t * 1.8) * (0.3 + 0.5 * Math.random());
        ring(o, sr, t, near(78, 0.15), 32, 0.6 * a);
        puff(o, sr, t, 0.02, 0.1, 1.3 * a);
      }
    },
  ],
};
export const KINDS = Object.keys(MAKE);
export function knock(kind, sr) {
  const [long, make] = MAKE[kind],
    o = new Float32Array((long * sr) | 0);
  make(o, sr);
  let top = 0;
  for (const x of o) top = Math.max(top, Math.abs(x));
  // round off the highest peaks and leave the end silent
  const g = top > 1e-6 ? 1.5 / top : 1,
    n = o.length;
  for (let i = 0; i < n; i++) o[i] = Math.tanh(o[i] * g) * Math.min(1, (n - i) / 900);
  return o;
}

// A crowd is a lot of voices at once, none of which you can make out. Each is a throat that buzzes, shaped by a mouth that opens and closes,
// calling out now and then and drawing breath in between. Made one voice at a time while nothing much is going on, into a loop.
const VOWEL = [
  [720, 1150],
  [520, 920],
  [430, 1750],
  [600, 1000],
  [360, 820],
];
export class Babble {
  constructor(sr, long = 3.7, count = 34) {
    this.sr = sr;
    this.n = (sr * long) | 0;
    this.ear = [new Float32Array(this.n), new Float32Array(this.n)];
    this.left = count;
  }
  // a little more of it; false once the crowd is complete and evened out
  more() {
    return !(this.work ||= this.sing()).next().done;
  }
  *sing() {
    const { sr, n, ear } = this;
    while (this.left-- > 0) yield* this.voice();
    {
      let e = 0;
      for (let i = 0; i < n; i++) e += ear[0][i] * ear[0][i] + ear[1][i] * ear[1][i];
      const rms = Math.sqrt(e / Math.max(1, 2 * n)),
        g = rms > 1e-6 ? 0.17 / rms : 1;
      yield;
      for (const o of ear) {
        for (let i = 0; i < n; i++) o[i] = Math.tanh(o[i] * g);
        yield;
      }
    }
  }
  *voice() {
    const { sr, n, ear } = this;
    const pitch = 105 + 190 * Math.random() ** 1.3,
      far = 0.35 + 0.65 * Math.random(),
      pan = Math.random(),
      gl = far * Math.sqrt(1 - pan),
      gr = far * Math.sqrt(pan);
    // it works at a quarter of the rate, where the voice still fits, and is drawn out with straight lines
    const st = 4,
      r = sr / st;
    let at = (Math.random() * n) | 0,
      to = at + n; // round the loop once
    while (at < to) {
      const long = Math.min((to - at) / st, r * (0.18 + 0.75 * Math.random() ** 2)) | 0,
        v = VOWEL[(Math.random() * VOWEL.length) | 0],
        shift = 0.9 + 0.3 * (pitch / 300),
        A = [0, 1].map(k => {
          const w = (6.2832 * v[k] * shift) / r,
            q = Math.exp((-3.1416 * (90 + 60 * k)) / r);
          return { c: 2 * q * Math.cos(w), d: -q * q, a: 0, b: 0 };
        }),
        up = near(1.05, 0.15),
        slide = rnd() * 0.18;
      let ph = 0,
        was = 0;
      for (let i = 0; i < long; i++) {
        const t = i / long,
          f = pitch * (up + slide * t - 0.12 * t * t) * (1 + 0.012 * Math.sin(i * 0.0035)),
          e = Math.sin(3.1416 * t) ** 0.7;
        ph += f / r;
        ph -= ph | 0;
        const x = (ph - 0.5 + 0.35 * rnd()) * e * 0.1;
        let y = 0;
        for (const q of A) {
          const o = x + q.c * q.a + q.d * q.b;
          q.b = q.a;
          q.a = o;
          y += o;
        }
        for (let j = 0; j < st; j++) {
          const k = (at + i * st + j) % n,
            z = was + ((y - was) * (j + 1)) / st;
          ear[0][k] += z * gl;
          ear[1][k] += z * gr;
        }
        was = y;
      }
      at += long * st + ((r * (0.1 + 0.7 * Math.random() ** 2)) | 0) * st;
      yield;
    }
  }
}
