// Everything that gets painted: bodywork, leathers and helmet, drawn on one sheet for each team.
import { MAKES } from '../makes.js';
import * as T from '../../vendor/three.min.js';
import { lin } from './common.js';
import { REG } from './bikemesh.js';
import { PAPER, middle } from './bodywork.js';
import { VISOR } from './ridermesh.js';
import { store } from '../store.js';

const W = 1024,
  H = 512; // the sheet, as the drawings below measure it
const dark = c => {
  const v = lin(c);
  return v.x * 0.3 + v.y * 0.6 + v.z * 0.1 < 0.2;
};
const on = c => (dark(c) ? '#f6f4ee' : '#101116');

// The bodywork is drawn in metres, seen from the right with y up, on the sheet that paper() in bodywork.js folds round the bike.
// Each scheme gets the second colour, the accent, and fill(path, colour) or line(path, colour, width).
const SCHEMES = {
  // a dark keel that climbs to the nose, with a blade of light along its edge
  spear({ s, a, fill }) {
    fill('M-.6 .0L-.6 .26L-.16 .30L.02 .36C.25 .43 .42 .55 .60 .705L1.1 .745L1.1 0Z', s);
    fill('M-.16 .345L.02 .395C.24 .46 .40 .57 .56 .715L.66 .722C.46 .55 .28 .43 .02 .36L-.16 .30Z', a);
    fill('M-.5 .93L-.12 .55L.05 .70L-.14 .77L-.47 .985Z', s);
    fill('M-.82 1.30L-.46 1.30L-.46 1.225L-.80 1.262Z', s);
    fill('M-.47 .985L-.14 .77L.05 .70L.075 .72L-.12 .80L-.45 1.025Z', a);
    fill('M.5 1.12L.5 1.03L.68 .955C.78 .92 .84 .905 1.1 .90L1.1 1.12Z', s);
    fill('M.5 1.03L.68 .955C.78 .92 .84 .905 1.1 .90L1.1 .875C.84 .88 .77 .895 .66 .93L.5 .995Z', a);
    fill('M-.16 1.2L-.16 1.13C0 1.10 .2 1.10 .42 1.05L.42 1.2Z', s);
  },
  // long curves that run from the nose over the flank and up the tail
  wave({ s, a, fill }) {
    fill('M1.1 .70C.70 .72 .52 .66 .36 .55C.2 .44 .06 .42 -.2 .43L-.2 .56C-.02 .56 .14 .60 .28 .67C.4 .73 .7 .80 1.1 .80Z', s);
    fill(
      'M1.1 .67C.72 .69 .55 .635 .40 .53C.24 .415 .06 .385 -.2 .39L-.2 .425C.06 .415 .21 .435 .37 .545C.53 .655 .71 .715 1.1 .695Z',
      a,
    );
    fill('M-.85 1.17C-.65 1.13 -.5 1.03 -.36 .90C-.25 .80 -.1 .72 .1 .69L.0 .55L-.2 .55L-.5 .85Z', s);
    fill(
      'M-.85 1.205C-.63 1.165 -.47 1.055 -.34 .925C-.23 .825 -.08 .745 .1 .715L.1 .69C-.1 .72 -.25 .80 -.36 .90C-.5 1.03 -.65 1.13 -.85 1.17Z',
      a,
    );
    fill('M-.16 1.2L-.16 1.10C-.02 1.00 .2 1.03 .42 1.12L.42 1.2Z', s);
    fill('M.5 1.12L.62 .95C.72 .90 .86 .915 1.1 .93L1.1 1.12Z', s);
  },
  // shards that point the way the bike goes
  shards({ s, a, fill }) {
    fill('M.10 .14L.40 .74L.62 .74L.36 .14Z', s);
    fill('M-.10 .14L.20 .74L.30 .74L.02 .14Z', s);
    fill('M.40 .14L.655 .74L.70 .74L.45 .14Z', a);
    fill('M-.20 .30L.0 .74L.045 .74L-.19 .24Z', a);
    fill('M-.62 1.30L-.80 .90L-.68 .90L-.50 1.30Z', s);
    fill('M-.47 1.30L-.60 .98L-.555 .95L-.43 1.24Z', a);
    fill('M-.36 1.10L-.40 .84L-.25 .68L-.17 1.05Z', s);
    fill('M-.02 1.2L-.06 .78L.10 .74L.16 1.2Z', s);
    fill('M.21 1.2L.155 .76L.20 .76L.26 1.2Z', a);
    fill('M.5 1.12L.70 .84L.86 .84L.74 1.12Z', s);
    fill('M.78 1.12L.90 .84L.94 .84L.83 1.12Z', a);
  },
  // two halves: the front one wears the other colour
  split({ s, a, fill }) {
    fill('M.16 .1L.34 .74L.42 1.2L1.1 1.2L1.1 .1Z', s);
    fill('M.10 .1L.285 .74L.36 1.2L.385 1.2L.31 .74L.13 .1Z', a);
    fill('M-.85 1.30L-.85 .9L-.60 .9L-.50 1.30Z', s);
    fill('M-.475 1.30L-.575 .9L-.55 .9L-.45 1.30Z', a);
    fill('M.5 1.12L.5 1.035L.70 .945C.8 .915 .9 .905 1.1 .905L1.1 .93C.9 .93 .82 .94 .72 .97L.56 1.05Z', a);
  },
  // one broad band with pinstripes, from the nose over the tank to the tail, as they used to paint them
  band({ s, a, fill, line }) {
    fill(
      'M1.1 .88L.7 .84L.5 .76L.4 .93C.2 .95 .0 .95 -.15 .91L-.46 1.05L-.82 1.20L-.82 1.12L-.5 .97L-.15 .80C0 .84 .2 .84 .36 .80L.5 .70L.72 .74L1.1 .78Z',
      s,
    );
    line('M1.1 .905L.69 .865L.51 .79L.41 .955C.2 .975 .0 .975 -.15 .935L-.46 1.075L-.82 1.225', a, 0.011);
    fill('M-.2 .14L-.2 .335L.44 .315L.6 .14Z', s);
    line('M-.2 .36L.46 .34', a, 0.011);
  },
  // bare carbon with one bright edge
  carbon({ s, a, fill, line, weave }) {
    weave();
    fill('M-.16 .345L.02 .395C.24 .46 .40 .57 .56 .715L.62 .72C.43 .56 .27 .44 .02 .372L-.16 .315Z', a);
    fill('M-.82 1.30L-.46 1.30L-.46 1.225L-.80 1.262Z', a);
    line('M.5 1.03L.68 .955C.78 .92 .84 .905 1.1 .90', a, 0.014);
    line('M-.47 .985L-.14 .77L.05 .70', a, 0.012);
    line('M-.16 1.08C0 1.06 .2 1.06 .42 1.01', a, 0.01);
  },
  // driven rain
  rain({ s, a, line }) {
    for (let i = 0; i < 90; i++) {
      const x = ((i * 0.317) % 2.1) - 0.9,
        y = 0.1 + ((i * 0.193) % 1.2),
        l = 0.1 + ((i * 29) % 70) / 330;
      line(`M${x} ${y}L${x - l} ${y - l * 0.42}`, i % 4 ? s : a, 0.006 + (i % 3) * 0.006);
    }
  },
  // outlines that glow in the dark
  neon({ s, a, fill, line, glow }) {
    fill('M-.6 .0L-.6 .26L-.16 .30L.02 .36C.25 .43 .42 .55 .60 .705L1.1 .745L1.1 0Z', s);
    glow(a);
    for (const [d, w] of [
      [0, 0.016],
      [0.05, 0.007],
    ]) {
      line(`M-.16 ${0.31 + d}L.02 ${0.37 + d}C.24 ${0.44 + d} .40 ${0.55 + d} .56 ${0.7 + d}`, a, w);
      line(`M-.80 ${1.25 - d}L-.47 ${1.2 - d}L-.45 ${1.03 - d}L-.14 ${0.8 - d}`, a, w);
      line(`M.52 ${1.04 - d}L.68 ${0.965 - d}C.78 ${0.93 - d} .84 ${0.91 - d} 1.1 ${0.905 - d}`, a, w);
      line(`M-.14 ${1.07 - d}C0 ${1.08 - d} .2 ${1.07 - d} .40 ${1.0 - d}`, a, w);
    }
    glow(null);
  },
};

// Little signs for the invented sponsors, each in a box one unit wide and high with the middle at 0, 0
const SIGNS = {
  NORVANE: 'M-.5 .4L-.1 -.4L.1 -.4L-.26 .4ZM0 .4L.24 -.1L.5 .4Z',
  VANTRO: 'M-.5 -.4L.5 -.4L0 .45ZM-.18 -.2L.0 .12L.18 -.2Z',
  QUILLON: 'M-.42 .45C-.4 -.2 0 -.5 .5 -.45C.45 0 .15 .3 -.24 .24L-.3 .45Z',
  OSTERA: 'M0 -.5C.2 -.15 .38 0 .38 .18A.38 .32 0 0 1 -.38 .18C-.38 0 -.2 -.15 0 -.5Z',
  LUMAREL:
    'M-.3 0A.3 .3 0 0 1 .3 0A.3 .3 0 0 1 -.3 0ZM-.5 -.42L-.26 -.3L-.32 -.22ZM.5 -.42L.26 -.3L.32 -.22ZM-.5 .42L-.26 .3L-.32 .22ZM.5 .42L.26 .3L.32 .22Z',
  ZEPHRA:
    'M-.5 -.1C-.2 -.5 .1 .1 .5 -.3L.5 -.05C.1 .35 -.2 -.25 -.5 .15ZM-.5 .28C-.2 -.12 .1 .48 .5 .08L.5 .28C.1 .68 -.2 .08 -.5 .48Z',
  KESTRAN: 'M-.5 -.35C0 -.35 .2 -.1 .5 -.4C.42 .1 .1 .42 -.12 .42C-.05 .25 -.08 .12 -.18 .02C-.3 -.1 -.4 -.2 -.5 -.35Z',
  HALDREN: 'M-.25 -.45L.25 -.45L.5 0L.25 .45L-.25 .45L-.5 0ZM-.14 -.24L-.28 0L-.14 .24L.14 .24L.28 0L.14 -.24Z',
  TORVANE: 'M.1 -.5L-.35 .08L-.05 .08L-.15 .5L.36 -.12L.04 -.12Z',
  BRIOLENE: 'M-.4 .4C-.5 -.3 0 -.45 .45 -.45C.45 .1 .2 .5 -.4 .4ZM-.3 .32L.25 -.25L-.18 .33Z',
  PARALLAX: 'M-.5 .4L-.25 -.4L-.08 -.4L-.33 .4ZM-.17 .4L.08 -.4L.25 -.4L0 .4ZM.16 .4L.41 -.4L.5 -.4L.33 .4Z',
};
const sign = name =>
  new Path2D(SIGNS[name.split(' ')[0]] || 'M-.4 0A.4 .4 0 0 1 .4 0A.4 .4 0 0 1 -.4 0ZM-.2 0A.2 .2 0 0 0 .2 0A.2 .2 0 0 0 -.2 0Z');

// a name with its sign in front, centred on 0, 0 and at most `w` wide
function brand(g, name, w, px, ink, edge) {
  g.font = `italic 900 ${px}px Arial, sans-serif`;
  const t = g.measureText(name).width,
    all = t + px * 1.05,
    k = Math.min(1, w / all);
  g.save();
  g.scale(k, k);
  g.fillStyle = ink;
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  if (edge) {
    g.strokeStyle = edge;
    g.lineWidth = px * 0.2;
    g.lineJoin = 'round';
    g.strokeText(name, -all / 2 + px * 1.05, px * 0.04);
  }
  g.fillText(name, -all / 2 + px * 1.05, px * 0.04);
  g.translate(-all / 2 + px * 0.42, -px * 0.01);
  g.scale(px * 0.78, px * 0.78);
  g.fill(sign(name), 'evenodd');
  g.restore();
}

function bodywork(g, team, left) {
  const [m, s, a] = [team.main, team.second, team.accent],
    ink = team.ink || on(m),
    R = left ? REG.L : REG.R,
    // sheet position of a point in metres, as at() in bikemesh.js places it
    X = x => {
      const u = (x - PAPER.x) / PAPER.w;
      return W * (R[0] + R[2] * (0.01 + 0.98 * (left ? 1 - u : u)));
    },
    Y = y => H * (1 - R[1] - R[3] * (0.01 + (0.98 * (y - PAPER.y)) / PAPER.h)),
    metres = () => g.transform(X(1) - X(0), 0, 0, Y(1) - Y(0), X(0), Y(0));
  g.save();
  g.beginPath();
  g.rect(W * R[0], H * (1 - R[1] - R[3]), W * R[2], H * R[3]);
  g.clip();
  g.fillStyle = m;
  g.fillRect(W * R[0], 0, W * R[2], H * R[3]);
  g.save();
  metres();
  const fill = (d, c) => {
      g.fillStyle = c;
      g.fill(new Path2D(d));
    },
    line = (d, c, w) => {
      g.strokeStyle = c;
      g.lineWidth = w;
      g.stroke(new Path2D(d));
    };
  (SCHEMES[team.scheme] || SCHEMES.spear)({
    s,
    a,
    fill,
    line,
    glow: c => {
      g.shadowColor = c || 'transparent';
      g.shadowBlur = c ? 14 : 0;
    },
    weave: () => {
      g.save();
      g.setTransform(g.getTransform().scale(1 / 256, 1 / 256));
      for (let y = 30; y < 340; y += 6)
        for (let x = -232; x < 290; x += 6) {
          g.fillStyle = ((x + y) / 6) % 4 < 2 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.30)';
          g.fillRect(x, y, 6, 6);
        }
      g.restore();
    },
  });
  // the joints between the panels
  line(
    'M-.05 .395L.47 .39M.46 .77L.52 .60L.64 .605M-.30 .40L-.05 .395M.47 .39L.60 .405M-.44 .95L-.52 1.09',
    'rgba(8,9,11,.5)',
    0.004,
  );
  line('M-.05 .3995L.47 .3945M.4645 .77L.5245 .604L.64 .6095', 'rgba(255,255,255,.16)', 0.0025);
  // quarter-turn screws along the joints
  for (const [x, y] of [
    [0.0, 0.41],
    [0.16, 0.408],
    [0.32, 0.405],
    [0.455, 0.404],
    [0.485, 0.735],
    [0.53, 0.62],
    [-0.2, 0.41],
    [-0.12, 0.62],
    [-0.47, 1.0],
    [-0.5, 1.075],
    [0.56, 0.42],
  ]) {
    g.fillStyle = 'rgba(8,9,11,.7)';
    g.beginPath();
    g.arc(x, y, 0.0085, 0, 7);
    g.fill();
    g.fillStyle = 'rgba(190,190,195,.85)';
    g.beginPath();
    g.arc(x, y, 0.0058, 0, 7);
    g.fill();
    g.fillStyle = 'rgba(8,9,11,.8)';
    g.fillRect(x - 0.0045, y - 0.0009, 0.009, 0.0018);
  }
  // textured dark knee-grip pads on the sides of the tank
  g.fillStyle = 'rgba(14,15,18,.68)';
  g.fill(new Path2D('M-.05 .79C.04 .78 .14 .80 .20 .84L.18 .91C.10 .89 .02 .88 -.06 .87Z'));
  g.fillStyle = 'rgba(255,255,255,.11)';
  for (let gx = -0.04; gx <= 0.17; gx += 0.022)
    for (let gy = 0.805; gy <= 0.885; gy += 0.02) g.fillRect(gx, gy, 0.009, 0.008);
  // subtle hot-air shadow trail behind the side fairing gills
  const vent = g.createLinearGradient(0.49, 0.38, 0.30, 0.42);
  vent.addColorStop(0, 'rgba(8,9,12,.42)');
  vent.addColorStop(1, 'rgba(8,9,12,0)');
  g.fillStyle = vent;
  g.fillRect(0.28, 0.29, 0.22, 0.2);
  // road dirt low down behind the front wheel, and rubber thrown up at the back
  const dirt = (x0, y0, x1, y1, k) => {
    const q = g.createLinearGradient(x0, y0, x1, y1);
    q.addColorStop(0, `rgba(20,17,14,${k})`);
    q.addColorStop(1, 'rgba(20,17,14,0)');
    g.fillStyle = q;
    g.fillRect(-1, 0, 2.1, 0.8);
  };
  dirt(0, 0.17, 0, 0.34, 0.5);
  dirt(0.62, 0.3, 0.42, 0.42, 0.35);
  g.restore();
  // words stay upright on both sides. px is their height on the sheet, w the room they have in metres
  const put = (x, y, tilt, f) => {
    g.save();
    g.translate(X(x), Y(y));
    g.rotate(left ? tilt : -tilt);
    f();
    g.restore();
  };
  const under = team.inkLow || on(['split', 'spear', 'neon', 'band'].includes(team.scheme) ? s : m);
  put(0.19, 0.432, 0.03, () => {
    // an edge in the colour of the panel keeps the big name readable across the stripes
    g.lineJoin = 'round';
    g.font = 'italic 900 44px Arial, sans-serif';
    const k = Math.min(1, 124 / g.measureText(team.sponsor).width);
    g.scale(k, k * 1.12);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 7;
    g.strokeStyle = dark(ink) ? '#f6f4ee' : '#101116';
    if (team.edge) g.strokeStyle = team.edge;
    g.strokeText(team.sponsor, 0, 0);
    g.fillStyle = ink;
    g.fillText(team.sponsor, 0, 0);
  });
  put(0.17, 0.318, 0.02, () => brand(g, team.sponsor2, 104, 21, under, team.scheme === 'shards' && m));
  // a small name low on the belly
  put(-0.2, 0.3, 0.02, () => brand(g, team.sponsor.split(' ')[0], 34, 8, under));
  put(0.13, 0.955, 0, () => {
    g.font = 'italic 900 21px Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = team.inkTank || ink;
    g.fillText((MAKES[team.make] || MAKES.felsina).name.toUpperCase(), 0, 0, 92);
  });
  put(-0.19, 0.735, -0.66, () =>
    brand(g, team.sponsor2.split(' ')[0], 66, 14, on(team.scheme === 'split' || team.scheme === 'shards' ? m : s)),
  );
  const plate = team.plate || '#f4f2ea',
    pink = team.plateInk || on(plate),
    number = (px, w, style = 'italic ') => {
      g.font = `${style}900 ${px}px Arial, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = pink;
      g.fillText(String(team.num), -px * 0.03, px * 0.05, w);
    };
  // the tail's number panel
  g.save();
  metres();
  fill('M-.485 1.115L-.705 1.205L-.722 1.10L-.60 .975L-.505 .945Z', plate);
  g.restore();
  put(-0.594, 1.1, 0.02, () => number(28, 31, '')); // upright, as the tail leans enough by itself
  // The one on the nose straddles the middle, so each side carries half. The middle leans back as it climbs: thin slices that
  // follow it make the halves meet
  const y0 = 0.842,
    px = Y(0) - Y(1),
    sliced = draw => {
      for (let t = -28; t < 28; t += 3) {
        const y = y0 - (t + 1.5) / px,
          lean = (((middle(y + 0.01) - middle(y - 0.01)) / 0.02) * (X(1) - X(0))) / -px;
        g.save();
        g.transform(1, 0, lean, 1, X(middle(y)) - lean * (t + 1.5), Y(y0));
        g.beginPath();
        g.rect(-60, t, 120, 3.5);
        g.clip();
        draw();
        g.restore();
      }
    };
  sliced(() => {
    g.fillStyle = plate;
    g.beginPath();
    g.roundRect(-36, -23, 72, 45, 9);
    g.fill();
  });
  sliced(() => number(42, 60));
  g.restore();
}

// What makes painted leather look sewn: seams with stitches, ribbed stretch panels, creases, scuffs and small badges
const sewing = g => ({
  seam(d) {
    const p = new Path2D(d);
    g.lineCap = 'butt';
    g.strokeStyle = 'rgba(0,0,0,.5)';
    g.lineWidth = 1.5;
    g.stroke(p);
    g.save();
    g.translate(1.6, 1.6);
    g.strokeStyle = 'rgba(255,255,255,.2)';
    g.lineWidth = 0.9;
    g.setLineDash([2.2, 1.6]);
    g.stroke(p);
    g.restore();
  },
  // ribs run across x when `up` is false
  stretch(x, y, w, h, up) {
    g.fillStyle = '#17181c';
    g.beginPath();
    g.roundRect(x, y, w, h, 3);
    g.fill();
    for (let i = 1.5; i < (up ? h : w) - 1; i += 4.5) {
      g.fillStyle = 'rgba(255,255,255,.17)';
      up ? g.fillRect(x + 1, y + i, w - 2, 1.5) : g.fillRect(x + i, y + 1, 1.5, h - 2);
    }
  },
  // a soft crease: shade in the valley, light along its upper edge
  crease(d, w = 7, k = 1) {
    const p = new Path2D(d);
    g.save();
    g.lineCap = 'round';
    for (const [f, a] of [
      [1, 0.035],
      [0.6, 0.06],
      [0.26, 0.11],
    ]) {
      g.strokeStyle = `rgba(0,0,0,${a * k})`;
      g.lineWidth = w * f;
      g.stroke(p);
    }
    g.translate(0, -w * 0.62);
    for (const [f, a] of [
      [0.7, 0.06],
      [0.3, 0.1],
    ]) {
      g.strokeStyle = `rgba(255,255,255,${a * k})`;
      g.lineWidth = w * f;
      g.stroke(p);
    }
    g.restore();
  },
  scuff(x, y, r) {
    for (let i = 0; i < 22; i++) {
      const a = (i * 2.4) % 6.28,
        q = r * (((i * 37) % 23) / 23);
      g.fillStyle = i % 3 ? 'rgba(205,198,188,.30)' : 'rgba(10,10,12,.35)';
      g.fillRect(x + Math.cos(a) * q, y + Math.sin(a) * q * 0.7, 3 + (i % 5) * 1.4, 0.8);
    }
  },
  badge(name, x, y, w, back, fore) {
    g.save();
    g.translate(x, y);
    g.fillStyle = back;
    g.beginPath();
    g.roundRect(-w / 2, -5.5, w, 11, 2.5);
    g.fill();
    brand(g, name, w - 5, 8, fore);
    g.restore();
  },
});

// Leathers: the back, a sleeve and a trouser leg for each side, and the patch on the chest
function leathers(g, team) {
  const [m, s, a] = [team.suit, team.suit2, team.accent],
    ink = team.suitInk || on(m),
    box = (r, f) => {
      g.save();
      g.beginPath();
      g.rect(W * r[0], H * (1 - r[1] - r[3]), W * r[2], H * r[3]);
      g.clip();
      g.translate(W * r[0], H * (1 - r[1] - r[3]));
      f(W * r[2], H * r[3]);
      g.restore();
    },
    path = (c, d) => {
      g.fillStyle = c;
      g.fill(new Path2D(d));
    };
  // the body, unrolled from the middle of the chest round the back: the back is the middle three quarters, from the collar (top) to the seat
  box(REG.back, () => {
    g.fillStyle = m;
    g.fillRect(0, 0, 256, 256);
    path(s, 'M0 0H256V58C208 62 160 86 128 86C96 86 48 62 0 58Z');
    path(a, 'M0 58C48 62 96 86 128 86C160 86 208 62 256 58V67C208 71 160 96 128 96C96 96 48 71 0 67Z');
    path(s, 'M0 92H22C30 130 46 180 52 256H0ZM256 92H234C226 130 210 180 204 256H256Z');
    path(
      a,
      'M22 92H31C39 130 55 180 61 256H52C46 180 30 130 22 92ZM234 92H225C217 130 201 180 195 256H204C210 180 226 130 234 92Z',
    );
    const sew = sewing(g);
    // a stretch panel across the small of the back, which opens as the rider crouches, and one behind each shoulder
    sew.stretch(72, 226, 112, 32, true);
    path('#17181c', 'M34 66L52 74L62 128L50 140L40 104Z');
    path('#17181c', 'M222 66L204 74L194 128L206 140L216 104Z');
    for (let i = 0; i < 14; i++) {
      g.fillStyle = 'rgba(255,255,255,.15)';
      g.fillRect(36 + i * 0.9, 72 + i * 4.6, 24 - i * 0.5, 1.4);
      g.fillRect(196 - i * 0.4, 72 + i * 4.6, 24 - i * 0.5, 1.4);
    }
    sew.seam('M62 128C70 170 74 200 72 226');
    sew.seam('M194 128C186 170 182 200 184 226');
    sew.seam('M52 74C80 98 100 100 128 100C156 100 176 98 204 74');
    sew.crease('M74 214C96 204 112 206 122 210', 8);
    sew.crease('M182 212C160 202 146 204 134 209', 8);
    sew.crease('M66 178C78 172 84 170 92 172', 7, 0.8);
    sew.crease('M190 176C178 170 172 168 164 170', 7, 0.8);
    sew.crease('M60 200C74 192 82 190 92 193', 7, 0.8);
    sew.crease('M196 198C182 190 174 188 164 191', 7, 0.8);
    // perforated ventilation zones along the lower flanks and upper back
    g.fillStyle = 'rgba(8,9,12,.28)';
    for (let y = 104; y < 210; y += 6)
      for (let x = 68; x <= 188; x += 6)
        if (Math.abs(x - 128) > 36) g.fillRect(x, y, 1.8, 1.8);
    // the zip up the chest, where the drawing meets
    g.fillStyle = 'rgba(0,0,0,.55)';
    g.fillRect(0, 70, 2, 186);
    g.fillRect(254, 70, 2, 186);
    sew.badge(team.sponsor2, 22, 150, 34, on(s), s);
    sew.badge(team.sponsor2, 234, 150, 34, on(s), s);
    g.fillStyle = ink;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = 'italic 900 78px Arial, sans-serif';
    g.fillText(String(team.num), 126, 136, 104);
    const nm = ((team.name === 'You' && store.tag) || team.name || '').toUpperCase();
    let px = 22;
    do g.font = `900 ${px--}px Arial`;
    while (g.measureText(nm).width > 118 && px > 9);
    g.fillText(nm, 128, 186);
    g.translate(128, 50); // it just fits on the hump
    g.scale(1, 1.25);
    brand(g, team.sponsor, 58, 24, on(s));
  });
  for (const left of [false, true]) {
    // a sleeve: shoulder to wrist runs to the right on the right arm; the outside of the arm is a quarter of the way up
    box(left ? REG.armL : REG.armR, (w, h) => {
      g.fillStyle = m;
      g.fillRect(0, 0, w, h);
      if (left) {
        g.translate(w, 0);
        g.scale(-1, 1);
      }
      path(s, 'M0 0H26C34 40 30 90 24 128H0Z');
      path(a, 'M26 0H33C41 40 37 90 31 128H24C30 90 34 40 26 0Z');
      path(s, 'M33 0H86V40L36 30ZM33 128H86V122L34 116Z');
      path(s, 'M112 0L192 0V54L150 40Z');
      path(a, 'M150 40L192 54V62L142 46Z');
      const sew = sewing(g);
      sew.stretch(80, 0, 34, 17); // inside of the elbow
      sew.stretch(80, 111, 34, 17);
      sew.stretch(6, 18, 62, 26); // under the arm
      sew.seam('M0 50H84C110 54 150 56 192 58');
      sew.seam('M72 74C78 60 116 58 124 72');
      sew.crease('M72 112C78 104 80 92 77 80', 7);
      sew.crease('M118 110C112 102 111 92 114 82', 7);
      sew.crease('M130 104C126 96 126 90 128 82', 5, 0.8);
      sew.crease('M40 116C46 106 46 96 42 84', 6, 0.7);
      sew.scuff(100, 92, 17);
      if (left) {
        g.translate(w, 0);
        g.scale(-1, 1);
      }
      g.translate(left ? w - 63 : 63, 93);
      brand(g, team.sponsor2.split(' ')[0], 56, 15, ink);
      g.translate(left ? -78 : 78, 0);
      brand(g, team.sponsor, 62, 15, ink);
    });
    // a trouser leg: hip to ankle, the outside a quarter of the way down
    box(left ? REG.legL : REG.legR, (w, h) => {
      g.fillStyle = m;
      g.fillRect(0, 0, w, h);
      if (left) {
        g.translate(w, 0);
        g.scale(-1, 1);
      }
      path(s, 'M0 52C30 58 60 74 92 78V128H0Z');
      path(a, 'M0 44C30 50 60 66 92 70V78C60 74 30 58 0 52Z');
      path(s, 'M84 0H110V128H84Z');
      path(a, 'M80 0H84V128H80Z');
      path(s, 'M110 52L152 40V84L110 78Z');
      const sew = sewing(g);
      sew.stretch(60, 0, 20, 13, false); // above the knee, and in the bend behind it
      sew.stretch(60, 115, 20, 13, false);
      sew.stretch(84, 52, 24, 26, false);
      sew.seam('M0 60C30 56 60 54 84 52');
      sew.seam('M56 0C54 24 54 44 58 56');
      sew.crease('M18 6C14 18 14 30 20 44', 9);
      sew.crease('M34 48C44 42 58 44 72 52', 7);
      sew.crease('M52 4C56 14 56 20 53 30', 6, 0.8);
      sew.crease('M116 6C112 16 112 28 118 40', 6);
      sew.scuff(97, 32, 18);
      if (left) {
        g.translate(w, 0);
        g.scale(-1, 1);
      }
      g.translate(left ? 148 : 44, 28);
      brand(g, team.sponsor, 70, 17, ink);
    });
  }
  g.fillStyle = s;
  g.fillRect(0, 196, 122, 60);
  g.save();
  g.translate(60, 218);
  brand(g, team.sponsor, 104, 24, on(s));
  g.translate(0, 23);
  brand(g, team.sponsor2, 88, 12, on(s));
  g.restore();
}

// mirror coatings that visors come in: blue, bronze, smoke, red and green
const COATS = ['#8a5a1e', '#5a5d64', '#3a62a0', '#7a2026', '#28694e'];
// The helmet's paint, unrolled: u runs around the head (the middle is the front), v from the rim to the crown.
function paintHelmet(g, team, s, a, ink) {
  const H = [640, 256, 384, 256],
    X = u => H[0] + u * H[2],
    Y = v => H[1] + (1 - v) * H[3],
    shape = (col, ...p) => {
      g.fillStyle = col;
      g.beginPath();
      p.forEach((q, i) =>
        q.length === 2
          ? g[i ? 'lineTo' : 'moveTo'](X(q[0]), Y(q[1]))
          : g.bezierCurveTo(X(q[0]), Y(q[1]), X(q[2]), Y(q[3]), X(q[4]), Y(q[5])),
      );
      g.fill();
    },
    both = (col, ...p) => {
      shape(col, ...p);
      shape(col, ...p.map(q => q.map((x, i) => (i % 2 ? x : 1 - x))));
    };
  g.save();
  g.beginPath();
  g.rect(...H);
  g.clip();
  g.fillStyle = team.helm || team.main;
  g.fillRect(...H);
  // crown and a sweep down behind the visor
  shape(
    s,
    [0, 0.74],
    [0.12, 0.8, 0.2, 0.62, 0.3, 0.64],
    [0.4, 0.68, 0.45, 0.72, 0.5, 0.72],
    [0.55, 0.72, 0.6, 0.68, 0.7, 0.64],
    [0.8, 0.62, 0.88, 0.8, 1, 0.74],
    [1, 1],
    [0, 1],
  );
  both(s, [0, 0.0], [0, 0.3], [0.08, 0.26, 0.16, 0.12, 0.3, 0.1], [0.38, 0.09, 0.42, 0.06, 0.44, 0]);
  both(
    a,
    [0, 0.3],
    [0.08, 0.26, 0.16, 0.12, 0.3, 0.1],
    [0.36, 0.093, 0.4, 0.07, 0.43, 0.03],
    [0.4, 0.1, 0.36, 0.13, 0.3, 0.14],
    [0.18, 0.16, 0.09, 0.31, 0, 0.345],
  );
  both(
    a,
    [0, 0.74],
    [0.12, 0.8, 0.2, 0.62, 0.3, 0.64],
    [0.4, 0.68, 0.45, 0.72, 0.5, 0.72],
    [0.5, 0.7],
    [0.45, 0.7, 0.4, 0.655, 0.3, 0.612],
    [0.2, 0.59, 0.11, 0.76, 0, 0.705],
  );
  g.fillStyle = team.ink2 || ink;
  g.font = 'italic 900 38px Arial';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (const u of [0.135, 0.865]) g.fillText(String(team.num), X(u), Y(0.42));
  // the seal around the visor, then the visor itself: a mirrored coating, darker towards the lower edge
  const edge = o => {
    g.beginPath();
    for (let k = 0; k <= 40; k++) {
      const t = k / 20 - 1;
      g.lineTo(X(0.5 + (t * (VISOR.half + o * 1.5)) / 6.283), Y(VISOR.high(t) + o));
    }
    for (let k = 40; k >= 0; k--) {
      const t = k / 20 - 1;
      g.lineTo(X(0.5 + (t * (VISOR.half + o * 1.5)) / 6.283), Y(VISOR.low(t) - o));
    }
    g.closePath();
  };
  g.fillStyle = '#08090b';
  edge(0.022);
  g.fill();
  edge(0);
  const q = g.createLinearGradient(0, Y(0.57), 0, Y(0.26)),
    tint = team.visor || COATS[(team.num || 0) % COATS.length];
  g.fillStyle = '#07090d';
  g.fill();
  q.addColorStop(0, tint);
  q.addColorStop(1, 'rgba(8,10,14,.2)');
  g.globalAlpha = 0.55; // dark, with only a breath of colour
  g.fillStyle = q;
  g.fill();
  // subtle horizontal optical reflection streak & twin MotoGP visor tear-off posts
  g.globalAlpha = 0.24;
  g.fillStyle = '#ffffff';
  g.fillRect(X(0.32), Y(0.505), X(0.68) - X(0.32), 4.5);
  g.globalAlpha = 1;
  for (const d of [-1, 1]) {
    g.fillStyle = '#d4d8dc';
    g.beginPath();
    g.arc(X(0.5 + d * 0.175), Y(0.42), 2.4, 0, 7);
    g.fill();
  }
  // intakes: a slot in the chin, one at each side of it, and two above the brow
  const slot = (u, v, w, h) => {
    g.fillStyle = '#060708';
    g.beginPath();
    g.roundRect(X(u) - w / 2, Y(v) - h / 2, w, h, h / 2);
    g.fill();
  };
  slot(0.48, 0.155, 11, 6);
  slot(0.52, 0.155, 11, 6);
  for (const d of [-1, 1]) {
    slot(0.5 + d * 0.1, 0.14, 15, 4);
    slot(0.5 + d * 0.055, 0.665, 14, 4);
    slot(0.5 + d * 0.38, 0.62, 16, 4);
  }
  g.restore();
}
export function liveryTexture(team, size = 1024) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size / 2;
  const g = c.getContext('2d');
  g.scale(size / W, size / W);
  bodywork(g, team, false);
  bodywork(g, team, true);
  leathers(g, team);
  paintHelmet(g, team, team.second, team.accent, team.ink || '#fff');
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = size > 600 ? 4 : 1;
  t.generateMipmaps = true;
  t.minFilter = T.LinearMipmapLinearFilter;
  return t;
}
