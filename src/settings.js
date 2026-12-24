// The settings sheet.
import { G, ui, S, world, snd, hud, input } from './game.js';
import { CAMS } from './world.js';
import { LEVELS } from './bike.js';
import { store, save } from './store.js';
import { el, seg, step } from './ui.js';
import { PAINTS, lineup } from './gfx/teams.js';
import { askTilt } from './input.js';
import { chase } from './session.js';
import { LOOK } from './gfx/looks.js';
import { BUILD, label, newest, update, look } from './version.js';

// riding help chosen by hand wins over the level's own
const pick = (k, on, off) => (S[k] === 'on' ? on : S[k] === 'off' ? off : {});
export const help = () => ({
  ...pick('aRoad', { guard: 0.9 }, { guard: 0 }),
  ...pick('aBrake', { brake: 1, snatch: 0 }, { brake: 0 }),
  ...pick('aSteer', { steer: 0.55 }, { steer: 0 }),
  ...pick(
    'aSlide',
    { corner: 1, kick: 0.15, hold: 0.5, slip: 0.6, save: 1700, cap: 0.97 },
    { corner: 0, kick: 0.85, hold: 1.15, slip: 1.35, save: 900, cap: 1.03 },
  ),
  ...{ high: { tc: 1.7, greed: 0.1 }, low: { tc: 0.6 }, off: { tc: 0, greed: 0 } }[S.aTc],
});
// put a change to work on the bike being ridden
const refit = () => {
  const b = G.race?.me?.b;
  if (b && !G.race.demo) b.setAids({ ...LEVELS[G.race.level], ...help() });
};
let numT = 0;

// this version, and whether it is the latest
async function version(p) {
  const [a, b, go] = p.children;
  a.textContent = label();
  b.textContent = 'Checking';
  const n = await newest();
  p.classList.toggle('old', !!n && n.id !== BUILD.id);
  if (!n) b.textContent = "Can't check while offline";
  else if (n.id === BUILD.id) b.textContent = 'Latest version';
  else {
    b.textContent = `Version ${n.n} is out`;
    // reloading would end a ride, so then it waits for the front page
    if (G.mode !== 'orbit') {
      b.textContent += ', and loads on the front page';
      return look();
    }
    go.hidden = false;
    go.onclick = async () => {
      go.hidden = true;
      b.textContent = 'Updating';
      if ((await update()) === false) {
        b.textContent = "Couldn't update. Try again in a minute";
        go.hidden = false;
      }
    };
  }
}

export function settings() {
  const v = el(
      '<div class="veil"><div class="sheet"><div class="hd"><h2>Settings</h2><p class="ver"><span></span><b></b><button class="lnk" hidden>Update</button></p></div><div class="set"></div><div class="acts"><button class="btn hot">Done</button></div></div></div>',
    ),
    g = v.querySelector('.set'),
    add = (t, n, why) => {
      const l = el(`<label><span>${t}${why ? `<small>${why}</small>` : ''}</span></label>`);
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
  version(v.querySelector('.ver'));
  const three = [
    ['auto', 'By level'],
    ['on', 'On'],
    ['off', 'Off'],
  ];
  g.append(el('<h3>Riding help</h3>'));
  for (const [k, t, why] of [
    ['aRoad', 'Stay on the road', 'A nudge when you are about to run wide'],
    ['aBrake', 'Braking help', 'Slows you for corners you reach too fast'],
    ['aSteer', 'Steering help', 'Leans a little towards the best line'],
    ['aSlide', 'Slide help', 'Slides build slowly, and the bike runs wide before it falls'],
  ])
    add(t, seg(k, three, refit), why);
  add(
    'Traction control',
    seg(
      'aTc',
      [
        ['auto', 'By level'],
        ['high', 'High'],
        ['low', 'Low'],
        ['off', 'Off'],
      ],
      refit,
    ),
    'Holds the gas back when the rear wheel spins',
  );
  g.append(el('<h3>Controls and view</h3>'));
  add(
    'Steering',
    seg(
      'lean',
      [
        [false, 'Thumb'],
        [true, 'Tilt the phone'],
      ],
      () => {
        input.roll = null;
        if (S.lean) askTilt();
      },
    ),
    'Hold the phone level to ride straight, and tip it like the bike to lean',
  );
  add('Sensitivity', range('sens', 0.6, 1.6));
  add(
    'Gas and brake thumb',
    seg(
      'slider',
      [
        [false, 'Anywhere'],
        [true, 'Fixed slider'],
      ],
      () => hud.el.style.setProperty('--ty', `${input.travel.y}px`),
    ),
    'Start from wherever the thumb lands, or from a slider that stays put',
  );
  add(
    'Sound volume',
    range('vol', 0, 1, () => snd.setVolume(S.vol)),
    // says so when the phone couldn't keep up, which is easy to mistake for a bad sound
    snd.gaps
      ? `The phone fell behind ${snd.gaps === 1 ? 'once' : `${snd.gaps} times`} since you opened the game, heard as short gaps`
      : '',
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
    'Gas and brake bars',
    seg(
      'gauge',
      [
        [true, 'On'],
        [false, 'Off'],
      ],
      () => hud.el.classList.toggle('bare', !S.gauge),
    ),
  );
  add(
    'Racing line',
    seg(
      'line',
      [
        ['auto', 'By level'],
        ['on', 'On'],
        ['off', 'Off'],
      ],
      () => {
        if (G.race) G.race.line = S.line === 'auto' ? LEVELS[G.race.level].line : S.line === 'on' ? 2 : 0;
      },
    ),
  );
  add(
    'Speed guide',
    seg(
      'tell',
      [
        ['auto', 'By level'],
        ['on', 'On'],
        ['off', 'Off'],
      ],
      () => {
        if (G.race) G.race.tell = S.tell === 'auto' ? LEVELS[G.race.level].line > 0 : S.tell === 'on';
      },
    ),
    'At the top: the speed for the next corner, and red when it is time to brake',
  );
  add(
    'Your number',
    step(
      () => store.num || PAINTS[store.team || 0].num,
      d => {
        store.num = (((store.num || PAINTS[store.team || 0].num) + d + 98) % 99) + 1;
        clearTimeout(numT);
        numT = setTimeout(() => {
          if (G.mode === 'orbit' && G.race) {
            G.race.riders[0].team = lineup(store.team || 0, store.num)[0];
            world.setRace(G.race);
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
      if (G.mode === 'orbit' && G.race) world.setRace(G.race);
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
        if (G.race?.me) G.race.me.b.manual = x === 'manual';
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
    'Steering side',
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
        if (G.race && G.race.mode === 'trial' && !G.race.demo) world.setGhost(chase());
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
  if (LOOK !== 'dust')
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
        () => {
          store.lite = false; // choosing again gives every touch another chance
          world.resize();
        },
      ),
    );
  add(
    'Look',
    seg(
      'look',
      [
        ['dust', 'Golden haze'],
        ['real', 'Full detail'],
        ['print', 'Poster'],
        ['dark', 'After dark'],
      ],
      () => {
        // the front page loads the game again in the new look; a ride keeps the one it started with
        if (G.mode === 'orbit' && S.look !== LOOK) setTimeout(() => location.reload(), 250);
      },
    ),
    G.mode === 'orbit'
      ? 'Golden haze is the standard. Full detail asks several times more of the phone'
      : 'Changes on the front page',
  );
  add(
    'Pictures a second',
    seg('fpsCap', [
      [45, '45'],
      [60, '60'],
      [0, 'All it can'],
    ]),
    'Fewer keeps the phone cooler and the battery fuller',
  );
  add(
    'Performance numbers',
    seg('fps', [
      [false, 'Hide'],
      [true, 'Show'],
    ]),
    'Shown while you ride, to compare settings on this phone',
  );
  v.querySelector('.btn').onclick = () => v.remove();
  ui.append(v);
}
