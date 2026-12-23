// The settings sheet.
import { G, ui, S, world, snd, hud } from './game.js';
import { CAMS } from './world.js';
import { LEVELS } from './bike.js';
import { store, save } from './store.js';
import { el, seg, step } from './ui.js';
import { PAINTS, lineup } from './gfx/teams.js';
import { chase } from './session.js';

// riding help chosen by hand wins over the level's own
export const help = () => ({
  ...(S.aBrake === 'auto' ? {} : { brake: S.aBrake === 'on' ? 1 : 0 }),
  ...(S.aSteer === 'auto' ? {} : { steer: S.aSteer === 'on' ? 0.55 : 0 }),
});
let numT = 0;

export function settings() {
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
    'Braking line',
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
          const b = G.race?.me?.b;
          if (b && !G.race.demo) b.setAids({ ...LEVELS[G.race.level], ...help() });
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
    'Frame rate',
    seg('fps', [
      [false, 'Hide'],
      [true, 'Show'],
    ]),
  );
  v.querySelector('.btn').onclick = () => v.remove();
  ui.append(v);
}
