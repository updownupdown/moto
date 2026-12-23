// Best laps, medals and milestones in one place.
import { store, fmt, rank } from './store.js';
import { CLASSES } from './classes.js';
import { LEVELS } from './bike.js';
import { MILES, label } from './miles.js';
import { TRACKS } from './calendar.js';
import { way } from './field.js';
import { lineup } from './gfx/teams.js';
import { $, el, seg, medal, ord, outline } from './ui.js';
// seasons ridden to the end, newest first
const past = () =>
  store.seasons
    .map(
      (s, i) =>
        `<p><b>Season ${i + 1}</b><span>${s.P === 1 ? 'Champion' : ord(s.P)}, ${s.pts} points</span><small>${s.cls}, ${LEVELS[s.level]?.name}, ${s.n} rounds</small></p>`,
    )
    .reverse()
    .slice(0, 6)
    .join('');
export function records() {
  const done = MILES.filter(m => store.miles[m[0]]).length,
    v = el(
      `<div class="veil"><div class="sheet recs"><h2>Records</h2><div class="cols"><div class="laps"></div><div class="goalsL"></div></div><div class="acts"><button class="btn hot">Done</button></div></div></div>`,
    ),
    L = v.querySelector('.laps'),
    R = v.querySelector('.goalsL'),
    pages = {
      miles: () =>
        `${MILES.map(m => `<div class="${store.miles[m[0]] ? 'ok' : ''}"><i>${store.miles[m[0]] ? '<svg viewBox="0 0 12 12"><path d="M2.500 6.300 5 8.800l4.500-5.600"/></svg>' : ''}</i>${label(m)}</div>`).join('')}`,
      riders: () =>
        lineup(store.team || 0, store.num)
          .slice(1)
          .map(t => {
            const [w, l] = store.duel[t.name] || [0, 0];
            return `<p class="who"><b><i style="background:${t.main}"></i>${t.name}</b><span class="num">${w + l ? `${w} – ${l}` : ''}</span><small>${way(t.name).line}</small></p>`;
          })
          .join(''),
      past,
    };
  const turn = k => {
    R.querySelectorAll(':scope > :not(.seg)').forEach(x => x.remove());
    R.insertAdjacentHTML('beforeend', pages[k]());
  };
  R.append(
    seg(
      '_pg',
      [
        ['miles', `Milestones ${done}/${MILES.length}`],
        ['riders', 'Rivals'],
        ...(store.seasons.length ? [['past', 'Seasons']] : []),
      ],
      turn,
      'miles',
    ),
  );
  turn('miles');
  let lv = store.set.level,
    cls = store.set.cls;
  const fill = () => {
    const h = L.querySelector('table');
    h?.remove();
    L.append(
      el(
        `<table>${TRACKS.map(t => {
          const b = store.best[`${t.id}.${rank(lv, cls)}`];
          return `<tr><td>${outline(t)}</td><td>${t.name}</td><td class="num">${b ? fmt(b.t, 2) : '<s>No time</s>'}</td><td>${b?.m ? medal(b.m) : ''}</td></tr>`;
        }).join('')}</table>`,
      ),
    );
  };
  L.append(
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
  v.querySelector('.btn').onclick = () => v.remove();
  $('#ui').append(v);
}
