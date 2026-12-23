// What to hear: passes the state of the bikes around you, or around the replay camera, to the sound engine.
import { voice } from './makes.js';
import { G, S, world, snd } from './game.js';
const near = [];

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
          dx: -x * s + z * c,
          dz: x * c + z * s,
          vr:
            d > 0.5
              ? ((r.b.vx * Math.cos(r.b.psi) - b.vx * Math.cos(b.psi)) * x +
                  (r.b.vx * Math.sin(r.b.psi) - b.vx * Math.sin(b.psi)) * z) /
                d
              : 0,
          rpm: r.b.rpm,
          thr: r.b.thr,
          kind: voice(r, G.race.spec),
          cut: r.b.shiftT > 0 && r.b.shiftDir > 0 ? 1 : 0,
          face: d > 0.5 ? -(Math.cos(r.b.psi) * x + Math.sin(r.b.psi) * z) / d : 0,
        });
    }
  near.sort((a, q) => a.d - q.d);
  let cr = 0;
  for (const t of G.race.track.stands || []) {
    let q = Math.abs(t.s - b.p.s);
    q = Math.min(q, G.race.track.len - q);
    cr = Math.max(cr, 1 - q / 160);
  }
  snd.update(b, {
    kind: voice(G.race.me, G.race.spec),
    rivals: near,
    crowd: cr,
    onboard: S.cam >= 2,
    face: [-0.55, -0.55, 0.15, 0.55][S.cam] ?? -0.55,
    walls: b.p && Math.abs(G.race.track.runoff(b.p.s, b.p.d)) < 12 ? 0.5 : 0,
    rain: world.rainAmt,
    wet: world.wet,
  });
}

// replay sound: heard from where the camera stands
const px = {},
  revs = new Map(); // a tape holds no gear changes, but the revs fall in one go
const drop = r => {
  const was = revs.get(r) || r.b.rpm;
  revs.set(r, r.b.rpm);
  return r.b.thr > 0.4 && was - r.b.rpm > 350 ? 1 : 0;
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
    if (q < 220)
      near.push({
        d: q,
        dx: -x * s + z * c,
        dz: x * c + z * s,
        vr: q > 0.5 ? ((r.b.vx * Math.cos(r.b.psi) - cx) * x + (r.b.vx * Math.sin(r.b.psi) - cz) * z) / q : 0,
        rpm: r.b.rpm,
        thr: r.b.thr,
        kind: voice(r, G.race.spec),
        cut: drop(r),
        face: q > 0.5 ? -(Math.cos(r.b.psi) * x + Math.sin(r.b.psi) * z) / q : 0,
      });
  }
  near.sort((a, q) => a.d - q.d);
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
    shiftT: drop(G.rep.me),
    shiftDir: 1,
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
  });
}
