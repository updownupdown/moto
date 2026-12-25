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
      f => f.endsWith('.js') && !/audio\/(engine|ride)/.test(f) && !html.includes(`modulepreload" href="${f}"`),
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

// whatever one file takes from another has to be there
{
  const miss = [],
    files = [...walkJs('src'), ...walkJs('src/gfx'), ...walkJs('src/audio')];
  for (const f of files)
    for (const [, names, from] of read(f).matchAll(/import \{([^}]*)\} from '(\.[^']+)'/g)) {
      const to = path.join(path.dirname(f), from);
      if (to.includes('vendor')) continue;
      const there = read(to);
      for (const n of names.split(',').map(x => x.trim().split(' as ')[0])) {
        const word = `(?<![\\w$])${n.replace('$', '\\$')}(?![\\w$])`;
        if (
          n &&
          !new RegExp(`export (?:const|let|class|function|async function)\\s[^;]*?${word}|export \\{[^}]*${word}`).test(there)
        )
          miss.push(`${f}: ${n}`);
      }
    }
  ok('every import is exported', !miss.length, miss.join(', '));
}
// and whatever is asked of the gauges, the sound and the picture they have to know how to do
{
  const miss = [],
    who = { hud: 'src/hud.js', snd: 'src/audio/audio.js', world: 'src/world.js', input: 'src/input.js' };
  for (const f of walkJs('src'))
    for (const [, o, m] of read(f).matchAll(/\b(hud|snd|world|input)\.(\w+)\(/g))
      if (!new RegExp(`^  (?:async )?${m}\\(`, 'm').test(read(who[o]))) miss.push(`${f}: ${o}.${m}`);
  ok('every call has an answer', !miss.length, miss.join(', '));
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
  for (const { geometry: g, at } of buildLand(t, theme, new Land(t, theme)).children) {
    if (!g.attributes.aK) continue;
    const p = g.attributes.position.array,
      lane = g.attributes.aG.array,
      kind = g.attributes.aK.array,
      ix = g.index.array,
      near = at ? at.map(a => [a.full.start / 4, a.full.start / 4 + a.full.count]) : [[0, ix.length]]; // not the simpler versions for far away
    for (const [from, to] of near)
      for (let q = from; q < to; q += 3) {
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
  // a ghost or a bike in a replay is only a pose, so the picture may not lean on what a real bike knows
  const view = fs.readFileSync(new URL('../src/gfx/bikeview.js', import.meta.url), 'utf8');
  ok('ghosts and replays can be drawn', !view.split('\n').some(l => /\bb\.S\./.test(l) && !l.includes('b.nf === undefined')));
  ok('ghost laps survive packing', g.t === 80 && g.a.length === a.length && off < 1e-6);
}
// The sound is worked out sample by sample, so make sure it never runs away, and that braking, tyres and gravel stay
// behind the engine: heard, but quieter than it is at full gas.
{
  const { EngineCore } = await import('../src/audio/engine-core.js'),
    { RideCore, RIDE } = await import('../src/audio/ride-core.js'),
    { params } = await import('../src/audio/params.js'),
    sr = 48000,
    L = new Float32Array(800),
    R = new Float32Array(800);
  for (let kind = 0; kind < 7; kind++) {
    const e = new EngineCore(sr),
      r = new RideCore(sr),
      loud = [0, 0, 0, 0];
    let peak = 0,
      sane = true;
    e.kind(kind);
    for (let i = 0; i < 360; i++) {
      const stop = i >= 120,
        b = {
          vx: stop ? 90 - (i - 120) * 0.3 : 90,
          rpm: 15000 - (i % 60) * 60,
          thr: stop ? 0 : 1,
          brk: stop ? 1 : 0,
          best: 1,
          surf: i > 330 ? 4 : 0,
        },
        q = params({ ...b, usedF: 1, usedR: 1, slipR: -0.1, phi: 0, shiftT: i % 60 < 5 ? 0.1 : 0, shiftDir: stop ? -1 : 1 }, {});
      [e.trpm, e.tload, e.tcut, e.gearw] = q.engine;
      e.tblip = q.engine[7];
      RIDE.forEach((k, j) => (r.t[k] = q.ride[j]));
      for (const [n, c] of [e, r].entries()) {
        n ? c.render(L, R, 800) : c.render(L, 800, R);
        for (const x of L) {
          sane &&= Number.isFinite(x);
          peak = Math.max(peak, Math.abs(x));
          loud[n ? (stop ? 1 : 0) : stop ? 3 : 2] += (x * x) / (stop ? 2 : 1);
        }
      }
    }
    ok(
      `engine ${kind} and brakes sound right`,
      sane && peak < 2 && loud[1] > loud[2] * 0.001 && loud[1] < loud[2] * 0.05,
      `peak ${peak.toFixed(2)}, brakes ${(10 * Math.log10(loud[1] / loud[2])).toFixed(0)} dB against full gas`,
    );
  }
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
