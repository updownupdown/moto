// Quick checks before the site is published: every file is there, every bike can lap every circuit, saved laps survive packing.
import fs from 'fs';
import path from 'path';
const store = new Map();
globalThis.localStorage = {
  getItem: k => store.get(k) ?? null,
  setItem: (k, v) => store.set(k, v),
  removeItem: k => store.delete(k),
};
const root = path.resolve(import.meta.dirname, '..'),
  read = f => fs.readFileSync(path.join(root, f), 'utf8');
let bad = 0;
const ok = (what, pass, more = '') => {
  if (!pass) bad++;
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${what}${more && ` (${more})`}`);
};

// the offline list and the folder must agree
{
  const listed = new Set([...read('sw.js').matchAll(/'((?:src|assets|vendor|icons)\/[^']+)'/g)].map(m => m[1])),
    walk = d =>
      fs
        .readdirSync(path.join(root, d), { withFileTypes: true })
        .flatMap(e => (e.isDirectory() ? walk(`${d}/${e.name}`) : `${d}/${e.name}`)),
    gone = [...listed].filter(f => !fs.existsSync(path.join(root, f))),
    ids = JSON.parse(read('src/data/tracks/index.json')).map(t => t.id),
    sw = read('sw.js'),
    left = walk('src').filter(f => f.endsWith('.js') && !listed.has(f)),
    noTrack = ids.filter(i => !sw.includes(i));
  const html = read('index.html'),
    slow = walk('src').filter(
      f => f.endsWith('.js') && !f.includes('audio/engine') && !html.includes(`modulepreload" href="${f}"`),
    );
  ok('every module is preloaded', !slow.length, slow.join(' '));
  ok('offline files exist', !gone.length, gone.join(' '));
  ok('every module works offline', !left.length, left.join(' '));
  ok('every circuit works offline', !noTrack.length, noTrack.join(' '));
}

const { Track } = await import('../src/track.js'),
  { Bike, LEVELS, STEP } = await import('../src/bike.js'),
  { CLASSES } = await import('../src/classes.js'),
  { Pilot } = await import('../src/pilot.js'),
  { targets } = await import('../src/race.js'),
  { packGhost, unpackGhost } = await import('../src/store.js');

for (const { id } of JSON.parse(read('src/data/tracks/index.json'))) {
  const t = new Track(JSON.parse(read(`src/data/tracks/${id}.json`)));
  const out = [];
  let fine = true,
    last = 0;
  for (const c of Object.keys(CLASSES).reverse()) {
    const b = new Bike(t, { ...LEVELS.club, steer: 0 }, CLASSES[c]),
      p = new Pilot(b, { pace: 0.93 });
    b.reset(0, t.off[0], 50);
    let T = 0;
    while (T < 300 && b.dist < t.len && !b.crashed) {
      const inp = p.control(1 / 60);
      for (let k = 0; k < 8; k++) b.step(STEP, inp);
      b.post(1 / 60);
      T += 1 / 60;
    }
    const medals = targets(t, 'club', 0, c);
    fine &&= !b.crashed && Number.isFinite(b.x) && T < 300 && T > last && medals[0] > medals[1] && medals[1] > medals[2];
    last = T;
    out.push(`${c}: ${b.crashed || T.toFixed(1)}`);
  }
  ok(id, fine, out.join(', '));
}

{
  const a = Array.from({ length: 800 }, (_, i) =>
      [i * 8.13, 900 - i * 3.77, Math.sin(i / 50) * 9, i / 40, Math.sin(i / 9), 60, 0].map(
        (v, k) => Math.round(v * [100, 100, 100, 1000, 100, 10, 100][k]) / [100, 100, 100, 1000, 100, 10, 100][k],
      ),
    ),
    g = unpackGhost(packGhost({ t: 80, a }));
  const off = Math.max(...g.a.flatMap((q, i) => q.map((v, k) => Math.abs(v - a[i][k]))));
  ok('ghost laps survive packing', g.t === 80 && g.a.length === a.length && off < 1e-6);
}
if (bad) {
  console.error(`${bad} failed`);
  process.exit(1);
}
