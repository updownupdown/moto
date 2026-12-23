// Renders an acceleration / lift / downshift pass of the engine voice to a wav for analysis.
import fs from 'fs';
import { EngineCore } from '../src/audio/engine-core.js';
const sr = 48000,
  e = new EngineCore(sr),
  T = 9,
  o = new Float32Array(sr * T),
  b = new Float32Array(128);
const g = [0, 13.55, 10.75, 9.05, 7.85, 6.98, 6.32];
let v = 20,
  gear = 1,
  cut = 0;
const t0 = performance.now();
for (let i = 0; i + 128 <= o.length; i += 128) {
  const t = i / sr;
  const thr = t < 5.5 ? 1 : t < 7.5 ? 0 : 0.3;
  v += ((t < 5.5 ? 10 : t < 7.5 ? -12 : 2) * 128) / sr;
  let rpm = (v / 0.325) * g[gear] * 9.549;
  if (rpm > 17600 && gear < 6) {
    gear++;
    cut = 0.045;
  }
  if (t > 5.5 && gear > 1 && (v / 0.325) * g[gear - 1] * 9.549 < 15500) gear--;
  rpm = (v / 0.325) * g[gear] * 9.549;
  cut -= 128 / sr;
  e.trpm = rpm;
  e.tload = thr;
  e.tcut = cut > 0 ? 1 : 0;
  e.gearw = 380 + v * 21;
  e.render(b, 128);
  o.set(b, i);
}
console.log('realtime x', ((T * 1000) / (performance.now() - t0)).toFixed(1));
const d = Buffer.alloc(44 + o.length * 2);
d.write('RIFF', 0);
d.writeUInt32LE(36 + o.length * 2, 4);
d.write('WAVEfmt ', 8);
d.writeUInt32LE(16, 16);
d.writeUInt16LE(1, 20);
d.writeUInt16LE(1, 22);
d.writeUInt32LE(sr, 24);
d.writeUInt32LE(sr * 2, 28);
d.writeUInt16LE(2, 32);
d.writeUInt16LE(16, 34);
d.write('data', 36);
d.writeUInt32LE(o.length * 2, 40);
for (let i = 0; i < o.length; i++) d.writeInt16LE(Math.max(-1, Math.min(1, o[i])) * 32767, 44 + i * 2);
fs.writeFileSync(process.argv[2], d);
