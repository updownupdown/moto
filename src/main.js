// Runs the frame, reacts to what happens in a race, and starts the app.
import { LAUNCH } from './classes.js';
import { keepFresh } from './version.js';
import { G, world, input, snd, hud, awake, boot, S, hold } from './game.js';
import { buzz } from './input.js';
import { store, fmt, save } from './store.js';
import { cornerAt } from './corners.js';
import { $, ord, back } from './ui.js';
import { menu } from './menu.js';
import { start, pause, rewind, lapDone } from './session.js';
import { gridSheet, results, dareDone } from './results.js';
import { replay } from './theatre.js';
import { sounds, repSounds } from './mix.js';

// the start, judged: a time to beat, and what to change while it is new to you
function launched({ t, spin, gas }) {
  const id = G.race.spec.id,
    z = LAUNCH[id],
    all = (store.launch ||= {}),
    best = !all[id] || t < all[id] - 0.004,
    text = `${store.set.units === 'mph' ? '0 to 62' : '0 to 100'} in ${t.toFixed(2)} s`;
  if (best) {
    all[id] = +t.toFixed(3);
    save();
  }
  const fix =
    G.race.level === 'rookie' || t < z.par * 1.07
      ? ''
      : spin > 0.2 || gas > z.to + 0.04
        ? 'Hold a little less gas at the lights'
        : gas < z.from
          ? 'Hold a little more gas at the lights'
          : '';
  if (!fix || !teach('start', 4, spin > 0.2 ? 'Wheelspin' : 'Slow away', fix, 2.2))
    hud.flag(best ? `${text}, your best` : text, best || t < z.par);
}

// A teaching tip: shown a few times in all, once a ride, and never on the heels of the last one.
let taught = -99;
function teach(key, times, title, text, secs = 2.4) {
  const n = store.seen[key] || 0,
    now = performance.now() / 1000;
  const told = (G.race.taught ||= new Set());
  if (n >= times || now - taught < 15 || told.has(key)) return false;
  told.add(key);
  store.seen[key] = n + 1;
  taught = now;
  hud.say(title, text, secs);
  return true;
}
function events() {
  for (const [t, d] of G.race.events) {
    if (t === 'light') {
      hud.setLights(d);
      if (d === 1 && hud.zone && store.seen.coach)
        teach('band', 2, 'Hold the gas in the white band', 'Too much and the rear wheel spins', 2.8);
    } else if (t === 'go') {
      snd.cheer(0.7);
      hud.setLights(0);
      setTimeout(() => hud.setLights(-1), 500);
      buzz([16, 28, 26], 3);
    } else if (t === 'lap') lapDone(d);
    else if (t === 'sector') {
      if (d.d != null && !G.free && !G.race.stretch && !G.race.coach) hud.delta(d.d, `Sector ${d.i}`);
    } else if (t === 'sky')
      hud.say(
        d ? 'Rain is starting' : 'The rain is stopping',
        d ? 'Brake earlier as the track gets wet' : 'A dry line will form where everyone rides',
        3.2,
      );
    else if (t === 'launch') launched(d);
    else if (t === 'cold') {
      const side = d > 0 ? 'right' : 'left';
      teach('cold', 3, `Cold ${side} side`, `Few ${side}-handers lately, so lean in gently`);
    } else if (t === 'worn') hud.say('', `Your ${d ? 'rear' : 'front'} tyre is going off`, 2.4, true);
    else if (t === 'down') {
      const at = cornerAt(G.race.track, d.b.p.s);
      hud.flag(`${d.team.name} is down${at ? ` at ${at}` : d.prog > G.race.me.prog ? ' ahead' : ''}`);
    } else if (t === 'quick') {
      if (d.r.me) setTimeout(() => G.mode === 'ride' && hud.flag('Fastest lap of the race', 1), 900);
      else if (!G.race.me.done) hud.flag(`Fastest lap: ${d.r.team.name} ${fmt(d.t, 2)}`);
    } else if (t === 'limits') {
      if (d.n) hud.say('', `Track limits, warning ${d.n} of 3`, 2);
      else {
        hud.say('3 second penalty', 'Too many times over the track limits', 3.2);
        buzz([20, 28, 20], 2);
      }
    } else if (t === 'dirty') G.race.stretch || G.free || hud.say('', 'Off track, this lap won’t count', 1.8);
    else if (t === 'dived')
      teach('door', 3, 'Inside pass', 'Cover the inside before the corner, or let them run wide and cut back', 3);
    else if (t === 'touch') {
      snd.hit('bike', d.k * 0.8, d.x);
      buzz(14, 2);
    } else if (t === 'back') {
      world.snap = true;
      if (d) hud.say('', 'Back on track', 1.6);
      hud.fade.classList.remove('on');
    } else if (t === 'finish') {
      snd.cheer(d.pos <= 3 ? 1 : 0.55);
      hud.say(
        G.race.me.pen ? 'Finished' : d.pos === 1 ? 'You won' : `You finished ${ord(d.pos)}`,
        G.race.me.pen ? `Plus ${G.race.me.pen} seconds of penalty` : '',
        3,
      );
      setTimeout(() => {
        if (G.race && G.mode === 'ride' && G.race.phase === 'end') {
          snd.quiet();
          results();
        }
      }, 3200);
    }
  }
  G.race.events.length = 0;
}
let wasSurf = 0,
  wasGear = 1,
  pulse = 0,
  grab = 0,
  wasPast = 0,
  faint = 0,
  wasCrash = false,
  slip = 0, // how long a tyre has been sliding
  wild = 0,
  told = false,
  wasSide = 0;

function feel(b, dt) {
  if (b.surf !== wasSurf) {
    if (b.surf >= 3) buzz(18, 1);
    wasSurf = b.surf;
  }
  // distinct shift feel: crisp single snap on upshift, subtle blip-clunk double-tap on downshift
  if (b.gear !== wasGear) {
    if (b.vx > 6 && !b.crashed) buzz(b.gear > wasGear ? 6 : [4, 24, 6], 2);
    wasGear = b.gear;
  }
  // through the phone: kerbs rumble gently, and a sliding tyre pulses harder the further it goes
  if (b.time > pulse || b.time < pulse - 1) {
    const slide = b.crashed || b.vx < 8 ? 0 : Math.max(b.usedR - 1, b.usedF - 0.96, (b.snatch - 0.15) * 0.5);
    if (slide > 0.04) buzz(Math.round(5 + Math.min(1, slide * 2) * 10), 0);
    else if (
      !b.crashed &&
      b.vx > 14 &&
      Math.abs(b.phi) > 0.5 &&
      Math.max(b.usedF - 0.88, b.usedR - 0.94) > 0 &&
      ++faint % 3 === 0
    )
      buzz(4, 0); // a whisper-light tick: nearly at the limit
    else if (b.surf === 1 && b.vx > 6) buzz(5, 0);
    pulse = b.time + 0.115;
  }
  // the mark on each gauge can be felt: tight double-chatter on front brake snatch, crisp single tap on rear drive limit
  const past = b.crashed || b.vx < 10 ? 0 : b.snatch > 0.12 ? 1 : b.greed > 0.15 ? 2 : 0;
  if (past !== wasPast) {
    if (past === 1) buzz([5, 18, 5], 2);
    else if (past === 2) buzz(8, 2);
    wasPast = past;
  }
  // tilting, the middle between gas and brake can be felt as well: a light tick on the way through
  const side = input.tipping ? Math.sign(input.thr - input.brk) : 0;
  if (side !== wasSide) {
    if (!side && input.tipping && b.vx > 6 && !b.crashed) buzz(4, 2);
    wasSide = side;
  }
  // a grabbed brake: the front chatters because the weight has not arrived yet
  if (b.a.deep && b.snatch > 0.4 && !b.crashed && b.vx > 14 && G.race.phase === 'go' && !G.race.stretch) {
    grab += dt;
    if (grab > 0.45) teach('squeeze', 3, 'Squeeze the brake', 'Past the white mark the front chatters and you stop later', 2.6);
  } else if (b.greed > 0.5 && !b.crashed && b.vx > 14 && G.race.phase === 'go' && !G.race.stretch) {
    grab += dt;
    if (grab > 0.8 && G.race.t > 8)
      if (Math.abs(b.phi) > 0.3)
        teach('greed', 3, 'Roll the gas on', 'Follow the white mark up as the bike stands up, and it drives out harder', 2.8);
      else teach('light', 2, 'A little less gas', 'At the white mark the front wheel stays down, and you pull away faster', 2.8);
  } else grab = 0;
  // the first few times, say how to catch it; after that, only credit the big ones
  {
    const f = b.crashed || b.vx < 12 || Math.abs(b.phi) < 0.25 ? 0 : b.usedF - 1.12,
      r = b.crashed || b.vx < 8 || b.back ? 0 : b.usedR - 1.45, // a tail hung out on the brakes is meant
      on = f > 0 || r > 0;
    slip = on ? slip + dt : Math.max(0, slip - dt * 2);
    if (on) wild = Math.max(wild, Math.max(f, r * 0.6) * Math.min(1, slip * 2));
    if (slip > 0.22 && !told && G.race.phase !== 'end' && !G.race.stretch) {
      const front = f > r * 0.6;
      told = true;
      teach(
        front ? 'front' : 'rear',
        3,
        `The ${front ? 'front' : 'rear'} is sliding`,
        front
          ? 'Steer a little less and it grips again'
          : b.brk > 0.1
            ? 'Brake more gently'
            : 'Ease off the gas, but not all at once',
        1.9,
      );
    }
    // paint in the rain
    if (
      !told &&
      b.slick > 0.2 &&
      b.vx > 15 &&
      Math.abs(b.phi) > 0.45 &&
      Math.max(b.usedF, b.usedR) > 1.02 &&
      G.race.phase === 'go'
    ) {
      told = true;
      slip = 0.3;
      teach('paint', 2, 'Slippery paint', 'Kerbs and white lines have less grip in the rain', 2.2);
    }
    if (!slip) {
      // praise that comes every few seconds means nothing
      if (wild > 0.55 && !b.crashed && G.race.t - (G.race.caught ?? -99) > 20) {
        G.race.caught = G.race.t;
        hud.flag('Caught it', 1);
      }
      wild = 0;
      told = false;
    }
    if (b.crashed) wild = 0;
  }
  if (b.wallHit > 2) {
    snd.hit('wall', b.wallHit / 13, 0.55 * Math.sign(b.p.d));
    buzz(38, 3);
  }
  const cr = !!b.crashed;
  if (cr && !wasCrash) {
    G.falls++;
    // thrown over the top lands hard; losing the front is a slap and a long slide
    snd.hit(
      'fall',
      ({ highside: 1, over: 1, wall: 0.9, tangle: 0.85, loop: 0.8 }[b.crashed] || 0.55) *
        (0.6 + 0.4 * Math.min(1, (b.cv || 0) / 45)),
    );
    buzz([55, 35, 32], 3);
    const gas = b.spun > 0.12,
      brake = b.held > 0.2;
    if (/side|spin/.test(b.crashed)) {
      const c = gas ? 'gas' : brake ? 'brake' : 'lean';
      G.causes[c] = (G.causes[c] || 0) + 1;
    }
    const why = {
      'lowside-front': ['Lost the front', brake ? 'Ease the brake before you lean' : 'Too fast for that much lean'],
      lowside: [
        'Lost the rear',
        gas ? 'Too much gas while leaned' : brake ? 'Let go of the brake as you lean' : 'Too much lean for the grip',
      ],
      highside: ['Highside', gas ? 'The gas spun the rear, then it gripped' : 'The rear slid, then gripped'],
      spin: ['Lost the rear', gas ? 'Be gentler on the gas while leaned' : 'Too much brake while leaned'],
      over: ['Over the front', 'Brake a little softer'],
      loop: ['Looped it', 'Ease the gas in low gear'],
      wall: ['Into the barrier', 'Brake earlier'],
      tangle: ['Tangled', 'Leave room under braking'],
    }[b.crashed] || ['Down', ''];
    if (S.crashHint) hud.say(why[0], why[1], 2.8);
  }
  if (cr && b.crashT > 2.75) hud.fade.classList.add('on');
  wasCrash = cr;
}

// How long to wait between pictures, in ms. Behind a menu, thirty a second is plenty, and once nobody has touched the screen for a while the
// last one can stand still.
let touched = performance.now(),
  due = 0;
for (const e of ['pointerdown', 'pointermove', 'keydown', 'scroll'])
  addEventListener(e, () => (touched = performance.now()), { capture: true, passive: true });
const rest = now =>
  G.mode === 'orbit' || G.mode === 'tv' ? (now - touched > 45000 ? 1e9 : 1000 / 30) : S.fpsCap ? 1000 / S.fpsCap : 0;

function tick(now) {
  requestAnimationFrame(tick);
  if (document.hidden || window.moto?.freeze) return;
  const wait = rest(now);
  if (wait) {
    // keeps the average right on a screen whose own rate isn't a multiple of it
    if (G.last && now < due - 3) return;
    due = Math.max(due + wait, now + wait * 0.4);
    if (wait > 1e6) due = 0;
  }
  const ms = G.last ? now - G.last : 16.7;
  G.last = now;
  const dt = Math.min(0.05, Math.max(0.001, ms / 1000));
  if (!G.race || world.loading || (G.busy && G.mode !== 'ride')) return;
  if (G.paused) return;
  if (!(wait > 30)) world.pace(ms, wait);
  world.meter.start(performance.now());
  // until the first light comes on, the phone may be held any way: that becomes the middle
  if (S.pitch && G.race.phase === 'grid' && !G.race.lights) input.level(0.05);
  const inp = G.show && G.mode === 'ride' ? input.play(G.show.ride(dt)) : input.read(dt);
  if (G.race.demo) {
    if (G.mode === 'orbit') {
      G.race.me.b.rpm = 4200;
      G.race.me.b.thr = 0;
    }
  } else if (G.mode === 'replay') {
    const d = G.rep.tick(dt);
    repSounds(d);
    world.frame(Math.max(d, 1e-4), G.rep, G.mode);
    return;
  } else {
    if (G.mode === 'podium') {
      const q = world.pod;
      snd.update(q.me.b, { engine: false, rivals: [], crowd: 0.8, walls: 0, rain: world.rainAmt });
      world.frame(dt, q, G.mode);
      return;
    }
    if (G.hold) {
      world.frame(dt, G.race, G.mode);
      return;
    }
    if (G.back?.run) {
      if (G.back.tick(dt)) {
        G.tape?.cut(G.race.t);
        G.slow = 0.3;
        const n = G.back.left;
        if (!G.free) hud.say('', n ? `${n} rewind${n > 1 ? 's' : ''} left` : 'That was the last rewind', 1.6);
      }
      world.frame(dt, G.race, G.mode);
      hud.update(dt, G.race, input);
      return;
    }
    if (G.slow < 1) G.slow = Math.min(1, G.slow + dt * 0.45);
    G.race.update(dt * G.slow, inp);
    if (G.mode === 'ride') {
      G.tape?.push();
      G.back?.push();
      hud.offer(G.back?.offered ? G.back.left : 0, G.free && !!G.back?.ready);
    }
    if (G.race.events.length) events();
    if (G.mode === 'ride') {
      if (!G.show) feel(G.race.me.b, dt * G.slow);
      {
        G.race.study?.tick();
        const w = G.race.coach?.tick(),
          turn = G.race.coach?.turn();
        if (turn) hud.delta(turn[1], turn[0]);
        if (w) {
          const at = cornerAt(G.race.track, G.race.coach.tip.s);
          hud.say(
            '',
            at ? `${at[0].toUpperCase()}${at.slice(1)}: ${w[0].toLowerCase()}${w.slice(1).replace(' here', '')}` : w,
            2.4,
          );
        }
      }
      if (G.race.stretch) {
        const k = G.race.stretch.tick();
        if (k === 'go') {
          if (!G.race.dare.lesson) hud.say('Go', '', 0.9);
          if (!G.show) buzz(14, 2);
        } else if (k) dareDone(k);
        const h = !G.race.stretch.done && G.race.stretch.hint?.();
        if (h && !G.show) hud.say(h[1], h[2], 2.8);
      }
      sounds(dt);
      world.lag = snd.lag;
      hud.update(dt, G.race, input);
    }
  }
  world.frame(dt, G.race, G.mode);
}
const redraw = () =>
  requestAnimationFrame(() => {
    if (G.paused && G.race) world.frame(0.001, G.race, G.mode);
  });
addEventListener('resize', () => {
  world.resize();
  if (!hud.el.hidden) hold();
  redraw();
});
$('#gl').addEventListener('webglcontextrestored', () => {
  setTimeout(redraw, 60);
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (G.mode === 'ride' && !G.paused && G.race.phase !== 'end') pause(true);
    snd.pause(true);
  } else {
    G.last = 0;
    if (!G.paused) snd.pause(false);
    if (G.mode !== 'orbit') awake();
    redraw();
  }
});
addEventListener('keydown', e => {
  if (e.code === 'Escape' || e.code === 'KeyP') G.paused ? pause(false) : pause(true);
  if (e.code === 'KeyC' && G.mode === 'ride') hud.camB.click();
  if (e.code === 'KeyR' && (G.free || G.back?.offered)) rewind();
  if (e.code === 'Enter' && G.mode === 'orbit') $('.go')?.click();
});
addEventListener('popstate', () => {
  if (back()) return;
  if (G.mode === 'ride' && !G.paused && G.race.phase !== 'end') pause(true);
  else if (G.mode === 'replay') $('.rep .hot')?.click();
  else if ((G.mode === 'tv' || G.mode === 'podium') && !G.busy) ($('.pod') || $('.res .btn'))?.click();
  // nothing left to close: go on to whatever was open before the game
  else if (G.mode === 'orbit' && !G.busy) history.back();
});
await world.init();
await menu();
requestAnimationFrame(tick);
boot.classList.add('off');
keepFresh();
window.moto = {
  get race() {
    return G.race;
  },
  world,
  input,
  store,
  snd,
  hud,
  start,
  menu,
  results,
  gridSheet,
  dareDone,
  replay,
  get rep() {
    return G.rep;
  },
  get tape() {
    return G.tape;
  },
  get back() {
    return G.back;
  },
  rewind,
  run: (n, dt, f, stop) => {
    let i = 0;
    for (; i < n && !(stop && stop(G.race)); i++) {
      G.race.update(dt, f(G.race));
      if (G.mode === 'ride') {
        G.tape?.push();
        G.back?.push();
      }
      if (G.race.events.length) events();
    }
    return i;
  },
  step: (n, dt = 1 / 60, f) => {
    for (let i = 0; i < n; i++) {
      G.race.update(dt, f ? f(G.race) : { steer: 0, thr: 0, brk: 0 });
      if (G.race.events.length) events();
      if (i > n - 50 && i < n - 1) world.frame(dt, G.race, G.mode, true);
    }
    hud.last = hud.due = 1;
    hud.update(dt, G.race, input);
    world.frame(dt, G.race, G.mode);
  },
};
window.ready = 1;
