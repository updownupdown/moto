// Best laps, medals and milestones in one place.
import { store, save, fmt, rank } from './store.js';
import { S, snd, guard, immersive } from './game.js';
import { CLASSES } from './classes.js';
import { LEVELS } from './bike.js';
import { MILES, label } from './miles.js';
import { TRACKS } from './calendar.js';
import { way } from './field.js';
import { lineup } from './gfx/teams.js';
import { el, seg, tile, medal, ord, outline, page } from './ui.js';
import { start } from './session.js';
const tick = '<svg viewBox="0 0 12 12"><path d="M2.500 6.300 5 8.800l4.500-5.600"/></svg>';

export function records() {
  const done = MILES.filter(m => store.miles[m[0]]).length;
  let lv = store.set.level,
    cls = store.set.cls,
    sheet = null;
  const laps = g => {
    const mph = store.set.units === 'mph',
      statsBar = el('<div class="rec-stats"></div>'),
      list = el('<div class="times2"></div>'),
      two = el('<div class="filters"></div>'),
      fill = () => {
        let med = 0;
        list.innerHTML = TRACKS.map(t => {
          const b = store.best[`${t.id}.${rank(lv, cls)}`];
          if (b?.m) med++;
          return `<button type="button" data-t="${t.id}" class="${b ? '' : 'none'}">${outline(t)}<b>${t.name}</b><span class="num">${b ? fmt(b.t, 2) : 'No time'}</span>${b?.m ? medal(b.m) : '<i></i>'}<em class="go-arr">›</em></button>`;
        }).join('');
        const dist = Math.round((store.km || 0) * (mph ? 0.621371 : 1)),
          lBest = store.launch?.[cls];
        statsBar.innerHTML = `<div><small>Ridden</small><b class="num">${dist.toLocaleString()} ${mph ? 'mi' : 'km'}</b></div><div><small>Medals (${cls}cc)</small><b class="num">${med}/${TRACKS.length}</b></div><div><small>Best ${mph ? '0–62' : '0–100'} (${cls}cc)</small><b class="num">${lBest ? `${lBest.toFixed(2)} s` : '–'}</b></div>`;
        for (const btn of list.querySelectorAll('button'))
          btn.onclick = () => {
            S.mode = 'trial';
            S.track = btn.dataset.t;
            S.level = lv;
            S.cls = cls;
            if (S.weather === 'mixed') S.weather = 'dry';
            if (S.lit === 'mixed') S.lit = 'night';
            save();
            sheet?.remove();
            snd.init();
            guard();
            immersive();
            start(1.2);
          };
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
    g.append(statsBar, two, list);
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
  const row = (mark, name, what, right) =>
    el(`<div class="line rival">${mark}<span>${name}<small>${what}</small></span><b class="num">${right}</b></div>`);
  const riders = g => {
    for (const t of lineup(store.team || 0, store.num).slice(1)) {
      const [w, l] = store.duel[t.name] || [0, 0];
      g.append(row(tile(t), t.name, way(t.name).line, w + l ? `${w} to ${l}` : 'Not met yet'));
    }
  };
  const past = g => {
    if (!store.seasons.length) return g.append(el('<p class="told">The seasons you finish are kept here.</p>'));
    store.seasons
      .map((s, i) =>
        row(
          s.P === 1 ? medal(3) : '<i></i>',
          `Season ${i + 1}`,
          `${s.cls}, ${LEVELS[s.level]?.name}, ${s.n} rounds`,
          `${s.P === 1 ? 'Champion' : ord(s.P)}, ${s.pts} points`,
        ),
      )
      .reverse()
      .slice(0, 12)
      .forEach(x => g.append(x));
  };
  sheet = page('Records', [
    ['watch', 'Best laps', laps, 'Tap any circuit to ride a time trial'],
    ['cup', 'Milestones', miles, `${done} of ${MILES.length} reached`],
    ['person', 'Rivals', riders, 'Races you finished ahead of them, and behind'],
    ['year', 'Seasons', past, 'How each one ended'],
  ]).v;
}
