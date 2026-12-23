// Physical-style V4 engine voice. Each cylinder fires pressure pulses into two exhaust pipes modelled as delay lines with an
// open-end reflection; throttle opens the intake roar and drives the pipes into saturation; closed throttle burbles and pops.
export class EngineCore {
  constructor(sr, lite = false) {
    this.sr = sr; this.lite = lite; this.ph = Math.random() * 720; this.rpm = 4000; this.load = 0; this.cut = 0; this.trpm = 4000; this.tload = 0; this.tcut = 0; this.gearw = 0; this.pitch = 1; this.tp = 1;
    this.fire = [0, 90, 290, 380]; this.amp = [1, .94, 1.03, .9]; this.env = [0, 0, 0, 0]; this.x = [9, 9, 9, 9]; this.bal = [1, .93, 1.05, .97]; this.pipe = [0, 1].map(i => ({ b: new Float32Array(1024), w: 0, d: sr * [.00235, .00305][i], lp: 0, r: -.58 })); this.air = { b: new Float32Array(1024), w: 0, d: sr * .00118, lp: 0 };
    this.n1 = 0; this.n2 = 0; this.hp = 0; this.hx = 0; this.pop = 0; this.popT = 0; this.wh = 0; this.wh2 = 0; this.bq = [this.peak(210, .8, -5), this.peak(1050, .9, 6.5), this.peak(2500, 1.0, 9), this.peak(5000, 1.0, 5)]; this.s = 22222; this.lim = 0; this.dc = 0; this.y1 = 0; this.jit = 1;
  }
  // 0: 90 degree V4 with twin-pulse firing. 1: crossplane inline four, deep and uneven. 2: evenly firing four, a pure high scream.
  kind(k) { if (k === this.k) return; this.k = k; this.fire = [[0, 90, 290, 380], [0, 270, 450, 540], [0, 180, 360, 540]][k]; const d = [[.00235, .00305], [.00285, .00360], [.00205, .00215]][k]; this.pipe.forEach((p, i) => { p.d = this.sr * d[i]; }); this.bal = [[1, .93, 1.05, .97], [1.04, .92, 1.0, .96], [.87, .86, .88, .87]][k]; this.air.d = this.sr * [.00118, .00132, .00105][k]; }
  peak(f, q, g) { const A = Math.pow(10, g / 40), w = 2 * Math.PI * f / this.sr, a = Math.sin(w) / (2 * q), c = Math.cos(w), a0 = 1 + a / A; return { b0: (1 + a * A) / a0, b1: -2 * c / a0, b2: (1 - a * A) / a0, a1: -2 * c / a0, a2: (1 - a / A) / a0, z1: 0, z2: 0 }; }
  rnd() { this.s = (this.s * 1664525 + 1013904223) | 0; return this.s / 2147483648; }
  render(out, n) {
    const sr = this.sr, k = 1 - Math.exp(-1 / (sr * .008)), kc = 1 - Math.exp(-1 / (sr * .0025)), P = this.pipe, tap = (q, d) => { const p = q.w - d + 1024, i = p | 0, f = p - i; return q.b[i & 1023] * (1 - f) + q.b[(i + 1) & 1023] * f; };
    for (let i = 0; i < n; i++) {
      this.rpm += (this.trpm - this.rpm) * k; this.load += (this.tload - this.load) * k; if (this.wasCut && this.tcut < .5) this.kick = 3; this.wasCut = this.tcut > .5; this.cut += (this.tcut - this.cut) * kc; this.pitch += (this.tp - this.pitch) * k;
      const rpm = this.rpm * this.pitch, dph = rpm * 6 / sr * this.jit, old = this.ph; this.ph += dph; if (this.ph >= 720) { this.ph -= 720; this.jit = 1 + this.rnd() * .004; }
      const ld = this.load * (1 - this.cut), hi = Math.min(1, rpm / 17000); let e0 = 0, e1 = 0; const nz = this.rnd();
      for (let c = 0; c < 4; c++) {
        const f = this.fire[c]; if ((old < f && this.ph >= f) || (this.ph < old && f < this.ph)) { this.x[c] = 0; this.amp[c] = this.bal[c] * (1 + this.rnd() * (.05 + .16 * (1 - ld))) * (.66 + .34 * ld) * (this.cut > .5 ? .25 : 1) * (this.kick > 0 ? 1.7 : 1); if (this.kick > 0) this.kick--; if (ld < .12 && this.rpm > 6500 && this.rnd() > .94) { this.amp[c] += 1.6 + this.rnd(); this.pop = 1; } }
        const x = this.x[c]; if (x < 1.6) { // blow-down spike, then a long low push with turbulence
          const a = x < .12 ? x / .12 : Math.exp(-(x - .12) * 5.2), b = x < 1 ? Math.sin(x * 3.14159) * .42 : -.18 * Math.sin((x - 1) * 5.23); const v = this.amp[c] * (a * 1.15 + b + a * nz * (.22 + .25 * ld + (this.pop > 0 ? .5 : 0))); if (c === 0 || c === 3) e0 += v; else e1 += v; this.x[c] = x + dph / 120; }
      }
      this.pop *= .9995; if (this.pop < .3) this.pop = 0;
      // exhaust pipes
      let ex = 0; for (let q = 0; q < 2; q++) { const p = P[q], r = tap(p, p.d); p.lp += (r - p.lp) * .55; const inn = (q ? e1 : e0) + p.lp * p.r; p.b[p.w & 1023] = inn; p.w = (p.w + 1) & 1023; ex += inn - r * .45; }
      // intake: breathing noise shaped by the airbox
      this.n1 += (nz - this.n1) * .35; const br = (e0 + e1) * .35 + .4; const A = this.air, ar = tap(A, A.d); A.lp += (ar - A.lp) * .5; const ai = this.n1 * br * ld * (.25 + .75 * hi) + A.lp * .72; A.b[A.w & 1023] = ai; A.w = (A.w + 1) & 1023;
      let y = ex * (.62 + .5 * ld) + ai * .75; y = Math.tanh(y * (1.0 + 1.35 * ld)) * (.62 + .10 * hi);
      if (!this.lite) { // gear train whine and valve gear
        this.wh += rpm / 60 * 27 / sr; this.wh -= this.wh | 0; this.wh2 += this.gearw / sr; this.wh2 -= this.wh2 | 0; y += (Math.sin(this.wh * 6.2832) * .002 + Math.sin(this.wh2 * 6.2832) * .012) * (.35 + .65 * hi) + this.n1 * .03 * hi; }
      for (const b of this.bq) { const o = b.b0 * y + b.z1; b.z1 = b.b1 * y - b.a1 * o + b.z2; b.z2 = b.b2 * y - b.a2 * o; y = o; if (this.lite && b === this.bq[1]) break; }
      this.dc += (y - this.dc) * .006; y -= this.dc; this.y1 += (y - this.y1) * (.55 + .43 * (.4 * ld + .6 * hi)); const lev = .47 + .13 * ld + .22 * hi; out[i] = Math.tanh(this.y1 * lev * .95) * .8;
    }
  }
}
