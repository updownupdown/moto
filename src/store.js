// Settings, records and season progress, kept on the device.
const KEY = 'moto.v1',
  def = {
    set: {
      level: 'rookie',
      mode: 'race',
      track: 'mugello',
      laps: 3,
      rounds: 8,
      rivals: 11,
      sens: 1,
      vol: 0.9,
      vib: true,
      swap: false,
      cam: 0,
      line: 'auto',
      gfx: 'auto',
      units: 'kmh',
      weather: 'dry',
      gears: 'auto',
      fps: false,
      aBrake: 'auto',
      aSteer: 'auto',
      quali: true,
      engine: 0,
      ghost: 'medal',
      tilt: 1,
      dare: 0,
    },
    best: {},
    skill: {},
    season: null,
    days: null,
    seen: {},
    team: 0,
    miles: {},
    tag: '',
    km: 0,
    dares: {},
  };
let d;
try {
  const r = JSON.parse(localStorage.getItem(KEY) || '{}');
  d = { ...structuredClone(def), ...r, set: { ...def.set, ...(r.set || {}) } };
} catch {
  d = structuredClone(def);
}
export const store = d;
let t = 0;
export const save = () => {
  clearTimeout(t);
  t = setTimeout(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(d));
    } catch {}
  }, 120);
};
export const ghostKey = (track, level, wet) => `moto.ghost.${track}.${level}${wet ? '.wet' : ''}`;
export const saveGhost = (k, g) => {
  try {
    localStorage.setItem(k, JSON.stringify(g));
  } catch {}
};
export const loadGhost = k => {
  try {
    return JSON.parse(localStorage.getItem(k));
  } catch {
    return null;
  }
};
export const fmt = (s, dec = 3) => {
  if (s == null || !isFinite(s)) return '–:––.–––';
  if (!dec) s = Math.floor(s);
  const m = Math.floor(s / 60),
    r = s - m * 60;
  return `${m}:${r.toFixed(dec).padStart(dec ? dec + 3 : 2, '0')}`;
};
export const gap = s => (s >= 0 ? '+' : '−') + Math.abs(s).toFixed(2);
