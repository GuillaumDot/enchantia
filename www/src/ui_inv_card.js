// www/src/ui_inv_card.js — L'objet choisi : sous la grille, une bande (nom à la couleur de sa rareté, ce qu'il vaut, l'écart avec ce qu'on
// porte, ce qu'on peut en faire) ; toucher l'image ouvre la fiche entière (chaque chiffre, son histoire, d'où il vient, à qui il est).
import { weaponStory } from './ui_forge.js'; import { ensureProgCss } from './ui_disc.js'; import { knackLine } from './knack.js';
import { iconSvg } from './ui_icons.js';
import { itemInfo, itemRarity, compareItem } from './inventory.js';
import { SLOT_FR } from './ui_inv_doll.js';
import { originOf, originText, ownerText } from './origin.js'; import { ownerOf } from './owner.js';

const h = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };
const KIND_FR = { weapon: 'Arme', armor: 'Armure', care: 'Soin', food: 'Vivres', ammo: 'Munitions', material: 'Matériau', tool: 'Outil' }, MAIN = { weapon: ['Dégâts', 'Précision', 'Portée'], armor: ['Seuil', 'Réduction', 'Couverture', 'Cases'] };
const kg = (g) => (g / 1000).toFixed(g < 1000 ? 2 : 1).replace('.', ',').replace(/,0+$|0$/, '') + ' kg';

const what = (r) => [r.slot ? SLOT_FR[r.slot] : KIND_FR[r.kind], r.two && 'à deux mains', r.q && 'qualité ' + r.q, (r.n > 1 ? '×' + r.n + ' · ' : '') + kg(r.grams * r.n)].filter(Boolean).join(' · ');
const gap = (x) => (x && x.d ? h('i', x.up > 0 ? 'good' : 'bad', null, (x.d > 0 ? '+' : '') + String(x.d).replace('.', ',')) : null);

// r : objet choisi (listInventory) ; acts : [[libellé, fonction, principal ?]…].
export function drawCard(box, s, i, r, acts, view, again) {
  const d = h('div', 'dv-card', box); if (!r) { h('p', 'muted', d, 'Touche un objet pour voir ce qu\'il vaut. Glisse-le pour le porter, le ranger ou le mettre à la ceinture.'); return d; }
  const rar = itemRarity(r), cmp = r.slot && !r.equipped ? compareItem(s, i, r.key) : null; d.style.setProperty('--rar', rar.color);
  const pic = h('button', 'dv-pic', d); h('span', 'inv-ico', pic).innerHTML = iconSvg(r.icon, r.mat); h('i', 'dv-i', pic, 'i'); pic.setAttribute('aria-label', 'Toute la fiche'); pic.onclick = () => { view.full = !view.full; again(); };
  const t = h('div', 'dv-say', d); h('b', '', t, r.label); h('small', '', t, what(r)); const line = h('p', '', t);
  const keys = Object.keys(r.stats), top = (MAIN[r.kind] || []).filter((k) => keys.includes(k)), list = top.length ? top : keys.slice(0, 2);
  for (const k of list) { const c = h('span', '', line, k + ' '); h('b', '', c, String(r.stats[k])); const g = gap(cmp && cmp.rows.find((x) => x.k === k)); if (g) c.append(' ', g); }
  if (cmp && cmp.cur) h('span', 'muted', line, 'contre ' + cmp.cur.toLowerCase());
  const bt = h('div', 'dv-btns', d); for (const [lb, fn, go] of acts) h('button', go ? 'inv-go' : '', bt, lb).onclick = fn;
  if (view.full) full(box, s, i, r, cmp, rar, view, again);
  return d;
}

function full(box, s, i, r, cmp, rar, view, again) {
  const d = h('div', 'dv-full', box); d.style.setProperty('--rar', rar.color); d.onclick = () => { view.full = false; again(); };
  h('b', 'dv-fn', d, r.label); h('small', '', d, `${rar.label} · ${what(r)}`); const tb = h('div', 'inv-rows', d);
  for (const k of Object.keys(r.stats)) { const row = h('div', '', tb); h('span', 'muted', row, k); h('b', '', row, String(r.stats[k])); const g = gap(cmp && cmp.rows.find((x) => x.k === k)); if (g) row.append(g); }
  if (cmp) h('small', 'muted', d, 'L\'écart est avec ' + (cmp.cur ? cmp.cur.toLowerCase() : 'rien : cette place est vide') + '.');
  if (r.kind === 'weapon') { ensureProgCss(); for (const [cls, txt] of weaponStory(s, i, r.key)) h('div', 'wl ' + cls, d, txt); } // nom gagné, vécu, poinçon, pièces (weapon_life.js)
  const kl = knackLine(s, i, r.key); if (kl) { ensureProgCss(); h('div', 'wl kn', d, kl); } // rang de pratique avec cet objet (knack.js)
  const og = originText(s, originOf(s, { idx: i, key: r.key })), ow = ownerOf(s, { idx: i, key: r.key }, i); // d'où il vient ; à qui il est, s'il n'est pas à soi (origin.js, owner.js)
  if (og) h('div', 'muted inv-og', d, og); if (!ow.mine) h('div', 'inv-og bad', d, ownerText(s, ow));
  h('small', 'muted', d, 'Toucher pour fermer');
}
