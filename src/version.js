// Which build this is, and whether a newer one is out. The deploy fills in the three values below and writes the same ones to
// version.json, which is never kept on the phone.
import { G } from './game.js';
export const BUILD = { n: '__RUN__', id: '__BUILD__', at: '__AT__' };
const real = !BUILD.n.startsWith('_');
const when = at => new Date(at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
export const label = (b = BUILD) => (real ? `Version ${b.n}, ${when(b.at)}` : 'Version in development');

// the newest build on the site, or null when it can't be reached
export async function newest() {
  try {
    const r = await fetch(`version.json?${Date.now()}`, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    const b = await r.json();
    return b.id ? b : null;
  } catch {
    return null;
  }
}

let reg = null,
  asked = false, // the player pressed Update
  due = false, // a new version is in place, and loads on the front page
  last = 0;
const load = () => {
  if (asked || (due && G.mode === 'orbit' && !G.busy)) location.reload();
};
export const waiting = () => due;
// have the browser look for a new version; it downloads the whole of it before anything changes
export const look = () => {
  last = Date.now();
  return reg?.update().catch(() => {});
};
export async function update() {
  asked = true;
  if (due || !reg) return location.reload();
  await look();
  const w = reg.installing || reg.waiting;
  return new Promise(done => {
    const end = () => {
      asked = false;
      done(false);
    };
    if (!w && !due) return setTimeout(end, 1500);
    w?.addEventListener('statechange', () => w.state === 'redundant' && end());
    setTimeout(end, 60000);
  });
}
export async function keepFresh() {
  if (!('serviceWorker' in navigator) || location.protocol !== 'https:') return;
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    due = had;
    load();
  });
  reg = await navigator.serviceWorker.register('sw.js').catch(() => null);
  last = Date.now();
  // an installed app can stay open for days, so it looks again whenever you come back to it
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && Date.now() - last > 60000) look();
  });
}
