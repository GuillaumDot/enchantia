// www/src/ui_inventory.js — Fenêtre Sac façon RPG mobile : héros 3D + emplacements | grille à rareté | fiche + comparaison stat par stat.
// Toucher = fiche, double-toucher = équiper / utiliser / ranger, glisser = déposer sur un emplacement, la ceinture ou le sac.
import { weaponStory } from './ui_forge.js'; import { ensureProgCss } from './ui_disc.js'; import { knackLine } from './knack.js';
import { getNpc } from './state.js';
import { buildEntityMesh } from './anim3d.js'; import { freeBody } from './body_reap.js';
import { iconSvg } from './ui_icons.js';
import { renderDoll, SLOT_FR } from './ui_inv_doll.js';
import { bindDrag } from './ui_inv_drag.js'; import { bagMap } from './bag_map.js'; import { getPhysique } from './ecology.js';
import { openReader, openWriter } from './ui_read.js';
import { ITEM_SLOTS, itemInfo, itemRarity, compareItem, listInventory, equipItem, unequipSlot, useItem, dropItem, grantStarterKit, setBelt } from './inventory.js';
import { freshnessOf } from './elem_decay.js'; import { stepPocket, sackless } from './pocket.js'; import { hasBag } from './surv_items.js'; import { craftRecipe } from './craft_book.js'; import { statusIcons, uiUrl } from './ui_status.js';
import { originOf, originText, ownerText } from './origin.js'; import { ownerOf } from './owner.js';

const h = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };
const FILTERS = [['all', 'Tout', 'material'], ['weapon', 'Armes', 'sword'], ['armor', 'Armures', 'gambeson'], ['care', 'Soins', 'care'], ['food', 'Vivres', 'food'], ['misc', 'Divers', 'ammo']];
const KIND_FR = { weapon: 'Arme', armor: 'Armure', care: 'Soin', food: 'Vivres', ammo: 'Munitions', material: 'Matériau', tool: 'Outil' };
const view = { sel: null, filter: 'all', armed: null, msg: '', ok: true };
const match = (r, f) => f === 'all' || r.kind === f || (f === 'misc' && (r.kind === 'ammo' || r.kind === 'material' || r.kind === 'tool'));
const FREE_MAX = 90; // cases libres dessinées au plus (une case = un kilo, bag_map.js)

export function refreshPlayerMesh(app) { // nouveau mesh à la même place : look recalculé depuis ext.gear
  const s = app.state, ctx = app.ctx; if (!ctx || !ctx.entityMeshes || s.playerIdx < 0) return null;
  const n = getNpc(s, s.playerIdx), old = ctx.entityMeshes.get(n.entityId);
  const m = buildEntityMesh(n, { beast: false, ext: s.ext[s.playerIdx], day: s.day, s });
  if (old) { m.position.copy(old.position); m.rotation.copy(old.rotation); m.scale.copy(old.scale); freeBody(old); }
  else m.position.set(n.gridX * 2, 0, n.gridY * 2);
  ctx.scene.add(m); ctx.entityMeshes.set(n.entityId, m);
  return m;
}

function act(el, app, fn) { // action -> message + rafraîchissement (mesh si l'équipement a changé)
  const r = fn() || {}; view.msg = r.msg || ''; view.ok = r.ok !== false; view.armed = null;
  if (r.gear) refreshPlayerMesh(app);
  renderInventory(el, app);
}
const label = (k) => itemInfo(k).label;

const tell = (s, o) => { if (s.net) s.net.tell(o); }; // invité d'une île : l'hôte refait le geste (online_host.js)
function doEquip(s, idx, key) {
  tell(s, { k: 'equip', key });
  const x = equipItem(s, idx, key);
  return { gear: x.ok, ok: x.ok, msg: x.ok ? `${label(key)} équipé` + (x.removed.length ? ` · ${x.removed.map(label).join(', ')} rangé` : '') : 'Impossible : objet manquant' };
}
function doUnequip(s, idx, slot) { tell(s, { k: 'strip', slot }); const x = unequipSlot(s, idx, slot); return { gear: x.ok, ok: x.ok, msg: x.ok ? `${label(x.key)} rangé dans le sac` : '' }; }
function doUse(s, idx, key, app, el) {
  if (!s.net || !/^(Lire|Écrire|Lancer)$/.test(itemInfo(key).use)) tell(s, { k: 'use', key });
  const r = itemInfo(key), x = useItem(s, idx, key);
  if (x.read || x.write) { if (app) { (x.read ? openReader(app, key) : openWriter(app)); if (app.readUi && el) app.readUi.onClose = () => { app.readUi.onClose = null; renderInventory(el, app); }; } return { ok: true, msg: '' }; } // écrits : ui_read.js (copie faite : le sac se redessine)
  if (x.ok && !listInventory(s, idx).some((i) => i.key === key) && view.sel === key) view.sel = null;
  return { ok: x.ok, gear: x.gear, msg: x.text || (x.ok ? `${r.label} : ${r.use.toLowerCase()} ✓` : 'Plus aucun exemplaire') };
}

function quick(el, app, key, from) { // double-toucher : l'action évidente
  const s = app.state, idx = s.playerIdx, r = itemInfo(key);
  if (from.startsWith('slot:')) return act(el, app, () => doUnequip(s, idx, from.slice(5)));
  if (from.startsWith('belt:') || r.use) return act(el, app, () => doUse(s, idx, key, app, el));
  if (r.slot) return act(el, app, () => doEquip(s, idx, key));
}

function drop(el, app, key, from, to) {
  const s = app.state, idx = s.playerIdx, [k, v] = to.split(':');
  if (k === 'slot') return act(el, app, () => doEquip(s, idx, key));
  if (k === 'belt') return act(el, app, () => { if (from.startsWith('belt:')) setBelt(s, idx, +from.slice(5), null); const x = setBelt(s, idx, +v, key); return { ok: x.ok, msg: x.ok ? `${label(key)} à la ceinture` : '' }; });
  if (from.startsWith('slot:')) return act(el, app, () => doUnequip(s, idx, from.slice(5)));
  if (from.startsWith('belt:')) return act(el, app, () => { setBelt(s, idx, +from.slice(5), null); return { msg: `${label(key)} retiré de la ceinture` }; });
}

function accept(key, from, to) {
  const r = itemInfo(key), [k, v] = to.split(':');
  if (k === 'slot') return r.slot === v && from !== to;
  if (k === 'belt') return !!r.use && from !== to;
  return k === 'bag' && from !== 'bag';
}

function cell(grid, r, s, idx, t) { // t = bloc de la carte du sac : la case grandit avec le poids de la pile
  const rar = itemRarity(r), c = h('button', 'inv-cell' + (r.equipped ? ' eq' : '') + (view.sel === r.key ? ' sel' : '') + (t && t.w * t.h > 1 ? ' big' : ''), grid);
  if (t && t.w * t.h > 1) { c.style.gridColumn = 'span ' + t.w; c.style.gridRow = 'span ' + t.h; h('small', 'inv-kg', c, String(t.kg).replace('.', ',') + ' kg'); }
  c.dataset.drag = r.key; c.style.setProperty('--rar', rar.color); c.setAttribute('aria-label', r.label);
  h('span', 'inv-ico', c).innerHTML = iconSvg(r.icon, r.mat);
  if (r.n > 1) h('em', 'inv-n', c, '×' + r.n);
  const fr = freshnessOf(s, idx, r.key); if (fr.perishable) { const [fi, fl] = statusIcons.foodBadge(fr.value), b = h('i', 'ui-badge-food inv-fresh', c); b.style.backgroundImage = `url(${uiUrl(fi)})`; b.title = fl; } // frais, rassis, avarié (elem_decay)
  if (r.equipped) h('i', 'inv-e', c, '✓');
  else if (r.slot) { const cmp = compareItem(s, idx, r.key), main = cmp && cmp.rows.find((x) => x.k === (r.kind === 'weapon' ? 'Dégâts' : 'Seuil')); if (main && main.up) h('i', 'inv-up ' + (main.up > 0 ? 'good' : 'bad'), c, main.up > 0 ? '▲' : '▼'); }
}

function bag(mid, s, idx, items) {
  const bar = h('div', 'inv-filters', mid), list = items.filter((r) => match(r, view.filter));
  for (const [k, lb, ic] of FILTERS) {
    const b = h('button', 'inv-tab' + (view.filter === k ? ' on' : ''), bar); b.dataset.f = k; b.title = lb;
    h('span', 'inv-ico', b).innerHTML = iconSvg(ic); h('span', 'inv-tl', b, lb);
  }
  const all = view.filter === 'all', M = bagMap(list, getPhysique(getNpc(s, idx, {})).carryKg), grid = h('div', 'inv-grid kg' + (all && M.over ? ' over' : ''), mid); grid.dataset.drop = 'bag';
  list.forEach((r, i) => cell(grid, r, s, idx, M.tiles[i]));
  if (all) for (let i = M.used; i < Math.min(M.used + M.free, M.used + FREE_MAX); i++) h('i', 'inv-cell empty' + (i >= M.heavyAt ? ' hv' : ''), grid); // la force qui reste ; en pointillé ambre, le pas alourdi
  const kg = list.reduce((a, r) => a + r.grams * r.n, 0), n = `${list.length} objet${list.length > 1 ? 's' : ''} · ${(kg / 1000).toFixed(1)} kg`;
  h('div', 'inv-foot muted', mid, all ? stepPocket.line(s, idx) || n + ` · une case = un kilo` + (M.over ? ` · surchargé de ${M.over} kg` : '') + '' : n);
  return bar;
}

function detail(box, el, app, s, idx, items) {
  const r = items.find((x) => x.key === view.sel), d = h('div', 'inv-detail', box);
  if (view.msg) h('p', 'inv-msg' + (view.ok ? '' : ' bad'), d, view.msg);
  if (!r) { h('p', 'muted', d, 'Sac vide.'); return; }
  const rar = itemRarity(r), top = h('div', 'inv-dt', d); top.style.setProperty('--rar', rar.color);
  h('span', 'inv-ico big', top).innerHTML = iconSvg(r.icon, r.mat);
  const tt = h('div', '', top); h('b', '', tt, r.label);
  h('div', 'inv-rar', tt, `${rar.label} · ${r.slot ? SLOT_FR[r.slot] : KIND_FR[r.kind]}` + (r.two ? ' · 2 mains' : '') + (r.q ? ` · Q${r.q}` : ''));
  if (r.kind === 'weapon') { ensureProgCss(); for (const [cls, txt] of weaponStory(s, idx, r.key)) h('div', 'wl ' + cls, tt, txt); } // nom gagné, vécu, poinçon, pièces (weapon_life.js)
  const kl = knackLine(s, idx, r.key); if (kl) { ensureProgCss(); h('div', 'wl kn', tt, kl); } // rang de pratique avec cet objet (knack.js)
  const cmp = r.slot && !r.equipped ? compareItem(s, idx, r.key) : null, rows = cmp ? cmp.rows : Object.keys(r.stats).map((k) => ({ k, a: r.stats[k] }));
  const tb = h('div', 'inv-rows', d);
  for (const x of rows) {
    const row = h('div', '', tb); h('span', 'muted', row, x.k); h('b', '', row, String(cmp ? r.stats[x.k] ?? 0 : x.a));
    if (cmp && x.d) h('i', x.up > 0 ? 'good' : 'bad', row, (x.d > 0 ? '+' : '') + x.d);
  }
  if (cmp) h('div', 'inv-vs muted', d, 'comparé à ' + (cmp.cur || 'rien'));
  h('div', 'muted inv-w', d, `Poids ${(r.grams / 1000).toFixed(1)} kg · ×${r.n}` + (r.equipped ? ' · porté' : ''));
  const og = originText(s, originOf(s, { idx, key: r.key })), ow = ownerOf(s, { idx, key: r.key }, idx); // d'où il vient ; à qui il est, s'il n'est pas à soi (origin.js, owner.js)
  if (og) h('div', 'muted inv-og', d, og); if (!ow.mine) h('div', 'inv-og bad', d, ownerText(s, ow));
  const btns = h('div', 'inv-btns', d);
  if (r.slot && !r.equipped) h('button', 'inv-go', btns, 'Équiper').onclick = () => act(el, app, () => doEquip(s, idx, r.key));
  if (r.equipped && r.slot) h('button', '', btns, 'Ranger').onclick = () => act(el, app, () => doUnequip(s, idx, ITEM_SLOTS.find((k) => s.ext[idx].gear[k] === r.key)));
  if (r.use) h('button', 'inv-go', btns, r.use).onclick = () => act(el, app, () => doUse(s, idx, r.key, app, el));
  if (/^(hide|pelt|sinew)$/.test(r.key) && sackless(s.ext[idx]) && hasBag.need(s.ext[idx].inv).vi >= 0) h('button', 'inv-go', btns, 'Faire un sac').onclick = () => act(el, app, () => { const vi = hasBag.need(s.ext[idx].inv).vi; tell(s, { k: 'make', id: 'hidebag', vi, n: 1 }); const x = craftRecipe(s, idx, 'hidebag', vi); if (x.ok) view.sel = 'hidebag'; return { gear: x.ok, ok: x.ok, msg: x.ok ? 'Un sac en peau de bête, au dos : tes mains sont libres' : 'Impossible : ingrédients manquants' }; }); // la recette de l'Atelier, sans quitter le Sac
  const put = (n) => act(el, app, () => { tell(s, { k: 'drop', key: r.key, n }); const was = r.equipped && r.n <= n, x = dropItem(s, idx, r.key, n); if (x.ok && r.n <= n) view.sel = null; return { gear: was, ok: x.ok, msg: x.ok ? `${r.label}${x.n > 1 ? ' ×' + x.n : ''} : posé à vos pieds` : '' }; });
  h('button', '', btns, 'Poser').onclick = () => put(1); // rien n'est détruit : l'objet reste au sol, visible, à reprendre (ground.js)
  if (r.n > 1) h('button', '', btns, 'Tout poser').onclick = () => put(r.n);
}

export function renderInventory(el, app) {
  el.replaceChildren();
  const s = app.state, idx = s.playerIdx; if (idx < 0) return el;
  if (grantStarterKit(s, idx)) refreshPlayerMesh(app);
  const items = listInventory(s, idx), wrap = h('div', 'inv-wrap', el);
  if (!items.some((x) => x.key === view.sel)) view.sel = (items.find((x) => x.equipped) || items[0] || {}).key || null; // rien de choisi : l'objet en main est déjà ouvert à droite
  renderDoll(h('div', 'inv-left', wrap), app, view);
  const bar = bag(h('div', 'inv-mid', wrap), s, idx, items);
  bar.onclick = (e) => { const b = e.target.closest('[data-f]'); if (b) { view.filter = b.dataset.f; renderInventory(el, app); } };
  detail(h('div', 'inv-right', wrap), el, app, s, idx, items);
  bindDrag(wrap, {
    accept, onDrop: (k, f, t) => drop(el, app, k, f, t),
    onTap: (k) => { view.sel = k; view.armed = null; view.msg = ''; renderInventory(el, app); },
    onDouble: (k, f) => quick(el, app, k, f)
  });
  return el;
}
