// The front page, in two steps: what kind of ride, then its details. Ride starts the last choice from either one.
import { waiting } from './version.js';
import { G, ui, S, world, input, snd, hud, guard, immersive } from './game.js';
import { targets } from './race.js';
import { LEVELS, TYRES } from './bike.js';
import { ICON } from './hud.js';
import { store, save, fmt, rank } from './store.js';
import { SCHOOL, score, marks } from './school.js';
import { DARES, today, dareKey, dareGoals } from './dares.js';
import { TRACKS, ranking, season, dare, where, wx, choice, machine, SKY } from './calendar.js';
import { records } from './records.js';
import { circuit } from './circuit.js';
import { garage, setup } from './garage.js';
import { MAKES, mine } from './makes.js';
import { sign, flag } from './icons.js';
import { el, seg, step, ord, MEDALS, medal, outline, lay } from './ui.js';
import { start } from './session.js';
import { settings, assistsSummary } from './settings.js';
import { scene, backdrop, settled, on } from './scene.js';

const KINDS = {
    race: ['flag', 'Race'],
    trial: ['watch', 'Time Trial'],
    free: ['road', 'Free Ride'],
    season: ['cup', 'Season'],
    dare: ['aim', 'Challenges'],
    school: ['cap', 'Riding School'],
  },
  SKIES = [
    ['dawn', 'mist', 'Morning'],
    ['dry', 'sun', 'Day'],
    ['late', 'dusk', 'Sunset'],
    ['night', 'moon', 'Night'],
    ['wet', 'rain', 'Rain'],
    ['mixed', 'mixed', 'Changing'],
  ];
// lessons are kept as challenges numbered from 100
const kind = () => (S.mode === 'dare' && S.dare >= 100 ? 'school' : S.mode),
  mph = () => S.units === 'mph',
  track = id => TRACKS.find(t => t.id === id),
  many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`,
  won = (L, n = 1) => L.filter(d => store.dares[dareKey(d, S.level)]?.m >= n).length,
  under = () => !!store.season && (store.season.round > 0 || !!store.season.grid),
  bare = d => d.name.replace(/^Lesson \d+: /, '').replace(/^./, c => c.toUpperCase());
let last = { dare: DARES.length, school: 100 }, // the challenge and the lesson to come back to
  front = true, // the first step is showing
  m = null;

export async function menu() {
  G.champ = false;
  G.drill = null;
  G.paused = false;
  input.on = false;
  hud.show(false);
  snd.pause(true, 1000); // nothing to hear here, so it sleeps
  await settled();
  await scene();
  if (waiting()) return new Promise(() => location.reload()); // a new version came in during the ride
  G.mode = 'orbit';
  ui.innerHTML = '';
  m = el(
    `<div class="menu"><div class="top"><div class="lead"></div><div class="pills"><button id="shop">${sign('bike')}Garage</button><button id="rec">${sign('cup')}Records</button><button id="cfg">${sign('sliders')}Settings</button><button id="fs" class="ic" aria-label="Full screen">${ICON.full}</button></div></div><div class="stage"></div></div>`,
  );
  m.querySelector('#shop').onclick = shop;
  m.querySelector('#cfg').onclick = () => settings(undefined, () => !front && details(false));
  m.querySelector('#rec').onclick = () => records();
  m.querySelector('#fs').onclick = () => immersive(true);
  if (!document.documentElement.requestFullscreen) m.querySelector('#fs').remove();
  ui.append(m);
  if (front) home();
  else details();
}

function shop() {
  const own = () => (S.mode === 'season' && store.season ? store.season.cls || '1000' : S.cls),
    tid = where(),
    t = track(tid);
  m.classList.add('away');
  backdrop(0, { cls: own() });
  garage(
    look => backdrop(60, { cls: own(), look: look ?? store.team ?? 0 }),
    () => {
      m.classList.remove('away');
      backdrop(0);
      if (front) home(false);
      else details(false);
    },
    t ? { id: t.id, name: t.name } : null,
  );
}

function ride() {
  snd.init();
  guard();
  immersive();
  front = false; // the menu comes back to the details of this ride
  start(1.6);
}
const goBtn = (what, why) => {
  const b = el(`<button class="go"><span><b>Ride</b><small>${what}</small><small>${why}</small></span><i class="gplay">${ICON.play}</i></button>`);
  b.onclick = ride;
  return b;
};
// the ride that is selected, in two short lines
const summary = () => {
  const k = kind(),
    lv = LEVELS[S.level].name,
    sky = SKIES.find(s => s[0] === wx())[2].toLowerCase();
  if (k === 'season') return [`Round ${season().round + 1}, ${track(where()).name}`, `${lv}, ${sky}`];
  if (k === 'dare' || k === 'school') return [bare(dare()), `${lv}, ${track(where()).name}`];
  return [`${KINDS[k][1]}, ${track(S.track).name}`, `${lv}, ${k === 'race' ? `${many(S.laps, 'lap')}, ` : ''}${sky}`];
};
// how you stand in the season
function standing(s) {
  const L = ranking(s),
    i = L.findIndex(x => x[0] === 'You');
  if (i < 0) return '';
  const o = L[i ? 0 : 1],
    d = o ? Math.abs(o[1] - L[i][1]) : 0,
    gap = !o ? '' : d ? `, ${d} ${i ? 'behind' : 'ahead of'} ${o[0]}` : `, level with ${o[0]}`;
  return `${ord(i + 1)} with ${many(L[i][1], 'point')}${gap}`;
}

// --- the first step
function home(open = true) {
  front = true;
  const all = [...DARES, today(TRACKS.map(t => t.id))],
    s = store.season,
    gold = TRACKS.reduce((n, t) => n + !!store.best[`${t.id}.${rank(S.level, S.cls)}`]?.m, 0),
    fresh = !store.miles.first && !SCHOOL.some(d => store.dares[dareKey(d, S.level)]),
    curK = kind(),
    say = {
      race: `12 riders · ${TRACKS.length} circuits`,
      trial: gold ? `Medals on ${gold} of ${TRACKS.length} circuits` : 'Beat medals & ghosts',
      free: 'Open laps · unlimited rewind',
      season:
        under() && s.cal
          ? `Round ${s.round + 1} of ${s.cal.length}${standing(s) ? ` · ${standing(s).split(',')[0]}` : ''}`
          : 'Points over 4 to 24 rounds',
      dare: `${won(all)} of ${all.length} won · daily race`,
      school: fresh ? 'Start here · 6 lessons' : `${won(SCHOOL)} of ${SCHOOL.length} passed`,
    };
  m.querySelector('.lead').innerHTML = '<div class="mark">Moto<i class="slash"></i></div>';
  const st = m.querySelector('.stage'),
    list = el('<div class="kinds"></div>');
  st.className = 'stage home';
  st.innerHTML = '';
  for (const k in KINDS) {
    const active = k === curK,
      b = el(
        `<button class="${active ? 'on' : ''} ${k === 'school' && fresh ? 'new' : ''}"><i class="kic">${sign(KINDS[k][0])}</i><span><b>${KINDS[k][1]}</b></span><i class="karr">›</i></button>`,
      );
    b.onclick = () => choose(k);
    list.append(b);
  }
  const t = track(where()),
    best = store.best[`${t.id}.${rank(S.level, machine())}${{ wet: '.wet', mixed: '.mix' }[wx()] || ''}`],
    lv = LEVELS[S.level].name,
    sky = SKIES.find(x => x[0] === wx())[2],
    sub = `${lv}${curK === 'race' || curK === 'season' ? ` · ${many(S.laps, 'lap')}` : ''} · ${sky}`,
    card = el(
      `<button class="curcard">${outline(t)}<span><b class="cc-name">${flag(t.place, 'flg-sm')}<span>${t.name}</span></b><small>${sub}</small>${best ? `<em class="num">${fmt(best.t, 2)}</em>` : ''}</span></button>`,
    );
  card.onclick = () => details();
  const [a] = summary(),
    go = goBtn(`${KINDS[curK][1]} · ${t.name}`, curK === 'season' ? a.split(',')[0] : '');
  const foot = el('<div class="home-foot"></div>');
  foot.append(card, go);
  st.append(list, foot);
  if (open) st.classList.add('in');
}
function choose(k) {
  if (S.mode === 'dare') last[S.dare >= 100 ? 'school' : 'dare'] = S.dare;
  S.mode = k === 'school' ? 'dare' : k;
  if (last[k] !== undefined) S.dare = last[k];
  // riding alone there are no tyres to gamble on, so no changing weather
  if ((k === 'trial' || k === 'free') && S.weather === 'mixed') S.weather = 'dry';
  if ((k === 'trial' || k === 'free') && S.lit === 'mixed') S.lit = 'night';
  save();
  details();
  backdrop();
}

// --- the second step
const line = (name, ...x) => {
  const r = el(`<div class="opt"><span>${name}</span><div></div></div>`);
  r.lastChild.append(...x);
  return r;
};
const levels = then =>
  seg(
    'level',
    Object.entries(LEVELS).map(([k, l]) => [k, l.name]),
    then,
  );
function details(open = true) {
  front = false;
  const k = kind(),
    st = m.querySelector('.stage'),
    lead = m.querySelector('.lead'),
    out = () => home();
  lead.innerHTML = `<button class="back" aria-label="Back">${sign('prev')}<b>${KINDS[k][1]}</b></button>`;
  lead.firstChild.onclick = out;
  st.innerHTML = '';
  st.className = `stage ${k}${open ? ' in' : ''}`;
  // the back gesture leaves this step too
  const mark = el('<i hidden></i>');
  st.append(mark);
  lay(mark, out, st);
  (k === 'dare' || k === 'school' ? tasks : plan)(st, k);
}

// race, time trial and season: rows of choices, and the circuits along the bottom
function plan(st, k) {
  const sea = k === 'season' ? season() : null,
    rows = el('<div class="opts"></div>'),
    lvlBar = el('<div class="lvl-bar"><p class="lvl-desc"></p><button class="lvl-tune" type="button">' + sign('sliders') + '<span>Assists</span></button></div>'),
    lvlDesc = lvlBar.querySelector('.lvl-desc'),
    blurb = el('<p class="blurb"></p>'),
    strip = el('<div class="tracks"></div>'),
    goals = el('<div class="goals"></div>'),
    go = goBtn('', ''),
    syncAssists = () => {
      lvlDesc.textContent = assistsSummary(S.level).text;
    },
    note = t => {
      blurb.textContent = t || '';
      blurb.hidden = !blurb.textContent;
    };
  lvlBar.querySelector('.lvl-tune').onclick = () => settings(1, () => fresh());
  let tyre = null,
    rideTag = null;
  const fresh = () => {
    const [a, b] = summary(),
      sm = go.querySelectorAll('small');
    sm[0].textContent = a.split(', ').pop();
    sm[1].textContent = b;
    if (tyre) tyre.classList.toggle('gone', S.level === 'rookie' || wx() === 'wet' || wx() === 'mixed');
    if (rideTag) rideTag.textContent = Object.values(setup(machine(), where())).some(x => x) ? 'Your setup' : '';
    syncAssists();
    aims();
    cards();
  };
  const aims = () => {
    if (k !== 'trial') return;
    const T = world.id === S.track && G.race?.demo ? targets(G.race.track, S.level, wx() === 'wet', machine()) : null;
    goals.innerHTML = [3, 2, 1].map(n => `<span>${medal(n)}<em class="num">${T ? fmt(T[n - 1], 1) : '–'}</em></span>`).join('');
  };
  on.scene = () => st.contains(goals) && aims();
  rows.append(
    line(
      'Difficulty',
      levels(() => {
        syncAssists();
        fresh();
      }),
    ),
    lvlBar,
  );
  // a circuit that races under lights remembers its own choice
  const skies = () =>
      seg(
        choice(),
        SKIES.filter(s => k === 'race' || s[0] !== 'mixed').map(([v, i, t]) => [v, `${sign(i)}<small>${t}</small>`]),
        () => {
          fresh();
          backdrop();
        },
      ),
    air = k !== 'season' && line('Weather', skies());
  if (air) rows.append(air);
  if (k === 'trial') rows.append(line('Medals', goals));
  else if (k !== 'free') {
    const laps = step(
        () => S.laps,
        d => {
          S.laps = Math.max(1, Math.min(12, S.laps + d));
          queueMicrotask(fresh);
        },
        v => many(v, 'lap'),
      ),
      set = [laps];
    if (k === 'race') {
      set.push(
        step(
          () => S.rivals,
          d => {
            S.rivals = Math.max(1, Math.min(11, S.rivals + d));
          },
          v => many(v, 'rival'),
        ),
      );
    } else if (!under())
      set.push(
        step(
          () => S.rounds,
          d => {
            S.rounds = Math.max(4, Math.min(TRACKS.length, S.rounds + d * 4));
            store.season = null;
            queueMicrotask(() => {
              details(false);
              backdrop();
            });
          },
          v => many(v, 'round'),
        ),
      );
    const ty = step(
      () => S.tyre,
      d => {
        const L = Object.keys(TYRES);
        S.tyre = L[(L.indexOf(S.tyre) + d + 3) % 3];
        ty.dataset.t = S.tyre;
        note(TYRES[S.tyre].blurb);
      },
      v => TYRES[v].name,
    );
    ty.dataset.t = S.tyre;
    rows.append(line(k === 'race' ? 'Race' : 'Length', ...set));
    tyre = ty;
  }
  const own = () => Object.values(setup(machine(), where())).some(x => x),
    mk = MAKES[mine()],
    b = el(
      `<button class="ride">${flag(mk.code || mk.from, 'flg-sm')}<b>${mk.name} ${machine()}</b><small>${own() ? 'Your setup' : ''}</small>${sign('prev')}</button>`,
    );
  rideTag = b.querySelector('small');
  b.onclick = shop;
  rows.append(line('Bike', b, ...(tyre ? [tyre] : [])), blurb);
  if (sea) note([`Forecast: ${SKY[wx()]}`, standing(sea)].filter(Boolean).join('. '));
  else note('');

  const FAST_IDS = new Set(['mugello', 'spa', 'monza', 'silverstone', 'sepang', 'suzuka', 'ricard', 'shanghai', 'lusail', 'cota', 'watkinsglen', 'istanbul']);
  let filt = 'all';
  const filtered = () => {
      if (sea) return sea.cal.map(track);
      const wxSuf = { wet: '.wet', mixed: '.mix' }[wx()] || '',
        rk = rank(S.level, machine());
      const out = TRACKS.filter(t => {
        if (filt === 'nomedal') return !store.best[`${t.id}.${rk}${wxSuf}`]?.m;
        if (filt === 'fast') return FAST_IDS.has(t.id);
        if (filt === 'tech') return !FAST_IDS.has(t.id);
        return true;
      });
      return out.length ? out : TRACKS;
    },
    pickTrack = (id, scroll = false) => {
      const was = choice();
      S.track = id;
      save();
      if (choice() !== was) air.lastChild.replaceChildren(skies());
      fresh();
      backdrop();
      if (scroll) {
        const cur = strip.querySelector('.tk.on');
        if (cur) strip.scrollTo({ left: Math.max(0, cur.offsetLeft - strip.offsetLeft - 60), behavior: 'smooth' });
      }
    };
  let tools = null;
  if (!sea) {
    const chips = [
      ['all', 'All'],
      ...(k === 'free' ? [] : [['nomedal', 'No medal']]),
      ['fast', 'Fast'],
      ['tech', 'Technical'],
    ];
    tools = el(
      `<div class="tk-tools"><div class="tk-filts">${chips.map(([id, lbl]) => `<button type="button" data-f="${id}" class="${id === filt ? 'on' : ''}">${lbl}</button>`).join('')}</div><button type="button" class="tk-rnd" aria-label="Random circuit">${sign('again')}<span>Random</span></button></div>`,
    );
    for (const btn of tools.querySelectorAll('[data-f]'))
      btn.onclick = () => {
        filt = btn.dataset.f;
        for (const x of tools.querySelectorAll('[data-f]')) x.classList.toggle('on', x === btn);
        cards(true);
      };
    tools.querySelector('.tk-rnd').onclick = () => {
      const pool = filtered(),
        choices = pool.length > 1 ? pool.filter(t => t.id !== S.track) : pool,
        pick = choices[(Math.random() * choices.length) | 0];
      if (pick) pickTrack(pick.id, true);
    };
  }

  const cards = (resetScroll = false) => {
    const list = filtered(),
      at = resetScroll ? 0 : strip.scrollLeft,
      first = !strip.firstChild;
    strip.innerHTML = '';
    let now = null;
    list.forEach((t, i) => {
      const id = sea ? where() : S.track,
        b = store.best[`${t.id}.${rank(S.level, machine())}${{ wet: '.wet', mixed: '.mix' }[wx()] || ''}`],
        sky = sea && SKIES.find(s => s[0] === sea.wx[i])[2],
        c = el(
          `<button class="tk ${t.id === id ? 'on info' : ''} ${sea && i < sea.round ? 'past' : ''} ${t.name.length > 12 ? 'long' : ''}">${outline(t)}<span><b>${t.name}</b><small class="tk-loc">${flag(t.place, 'flg-xs')}<em>${sea ? `Round ${i + 1}` : `${t.place.split(',').pop().trim()}, ${(t.len / 1000).toFixed(1)} km`}</em></small><small class="num">${sea ? (i < sea.round ? 'Ridden' : sky) : b && k !== 'free' ? (b.m ? medal(b.m) : '') + fmt(b.t, 2) : k === 'free' ? '' : 'No time yet'}</small></span></button>`,
        );
      // the chosen circuit opens its own page
      c.onclick = async () => {
        if (t.id === id) {
          await settled(true);
          if (c.isConnected && world.id === id) circuit(world.track, machine(), ride);
        } else if (!sea) pickTrack(t.id, false);
      };
      strip.append(c);
      if (t.id === id) now = c;
    });
    if (first)
      requestAnimationFrame(() => {
        if (now) strip.scrollLeft = now.offsetLeft - strip.offsetLeft - 60;
      });
    else strip.scrollLeft = at;
  };
  const foot = el('<div class="foot"></div>');
  if (tools) {
    const wrap = el('<div class="tk-wrap"></div>');
    wrap.append(tools, strip);
    foot.append(wrap, go);
  } else foot.append(strip, go);
  st.append(rows, foot);
  fresh();
}

// challenges and lessons: a list on the left, and what the chosen one asks on the right
function tasks(st, k) {
  const sch = k === 'school',
    list = el('<div class="tasks"></div>'),
    card = el('<div class="task"></div>'),
    fill = () => {
      const at = list.scrollTop,
        first = !list.firstChild;
      list.innerHTML = '';
      let now = null;
      const put = (d, i) => {
        const b = store.dares[dareKey(d, S.level)],
          t = track(d.track),
          c = el(
            `<button class="${i === S.dare ? 'on' : ''}">${sch ? `<i class="n num">${i - 99}</i>` : outline(t)}<span><b>${bare(d)}</b><small class="tk-loc">${flag(t.place, 'flg-xs')}<em>${t.name}${d.cls ? `, on the ${d.cls}` : ''}</em></small></span><em class="num">${b ? (d.race ? ord(b.x) : score(d, b.x, mph())) : ''}</em>${b?.m ? medal(b.m) : '<i></i>'}</button>`,
          );
        c.onclick = () => {
          if (i === S.dare) return;
          S.dare = i;
          save();
          fill();
          show();
          backdrop();
        };
        if (i === S.dare) now = c;
        set.append(c);
      };
      let set = null;
      const head = t => {
        set = el('<div></div>');
        list.append(...(t ? [el(`<h4>${t}</h4>`)] : []), set);
      };
      if (sch) {
        head('');
        SCHOOL.forEach((d, i) => put(d, 100 + i));
      } else {
        head('Today');
        put(today(TRACKS.map(t => t.id)), DARES.length);
        head('One famous stretch');
        DARES.forEach((d, i) => d.race || put(d, i));
        head('Short races');
        DARES.forEach((d, i) => d.race && put(d, i));
      }
      if (first)
        requestAnimationFrame(() => {
          if (now) list.scrollTop = now.offsetTop - list.offsetTop - 70;
        });
      else list.scrollTop = at;
    };
  const show = () => {
      const d = dare();
      card.innerHTML = '';
      const go = goBtn('', ''),
        sm = go.querySelectorAll('small');
      sm[0].textContent = track(d.track).name;
      sm[1].textContent = [SKIES.find(s => s[0] === wx())[2], d.race ? many(d.laps || S.laps, 'lap') : '']
        .filter(Boolean)
        .join(', ');
      card.append(
        el(`<div><b>${bare(d)}</b><p>${d.about}</p></div>`),
        el('<div class="goals"></div>'),
        levels(() => {
          fill();
          aims();
        }),
        go,
      );
      aims();
    },
    aims = () => {
      const d = dare(),
        ok = d.race || (world.id === d.track && G.race?.demo),
        r = ok && Object.assign(Object.create(G.race), { level: S.level }),
        T = ok && (d.lesson ? marks(d, r) : dareGoals(d, r));
      card.querySelector('.goals').innerHTML = [3, 2, 1]
        .map(n => {
          const x = !T
            ? '–'
            : d.race
              ? T[n - 1] === 1
                ? 'Win'
                : `Top ${T[n - 1]}`
              : d.lesson
                ? score(d, T[n - 1], mph())
                : `${T[n - 1].toFixed(1)} s`;
          return `<span aria-label="${MEDALS[n]}">${medal(n)}<em class="num">${x}</em></span>`;
        })
        .join('');
    };
  on.scene = () => card.isConnected && aims();
  st.append(list, card);
  fill();
  show();
}
