// The five makes. Each is invented, but built like a kind of factory that wins Grands Prix: its engine, its strength and its price.
import { store } from './store.js';
// longer or shorter gears all the way up the box
const long = (s, k) => s.gears.map(g => g * k);
export const MAKES = {
  felsina: {
    name: 'Felsina',
    from: 'Bologna, Italy',
    engine: 'V4',
    what: 'The strongest engine and big wings. Asks for effort when you change direction.',
    voice: 0,
    fit: s => ({
      torque: r => s.torque(r) * 1.03,
      power: s.power * 1.03,
      gears: long(s, 0.99),
      wing: s.wing * 1.12,
      flick: s.flick * 0.94,
    }),
  },
  hamana: {
    name: 'Hamana',
    from: 'Shizuoka, Japan',
    engine: 'Crossplane four',
    what: 'Turns the most easily of all. Gives away speed on the straights.',
    voice: 1,
    fit: s => ({ torque: r => s.torque(r) * 0.97, power: s.power * 0.97, gears: long(s, 1.015), flick: s.flick * 1.08 }),
  },
  mattig: {
    name: 'Mattig',
    from: 'Upper Austria',
    engine: 'Screamer four',
    what: 'Low and long, so it brakes the latest. Slower from side to side.',
    voice: 2,
    fit: s => ({ h: s.h * 0.97, flick: s.flick * 0.97 }),
  },
  veneta: {
    name: 'Veneta',
    from: 'Veneto, Italy',
    engine: 'Big bang V4',
    what: 'Slim and slippery, the fastest at the end of a straight. Lifts its front wheel sooner.',
    voice: 5,
    fit: s => ({ cda: s.cda * 0.96, gears: long(s, 0.98), wing: s.wing * 0.85 }),
  },
  akatsuki: {
    name: 'Akatsuki',
    from: 'Tochigi, Japan',
    engine: 'Counter V4',
    what: 'No weakness and no single strength. The one to learn on.',
    voice: 6,
    fit: () => ({}),
  },
};
// yours, or the one whose sound you had picked before there were makes
export const mine = () => (MAKES[store.make] ? store.make : ['felsina', 'hamana', 'mattig'][store.set.engine] || 'felsina');
export const voice = (rider, spec) => spec.voice ?? (MAKES[rider.team?.make] || MAKES.felsina).voice;
