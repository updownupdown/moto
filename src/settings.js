// The settings, in five parts.
import { G, S, world, snd, hud, input, layout } from './game.js';
import { CAMS } from './world.js';
import { LEVELS } from './bike.js';
import { save } from './store.js';
import { el, seg, line, page } from './ui.js';
import { askTilt, previewBuzz } from './input.js';
import { chase } from './session.js';
import { BUILD, label, newest, update, look } from './version.js';

// Riding assists are completely independent of AI Difficulty (no 'By level' coupling)
export const help = () => ({
  guard: S.aRoad === 'on' ? 0.9 : 0,
  ...(S.aBrake === 'on' ? { brake: 1, snatch: 0 } : { brake: 0, snatch: 0.45 }),
  steer: S.aSteer === 'on' ? 0.55 : 0,
  ...(S.aSlide === 'on'
    ? { corner: 0.65, kick: 0.25, hold: 0.6, slip: 0.75, save: 1700, cap: 0.98 }
    : { corner: 0.1, kick: 0.85, hold: 1.15, slip: 1.35, save: 900, cap: 1.03 }),
  ...({ high: { tc: 1.7, greed: 0.1 }, low: { tc: 0.75, greed: 0.25 }, off: { tc: 0, greed: 0.42 } }[S.aTc] || {
    tc: 0.75,
    greed: 0.25,
  }),
});
const DIFF_BLURB = {
  rookie: 'Relaxed AI pace · 5 rewinds',
  club: 'Competitive club AI · 3 rewinds',
  pro: 'Fast, aggressive AI · 1 rewind',
  elite: 'Relentless pro AI · no rewinds',
};
// Summary of AI Difficulty + active standalone Assists
export function assistsSummary(level = S.level) {
  const on = [];
  if (S.aRoad === 'on') on.push('Road nudge');
  if (S.aBrake === 'on') on.push('Braking');
  if (S.aSteer === 'on') on.push('Steering');
  if (S.aSlide === 'on') on.push('Slide help');
  if (S.aTc !== 'off') on.push(`TC ${S.aTc}`);
  const diff = DIFF_BLURB[level] || '';
  const aids = on.length ? `Assists: ${on.join(' · ')}` : 'Assists: Off';
  return { custom: false, text: `${diff} — ${aids}` };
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

// Everywhere: less or off on the left, more or on to the right
const ON_OFF = [
    ['off', 'Off'],
    ['on', 'On'],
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
  const prev = el(
    `<div class="ctrl-prev" aria-hidden="true">
      <div class="cp-screen">
        <div class="cp-hud"><i></i><u></u></div>
        <div class="cp-st"><div class="cp-dz"></div><i class="cp-mid"></i><b class="cp-kn"></b><span>Steer</span></div>
        <div class="cp-gb"><div class="cp-gz"></div><div class="cp-bz"></div><div class="cp-dz"></div><i class="cp-mid"></i><b class="cp-kn"></b><span>Gas/Brk</span></div>
        <div class="cp-meta num"></div>
      </div>
    </div>`,
  );
  g.append(prev);
  const cpScr = prev.querySelector('.cp-screen'),
    cpSt = prev.querySelector('.cp-st'),
    cpGb = prev.querySelector('.cp-gb'),
    cpMeta = prev.querySelector('.cp-meta'),
    drawPreview = () => {
      const rails = S.ctrlStyle === 'rails',
        rh = input.railHalf,
        dz = Math.max(0, Math.min(0.18, S.deadzone ?? 0.06)),
        gdz = Math.max(0.02, dz * 1.15),
        rise = { low: 0, mid: 7, high: 14 }[S.reach] || 0;
      cpScr.classList.toggle('classic', !rails);
      cpScr.classList.toggle('swap', !!S.swap);
      cpSt.classList.toggle('tilt', !!S.lean);
      cpGb.classList.toggle('tilt', !!S.pitch);
      cpSt.style.setProperty('--pw', `${Math.round(Math.max(34, Math.min(92, rh.x * 0.8)))}px`);
      cpGb.style.setProperty('--ph', `${Math.round(Math.max(30, Math.min(62, rh.y * 0.58)))}px`);
      cpSt.style.setProperty('--pdz', `${(dz * 100).toFixed(1)}%`);
      cpGb.style.setProperty('--pgdz', `${(gdz * 100).toFixed(1)}%`);
      cpScr.style.setProperty('--py', `${rise}px`);
      cpMeta.textContent = `${rails ? `Rails · ${Math.round((S.railSpan || 1) * 100)}%` : 'Classic'} · ${dz < 0.005 ? 'No deadzone' : `DZ ${Math.round(dz * 100)}%`} · ${S.reach[0].toUpperCase()}${S.reach.slice(1)}`;
    };
  const syncRails = () => {
    const isRails = S.ctrlStyle === 'rails';
    spanRow.classList.toggle('dim', !isRails);
    spanRow.querySelector('input').disabled = !isRails;
    startRow.classList.toggle('dim', isRails);
    hud.syncStyle?.(input);
    layout();
    drawPreview();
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
    'Slotted rails with clear edges, or circles',
  );
  const spanRow = line(
    g,
    'reach',
    'Rail span',
    range('railSpan', 0.75, 1.35, () => {
      hud.syncStyle?.(input);
      layout();
      drawPreview();
    }, 0.05, v => `${Math.round(v * 100)}%`),
    'Size of steering and gas/brake rails',
  );
  line(
    g,
    'aim',
    'Center deadzone',
    range('deadzone', 0, 0.15, () => {
      hud.syncStyle?.(input);
      drawPreview();
    }, 0.01, v => (v < 0.005 ? 'Off' : `${Math.round(v * 100)}%`)),
    'Neutral band in the center',
  );
  line(
    g,
    'bars',
    'Steering curve',
    seg('steerCurve', [
      ['linear', 'Linear'],
      ['smooth', 'Smooth'],
      ['progressive', 'Progressive'],
    ]),
    'Fine control near straight vs quick flicks',
  );
  line(
    g,
    'buzz',
    'Control haptic ticks',
    seg('hapticTick', SWITCH),
    'Subtle tick at center and full lock',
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
      drawPreview();
      if (off) return;
      askTilt();
      const why = far.querySelector('small');
      why.textContent = 'For steering and for gas';
      setTimeout(() => {
        if (input.tilt.lay === null && (S.lean || S.pitch))
          why.textContent = "Phone tilt unavailable; thumbs still work";
      }, 1200);
    };
  line(g, 'tilt', 'Steering', seg('lean', WAY, tilted), 'Hold level to go straight, turn to lean');
  line(
    g,
    'nod',
    'Gas and brake',
    seg('pitch', WAY, () => {
      tilted();
      input.level(1.5);
    }),
    'Tip top away for gas, towards you to brake',
  );
  const far = line(g, 'sliders', 'Tilt sensitivity', range('tsens', 0.5, 1.8, null, 0.05, v => `${Math.round(v * 100)}%`), 'For steering and for gas');
  if (!(S.lean || S.pitch)) {
    far.classList.add('dim'); // it keeps its place, so nothing moves when tilt goes on
    far.querySelector('input').disabled = true;
  }
  const syncSens = () => {
    hud.syncStyle?.(input);
    layout();
    drawPreview();
  };
  line(g, 'thumb', 'Steering sensitivity', range('sens', 0.6, 1.6, syncSens, 0.05, v => `${Math.round(v * 100)}%`), 'Higher means a shorter thumb slide');
  line(g, 'pedals', 'Gas sensitivity', range('gsens', 0.6, 3, syncSens, 0.05, v => `${Math.round(v * 100)}%`), 'For gas and brake thumb slides');
  const startRow = line(
    g,
    'aim',
    'Classic gas starts',
    seg('slider', [
      [false, 'Anywhere'],
      [true, 'Fixed slider'],
    ]),
    'Classic mode: where thumb lands, or fixed',
  );
  const HIGH = [
    ['low', 'Low'],
    ['mid', 'Middle'],
    ['high', 'High'],
  ];
  line(
    g,
    'reach',
    'Thumb height',
    seg('reach', HIGH, () => {
      layout();
      drawPreview();
    }),
    'How high above the bottom controls sit',
  );
  const SIDE = [
    [false, 'Left'],
    [true, 'Right'],
  ];
  line(
    g,
    'swap',
    'Steering side',
    seg('swap', SIDE, () => {
      layout();
      drawPreview();
    }),
    'Gas and brake take the other side',
  );
  syncRails();
}

function helping(g) {
  for (const [i, k, t, why] of [
    ['road', 'aRoad', 'Stay on the road', 'A nudge when you are about to run wide'],
    ['brake', 'aBrake', 'Braking help', 'Slows you for corners you reach too fast'],
    ['bars', 'aSteer', 'Steering help', 'Leans a little towards the best line'],
    ['slide', 'aSlide', 'Slide help', 'The bike runs wide before it falls'],
  ])
    line(g, i, t, seg(k, ON_OFF, refit), why);
  const TC = [
    ['off', 'Off'],
    ['low', 'Low'],
    ['high', 'High'],
  ];
  line(g, 'grip', 'Traction control', seg('aTc', TC, refit), 'Holds the gas back when the rear spins');
}

function view(g) {
  const cams = CAMS.map((c, i) => [i, c]);
  line(
    g,
    'cam',
    'Camera',
    seg('cam', cams, () => (world.snap = true)),
    'Tap camera button to cycle while riding',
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
    seg('apexCam', [
      ['off', 'Off'],
      ['partial', 'Partial'],
      ['on', 'On'],
    ]),
    'Pans chase camera toward upcoming corners',
  );
  line(
    g,
    'map',
    'Track map',
    seg('map', [
      ['ribbon', 'Ahead'],
      ['full', 'Full circuit'],
    ]),
    'Road ahead, or full overhead circuit',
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
    'Broadcast, 35mm film, or tuned by hour',
  );
  line(
    g,
    'line',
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
    'Markers on road that turn red to brake',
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
    'How clearly the line shows',
  );
  const bare = () => hud.el.classList.toggle('bare', !S.gauge);
  line(g, 'arcs', 'Gauges', seg('gauge', SWITCH, bare), 'Bars that show your gas, brake and lean');
  line(g, 'help', 'Riding tips', seg('crashHint', SWITCH), 'Start, save, corner and crash tips');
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
    'flag',
    'AI difficulty',
    seg(
      'level',
      Object.entries(LEVELS).map(([k, l]) => [k, l.name]),
    ),
    'Rival pace, racecraft and rewinds',
  );
  line(
    g,
    'back',
    'Early rewind',
    seg('earlyRewind', SWITCH),
    'Offer rewind anytime before a crash',
  );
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
  line(g, 'watch', 'Season qualifying', seg('quali', SWITCH), 'One flying lap sets your grid spot');
}

function phone(g) {
  line(
    g,
    'sound',
    'Volume',
    range('vol', 0, 1, () => snd.setVolume(S.vol), 0.05, v => `${Math.round(v * 100)}%`),
    'Everything you hear',
  );
  line(
    g,
    'grip',
    'Tyres and wind',
    range('envVol', 0, 1.5, () => snd.setEnvVolume(S.envVol), 0.05, v => `${Math.round(v * 100)}%`),
    'Tyre scrub, brakes, kerbs and wind vs engine',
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
    'Shifts, detents, kerbs and tyre limits',
  );
  const vStr = line(
    g,
    'sliders',
    'Vibration intensity',
    range('vibStrength', 0.1, 1, () => previewBuzz(), 0.1, v => `${Math.round(v * 100)}%`),
    'Strength of shift, detent and tyre pulses',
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
    'Lower keeps the phone cooler',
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
  const bak = el('<div class="bak-btns"><button type="button" class="btn">Export</button><button type="button" class="btn">Import</button><input type="file" accept="application/json,.json" hidden></div>'),
    [expB, impB, fileIn] = bak.children,
    bakRow = line(g, 'year', 'Save backup', bak, 'Export or restore progress and ghosts'),
    bakMsg = bakRow.querySelector('small');
  expB.onclick = () => {
    const data = {};
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k === 'moto.v1' || k?.startsWith('moto.ghost.')) data[k] = localStorage.getItem(k);
    }
    const blob = new Blob([JSON.stringify({ app: 'moto', v: 1, data })], { type: 'application/json' }),
      a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `moto-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    bakMsg.textContent = 'Backup downloaded';
  };
  impB.onclick = () => fileIn.click();
  fileIn.onchange = async () => {
    const f = fileIn.files?.[0];
    fileIn.value = '';
    if (!f) return;
    try {
      const parsed = JSON.parse(await f.text());
      if (parsed?.app !== 'moto' || !parsed.data?.['moto.v1']) throw 0;
      JSON.parse(parsed.data['moto.v1']);
      for (const k of Object.keys(localStorage)) if (k === 'moto.v1' || k.startsWith('moto.ghost.')) localStorage.removeItem(k);
      for (const [k, val] of Object.entries(parsed.data))
        if ((k === 'moto.v1' || k.startsWith('moto.ghost.')) && typeof val === 'string') localStorage.setItem(k, val);
      bakMsg.textContent = 'Restored — reloading…';
      setTimeout(() => location.reload(), 350);
    } catch {
      bakMsg.textContent = 'Not a valid Moto backup file';
    }
  };
}

export function settings(tab, done) {
  const { v } = page(
    'Settings',
    [
      ['pedals', 'Controls', controls, 'How you steer, brake and give gas'],
      ['help', 'Assists', helping, 'Independent of AI difficulty'],
      ['cam', 'View', view, 'What you see while you ride'],
      ['flag', 'Racing', racing, 'AI difficulty, ghosts and seasons'],
      ['phone', 'Phone', phone, 'Volume, vibration, battery and speed'],
    ],
    { tab, done, foot: '<p class="ver"><span></span><b></b><button class="lnk" hidden>Update</button></p>' },
  );
  version(v.querySelector('.ver'));
}
