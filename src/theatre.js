// The replay screen: cameras, scrubbing, the order chart and photos.
import { G, ui, world, snd, hud } from './game.js';
import { ICON } from './hud.js';
import { Replay, moments } from './replay.js';
import { store, fmt } from './store.js';
import { cornerAt } from './corners.js';
import { el, ord, tile } from './ui.js';

export function replay() {
  if (G.busy || !G.tape || G.tape.length < 3) return;
  const keep = ui.firstChild,
    was = [G.mode, G.paused];
  keep?.remove();
  G.rep = new Replay(G.tape);
  hud.show(false);
  G.paused = false;
  // nothing of the ride is left to hear when the replay begins
  snd.leave();
  snd.enter();
  world.skids.clear();
  world.dir = null;
  world.tvs = null;
  G.mode = 'replay';
  let play = true,
    drag = false;
  const L = G.tape.length,
    names = [
      ['auto', 'Auto'],
      ['tv', 'Trackside'],
      ['front', 'Front'],
      ['nose', 'Onboard'],
      ['chase', 'Behind'],
      ['heli', 'Air'],
      ['free', 'Free'],
    ];
  let cam = 0;
  const v = el(
      `<div class="rep"><div class="drag"></div><div class="who"><button aria-label="Previous rider">‹</button><span></span><button aria-label="Next rider">›</button></div><button class="pill best">Highlights</button><div class="at"></div><div class="cap"></div><div class="tel"><div class="ped"><i class="k"><b></b></i><i class="g"><b></b></i></div><div><b class="num"></b><small></small><span class="num"></span></div></div><div class="ctl"><button class="ic" aria-label="Pause">${ICON.pause}</button><button class="pill num">1×</button><div class="tl2"><svg preserveAspectRatio="none" viewBox="0 0 1000 10"></svg><input type="range" min="0" max="${L}" step=".1" value="0" aria-label="Position in the race"></div><span class="num tm"></span><button class="pill cam">Auto</button><button class="pill shot">Photo</button><button class="pill hot">Done</button></div></div>`,
    ),
    q = x => v.querySelector(x),
    w = q('.who'),
    at = q('.at'),
    c = q('.ctl'),
    sl = q('input'),
    tm = q('.tm');
  const setPlay = on => {
      play = on;
      c.children[0].innerHTML = play ? ICON.pause : ICON.play;
      if (on) q('.shot').textContent = 'Photo';
    },
    setCam = i => {
      cam = i;
      G.rep.shot = names[cam][0];
      q('.cam').textContent = names[cam][1];
      if (world.dir) world.dir.t = 0;
    };
  {
    const D = q('.drag'),
      P = new Map();
    let gap0 = 0;
    D.onpointerdown = e => {
      P.set(e.pointerId, [e.clientX, e.clientY]);
      try {
        D.setPointerCapture(e.pointerId);
      } catch {}
      gap0 = 0;
    };
    D.onpointerup = D.onpointercancel = e => {
      P.delete(e.pointerId);
      gap0 = 0;
    };
    D.onwheel = e => {
      G.rep.free.d = Math.max(1.6, Math.min(14, G.rep.free.d * (1 + e.deltaY * 0.001)));
    };
    D.onpointermove = e => {
      const o = P.get(e.pointerId);
      if (!o) return;
      const f = G.rep.free,
        dx = e.clientX - o[0],
        dy = e.clientY - o[1];
      o[0] = e.clientX;
      o[1] = e.clientY;
      if (G.rep.shot !== 'free') {
        if (Math.abs(dx) + Math.abs(dy) < 3) return;
        setCam(names.length - 1);
      }
      if (P.size > 1) {
        const [a, b] = [...P.values()],
          g = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (gap0) f.d = Math.max(1.6, Math.min(14, (f.d * gap0) / Math.max(20, g)));
        gap0 = g;
      } else {
        f.a += dx * 0.0085;
        f.p = Math.max(-0.12, Math.min(1.3, f.p + dy * 0.006));
      }
    };
  }
  q('.shot').onclick = async e => {
    const B = e.currentTarget;
    if (play || B.textContent === 'Photo') {
      setPlay(false);
      if (G.rep.shot !== 'free') setCam(names.length - 1);
      B.textContent = 'Save';
      return;
    }
    const blob = await world.photo();
    if (!blob) return;
    const f = new File([blob], `moto-${G.race.track.id}.jpg`, { type: 'image/jpeg' });
    try {
      if (navigator.canShare?.({ files: [f] }) && matchMedia('(pointer:coarse)').matches) {
        await navigator.share({ files: [f] });
        return;
      }
    } catch {
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = f.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
  // highlights: the start, the passes, the falls and the finish, one after the other and slowed down at the instant itself
  const fin = G.race.me.done ? G.race.me.time - (G.race.me.pen || 0) - (G.tape.t0 || 0) : Infinity,
    M = moments(G.tape, fin),
    cap = q('.cap');
  let reel = -1;
  const cut = i => {
      reel = i;
      q('.best').textContent = i < 0 ? 'Highlights' : 'Whole race';
      cap.classList.remove('on');
      if (i < 0) {
        G.rep.focus = G.rep.riders.findIndex(r => r.hero);
        G.rep.look(0);
        G.rep.rate = 1;
        c.children[1].textContent = '1×';
        return;
      }
      G.rep.focus = M[i].who;
      G.rep.look(0);
      G.rep.seek(M[i].a);
      world.skids.clear();
      world.snap = true;
      world.tvs = null;
      world.dir = null;
      who();
    },
    direct = () => {
      const m = M[reel],
        t = G.rep.t,
        near = m.caps.find(x => t > x[0] - 1.6 && t < x[0] + 2.4);
      if (t >= m.b) {
        if (reel + 1 < M.length) cut(reel + 1);
        else {
          cut(-1);
          setPlay(false);
        }
        return;
      }
      cap.classList.toggle('on', !!near);
      if (near) cap.textContent = near[1];
      const slow = reel > 0 && m.caps.some(x => t > x[0] - 0.7 && t < x[0] + 0.5);
      G.rep.rate += ((slow ? 0.4 : 1) - G.rep.rate) * 0.12;
    };
  q('.best').hidden = M.length < 3;
  q('.best').onclick = () => {
    if (reel >= 0) return cut(-1);
    if (names[cam][0] !== 'auto') setCam(0);
    setPlay(true);
    cut(0);
  };
  const who = () => {
    const r = G.rep.me;
    w.children[1].innerHTML = `${tile(r.team)}${r.team.name}<em class="num">${ord(r.pos || 1)}</em>`;
  };
  w.children[0].onclick = () => {
    G.rep.look(-1);
    who();
  };
  w.children[2].onclick = () => {
    G.rep.look(1);
    who();
  };
  c.children[0].onclick = () => {
    setPlay(!play);
    if (play && G.rep.t >= L - 0.1) G.rep.seek(0);
  };
  c.children[1].onclick = () => {
    if (reel >= 0) cut(-1);
    G.rep.rate = { 1: 0.4, 0.4: 2, 2: 1 }[G.rep.rate];
    c.children[1].textContent = { 1: '1×', 0.4: 'Slow', 2: '2×' }[G.rep.rate];
  };
  q('.cam').onclick = () => setCam((cam + 1) % names.length);
  q('.pill.hot').onclick = () => {
    snd.quiet();
    G.rep = null;
    [G.mode, G.paused] = was;
    if (G.paused) {
      hud.show(true);
      snd.pause(true);
      world.snap = true;
      requestAnimationFrame(() => world.frame(0.001, G.race, G.mode));
    }
    world.camMode = undefined;
    world.skids.clear();
    ui.innerHTML = '';
    if (keep) ui.append(keep);
  };
  sl.oninput = () => {
    drag = true;
    if (reel >= 0) cut(-1);
    G.rep.seek(+sl.value);
    world.skids.clear();
    world.snap = true;
    world.tvs = null;
  };
  sl.onchange = () => {
    drag = false;
  };
  {
    let h = '';
    const n = G.tape.f[0].length / G.tape.R.length,
      me = G.rep.focus;
    let lp = 0,
      lc = 0;
    G.tape.f.forEach((f, i) => {
      const o = me * n,
        x = (i / G.tape.f.length) * 1000,
        cr = f[o + 16],
        p = f[o + 17];
      if (cr && !lc) h += `<rect x="${x - 1.5}" width="3" y="0" height="10" fill="var(--hot)"/>`;
      else if (lp && p !== lp)
        h += `<rect x="${x - 1}" width="2" y="2" height="6" fill="${p < lp ? 'var(--good)' : 'var(--dim)'}"/>`;
      lp = p;
      lc = cr;
    });
    q('.tl2 svg').innerHTML = h;
  }
  // what the rider on screen is doing: brake, gas, speed, gear and lean
  const tel = q('.tel'),
    bars = tel.querySelectorAll('.ped b'),
    mph = store.set.units === 'mph',
    [kmh, , facts] = tel.children[1].children;
  tel.querySelector('small').textContent = mph ? 'mph' : 'km/h';
  const read = () => {
    const b = G.rep.me.b;
    bars[0].style.transform = `scaleY(${(b.crashed ? 0 : Math.min(1, b.brk)).toFixed(2)})`;
    bars[1].style.transform = `scaleY(${(b.crashed || b.brk > 0.05 ? 0 : b.thr).toFixed(2)})`;
    kmh.textContent = Math.round(b.vx * (mph ? 2.23694 : 3.6));
    facts.innerHTML = `<i>Gear</i>${Math.round(b.gear) || 1}<i>Lean</i>${Math.abs(Math.round(b.phi * 57.3))}°`;
  };
  G.rep.tick = dt => {
    const on = play && !drag;
    if (on && !G.rep.update(dt)) {
      play = false;
      c.children[0].innerHTML = ICON.play;
    }
    if (on && reel >= 0) direct();
    if (!drag) sl.value = G.rep.t;
    tm.textContent = fmt(G.rep.t, 0);
    {
      const n = cornerAt(G.rep.track, G.rep.me.b.p.s);
      at.classList.toggle('on', !!n);
      if (n) at.textContent = n[0].toUpperCase() + n.slice(1);
    }
    who();
    read();
    return on ? dt * G.rep.rate : 0;
  };
  w.hidden = G.rep.riders.length < 2;
  who();
  ui.innerHTML = '';
  ui.append(v);
}
