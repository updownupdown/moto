// The settings, in six parts.
import { G, S, world, snd, hud, input, layout, TONES, voices } from './game.js';
import { CAMS } from './world.js';
import { LEVELS } from './bike.js';
import { save } from './store.js';
import { el, seg, line, page } from './ui.js';
import { askTilt } from './input.js';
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

// Everywhere: less or off on the left, more or on to the right, and what follows the level last
const AUTO = [
    ['off', 'Off'],
    ['on', 'On'],
    ['auto', 'By level'],
  ],
  SWITCH = [
    [false, 'Off'],
    [true, 'On'],
  ];
const range = (k, a, b, on) => {
  const r = el(`<input type="range" min="${a}" max="${b}" step=".05" value="${S[k]}">`);
  r.oninput = () => {
    S[k] = +r.value;
    save();
    on && on();
  };
  return r;
};

function controls(g) {
  // tilt needs the phone to say how it is held, and some don't
  const WAY = [
      [false, 'Thumb'],
      [true, 'Tilt the phone'],
    ],
    tilted = () => {
      const off = !(S.lean || S.pitch);
      far.classList.toggle('dim', off);
      far.querySelector('input').disabled = off;
      input.tilt.forget();
      if (off) return;
      askTilt();
      const why = far.querySelector('small');
      why.textContent = 'For steering and for gas';
      setTimeout(() => {
        if (input.tilt.lay === null && (S.lean || S.pitch))
          why.textContent = "This phone isn't saying how it is held, so the thumbs still work";
      }, 1200);
    };
  line(g, 'tilt', 'Steering', seg('lean', WAY, tilted), 'With tilt, hold the phone level to ride straight and turn it to lean');
  line(
    g,
    'nod',
    'Gas and brake',
    seg('pitch', WAY, () => {
      tilted();
      input.level(1.5);
    }),
    'With tilt, tip the top away for gas and towards you to brake',
  );
  const far = line(g, 'sliders', 'Tilt sensitivity', range('tsens', 0.5, 1.8), 'For steering and for gas');
  if (!(S.lean || S.pitch)) {
    far.classList.add('dim'); // it keeps its place, so nothing moves when tilt goes on
    far.querySelector('input').disabled = true;
  }
  line(g, 'thumb', 'Steering sensitivity', range('sens', 0.6, 1.6), 'For the thumb: more means a shorter slide');
  line(g, 'pedals', 'Gas sensitivity', range('gsens', 0.6, 3), 'For the thumb, and for braking too');
  line(
    g,
    'aim',
    'Gas thumb starts',
    seg('slider', [
      [false, 'Anywhere'],
      [true, 'Fixed slider'],
    ]),
    'Wherever the thumb lands, or always in the same place',
  );
  const HIGH = [
    ['low', 'Low'],
    ['mid', 'Middle'],
    ['high', 'High'],
  ];
  line(g, 'reach', 'Thumb height', seg('reach', HIGH, layout), 'How far above the corner the fixed slider sits');
  const SIDE = [
    [false, 'Left'],
    [true, 'Right'],
  ];
  line(g, 'swap', 'Steering side', seg('swap', SIDE, layout), 'Gas and brake take the other side');
  line(
    g,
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
        hud.gears(x === 'manual');
      },
    ),
    'Manual adds two buttons and a bar for the revs',
  );
}

function helping(g) {
  for (const [i, k, t, why] of [
    ['road', 'aRoad', 'Stay on the road', 'A nudge when you are about to run wide'],
    ['brake', 'aBrake', 'Braking help', 'Slows you for corners you reach too fast'],
    ['bars', 'aSteer', 'Steering help', 'Leans a little towards the best line'],
    ['slide', 'aSlide', 'Slide help', 'The bike runs wide before it falls'],
  ])
    line(g, i, t, seg(k, AUTO, refit), why);
  const TC = [
    ['off', 'Off'],
    ['low', 'Low'],
    ['high', 'High'],
    ['auto', 'By level'],
  ];
  line(g, 'grip', 'Traction control', seg('aTc', TC, refit), 'Holds the gas back when the rear wheel spins');
}

function view(g) {
  const cams = CAMS.map((c, i) => [i, c]);
  line(
    g,
    'cam',
    'Camera',
    seg('cam', cams, () => (world.snap = true)),
    'The camera button changes it while you ride',
  );
  line(
    g,
    'horizon',
    'Horizon tilt',
    seg('tilt', [
      [0, 'Low'],
      [1, 'Normal'],
      [2, 'High'],
    ]),
    'How far the picture leans with the bike',
  );
  line(
    g,
    'line',
    'Racing line',
    seg('line', AUTO, () => {
      if (G.race) G.race.line = S.line === 'auto' ? LEVELS[G.race.level].line : S.line === 'on' ? 2 : 0;
    }),
    'Arrows on the road that turn red where you should brake',
  );
  line(
    g,
    'half',
    'Line strength',
    seg('glow', [
      ['faint', 'Faint'],
      ['normal', 'Normal'],
      ['bright', 'Bright'],
    ]),
    'How clearly the arrows show',
  );
  const bare = () => hud.el.classList.toggle('bare', !S.gauge);
  line(g, 'arcs', 'Gauges', seg('gauge', SWITCH, bare), 'Bars that show your gas, brake and lean');
  line(
    g,
    'speed',
    'Speed in',
    seg('units', [
      ['kmh', 'km/h'],
      ['mph', 'mph'],
    ]),
    'Distances follow',
  );
}

function racing(g) {
  line(
    g,
    'ghost',
    'Time trial ghost',
    seg(
      'ghost',
      [
        ['off', 'Off'],
        ['best', 'My best'],
        ['medal', 'Next medal'],
      ],
      () => {
        if (G.race && G.race.mode === 'trial' && !G.race.demo) world.setGhost(chase());
      },
    ),
    'The rider you chase around the lap',
  );
  line(g, 'watch', 'Season qualifying', seg('quali', SWITCH), 'One flying lap sets your place on the grid');
}

function sound(g) {
  // says so when the phone couldn't keep up, which is easy to mistake for a bad sound
  const late = snd.gaps
    ? `The phone fell behind ${snd.gaps === 1 ? 'once' : `${snd.gaps} times`} since you opened the game, heard as short gaps`
    : '';
  line(
    g,
    'sound',
    'Volume',
    range('vol', 0, 1, () => snd.setVolume(S.vol)),
    late,
  );
  line(g, 'speed', 'Engine', seg('tone', TONES, voices), 'Deep is round, Sharp has more high notes');
  line(
    g,
    'grip',
    'Tyres, brakes, wind',
    seg(
      'rub',
      [
        ['low', 'Quiet'],
        ['mid', 'Normal'],
        ['high', 'Loud'],
      ],
      voices,
    ),
    'And grass, gravel and kerbs, against the engine',
  );
  line(g, 'half', 'Compare while riding', seg('ears', SWITCH, voices), 'A button on screen changes the engine');
}

function phone(g) {
  line(g, 'buzz', 'Vibration', seg('vib', SWITCH), 'Kerbs, slides and the limit of the tyres');
  line(
    g,
    'battery',
    'Pictures a second',
    seg('fpsCap', [
      [45, '45'],
      [60, '60'],
      [0, 'All it can'],
    ]),
    'Fewer keeps the phone cooler and the battery fuller',
  );
  line(
    g,
    'chart',
    'Performance numbers',
    seg('fps', [
      [false, 'Hide'],
      [true, 'Show'],
    ]),
    'Shown while you ride',
  );
}

export function settings() {
  const { v } = page(
    'Settings',
    [
      ['pedals', 'Controls', controls, 'How you steer, brake and give gas'],
      ['help', 'Riding help', helping, 'By level follows Rookie, Club, Pro or Elite'],
      ['cam', 'View', view, 'What you see while you ride'],
      ['flag', 'Racing', racing, 'Who you chase, and how a season runs'],
      ['sound', 'Sound', sound, 'What you hear, and how loud'],
      ['phone', 'Phone', phone, 'Vibration, battery and speed'],
    ],
    { foot: '<p class="ver"><span></span><b></b><button class="lnk" hidden>Update</button></p>' },
  );
  version(v.querySelector('.ver'));
}
