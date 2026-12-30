// www/src/ui_inv_grid.js — Le sac ouvert : une vraie grille, façon Diablo. Chaque objet y a sa taille et sa place (bag_grid.js) ; le sac porté
// donne les cases, celles qu'un plus grand sac offrirait restent cousues (en sombre). À droite, la poche plate : clés et papiers.
import { itemInfo, itemRarity, compareItem, listInventory } from './inventory.js';
import { iconSvg } from './ui_icons.js';
import { GRID } from './bags.js';
import { openBag } from './bag_fit.js';
import { stepPocket } from './pocket.js';
import { freshnessOf } from './elem_decay.js'; import { statusIcons, uiUrl } from './ui_status.js';

const h = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };
const name = (r) => itemInfo(r.k).label + (r.n > 1 ? ' ×' + r.n : '');

function tile(grid, t, s, i, view, Q) {
  const r = { ...itemInfo(t.k), q: Q.get(t.k) | 0 }, sel = view.sel && view.sel.from === 'bag' && view.sel.k === t.k && (view.sel.j | 0) === t.j, b = h('button', 'dv-it' + (sel ? ' sel' : '') + (t.h > t.w ? ' tall' : t.w > t.h ? ' wide' : ''), grid);
  b.style.cssText = `grid-column:${t.x + 1}/span ${t.w};grid-row:${t.y + 1}/span ${t.h};--n:${Math.min(t.w, t.h)};--m:${Math.max(t.w, t.h)}`; b.style.setProperty('--rar', itemRarity(r).color);
  b.dataset.drag = t.k; b.dataset.j = t.j; b.dataset.w = t.w; b.dataset.h = t.h; b.setAttribute('aria-label', name(t)); const up = t.w !== t.h && iconSvg.up(r.icon, r.mat, t.w, t.h); h('span', 'inv-ico' + (up ? ' up' : ''), b).innerHTML = up || iconSvg(r.icon, r.mat);
  if (t.n > 1) h('em', 'inv-n', b, '×' + t.n);
  const fr = freshnessOf(s, i, t.k); if (fr.perishable) { const [fi, fl] = statusIcons.foodBadge(fr.value), f = h('i', 'ui-badge-food inv-fresh', b); f.style.backgroundImage = `url(${uiUrl(fi)})`; f.title = fl; } // frais, rassis, avarié (elem_decay)
  if (r.slot) { const c = compareItem(s, i, t.k), m = c && c.rows.find((x) => x.k === (r.kind === 'weapon' ? 'Dégâts' : r.slot === 'bag' ? 'Cases' : 'Seuil')); if (m && m.up) h('i', 'inv-up ' + (m.up > 0 ? 'good' : 'bad'), b, m.up > 0 ? '▲' : '▼'); }
}

export function drawGrid(box, s, i, view) {
  const v = openBag(s, i, true), top = h('div', 'dv-top', box), Q = new Map(listInventory(s, i).map((r) => [r.key, r.q]));
  const ico = h('span', 'inv-ico', top); ico.innerHTML = iconSvg(v.bag || 'fists'); h('b', '', top, v.fr); h('span', 'muted', top, `${v.used} / ${v.cells} cases`);
  const plus = [...v.over.reduce((M, r) => M.set(r.k, (M.get(r.k) | 0) + r.n), new Map())].map(([k, n]) => ({ k, n })), over = plus.map(name).join(', '), line = over ? (s.ext[i].bt ? `Trop plein : fais le tri à droite, rien ne tombe d'ici là.` : `Ça déborde : ${over} va tomber à tes pieds.`) : view.msg || stepPocket.line(s, i);
  if (v.tiles.length > 1) { const b = h('button', 'dv-tidy', top, 'Ranger'); b.dataset.tidy = 1; } h('span', 'dv-msg' + (over || !view.ok ? ' bad' : ''), top, line);
  const row = h('div', 'dv-bag', box), grid = h('div', 'dv-grid', row); grid.dataset.drop = 'bag';
  for (let y = 0; y < GRID.h; y++) for (let x = 0; x < GRID.w; x++) { const c = h('i', x < v.W && y < v.H ? 'dv-c' : 'dv-c no', grid); c.style.gridColumn = x + 1; c.style.gridRow = y + 1; }
  for (const t of v.tiles) tile(grid, t, s, i, view, Q);
  if (v.H < GRID.h) h('p', 'dv-void', grid, v.bag ? 'Un plus grand sac offrirait ces cases.' : `${v.used ? '' : 'Tes poches sont vides. '}Un sac au dos ouvrirait ces cases.`).style.gridArea = `${v.H + 1} / 1 / 6 / 11`;
  if (v.flat.length + plus.length) { const f = h('div', 'dv-flat', row); f.title = 'Clés, papiers, et ce qui déborde';
    for (const { k, n } of plus) { const r = itemInfo(k), b = h('button', 'dv-f over' + (view.sel && view.sel.k === k ? ' sel' : ''), f); b.dataset.drag = k; b.setAttribute('aria-label', name({ k, n })); h('span', 'inv-ico', b).innerHTML = iconSvg(r.icon, r.mat); if (n > 1) h('em', 'inv-n', b, '×' + n); } // sans case, mais sous la main
    for (const { k, n } of v.flat) { const r = itemInfo(k), b = h('button', 'dv-f' + (view.sel && view.sel.k === k ? ' sel' : ''), f); b.dataset.drag = k; b.dataset.from = 'flat'; b.setAttribute('aria-label', r.label); h('span', 'inv-ico', b).innerHTML = iconSvg(r.icon, r.mat); if (n > 1) h('em', 'inv-n', b, '×' + n); } }
  return { v, grid };
}
// La case visée par un doigt pour un objet de w × h cases (son coin haut gauche), ou null hors de la grille.
drawGrid.at = (grid, x, y, w, ht) => {
  const q = grid.querySelector('.dv-c').getBoundingClientRect(), r = grid.getBoundingClientRect(), p = q.width + 2, cx = Math.round((x - q.left) / p - w / 2), cy = Math.round((y - 20 - q.top) / p - ht / 2); // l'objet flotte au-dessus du doigt
  return x < r.left - p || x > r.right + p || y < r.top - p || y > r.bottom + p ? null : [Math.max(0, Math.min(GRID.w - w, cx)), Math.max(0, Math.min(GRID.h - ht, cy))];
};
// L'ombre de l'objet tenu, sur les cases où il se poserait.
drawGrid.shade = (grid, at, w, ht) => { let f = grid.querySelector('.dv-foot'); if (!at) { if (f) f.remove(); return; } if (!f) f = h('i', 'dv-foot', grid); f.style.gridColumn = `${at[0] + 1}/span ${w}`; f.style.gridRow = `${at[1] + 1}/span ${ht}`; };
