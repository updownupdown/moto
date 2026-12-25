// What to ride: the list of circuits, the season's calendar and forecast, challenges and today's race.
import { store, save } from './store.js';
import { DARES, today } from './dares.js';
import { SCHOOL } from './school.js';
const S = store.set;
export const TRACKS = await (await fetch(new URL('./data/tracks/index.json', import.meta.url))).json();
// a season brings its own weather: a forecast for each round, drawn once
const FIRST = 'mugello,catalunya,spa,portimao,cota,spielberg,istanbul,silverstone,montreal,sepang,interlagos,lusail'.split(','); // the calendar of seasons begun before there was a choice
export const season = () => {
  if (store.season && !store.season.cal) store.season.cal = FIRST;
  if (store.season?.round >= store.season?.cal.length) store.season = null;
  const s = (store.season = store.season || {
    round: 0,
    pts: {},
    level: S.level,
    cls: S.cls,
    cal: TRACKS.map(t => [Math.random(), t.id])
      .sort((a, b) => a[0] - b[0])
      .slice(0, S.rounds)
      .map(x => x[1]),
  });
  if (!s.wx) {
    s.cal = TRACKS.filter(t => s.cal.includes(t.id)).map(t => t.id);
    s.wx = s.cal.map(id => {
      const r = Math.random();
      return r < 0.56
        ? 'dry'
        : r < 0.7
          ? id === 'lusail'
            ? 'dry'
            : ['late', 'dawn', 'night'][(Math.random() * 3) | 0]
          : r < 0.84
            ? 'wet'
            : 'mixed';
    });
    if (!s.wx.some(w => w === 'wet' || w === 'mixed')) s.wx[2] = 'mixed';
    save();
  }
  return s;
};
// the points table, best first. Level on points, the better finishes decide: wins first, then second places, and so on
export const ranking = s => {
  const L = Object.entries(s.pts),
    b = n => s.best?.[n] || 0;
  return L.sort((a, c) => c[1] - a[1] || b(c[0]) - b(a[0]));
};
export const dare = () =>
  S.dare >= 100
    ? SCHOOL[S.dare - 100] || SCHOOL[0]
    : S.dare === DARES.length
      ? today(TRACKS.map(t => t.id))
      : DARES[S.dare] || DARES[0]; // the place after the last one is today's race
// the class of motorcycle: a season keeps the one it began with, and challenges use the 1000 unless they say otherwise
export const machine = () => (S.mode === 'season' ? season().cls || '1000' : S.mode === 'dare' ? dare().cls || '1000' : S.cls);
// the weather for whatever is selected
export const wx = () =>
    S.mode === 'dare'
      ? dare().wet
        ? 'wet'
        : dare().late
          ? 'late'
          : dare().dawn
            ? 'dawn'
            : dare().night
              ? 'night'
              : 'dry'
      : S.mode === 'season'
        ? season().wx[season().round] || 'dry'
        : S.weather,
  SKY = {
    dry: 'a dry day',
    late: 'dry, at sunset',
    dawn: 'dry, on a misty morning',
    night: 'dry, under floodlights',
    wet: 'rain',
    mixed: 'changing weather',
  };
// the time of day that goes with it
export const hour = () => (/late|dawn|night/.test(wx()) ? wx() : 'day');
