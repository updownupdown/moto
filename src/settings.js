// The settings, in five parts.
import { G, S, world, snd, hud, input, layout } from './game.js';
import { CAMS } from './world.js';
import { LEVELS } from './bike.js';
import { save } from './store.js';
import { el, seg, line, page } from './ui.js';
import { askTilt, previewBuzz } from './input.js';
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
// Human-readable summary of active riding assists, reflecting custom overrides from Settings -> Riding help
export function assistsSummary(level = S.level) {
  const custom = [];
  if (S.aRoad !== 'auto') custom.push(`Road nudge ${S.aRoad}`);
  if (S.aBrake !== 'auto') custom.push(`Braking ${S.aBrake}`);
  if (S.aSteer !== 'auto') custom.push(`Steering ${S.aSteer}`);
  if (S.aSlide !== 'auto') custom.push(`Slide help ${S.aSlide}`);
  if (S.aTc !== 'auto') custom.push(`TC ${S.aTc}`);
  const base = LEVELS[level]?.blurb || '';
  return custom.length ? { custom: true, text: `${custom.join(' · ')} (${LEVELS[level]?.name || level} base)` } : { custom: false, text: base };
}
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
const range = (k, a, b, on, step = 0.05, fmtVal = null) => {
  const wrap = el('<div class="rng"></div>'),
    r = el(`<input type="range" min="${a}" max="${b}" step="${step}" value="${S[k]}">`),
    val = fmtVal ? el(`<em class="num">${fmtVal(S[k])}</em>`) : null;
  r.oninput = () => {
    S[k] = +r.value;
    if (val) val.textContent = fmtVal(S[k]);
    save();
    on && on();
  };
  wrap.append(r);
  if (val) wrap.append(val);
  return wrap;
};

function controls(g) {
  const syncRails = () => {
    const isRails = S.ctrlStyle === 'rails';
    spanRow.classList.toggle('dim', !isRails);
    spanRow.querySelector('input').disabled = !isRails;
    startRow.classList.toggle('dim', isRails);
    hud.syncStyle?.(input);
    layout();
  };
  line(
    g,
    'arcs',
    'Touch controls',
    seg(
      'ctrlStyle',
      [
        ['rails', 'Rails'],
        ['classic', 'Classic'],
      ],
      syncRails,
    ),
    'Slotted rounded rails with clear edges and grip limit, or floating circles',
  );
  const spanRow = line(
    g,
    'reach',
    'Rail span',
    range('railSpan', 0.75, 1.35, () => {
      hud.syncStyle?.(input);
      layout();
    }, 0.05, v => `${Math.round(v * 100)}%`),
    'Adjust steering rail width and gas/brake rail height for your thumb',
  );
  line(
    g,
    'aim',
    'Center deadzone',
    range('deadzone', 0, 0.15, () => hud.syncStyle?.(input), 0.01, v => (v < 0.005 ? 'Off' : `${Math.round(v * 100)}%`)),
    'Neutral band in the middle for straight-line stability and coasting',
  );
  line(
    g,
    'buzz',
    'Control haptic ticks',
    seg('hapticTick', SWITCH),
    'Subtle tick when centering steering or throttle/brake, and at full lock',
  );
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
  const far = line(g, 'sliders', 'Tilt sensitivity', range('tsens', 0.5, 1.8, null, 0.05, v => `${Math.round(v * 100)}%`), 'For steering and for gas');
  if (!(S.lean || S.pitch)) {
    far.classList.add('dim'); // it keeps its place, so nothing moves when tilt goes on
    far.querySelector('input').disabled = true;
  }
  line(g, 'thumb', 'Steering sensitivity', range('sens', 0.6, 1.6, layout, 0.05, v => `${Math.round(v * 100)}%`), 'For the thumb: more means a shorter slide');
  line(g, 'pedals', 'Gas sensitivity', range('gsens', 0.6, 3, layout, 0.05, v => `${Math.round(v * 100)}%`), 'For the thumb, and for braking too');
  const startRow = line(
    g,
    'aim',
    'Classic gas starts',
    seg('slider', [
      [false, 'Anywhere'],
      [true, 'Fixed slider'],
    ]),
    'In Classic mode: wherever the thumb lands, or fixed near the corner',
  );
  const HIGH = [
    ['low', 'Low'],
    ['mid', 'Middle'],
    ['high', 'High'],
  ];
  line(g, 'reach', 'Thumb height', seg('reach', HIGH, layout), 'How far above the corner the controls sit');
  const SIDE = [
    [false, 'Left'],
    [true, 'Right'],
  ];
  line(g, 'swap', 'Steering side', seg('swap', SIDE, layout), 'Gas and brake take the other side');
  syncRails();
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
    'eye',
    'Apex look-ahead',
    seg('apexCam', SWITCH),
    'Subtly pans the chase camera toward upcoming corners so you see exits earlier',
  );
  line(
    g,
    'map',
    'Track map',
    seg('map', [
      ['ribbon', 'Ahead'],
      ['full', 'Full circuit'],
    ]),
    'The road ribbon ahead, or the whole circuit flat overhead',
  );
  line(
    g,
    'film',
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
    'Broadcast clarity, subtle 35mm film warmth, or tuned per time of day, night and rain',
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

function phone(g) {
  line(
    g,
    'sound',
    'Volume',
    range('vol', 0, 1, () => snd.setVolume(S.vol), 0.05, v => `${Math.round(v * 100)}%`),
    'Everything you hear',
  );
  const syncVib = () => {
    const off = !S.vib;
    vStr.classList.toggle('dim', off);
    vStr.querySelector('input').disabled = off;
  };
  line(
    g,
    'buzz',
    'Vibration',
    seg('vib', SWITCH, () => {
      syncVib();
      if (S.vib) previewBuzz();
    }),
    'Gear shifts, neutral detents, kerbs and tyre limits',
  );
  const vStr = line(
    g,
    'sliders',
    'Vibration intensity',
    range('vibStrength', 0.1, 1, () => previewBuzz(), 0.1, v => `${Math.round(v * 100)}%`),
    'How strong each shift, detent and tyre pulse feels',
  );
  syncVib();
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

export function settings(tab, done) {
  const { v } = page(
    'Settings',
    [
      ['pedals', 'Controls', controls, 'How you steer, brake and give gas'],
      ['help', 'Riding help', helping, 'By level follows Rookie, Club, Pro or Elite'],
      ['cam', 'View', view, 'What you see while you ride'],
      ['flag', 'Racing', racing, 'Who you chase, and how a season runs'],
      ['phone', 'Phone', phone, 'Volume, vibration, battery and speed'],
    ],
    { tab, done, foot: '<p class="ver"><span></span><b></b><button class="lnk" hidden>Update</button></p>' },
  );
  version(v.querySelector('.ver'));
}
