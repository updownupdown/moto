// A race from start to finish: setting it up, pausing, tyre choice, rewinding, and what happens as each lap is done.
import { G, ui, S, world, input, snd, hud, guard, immersive, fade, layout, hold } from './game.js';
import { CAMS } from './world.js';
import { Race, paceFor, paceOf, fieldPace, targets, medalFor } from './race.js';
import { LEVELS } from './bike.js';
import { sign } from './icons.js';
import { buzz } from './input.js';
import { Tape } from './replay.js';
import { Rewind } from './rewind.js';
import { store, save, fmt, gap, ghostKey, saveGhost, loadGhost } from './store.js';
import { Lesson, SCHOOL } from './school.js';
import { Stretch } from './dares.js';
import { medalGhost } from './ghost.js';
import { Coach } from './coach.js';
import { Show } from './show.js';
import { compare, rivals } from './laps.js';
import { check } from './miles.js';
import { cornerAt, turns } from './corners.js';
import { TRACKS, ranking, dare, where, wx, hour, machine } from './calendar.js';
import { el, seg, ord, MEDALS, medal } from './ui.js';
import { lineup } from './gfx/teams.js';
import { menu } from './menu.js';
import { settled } from './scene.js';
import { help, settings } from './settings.js';
import { gridSheet } from './results.js';
import { replay } from './theatre.js';

// who to chase in a time trial: the next medal still to win, or the player's own best lap
export function chase() {
  if (S.ghost === 'off') return null;
  const k = G.race.key(),
    b = store.best[k],
    mine = loadGhost(ghostKey(G.race.track.id, G.race.level, G.race.wet, G.race.spec.id));
  const have = b?.m || 0;
  if (S.ghost === 'best' || have > 2 || G.race.quali) return mine;
  const T = G.race.goals || (G.race.goals = targets(G.race.track, G.race.level, G.race.wet, G.race.spec.id));
  return medalGhost(G.race, T[have], have + 1) || mine;
}

// what this round means for the season
function stakes(sea) {
  const L = ranking(sea),
    i = L.findIndex(x => x[0] === 'You'),
    n = x => `${x} point${x === 1 ? '' : 's'}`;
  if (i < 0) return '';
  if (i === 0)
    return L[1] ? (L[0][1] > L[1][1] ? `You lead ${L[1][0]} by ${n(L[0][1] - L[1][1])}` : `Level on points with ${L[1][0]}`) : '';
  const d = L[i - 1][1] - L[i][1];
  return `${ord(i + 1)} in the season, ${d ? `${n(d)} behind` : 'level on points with'} ${L[i - 1][0]}`;
}

// with show, an expert rides the challenge first
export async function start(intro = 0, show = false) {
  if (G.busy) return;
  await fade(async () => {
    const X = G.drill;
    G.champ = S.mode === 'season' && !X;
    await settled(); // the menu may still be changing its picture
    const tr = await world.load(X ? X.track : where(), X ? X.wet || 0 : wx() === 'wet' ? 1 : 0, hour()),
      D = X || (S.mode === 'dare' ? dare() : null),
      free = (G.free = S.mode === 'free' && !D),
      trial = S.mode === 'trial' || free || (!!D && !D.race),
      sea = G.champ ? store.season : null,
      quali = !!(sea && S.quali && !sea.grid),
      solo = trial || quali;
    let T = lineup(store.team || 0, store.num);
    if (!solo) {
      const o = sea?.grid?.order;
      T = [
        T[0],
        ...T.slice(1)
          .map((t, i) => [o ? o.indexOf(t.name) : i * 0.6 + Math.random() * 6, t])
          .sort((a, b) => a[0] - b[0])
          .map(x => x[1]),
      ];
    }
    G.race = new Race(tr, {
      mode: solo ? 'trial' : 'race',
      slot: D ? D.slot : sea?.grid?.slot,
      level: show ? 'club' : S.level,
      laps: D?.laps || S.laps,
      rivals: D?.rivals || (G.champ ? 11 : S.rivals),
      wet: X ? X.wet : wx() === 'wet' ? 1 : 0,
      mixed: wx() === 'mixed' && !solo,
      teams: T,
      aids: { ...(show ? {} : help()), ...D?.aids },
      cls: X ? X.cls : machine(),
      tyre: D ? null : S.tyre,
      table: sea?.pts,
      stock: !!D && !X, // challenges are the same for everyone
      intro: !solo && (sea || D) ? Math.max(intro, 1.2) : intro, // time to read what is at stake before the lights
    });
    G.race.quali = quali;
    G.race.dare = D;
    G.race.stretch = D && !D.race ? new (D.lesson ? Lesson : Stretch)(D, G.race) : null;
    G.show = show && G.race.stretch ? new Show(G.race) : null;
    input.L = input.R = null;
    input.tap = G.show ? () => start() : null;
    G.race.coach = trial && !D && !free ? new Coach(G.race) : null;
    G.race.study = !solo && !D ? new Coach(G.race) : null; // says nothing during a race, only afterwards
    G.tape = new Tape(G.race);
    G.back =
      free || (trial && !D && !quali)
        ? new Rewind(G.race, Infinity, 60)
        : G.race.mode === 'race' && !D
          ? new Rewind(G.race, LEVELS[S.level].back)
          : null;
    world.setRace(G.race);
    const gh = solo && !D && !free ? chase() : null;
    if (solo) world.setGhost(gh);
    ui.innerHTML = '';
    G.mode = 'ride';
    G.paused = false;
    snd.enter();
    input.on = true;
    input.level();
    G.slow = 1;
    G.falls = 0;
    G.causes = {};
    hud.show(true);
    hold(true);
    hud.begin(G.race, input, (trial && !free && !quali) || !!D);
    layout();
    if (gh?.medal) hud.say('', `The ${MEDALS[gh.medal].toLowerCase()} ghost laps in ${fmt(gh.t, 2)}`, 4);
    if (G.show) hud.say(S.lean || S.pitch ? 'Watch the phone' : 'Watch the thumbs', 'Tap the screen when you want to try', 4);
    else if (D) hud.say(D.name, D.about, G.race.lightAt ? G.race.lightAt - 0.3 : 3.2);
    if (sea && !quali && !G.race.gamble)
      hud.say(`Round ${sea.round + 1} of ${sea.cal.length}`, stakes(sea), G.race.lightAt - 0.3);
    if (S.pitch && S.crashHint && !G.show && !store.seen.pitch) {
      store.seen.pitch = 1;
      hud.say('Tip the phone away for gas', 'Towards you to brake', 4, true);
    }
    if (quali) hud.say('Qualifying', 'One flying lap sets your place on the grid', 4.5);
    world.compile();
    G.hold = G.race.gamble;
    if (G.hold) gamble();
  });
}

// one corner, over and over, from a run-up to just past the exit
export function drill(track, s, wet, cls) {
  const at = c => track.wrap(s - c.from) < c.len,
    c = turns(track).find(at);
  if (!c) return;
  G.drill = {
    id: `drill-${track.id}-${c.a}-${cls}${wet ? '-wet' : ''}`,
    name: c.name,
    about: 'The same corner until you have it. The clock runs from the braking zone to the exit',
    track: track.id,
    from: c.from - c.run, // room for the braking
    to: c.from + c.len,
    wet: wet ? 1 : 0,
    cls,
  };
  ui.innerHTML = '';
  start();
}

// straight to a lesson, from the results of a race that asked for it
export function lesson(id) {
  G.drill = SCHOOL.find(x => x.id === id);
  ui.innerHTML = '';
  start();
}

export function pause(p) {
  if (G.mode !== 'ride' || (p && (G.paused || ui.firstChild))) return;
  const was = G.paused;
  G.paused = p;
  input.on = !p;
  if (p) {
    input.L = input.R = null;
    snd.pause(true);
    const r = G.race,
      me = r.me,
      lap = Math.max(1, me.lap),
      lapInfo = r.mode === 'race' ? `${Math.min(lap, r.laps)}/${r.laps}` : r.stretch ? r.dare?.name || '' : `Lap ${lap}`,
      posInfo = r.mode === 'race' ? `${me.pos}/${r.order.length}` : '',
      clk = me.lap < 1 ? '0:00.00' : fmt(r.t - me.lapStart, 2),
      laps = r.coach && rivals(r, r.lastLap),
      hasReplay = G.tape?.length > 3,
      hasShow = !!r.stretch && !G.show,
      hasRewind = !!G.back?.ready;
    const v = el(
      `<div class="veil"><div class="sheet pause bt-pause">
        <div class="phead">
          <div class="ptitle"><i class="slash"></i><h2>Paused</h2><span class="psub">${r.track.name}${lapInfo ? ` · ${lapInfo}` : ''}</span></div>
          <div class="pstat num">${posInfo ? `<b>${posInfo}</b>` : ''}<span class="pclk">${clk}</span></div>
        </div>
        <div class="pgrid">
          <div class="pleft">
            <div class="qrows"></div>
            <div class="putils">
              <button class="btn util" data-a="quit">${sign('door')}<span>Quit</span></button>
              <button class="btn util" data-a="study"${laps ? '' : ' hidden'}>${sign('study')}<span>Study lap</span></button>
              <button class="btn util" data-a="settings">${sign('sliders')}<span>Settings</span></button>
              <button class="btn util" data-a="replay"${hasReplay ? '' : ' hidden'}>${sign('film')}<span>Replay</span></button>
            </div>
          </div>
          <div class="pright">
            <button class="btn pact" data-a="rewind"${hasRewind ? '' : ' hidden'}>${sign('back')}<span>Rewind</span>${G.back && !G.free ? `<small class="num">${G.back.left} left</small>` : ''}</button>
            <button class="btn pact" data-a="restart">${sign(r.quali ? 'skip' : 'again')}<span>${r.quali ? 'Skip to race' : 'Restart'}</span></button>
            <button class="btn pact" data-a="show"${hasShow ? '' : ' hidden'}>${sign('eye')}<span>Show me how</span></button>
            <button class="btn pact" data-a="level"${S.pitch ? '' : ' hidden'}>${sign('flat')}<span>Level tilt</span></button>
            <button class="btn hot resume-btn" data-a="resume"><span><b>Resume</b><small>Back to race</small></span><i class="rplay">${sign('play')}</i></button>
          </div>
        </div>
      </div></div>`,
    );
    const qr = v.querySelector('.qrows'),
      qrow = (label, ctrl) => {
        const d = el(`<div class="qrow"><span>${label}</span></div>`);
        d.append(ctrl);
        qr.append(d);
      };
    qrow(
      'Racing line',
      seg(
        'line',
        [
          ['off', 'Off'],
          ['brake', 'Braking'],
          ['on', 'Full'],
        ],
        () => {
          if (G.race) G.race.line = S.line === 'on' ? 2 : S.line === 'brake' ? 1 : 0;
        },
      ),
    );
    qrow(
      'Colour grade',
      seg(
        'grade',
        [
          ['broadcast', 'Broadcast'],
          ['film', 'Kodachrome'],
          ['auto', 'By hour'],
        ],
        () => world.setGrade(S.grade),
      ),
    );
    qrow(
      'Camera',
      seg(
        'cam',
        CAMS.map((c, i) => [i, c]),
        () => (world.snap = true),
      ),
    );
    const volWrap = el(`<div class="rng"><input type="range" min="0" max="1" step=".02" value="${S.vol}"><em class="num">${Math.round(S.vol * 100)}%</em></div>`);
    volWrap.firstChild.oninput = e => {
      S.vol = +e.target.value;
      volWrap.lastChild.textContent = `${Math.round(S.vol * 100)}%`;
      snd.setVolume(S.vol);
      save();
    };
    qrow('Volume', volWrap);
    const act = k => v.querySelector(`[data-a="${k}"]`);
    act('resume').onclick = () => {
      guard();
      immersive();
      pause(false);
    };
    act('restart').onclick = () => {
      ui.innerHTML = '';
      if (r.quali) store.season.grid = { slot: null };
      start();
    };
    act('rewind').onclick = () => {
      pause(false);
      rewind();
    };
    act('replay').onclick = () => replay();
    act('study').onclick = () =>
      laps && compare(r.track, laps.mine, laps.out, s => drill(r.track, s, r.wet > 0.5, r.spec.id));
    act('show').onclick = () => {
      ui.innerHTML = '';
      start(0, true);
    };
    act('level').onclick = () => {
      guard();
      immersive();
      input.level();
      pause(false);
    };
    act('settings').onclick = () => settings();
    act('quit').onclick = () => fade(menu);
    ui.innerHTML = '';
    ui.append(v);
  } else {
    ui.innerHTML = '';
    snd.pause(false);
    G.last = 0;
    if (was && G.race?.phase === 'go' && !G.race.me.crashed && G.race.me.b.vx > 8) G.slow = Math.min(G.slow, 0.35);
  }
}

// changing weather: slicks or wets, before the lights
function gamble() {
  const at = G.race.forecast(),
    n = G.race.laps < 2 ? ' during the race' : at < 2 ? ' on the first lap' : ` around lap ${at} of ${G.race.laps}`,
    v = el(
      `<div class="veil"><div class="sheet gum"><h2>Slicks or wets?</h2><p>${G.race.toRain ? `The track is dry. Rain is likely${n}.` : `The track is wet. The rain should stop${n}.`}</p><div class="two"><button class="btn" data-t="slick"><b>Slicks</b><small>Best in the dry, poor in the rain</small></button><button class="btn" data-t="rain"><b>Wets</b><small>Made for rain, a little slower in the dry</small></button></div></div></div>`,
    );
  input.on = false;
  for (const b of v.querySelectorAll('.btn'))
    b.onclick = () => {
      G.race.shoe(G.race.me, b.dataset.t);
      v.remove();
      G.hold = false;
      input.on = true;
      guard();
    };
  ui.append(v);
}

// undo a fall: the last seconds run backwards, then the race goes on from there
export function rewind() {
  if (G.mode !== 'ride' || G.paused || !G.back?.start()) return;
  snd.quiet();
  snd.rush();
  buzz(10, 2);
  hud.offer(0);
  hud.say('', '');
  hud.fade.classList.remove('on');
}

export function lapDone({ t, n, clean, rec: tr, again }) {
  if (G.race.stretch) return;
  if (G.free) {
    // a free ride keeps nothing, so it says only how long the lap took
    hud.say(fmt(t, 3), '', 2.4, true);
    return;
  }
  if (G.race.mode === 'trial' && tr?.a.length > 50) G.race.lastLap = { a: tr.a, t };
  store.km = (store.km || 0) + G.race.track.len / 1000;
  const chased = G.race.mode === 'trial' && clean && store.best[G.race.key()]?.t > t;
  const k = G.race.key(),
    b = store.best[k],
    ok = G.race.mode === 'race' || clean,
    rec = ok && !again && (!b || t < b.t);
  const T = G.race.goals || (G.race.goals = targets(G.race.track, G.race.level, G.race.wet, G.race.spec.id)),
    md = ok && !again && !G.race.mixed ? medalFor(T, t) : 0,
    up = md > (b?.m || 0);
  if (rec) {
    store.best[k] = { t, sect: [...G.race.me.sect], m: Math.max(md, b?.m || 0) };
    save();
    if (G.race.mode === 'trial' && tr?.a.length > 50) {
      const g = { a: tr.a, t };
      saveGhost(ghostKey(G.race.track.id, G.race.level, G.race.wet, G.race.spec.id), g);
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
    true,
  );
  if (rec) buzz([14, 28, 18], 2);
  {
    const got = check({ race: G.race, me: G.race.me, ghost: chased, tracks: TRACKS });
    save();
    if (got.length) setTimeout(() => G.mode === 'ride' && hud.flag(got[0], 1), 700);
  }
  if (G.race.study) {
    const tip = G.race.study.lap(t),
      top = G.race.study.top;
    if (tip && (n > 1 || G.race.laps < 2) && !(top?.loss > tip.loss)) G.race.study.top = tip;
  }
  if (G.race.coach) {
    const tip = G.race.coach.lap(t);
    if (tip && S.crashHint)
      setTimeout(
        () =>
          G.mode === 'ride' &&
          S.crashHint &&
          G.race.coach?.tip === tip &&
          hud.say('', `Most time to gain: ${cornerAt(G.race.track, tip.s) || 'the marked corner'}`, 2.6, true),
        3700,
      );
  }
  if (G.race.quali) {
    const R = G.race,
      c = paceOf(G.race.level);
    if (clean) store.skill[G.race.level] = c + (paceFor(G.race, t) - c) * 0.4;
    save();
    setTimeout(() => G.race === R && gridSheet(t), 1900);
  }
  if (G.race.mode === 'race' && n === G.race.laps - 1)
    setTimeout(() => G.mode === 'ride' && hud.say('Last lap', '', 2.2, true), 2600);
  if (G.race.mode === 'race' && !G.race.mixed) {
    const p = paceFor(G.race, t),
      s = paceOf(G.race.level);
    store.skill[G.race.level] = s + (p - s) * 0.35;
    G.race.skill += (fieldPace(G.race.level, p) - G.race.skill) * 0.22;
    save();
  }
}
