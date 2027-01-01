// Small building blocks for menus and sheets.
import { store, save } from './store.js';
import { sign } from './icons.js';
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
// a rider's number on the team's colour
export const tile = t => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt((t?.main || '#555555').slice(i, i + 2), 16));
  return `<b class="tile" style="background:${t?.main || '#555'};color:${r * 0.3 + g * 0.59 + b * 0.11 > 140 ? '#14161a' : '#fff'}">${t?.num ?? ''}</b>`;
};
export const outline = t => `<svg viewBox="-4 -4 108 108" aria-hidden="true"><path d="${t.path}"/></svg>`;

// --- pages that open on top of the menu or the pause. The phone's back gesture closes the last one opened
const open = [];
export function lay(v, shut, into = $('#ui')) {
  history.pushState('page', '');
  open.push([v, shut]);
  into.append(v);
}
// true if there was one to close
export function back() {
  while (open.length) {
    const [v, shut] = open.pop();
    if (v.isConnected) {
      shut();
      return true;
    }
  }
  return false;
}
// A tap beside a page closes it too. It has to start and end out there, so a slider dragged past the edge doesn't count
export const beside = (v, shut) => {
  let out = false;
  v.onpointerdown = e => {
    out = e.target === v;
  };
  v.onclick = e => {
    if (out && e.target === v) shut();
  };
};
// One frame for everything with parts: its name and the parts down the left, and on the right the part that is open, a row for each thing in it.
// tabs: [sign, name, fill(body), a line about it]
const seen = {};
export function page(title, tabs, { cls = '', done, foot = '', tab } = {}) {
  const v = el(
      `<div class="veil wide"><div class="sheet page ${cls}"><nav><h2>${title}</h2><div role="tablist">${tabs.map(([i, n]) => `<button role="tab">${sign(i)}${n}</button>`).join('')}</div>${foot}</nav><section><header><div><h3></h3><p></p></div><button class="btn hot">Done</button></header><div class="body"></div></section></div></div>`,
    ),
    B = v.querySelector('.body'),
    T = [...v.querySelectorAll('[role=tab]')],
    show = i => {
      seen[title] = i;
      T.forEach((b, k) => {
        b.classList.toggle('on', k === i);
        b.setAttribute('aria-selected', k === i);
      });
      v.querySelector('h3').textContent = tabs[i][1];
      v.querySelector('header p').textContent = tabs[i][3] || '';
      B.innerHTML = '';
      B.scrollTop = 0;
      tabs[i][2](B);
    },
    shut = () => {
      document.activeElement?.blur?.(); // a name being typed counts
      v.remove();
      done?.();
    };
  T.forEach((b, i) => (b.onclick = () => show(i)));
  v.querySelector('header .btn').onclick = shut;
  beside(v, shut);
  show(Math.min(tab ?? seen[title] ?? 0, tabs.length - 1));
  lay(v, shut);
  return { v, show };
}
// one row of a page: sign, name and reason on the left, the choice on the right
export const line = (body, i, name, choice, why) => {
  const l = el(`<div class="line">${sign(i)}<span>${name}${why ? `<small>${why}</small>` : ''}</span></div>`);
  l.append(choice);
  body.append(l);
  return l;
};
