// What to hear: passes the state of the bikes around you, or around the replay camera, to the sound engine.
import { voice } from './makes.js';
import { G, S, world, snd } from './game.js';
const near = [],
  gap = [30, 30];
// how far it is to the barrier on either side
function sides(p) {
  const t = G.race.track,
    i = Math.round(p.s / t.ds) % t.n;
  gap[0] = Math.max(1, t.hw + t.rl[i] + p.d);
  gap[1] = Math.max(1, t.hw + t.rr[i] - p.d);
  return gap;
}
// under a bridge or a gantry the sound closes in for a moment
let roof = 0;
function over(s, v) {
  const t = G.race.track;
  let k = 0;
  for (const g of t.gates || []) {
    const d = Math.abs(s - g);
    if (Math.min(d, t.len - d) < 5 + v * 0.05) k = 1;
  }
  roof += (k - roof) * 0.35;
  return 0.25 * (Math.min(...sides(G.race.me.b.p)) < 14 ? 1 : 0) + 1.2 * roof;
}

export function sounds(dt) {
  const b = G.race.me.b,
    c = Math.cos(world.sm.yaw),
    s = Math.sin(world.sm.yaw);
  near.length = 0;
  for (const r of G.race.riders)
    if (!r.me && !r.b.crashed) {
      const x = r.b.x - b.x,
        z = r.b.z - b.z,
        d = Math.hypot(x, z);
      if (d < 130)
        near.push({
          d,
          id: G.race.riders.indexOf(r),
          v: r.b.vx,
          brk: r.b.brk,
          dx: -x * s + z * c,
          dz: x * c + z * s,
          vr:
            d > 0.5
              ? ((r.b.vx * Math.cos(r.b.psi) - b.vx * Math.cos(b.psi)) * x +
                  (r.b.vx * Math.sin(r.b.psi) - b.vx * Math.sin(b.psi)) * z) /
                d
              : 0,
          rpm: r.b.rpm,
          thr: r.b.shiftT > 0.035 && r.b.shiftDir < 0 ? 0.85 : r.b.thr,
          blip: r.b.shiftT > 0.035 && r.b.shiftDir < 0 ? 1 : 0,
          kind: voice(r, G.race.spec),
          cut: r.b.shiftT > 0 && r.b.shiftDir > 0 ? 1 : 0,
          face: d > 0.5 ? -(Math.cos(r.b.psi) * x + Math.sin(r.b.psi) * z) / d : 0,
        });
    }
  near.sort((a, q) => a.d - q.d);
  // the crowd comes from where the stand is: from ahead at first, then from the side as you go by
  let cr = 0,
    at = 0;
  for (const t of G.race.track.stands || []) {
    const len = G.race.track.len;
    let q = t.s - b.p.s;
    q -= Math.round(q / len) * len;
    const k = 1 - Math.abs(q) / 160;
    if (k > cr) {
      cr = k;
      at = (0.8 * Math.sign(t.d) * 30) / Math.hypot(30, q);
    }
  }
  // riding close behind or beside another bike, you sit in the air it has torn up, and in the rain in its spray
  let wash = 0,
    mist = 0;
  for (const r of near) {
    if (r.d > 24) break;
    const k = Math.min(1, r.v / 60) * (r.dz > -1 ? 1 : 0);
    wash += k * Math.max(0, 1 - r.d / 8);
    mist += k * Math.max(0, 1 - r.d / 24) * (r.dz > 1 ? 1 : 0.3);
  }
  snd.update(b, {
    kind: voice(G.race.me, G.race.spec),
    rivals: near,
    crowd: cr,
    crowdAt: at,
    wash: 0.6 * Math.min(1, wash),
    mist: world.wet * Math.min(1, mist),
    onboard: S.cam >= 2,
    face: [-0.55, -0.55, 0.15, 0.55][S.cam] ?? -0.55,
    walls: over(b.p.s, b.vx),
    sides: sides(b.p),
    rain: world.rainAmt,
    wet: world.wet,
    steel: G.race.spec.id !== '1000',
  });
}

// replay sound: heard from where the camera stands
const px = {},
  revs = new Map(); // a tape holds no gear changes, but the revs fall in one go
// 1 as the next gear goes in, -1 for a while after going down one
const drop = r => {
  const was = revs.get(r) || { rpm: r.b.rpm, down: 0 },
    d = r.b.rpm - was.rpm,
    down = r.b.thr < 0.15 && d > 300 ? 6 : Math.max(0, was.down - 1);
  revs.set(r, { rpm: r.b.rpm, down });
  return r.b.thr > 0.4 && d < -350 ? 1 : down ? -1 : 0;
};

export function repSounds(d) {
  if (!d) {
    snd.quiet();
    return;
  }
  const kind = world.dir?.kind,
    C = world.cam.position,
    on = kind === 'nose' || kind === 'chase' || kind === 'front',
    b = G.rep.me.b,
    f = world.cam.getWorldDirection(world._f || (world._f = C.clone())),
    l = Math.hypot(f.x, f.z) || 1,
    c = f.x / l,
    s = f.z / l;
  near.length = 0;
  const cv = on ? b.vx : 0,
    cx = Math.cos(b.psi) * cv,
    cz = Math.sin(b.psi) * cv;
  for (const r of G.rep.riders) {
    if ((on && r === G.rep.me) || r.b.crashed) continue;
    const x = r.b.x - C.x,
      z = r.b.z - C.z,
      q = Math.hypot(x, z);
    if (q < 220) {
      const g = drop(r);
      near.push({
        d: q,
        id: G.rep.riders.indexOf(r),
        v: r.b.vx,
        brk: r.b.brk,
        dx: -x * s + z * c,
        dz: x * c + z * s,
        vr: q > 0.5 ? ((r.b.vx * Math.cos(r.b.psi) - cx) * x + (r.b.vx * Math.sin(r.b.psi) - cz) * z) / q : 0,
        rpm: r.b.rpm,
        thr: g < 0 ? 0.85 : r.b.thr,
        blip: g < 0 ? 1 : 0,
        kind: voice(r, G.race.spec),
        cut: g > 0 ? 1 : 0,
        face: q > 0.5 ? -(Math.cos(r.b.psi) * x + Math.sin(r.b.psi) * z) / q : 0,
      });
    }
  }
  near.sort((a, q) => a.d - q.d);
  const g = drop(G.rep.me);
  Object.assign(px, {
    rpm: b.rpm,
    thr: b.thr,
    brk: on ? b.brk : 0,
    vx: on ? b.vx : 0,
    usedR: on ? b.usedR : 0,
    usedF: 0,
    surf: b.surf,
    crashed: b.crashed,
    cv: b.cv || 0,
    slipR: 0,
    shiftT: g ? 0.05 : 0,
    shiftDir: g || 1,
    tcCut: 0,
    time: 0,
    limiter: 0,
  });
  snd.update(px, {
    kind: voice(G.rep.me, G.race.spec),
    rivals: near,
    crowd: 0.25,
    onboard: kind === 'nose',
    engine: on,
    face: kind === 'chase' ? -0.55 : kind === 'nose' ? 0.55 : 0.8,
    walls: 0.1,
    rain: world.rainAmt,
    wet: world.wet,
    steel: G.race.spec.id !== '1000',
  });
}
