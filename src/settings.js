// The settings sheet.
import { G, ui, S, world, snd, hud, input, layout } from './game.js';
import { CAMS } from './world.js';
import { LEVELS } from './bike.js';
import { store, save } from './store.js';
import { el, seg, step } from './ui.js';
import { PAINTS, lineup } from './gfx/teams.js';
import { askTilt } from './input.js';
import { sign } from './icons.js';
import { readout } from './touch.js';
import { chase } from './session.js';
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
      '<div class="veil wide"><div class="sheet full"><div class="hd"><h2>Settings</h2><p class="ver"><span></span><b></b><button class="lnk" hidden>Update</button></p><button class="btn hot">Done</button></div><div class="set"></div></div></div>',
    ),
    g = v.querySelector('.set'),
    add = (i, t, n, why) => {
      const l = el(`<label>${sign(i)}<span>${t}${why ? `<small>${why}</small>` : ''}</span></label>`);
      l.append(n);
      g.append(l);
      return l;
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
  for (const [i, k, t, why] of [
    ['road', 'aRoad', 'Stay on the road', 'A nudge when you are about to run wide'],
    ['brake', 'aBrake', 'Braking help', 'Slows you for corners you reach too fast'],
    ['bars', 'aSteer', 'Steering help', 'Leans a little towards the best line'],
    ['slide', 'aSlide', 'Slide help', 'Slides build slowly, and the bike runs wide before it falls'],
  ])
    add(i, t, seg(k, three, refit), why);
  add(
    'grip',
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
  g.append(el('<h3>Controls</h3>'));
  // tilt needs the phone to say how it is held, and some don't
  const tilts = [],
    tilted = () => {
      for (const l of tilts) l.hidden = !(S.lean || S.pitch);
      input.roll = input.lay = null;
      if (!S.lean && !S.pitch) return;
      askTilt();
      const why = tilts[0].querySelector('small');
      why.textContent = 'How much a tilt does, for steering and for gas';
      setTimeout(() => {
        if (input.lay === null && (S.lean || S.pitch))
          why.textContent = "This phone isn't saying how it is held, so the thumbs still work";
      }, 1200);
    };
  add(
    'tilt',
    'Steering',
    seg(
      'lean',
      [
        [false, 'Thumb'],
        [true, 'Tilt the phone'],
      ],
      tilted,
    ),
    'With tilt, hold the phone level to ride straight, and turn it like the bike to lean',
  );
  add(
    'nod',
    'Gas and brake',
    seg(
      'pitch',
      [
        [false, 'Thumb'],
        [true, 'Tilt the phone'],
      ],
      () => {
        tilted();
        input.level(1.5);
      },
    ),
    'With tilt, tip the top away for gas and towards you to brake. How you hold it before the start is the middle',
  );
  tilts.push(add('sliders', 'Tilt sensitivity', range('tsens', 0.5, 1.8), 'How much a tilt does, for steering and for gas'));
  tilts[0].hidden = !(S.lean || S.pitch);
  add('thumb', 'Thumb sensitivity', range('sens', 0.6, 1.6));
  add(
    'pedals',
    'Gas thumb starts',
    seg('slider', [
      [false, 'Anywhere'],
      [true, 'Fixed slider'],
    ]),
    'From wherever the thumb lands, or from a slider that stays by the corner',
  );
  {
    const STYLE = {
      even: 'Every part of the slide counts the same',
      soft: 'The first half of the slide gives only a little, for a gentle hand on the gas while leaning',
      trim: 'Slide the thumb out to the side, and moving up or down changes the gas in finer steps',
      press: 'A test: slide as usual, and press harder for up to half more. The thumb readout has to measure your thumb first',
    };
    const l = add(
      'press',
      'Gas thumb style',
      seg(
        'touch',
        [
          ['even', 'Even'],
          ['soft', 'Soft'],
          ['trim', 'Fine trim'],
          ['press', 'Press'],
        ],
        x => {
          l.querySelector('small').textContent = STYLE[x];
          if (x === 'press' && !store.press) readout();
        },
      ),
      STYLE[S.touch],
    );
    const b = el('<button class="btn">Open</button>');
    b.onclick = e => {
      e.preventDefault();
      readout();
    };
    add('chart', 'Thumb readout', b, 'What this phone can tell about how your thumb presses, live');
  }
  add(
    'reach',
    'Thumb height',
    seg(
      'reach',
      [
        ['low', 'Low'],
        ['mid', 'Middle'],
        ['high', 'High'],
      ],
      layout,
    ),
    'How far above the corner the slider and the gas gauge sit',
  );
  add(
    'swap',
    'Steering side',
    seg(
      'swap',
      [
        [false, 'Left'],
        [true, 'Right'],
      ],
      layout,
    ),
  );
  add(
    'gears',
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
  g.append(el('<h3>View</h3>'));
  add(
    'cam',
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
    'horizon',
    'Horizon tilt',
    seg('tilt', [
      [0, 'Low'],
      [1, 'Normal'],
      [2, 'High'],
    ]),
  );
  add(
    'line',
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
    'half',
    'Line strength',
    seg('glow', [
      ['faint', 'Faint'],
      ['normal', 'Normal'],
      ['bright', 'Bright'],
    ]),
    'How clearly the racing line shows. It turns red where you should brake',
  );
  add(
    'arcs',
    'Gauges',
    seg(
      'gauge',
      [
        [true, 'On'],
        [false, 'Off'],
      ],
      () => hud.el.classList.toggle('bare', !S.gauge),
    ),
    'Bars that show your gas, brake and lean',
  );
  add(
    'speed',
    'Speed in',
    seg('units', [
      ['kmh', 'km/h'],
      ['mph', 'mph'],
    ]),
  );
  g.append(el('<h3>Racing</h3>'));
  add(
    'watch',
    'Season qualifying',
    seg('quali', [
      [true, 'On'],
      [false, 'Off'],
    ]),
  );
  add(
    'ghost',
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
    'number',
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
    add('tag', 'Name on your leathers', f);
  }
  g.append(el('<h3>Phone</h3>'));
  add(
    'sound',
    'Sound volume',
    range('vol', 0, 1, () => snd.setVolume(S.vol)),
    // says so when the phone couldn't keep up, which is easy to mistake for a bad sound
    snd.gaps
      ? `The phone fell behind ${snd.gaps === 1 ? 'once' : `${snd.gaps} times`} since you opened the game, heard as short gaps`
      : '',
  );
  add(
    'buzz',
    'Vibration',
    seg('vib', [
      [true, 'On'],
      [false, 'Off'],
    ]),
  );
  add(
    'battery',
    'Pictures a second',
    seg('fpsCap', [
      [45, '45'],
      [60, '60'],
      [0, 'All it can'],
    ]),
    'Fewer keeps the phone cooler and the battery fuller',
  );
  add(
    'number',
    'Performance numbers',
    seg('fps', [
      [false, 'Hide'],
      [true, 'Show'],
    ]),
    'Shown while you ride, to compare settings on this phone',
  );
  const shut = () => {
    document.activeElement?.blur?.(); // a name being typed counts
    v.remove();
  };
  v.querySelector('.btn').onclick = shut;
  // A tap beside the panel closes it too. It has to start and end out there, so a slider dragged past the edge doesn't count
  let out = false;
  v.onpointerdown = e => {
    out = e.target === v;
  };
  v.onclick = e => {
    if (out && e.target === v) shut();
  };
  ui.append(v);
}
