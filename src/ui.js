// Small building blocks for menus and sheets.
import { store, save } from './store.js';
const S = store.set;
export const $ = s => document.querySelector(s);
export const el = html => {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstChild;
};
// a row of choices bound to one setting
export const seg = (k, opts, on, cur = S[k]) => {
  const d = el(
    `<div class="seg" role="group">${opts.map(([v, t]) => `<button data-v="${v}" aria-pressed="${String(v) === String(cur)}" class="${String(v) === String(cur) ? 'on' : ''}">${t}</button>`).join('')}</div>`,
  );
  d.onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    const v = opts.find(o => String(o[0]) === b.dataset.v)[0];
    for (const x of d.children) {
      x.classList.toggle('on', x === b);
      x.setAttribute('aria-pressed', x === b);
    }
    S[k] = v;
    save();
    on && on(v);
  };
  return d;
};
// a value with less and more buttons
export const step = (get, up, txt) => {
  const d = el(
      '<div class="step"><button aria-label="Less">−</button><span class="num"></span><button aria-label="More">+</button></div>',
    ),
    r = () => {
      d.children[1].textContent = txt(get());
    };
  d.children[0].onclick = () => {
    up(-1);
    save();
    r();
  };
  d.children[2].onclick = () => {
    up(1);
    save();
    r();
  };
  r();
  return d;
};
export const ord = n => n + (((n % 100) - (n % 10) !== 10 && ['th', 'st', 'nd', 'rd'][n % 10]) || 'th');
export const MEDALS = ['', 'Bronze', 'Silver', 'Gold'],
  medal = n => `<i class="md m${n}"></i>`;
export const outline = t => `<svg viewBox="-4 -4 108 108" aria-hidden="true"><path d="${t.path}"/></svg>`;
