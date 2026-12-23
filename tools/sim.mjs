// Headless test pilot: rides every track with the real physics and reports lap times and trouble.
import fs from 'fs';
import { Track } from '../src/track.js';
import { Bike, LEVELS, STEP } from '../src/bike.js';
import { CLASSES } from '../src/classes.js';
import { Pilot } from '../src/pilot.js';
const only = process.argv[2] && process.argv[2] !== 'all' ? process.argv[2].split(',') : null,
  lvl = process.argv[3] || 'pro',
  pace = +(process.argv[4] || 0.96),
  dbg = process.argv[5];
for (const f of fs.readdirSync(new URL('../src/data/tracks', import.meta.url))) {
  const id = f.replace('.json', '');
  if (!f.endsWith('.json') || id === 'index' || (only && !only.includes(id))) continue;
  const t = new Track(JSON.parse(fs.readFileSync(new URL('../src/data/tracks/' + f, import.meta.url))));
  const b = new Bike(t, LEVELS[lvl], CLASSES[process.env.CLS || 1000]),
    p = new Pilot(b, { pace });
  b.reset(0, t.off[0], 60);
  let T = 0,
    laps = [],
    last = 0,
    st = { vmax: 0, lean: 0, axmin: 0, axmax: 0, ay: 0, falls: [], slip: 0, off: 0, wh: 0, sp: 0 },
    n = 0;
  const t0 = performance.now();
  while (T < 420 && laps.length < 2) {
    const inp = p.control(1 / 60);
    for (let k = 0; k < 8; k++) {
      b.step(STEP, inp);
      n++;
    }
    b.post(1 / 60);
    if (b.a.deep) b.room();
    T += 1 / 60;
    st.vmax = Math.max(st.vmax, b.vx * 3.6);
    st.lean = Math.max(st.lean, Math.abs(b.phi) * 57.3);
    st.axmin = Math.min(st.axmin, b.ax / 9.81);
    st.axmax = Math.max(st.axmax, b.ax / 9.81);
    st.ay = Math.max(st.ay, Math.abs(b.ay) / 9.81);
    st.slip = Math.max(st.slip, b.slipR);
    st.wh = Math.max(st.wh, b.pitch);
    st.sp = Math.min(st.sp, b.pitch);
    if (Math.abs(b.p.d) > t.hw + 0.3) st.off += 1 / 60;
    if (dbg && Math.round(T * 60) % +dbg === 0)
      console.log(
        T.toFixed(1),
        's',
        b.p.s.toFixed(0),
        'd',
        b.p.d.toFixed(1),
        'v',
        (b.vx * 3.6).toFixed(0),
        'vt',
        (p.vt * 3.6).toFixed(0),
        'lean',
        (b.phi * 57.3).toFixed(0),
        (b.phiT * 57.3).toFixed(0),
        'thr',
        b.thr.toFixed(2),
        'brk',
        b.brk.toFixed(2),
        'g',
        b.gear,
        'rpm',
        b.rpm.toFixed(0),
        'k',
        b.slipR.toFixed(3),
        'aR',
        (b.aR * 57.3).toFixed(1),
        'aF',
        (b.aF * 57.3).toFixed(1),
        'uF',
        b.usedF.toFixed(2),
        'uR',
        b.usedR.toFixed(2),
        'ax',
        (b.ax / 9.81).toFixed(2),
        'ay',
        (b.ay / 9.81).toFixed(2),
        'pt',
        b.pitch.toFixed(2),
      );
    if (b.crashed) {
      st.falls.push(`${b.crashed}@${b.p.s | 0}(${(b.vx * 3.6) | 0})`);
      b.reset(b.p.s + 20, t.lerp(t.off, b.p.s + 20), 20);
      if (st.falls.length > 6) break;
    }
    if (b.dist - last >= t.len) {
      last += t.len;
      laps.push(T - laps.reduce((a, c) => a + c, 0));
    }
  }
  console.log(
    id.padEnd(12),
    'laps',
    laps.map(x => `${(x / 60) | 0}:${(x % 60).toFixed(2).padStart(5, '0')}`).join(' '),
    'ref',
    t.data.ref,
    `vmax ${st.vmax.toFixed(0)} lean ${st.lean.toFixed(0)} ax ${st.axmin.toFixed(2)}/${st.axmax.toFixed(2)} ay ${st.ay.toFixed(2)} slip ${st.slip.toFixed(2)} wheelie ${st.wh.toFixed(2)}/${st.sp.toFixed(2)} off ${st.off.toFixed(1)}s`,
    st.falls.join(' '),
    `${(((performance.now() - t0) / n) * 1000).toFixed(2)}us/step`,
  );
}
