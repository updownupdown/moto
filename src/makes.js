// The five makes. Each is invented, but built like a kind of factory that wins Grands Prix: its engine, its strength and its price.
import { store } from './store.js';
// longer or shorter gears all the way up the box
const long = (s, k) => s.gears.map(g => g * k);
export const MAKES = {
  felsina: {
    name: 'Felsina',
    from: 'Bologna, Italy',
    code: 'IT',
    color: '#e53224',
    engine: 'V4',
    stats: { pwr: 5, agi: 2, brk: 4 },
    what: 'Strongest engine & big wings. Heavier side-to-side.',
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
    code: 'JP',
    color: '#2979ff',
    engine: 'Crossplane 4',
    stats: { pwr: 2, agi: 5, brk: 4 },
    what: 'Turns the sharpest of all. Gives away straight-line speed.',
    voice: 1,
    fit: s => ({ torque: r => s.torque(r) * 0.97, power: s.power * 0.97, gears: long(s, 1.015), flick: s.flick * 1.08 }),
  },
  mattig: {
    name: 'Mattig',
    from: 'Upper Austria',
    code: 'AT',
    color: '#ff7a1a',
    engine: 'Screamer 4',
    stats: { pwr: 4, agi: 3, brk: 5 },
    what: 'Low and planted for late braking. Slower to flick.',
    voice: 2,
    fit: s => ({ h: s.h * 0.97, flick: s.flick * 0.97 }),
  },
  veneta: {
    name: 'Veneta',
    from: 'Veneto, Italy',
    code: 'IT',
    color: '#00c48c',
    engine: 'Big Bang V4',
    stats: { pwr: 5, agi: 4, brk: 3 },
    what: 'Slippery aero, highest top speed. Lifts the front sooner.',
    voice: 5,
    fit: s => ({ cda: s.cda * 0.96, gears: long(s, 0.98), wing: s.wing * 0.85 }),
  },
  akatsuki: {
    name: 'Akatsuki',
    from: 'Tochigi, Japan',
    code: 'JP',
    color: '#f5b82e',
    engine: 'Counter V4',
    stats: { pwr: 4, agi: 4, brk: 4 },
    what: 'Balanced everywhere with no surprises. Ideal all-rounder.',
    voice: 6,
    fit: () => ({}),
  },
};
// yours, or the one whose sound you had picked before there were makes
export const mine = () => (MAKES[store.make] ? store.make : ['felsina', 'hamana', 'mattig'][store.set.engine] || 'felsina');
export const voice = (rider, spec) => spec.voice ?? (MAKES[rider.team?.make] || MAKES.felsina).voice;
