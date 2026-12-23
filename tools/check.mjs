// Quick checks before the site is published: every file is there, every bike can lap every circuit, no bank spills onto a road, saved laps survive packing.
import fs from 'fs';
import { execFileSync } from 'child_process';
import path from 'path';
const store = new Map();
globalThis.localStorage = {
  getItem: k => store.get(k) ?? null,
  setItem: (k, v) => store.set(k, v),
  removeItem: k => store.delete(k),
};
const root = path.resolve(import.meta.dirname, '..'),
  read = f => fs.readFileSync(path.join(root, f), 'utf8');
const walkJs = d =>
  fs
    .readdirSync(path.join(root, d))
    .filter(f => f.endsWith('.js'))
    .map(f => `${d}/${f}`);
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

// shaders are written many statements to a line, where a stray // silently drops the rest
{
  const lost = walkJs('src/gfx').flatMap(f =>
    read(f)
      .split('\n')
      .map((l, i) => [l.match(/(?<!:)\/\/(.*)/)?.[1] || '', `${f}:${i + 1}`])
      .filter(([c]) => /gl_|[;)]\s*(vec[234]|float|mat3|if)\b|=.*;.*=.*;/.test(c))
      .map(([, w]) => w),
  );
  ok('no shader code lost behind a comment', !lost.length, lost.join(' '));
}

const { Track } = await import('../src/track.js'),
  { Bike, LEVELS, STEP } = await import('../src/bike.js'),
  { CLASSES } = await import('../src/classes.js'),
  { Pilot } = await import('../src/pilot.js'),
  { targets } = await import('../src/race.js'),
  { packGhost, unpackGhost } = await import('../src/store.js'),
  { Land, buildLand } = await import('../src/gfx/land.js'),
  { THEMES } = await import('../src/gfx/themes.js');

// how far the banks beyond the barriers rise above the road anywhere on the lap: it should be nowhere
function covered(t, theme) {
  const cell = 8,
    grid = new Map(),
    key = (x, z) => `${Math.floor(x / cell)},${Math.floor(z / cell)}`;
  for (let i = 0; i < t.n; i++) {
    const k = key(t.x[i], t.z[i]);
    grid.has(k) ? grid.get(k).push(i) : grid.set(k, [i]);
  }
  let worst = 0,
    where = 0;
  for (const { geometry: g } of buildLand(t, theme, new Land(t, theme)).children) {
    if (!g.attributes.aK) continue;
    const p = g.attributes.position.array,
      lane = g.attributes.aG.array,
      kind = g.attributes.aK.array,
      ix = g.index.array;
    for (let q = 0; q < ix.length; q += 3) {
      const v = [ix[q], ix[q + 1], ix[q + 2]];
      if ((kind[v[0] * 2] !== 0 && kind[v[0] * 2] !== 3) || v.some(i => Math.abs(lane[i * 4]) < t.hw + 1)) continue;
      for (let a = 0; a <= 4; a++)
        for (let b = 0; b <= 4 - a; b++) {
          const [x, y, z] = [0, 1, 2].map(k => (p[v[0] * 3 + k] * a + p[v[1] * 3 + k] * b + p[v[2] * 3 + k] * (4 - a - b)) / 4);
          for (let i = -1; i < 2; i++)
            for (let j = -1; j < 2; j++)
              for (const r of grid.get(key(x + i * cell, z + j * cell)) || []) {
                const dx = x - t.x[r],
                  dz = z - t.z[r],
                  side = dz * t.tx[r] - dx * t.tz[r];
                if (Math.abs(dx * t.tx[r] + dz * t.tz[r]) < t.ds && Math.abs(side) < t.hw - 0.3) {
                  const over = y - t.heightAt(r * t.ds, side),
                    bridge = t.over && Math.abs(r * t.ds - t.over[0]) < 26 && over > 5.5; // the deck belongs up there
                  if (!bridge && over > worst) [worst, where] = [over, r * t.ds];
                }
              }
        }
    }
  }
  return [worst, where];
}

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
  const [over, where] = covered(t, THEMES[t.data.theme]);
  ok(`${id}: nothing covers the road`, over < 0.1, over < 0.1 ? '' : `${over.toFixed(2)} m at ${where | 0}`);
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
// A clumsy rider, late and noisy on the controls, has to be able to finish: calm levels without a fall, Pro in the rain with few.
for (const [id, level, skill, wet, most] of [
  ['mugello', 'club', 0.92, 0, 0],
  ['mugello', 'pro', 0.88, 0, 1],
  ['lusail', 'pro', 0.88, 1, 2],
  ['spa', 'rookie', 0.92, 1, 0],
]) {
  const out = execFileSync(process.execPath, [new URL('human.mjs', import.meta.url).pathname, id, level, skill, wet], {
      encoding: 'utf8',
    }),
    falls = [...out.matchAll(/":(\d+)/g)].reduce((n, m) => n + +m[1], 0);
  ok(
    `${level} on ${id}${wet ? ' in the rain' : ''}, ridden clumsily`,
    falls <= most && /\d+\.\d.*ref/.test(out),
    `${falls} falls`,
  );
}
if (bad) {
  console.error(`${bad} failed`);
  process.exit(1);
}
