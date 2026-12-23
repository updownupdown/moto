// Invented teams and riders.
export const TEAMS = [
  { name: 'You', num: 27, main: '#c8161d', second: '#16171b', accent: '#f4f2ec', ink: '#ffffff', suit: '#c8161d', suit2: '#16171b', sponsor: 'NORVANE', sponsor2: 'VANTRO OIL', pattern: 0, helm: '#f4f2ec', ink2: '#c8161d' },
  { name: 'Ferrano', num: 8, main: '#0d3b9e', second: '#f2c21a', accent: '#ffffff', suit: '#0d3b9e', suit2: '#f2c21a', sponsor: 'QUILLON', sponsor2: 'OSTERA FUEL', pattern: 1, helm: '#f2c21a', ink2: '#0d3b9e' },
  { name: 'Ibarrola', num: 61, main: '#f26a1b', second: '#ffffff', accent: '#17181c', suit: '#f26a1b', suit2: '#17181c', sponsor: 'LUMARK', sponsor2: 'ZEPHRA', pattern: 0, helm: '#17181c', ink: '#17181c', ink2: '#f26a1b' },
  { name: 'Kvist', num: 34, main: '#101318', second: '#16b3a6', accent: '#e9f5f3', suit: '#101318', suit2: '#16b3a6', sponsor: 'ZEPHRA', sponsor2: 'KESTRAN', pattern: 2, helm: '#16b3a6' },
  { name: 'Tanemura', num: 45, main: '#f3f3ef', second: '#d11f2d', accent: '#12306b', ink: '#12306b', suit: '#f3f3ef', suit2: '#12306b', suitInk: '#12306b', sponsor: 'HALDREN', sponsor2: 'TORVEX', pattern: 1, helm: '#12306b', ink2: '#fff' },
  { name: 'Okonjo', num: 19, main: '#1c7a3a', second: '#d9e021', accent: '#0c1f12', suit: '#1c7a3a', suit2: '#0c1f12', sponsor: 'BRIOVA', sponsor2: 'NORVANE', pattern: 2, helm: '#d9e021', ink2: '#0c1f12' },
  { name: 'Delacroix', num: 72, main: '#5a2a9c', second: '#ff7ab0', accent: '#ffffff', suit: '#5a2a9c', suit2: '#22123f', sponsor: 'KESTRAN', sponsor2: 'LUMARK', pattern: 0, helm: '#ff7ab0', ink2: '#5a2a9c' },
  { name: 'Marchetti', num: 5, main: '#f2c21a', second: '#17181c', accent: '#c8161d', ink: '#17181c', suit: '#f2c21a', suit2: '#17181c', suitInk: '#17181c', sponsor: 'VANTRO', sponsor2: 'PARALLAX', pattern: 3, helm: '#17181c', ink2: '#f2c21a' },
  { name: 'Halloran', num: 88, main: '#7c8791', second: '#101318', accent: '#e23b2e', suit: '#7c8791', suit2: '#101318', sponsor: 'TORVEX', sponsor2: 'HALDREN', pattern: 2, helm: '#e23b2e' },
  { name: 'Sundaram', num: 13, main: '#0b5f8a', second: '#ff8a1f', accent: '#f4f2ec', suit: '#0b5f8a', suit2: '#ff8a1f', sponsor: 'OSTERA', sponsor2: 'QUILLON', pattern: 1, helm: '#ff8a1f', ink2: '#0b3350' },
  { name: 'Lindqvist', num: 52, main: '#e8edf0', second: '#1aa0d8', accent: '#15324a', ink: '#15324a', suit: '#1aa0d8', suit2: '#e8edf0', sponsor: 'NORVANE', sponsor2: 'BRIOVA', pattern: 3, helm: '#1aa0d8' },
  { name: 'Reyes', num: 23, main: '#8c1230', second: '#e8c66a', accent: '#140a0d', suit: '#8c1230', suit2: '#140a0d', sponsor: 'QUILLON', sponsor2: 'ZEPHRA', pattern: 0, helm: '#e8c66a', ink2: '#8c1230' },
];
// the player's look first, everyone else after
export const lineup = (i, num = TEAMS[i].num) => [{ ...TEAMS[i], name: 'You', num }, ...TEAMS.map((t, k) => { const o = k === 0 ? { ...t, name: 'Castellan' } : { ...t }; if (o.num === num) o.num = TEAMS[i].num; return o; }).filter((_, k) => k !== i)];
