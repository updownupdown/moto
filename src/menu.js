// The front page: what to race, where, on which bike, with the chosen circuit turning behind it.
import { waiting } from './version.js';
import { G, ui, S, world, input, snd, hud, guard, immersive, fade } from './game.js';
import { Race, targets } from './race.js';
import { LEVELS, TYRES } from './bike.js';
import { CLASSES } from './classes.js';
import { Pilot } from './pilot.js';
import { ICON } from './hud.js';
import { store, save, fmt, rank } from './store.js';
import { SCHOOL, score, marks } from './school.js';
import { DARES, today, dareKey, dareGoals } from './dares.js';
import { owned, price } from './miles.js';
import { TRACKS, season, dare, wx, hour, machine, SKY } from './calendar.js';
import { records } from './records.js';
import { circuit } from './circuit.js';
import { garage, setup } from './garage.js';
import { MAKES, mine } from './makes.js';
import { el, seg, step, ord, MEDALS, medal, outline } from './ui.js';
import { PAINTS, lineup } from './gfx/teams.js';
import { start } from './session.js';
import { settings } from './settings.js';
import { LOOK, LOOKS } from './gfx/looks.js';

export async function menu() {
  G.champ = false;
  G.drill = null;
  // whoever has never tried a challenge starts at the first lesson
  if (!S.dare && S.mode !== 'dare' && !Object.keys(store.dares).length) S.dare = 100;
  G.paused = false;
  input.on = false;
  hud.show(false);
  snd.quiet();
  await show(S.track);
  if (waiting()) return new Promise(() => location.reload()); // a new version came in during the ride
  G.mode = 'orbit';
  if (LOOKS.includes(S.look) && S.look !== LOOK) return location.reload(); // chosen during a ride
  ui.innerHTML = '';
  const m = el(
      `<div class="menu"><div class="top"><div class="mark">Moto</div><div class="icons"><button class="ic" id="rec" aria-label="Records">${ICON.cup}</button><button class="ic" id="fs" aria-label="Full screen">${ICON.full}</button><button class="ic" id="cfg" aria-label="Settings">${ICON.gear}</button></div></div><div class="opts"></div><div class="paint bike"><button aria-label="Smaller bike">‹</button><button class="shop"></button><button aria-label="Bigger bike">›</button></div><div class="paint colour"><button aria-label="Previous colours">‹</button><span></span><button aria-label="Next colours">›</button></div><div class="foot"><div class="tracks"></div><button class="go">Ride<small></small></button></div></div>`,
    ),
    o = m.querySelector('.opts'),
    blurb = el('<div class="blurb"></div>'),
    rowA = el('<div class="row"></div>'),
    goals = el('<div class="goals"></div>');
  const bikes = m.querySelector('.bike'),
    swap = d => {
      const L = Object.keys(CLASSES),
        c = L[(L.indexOf(machine()) + d + L.length) % L.length];
      if (S.mode === 'season') season().cls = c;
      else S.cls = c;
      save();
      sub();
      blurb.textContent = CLASSES[c].blurb;
    };
  // the name of the bike opens the garage, except in challenges, where every bike is standard
  bikes.children[1].onclick = () =>
    garage(machine(), () => {
      sub();
      G.race.riders[0].team = lineup(store.team || 0, store.num)[0];
      world.setRace(G.race);
    });
  bikes.children[0].onclick = () => swap(-1);
  bikes.children[2].onclick = () => swap(1);
  const aims = () => {
    if (S.mode === 'dare') {
      if (!G.race || G.race.track.id !== dare().track) return;
      const d = dare(),
        r = Object.assign(Object.create(G.race), { level: S.level }),
        T = d.lesson ? marks(d, r) : dareGoals(d, r);
      goals.innerHTML = [3, 2, 1]
        .map(
          n =>
            `<span>${medal(n)}<em class="num">${d.race ? (T[n - 1] === 1 ? 'Win' : `Top ${T[n - 1]}`) : d.lesson ? score(d, T[n - 1], S.units === 'mph') : T[n - 1].toFixed(1)}</em></span>`,
        )
        .join('');
      return;
    }
    if (S.mode === 'season') {
      const L = Object.entries(season().pts).sort((a, b) => b[1] - a[1]),
        i = L.findIndex(x => x[0] === 'You');
      goals.hidden = i < 0;
      goals.innerHTML =
        i < 0
          ? ''
          : `<span>You are ${ord(i + 1)} with ${L[i][1]} points${L.length < 2 ? '' : i ? `, ${L[0][1] - L[i][1]} behind ${L[0][0]}` : `, ${L[0][1] - L[1][1]} ahead of ${L[1][0]}`}</span>`;
      return;
    }
    if (S.mode !== 'trial' || !G.race) return;
    const T = targets(G.race.track, S.level, wx() === 'wet', machine());
    goals.innerHTML = [3, 2, 1].map(n => `<span>${medal(n)}<em class="num">${fmt(T[n - 1], 1)}</em></span>`).join('');
  };
  const sub = () => {
    // a time trial needs the same road for everyone, so no changing weather there
    const mixed = o.lastChild?.querySelector('[data-v=mixed]');
    if (mixed) {
      const tr = S.mode === 'trial';
      mixed.hidden = tr;
      if (tr && S.weather === 'mixed') o.lastChild.children[0].click();
    }
    {
      const c = [0, 0, 0, 0];
      for (const t of TRACKS) c[store.best[`${t.id}.${rank(S.level, machine())}`]?.m || 0]++;
      const got = [3, 2, 1].filter(n => c[n]).map(n => `${c[n]} ${MEDALS[n].toLowerCase()}`);
      wxs.hidden = S.mode === 'season' || S.mode === 'dare';
      blurb.textContent =
        S.mode === 'dare'
          ? dare().about
          : S.mode === 'season'
            ? `Forecast for round ${season().round + 1}: ${SKY[wx()]}`
            : S.mode === 'trial' && got.length
              ? `${LEVELS[S.level].name} medals: ${got.join(', ')}`
              : store.miles.first || SCHOOL.some(d => store.dares[dareKey(d, S.level)])
                ? LEVELS[S.level].blurb
                : 'New here? Six short lessons wait under Challenges';
    }
    const tk = TRACKS.find(t => t.id === S.track);
    m.querySelector('.go small').textContent =
      S.mode === 'season'
        ? `Round ${season().round + 1} of ${season().cal.length}`
        : S.mode === 'dare'
          ? dare().name.split(':')[0]
          : tk.name;
    if (G.race?.demo && G.race.spec.id !== machine()) stage(G.race.track);
    bikes.hidden = S.mode === 'dare';
    // a season is ridden on one class of bike
    bikes.children[0].disabled = bikes.children[2].disabled = S.mode === 'season' && (season().round > 0 || !!season().grid);
    bikes.children[1].innerHTML = `${MAKES[mine()].name} ${machine()}<small>${Object.values(setup(machine())).some(x => x) ? 'Your setup' : 'Garage'}</small>`;
    rowA.hidden = S.mode === 'trial' || S.mode === 'dare';
    rowA.children[1].hidden = S.mode === 'season';
    rowA.children[2].hidden = S.mode !== 'season' || season().round > 0 || !!season().grid;
    rowA.children[3].dataset.t = S.tyre;
    rowA.children[3].hidden = S.level === 'rookie' || wx() === 'wet' || wx() === 'mixed';
    goals.hidden = S.mode === 'race';
    aims();
    m.querySelector('.tracks').style.opacity = S.mode === 'season' ? 0.45 : 1;
    cards();
  };
  o.append(
    seg(
      'mode',
      [
        ['race', 'Race'],
        ['trial', 'Time trial'],
        ['season', 'Season'],
        ['dare', 'Challenges'],
      ],
      async () => {
        sub();
        const id = S.mode === 'dare' ? dare().track : S.mode === 'season' ? season().cal[season().round] : S.track;
        if (id !== S.track) pick(id);
        else sky();
      },
    ),
    seg(
      'level',
      Object.entries(LEVELS).map(([k, l]) => [k, l.name]),
      sub,
    ),
    blurb,
    rowA,
    goals,
  );
  rowA.append(
    step(
      () => S.laps,
      d => {
        S.laps = Math.max(1, Math.min(12, S.laps + d));
      },
      v => `${v} lap${v > 1 ? 's' : ''}`,
    ),
    step(
      () => S.rivals,
      d => {
        S.rivals = Math.max(1, Math.min(11, S.rivals + d));
      },
      v => `${v} rival${v > 1 ? 's' : ''}`,
    ),
  );
  rowA.append(
    step(
      () => S.rounds,
      d => {
        S.rounds = Math.max(4, Math.min(TRACKS.length, S.rounds + d * 4));
        store.season = null;
        save();
        sub();
        toRound();
      },
      v => `${v} rounds`,
    ),
    step(
      () => S.tyre,
      d => {
        const L = Object.keys(TYRES);
        S.tyre = L[(L.indexOf(S.tyre) + d + 3) % 3];
        blurb.textContent = TYRES[S.tyre].blurb;
        rowA.children[3].dataset.t = S.tyre;
      },
      v => `${TYRES[v].name} tyres`,
    ),
  );
  const toRound = async () => {
    while (G.busy) await new Promise(r => setTimeout(r, 60));
    if (S.mode !== 'season' || !m.isConnected) return;
    const id = season().cal[season().round];
    if (id !== S.track) pick(id);
    else sky();
  };
  const sky = async () => {
      const v = wx();
      aims();
      if (hour() !== world.hour) {
        if (!G.busy) await fade(async () => show(S.track));
      } else world.setWet(v === 'wet' ? 1 : 0);
    },
    wxs = seg(
      'weather',
      [
        ['dry', 'Dry'],
        ['dawn', 'Morning'],
        ['late', 'Sunset'],
        ['night', 'Night'],
        ['wet', 'Rain'],
        ['mixed', 'Changing'],
      ],
      () => {
        sub();
        sky();
      },
    );
  o.append(wxs);
  {
    // earned paint can be tried on here before it's won; riding needs the real thing
    const p = m.querySelector('.colour'),
      N = PAINTS.length;
    let look = store.team || 0;
    const sw = () => {
        const t = PAINTS[look],
          ok = owned(t);
        p.classList.toggle('locked', !ok);
        p.children[1].innerHTML = `<i style="background:${t.main}"></i><i style="background:${t.second}"></i><i style="background:${t.accent}"></i>`;
        return t;
      },
      ch = d => {
        look = (look + d + N) % N;
        const t = sw();
        if (owned(t)) {
          store.team = look;
          save();
        }
        if (t.need) {
          const w = price(t);
          blurb.textContent = owned(t)
            ? `${t.title} paint, earned`
            : `${t.title} paint. To earn it: ${w[0].toLowerCase()}${w.slice(1)}`;
        } else sub();
        G.race.riders[0].team = lineup(look, store.num)[0];
        world.setRace(G.race);
      };
    p.children[0].onclick = () => ch(-1);
    p.children[2].onclick = () => ch(1);
    sw();
  }
  const strip = m.querySelector('.tracks'),
    cards = () => {
      strip.innerHTML = '';
      if (S.mode === 'dare') {
        // the school first until it has been tried, then today's race
        const school = SCHOOL.map((d, i) => [d, 100 + i]),
          all = [[today(TRACKS.map(t => t.id)), DARES.length], ...DARES.map((d, i) => [d, i])];
        all.splice(SCHOOL.some(d => store.dares[dareKey(d, S.level)]) ? all.length : 1, 0, ...school);
        all.forEach(([d, i]) => {
          const t = TRACKS.find(t => t.id === d.track),
            b = store.dares[dareKey(d, S.level)],
            c = el(
              `<button class="tk ${i === S.dare ? 'on' : ''}">${outline(t)}<span><b>${d.name}</b><small>${t.name}${d.race && !d.daily ? ', race' : ''}</small><small class="num">${b ? (b.m ? medal(b.m) : '') + (d.race ? ord(b.x) : score(d, b.x, S.units === 'mph')) : 'Not tried yet'}</small></span></button>`,
            );
          c.onclick = async () => {
            if (G.busy || i === S.dare) return;
            S.dare = i;
            save();
            sub();
            const id = d.track;
            if (id !== S.track) await pick(id);
            else await sky();
            aims();
          };
          strip.append(c);
          if (i === S.dare)
            requestAnimationFrame(() => {
              strip.scrollLeft = c.offsetLeft - strip.offsetLeft - 60;
            });
        });
        return;
      }
      const sea = S.mode === 'season' ? season() : null;
      for (const t of sea ? TRACKS.filter(t => sea.cal.includes(t.id)) : TRACKS) {
        const b = store.best[`${t.id}.${rank(S.level, machine())}${{ wet: '.wet', mixed: '.mix' }[wx()] || ''}`],
          c = el(
            `<button class="tk ${t.id === S.track ? 'on info' : ''}">${outline(t)}<span><b>${t.name}</b><small>${t.place.split(',').pop().trim()}, ${(t.len / 1000).toFixed(1)} km</small><small class="num">${b ? (b.m ? medal(b.m) : '') + fmt(b.t, 2) : 'No time yet'}</small></span></button>`,
          );
        // the chosen circuit opens its own page
        c.onclick = () => {
          if (t.id === S.track && !G.busy && G.race?.track.id === t.id)
            circuit(G.race.track, machine(), () => m.querySelector('.go').click());
          else if (S.mode !== 'season') pick(t.id);
        };
        strip.append(c);
        if (t.id === S.track)
          requestAnimationFrame(() => {
            strip.scrollLeft = c.offsetLeft - strip.offsetLeft - 60;
          });
      }
    };
  const pick = async id => {
    if (G.busy || id === S.track) return;
    S.track = id;
    save();
    sub();
    await fade(async () => show(id));
    aims();
  };
  m.querySelector('.go').onclick = () => {
    snd.init();
    guard();
    immersive();
    start(1.6);
  };
  m.querySelector('#cfg').onclick = () => settings();
  m.querySelector('#rec').onclick = () => records();
  m.querySelector('#fs').onclick = () => immersive(true);
  if (!document.documentElement.requestFullscreen) m.querySelector('#fs').remove();
  ui.append(m);
  sub();
}

async function show(id) {
  stage(await world.load(id, wx() === 'wet' ? 1 : 0, hour()));
}

// park the chosen bike by the start line for the menu
function stage(tr) {
  G.race = new Race(tr, {
    mode: 'trial',
    level: 'club',
    cls: machine(),
    teams: lineup(store.team || 0, store.num),
    wet: world.wet,
  });
  G.race.auto = new Pilot(G.race.me.b, { profile: G.race.refLap, pace: 0.9 });
  const s = tr.len - 6;
  G.race.me.b.reset(s, tr.hw * 0.3, 0);
  world.setRace(G.race);
  world.setGhost(null);
  G.race.demo = true;
}
