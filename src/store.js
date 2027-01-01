// Settings, records and season progress, kept on the device.
const KEY = 'moto.v1',
  def = {
    set: {
      level: 'club',
      mode: 'race',
      track: 'mugello',
      laps: 3,
      rounds: 8,
      rivals: 11,
      tyre: 'medium',
      sens: 1, // steering with a thumb
      gsens: 1, // gas and brake with a thumb
      vol: 0.9,
      envVol: 1, // 0..1.5 balance for tyres, brakes, kerbs and wind vs engine
      vib: true,
      vibStrength: 0.6, // 0.1..1 vibration intensity multiplier
      swap: false,
      cam: 0,
      apexCam: 'on', // chase-camera look-ahead toward upcoming corners: 'off', 'partial', or 'on'
      crashHint: true, // show riding and crash tips during rides
      line: 'brake', // 'off', 'brake' (braking zones only), or 'on' (full racing line)
      glow: 'normal', // how strongly the racing line shows
      units: 'kmh',
      weather: 'dry',
      lit: 'night', // the same choice for a circuit that races under lights
      map: 'ribbon', // 'ribbon' ahead view or 'full' flat overhead circuit
      grade: 'broadcast', // 'broadcast', 'film' (Kodachrome), or 'auto' (by hour/night/rain)
      fps: false,
      fpsCap: 60,
      lean: false, // steer by tilting the phone
      pitch: false, // gas and brake by tipping it away and back
      tsens: 1, // how much either tilt does
      slider: false, // gas and brake on a slider that stays in one place
      ctrlStyle: 'rails', // 'rails' rounded-rectangle precision rails or 'classic' floating circles
      railSpan: 1, // 0.75..1.35 scale for steering rail width and gas/brake rail height
      deadzone: 0.06, // 0..0.15 center deadzone for steering and gas/brake
      steerCurve: 'smooth', // 'linear' (1.0), 'smooth' (1.3), or 'progressive' (1.65)
      hapticTick: true, // subtle haptic tick when crossing neutral, full lock, or grip ceiling
      reach: 'low', // how high above the corner a thumb rests
      gauge: true, // bars that show gas, brake and lean
      aBrake: 'off',
      aSteer: 'off',
      aRoad: 'off',
      aSlide: 'on',
      aTc: 'low',
      earlyRewind: true, // offer rewind anytime buffer is ready in Races & Time Trial
      quali: true,
      engine: 0,
      cls: '1000',
      ghost: 'medal',
      tilt: 1,
      dare: 0,
    },
    best: {},
    skill: {},
    season: null,
    seasons: [], // finished ones, newest last
    days: null,
    seen: {},
    team: 0,
    make: '', // which factory built your bike
    miles: {},
    tag: '',
    km: 0,
    dares: {},
    setup: {}, // changes made to each class of bike in the garage
    duel: {}, // races finished ahead of and behind each rival
  };
let d;
try {
  const r = JSON.parse(localStorage.getItem(KEY) || '{}');
  d = { ...structuredClone(def), ...r, set: { ...def.set, ...(r.set || {}) } };
  if (r.set?.lean && r.set.tsens === undefined) d.set.tsens = d.set.sens;
  // one setting used to serve both thumbs: gas and brake keep the feel they had
  if (r.set?.sens && r.set.gsens === undefined) d.set.gsens = r.set.slider ? 1 : Math.sqrt(r.set.sens);
  // there used to be other looks: a phone that comes from one of them finds its sharpness anew, and what they saved is forgotten
  if (r.set && r.set.look !== 'dust') d.scale = 1;
  // migrate legacy boolean apexCam to 3-way 'off' | 'partial' | 'on'
  if (typeof d.set.apexCam === 'boolean') d.set.apexCam = d.set.apexCam ? 'on' : 'off';
  // decouple assists from Difficulty: migrate any saved 'auto' assists once using prior level
  const lv = d.set.level || 'club';
  if (d.set.aRoad === 'auto') d.set.aRoad = lv === 'rookie' ? 'on' : 'off';
  if (d.set.aBrake === 'auto') d.set.aBrake = lv === 'rookie' ? 'on' : 'off';
  if (d.set.aSteer === 'auto') d.set.aSteer = lv === 'rookie' ? 'on' : 'off';
  if (d.set.aSlide === 'auto') d.set.aSlide = lv === 'rookie' || lv === 'club' ? 'on' : 'off';
  if (d.set.aTc === 'auto') d.set.aTc = lv === 'rookie' ? 'high' : lv === 'elite' ? 'off' : 'low';
  if (d.set.line === 'auto') d.set.line = lv === 'rookie' || lv === 'club' ? 'on' : lv === 'pro' ? 'brake' : 'off';
  for (const k of ['look', 'gfx', 'tell', 'guide', 'touch', 'tone', 'rub', 'ears', 'gears']) delete d.set[k];
  delete d.lite;
  delete d.press;
  delete d.lookV;
} catch {
  d = structuredClone(def);
}
export const store = d;
let t = 0;
// Storage is shared with every other app on this address, so stay small, and give up the oldest ghosts before losing progress.
const put = (k, v) => {
  for (let n = 0; n < 40; n++)
    try {
      localStorage.setItem(k, v);
      return true;
    } catch {
      const old = Object.keys(localStorage).find(x => x.startsWith('moto.ghost.') && x !== k);
      if (!old) return false;
      localStorage.removeItem(old);
    }
  return false;
};
export const save = () => {
  clearTimeout(t);
  t = setTimeout(() => put(KEY, JSON.stringify(d)), 120);
};
// records are kept apart for each level and class; the 1000 came first and has no mark
export const rank = (level, cls) => (cls && cls !== '1000' ? `${level}.${cls}` : level);
export const ghostKey = (track, level, wet, cls) => `moto.ghost.${track}.${rank(level, cls)}${wet ? '.wet' : ''}`;
// A ghost lap is a row of samples [x, z, y, heading, lean, speed, pitch], ten a second. Each number is kept as the step from
// the one before, one character each: a two-minute lap takes about 9 KB instead of 55.
const UNIT = [100, 100, 100, 1000, 100, 10, 100],
  MID = 0x7800;
export const packGhost = g => {
  const at = UNIT.map((u, k) => Math.round(g.a[0][k] * u)),
    head = JSON.stringify({ t: g.t, at });
  let out = '';
  const was = [...at];
  for (const q of g.a)
    for (let k = 0; k < 7; k++) {
      const v = Math.round(q[k] * UNIT[k]);
      const step = Math.max(-20000, Math.min(20000, v - was[k]));
      was[k] += step;
      out += String.fromCharCode(MID + step);
    }
  return `${head}\n${out}`;
};
export const unpackGhost = s => {
  if (s[0] === '{' && !s.includes('\n')) return JSON.parse(s); // saved before ghosts were packed
  const n = s.indexOf('\n'),
    { t, at } = JSON.parse(s.slice(0, n)),
    a = [];
  for (let i = n + 1; i + 6 < s.length; i += 7) a.push(at.map((v, k) => (at[k] += s.charCodeAt(i + k) - MID) / UNIT[k]));
  return { t, a };
};
export const saveGhost = (k, g) => put(k, packGhost(g));
export const loadGhost = k => {
  try {
    const s = localStorage.getItem(k),
      g = s && unpackGhost(s);
    if (g && !s.includes('\n')) saveGhost(k, g);
    return g || null;
  } catch {
    return null;
  }
};
// shrink ghosts from earlier versions once, a moment after starting
setTimeout(() => {
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith('moto.ghost.')) loadGhost(k);
  } catch {}
}, 4000).unref?.();
export const fmt = (s, dec = 3) => {
  if (s == null || !isFinite(s)) return '–:––.–––';
  if (!dec) s = Math.floor(s);
  const m = Math.floor(s / 60),
    r = s - m * 60;
  return `${m}:${r.toFixed(dec).padStart(dec ? dec + 3 : 2, '0')}`;
};
export const gap = s => (s >= 0 ? '+' : '−') + Math.abs(s).toFixed(2);
