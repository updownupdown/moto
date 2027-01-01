// Everything shown when it is over: the grid after qualifying, race results, challenge results and the final standings.
import { cornerAt } from './corners.js';
import { G, ui, S, world, input, snd, hud, fade } from './game.js';
import { POINTS, paceOf, fieldPace, lapAt } from './race.js';
import { LEVELS } from './bike.js';
import { CLASSES } from './classes.js';
import { Pilot } from './pilot.js';
import { buzz } from './input.js';
import { store, save, fmt } from './store.js';
import { SCHOOL, score } from './school.js';
import { DARES, dareKey, dareMedal } from './dares.js';
import { check } from './miles.js';
import { TRACKS, ranking } from './calendar.js';
import { Podium } from './gfx/podium.js';
import { el, ord, MEDALS, medal, tile } from './ui.js';
import { sign } from './icons.js';
import { lineup } from './gfx/teams.js';
import { menu } from './menu.js';
import { start, drill, lesson } from './session.js';
import { replay } from './theatre.js';

// one flying lap done: work out what the others managed and show the grid
export function gridSheet(t) {
  if (!G.race?.quali || G.mode !== 'ride') return;
  const s = store.season;
  t = Math.min(t, s.q ?? Infinity);
  s.q = t;
  G.mode = 'tv';
  input.on = false;
  hud.show(false);
  G.race.auto = new Pilot(G.race.me.b, { profile: G.race.refLap });
  snd.quiet();
  const n = 11,
    sk = fieldPace(G.race.level, paceOf(G.race.level));
  s.qt =
    s.qt ||
    lineup(store.team || 0, store.num)
      .slice(1)
      .map((x, i) => [i + Math.random() * 4, x])
      .sort((a, b) => a[0] - b[0])
      .slice(0, n)
      .map(([, x], i) => [
        x.name,
        lapAt(G.race, Math.max(0.45, sk * (1.022 - (0.044 * i) / Math.max(1, n - 1)) * (1 + (Math.random() - 0.5) * 0.012))),
      ]);
  const L = [...s.qt.map(([name, q]) => ({ name, t: q })), { name: 'You', t, me: 1 }].sort((a, b) => a.t - b.t),
    P = L.findIndex(x => x.me),
    T = lineup(store.team || 0, store.num);
  s.grid = null;
  if (!P) check({ race: G.race, me: G.race.me, pole: 1 });
  const v = el(
      `<div class="veil end"><div class="sheet res two"><div class="big"><b>${ord(P + 1)}</b><span>on the grid at ${G.race.track.name}</span></div><div class="scroll"><table>${L.map((x, i) => `<tr class="${x.me ? 'me' : ''}"><td class="num">${i + 1}</td><td>${tile(T.find(q => q.name === x.name))}${x.name}</td><td class="num">${i ? '+' + (x.t - L[0].t).toFixed(2) : fmt(x.t, 2)}</td></tr>`).join('')}</table></div><div class="acts"><button class="btn">${sign('door')}Menu</button><button class="btn">${sign('again')}Another lap</button><button class="btn hot">${sign('flag')}Race</button></div></div></div>`,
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
  centre(v);
}

// what falls come from, and the lesson that helps
const CAUSE = {
  gas: ['too much gas in a lean', 'school-drive'],
  brake: ['braking in a lean', 'school-trail'],
  lean: ['too much lean', 'school-lean'],
};
export function results() {
  G.mode = 'tv';
  input.on = false;
  hud.show(false);
  const me = G.race.me,
    proj = r =>
      r.done
        ? r.time
        : G.race.t + (G.race.laps * G.race.track.len - r.prog) / Math.max(30, (G.race.track.len / G.race.refTime) * G.race.skill),
    o = [...G.race.order].sort((a, b) => proj(a) - proj(b)),
    P = o.indexOf(me) + 1,
    lead = o[0];
  const st = me.stat;
  let stats = '';
  if (me.pen) stats += `<br>${me.pen} second penalty for track limits`;
  let html = '',
    pts = null;
  o.forEach((r, i) => {
    const T = proj(r),
      T0 = proj(lead);
    html += `<tr class="${r.me ? 'me' : ''}"><td class="num">${i + 1}</td><td>${tile(r.team)}${r.team.name}${G.race.dot(r) ? `<u class="cp ${G.race.dot(r)}"></u>` : ''}</td><td class="num">${i ? '+' + Math.max(0.01, T - T0).toFixed(2) : fmt(T, 2)}</td><td class="num${r.id === G.race.quickId ? ' fl' : ''}">${isFinite(r.best) ? fmt(r.best, 2) : ''}</td>${G.champ ? `<td class="num">+${POINTS[i] || 0}</td>` : ''}</tr>`;
  });
  if (G.race.dare) {
    const d = G.race.dare,
      m = dareMedal(d.goal, P),
      k = dareKey(d, G.race.level),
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
  if (!G.race.dare) for (const r of o) if (!r.me) (store.duel[r.team.name] ||= [0, 0])[o.indexOf(r) > P - 1 ? 0 : 1]++;
  const got = check({
    race: G.race,
    me,
    end: 1,
    P,
    n: o.length,
    margin: o[1] ? proj(o[1]) - proj(o[0]) : 9,
    late: world.hour === 'late',
    dawn: world.hour === 'dawn',
    night: !!world.theme.night,
    tracks: TRACKS,
  });
  if (got.length)
    stats += `<br><em>${got.length > 1 ? 'Milestones' : 'Milestone'}: ${got.slice(0, 2).join(', ')}${got.length > 2 ? ` and ${got.length - 2} more` : ''}</em>`;
  // three wins in a row against a real field: suggest the next level, once
  if (!G.race.dare && o.length > 4) {
    const L = Object.keys(LEVELS),
      up = L[L.indexOf(G.race.level) + 1],
      w = store.streak?.level === G.race.level ? store.streak.n : 0;
    store.streak = { level: G.race.level, n: P === 1 ? w + 1 : 0 };
    save();
    if (up && store.streak.n === 3) stats += `<br><em>Three wins in a row. You look ready for ${LEVELS[up].name}</em>`;
  }
  let learn = null;
  if (G.falls > 2 && !G.race.dare) {
    const L = Object.keys(LEVELS),
      d = L[L.indexOf(G.race.level) - 1],
      [why, n] = Object.entries(G.causes).sort((a, b) => b[1] - a[1])[0] || ['', 0],
      from = n > G.falls / 2 && CAUSE[why];
    // when most falls have one cause, there is a lesson for exactly that
    learn = from?.[1];
    stats += `<br>${G.falls} falls${from ? `, ${n === G.falls ? 'all' : 'most'} from ${from[0]} <button class="lnk">Lesson</button>` : ''}`;
    stats += d ? `<br>${LEVELS[d].name} is more forgiving, and Settings has riding help` : from ? '' : '. Riding school can help';
  }
  // alone at the back is no fun: point to the level where there is someone to race
  else if (!G.race.dare && P === o.length && o.length > 4 && G.race.level !== 'rookie' && proj(me) - proj(o[P - 2]) > 12) {
    const L = Object.keys(LEVELS);
    stats += `<br>The field got away. Riders on ${LEVELS[L[L.indexOf(G.race.level) - 1]].name} are closer to this pace`;
  }
  const top = G.race.study?.top;
  if (top && P > 1 && G.falls < 3) {
    const at = cornerAt(G.race.track, top.s, 10, 10);
    stats += `<br>Most to gain: ${top.text.replace(' here', '').toLowerCase()} ${at ? `at ${at}` : `in turn ${G.race.track.data.corners.findIndex(c => c.s === top.s) + 1}`} <button class="lnk">Practise it</button>`;
  }
  if (got.paint.length) stats += `<br><em>New paint: ${got.paint.join(' and ')}</em>`;
  const curIdx = TRACKS.findIndex(t => t.id === G.race.track.id),
    nextTrack = !G.champ && !G.race.dare && curIdx >= 0 ? TRACKS[(curIdx + 1) % TRACKS.length] : null;
  let next = nextTrack ? 'Next circuit' : 'Race again',
    nextSub = nextTrack ? nextTrack.name : G.race.track.name,
    champBadge = '';
  if (G.champ) {
    const s = store.season,
      earned = POINTS[P - 1] || 0;
    o.forEach((r, i) => {
      s.pts[r.team.name] = (s.pts[r.team.name] || 0) + (POINTS[i] || 0);
      (s.best ||= {})[r.team.name] = (s.best[r.team.name] || 0) + 30 ** -i; // settles a tie: one win outweighs any number of seconds
    });
    s.round++;
    s.grid = null;
    save();
    const L = ranking(s),
      rankIdx = L.findIndex(x => x[0] === 'You');
    if (rankIdx >= 0) champBadge = `<div class="rchamp num"><b>${ord(rankIdx + 1)} · ${L[rankIdx][1]} pts</b>${earned ? ` <em>(+${earned})</em>` : ''}</div>`;
    if (s.round >= s.cal.length) {
      next = 'Final standings';
      nextSub = `${s.cal.length} rounds complete`;
    } else {
      const nt = TRACKS.find(t => t.id === s.cal[s.round]);
      next = 'Next race';
      nextSub = `Round ${s.round + 1} · ${nt ? nt.name : ''}`;
    }
  }
  const mph = S.units === 'mph',
    topSpd = st ? Math.round(st.v * (mph ? 2.23694 : 3.6)) : 0,
    maxLean = st ? Math.round(st.lean * 57.3) : 0,
    isFL = me.id === G.race.quickId,
    hrName = world.theme.night ? 'Night' : world.hour === 'late' ? 'Sunset' : world.hour === 'dawn' ? 'Morning' : world.wet > 0.5 ? 'Rain' : 'Day',
    subLine = `${hrName} · ${LEVELS[G.race.level]?.name || G.race.level} · ${G.race.laps} lap${G.race.laps === 1 ? '' : 's'}`,
    cleanTxt = G.falls === 0 && !me.pen ? 'Clean race · 0 falls' : `${G.falls} fall${G.falls === 1 ? '' : 's'}${me.pen ? ` · +${me.pen}s pen` : ''}`,
    medalTag = P === 1 ? '<i class="rmed gold">GOLD</i>' : P === 2 ? '<i class="rmed silver">SILVER</i>' : P === 3 ? '<i class="rmed bronze">BRONZE</i>' : '';
  const extraHtml = stats.replace(/^<br>/, ''),
    lapsHtml = me.laps?.length
      ? `<div class="rlaps">${me.laps
          .map((t, i) => `<span class="num${Math.abs(t - me.best) < 0.005 ? ' best' : ''}"><i>L${i + 1}</i>${fmt(t, 2)}</span>`)
          .join('')}</div>`
      : '';
  const v = el(
      `<div class="veil end"><div class="sheet res bt-res">
        <div class="rhead">
          <div class="rtitle">
            <div class="rbadge num">${ord(P)}</div>
            <div><h2>${G.race.track.name}</h2><small>${subLine}</small></div>
          </div>
          ${champBadge}
        </div>
        <div class="rbody">
          <div class="scroll rtable"><table>${html}</table></div>
          <div class="rcard">
            <div class="rmetrics">
              <div><small>Best lap</small><b class="num${isFL ? ' fl' : ''}">${fmt(me.best, 2)}</b></div>
              <div><small>Top speed</small><b class="num">${topSpd || '–'}</b></div>
            </div>
            <div class="rchips">
              <div><small>Lean</small><b class="num">${maxLean}°</b></div>
              <div><small>Passes</small><b class="num">${st?.up || 0}</b></div>
              <div><small>Rewinds</small><b class="num">${G.back?.used || 0}</b></div>
            </div>
            ${lapsHtml}
            ${extraHtml ? `<div class="rnotes">${extraHtml}</div>` : ''}
            <div class="rclean"><span>${cleanTxt}</span>${medalTag}</div>
          </div>
        </div>
        <div class="racts">
          <div class="rbtns">
            <button class="btn" data-a="replay">${sign('film')}Replay</button>
            <button class="btn" data-a="retry">${sign('again')}Retry</button>
            <button class="btn" data-a="menu">${sign('door')}Menu</button>
          </div>
          <button class="btn hot rnext" data-a="next"><span><small>${nextSub}</small><b>${next}</b></span><i class="rarr">→</i></button>
        </div>
      </div></div>`,
    ),
    act = k => v.querySelector(`[data-a="${k}"]`);
  act('menu').onclick = () => (G.champ && store.season.round >= store.season.cal.length ? standings() : fade(menu));
  act('replay').onclick = () => replay();
  act('retry').onclick = () => start();
  const lnk = v.querySelector('.lnk'),
    ridden = G.race;
  if (lnk) lnk.onclick = () => (learn ? lesson(learn) : drill(ridden.track, top.s, ridden.wet > 0.5, ridden.spec.id));
  act('next').onclick = () => {
    if (G.champ) return store.season.round >= store.season.cal.length ? standings() : start(1.6);
    if (nextTrack) {
      S.track = nextTrack.id;
      save();
      return start(1.6);
    }
    start();
  };
  const sheet = () => {
    if (!G.race || G.race.me !== me || v.isConnected || (G.mode !== 'tv' && G.mode !== 'podium')) return;
    ui.innerHTML = '';
    ui.append(v);
    centre(v);
  };
  if (P > 3 || o.length < 4) return sheet();
  // top three: a moment on the podium first, a tap moves on
  G.mode = 'podium';
  world.setPodium(new Podium(G.race.track, o.slice(0, 3), G.race));
  const pod = el(
    `<button class="pod"><b>${ord(P)}</b><span>${P === 1 ? 'Winner at' : 'On the podium at'} ${G.race.track.name}</span><small>Tap to continue</small></button>`,
  );
  pod.onclick = sheet;
  ui.innerHTML = '';
  ui.append(pod);
  snd.cheer(P === 1 ? 1 : 0.7);
  setTimeout(sheet, 9000);
}

// your own row in the middle of the table, without moving the sheet around it
function centre(v) {
  const box = v.querySelector('.scroll'),
    row = v.querySelector('tr.me');
  if (row) box.scrollTop = row.offsetTop - (box.clientHeight - row.offsetHeight) / 2;
}

// a stretch is over: time, medal and an instant retry
export function dareDone(k) {
  if (G.show) {
    const R = G.race;
    hud.say('Your turn', '', 1.4);
    return setTimeout(() => G.race === R && G.mode === 'ride' && start(), 1300);
  }
  const st = G.race.stretch,
    d = G.race.dare,
    ok = k === 'done',
    les = d.lesson,
    x = les ? st.x : st.t,
    m = ok ? (les ? st.medal : dareMedal(st.goals, st.t)) : 0,
    key = dareKey(d, G.race.level),
    b = store.dares[key],
    better = (p, q) => (d.more ? p > q : p < q),
    say = v => (les ? score(d, v, S.units === 'mph') : v.toFixed(2)),
    rec = ok && (!b || (les && m > b.m) || (better(x, b.x) && (!les || m >= b.m)));
  if (rec) {
    store.dares[key] = { x, m: Math.max(m, b?.m || 0) };
    save();
  }
  if (ok) {
    check({ race: G.race, me: G.race.me });
    buzz(m ? [14, 28, 18] : 14, 2);
    if (m) snd.cheer(m / 3);
  }
  const R = G.race;
  setTimeout(
    () => {
      if (G.race !== R || G.mode !== 'ride') return;
      G.mode = 'tv';
      input.on = false;
      hud.show(false);
      snd.quiet();
      G.race.auto = G.race.auto || new Pilot(G.race.me.b, { profile: G.race.refLap, pace: 0.8 });
      const nx = m < 3 ? (les ? st.marks : st.goals)[m] : null,
        L = les ? SCHOOL : DARES,
        i = L.indexOf(d),
        u = S.units === 'mph' ? 2.23694 : 3.6,
        z = ok && !les && m < 3 ? st.speeds().map(x => Math.round(x * u)) : null,
        pace = z
          ? `<br>Slowest point ${z[0]}, exit ${z[2]} ${S.units === 'mph' ? 'mph' : 'km/h'}. Gold is about ${z[1]} and ${z[3]}`
          : '';
      const v = el(
          `<div class="veil end"><div class="sheet res"><div class="big"><b>${ok ? say(x) : k === 'wide' ? 'Off track' : 'Down'}</b><span>${d.name}${ok ? `, ${m ? `${medal(m)}${MEDALS[m].toLowerCase()}` : 'no medal yet'}` : ''}<br>${ok ? (nx ? (les ? `${MEDALS[m + 1]} is ${say(nx)}${st.slow ? ', at a better pace' : ''}` : `${MEDALS[m + 1]} is ${nx.toFixed(2)}, ${Math.max(0.01, st.t - nx).toFixed(2)} to find`) : les ? 'You have this one' : `${(st.goals[2] - st.t).toFixed(2)} under gold`) : `Stay between the lines to ${les ? 'finish the lesson' : 'set a time'}`}${pace}${rec && b ? `<br><em>New best${les ? '' : ` by ${(b.x - st.t).toFixed(2)}`}</em>` : ''}</span></div><div class="acts"><button class="btn">${sign('door')}Menu</button><button class="btn">${sign('eye')}Show me how</button><button class="btn">${sign('skip')}${G.drill ? (S.mode === 'trial' ? 'Full lap' : 'Race') : `Next ${les ? 'lesson' : 'challenge'}`}</button><button class="btn hot">${sign('again')}Try again</button></div></div></div>`,
        ),
        q = v.querySelectorAll('.btn');
      q[0].onclick = () => fade(menu);
      q[1].hidden = m > 2;
      q[1].onclick = () => start(0, true);
      q[2].hidden = G.drill && (S.mode === 'season' || S.mode === 'dare');
      q[2].onclick = () => {
        if (G.drill) {
          G.drill = null;
          return start(1.6);
        }
        S.dare = les ? (i + 1 < L.length ? 101 + i : 0) : (i + 1) % L.length;
        save();
        start();
      };
      q[3].onclick = () => start();
      ui.innerHTML = '';
      ui.append(v);
    },
    ok ? 1100 : 1500,
  );
  if (ok) hud.say(say(x), m ? `${medal(m)}${MEDALS[m]}` : '', 1.6);
}

function standings() {
  const L = ranking(store.season),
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
    `<div class="veil"><div class="sheet res two"><div class="big"><b>${P === 1 ? 'Champion' : 'P' + P}</b><span>after ${store.season.cal.length} rounds on the ${now}${next ? `<br>A ${next} team wants you for next season` : ''}</span></div><div class="scroll"><table>${L.map(([n, p], i) => `<tr class="${n === 'You' ? 'me' : ''}"><td>${i + 1}</td><td>${tile(lineup(store.team || 0, store.num).find(t => t.name === n))}${n}</td><td class="num">${p}</td></tr>`).join('')}</table></div><div class="acts"><button class="btn${next ? '' : ' hot'}">Done</button>${next ? `<button class="btn hot">Move up to the ${next}</button>` : ''}</div></div></div>`,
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
