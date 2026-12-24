// Best laps, medals and milestones in one place.
import { store, fmt, rank } from './store.js';
import { CLASSES } from './classes.js';
import { LEVELS } from './bike.js';
import { MILES, label } from './miles.js';
import { TRACKS } from './calendar.js';
import { way } from './field.js';
import { lineup } from './gfx/teams.js';
import { el, seg, medal, ord, outline, page } from './ui.js';
const tick = '<svg viewBox="0 0 12 12"><path d="M2.500 6.300 5 8.800l4.500-5.600"/></svg>';

export function records() {
  const done = MILES.filter(m => store.miles[m[0]]).length;
  let lv = store.set.level,
    cls = store.set.cls;
  const laps = g => {
    const list = el('<div class="times2"></div>'),
      two = el('<div class="filters"></div>'),
      fill = () => {
        list.innerHTML = TRACKS.map(t => {
          const b = store.best[`${t.id}.${rank(lv, cls)}`];
          return `<div class="${b ? '' : 'none'}">${outline(t)}<b>${t.name}</b><span class="num">${b ? fmt(b.t, 2) : 'No time'}</span>${b?.m ? medal(b.m) : '<i></i>'}</div>`;
        }).join('');
      };
    two.append(
      seg(
        '_lv',
        Object.entries(LEVELS).map(([k, l]) => [k, l.name]),
        x => {
          lv = x;
          fill();
        },
        lv,
      ),
      seg(
        '_cl',
        Object.values(CLASSES).map(c => [c.id, c.id]),
        x => {
          cls = x;
          fill();
        },
        cls,
      ),
    );
    fill();
    g.append(two, list);
  };
  // what is left to do comes first
  const miles = g =>
    g.append(
      el(
        `<div class="miles">${[...MILES]
          .sort((a, b) => !!store.miles[a[0]] - !!store.miles[b[0]])
          .map(m => `<div class="${store.miles[m[0]] ? 'ok' : ''}"><i>${store.miles[m[0]] ? tick : ''}</i>${label(m)}</div>`)
          .join('')}</div>`,
      ),
    );
  const row = (color, name, what, right) =>
    el(
      `<div class="line rival"><i style="background:${color}"></i><span>${name}<small>${what}</small></span><b class="num">${right}</b></div>`,
    );
  const riders = g => {
    for (const t of lineup(store.team || 0, store.num).slice(1)) {
      const [w, l] = store.duel[t.name] || [0, 0];
      g.append(row(t.main, t.name, way(t.name).line, w + l ? `${w} to ${l}` : 'Not met yet'));
    }
  };
  const past = g => {
    if (!store.seasons.length) return g.append(el('<p class="told">The seasons you finish are kept here.</p>'));
    store.seasons
      .map((s, i) =>
        row(
          s.P === 1 ? '#eebc3e' : 'transparent',
          `Season ${i + 1}`,
          `${s.cls}, ${LEVELS[s.level]?.name}, ${s.n} rounds`,
          `${s.P === 1 ? 'Champion' : ord(s.P)}, ${s.pts} points`,
        ),
      )
      .reverse()
      .slice(0, 12)
      .forEach(x => g.append(x));
  };
  page('Records', [
    ['watch', 'Best laps', laps, 'Your fastest time on every circuit'],
    ['cup', 'Milestones', miles, `${done} of ${MILES.length} reached`],
    ['person', 'Rivals', riders, 'Races you finished ahead of them, and behind'],
    ['year', 'Seasons', past, 'How each one ended'],
  ]);
}
