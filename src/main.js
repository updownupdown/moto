import { World, CAMS } from './world.js';
import { Race, POINTS, paceFor, paceOf, lapAt, targets, medalFor } from './race.js';
import { LEVELS, TYRES } from './bike.js';
import { CLASSES } from './classes.js';
import { Pilot } from './pilot.js';
import { Input, buzz } from './input.js';
import { Hud, ICON } from './hud.js';
import { Sound } from './audio/audio.js';
import { Tape, Replay } from './replay.js';
import { Rewind } from './rewind.js';
import { store, save, fmt, gap, ghostKey, saveGhost, loadGhost, rank } from './store.js';
import { SCHOOL, Lesson, score, marks } from './school.js';
import { DARES, today, dareKey, dareGoals, dareMedal, Stretch } from './dares.js';
import { medalGhost } from './ghost.js';
import { Coach } from './coach.js';
import { check, owned, price } from './miles.js';
import { cornerAt } from './corners.js';
import { TRACKS, season, dare, wx, hour, machine, SKY } from './calendar.js';
import { Podium } from './gfx/podium.js';
import { records } from './records.js';
import { circuit } from './circuit.js';
import { $, el, seg, step, ord, MEDALS, medal, outline } from './ui.js';
import { PAINTS, lineup } from './gfx/teams.js';
const ui = $('#ui'),
  S = store.set;
const world = new World($('#gl')),
  input = new Input($('#touch')),
  snd = new Sound();
let tape = null,
  rep = null,
  race = null,
  mode = 'orbit',
  paused = false,
  champ = false,
  busy = false,
  last = 0,
  hold = false, // the grid waits while tyres are chosen
  slow = 1, // the race eases back to full speed after a rewind
  back = null,
  slowT = 0;
const hud = new Hud($('#hud'), {
  shift: d => {
    input.shift = d;
    buzz(10);
  },
  pause: () => pause(true),
  back: () => rewind(),
  cam: () => {
    S.cam = (S.cam + 1) % CAMS.length;
    if (race?.me) race.me.swapped = race.t > 1;
    world.snap = true;
    save();
    hud.say('', CAMS[S.cam], 1);
  },
});
snd.vol = S.vol;
hud.q = world;

// ---------- menu
async function menu() {
  champ = false;
  paused = false;
  input.on = false;
  hud.show(false);
  snd.quiet();
  await show(S.track);
  mode = 'orbit';
  ui.innerHTML = '';
  const m = el(
      `<div class="menu"><div class="top"><div class="mark">Moto</div><div class="icons"><button class="ic" id="rec" aria-label="Records">${ICON.cup}</button><button class="ic" id="fs" aria-label="Full screen">${ICON.full}</button><button class="ic" id="cfg" aria-label="Settings">${ICON.gear}</button></div></div><div class="opts"></div><div class="paint bike"><button aria-label="Smaller bike">‹</button><span></span><button aria-label="Bigger bike">›</button></div><div class="paint colour"><button aria-label="Previous colours">‹</button><span></span><button aria-label="Next colours">›</button></div><div class="foot"><div class="tracks"></div><button class="go">Ride<small></small></button></div></div>`,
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
  bikes.children[0].onclick = () => swap(-1);
  bikes.children[2].onclick = () => swap(1);
  const aims = () => {
    if (S.mode === 'dare') {
      if (!race || race.track.id !== dare().track) return;
      const d = dare(),
        r = Object.assign(Object.create(race), { level: S.level }),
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
    if (S.mode !== 'trial' || !race) return;
    const T = targets(race.track, S.level, wx() === 'wet', machine());
    goals.innerHTML = [3, 2, 1].map(n => `<span>${medal(n)}<em class="num">${fmt(T[n - 1], 1)}</em></span>`).join('');
  };
  const sub = () => {
    if (o.lastChild?.children[3]) {
      const tr = S.mode === 'trial';
      o.lastChild.children[3].hidden = tr;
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
                : 'New here? Four short lessons wait under Challenges';
    }
    const tk = TRACKS.find(t => t.id === S.track);
    m.querySelector('.go small').textContent =
      S.mode === 'season' ? `Round ${season().round + 1} of ${season().cal.length}` : S.mode === 'dare' ? dare().name : tk.name;
    if (race?.demo && race.spec.id !== machine()) stage(race.track);
    bikes.hidden = S.mode === 'dare' || (S.mode === 'season' && (season().round > 0 || !!season().grid));
    bikes.children[1].textContent = CLASSES[machine()].name;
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
    while (busy) await new Promise(r => setTimeout(r, 60));
    if (S.mode !== 'season' || !m.isConnected) return;
    const id = season().cal[season().round];
    if (id !== S.track) pick(id);
    else sky();
  };
  const sky = async () => {
      const v = wx();
      aims();
      if (hour() !== world.hour) {
        if (!busy) await fade(async () => show(S.track));
      } else world.setWet(v === 'wet' ? 1 : 0);
    },
    wxs = seg(
      'weather',
      [
        ['dry', 'Dry'],
        ['dawn', 'Morning'],
        ['late', 'Sunset'],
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
        race.riders[0].team = lineup(look, store.num)[0];
        world.setRace(race);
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
            if (busy || i === S.dare) return;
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
          if (t.id === S.track && !busy && race?.track.id === t.id)
            circuit(race.track, machine(), () => m.querySelector('.go').click());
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
    if (busy || id === S.track) return;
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
// The phone's back gesture pauses the ride. The entry has to be added on a tap, or Chrome skips it and leaves the game.
const guard = () => {
  if (history.state !== 'ride') history.pushState('ride', '');
};
const awake = async () => {
  try {
    if (!wake || wake.released) wake = await navigator.wakeLock?.request('screen');
  } catch {}
};
async function immersive(toggle) {
  try {
    if (toggle && document.fullscreenElement) {
      await document.exitFullscreen();
      return;
    }
    if ((!document.fullscreenElement && matchMedia('(pointer:coarse)').matches) || toggle)
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    await screen.orientation?.lock?.('landscape');
  } catch {}
  awake();
}
let wake = null;
async function fade(fn) {
  busy = true;
  hud.fade.classList.add('on');
  const v = $('#hud'),
    was = v.hidden;
  if (was) {
    boot.classList.remove('off');
    boot.style.transition = 'opacity .25s';
  }
  await new Promise(r => setTimeout(r, 260));
  try {
    await fn();
  } finally {
    hud.fade.classList.remove('on');
    boot.classList.add('off');
    busy = false;
    last = 0;
  }
}
const boot = $('#boot');
async function show(id) {
  stage(await world.load(id, wx() === 'wet' ? 1 : 0, hour()));
}
// park the chosen bike by the start line for the menu
function stage(tr) {
  race = new Race(tr, {
    mode: 'trial',
    level: 'club',
    cls: machine(),
    teams: lineup(store.team || 0, store.num),
    wet: world.wet,
  });
  race.auto = new Pilot(race.me.b, { profile: race.refLap, pace: 0.9 });
  const s = tr.len - 6;
  race.me.b.reset(s, tr.hw * 0.3, 0);
  world.setRace(race);
  world.setGhost(null);
  race.demo = true;
}

// riding help chosen by hand wins over the level's own
const help = () => ({
  ...(S.aBrake === 'auto' ? {} : { brake: S.aBrake === 'on' ? 1 : 0 }),
  ...(S.aSteer === 'auto' ? {} : { steer: S.aSteer === 'on' ? 0.55 : 0 }),
});
// who to chase in a time trial: the next medal still to win, or the player's own best lap
function chase() {
  if (S.ghost === 'off') return null;
  const k = race.key(),
    b = store.best[k],
    mine = loadGhost(ghostKey(race.track.id, race.level, race.wet, race.spec.id));
  const have = b?.m || 0;
  if (S.ghost === 'best' || have > 2 || race.quali) return mine;
  const T = race.goals || (race.goals = targets(race.track, race.level, race.wet, race.spec.id));
  return medalGhost(race, T[have], have + 1) || mine;
}
// what this round means for the season
function stakes(pts) {
  const L = Object.entries(pts).sort((a, b) => b[1] - a[1]),
    i = L.findIndex(x => x[0] === 'You'),
    n = x => `${x} point${x === 1 ? '' : 's'}`;
  if (i < 0) return '';
  if (i === 0)
    return L[1] ? (L[0][1] > L[1][1] ? `You lead ${L[1][0]} by ${n(L[0][1] - L[1][1])}` : `Level on points with ${L[1][0]}`) : '';
  return `${ord(i + 1)} in the season, ${n(L[i - 1][1] - L[i][1])} behind ${L[i - 1][0]}`;
}
// ---------- session
async function start(intro = 0) {
  if (busy) return;
  await fade(async () => {
    champ = S.mode === 'season';
    if (S.mode === 'dare') {
      S.track = dare().track;
      save();
    }
    if (S.mode === 'season') {
      champ = true;
      season();
      S.track = store.season.cal[store.season.round];
      save();
    }
    const tr = await world.load(S.track, wx() === 'wet' ? 1 : 0, hour()),
      D = S.mode === 'dare' ? dare() : null,
      trial = S.mode === 'trial' || (!!D && !D.race),
      sea = champ ? store.season : null,
      quali = !!(sea && S.quali && !sea.grid),
      solo = trial || quali;
    let T = lineup(store.team || 0, store.num);
    if (!solo) {
      const o = sea?.grid?.order;
      T = [
        T[0],
        ...T.slice(1)
          .map((t, i) => [o ? o.indexOf(t.name) : i + Math.random() * 4, t])
          .sort((a, b) => a[0] - b[0])
          .map(x => x[1]),
      ];
    }
    race = new Race(tr, {
      mode: solo ? 'trial' : 'race',
      slot: D ? D.slot : sea?.grid?.slot,
      level: S.level,
      laps: D?.laps || S.laps,
      rivals: D?.rivals || (champ ? 11 : S.rivals),
      wet: wx() === 'wet' ? 1 : 0,
      mixed: wx() === 'mixed' && !solo,
      teams: T,
      aids: { ...help(), ...D?.aids },
      cls: machine(),
      tyre: D ? null : S.tyre,
      intro: !solo && (sea || D) ? Math.max(intro, 1.2) : intro, // time to read what is at stake before the lights
    });
    race.quali = quali;
    race.dare = D;
    race.stretch = D && !D.race ? new (D.lesson ? Lesson : Stretch)(D, race) : null;
    race.coach = trial && !D ? new Coach(race) : null;
    race.me.b.manual = S.gears === 'manual';
    tape = new Tape(race);
    back = race.mode === 'race' && !D ? new Rewind(race, LEVELS[S.level].back) : null;
    world.setRace(race);
    const gh = solo && !D ? chase() : null;
    if (solo) world.setGhost(gh);
    ui.innerHTML = '';
    mode = 'ride';
    paused = false;
    input.on = true;
    slow = 1;
    falls = 0;
    hud.show(true);
    hud.begin(race);
    if (gh?.medal) hud.say('', `The ${MEDALS[gh.medal].toLowerCase()} ghost laps in ${fmt(gh.t, 2)}`, 4);
    if (D) hud.say(D.name, D.about, race.lightAt ? race.lightAt - 0.3 : 3.2);
    if (sea && !quali && !race.gamble)
      hud.say(`Round ${sea.round + 1} of ${sea.cal.length}`, stakes(sea.pts), race.lightAt - 0.3);
    if (quali) hud.say('Qualifying', 'One flying lap sets your place on the grid', 4.5);
    world.r.compile(world.scene, world.cam);
    hold = race.gamble;
    if (hold) gamble();
  });
}
function pause(p) {
  if (mode !== 'ride' || (p && (paused || ui.firstChild))) return;
  paused = p;
  input.on = !p;
  if (p) {
    input.L = input.R = null;
    snd.pause(true);
    const v = el(
        `<div class="veil"><div class="sheet pause"><h2>Paused</h2><button class="btn hot">Resume</button><button class="btn">${race.quali ? 'Skip to the race' : 'Restart'}</button><button class="btn">Rewind${back ? ` <small>${back.left} left</small>` : ''}</button><button class="btn">Replay</button><button class="btn">Settings</button><button class="btn">Quit to menu</button></div></div>`,
      ),
      b = v.querySelectorAll('button');
    b[0].onclick = () => {
      guard();
      immersive();
      pause(false);
    };
    b[1].onclick = () => {
      snd.pause(false);
      ui.innerHTML = '';
      if (race.quali) store.season.grid = { slot: null };
      start();
    };
    b[2].hidden = !back?.ready;
    b[2].onclick = () => {
      pause(false);
      rewind();
    };
    b[3].onclick = () => replay();
    b[3].hidden = !(tape?.length > 3);
    b[4].onclick = () => settings();
    b[5].onclick = () => {
      snd.pause(false);
      snd.quiet();
      fade(menu);
    };
    ui.innerHTML = '';
    ui.append(v);
  } else {
    ui.innerHTML = '';
    snd.pause(false);
    last = 0;
  }
}
// changing weather: slicks or wets, before the lights
function gamble() {
  const at = race.forecast(),
    n = race.laps < 2 ? ' during the race' : at < 2 ? ' on the first lap' : ` around lap ${at} of ${race.laps}`,
    v = el(
      `<div class="veil"><div class="sheet gum"><h2>Slicks or wets?</h2><p>${race.toRain ? `The track is dry. Rain is likely${n}.` : `The track is wet. The rain should stop${n}.`}</p><div class="two"><button class="btn" data-t="slick"><b>Slicks</b><small>Best in the dry, poor in the rain</small></button><button class="btn" data-t="rain"><b>Wets</b><small>Made for rain, a little slower in the dry</small></button></div></div></div>`,
    );
  input.on = false;
  for (const b of v.querySelectorAll('.btn'))
    b.onclick = () => {
      race.shoe(race.me, b.dataset.t);
      hud.shoe(hud.ty, race.dot(race.me));
      v.remove();
      hold = false;
      input.on = true;
      guard();
    };
  ui.append(v);
}
// undo a fall: the last seconds run backwards, then the race goes on from there
function rewind() {
  if (mode !== 'ride' || paused || !back?.start()) return;
  snd.quiet();
  snd.rush();
  buzz(20);
  hud.offer(0);
  hud.say('', '');
  hud.fade.classList.remove('on');
}
let numT = 0;
function settings() {
  const v = el(
      '<div class="veil"><div class="sheet"><h2>Settings</h2><div class="set"></div><div class="acts"><button class="btn hot">Done</button></div></div></div>',
    ),
    g = v.querySelector('.set'),
    add = (t, n) => {
      const l = el(`<label><span>${t}</span></label>`);
      l.append(n);
      g.append(l);
    },
    range = (k, a, b, on) => {
      const r = el(`<input type="range" min="${a}" max="${b}" step=".05" value="${S[k]}">`);
      r.oninput = () => {
        S[k] = +r.value;
        save();
        on && on();
      };
      return r;
    };
  add('Thumb sensitivity', range('sens', 0.6, 1.6));
  add(
    'Sound volume',
    range('vol', 0, 1, () => snd.setVolume(S.vol)),
  );
  add(
    'Camera',
    seg(
      'cam',
      CAMS.map((c, i) => [i, c]),
      () => {
        world.snap = true;
      },
    ),
  );
  add(
    'Horizon tilt',
    seg('tilt', [
      [0, 'Low'],
      [1, 'Normal'],
      [2, 'High'],
    ]),
  );
  add(
    'Engine',
    seg('engine', [
      [0, 'V4'],
      [1, 'Crossplane'],
      [2, 'Screamer'],
    ]),
  );
  add(
    'Braking line',
    seg(
      'line',
      [
        ['auto', 'By level'],
        ['on', 'On'],
        ['off', 'Off'],
      ],
      () => {
        if (race) race.line = S.line === 'auto' ? LEVELS[race.level].line : S.line === 'on' ? 2 : 0;
      },
    ),
  );
  for (const [k, t] of [
    ['aBrake', 'Braking help'],
    ['aSteer', 'Steering help'],
  ])
    add(
      t,
      seg(
        k,
        [
          ['auto', 'By level'],
          ['on', 'On'],
          ['off', 'Off'],
        ],
        () => {
          const b = race?.me?.b;
          if (b && !race.demo) b.setAids({ ...LEVELS[race.level], ...help() });
        },
      ),
    );
  add(
    'Your number',
    step(
      () => store.num || PAINTS[store.team || 0].num,
      d => {
        store.num = (((store.num || PAINTS[store.team || 0].num) + d + 98) % 99) + 1;
        clearTimeout(numT);
        numT = setTimeout(() => {
          if (mode === 'orbit' && race) {
            race.riders[0].team = lineup(store.team || 0, store.num)[0];
            world.setRace(race);
          }
        }, 350);
      },
      v => String(v),
    ),
  );
  {
    const f = el(
      '<input class="tag" maxlength="12" autocomplete="off" autocapitalize="words" spellcheck="false" placeholder="You" aria-label="Name on your leathers">',
    );
    f.value = store.tag || '';
    f.onchange = () => {
      store.tag = f.value.trim().slice(0, 12);
      save();
      if (mode === 'orbit' && race) world.setRace(race);
    };
    f.onkeydown = e => {
      e.stopPropagation();
      if (e.key === 'Enter') f.blur();
    };
    add('Name on your leathers', f);
  }
  add(
    'Gears',
    seg(
      'gears',
      [
        ['auto', 'Automatic'],
        ['manual', 'Manual'],
      ],
      x => {
        if (race?.me) race.me.b.manual = x === 'manual';
        hud.shifters.hidden = x !== 'manual';
      },
    ),
  );
  add(
    'Vibration',
    seg('vib', [
      [true, 'On'],
      [false, 'Off'],
    ]),
  );
  add(
    'Steering thumb',
    seg('swap', [
      [false, 'Left'],
      [true, 'Right'],
    ]),
  );
  add(
    'Time trial ghost',
    seg(
      'ghost',
      [
        ['medal', 'Next medal'],
        ['best', 'My best'],
        ['off', 'Off'],
      ],
      () => {
        if (race && race.mode === 'trial' && !race.demo) world.setGhost(chase());
      },
    ),
  );
  add(
    'Season qualifying',
    seg('quali', [
      [true, 'On'],
      [false, 'Off'],
    ]),
  );
  add(
    'Speed in',
    seg('units', [
      ['kmh', 'km/h'],
      ['mph', 'mph'],
    ]),
  );
  add(
    'Picture detail',
    seg(
      'gfx',
      [
        ['auto', 'Auto'],
        ['high', 'High'],
        ['medium', 'Medium'],
        ['low', 'Low'],
      ],
      () => world.resize(),
    ),
  );
  add(
    'Frame rate',
    seg('fps', [
      [false, 'Hide'],
      [true, 'Show'],
    ]),
  );
  v.querySelector('.btn').onclick = () => v.remove();
  ui.append(v);
}
function lapDone({ t, n, clean, rec: tr, again }) {
  if (race.stretch) return;
  store.km = (store.km || 0) + race.track.len / 1000;
  const chased = race.mode === 'trial' && clean && store.best[race.key()]?.t > t;
  const k = race.key(),
    b = store.best[k],
    ok = race.mode === 'race' || clean,
    rec = ok && !again && (!b || t < b.t);
  const T = race.goals || (race.goals = targets(race.track, race.level, race.wet, race.spec.id)),
    md = ok && !again && !race.mixed ? medalFor(T, t) : 0,
    up = md > (b?.m || 0);
  if (rec) {
    store.best[k] = { t, sect: [...race.me.sect], m: Math.max(md, b?.m || 0) };
    save();
    if (race.mode === 'trial' && tr?.a.length > 50) {
      const g = { a: tr.a, t };
      saveGhost(ghostKey(race.track.id, race.level, race.wet, race.spec.id), g);
      world.setGhost(chase());
    }
  }
  hud.say(
    fmt(t, 3),
    up
      ? `${medal(md)}${MEDALS[md]}${md < 3 ? `, ${MEDALS[md + 1].toLowerCase()} is ${fmt(T[md], 2)}` : ''}`
      : rec
        ? b
          ? `New best by ${(b.t - t).toFixed(2)}`
          : 'First time set'
        : ok
          ? b && (!again || t > b.t)
            ? `${gap(t - b.t)} to your best`
            : 'A lap with a rewind sets no record'
          : 'Ran wide, not counted',
    3.4,
  );
  if (rec) buzz([30, 40, 30]);
  {
    const got = check({ race, me: race.me, ghost: chased, tracks: TRACKS });
    save();
    if (got.length) setTimeout(() => mode === 'ride' && hud.flag(got[0], 1), 700);
  }
  if (race.coach) {
    const tip = race.coach.lap(t);
    hud.mark(tip);
    if (tip)
      setTimeout(
        () =>
          mode === 'ride' &&
          race.coach?.tip === tip &&
          hud.say('', `Most time to gain: ${cornerAt(race.track, tip.s) || 'the marked corner'}`, 2.6),
        3700,
      );
  }
  if (race.quali) {
    const R = race,
      c = paceOf(race.level);
    if (clean) store.skill[race.level] = c + (paceFor(race, t) - c) * 0.4;
    save();
    setTimeout(() => race === R && gridSheet(t), 1900);
  }
  if (race.mode === 'race' && n === race.laps - 1) setTimeout(() => mode === 'ride' && hud.say('Last lap', '', 2.2), 2600);
  if (race.mode === 'race' && !race.mixed) {
    const p = paceFor(race, t),
      s = paceOf(race.level);
    store.skill[race.level] = s + (p - s) * 0.35;
    race.skill += (p - race.skill) * 0.22;
    save();
  }
}
// one flying lap done: work out what the others managed and show the grid
function gridSheet(t) {
  if (!race?.quali || mode !== 'ride') return;
  const s = store.season;
  t = Math.min(t, s.q ?? Infinity);
  s.q = t;
  mode = 'tv';
  input.on = false;
  hud.show(false);
  race.auto = new Pilot(race.me.b, { profile: race.refLap });
  snd.quiet();
  const n = S.rivals,
    sk = paceOf(race.level);
  s.qt =
    s.qt ||
    lineup(store.team || 0, store.num)
      .slice(1)
      .map((x, i) => [i + Math.random() * 4, x])
      .sort((a, b) => a[0] - b[0])
      .slice(0, n)
      .map(([, x], i) => [
        x.name,
        lapAt(race, Math.max(0.45, sk * (1.022 - (0.044 * i) / Math.max(1, n - 1)) * (1 + (Math.random() - 0.5) * 0.012))),
      ]);
  const L = [...s.qt.map(([name, q]) => ({ name, t: q })), { name: 'You', t, me: 1 }].sort((a, b) => a.t - b.t),
    P = L.findIndex(x => x.me),
    T = lineup(store.team || 0, store.num);
  s.grid = null;
  if (!P) check({ race, me: race.me, pole: 1 });
  const v = el(
      `<div class="veil" style="background:linear-gradient(90deg,rgba(8,9,11,.78),rgba(8,9,11,.25))"><div class="sheet res" style="background:rgba(18,21,26,.90)"><div class="big"><b>${ord(P + 1)}</b><span>on the grid at ${race.track.name}</span></div><div class="scroll"><table>${L.map((x, i) => `<tr class="${x.me ? 'me' : ''}"><td class="num">${i + 1}</td><td><i style="background:${T.find(q => q.name === x.name)?.main}"></i>${x.name}</td><td class="num">${i ? '+' + (x.t - L[0].t).toFixed(2) : fmt(x.t, 2)}</td></tr>`).join('')}</table></div><div class="acts"><button class="btn">Menu</button><button class="btn">Another lap</button><button class="btn hot">Race</button></div></div></div>`,
    ),
    b = v.querySelectorAll('.btn');
  b[0].onclick = () => fade(menu);
  b[1].onclick = () => start();
  b[2].onclick = () => {
    s.grid = { slot: P, order: L.filter(x => !x.me).map(x => x.name) };
    s.q = s.qt = null;
    save();
    start();
  };
  save();
  ui.innerHTML = '';
  ui.append(v);
  v.querySelector('tr.me')?.scrollIntoView({ block: 'center' });
}
function results() {
  mode = 'tv';
  input.on = false;
  hud.show(false);
  const me = race.me,
    proj = r =>
      r.done
        ? r.time
        : race.t + (race.laps * race.track.len - r.prog) / Math.max(30, (race.track.len / race.refTime) * race.skill),
    o = [...race.order].sort((a, b) => proj(a) - proj(b)),
    P = o.indexOf(me) + 1,
    lead = o[0];
  const st = me.stat;
  let stats = st
    ? `<br>${Math.round(st.v * (S.units === 'mph' ? 2.23694 : 3.6))} ${S.units === 'mph' ? 'mph' : 'km/h'} top speed, ${Math.round(st.lean * 57.3)}° of lean${st.up ? `, ${st.up} place${st.up > 1 ? 's' : ''} gained on track` : ''}`
    : '';
  if (back?.used) stats += `, ${back.used} rewind${back.used > 1 ? 's' : ''} used`;
  if (me.pen) stats += `<br>${me.pen} second penalty for track limits`;
  let html = '',
    pts = null;
  o.forEach((r, i) => {
    const T = proj(r),
      T0 = proj(lead);
    html += `<tr class="${r.me ? 'me' : ''}"><td class="num">${i + 1}</td><td><i style="background:${r.team.main}"></i>${r.team.name}${race.dot(r) ? `<u class="cp ${race.dot(r)}"></u>` : ''}</td><td class="num">${i ? '+' + Math.max(0.01, T - T0).toFixed(2) : fmt(T, 2)}</td><td class="num${r.id === race.quickId ? ' fl' : ''}">${isFinite(r.best) ? fmt(r.best, 2) : ''}</td>${champ ? `<td class="num">+${POINTS[i] || 0}</td>` : ''}</tr>`;
  });
  if (race.dare) {
    const d = race.dare,
      m = dareMedal(d.goal, P),
      k = dareKey(d, race.level),
      b = store.dares[k];
    if (!b || P < b.x) {
      store.dares[k] = { x: P, m: Math.max(m, b?.m || 0) };
      save();
    }
    let run = '';
    if (d.daily) {
      const D = store.days || { last: '', n: 0 },
        y = new Date();
      y.setDate(y.getDate() - 1);
      if (D.last !== d.id) {
        D.n =
          D.last === `day-${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`
            ? D.n + 1
            : 1;
        D.last = d.id;
        store.days = D;
        for (const q in store.dares) if (q.startsWith('day-') && !q.startsWith(d.id)) delete store.dares[q];
        save();
      }
      if (D.n > 1) run = `, ${D.n} days in a row`;
    }
    stats = `<br>${m ? `${medal(m)}${MEDALS[m]}` : `Bronze needs ${ord(d.goal[0])} or better`}${run}${stats}`;
  }
  const got = check({
    race,
    me,
    end: 1,
    P,
    n: o.length,
    margin: o[1] ? proj(o[1]) - proj(o[0]) : 9,
    late: world.hour === 'late',
    dawn: world.hour === 'dawn',
    tracks: TRACKS,
  });
  if (got.length)
    stats += `<br><em>${got.length > 1 ? 'Milestones' : 'Milestone'}: ${got.slice(0, 2).join(', ')}${got.length > 2 ? ` and ${got.length - 2} more` : ''}</em>`;
  // three wins in a row against a real field: suggest the next level, once
  if (!race.dare && o.length > 4) {
    const L = Object.keys(LEVELS),
      up = L[L.indexOf(race.level) + 1],
      w = store.streak?.level === race.level ? store.streak.n : 0;
    store.streak = { level: race.level, n: P === 1 ? w + 1 : 0 };
    save();
    if (up && store.streak.n === 3) stats += `<br><em>Three wins in a row. You look ready for ${LEVELS[up].name}</em>`;
  }
  if (falls > 2 && !race.dare) {
    const L = Object.keys(LEVELS),
      d = L[L.indexOf(race.level) - 1];
    stats += `<br>${falls} falls. ${d ? `${LEVELS[d].name} is more forgiving, and you can switch any time` : 'The lessons under Challenges can help'}`;
  }
  if (got.paint.length) stats += `<br><em>New paint: ${got.paint.join(' and ')}</em>`;
  let next = 'Race again';
  if (champ) {
    const s = store.season;
    o.forEach((r, i) => {
      s.pts[r.team.name] = (s.pts[r.team.name] || 0) + (POINTS[i] || 0);
    });
    s.round++;
    s.grid = null;
    save();
    next = s.round >= s.cal.length ? 'Final standings' : 'Next round';
  }
  const v = el(
      `<div class="veil" style="background:linear-gradient(90deg,rgba(8,9,11,.78),rgba(8,9,11,.25))"><div class="sheet res" style="background:rgba(18,21,26,.90)"><div class="big"><b>${ord(P)}</b><span>${race.track.name}, best lap <em class="num">${fmt(me.best, 2)}</em>${stats}</span></div><div class="scroll"><table>${html}</table></div><div class="acts"><button class="btn">Menu</button><button class="btn">Replay</button><button class="btn hot">${next}</button></div></div></div>`,
    ),
    b = v.querySelectorAll('.btn');
  b[0].onclick = () => (champ && store.season.round >= store.season.cal.length ? standings() : fade(menu));
  b[1].onclick = () => replay();
  b[2].onclick = () => {
    if (!champ) return start();
    champ && store.season.round >= store.season.cal.length ? standings() : start(1.6);
  };
  const sheet = () => {
    if (!race || race.me !== me || v.isConnected || (mode !== 'tv' && mode !== 'podium')) return;
    ui.innerHTML = '';
    ui.append(v);
    v.querySelector('tr.me')?.scrollIntoView({ block: 'center' });
  };
  if (P > 3 || o.length < 4) return sheet();
  // top three: a moment on the podium first, a tap moves on
  mode = 'podium';
  world.setPodium(new Podium(race.track, o.slice(0, 3), race));
  const pod = el(
    `<button class="pod"><b>${ord(P)}</b><span>${P === 1 ? 'Winner at' : 'On the podium at'} ${race.track.name}</span><small>Tap to continue</small></button>`,
  );
  pod.onclick = sheet;
  ui.innerHTML = '';
  ui.append(pod);
  snd.cheer(P === 1 ? 1 : 0.7);
  setTimeout(sheet, 9000);
}
// a stretch is over: time, medal and an instant retry
function dareDone(k) {
  const st = race.stretch,
    d = race.dare,
    ok = k === 'done',
    les = d.lesson,
    x = les ? st.x : st.t,
    m = ok ? (les ? st.medal : dareMedal(st.goals, st.t)) : 0,
    key = dareKey(d, race.level),
    b = store.dares[key],
    better = (p, q) => (d.more ? p > q : p < q),
    say = v => (les ? score(d, v, S.units === 'mph') : v.toFixed(2)),
    rec = ok && (!b || (les && m > b.m) || (better(x, b.x) && (!les || m >= b.m)));
  if (rec) {
    store.dares[key] = { x, m: Math.max(m, b?.m || 0) };
    save();
  }
  if (ok) {
    check({ race, me: race.me });
    buzz(m ? [30, 40, 30] : 30);
    if (m) snd.cheer(m / 3);
  }
  const R = race;
  setTimeout(
    () => {
      if (race !== R || mode !== 'ride') return;
      mode = 'tv';
      input.on = false;
      hud.show(false);
      snd.quiet();
      race.auto = race.auto || new Pilot(race.me.b, { profile: race.refLap, pace: 0.8 });
      const nx = m < 3 ? (les ? st.marks : st.goals)[m] : null,
        L = les ? SCHOOL : DARES,
        i = L.indexOf(d);
      const v = el(
          `<div class="veil" style="background:linear-gradient(90deg,rgba(8,9,11,.78),rgba(8,9,11,.25))"><div class="sheet res" style="background:rgba(18,21,26,.90)"><div class="big"><b>${ok ? say(x) : k === 'wide' ? 'Off track' : 'Down'}</b><span>${d.name}${ok ? `, ${m ? `${medal(m)}${MEDALS[m].toLowerCase()}` : 'no medal yet'}` : ''}<br>${ok ? (nx ? (les ? `${MEDALS[m + 1]} is ${say(nx)}${st.slow ? ', at a better pace' : ''}` : `${MEDALS[m + 1]} is ${nx.toFixed(2)}, ${(st.t - nx).toFixed(2)} to find`) : les ? 'You have this one' : `${(st.goals[2] - st.t).toFixed(2)} under gold`) : `Stay between the lines to ${les ? 'finish the lesson' : 'set a time'}`}${rec && b ? `<br><em>New best${les ? '' : ` by ${(b.x - st.t).toFixed(2)}`}</em>` : ''}</span></div><div class="acts"><button class="btn">Menu</button><button class="btn">Next ${les ? 'lesson' : 'challenge'}</button><button class="btn hot">Try again</button></div></div></div>`,
        ),
        q = v.querySelectorAll('.btn');
      q[0].onclick = () => fade(menu);
      q[1].onclick = () => {
        S.dare = les ? (i + 1 < L.length ? 101 + i : 0) : (i + 1) % L.length;
        save();
        start();
      };
      q[2].onclick = () => start();
      ui.innerHTML = '';
      ui.append(v);
    },
    ok ? 1100 : 1500,
  );
  if (ok) hud.say(say(x), m ? `${medal(m)}${MEDALS[m]}` : '', 1.6);
}
function replay() {
  if (busy || !tape || tape.length < 3) return;
  const keep = ui.firstChild,
    was = [mode, paused];
  keep?.remove();
  rep = new Replay(tape);
  hud.show(false);
  if (paused) {
    paused = false;
    snd.pause(false);
  }
  world.skids.clear();
  world.dir = null;
  world.tvs = null;
  mode = 'replay';
  let play = true,
    drag = false;
  const L = tape.length,
    names = [
      ['auto', 'Auto'],
      ['tv', 'Trackside'],
      ['front', 'Front'],
      ['nose', 'Onboard'],
      ['chase', 'Behind'],
      ['heli', 'Air'],
      ['free', 'Free'],
    ];
  let cam = 0;
  const v = el(
      `<div class="rep"><div class="drag"></div><div class="who"><button aria-label="Previous rider">‹</button><span></span><button aria-label="Next rider">›</button></div><div class="at"></div><div class="ctl"><button class="ic" aria-label="Pause">${ICON.pause}</button><button class="pill num">1×</button><div class="tl2"><svg preserveAspectRatio="none" viewBox="0 0 1000 10"></svg><input type="range" min="0" max="${L}" step=".1" value="0" aria-label="Position in the race"></div><span class="num tm"></span><button class="pill cam">Auto</button><button class="pill shot">Photo</button><button class="pill hot">Done</button></div></div>`,
    ),
    q = x => v.querySelector(x),
    w = q('.who'),
    at = q('.at'),
    c = q('.ctl'),
    sl = q('input'),
    tm = q('.tm');
  const setPlay = on => {
      play = on;
      c.children[0].innerHTML = play ? ICON.pause : ICON.play;
      if (on) q('.shot').textContent = 'Photo';
    },
    setCam = i => {
      cam = i;
      rep.shot = names[cam][0];
      q('.cam').textContent = names[cam][1];
      if (world.dir) world.dir.t = 0;
    };
  {
    const D = q('.drag'),
      P = new Map();
    let gap0 = 0;
    D.onpointerdown = e => {
      P.set(e.pointerId, [e.clientX, e.clientY]);
      try {
        D.setPointerCapture(e.pointerId);
      } catch {}
      gap0 = 0;
    };
    D.onpointerup = D.onpointercancel = e => {
      P.delete(e.pointerId);
      gap0 = 0;
    };
    D.onwheel = e => {
      rep.free.d = Math.max(1.6, Math.min(14, rep.free.d * (1 + e.deltaY * 0.001)));
    };
    D.onpointermove = e => {
      const o = P.get(e.pointerId);
      if (!o) return;
      const f = rep.free,
        dx = e.clientX - o[0],
        dy = e.clientY - o[1];
      o[0] = e.clientX;
      o[1] = e.clientY;
      if (rep.shot !== 'free') {
        if (Math.abs(dx) + Math.abs(dy) < 3) return;
        setCam(names.length - 1);
      }
      if (P.size > 1) {
        const [a, b] = [...P.values()],
          g = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (gap0) f.d = Math.max(1.6, Math.min(14, (f.d * gap0) / Math.max(20, g)));
        gap0 = g;
      } else {
        f.a += dx * 0.0085;
        f.p = Math.max(-0.12, Math.min(1.3, f.p + dy * 0.006));
      }
    };
  }
  q('.shot').onclick = async e => {
    const B = e.currentTarget;
    if (play || B.textContent === 'Photo') {
      setPlay(false);
      if (rep.shot !== 'free') setCam(names.length - 1);
      B.textContent = 'Save';
      return;
    }
    const blob = await world.photo();
    if (!blob) return;
    const f = new File([blob], `moto-${race.track.id}.jpg`, { type: 'image/jpeg' });
    try {
      if (navigator.canShare?.({ files: [f] }) && matchMedia('(pointer:coarse)').matches) {
        await navigator.share({ files: [f] });
        return;
      }
    } catch {
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = f.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
  const who = () => {
    const r = rep.me;
    w.children[1].innerHTML = `<i style="background:${r.team.main}"></i>${r.team.name}<em class="num">${ord(r.pos || 1)}</em>`;
  };
  w.children[0].onclick = () => {
    rep.look(-1);
    who();
  };
  w.children[2].onclick = () => {
    rep.look(1);
    who();
  };
  c.children[0].onclick = () => {
    setPlay(!play);
    if (play && rep.t >= L - 0.1) rep.seek(0);
  };
  c.children[1].onclick = () => {
    rep.rate = { 1: 0.4, 0.4: 2, 2: 1 }[rep.rate];
    c.children[1].textContent = { 1: '1×', 0.4: 'Slow', 2: '2×' }[rep.rate];
  };
  q('.cam').onclick = () => setCam((cam + 1) % names.length);
  q('.pill.hot').onclick = () => {
    snd.quiet();
    rep = null;
    [mode, paused] = was;
    if (paused) {
      hud.show(true);
      snd.pause(true);
      world.snap = true;
      requestAnimationFrame(() => world.frame(0.001, race, mode));
    }
    world.camMode = undefined;
    world.skids.clear();
    ui.innerHTML = '';
    if (keep) ui.append(keep);
  };
  sl.oninput = () => {
    drag = true;
    rep.seek(+sl.value);
    world.skids.clear();
    world.snap = true;
    world.tvs = null;
  };
  sl.onchange = () => {
    drag = false;
  };
  {
    let h = '';
    const n = tape.f[0].length / tape.R.length,
      me = rep.focus;
    let lp = 0,
      lc = 0;
    tape.f.forEach((f, i) => {
      const o = me * n,
        x = (i / tape.f.length) * 1000,
        cr = f[o + 16],
        p = f[o + 17];
      if (cr && !lc) h += `<rect x="${x - 1.5}" width="3" y="0" height="10" fill="var(--hot)"/>`;
      else if (lp && p !== lp)
        h += `<rect x="${x - 1}" width="2" y="2" height="6" fill="${p < lp ? 'var(--good)' : 'var(--dim)'}"/>`;
      lp = p;
      lc = cr;
    });
    q('.tl2 svg').innerHTML = h;
  }
  rep.tick = dt => {
    const on = play && !drag;
    if (on && !rep.update(dt)) {
      play = false;
      c.children[0].innerHTML = ICON.play;
    }
    if (!drag) sl.value = rep.t;
    tm.textContent = fmt(rep.t, 0);
    {
      const n = cornerAt(rep.track, rep.me.b.p.s);
      at.classList.toggle('on', !!n);
      if (n) at.textContent = n[0].toUpperCase() + n.slice(1);
    }
    who();
    return on ? dt * rep.rate : 0;
  };
  w.hidden = rep.riders.length < 2;
  who();
  ui.innerHTML = '';
  ui.append(v);
}
function standings() {
  const L = Object.entries(store.season.pts).sort((a, b) => b[1] - a[1]),
    P = L.findIndex(x => x[0] === 'You') + 1;
  if (P === 1) check({ champ: 1 });
  // the three classes work like a ladder: a good season on a smaller bike earns an offer from the next one
  const all = Object.keys(CLASSES),
    now = store.season.cls || '1000',
    next = P <= 3 ? all[all.indexOf(now) + 1] : null;
  if (!store.season.kept) {
    store.season.kept = 1;
    store.seasons = [
      ...store.seasons,
      { P, pts: store.season.pts.You || 0, cls: now, level: store.season.level || S.level, n: store.season.cal.length },
    ].slice(-40);
    save();
  }
  const v = el(
    `<div class="veil"><div class="sheet res"><div class="big"><b>${P === 1 ? 'Champion' : 'P' + P}</b><span>after ${store.season.cal.length} rounds on the ${now}${next ? `<br>A ${next} team wants you for next season` : ''}</span></div><div class="scroll"><table>${L.map(([n, p], i) => `<tr class="${n === 'You' ? 'me' : ''}"><td>${i + 1}</td><td><i style="background:${lineup(store.team || 0, store.num).find(t => t.name === n)?.main}"></i>${n}</td><td class="num">${p}</td></tr>`).join('')}</table></div><div class="acts"><button class="btn${next ? '' : ' hot'}">Done</button>${next ? `<button class="btn hot">Move up to the ${next}</button>` : ''}</div></div></div>`,
  );
  store.season = null;
  save();
  const b = v.querySelectorAll('.btn');
  b[0].onclick = () => fade(menu);
  if (next)
    b[1].onclick = () => {
      S.cls = next;
      save();
      fade(menu);
    };
  ui.innerHTML = '';
  ui.append(v);
}

// ---------- frame
const near = [];
function sounds(dt) {
  const b = race.me.b,
    c = Math.cos(world.sm.yaw),
    s = Math.sin(world.sm.yaw);
  near.length = 0;
  for (const r of race.riders)
    if (!r.me && !r.b.crashed) {
      const x = r.b.x - b.x,
        z = r.b.z - b.z,
        d = Math.hypot(x, z);
      if (d < 130)
        near.push({
          d,
          dx: -x * s + z * c,
          dz: x * c + z * s,
          vr:
            d > 0.5
              ? ((r.b.vx * Math.cos(r.b.psi) - b.vx * Math.cos(b.psi)) * x +
                  (r.b.vx * Math.sin(r.b.psi) - b.vx * Math.sin(b.psi)) * z) /
                d
              : 0,
          rpm: r.b.rpm,
          thr: r.b.thr,
          kind: race.spec.voice ?? r.id % 3,
        });
    }
  near.sort((a, q) => a.d - q.d);
  let cr = 0;
  for (const t of race.track.stands || []) {
    let q = Math.abs(t.s - b.p.s);
    q = Math.min(q, race.track.len - q);
    cr = Math.max(cr, 1 - q / 160);
  }
  snd.update(b, {
    kind: race.spec.voice ?? S.engine,
    rivals: near,
    crowd: cr,
    onboard: S.cam >= 2,
    walls: b.p && Math.abs(race.track.runoff(b.p.s, b.p.d)) < 12 ? 0.5 : 0,
    rain: world.rainAmt,
  });
}
// replay sound: heard from where the camera stands
const px = {};
function repSounds(d) {
  if (!d) {
    snd.quiet();
    return;
  }
  const kind = world.dir?.kind,
    C = world.cam.position,
    on = kind === 'nose' || kind === 'chase' || kind === 'front',
    b = rep.me.b,
    f = world.cam.getWorldDirection(world._f || (world._f = C.clone())),
    l = Math.hypot(f.x, f.z) || 1,
    c = f.x / l,
    s = f.z / l;
  near.length = 0;
  const cv = on ? b.vx : 0,
    cx = Math.cos(b.psi) * cv,
    cz = Math.sin(b.psi) * cv;
  for (const r of rep.riders) {
    if ((on && r === rep.me) || r.b.crashed) continue;
    const x = r.b.x - C.x,
      z = r.b.z - C.z,
      q = Math.hypot(x, z);
    if (q < 220)
      near.push({
        d: q,
        dx: -x * s + z * c,
        dz: x * c + z * s,
        vr: q > 0.5 ? ((r.b.vx * Math.cos(r.b.psi) - cx) * x + (r.b.vx * Math.sin(r.b.psi) - cz) * z) / q : 0,
        rpm: r.b.rpm,
        thr: r.b.thr,
        kind: race.spec.voice ?? (r.me && r.hero ? +S.engine : r.id % 3),
      });
  }
  near.sort((a, q) => a.d - q.d);
  Object.assign(px, {
    rpm: b.rpm,
    thr: b.thr,
    brk: on ? b.brk : 0,
    vx: on ? b.vx : 0,
    usedR: on ? b.usedR : 0,
    usedF: 0,
    surf: b.surf,
    crashed: b.crashed,
    cv: b.cv || 0,
    slipR: 0,
    shiftT: 0,
    shiftDir: 0,
    tcCut: 0,
    time: 0,
    limiter: 0,
  });
  snd.update(px, {
    kind: race.spec.voice ?? (rep.me.hero ? S.engine : rep.me.id % 3),
    rivals: near,
    crowd: 0.25,
    onboard: kind === 'nose',
    engine: on,
    walls: 0.1,
    rain: world.rainAmt,
  });
}
function events() {
  for (const [t, d] of race.events) {
    if (t === 'light') hud.setLights(d);
    else if (t === 'go') {
      snd.cheer(0.7);
      hud.setLights(0);
      setTimeout(() => hud.setLights(-1), 500);
      buzz(60);
    } else if (t === 'lap') lapDone(d);
    else if (t === 'sector') {
      if (d.d != null && !race.stretch) hud.delta(d.d, `Sector ${d.i}`);
    } else if (t === 'sky')
      hud.say(
        d ? 'Rain is starting' : 'The rain is stopping',
        d ? 'Brake earlier as the track gets wet' : 'A dry line will form where everyone rides',
        3.2,
      );
    else if (t === 'worn') hud.say('', `Your ${d ? 'rear' : 'front'} tyre is going off`, 2.4);
    else if (t === 'down') {
      const at = cornerAt(race.track, d.b.p.s);
      hud.flag(`${d.team.name} is down${at ? ` at ${at}` : d.prog > race.me.prog ? ' ahead' : ''}`);
    } else if (t === 'quick') {
      if (d.r.me) setTimeout(() => mode === 'ride' && hud.flag('Fastest lap of the race', 1), 900);
      else if (!race.me.done) hud.flag(`Fastest lap: ${d.r.team.name} ${fmt(d.t, 2)}`);
    } else if (t === 'limits') {
      if (d.n) hud.say('', `Track limits, warning ${d.n} of 3`, 2);
      else {
        hud.say('3 second penalty', 'Too many times over the track limits', 3.2);
        buzz(60);
      }
    } else if (t === 'dirty') race.stretch || hud.say('', 'Off track, this lap won’t count', 1.8);
    else if (t === 'touch') {
      snd.hit(d * 0.5, 120);
      buzz(25);
    } else if (t === 'back') {
      world.snap = true;
      if (d) hud.say('', 'Back on track', 1.6);
      hud.fade.classList.remove('on');
    } else if (t === 'finish') {
      snd.cheer(d.pos <= 3 ? 1 : 0.55);
      hud.say(
        race.me.pen ? 'Finished' : d.pos === 1 ? 'You won' : `You finished ${ord(d.pos)}`,
        race.me.pen ? `Plus ${race.me.pen} seconds of penalty` : '',
        3,
      );
      setTimeout(() => {
        if (race && mode === 'ride' && race.phase === 'end') {
          snd.quiet();
          results();
        }
      }, 3200);
    }
  }
  race.events.length = 0;
}
let wasSurf = 0,
  pulse = 0,
  falls = 0,
  wasCrash = false;
function feel(b) {
  if (b.surf !== wasSurf) {
    if (b.surf >= 3) buzz(40);
    wasSurf = b.surf;
  }
  // through the phone: kerbs rumble, and a sliding tyre pulses harder the further it goes
  if (b.time > pulse || b.time < pulse - 1) {
    const slide = b.crashed || b.vx < 8 ? 0 : Math.max(b.usedR - 1, b.usedF - 0.96);
    if (slide > 0.04) buzz(Math.round(10 + Math.min(1, slide * 2) * 22));
    else if (b.surf === 1 && b.vx > 6) buzz(9);
    pulse = b.time + 0.1;
  }
  if (b.wallHit > 2) {
    snd.hit(b.wallHit / 14, 70);
    buzz(80);
  }
  const cr = !!b.crashed;
  if (cr && !wasCrash) {
    falls++;
    snd.hit(1, 60);
    buzz([120, 40, 60]);
    const why = {
      'lowside-front': ['Lost the front', 'Ease the brake before you lean'],
      lowside: ['Lowside', 'Too much lean for the grip'],
      highside: ['Highside', 'The rear slid, then gripped'],
      spin: ['Lost the rear', 'Be gentler on the gas while leaned'],
      over: ['Over the front', 'Brake a little softer'],
      loop: ['Looped it', 'Ease the gas in low gear'],
      wall: ['Into the barrier', 'Brake earlier'],
      tangle: ['Tangled', 'Leave room under braking'],
    }[b.crashed] || ['Down', ''];
    hud.say(why[0], why[1], 2.8);
  }
  if (cr && b.crashT > 2.75) hud.fade.classList.add('on');
  wasCrash = cr;
}
function tick(now) {
  requestAnimationFrame(tick);
  if (document.hidden || window.moto?.freeze) return;
  const ms = last ? now - last : 16.7;
  last = now;
  const dt = Math.min(0.05, Math.max(0.001, ms / 1000));
  if (!race || (busy && mode !== 'ride')) return;
  world.pace(ms);
  if (paused) return;
  const inp = input.read(dt);
  if (race.demo) {
    if (mode === 'orbit') {
      race.me.b.rpm = 4200;
      race.me.b.thr = 0;
    }
  } else if (mode === 'replay') {
    const d = rep.tick(dt);
    repSounds(d);
    world.frame(Math.max(d, 1e-4), rep, mode);
    return;
  } else {
    if (mode === 'podium') {
      const q = world.pod;
      snd.update(q.me.b, { engine: false, rivals: [], crowd: 0.8, walls: 0, rain: world.rainAmt });
      world.frame(dt, q, mode);
      return;
    }
    if (hold) {
      world.frame(dt, race, mode);
      return;
    }
    if (back?.run) {
      if (back.tick(dt)) {
        tape?.cut(race.t);
        slow = 0.3;
        const n = back.left;
        hud.say('', n ? `${n} rewind${n > 1 ? 's' : ''} left` : 'That was the last rewind', 1.6);
      }
      world.frame(dt, race, mode);
      hud.update(dt, race, input);
      return;
    }
    if (slow < 1) slow = Math.min(1, slow + dt * 0.45);
    race.update(dt * slow, inp);
    if (mode === 'ride') {
      tape?.push();
      back?.push();
      hud.offer(back?.offered ? back.left : 0);
    }
    if (race.events.length) events();
    if (mode === 'ride') {
      feel(race.me.b);
      {
        const w = race.coach?.tick();
        if (w) {
          const at = cornerAt(race.track, race.coach.tip.s);
          hud.say(
            '',
            at ? `${at[0].toUpperCase()}${at.slice(1)}: ${w[0].toLowerCase()}${w.slice(1).replace(' here', '')}` : w,
            2.4,
          );
        }
      }
      if (race.stretch) {
        const k = race.stretch.tick();
        if (k === 'go') {
          if (!race.dare.lesson) hud.say('Go', '', 0.9);
          buzz(30);
        } else if (k) dareDone(k);
        const h = !race.stretch.done && race.stretch.hint?.();
        if (h) hud.say(h[1], h[2], 2.8);
      }
      sounds(dt);
      hud.update(dt, race, input);
    }
  }
  world.frame(dt, race, mode);
}
const redraw = () =>
  requestAnimationFrame(() => {
    if (paused && race) world.frame(0.001, race, mode);
  });
addEventListener('resize', () => {
  world.resize();
  redraw();
});
$('#gl').addEventListener('webglcontextrestored', () => setTimeout(redraw, 60));
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (mode === 'ride' && !paused && race.phase !== 'end') pause(true);
    snd.pause(true);
  } else {
    last = 0;
    if (!paused) snd.pause(false);
    if (mode !== 'orbit') awake();
    redraw();
  }
});
addEventListener('keydown', e => {
  if (e.code === 'Escape' || e.code === 'KeyP') paused ? pause(false) : pause(true);
  if (e.code === 'KeyC' && mode === 'ride') hud.camB.click();
  if (e.code === 'KeyR' && back?.offered) rewind();
  if (e.code === 'Enter' && mode === 'orbit') $('.go')?.click();
});
addEventListener('popstate', () => {
  if (mode === 'ride' && !paused && race.phase !== 'end') pause(true);
  else if (mode === 'replay') $('.rep .hot')?.click();
  else if ((mode === 'tv' || mode === 'podium') && !busy) ($('.pod') || $('.res .btn'))?.click();
});
await world.init();
await menu();
requestAnimationFrame(tick);
boot.classList.add('off');
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (had && mode === 'orbit' && !busy) location.reload();
  });
}
window.moto = {
  get race() {
    return race;
  },
  world,
  input,
  store,
  snd,
  hud,
  start,
  menu,
  results,
  gridSheet,
  dareDone,
  replay,
  get rep() {
    return rep;
  },
  get tape() {
    return tape;
  },
  get back() {
    return back;
  },
  rewind,
  run: (n, dt, f, stop) => {
    let i = 0;
    for (; i < n && !(stop && stop(race)); i++) {
      race.update(dt, f(race));
      if (mode === 'ride') {
        tape?.push();
        back?.push();
      }
      if (race.events.length) events();
    }
    return i;
  },
  step: (n, dt = 1 / 60, f) => {
    for (let i = 0; i < n; i++) {
      race.update(dt, f ? f(race) : { steer: 0, thr: 0, brk: 0 });
      if (race.events.length) events();
      if (i > n - 50 && i < n - 1) world.frame(dt, race, mode, true);
    }
    hud.last = 1;
    hud.update(dt, race, input);
    world.frame(dt, race, mode);
  },
};
window.ready = 1;
