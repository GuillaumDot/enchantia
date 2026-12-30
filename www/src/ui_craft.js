// www/src/ui_craft.js — Fenêtre Atelier : catégories, liste des recettes (fabricables d'abord), fiche avec aperçu du résultat,
// ingrédients possédés / manquants (et où les trouver), choix du matériau, bouton Fabriquer en un tap. Même style que le Sac.
import { iconSvg } from './ui_icons.js';
import { itemInfo } from './inventory.js';
import { CRAFT_CATS, BENCH_FR, listRecipes, variantStatus, craftRecipe } from './craft_book.js';

const h = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };
const view = { cat: 'all', sel: null, vi: {}, only: false, msg: '', ok: true };
const ico = (p, cls, id, mat) => { const e = h('span', 'inv-ico' + cls, p); e.innerHTML = iconSvg(id, mat); return e; };

function card(grid, el, app, x, on) { // tuile recette : icône, nom, état (prêt ×n / manque k) ; on = la recette montrée à droite
  const { r, st } = x, va = r.vars[view.vi[r.id] ?? x.best];
  const c = h('button', 'inv-cell cr-cell' + (st.ok ? ' ok' : '') + (on ? ' sel' : ''), grid);
  ico(c, '', r.icon, va.mat); h('span', 'inv-nm', c, r.label);
  h('em', 'cr-st ' + (st.ok ? 'ok' : 'no'), c, st.ok ? `✓ ×${st.times}` : `manque ${st.missing}`);
  c.onclick = () => { view.sel = r.id; if (view.vi[r.id] == null) view.vi[r.id] = x.best; view.msg = ''; renderCraft(el, app); };
}

function detail(box, el, app, s, idx, x) {
  const d = h('div', 'inv-detail cr-detail', box);
  if (!x) {
    h('b', 'cr-how', d, 'Comment fabriquer');
    h('p', 'muted', d, 'Choisissez une autre catégorie en haut.');
    return;
  }
  const { r } = x, vi = view.vi[r.id] ?? x.best, va = r.vars[vi], inv = s.ext[idx].inv, st = variantStatus(inv, va);
  const info = itemInfo(va.out), top = h('div', 'inv-dt', d); ico(top, ' big', r.icon, va.mat);
  const tt = h('div', '', top); h('b', '', tt, r.cat === 'weapon' || r.cat === 'armor' ? info.label : r.label);
  h('div', 'muted', tt, (BENCH_FR[r.bench] || r.bench) + (va.n > 1 ? ` · donne ×${va.n}` : '') + (r.note ? ' · ' + r.note : ''));
  if (r.vars.length > 1) { // matériau / base : puces, les possibles en vert
    const ch = h('div', 'inv-filters cr-vars', d);
    r.vars.forEach((w, i) => { const b = h('button', 'chip' + (i === vi ? ' on' : '') + (variantStatus(inv, w).ok ? ' can' : ''), ch, w.tag); b.onclick = () => { view.vi[r.id] = i; view.msg = ''; renderCraft(el, app); }; });
  }
  const stats = va.stats || info.stats, tb = h('div', 'inv-stats', d);
  for (const k in stats) { const row = h('div', '', tb); h('span', 'muted', row, k); h('b', '', row, String(stats[k])); }
  h('div', 'cr-h', d, 'Ingrédients');
  const ul = h('div', 'cr-ing', d);
  for (const g of st.rows) {
    const row = h('div', 'cr-row ' + (g.ok ? 'ok' : 'no'), ul); ico(row, '', itemInfo(g.k).icon);
    const t = h('div', 'cr-it', row); h('span', '', t, g.label); if (g.where) h('small', '', t, g.where);
    h('b', '', row, `${Math.min(g.have, 999)} / ${g.need}`);
  }
  const btns = h('div', 'inv-btns', d), go = h('button', 'inv-go cr-go', btns, st.ok ? 'Fabriquer' : `Il manque ${st.missing} ingrédient${st.missing > 1 ? 's' : ''}`);
  go.disabled = !st.ok;
  const make = (n) => { if (s.net) s.net.tell({ k: 'make', id: r.id, vi, n }); const res = craftRecipe(s, idx, r.id, vi, n); view.ok = res.ok; view.msg = res.ok ? `${res.label}${res.n > 1 ? ' ×' + res.n : ''}${res.q || ''} → rangé dans le Sac` : res.reason === 'burnt' ? 'Brûlé ! Le repas part en fumée (cuisine de novice).' : 'Impossible : ingrédients manquants'; renderCraft(el, app); };
  go.onclick = () => make(1);
  if (st.times > 1) h('button', '', btns, `Tout (×${Math.min(st.times, 20)})`).onclick = () => make(Math.min(st.times, 20));
}

export function renderCraft(el, app) {
  el.replaceChildren();
  const s = app.state, idx = s.playerIdx; if (idx < 0) return el;
  if (!s.ext[idx]) s.ext[idx] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 };
  const all = listRecipes(s, idx, view.cat), wrap = h('div', 'cr-wrap', el), mid = h('div', 'cr-mid', wrap);
  const bar = h('div', 'inv-filters', mid);
  for (const [k, label] of CRAFT_CATS) { const b = h('button', 'chip' + (view.cat === k ? ' on' : ''), bar, label); b.onclick = () => { view.cat = k; view.msg = ''; renderCraft(el, app); }; }
  const only = h('button', 'chip cr-only' + (view.only ? ' on' : ''), bar, '✓ Fabricables'); only.onclick = () => { view.only = !view.only; renderCraft(el, app); };
  if (view.msg) h('p', 'inv-msg' + (view.ok ? '' : ' bad'), mid, view.msg);
  const grid = h('div', 'inv-grid', mid), list = all.filter((x) => !view.only || x.st.ok).sort((a, b) => (b.st.ok - a.st.ok) || (a.st.missing - b.st.missing)); // ce qu'on peut faire d'abord, puis le plus près d'être faisable
  const cur = list.find((x) => x.r.id === view.sel) || list[0] || null; // rien de choisi : la première recette est déjà ouverte, son bouton Fabriquer prêt
  for (const x of list) card(grid, el, app, x, x === cur);
  if (!grid.children.length) h('p', 'muted', grid, view.only ? 'Rien de fabricable ici pour l\'instant : décochez « ✓ Fabricables » pour voir ce qu\'il manque.' : 'Aucune recette.');
  detail(h('div', 'cr-right', wrap), el, app, s, idx, cur);
  return el;
}
renderCraft.view = view;
