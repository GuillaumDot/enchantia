// www/src/ui_inventory.js — Fenêtre Sac : poupée d'équipement (4 emplacements), grille tactile filtrable, fiche objet + comparaison.
// Équiper / retirer reconstruit le mesh du héros : l'arme, le bouclier, le casque et l'armure se voient en jeu dès la fermeture.
import { getNpc } from './state.js';
import { buildEntityMesh } from './anim3d.js';
import { iconSvg } from './ui_icons.js';
import { ITEM_SLOTS, itemInfo, listInventory, gearStats, equipItem, unequipSlot, useItem, dropItem, grantStarterKit } from './inventory.js';

const h = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };
const SLOT_FR = { weapon: 'Main droite', off: 'Main gauche', head: 'Tête', armor: 'Corps' };
const FILTERS = [['all', 'Tout'], ['weapon', 'Armes'], ['armor', 'Armures'], ['care', 'Soins'], ['food', 'Vivres'], ['misc', 'Divers']];
const view = { sel: null, filter: 'all', armed: null, msg: '' };
const ico = (p, cls, id, mat) => { const e = h('span', 'inv-ico' + cls, p); if (id) e.innerHTML = iconSvg(id, mat); return e; };
const match = (r, f) => f === 'all' || r.kind === f || (f === 'misc' && (r.kind === 'ammo' || r.kind === 'material'));

export function refreshPlayerMesh(app) { // nouveau mesh à la même place : look recalculé depuis ext.gear
  const s = app.state, ctx = app.ctx; if (!ctx || !ctx.entityMeshes || s.playerIdx < 0) return null;
  const n = getNpc(s, s.playerIdx), old = ctx.entityMeshes.get(n.entityId);
  const m = buildEntityMesh(n, { beast: false, ext: s.ext[s.playerIdx] });
  if (old) { m.position.copy(old.position); m.rotation.copy(old.rotation); m.scale.copy(old.scale); ctx.scene.remove(old); }
  else m.position.set(n.gridX * 2, 0, n.gridY * 2);
  ctx.scene.add(m); ctx.entityMeshes.set(n.entityId, m);
  return m;
}

function act(el, app, fn) { // action -> message + rafraîchissement (mesh si l'équipement a changé)
  const r = fn(); view.msg = r.msg || ''; view.armed = null;
  if (r.gear) refreshPlayerMesh(app);
  renderInventory(el, app);
}

function doll(box, el, app, g) {
  const d = h('div', 'inv-doll', box);
  h('i', 'inv-body', d);
  for (const slot of ITEM_SLOTS) {
    const key = g[slot] && g[slot] !== 'fists' ? g[slot] : null, info = key && itemInfo(key);
    const b = h('button', 'inv-slot inv-' + slot + (key ? ' full' : '') + (key && view.sel === key ? ' sel' : ''), d);
    ico(b, '', info ? info.icon : slot === 'weapon' ? 'fists' : null, info && info.mat);
    h('span', 'inv-sl', b, info ? info.label : SLOT_FR[slot]);
    b.onclick = () => { view.sel = key; renderInventory(el, app); };
  }
}

function stats(box, st) {
  const t = h('div', 'inv-stats', box);
  for (const [k, v] of [['Dégâts', st.dmg], ['Portée', st.range], ['Armure', `${st.dt} · ${Math.round(st.dr * 100)} %`], ['Charge', (st.grams / 1000).toFixed(1) + ' kg']]) {
    const r = h('div', '', t); h('span', 'muted', r, k); h('b', '', r, String(v));
  }
}

function compare(info, g) { // écart avec l'objet porté sur le même emplacement (clé principale)
  const cur = g[info.slot] && g[info.slot] !== 'fists' ? itemInfo(g[info.slot]) : null, k = info.kind === 'weapon' ? 'Dégâts' : 'Seuil';
  const a = parseFloat(info.stats[k]) || 0, b = cur ? parseFloat(cur.stats[k]) || 0 : info.kind === 'weapon' ? 5 : 0;
  return a === b ? null : `${k} ${a > b ? '+' : ''}${a - b} vs ${cur ? cur.label : 'rien'}`;
}

function detail(box, el, app, s, idx, items, g) {
  const r = items.find((x) => x.key === view.sel), d = h('div', 'inv-detail', box);
  if (!r) { h('p', 'muted', d, 'Touchez un objet pour le voir. Les objets équipés apparaissent sur votre personnage.'); return; }
  const top = h('div', 'inv-dt', d); ico(top, ' big', r.icon, r.mat);
  const tt = h('div', '', top); h('b', '', tt, r.label); h('div', 'muted', tt, (r.slot ? SLOT_FR[r.slot] : r.kind === 'material' ? 'Matériau' : 'Consommable') + ` · ×${r.n}` + (r.q ? ` · Q${r.q}` : ''));
  const tb = h('div', 'inv-stats', d);
  for (const k in r.stats) { const row = h('div', '', tb); h('span', 'muted', row, k); h('b', '', row, String(r.stats[k])); }
  h('div', 'muted', d, `Poids ${(r.grams / 1000).toFixed(1)} kg` + (r.two ? ' · deux mains' : ''));
  const cmp = r.slot && !r.equipped && compare(r, g); if (cmp) h('div', 'inv-cmp ' + (cmp.includes('+') ? 'up' : 'down'), d, cmp);
  const btns = h('div', 'inv-btns', d);
  if (r.slot && !r.equipped) h('button', 'inv-go', btns, 'Équiper').onclick = () => act(el, app, () => { const x = equipItem(s, idx, r.key); return { gear: x.ok, msg: x.ok ? `${r.label} équipé` + (x.removed.length ? ` (${x.removed.map((k) => itemInfo(k).label).join(', ')} rangé)` : '') : 'Impossible' }; });
  if (r.equipped) h('button', '', btns, 'Retirer').onclick = () => act(el, app, () => { const sl = ITEM_SLOTS.find((k) => g[k] === r.key), x = unequipSlot(s, idx, sl); return { gear: x.ok, msg: x.ok ? `${r.label} rangé` : '' }; });
  if (r.use) h('button', 'inv-go', btns, r.use).onclick = () => act(el, app, () => { const x = useItem(s, idx, r.key); if (x.ok && r.n <= 1) view.sel = null; return { msg: x.ok ? `${r.label} : ${r.use.toLowerCase()} ✓` : 'Impossible' }; });
  const drop = h('button', 'danger', btns, view.armed === r.key ? 'Confirmer ?' : 'Jeter');
  drop.onclick = () => {
    if (view.armed !== r.key) { view.armed = r.key; drop.textContent = 'Confirmer ?'; return; }
    act(el, app, () => { const was = r.equipped && r.n <= 1, x = dropItem(s, idx, r.key); if (x.ok && r.n <= 1) view.sel = null; return { gear: was, msg: x.ok ? `${r.label} jeté` : '' }; });
  };
}

export function renderInventory(el, app) {
  el.replaceChildren();
  const s = app.state, idx = s.playerIdx; if (idx < 0) return el;
  if (grantStarterKit(s, idx)) refreshPlayerMesh(app);
  const g = s.ext[idx].gear, items = listInventory(s, idx), wrap = h('div', 'inv-wrap', el);
  const left = h('div', 'inv-left', wrap); doll(left, el, app, g); stats(left, gearStats(s, idx));
  const mid = h('div', 'inv-mid', wrap), bar = h('div', 'inv-filters', mid);
  for (const [k, label] of FILTERS) { const b = h('button', 'chip' + (view.filter === k ? ' on' : ''), bar, label); b.onclick = () => { view.filter = k; renderInventory(el, app); }; }
  const grid = h('div', 'inv-grid', mid);
  for (const r of items) {
    if (!match(r, view.filter)) continue;
    const c = h('button', 'inv-cell' + (r.equipped ? ' eq' : '') + (view.sel === r.key ? ' sel' : ''), grid);
    ico(c, '', r.icon, r.mat); h('span', 'inv-nm', c, r.label);
    if (r.n > 1) h('em', 'inv-n', c, '×' + r.n);
    if (r.equipped) h('i', 'inv-e', c, 'É');
    c.onclick = () => { view.sel = r.key; view.armed = null; renderInventory(el, app); };
  }
  if (!grid.children.length) h('p', 'muted', grid, 'Rien ici.');
  if (view.msg) h('p', 'inv-msg', mid, view.msg);
  detail(h('div', 'inv-right', wrap), el, app, s, idx, items, g);
  return el;
}
