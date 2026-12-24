// The picture behind the menu: the chosen bike at the chosen circuit, in the chosen light.
// Choices settle for a moment before anything is loaded, and the old picture melts into the new one.
import { G, S, world } from './game.js';
import { Race } from './race.js';
import { Pilot } from './pilot.js';
import { store } from './store.js';
import { mine } from './makes.js';
import { season, dare, wx, hour, machine } from './calendar.js';
import { lineup } from './gfx/teams.js';
import { $ } from './ui.js';

// where the selected ride takes place
export const where = () => (S.mode === 'dare' ? dare().track : S.mode === 'season' ? season().cal[season().round] : S.track);
const wet = () => (wx() === 'wet' ? 1 : 0),
  tick = () => new Promise(requestAnimationFrame);
let late = 0,
  job = null,
  more = false,
  shown = '',
  trying = null; // a class and colours looked at in the garage
const bike = () => ({ cls: machine(), look: store.team || 0, ...trying }),
  sign = b => [b.cls, mine(), b.look, store.num, store.tag].join();
// told when a new circuit has arrived
export const on = { scene: null };

// asks for the picture to follow what is selected now
export function backdrop(wait = 260, look = null) {
  trying = look;
  clearTimeout(late);
  late = setTimeout(go, wait);
}
// resolves once nothing is being changed any more; what was still waiting is dropped, or done first
export async function settled(first = false) {
  clearTimeout(late);
  if (first) go();
  else more = false;
  while (job) await job;
}
function go() {
  if (job) return (more = true);
  if (G.mode !== 'orbit' || G.busy) return;
  job = follow()
    .catch(e => console.error(e))
    .then(() => {
      job = null;
      if (more) {
        more = false;
        go();
      }
    });
}
async function follow() {
  const id = where();
  if (id !== world.id || hour() !== world.hour) {
    const old = still();
    await scene(id);
    world.frame(0.001, G.race, 'orbit');
    await tick();
    old.classList.add('off');
    setTimeout(() => old.remove(), 950);
    on.scene?.();
    return;
  }
  if (sign(bike()) !== shown) stage();
  // rain comes and goes over a second
  const from = world.wet,
    to = wet(),
    t0 = performance.now();
  if (from === to) return;
  for (let k = 0; k < 1 && !more && G.mode === 'orbit';) {
    await tick();
    k = Math.min(1, (performance.now() - t0) / 900);
    soak(from + (to - from) * k * k * (3 - 2 * k));
  }
  G.race.riders[0].view?.shoe(to ? 'wet' : 'medium');
}
const soak = w => {
  G.race.wet = w;
  if (G.race.rain !== undefined) G.race.rain = w;
  world.setWet(w);
};
// a copy of the picture as it is, laid over the one that is being built
function still() {
  document.querySelectorAll('.melt').forEach(x => x.remove());
  const c = document.createElement('canvas'),
    g = $('#gl');
  c.className = 'melt';
  c.width = g.width;
  c.height = g.height;
  world.frame(0.001, G.race, 'orbit');
  c.getContext('2d').drawImage(g, 0, 0);
  g.after(c);
  return c;
}
// load it and park the bike there
export async function scene(id = where()) {
  await world.load(id, wet(), hour());
  stage();
}
// the bike by the start line
export function stage() {
  const b = bike(),
    tr = world.track;
  G.race = new Race(tr, { mode: 'trial', level: 'club', cls: b.cls, teams: lineup(b.look, store.num), wet: world.wet });
  G.race.auto = new Pilot(G.race.me.b, { profile: G.race.refLap, pace: 0.9 });
  G.race.me.b.reset(tr.len - 6, tr.hw * 0.3, 0);
  world.setRace(G.race);
  world.setGhost(null);
  G.race.demo = true;
  shown = sign(b);
}
