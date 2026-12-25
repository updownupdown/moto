// What every screen shares: the world, the sound, the controls, and the state of the game in G.
import { World, CAMS } from './world.js';
import { Input, buzz } from './input.js';
import { Hud } from './hud.js';
import { Sound } from './audio/audio.js';
import { store, save } from './store.js';
import { $ } from './ui.js';
import { pause, rewind } from './session.js';

export const G = {
  race: null,
  mode: 'orbit', // what is on screen: orbit (menu), ride, tv (results), replay or podium
  tape: null, // the recording of this race
  rep: null, // the replay being watched
  back: null, // the seconds kept for a rewind
  paused: false,
  busy: false, // a screen is changing
  champ: false, // this race counts for the season
  free: false, // a free ride: nothing is kept, and rewinds never run out
  drill: null, // the one corner being practised
  show: null, // a demonstration is being ridden
  hold: false, // the grid waits while tyres are chosen
  slow: 1, // the race eases back to full speed after a rewind
  last: 0, // time of the previous frame
  falls: 0,
  causes: {}, // what the falls came from: gas, brake or lean
};
export const ui = $('#ui'),
  S = store.set;
export const world = new World($('#gl')),
  input = new Input($('#touch')),
  snd = new Sound();
export const hud = new Hud($('#hud'), {
  shift: d => {
    input.shift = d;
    buzz(10);
  },
  pause: () => pause(true),
  back: () => rewind(),
  cam: () => {
    S.cam = (S.cam + 1) % CAMS.length;
    if (G.race?.me) G.race.me.swapped = G.race.t > 1;
    world.snap = true;
    save();
    hud.say('', CAMS[S.cam], 1);
  },
  // the engine's tone, changed while riding, so that one can be heard right after another
  ear: () => {
    const i = (TONES.findIndex(t => t[0] === S.tone) + 1) % TONES.length;
    S.tone = TONES[i][0];
    voices();
    save();
    hud.say('', `Engine sound: ${TONES[i][1]}`, 1.4);
  },
});
snd.vol = S.vol;
export const TONES = [
  ['deep', 'Deep', 0],
  ['mid', 'Balanced', 0.5],
  ['sharp', 'Sharp', 1],
];
// put the chosen sounds to work
export const voices = () => {
  snd.setTone((TONES.find(t => t[0] === S.tone) || TONES[1])[2]);
  snd.rub = { low: 0.5, high: 1.8 }[S.rub] || 1;
  hud.earB.hidden = !S.ears;
};
voices();
hud.q = world;

// The phone's back gesture pauses the ride. The entry has to be added on a tap, or Chrome skips it and leaves the game.
export const guard = () => {
  if (history.state !== 'ride') history.pushState('ride', '');
};
export const awake = async () => {
  try {
    if (!wake || wake.released) wake = await navigator.wakeLock?.request('screen');
  } catch {}
};

export async function immersive(toggle) {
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

// How big the screen is while riding. A bar of the phone that slides in or out for a moment changes that by a few millimetres, and then
// everything at the bottom would jump: so the largest size seen holds until the ride is over or the phone is turned
let box = null,
  later = 0;
export function hold(fresh) {
  const e = hud.el,
    [w, h] = [innerWidth, innerHeight];
  clearTimeout(later);
  if (!fresh && box && box.w === w && h <= box.h && box.h - h < 90) {
    // smaller for good after all: then what is at the bottom has to come up
    if (h < box.h) later = setTimeout(hold, 3000, true);
    return;
  }
  e.style.removeProperty('--sb');
  const css = getComputedStyle(e),
    px = k => parseFloat(css.getPropertyValue(k)) || 0;
  box = { w, h };
  input.h = h;
  input.inset = { l: px('--sl'), r: px('--sr'), b: px('--sb') };
  e.style.height = `${h}px`;
  e.style.setProperty('--sb', `${input.inset.b}px`);
  layout();
}
// the road map stands above the gauge of the thumb on its side
export const layout = () => {
  hud.place(input);
  if (world.map) world.map.floor = input.rest(S.swap ? 1 : 0).y0 - (S.swap ? 122 : 92);
};
export async function fade(fn) {
  G.busy = true;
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
    G.busy = false;
    G.last = 0;
  }
}
export const boot = $('#boot');
