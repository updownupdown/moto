// Three kinds of motorcycle. Weights include the rider and some fuel; `ratio` is wheel speed to engine speed, primary and final drive included.
const curve = pts => rpm => {
  const x = rpm / 1000;
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++)
    if (x < pts[i][0]) {
      const [a, b] = [pts[i - 1], pts[i]],
        u = (x - a[0]) / (b[0] - a[0]);
      return a[1] + (b[1] - a[1]) * u * u * (3 - 2 * u);
    }
  return 0;
};
// Race starts: the span of gas that gets each class away best, and a good time from standing to 100 km/h
export const LAUNCH = {
  1000: { from: 0.67, to: 0.79, par: 2.5 },
  765: { from: 0.79, to: 0.92, par: 2.95 },
  250: { from: 0.9, to: 1, par: 4.3 },
};
export const CLASSES = {
  // single cylinder, 60 hp: little power, so everything is about carrying speed and catching a tow
  250: {
    wear: 1.5, // so light that its tyres would hardly notice a race
    id: '250',
    name: '250 single',
    blurb: '60 horsepower. Keep your speed up and catch a tow',
    m: 160,
    h: 0.59,
    lf: 0.635,
    lr: 0.62,
    Iz: 17,
    Ir: 72,
    Iw: 38,
    R: 0.3,
    Iwheel: 0.42,
    Ieng: 0.006,
    wing: 1, // downforce, against the standard wings
    cda: 0.195,
    rho: 1.18,
    gears: [0, 14.4, 11.3, 9.3, 7.85, 6.8, 6.02],
    redline: 13500,
    idle: 2800,
    flick: 1.22,
    drag: 0.35,
    tow: 0.4,
    power: 41e3,
    hp: 60,
    voice: 3,
    size: 0.93,
    slim: 0.86,
    torque: curve([
      [3, 14],
      [7, 24],
      [11, 33],
      [12.8, 32.5],
      [14.5, 22],
    ]),
  },
  // three cylinders, 140 hp: quick, but it forgives a clumsy throttle
  765: {
    id: '765',
    name: '765 triple',
    blurb: '140 horsepower, quick and well balanced',
    m: 222,
    h: 0.61,
    lf: 0.7,
    lr: 0.685,
    Iz: 26,
    Ir: 103,
    Iw: 55,
    R: 0.322,
    Iwheel: 0.57,
    Ieng: 0.014,
    wing: 1,
    cda: 0.256,
    rho: 1.18,
    gears: [0, 13.3, 10.5, 8.65, 7.3, 6.32, 5.6],
    redline: 14200,
    idle: 3200,
    flick: 1.08,
    drag: 0.66,
    tow: 0.36,
    power: 97e3,
    hp: 140,
    voice: 4,
    size: 0.98,
    slim: 0.96,
    torque: curve([
      [3, 42],
      [7, 66],
      [11.5, 80],
      [13.5, 74],
      [15.2, 48],
    ]),
  },
  // four cylinders, about 290 hp: the prototype
  1000: {
    id: '1000',
    name: '1000 prototype',
    blurb: '290 horsepower and 350 km/h',
    m: 246,
    h: 0.62,
    drop: 0.12, // the ride height device: on the gas and upright the tail sinks, and the front wheel stays down for longer
    pull: 1.14, // the hardest it can accelerate, in g
    lf: 0.735,
    lr: 0.715,
    Iz: 30,
    Ir: 118,
    Iw: 62,
    R: 0.325,
    Iwheel: 0.62,
    Ieng: 0.021,
    wing: 1,
    cda: 0.295,
    rho: 1.18,
    gears: [0, 13.55, 10.75, 9.05, 7.85, 6.98, 6.32],
    redline: 18000,
    idle: 3600,
    flick: 1,
    drag: 1,
    tow: 0.34,
    power: 212e3,
    hp: 290,
    size: 1,
    slim: 1,
    // Nm at the crank
    torque: rpm => {
      const x = rpm / 1000;
      if (x < 3) return 55;
      return x < 13
        ? 66 + 68 * Math.pow((x - 3) / 10, 0.85)
        : x < 16
          ? 134 - 0.35 * (x - 13) * (x - 13)
          : Math.max(0, 130.8 - 3.2 * (x - 16) - 2.6 * (x - 16) * (x - 16));
    },
  },
};
export const TOP = CLASSES[1000];
// what the speed profile needs to know about a machine
export const forProfile = c => ({ power: c.power, m: c.m, cda: c.cda, pull: c.pull });
