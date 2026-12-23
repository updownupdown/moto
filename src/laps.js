// Two laps side by side: where the time goes along the lap, the speed of both, and the three corners with the most to gain.
import { store, fmt, gap, ghostKey, loadGhost } from './store.js';
import { targets } from './race.js';
import { LEVELS } from './bike.js';
import { CLASSES, forProfile } from './classes.js';
import { cornerAt } from './corners.js';
import { medalGhost } from './ghost.js';
import { $, el, MEDALS } from './ui.js';

// A saved lap has ten samples a second. This turns it into time and speed at every step of the track.
export function spread(track, lap) {
  const { n, ds, len } = track,
    t = new Float32Array(n + 1),
    v = new Float32Array(n + 1),
    lean = new Float32Array(n + 1);
  let i = -1,
    base = 0,
    last = 0;
  const S = lap.a.map((q, k) => {
    const p = track.project(q[0], q[1], i, {});
    i = p.i;
    if (k && p.s - last < -len / 2) base += len;
    if (!k && p.s > len / 2) base = -len;
    last = p.s;
    return p.s + base;
  });
  const N = S.length - 1,
    end = lap.t * 10;
  for (let j = 0, k = 0; j <= n; j++) {
    const s = j * ds;
    while (k < N - 1 && S[k + 1] < s) k++;
    const f = Math.max(-1, Math.min(1.5, (s - S[k]) / Math.max(0.1, S[k + 1] - S[k]))),
      g = Math.max(0, Math.min(1, f)),
      a = lap.a[k],
      b = lap.a[k + 1];
    t[j] = Math.max(0, Math.min(end, k + f)) / 10;
    v[j] = a[5] + (b[5] - a[5]) * g;
    lean[j] = Math.abs(a[4] + (b[4] - a[4]) * g);
  }
  t[0] = 0;
  t[n] = lap.t;
  return { t, v, lean };
}

// seconds lost to the other lap around each corner, the biggest first
export function losses(track, A, B) {
  const C = track.data.corners,
    at = s => Math.min(track.n, Math.max(0, Math.round(s / track.ds))),
    d = i => A.t[i] - B.t[i];
  return C.map((c, q) => {
    const from = q ? (C[q - 1].b + c.a) / 2 : 0,
      to = q < C.length - 1 ? (c.b + C[q + 1].a) / 2 : track.len;
    return { q, s: c.s, d: d(at(to)) - d(at(from)) };
  }).sort((x, y) => y.d - x.d);
}

// mine: { t, a, name }, others: the same, the first one shown first
// practise: called with a place on the lap to ride that corner again and again
export function compare(track, mine, others, practise) {
  const { n, len } = track,
    mph = store.set.units === 'mph',
    [x0, x1, z0, z1] = [track.x, track.z].flatMap(a => [Math.min(...a), Math.max(...a)]),
    k = 100 / Math.max(x1 - x0, z1 - z0),
    P = i => `${((track.x[i % n] - x0) * k).toFixed(1)} ${((track.z[i % n] - z0) * k).toFixed(1)}`,
    marks = [],
    X = i => ((i / n) * 300).toFixed(1),
    A = spread(track, mine);
  for (let i = 0; i < n; i += Math.ceil(n / 150)) marks.push(i);
  marks.push(n);
  const bends = track.data.corners
      .map(
        c =>
          `<path class="bend" d="M${((c.a / len) * 300).toFixed(1)} 98H${(((c.b < c.a ? len : c.b) / len) * 300).toFixed(1)}"/>`,
      )
      .join(''),
    v = el(
      `<div class="veil"><div class="sheet about laps"><div class="cols"><svg class="lap" viewBox="-4 -4 ${((x1 - x0) * k + 8).toFixed(1)} ${((z1 - z0) * k + 8).toFixed(1)}"></svg><div><h2 class="num"></h2><div class="gain"></div><div class="pick"><div class="seg" role="group"${others.length < 2 ? ' hidden' : ''}>${others.map((o, i) => `<button data-i="${i}">${o.name}</button>`).join('')}</div><button class="btn go1" hidden>Practise</button><button class="btn hot">Done</button></div></div></div><div class="tell"><b></b><span class="num"></span></div><svg class="hill" viewBox="0 0 300 100" preserveAspectRatio="none"></svg></div></div>`,
    ),
    q = s => v.querySelector(s);
  let B, at;
  const show = w => {
    const o = others[w];
    B = spread(track, o);
    for (const b of v.querySelectorAll('.seg button')) {
      b.classList.toggle('on', +b.dataset.i === w);
      b.setAttribute('aria-pressed', +b.dataset.i === w);
    }
    const d = i => A.t[i] - B.t[i],
      lo = Math.min(0, ...marks.map(d)),
      hi = Math.max(0.3, ...marks.map(d)),
      top = Math.max(...A.v, ...B.v),
      low = Math.min(...A.v.slice(marks[1]), ...B.v.slice(marks[1])) * 0.9,
      D = x => (2 + ((x - lo) / (hi - lo)) * 26).toFixed(1),
      V = L => 'M' + marks.map(i => `${X(i)} ${(94 - ((Math.max(low, L.v[i]) - low) / (top - low)) * 60).toFixed(1)}`).join('L'),
      off = mine.t - o.t;
    q('h2').textContent = `${fmt(mine.t, 2)}, ${Math.abs(off).toFixed(2)} ${off > 0 ? 'behind' : 'ahead of'} ${o.who}`;
    // the map: red where time is lost, green where it is gained, strongest at the worst places of this lap
    const rate = marks.slice(0, -1).map((i, j) => (d(marks[j + 1]) - d(i)) / Math.max(0.01, B.t[marks[j + 1]] - B.t[i])),
      full = Math.max(0.04, rate.map(Math.abs).sort((a, b) => b - a)[Math.floor(rate.length / 12)]);
    q('.lap').innerHTML =
      marks
        .slice(0, -1)
        .map((i, j) => {
          const e = marks[j + 1],
            r = rate[j] / full,
            c = r > 0 ? 'var(--hot)' : 'var(--good)';
          return `<path d="M${P(i)}L${P(e)}" style="stroke:color-mix(in srgb, ${c} ${Math.round(Math.min(1, Math.abs(r)) ** 1.5 * 100)}%, #7d8087)"/>`;
        })
        .join('') + `<circle class="line" r="2.1" cx="${P(0).replace(' ', '" cy="')}"/><circle class="dot" r="3.2"/>`;
    q('.hill').innerHTML =
      `<path class="zero" d="M0 ${D(0)}H300"/><path class="diff" d="M0 ${D(0)}L${marks.map(i => `${X(i)} ${D(d(i))}`).join('L')}L300 ${D(0)}Z"/><path class="them" d="${V(B)}"/><path class="top" d="${V(A)}"/>${bends}<path class="now" d="M0 0V100"/>`;
    const L = losses(track, A, B)
      .filter(x => x.d > 0.04)
      .slice(0, 3);
    q('.gain').innerHTML = L.length
      ? `<small>Most time to gain</small>${L.map(x => `<button data-s="${x.s}"><span>${place(x.s, x.q)}</span><b class="num">${x.d.toFixed(2)} s</b></button>`).join('')}`
      : `<p>${off > 0 ? 'Nearly the same all the way round.' : 'Quicker or level in every corner.'}</p>`;
    if (at != null) look(at);
    else {
      q('.tell b').textContent = 'Drag along the lap';
      q('.tell span').innerHTML = `<i></i>You <i class="o"></i>${o.name}`;
    }
  };
  const place = (s, c) => {
    const m = cornerAt(track, s, 10, 10);
    return m ? m[0].toUpperCase() + m.slice(1) : `Turn ${c + 1}`;
  };
  const look = s => {
    at = s;
    const i = Math.min(n - 1, Math.round(s / track.ds)),
      c = track.data.corners.findIndex(c => (c.b < c.a ? s >= c.a || s <= c.b : s >= c.a - 8 && s <= c.b + 8)),
      [a, b] = P(i).split(' '),
      u = x => Math.round(x * (mph ? 2.23694 : 3.6));
    q('.dot').setAttribute('cx', a);
    q('.dot').setAttribute('cy', b);
    q('.now').setAttribute('transform', `translate(${X(i)} 0)`);
    v.firstChild.classList.add('live');
    q('.go1').hidden = c < 0 || !practise;
    q('.tell b').textContent = c < 0 ? 'Straight' : place(s, c);
    q('.tell span').innerHTML =
      `<i></i>${u(A.v[i])} <i class="o"></i>${u(B.v[i])} ${mph ? 'mph' : 'km/h'}<em>${Math.round(A.lean[i] * 57.3)}° of lean</em><em>${gap(A.t[i] - B.t[i])} s</em>`;
  };
  const slide = (e, to) => {
    e.onpointerdown = p => {
      try {
        e.setPointerCapture(p.pointerId);
      } catch {}
      look(to(p));
    };
    e.onpointermove = p => p.buttons && look(to(p));
  };
  slide(q('.hill'), p => {
    const r = q('.hill').getBoundingClientRect();
    return Math.max(0, Math.min(0.9999, (p.clientX - r.left) / r.width)) * len;
  });
  slide(q('.lap'), p => {
    const m = new DOMPoint(p.clientX, p.clientY).matrixTransform(q('.lap').getScreenCTM().inverse()),
      x = m.x / k + x0,
      z = m.y / k + z0;
    let best = 1e12,
      i = 0;
    for (let j = 0; j < n; j++) {
      const d = (track.x[j] - x) ** 2 + (track.z[j] - z) ** 2;
      if (d < best) {
        best = d;
        i = j;
      }
    }
    return i * track.ds;
  });
  v.onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.classList.contains('go1')) practise(at);
    else if (b.dataset.i) show(+b.dataset.i);
    else if (b.dataset.s) look(+b.dataset.s);
    else v.remove();
  };
  show(0);
  $('#ui').append(v);
}

// What a lap can be held against: the next medal to win, or gold when there is none left, and the player's best lap.
// ride: { track, level, wet, spec, grip, refLap }, as a race has them. With no lap given, the saved best is the one looked at.
export function rivals(ride, lap) {
  const { track, level, wet, spec } = ride,
    best = loadGhost(ghostKey(track.id, level, wet, spec.id)),
    mine = lap || best;
  if (!mine) return null;
  const T = targets(track, level, wet, spec.id),
    m = Math.min(3, T.filter(x => (best?.t ?? 1e9) <= x).length + 1),
    out = [],
    g = medalGhost(ride, T[m - 1], m);
  if (g) out.push({ ...g, name: MEDALS[m], who: MEDALS[m].toLowerCase() });
  if (lap && best && Math.abs(best.t - lap.t) > 0.005) out.push({ ...best, name: 'Your best', who: 'your best' });
  return out.length ? { mine, out } : null;
}
// the same for a circuit that is not being ridden
export const parked = (track, level, cls) => ({
  track,
  level,
  wet: 0,
  spec: CLASSES[cls],
  grip: 1,
  refLap: track.speedProfile({ mu: 1.5 * LEVELS[level].grip, brake: 1.12, ...forProfile(CLASSES[cls]) }),
});
