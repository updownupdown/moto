// The regulars. Every rival has a way of riding that stays the same from race to race, so you can learn who to watch for.
// talent: share of speed, start: seconds on the reaction, rain: share of speed in the wet, wear: how fast tyres go off,
// slips: how often a braking point is missed, late: speed found by the end, sky: how far off a guess at the weather is,
// heart: how long a lost place stings,
// loose: how much gas goes on before the bike is upright, which lets the rear slide
const ways = {
  Ferrano: {
    heart: 1.3,
    loose: 0.35,
    talent: 0.006,
    how: 'dive',
    slips: 1.5,
    line: 'Fast and impatient. Dives late, and sometimes too deep.',
  },
  Ibarrola: { start: -0.09, how: 'guard', talent: 0.001, line: 'The best starter in the field, and hard to pass early on.' },
  Kvist: { heart: 1.2, loose: 0.3, rain: 0.018, talent: -0.002, line: 'Grew up riding in rain, and it shows.' },
  Tanemura: { heart: 0.6, slips: 0.25, wear: 0.9, talent: 0.002, line: 'Smooth and patient. Hardly ever makes a mistake.' },
  Okonjo: { power: 0.008, talent: 0.001, line: 'Has the strongest engine here. Hard to hold on the straights.' },
  Delacroix: { how: 'guard', start: 0.02, talent: -0.001, line: 'Covers the inside of every corner. Try the outside.' },
  Marchetti: { wear: 0.5, talent: -0.002, line: 'Kind to tyres, and strongest on the last laps.' },
  Halloran: {
    heart: 1.5,
    rain: 0.008,
    slips: 2.4,
    loose: 0.9,
    how: 'dive',
    talent: 0.003,
    line: 'Wild in any weather. Stay close and wait for the mistake.',
  },
  Sundaram: { sky: 0.04, slips: 0.7, line: 'Reads the sky better than anyone when tyres are a gamble.' },
  Lindqvist: { heart: 0.7, start: 0.1, late: 0.016, talent: -0.005, line: 'Slow to get going, then quicker every lap.' },
  Reyes: {
    loose: 0.5,
    how: 'dive',
    slips: 1.3,
    talent: -0.004,
    line: 'New to this and in a hurry. Nothing to lose on the brakes.',
  },
  Castellan: { heart: 1.6, how: 'guard', slips: 0.5, talent: 0.003, line: 'Has seen it all, and gives nothing away.' },
};
const plain = {
  talent: 0,
  start: 0,
  rain: 0,
  wear: 1,
  slips: 1,
  late: 0,
  sky: 0.22,
  power: 0,
  how: 'tow',
  loose: 0,
  heart: 1,
  line: '',
};
for (const k in ways) ways[k] = { ...plain, ...ways[k] };
export const way = name => ways[name] || plain;
