// The rider: helmet, leathers, gloves and boots. Built into the same mesh as the bike by bikemesh.js.
import { BONE, DIM, REG, at } from './bikemesh.js';

// Helmet shell, from the rim up to the crown: height, furthest point forward, furthest back, half the width.
// It is as tall as it is deep: the jaw reaches forward under the visor, the crown is highest towards the back, and the nape tucks in.
const SHELL = [
  [0.0, 0.134, -0.074, 0.084],
  [0.026, 0.166, -0.097, 0.105],
  [0.056, 0.175, -0.114, 0.1165],
  [0.088, 0.17, -0.127, 0.1225],
  [0.12, 0.162, -0.136, 0.1255],
  [0.152, 0.151, -0.142, 0.126],
  [0.184, 0.135, -0.143, 0.122],
  [0.213, 0.112, -0.137, 0.112],
  [0.236, 0.084, -0.121, 0.0955],
  [0.253, 0.055, -0.097, 0.074],
  [0.263, 0.027, -0.069, 0.05],
  [0.2675, 0.002, -0.042, 0.025],
  [0.269, -0.02, -0.02, 0.0005],
];
const TOP = SHELL.length - 1;
const cr = (a, b, c, d, f) =>
  0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f ** 3);
// a point on the shell. th: angle from straight ahead (+ right), v: 0 rim to 1 crown, d: metres off the surface
function shell(th, v, d = 0) {
  const x = Math.max(0, Math.min(1, v)) * TOP,
    i = Math.min(TOP - 1, Math.floor(x)),
    f = x - i,
    R = k => SHELL[Math.max(0, Math.min(TOP, k))],
    [y, fr, bk, w] = [0, 1, 2, 3].map(k => cr(R(i - 1)[k], R(i)[k], R(i + 1)[k], R(i + 2)[k], f)),
    c = Math.cos(th),
    s = Math.sin(th),
    m = 0.004,
    ax = c > 0 ? fr - m : m - bk,
    chin = Math.max(0, 1 - v / 0.34),
    taper = c > 0 ? 1 - (0.1 + 0.1 * chin) * c * c : 1; // the face is narrower than the back of the head, the chin most of all
  const up = Math.max(0, v - 0.45) / 0.55; // which way is outwards: sideways on the walls, upwards at the crown
  return [
    m + c * (ax + d * (1 - up)),
    Math.max(y, 0) + d * up - 0.03 * c * chin,
    Math.sign(s) * Math.abs(s) ** 0.94 * (w * taper + d * (1 - up)),
  ];
}
// the visor, as painted and as built: half its angle around the head, and its lower and upper edge at angle t (-1 to 1)
export const VISOR = {
  half: 1.46,
  low: t => 0.245 + 0.05 * t * t + 0.075 * t ** 10,
  high: t => 0.56 - 0.03 * t * t - 0.085 * t ** 10,
};

export function helmet(b, n, hi) {
  b.bone = BONE.head;
  const A = Math.max(7, n(44)),
    B = Math.max(6, n(26)),
    uv = (th, v) => at(REG.helm, 0.5 - th / 6.28319, v);
  // a sheet over the shell: f(i/nu, j/nv) gives [angle, height, distance]
  const sheet = (nu, nv, f, mat) => {
    const st = b.p.length / 3;
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        const [th, v, d] = f(i / nu, j / nv);
        b.vert(...shell(th, v, d), mat, ...uv(th, v));
      }
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const a = st + j * (nu + 1) + i,
          c = a + nu + 1;
        b.tri(a, c, a + 1);
        b.tri(a + 1, c, c + 1);
      }
  };
  sheet(A, B, (u, v) => [(u - 0.5) * 6.28319, v, 0], { r: 0.13 });
  // the padded rim around the neck, and darkness inside it; the chin hangs lower than the nape
  const rim = (y, x, r, w) => ({ c: [x, y, 0], a: [0, 0, w], b: [r, -r * 0.27, 0], e: 2.1 });
  b.rings(
    [rim(0.004, 0.03, 0.106, 0.0855), rim(-0.006, 0.03, 0.1, 0.08), rim(0, 0.026, 0.082, 0.068), rim(0.03, 0.02, 0.07, 0.06)],
    n(24),
    'black',
  );
  b.rings(
    [
      { c: [-0.135, -0.1, 0], a: [0, 0, 0.066], b: [0.05, -0.03, 0] },
      { c: [-0.06, -0.045, 0], a: [0, 0, 0.058], b: [0.057, -0.02, 0] },
      { c: [-0.005, 0.05, 0], a: [0, 0, 0.06], b: [0.062, 0, 0] },
    ],
    n(14),
    'glove',
  );
  // visor: a curved pane that stands proud of the shell and beds into its seal at the edges
  const V = VISOR,
    lift = x => 0.0065 * Math.min(1, (0.5 - Math.abs(x - 0.5)) * 9);
  sheet(
    Math.max(6, n(30)),
    Math.max(3, n(9)),
    (u, v) => {
      const t = u * 2 - 1,
        lo = V.low(t),
        up = V.high(t);
      return [t * V.half, lo + (up - lo) * v, 0.0008 + Math.min(lift(v), lift(u) * 1.2)];
    },
    { r: 0.045, m: 0.62 },
  );
  if (!hi) return;
  for (const s of [-1, 1]) {
    // the hinge cover behind the end of the visor
    const [x, y, z] = shell(s * 1.62, 0.43, 0);
    b.rings(
      [
        { c: [x, y, z - s * 0.006], a: [0.024, 0, 0], b: [0, 0.021, 0], e: 2.4 },
        { c: [x, y, z + s * 0.003], a: [0.022, 0, 0], b: [0, 0.019, 0], e: 2.4 },
        { c: [x, y, z + s * 0.005], a: [0.014, 0, 0], b: [0, 0.012, 0], e: 2.4 },
      ],
      n(16),
      'dark',
    );
  }
  // a wing around the back of the head, where the shell ends the air's journey: rises off the crown and drops away under its edge
  const W = [
    [0.86, 0.001],
    [0.8, 0.006],
    [0.745, 0.019],
    [0.7, 0.036],
    [0.683, 0.035],
    [0.672, 0.014],
    [0.65, 0.001],
  ];
  sheet(
    n(22),
    W.length - 1,
    (u, v) => {
      const t = u * 2 - 1,
        [h, d] = W[W.length - 1 - Math.round(v * (W.length - 1))],
        k = 1 - Math.abs(t) ** 3;
      return [Math.PI + t * 0.95, h - 0.02 * t * t, Math.max(0.001, d * k)];
    },
    { r: 0.16 },
  );
  // chin intake: a lip under the visor with two slots
  sheet(
    n(12),
    3,
    (u, v) => {
      const t = u * 2 - 1;
      return [t * 0.36, 0.09 + 0.105 * v, 0.001 + 0.006 * Math.sin(v * Math.PI) ** 0.6 * (1 - t ** 4)];
    },
    { r: 0.2 },
  );
}

const LEATHER = { r: 0.46 };
// the drawing of the back goes all the way round the body and meets on the chest; the back itself gets three quarters of it
const wrapBack = (x, y, z) => {
  const a = Math.atan2(z, 0.012 - x) / Math.PI,
    k = Math.abs(a);
  return at(REG.back, 0.5 + Math.sign(a) * (k < 0.5 ? 0.75 * k : 0.375 + (k - 0.5) * 0.25), (y + 0.12) / 0.66);
};
export function rider(b, n, hi, mid) {
  const sub = hi ? 3 : 1;
  // torso: bind space origin at the hips, +y along the spine, x towards the chest
  b.bone = BONE.pelvis;
  const wT = f => {
    const w = Math.max(0, Math.min(1, (f - 0.22) / 0.5));
    return [BONE.chest, w * w * (3 - 2 * w)];
  };
  b.rings(
    [
      { c: [-0.02, -0.1, 0], a: [0, 0, 0.105], b: [0.085, 0, 0], e: 2.3 },
      { c: [-0.035, -0.02, 0], a: [0, 0, 0.17], b: [0.127, 0, 0], e: 2.4 },
      { c: [-0.02, 0.08, 0], a: [0, 0, 0.166], b: [0.12, 0, 0], e: 2.4 },
      { c: [0, 0.2, 0], a: [0, 0, 0.158], b: [0.112, 0, 0], e: 2.4 },
      { c: [0, 0.32, 0], a: [0, 0, 0.19], b: [0.126, 0, 0], e: 2.4 },
      { c: [-0.005, 0.415, 0], a: [0, 0, 0.214], b: [0.126, 0, 0], e: 2.3 },
      { c: [-0.008, 0.474, 0], a: [0, 0, 0.196], b: [0.112, 0, 0], e: 2.1 },
      { c: [-0.006, 0.515, 0], a: [0, 0, 0.128], b: [0.09, 0, 0] },
      { c: [0.004, 0.55, 0], a: [0, 0, 0.074], b: [0.074, 0, 0] },
    ],
    n(26),
    LEATHER,
    {
      sub,
      weights: wT,
      uv: wrapBack,
    },
  );
  b.bone = BONE.chest;
  if (mid) {
    // the sponsor's patch across the chest
    const row = y =>
      [-0.11, -0.07, 0, 0.07, 0.11].map(z => [0.127 - 0.0085 * (z / 0.07) ** 2 - Math.max(0, y - 0.41) * 0.2, y, z]);
    b.patch([0.455, 0.42, 0.385, 0.35].map(row), n(6), n(10), LEATHER, {
      uv: (x, y, z) => at(REG.chest, 0.5 - z / 0.22, (y - 0.35) / 0.105),
    });
  }
  // the hump that carries the air on from the helmet: low and broad, and gone halfway down the spine
  b.rings(
    [
      { c: [-0.1, 0.2, 0], a: [0, 0, 0.03], b: [0.008, 0, 0] },
      { c: [-0.106, 0.29, 0], a: [0, 0, 0.074], b: [0.026, 0, 0] },
      { c: [-0.106, 0.38, 0], a: [0, 0, 0.096], b: [0.042, 0, 0] },
      { c: [-0.1, 0.46, 0], a: [0, 0, 0.098], b: [0.05, 0, 0] },
      { c: [-0.086, 0.525, 0], a: [0, 0, 0.082], b: [0.044, 0, 0] },
      { c: [-0.072, 0.565, 0], a: [0, 0, 0.05], b: [0.026, 0, 0] },
    ],
    n(18),
    LEATHER,
    { sub, uv: wrapBack },
  );
  // collar
  b.rings(
    [
      { c: [0.0, 0.5, 0], a: [0, 0, 0.108], b: [0.1, 0.012, 0] },
      { c: [0.008, 0.545, 0], a: [0, 0, 0.082], b: [0.083, 0.012, 0] },
      { c: [0.01, 0.585, 0], a: [0, 0, 0.074], b: [0.074, 0.012, 0] },
      { c: [0.01, 0.58, 0], a: [0, 0, 0.064], b: [0.064, 0.012, 0] },
    ],
    n(18),
    'suit2',
  );
  helmet(b, n, hi);
  // limbs: bind space joint at origin, pointing down -y; the second segment follows the lower bone
  const limb = (bu, bl, L1, L2, rs, mat, blend, tag, s) => {
    b.bone = bu;
    const tot = L1 + L2;
    b.rings(
      rs.map(([f, a, c, ox = 0, oz = 0]) => ({ c: [ox, -f * tot, oz * s], a: [a, 0, 0], b: [0, 0, c], e: 2.15 })),
      n(18),
      mat,
      {
        sub,
        uv: (x, y, z, f, v) => {
          const u = -y / tot,
            w = s > 0 ? v : 1 - v; // a quarter of the way round is the outside of the limb
          return at(REG[tag + (s > 0 ? 'R' : 'L')], s > 0 ? u : 1 - u, tag === 'arm' ? w : 1 - w);
        },
        weights: (f, q2) => {
          const w = Math.max(0, Math.min(1, (-q2[1] - L1 + blend) / (2 * blend)));
          return [bl, w * w * (3 - 2 * w)];
        },
      },
    );
  };
  // a hard cup on the outside of a joint: centre, half height, half width, how far it stands out
  const cup = (y, x, h, w, z0, z1, s, mat) =>
    b.rings(
      [
        { c: [x, y, s * z0], a: [w, 0, 0], b: [0, h, 0], e: 2.5 },
        { c: [x, y, s * (z0 + (z1 - z0) * 0.7)], a: [w * 0.88, 0, 0], b: [0, h * 0.9, 0], e: 2.4 },
        { c: [x, y, s * z1], a: [w * 0.5, 0, 0], b: [0, h * 0.55, 0], e: 2.2 },
      ],
      n(14),
      mat,
      { sub: hi ? 2 : 1 },
    );
  for (const s of [-1, 1]) {
    const R = s > 0;
    limb(
      R ? BONE.uaR : BONE.uaL,
      R ? BONE.faR : BONE.faL,
      DIM.L1a,
      DIM.L2a,
      [
        [-0.112, 0.006, 0.006],
        [-0.098, 0.03, 0.03],
        [-0.055, 0.057, 0.057],
        [0.01, 0.068, 0.067],
        [0.07, 0.07, 0.067],
        [0.14, 0.068, 0.063],
        [0.3, 0.058, 0.053],
        [0.45, 0.051, 0.049],
        [0.53, 0.054, 0.052],
        [0.64, 0.055, 0.05],
        [0.82, 0.045, 0.043],
        [0.97, 0.036, 0.035],
      ],
      LEATHER,
      0.06,
      'arm',
      s,
    );
    if (mid) {
      cup(0.004, -0.004, 0.05, 0.044, 0.052, 0.082, s, 'accent');
      b.bone = R ? BONE.faR : BONE.faL;
      cup(-DIM.L1a - 0.012, -0.006, 0.044, 0.03, 0.036, 0.062, s, 'puck');
    }
    limb(
      R ? BONE.thR : BONE.thL,
      R ? BONE.shR : BONE.shL,
      DIM.L1l,
      DIM.L2l,
      [
        [-0.07, 0.05, 0.05],
        [-0.02, 0.092, 0.088],
        [0.05, 0.103, 0.096],
        [0.16, 0.098, 0.09],
        [0.32, 0.082, 0.075],
        [0.45, 0.066, 0.063],
        [0.52, 0.065, 0.061],
        [0.62, 0.066, 0.058, -0.012],
        [0.72, 0.061, 0.053, -0.012],
        [0.745, 0.064, 0.056, -0.01],
        [0.85, 0.051, 0.047, -0.006],
        [0.96, 0.042, 0.04],
      ],
      f => (f > 0.79 ? 'boot' : LEATHER),
      0.07,
      'leg',
      s,
    );
    b.bone = R ? BONE.shR : BONE.shL;
    // knee slider
    b.rings(
      [
        { c: [0.005, -DIM.L1l - 0.02, s * 0.052], a: [0.04, 0, 0], b: [0, 0.06, 0], e: 2.6 },
        { c: [0.005, -DIM.L1l - 0.02, s * 0.079], a: [0.035, 0, 0], b: [0, 0.053, 0], e: 2.6 },
        { c: [0.005, -DIM.L1l - 0.02, s * 0.086], a: [0.024, 0, 0], b: [0, 0.04, 0], e: 2.4 },
      ],
      n(14),
      'puck',
    );
    if (mid) {
      // shin guard, and the clasp and ankle brace of the boot
      b.rings(
        [
          { c: [0.052, -DIM.L1l - 0.21, 0], a: [0.012, 0, 0], b: [0, 0, 0.034] },
          { c: [0.052, -DIM.L1l - 0.29, 0], a: [0.014, 0, 0], b: [0, 0, 0.034] },
          { c: [0.042, -DIM.L1l - 0.38, 0], a: [0.012, 0, 0], b: [0, 0, 0.027] },
        ],
        n(10),
        'dark',
        { sub: 2 },
      );
      cup(-DIM.L1l - 0.385, -0.004, 0.032, 0.028, 0.034, 0.05, s, 'accent');
    }
    b.bone = R ? BONE.ftR : BONE.ftL;
    b.rings(
      [
        { c: [-0.066, -0.03, 0], a: [0, 0.02, 0], b: [0, 0, 0.02] },
        { c: [-0.052, -0.022, 0], a: [0, 0.046, 0], b: [0, 0, 0.034] },
        { c: [-0.015, -0.01, 0], a: [0, 0.062, 0], b: [0, 0, 0.039] },
        { c: [0.04, -0.018, 0], a: [0, 0.053, 0], b: [0, 0, 0.041] },
        { c: [0.11, -0.036, s * 0.003], a: [0, 0.037, 0], b: [0, 0, 0.046] },
        { c: [0.175, -0.045, s * 0.002], a: [0, 0.029, 0], b: [0, 0, 0.042] },
        { c: [0.212, -0.049, 0], a: [0, 0.018, 0], b: [0, 0, 0.026] },
      ],
      n(16),
      'boot',
      { sub: hi ? 2 : 1 },
    );
    b.box([0.085, -0.075, 0], [0.12, 0.006, 0.039], 'black');
    if (mid) {
      b.box([-0.04, -0.07, 0], [0.024, 0.011, 0.031], 'black');
      // the slider on the little toe
      b.rings(
        [
          { c: [0.15, -0.045, s * 0.036], a: [0.034, 0, 0], b: [0, 0.02, 0], e: 2.6 },
          { c: [0.15, -0.045, s * 0.052], a: [0.027, 0, 0], b: [0, 0.015, 0], e: 2.6 },
        ],
        n(10),
        'puck',
      );
    }
    hand(b, n, s, hi, mid);
  }
}
// a gloved fist around a grip that lies along z, 10 mm under the origin
function hand(b, n, s, hi, mid) {
  const R = s > 0;
  // the glove's cuff goes over the sleeve, with a coloured band round its mouth
  b.bone = R ? BONE.faR : BONE.faL;
  const cuff = (rows, mat) =>
    b.rings(
      rows.map(([f, r]) => ({ c: [0, -DIM.L1a - DIM.L2a * f, 0], a: [r, 0, 0], b: [0, 0, r * 0.96] })),
      n(16),
      mat,
      { sub: 1 },
    );
  cuff(
    [
      [0.7, 0.047],
      [0.705, 0.0535],
      [0.78, 0.0515],
      [0.88, 0.044],
      [0.96, 0.0405],
      [1.0, 0.037],
      [1.03, 0.028],
    ],
    'suit2',
  );
  if (mid)
    cuff(
      [
        [0.722, 0.05],
        [0.726, 0.0555],
        [0.768, 0.0545],
        [0.772, 0.049],
      ],
      'accent',
    );
  b.bone = R ? BONE.haR : BONE.haL;
  // gauntlet and back of the hand
  b.rings(
    [
      { c: [-0.072, 0.02, 0], a: [0, 0.024, 0], b: [0, 0, 0.024] },
      { c: [-0.062, 0.02, 0], a: [0, 0.035, 0], b: [0, 0, 0.036] },
      { c: [-0.035, 0.016, 0], a: [0, 0.03, 0], b: [0, 0, 0.041] },
      { c: [0.0, 0.018, 0], a: [0, 0.026, 0], b: [0, 0, 0.047], e: 2.5 },
      { c: [0.022, 0.012, 0], a: [0, 0.022, 0], b: [0, 0, 0.046], e: 2.5 },
    ],
    n(16),
    'glove',
    { sub: hi ? 2 : 1 },
  );
  if (!mid) {
    b.rings(
      [
        { c: [0.02, 0.006, 0], a: [0, 0.026, 0], b: [0, 0, 0.046] },
        { c: [0.036, -0.018, 0], a: [0.014, 0.012, 0], b: [0, 0, 0.044] },
        { c: [0.014, -0.044, 0], a: [0.006, 0.012, 0], b: [0, 0, 0.04] },
      ],
      n(12),
      'glove',
    );
    return;
  }
  // the strap across the wrist
  b.rings(
    [
      { c: [-0.059, 0.0195, 0], a: [0, 0.0365, 0], b: [0, 0, 0.0385] },
      { c: [-0.056, 0.019, 0], a: [0, 0.0378, 0], b: [0, 0, 0.0398] },
      { c: [-0.04, 0.0166, 0], a: [0, 0.0338, 0], b: [0, 0, 0.0425] },
      { c: [-0.037, 0.0162, 0], a: [0, 0.0318, 0], b: [0, 0, 0.0415] },
    ],
    n(16),
    'dark',
  );
  // hard knuckles
  b.rings(
    [
      { c: [-0.022, 0.044, 0], a: [0, 0.006, 0], b: [0, 0, 0.03] },
      { c: [0.004, 0.045, 0], a: [0, 0.009, 0], b: [0, 0, 0.038], e: 2.6 },
      { c: [0.026, 0.034, 0], a: [0, 0.007, 0], b: [0, 0, 0.036], e: 2.6 },
    ],
    n(10),
    'suit',
    { sub: hi ? 2 : 1 },
  );
  for (let i = 0; i < 4; i++) {
    const z = s * (0.035 - i * 0.0232), // from the little finger, on the outside, to the first
      r = i === 0 ? 0.0105 : 0.012,
      lever = i === 3; // one finger always covers the lever
    b.pipe(
      lever
        ? [
            [0.012, 0.014, z],
            [0.046, 0.012, z],
            [0.074, 0.002, z],
            [0.09, -0.014, z],
            [0.086, -0.026, z],
          ]
        : [
            [0.008, 0.018, z],
            [0.03, 0.008, z],
            [0.034, -0.016, z],
            [0.018, -0.036, z],
            [-0.004, -0.036, z],
          ],
      [r * 1.12, r * 1.08, r, r * 0.92, r * 0.55],
      Math.max(5, n(9)),
      'glove',
      hi ? 3 : 1,
    );
  }
  // the thumb goes underneath
  b.pipe(
    [
      [-0.03, 0.006, -s * 0.03],
      [-0.014, -0.022, -s * 0.044],
      [0.012, -0.038, -s * 0.036],
      [0.024, -0.036, -s * 0.026],
    ],
    [0.017, 0.015, 0.0125, 0.007],
    Math.max(5, n(9)),
    'glove',
    hi ? 3 : 1,
  );
}
