// Circuits go by the town, lake or valley they stand in, not by the name they trade under.
// A page about one circuit: a map coloured by speed, the height profile and a line of history. Drag along the lap to explore it.
import { store, fmt, rank, ghostKey, loadGhost } from './store.js';
import { CLASSES, forProfile } from './classes.js';
import { LEVELS } from './bike.js';
import { cornerAt } from './corners.js';
import { drill } from './session.js';
import { compare, parked, rivals } from './laps.js';
import { el, medal, lay, beside } from './ui.js';
const ABOUT = {
  mugello: 'Folded into a Tuscan valley, with a straight long enough for 350 km/h and hardly a flat metre anywhere else.',
  catalunya:
    'Opened in 1991, a year before the Olympics came to Barcelona. The long corners are hard on the right side of the tyre.',
  spa: 'What is left of a 14 km course on public roads. The motorcycle Grand Prix last came here in 1990.',
  portimao:
    'Opened in 2008 and soon called the rollercoaster: hardly any of the lap is flat, and several corners hide behind a crest.',
  cota: 'Opened in 2012. The climb to turn one is its signature, and the esses after it borrow from an old English airfield.',
  kyalami:
    'North of Johannesburg, more than 1,500 m above the sea. Motorcycle Grands Prix ran here from 1983 to 1985, and once more in 1992.',
  spielberg: 'Laid out in the Styrian hills in 1969. Grand Prix bikes returned in 2016 after 19 years away.',
  istanbul: 'Hosted motorcycle Grands Prix from 2005 to 2007. Turn 8 is one long left with four apexes.',
  nurburgring: 'Opened in 1984 beside a far older and longer lap through the forest, below a ruined castle.',
  silverstone: 'A wartime airfield that turned into a circuit in 1948. Much of the lap still follows the old perimeter roads.',
  zandvoort: 'Laid through the dunes beside the North Sea in 1948. Two corners were rebuilt in 2020 with 18 degrees of banking.',
  monza: 'Built in 1922. The steep oval that once joined the lap still stands among the trees of the park.',
  montreal: 'On an island in the St Lawrence made for the 1967 world’s fair, with walls close to the road.',
  watkinsglen: 'Racing moved here in 1956 from the streets of the village. The boot was added in 1971.',
  estoril: 'Close to the Atlantic, where the wind changes from lap to lap. Grand Prix bikes raced here from 2000 to 2012.',
  sepang: 'Opened in 1999 next to Kuala Lumpur’s airport. Two long straights lie back to back, with a hairpin between them.',
  suzuka:
    'Drawn as a test track in 1962 and still the only great circuit shaped like a figure of eight. Home of an eight hour motorcycle race every summer.',
  ricard: 'Opened in 1970 on a plateau above Toulon. The blue and red stripes mark run-offs that take the place of gravel.',
  shanghai:
    'Its outline follows the first character of the city’s name. Built on marshland, it held the Chinese motorcycle Grand Prix from 2005 to 2008.',
  rio: 'Rio’s motorcycle Grand Prix ran here from 1995 to 2004. The circuit was pulled down in 2012 for the Olympic Park, and this is its older, longer lap.',
  magnycours: 'Smooth as a table and exactly in the middle of France. Several of its corners copy famous ones elsewhere.',
  interlagos: 'Between two lakes. It runs anticlockwise round a natural bowl in the south of São Paulo.',
  imola: 'Run anticlockwise over the hills beside the Santerno river.',
  lusail: 'In the desert north of Doha. In 2008 it held the first motorcycle Grand Prix under floodlights.',
};
export function circuit(track, cls, ride) {
  const { n, len } = track,
    spec = CLASSES[cls],
    level = store.set.level,
    speed = track.speedProfile({ mu: 1.5 * LEVELS[level].grip, brake: 1.12, ...forProfile(spec) }),
    mph = store.set.units === 'mph',
    [x0, x1, z0, z1, y0, y1] = [track.x, track.z, track.y].flatMap(a => [Math.min(...a), Math.max(...a)]),
    k = 100 / Math.max(x1 - x0, z1 - z0),
    W = (x1 - x0) * k,
    H = (z1 - z0) * k,
    vMax = Math.max(...speed),
    vMin = Math.min(...speed),
    P = i => `${((track.x[i] - x0) * k).toFixed(1)} ${((track.z[i] - z0) * k).toFixed(1)}`,
    Y = i => 34 - ((track.y[i] - y0) / Math.max(y1 - y0, 12)) * 28,
    step = Math.ceil(n / 150),
    marks = [];
  for (let i = 0; i < n; i += step) marks.push(i);
  const paths = marks
      .map((i, j) => {
        const e = marks[j + 1] ?? n,
          mid = ((i + step / 2) % n) | 0,
          f = ((speed[mid] - vMin) / (vMax - vMin)) * 100;
        return `<path d="M${P(i)}L${P(Math.min(e, n - 1))}${e >= n ? `L${P(0)}` : ''}" style="stroke:color-mix(in srgb, var(--ink) ${f.toFixed(0)}%, var(--hot))"/>`;
      })
      .join(''),
    hill = marks.map(i => `${((i / n) * 300).toFixed(1)} ${Y(i).toFixed(1)}`).join('L') + `L300 ${Y(0).toFixed(1)}`,
    bends = track.data.corners
      .map(
        c =>
          `<path class="bend" d="M${((c.a / len) * 300).toFixed(1)} 39H${(((c.b < c.a ? len : c.b) / len) * 300).toFixed(1)}"/>`,
      )
      .join(''),
    times = Object.entries(LEVELS)
      .map(([l, q]) => {
        const b = store.best[`${track.id}.${rank(l, spec.id)}`],
          g = b && loadGhost(ghostKey(track.id, l, 0, spec.id));
        return `<button class="${l === level ? 'on' : ''}" data-l="${l}"${g ? '' : ' disabled'}><small>${q.name}</small><b class="num">${b ? fmt(b.t, 2) : '–'}</b>${b?.m ? medal(b.m) : ''}${g ? '<u>Study</u>' : ''}</button>`;
      })
      .join(''),
    v = el(
      `<div class="veil"><div class="sheet about"><div class="cols"><svg class="lap" viewBox="-4 -4 ${(W + 8).toFixed(1)} ${(H + 8).toFixed(1)}">${paths}<circle class="line" r="2.1" cx="${P(0).replace(' ', '" cy="')}"/><circle class="dot" r="3.2"/></svg><div><h2>${track.name}</h2><p>${ABOUT[track.id] || ''}</p><div class="facts num"><span><b>${(mph ? len / 1609.34 : len / 1000).toFixed(2)}</b> ${mph ? 'miles' : 'km'}</span><span><b>${track.data.corners.length}</b> corners</span><span><b>${Math.round((y1 - y0) * (mph ? 3.28 : 1))}</b> ${mph ? 'ft' : 'm'} of climb</span></div><div class="times">${times}</div></div></div><div class="tell"><b>Drag along the lap</b><span class="num"></span></div><svg class="hill" viewBox="0 0 300 41" preserveAspectRatio="none"><path class="area" d="M${hill}L300 41L0 41Z"/><path class="top" d="M${hill}"/>${bends}<path class="now" d="M0 0V41"/></svg><div class="acts"><button class="btn">Done</button><button class="btn hot">Ride</button></div></div></div>`,
    );
  const q = s => v.querySelector(s),
    dot = q('.dot'),
    now = q('.now'),
    [where, what] = q('.tell').children,
    look = s => {
      const i = Math.floor((s / len) * n) % n,
        c = track.data.corners.findIndex(c => (c.b < c.a ? s >= c.a || s <= c.b : s >= c.a - 8 && s <= c.b + 8)),
        rise = Math.round(((track.y[(i + 6) % n] - track.y[(i - 6 + n) % n]) / (12 * track.ds)) * 100),
        [a, b] = P(i).split(' ');
      dot.setAttribute('cx', a);
      dot.setAttribute('cy', b);
      now.setAttribute('transform', `translate(${((s / len) * 300).toFixed(1)} 0)`);
      v.firstChild.classList.add('live');
      const name = c < 0 ? '' : cornerAt(track, s, 10, 10);
      where.textContent = c < 0 ? 'Straight' : name ? name[0].toUpperCase() + name.slice(1) : `Turn ${c + 1}`;
      what.textContent = `${Math.round((speed[i] * (mph ? 2.23694 : 3.6)) / 5) * 5} ${mph ? 'mph' : 'km/h'}${Math.abs(rise) > 1 ? `, ${rise > 0 ? 'uphill' : 'downhill'} ${Math.abs(rise)}%` : ''}`;
    },
    slide = (e, at) => {
      const go = p => look(at(p));
      e.onpointerdown = p => {
        try {
          e.setPointerCapture(p.pointerId);
        } catch {}
        go(p);
      };
      e.onpointermove = p => p.buttons && go(p);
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
      at = 0;
    for (let i = 0; i < n; i++) {
      const d = (track.x[i] - x) ** 2 + (track.z[i] - z) ** 2;
      if (d < best) {
        best = d;
        at = i;
      }
    }
    return at * track.ds;
  });
  for (const b of v.querySelectorAll('.times button'))
    b.onclick = () => {
      const r = rivals(parked(track, b.dataset.l, cls));
      if (r) compare(track, r.mine, r.out, s => drill(track, s, false, cls));
    };
  const [done, go] = v.querySelectorAll('.btn');
  done.onclick = () => v.remove();
  beside(v, () => v.remove());
  go.onclick = () => {
    v.remove();
    ride();
  };
  lay(v, () => v.remove());
}
