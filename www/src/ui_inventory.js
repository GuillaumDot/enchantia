// www/src/ui_inventory.js — L'inventaire, façon Diablo : à gauche le personnage, ce qu'il porte et ses trois jeux d'armes ; à droite son sac, une
// vraie grille ; dessous, l'objet choisi. Toucher = voir ; double-toucher = porter, utiliser ou ranger ; glisser = poser où l'on veut.
// Le sac est une pièce d'équipement (bags.js) : l'ôter ou en changer, c'est changer de cases ; ce qui ne tient plus tombe aux pieds.
import { getNpc } from './state.js';
import { buildEntityMesh } from './anim3d.js'; import { freeBody } from './body_reap.js';
import { renderDoll } from './ui_inv_doll.js';
import { drawGrid } from './ui_inv_grid.js'; import { drawCard } from './ui_inv_card.js';
import { bindDrag } from './ui_inv_drag.js';
import { openReader, openWriter } from './ui_read.js';
import { itemInfo, listInventory, equipItem as equip0, unequipSlot as strip0, useItem as use0, dropItem as drop0, grantStarterKit, setBelt as belt0, beltState } from './inventory.js';
import { isCloth, garb } from './textile.js'; import { isBag } from './bags.js'; import { openBag, fitsWith, settleBag } from './bag_fit.js'; import { drawSet, setsOf } from './gear_sets.js';
import { stepPocket, sackless } from './pocket.js'; import { hasBag } from './surv_items.js'; import { craftRecipe } from './craft_book.js';

// Invité d'une île : chaque geste du sac est dit à l'hôte, qui le refait (online_host.DO) ; sans cela il l'effacerait une demi-seconde plus tard.
const told = (f, q) => (s, i, ...a) => { const o = s.net && q(...a); if (o) s.net.tell(o); return f(s, i, ...a); };
const equipItem = told(equip0, (key) => ({ k: 'equip', key })), unequipSlot = told(strip0, (slot) => ({ k: 'strip', slot })), dropItem = told(drop0, (key, n) => ({ k: 'drop', key, n })), setBelt = told(belt0, (j, key) => ({ k: 'belt', j, key }));
const useItem = told(use0, (key) => !/^(Lire|Écrire|Lancer)$/.test(itemInfo(key).use) && { k: 'use', key }), makeIt = told(craftRecipe, (id, vi) => ({ k: 'make', id, vi, n: 1 })), slide = told(openBag.move, (key, j, x, y) => ({ k: 'tile', key, j, x, y }));
const takeSet = told(drawSet.at, (j) => ({ k: 'set', j })), putSet = told(drawSet.put, (j, slot, key) => ({ k: 'set', j, slot, key })), keepSets = told(setsOf.keep, () => ({ k: 'set' }));

const h = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };
const view = { sel: null, msg: '', ok: true, full: false, sure: '' }; // sel : { k, from, j } ; sure : geste à confirmer (ôter un sac plein)

export function refreshPlayerMesh(app) { // nouveau mesh à la même place : look recalculé depuis ext.gear
  const s = app.state, ctx = app.ctx; if (!ctx || !ctx.entityMeshes || s.playerIdx < 0) return null;
  const n = getNpc(s, s.playerIdx), old = ctx.entityMeshes.get(n.entityId);
  const m = buildEntityMesh(n, { beast: false, ext: s.ext[s.playerIdx], day: s.day, s });
  if (old) { m.position.copy(old.position); m.rotation.copy(old.rotation); m.scale.copy(old.scale); freeBody(old); }
  else m.position.set(n.gridX * 2, 0, n.gridY * 2);
  ctx.scene.add(m); ctx.entityMeshes.set(n.entityId, m);
  return m;
}

const label = (k) => itemInfo(k).label, low = (k) => label(k).toLowerCase(), done = (msg, sel, gear = true) => ({ gear, ok: true, msg, sel }), nope = (msg) => ({ ok: false, msg });
function act(el, app, fn) { // un geste -> son message, puis l'écran redessiné (et le corps, si l'équipement a changé)
  const r = fn() || {}; view.msg = r.msg || ''; view.ok = r.ok !== false; if (!r.sure) view.sure = ''; if (r.sel !== undefined) view.sel = r.sel;
  if (r.gear) refreshPlayerMesh(app); renderInventory(el, app);
}

// Changer de sac, ou l'ôter (key vide) : s'il doit en tomber quelque chose, on le dit et on attend un second toucher.
function changeBag(s, i, key) {
  const all = fitsWith(s, i, null, key); if (!all && view.sure !== 'bag' + key) { view.sure = 'bag' + key; return { ok: false, sure: 1, msg: key ? `${label(key)} : trop petit, le reste tombera à tes pieds. Encore une fois pour changer.` : 'Sans lui, presque tout tombera à tes pieds. Encore une fois pour l\'ôter.' }; }
  const x = key ? equipItem(s, i, key) : unequipSlot(s, i, 'bag'); if (!x.ok) return nope('Impossible.'); const o = stepPocket(s, i);
  return done(o && o.length ? stepPocket.said(o, key) : key ? `${label(key)} : sur ton dos` : `${label(x.key)} ôté`, { k: key || x.key, from: key ? 'slot:bag' : 'bag' });
}
function wear(s, i, key) { // porter : arme et bouclier en main, armure, casque, habit, sac
  const r = itemInfo(key); if (isBag(key)) return changeBag(s, i, key); if (isCloth(key)) return use(s, i, key);
  const x = equipItem(s, i, key); return x.ok ? done(`${r.label} : ${r.slot === 'weapon' || r.slot === 'off' ? 'en main' : 'sur toi'}` + (x.removed.length ? ` ; ${x.removed.map(low).join(' et ')} au sac` : ''), { k: key, from: 'slot:' + r.slot }) : nope('Tu ne l\'as plus.');
}
function use(s, i, key, app, el) {
  const r = itemInfo(key), x = useItem(s, i, key);
  if (x.read || x.write) { if (app) { (x.read ? openReader(app, key) : openWriter(app)); if (app.readUi && el) app.readUi.onClose = () => { app.readUi.onClose = null; renderInventory(el, app); }; } return { ok: true, msg: '' }; } // écrits : ui_read.js (copie faite : le sac se redessine)
  return { ok: x.ok, gear: x.gear, msg: x.text || (x.ok ? `${r.label} : ${r.use.toLowerCase()} ✓` : 'Plus aucun exemplaire'), ...(isCloth(key) && x.ok ? { sel: { k: key, from: x.off ? 'bag' : 'cloth:' + garb(key.slice(3)).at } } : {}) };
}
function swap(s, i, j) { const x = takeSet(s, i, j), q = setsOf(s, i).find((r) => r.on); return x.ok ? done(q ? `${q.fr} : en main` : 'Mains nues', q ? { k: q.w || q.off, from: q.w ? 'slot:weapon' : 'slot:off' } : null) : nope(x.why); }
function hang(s, i, key, from, j) { // à la ceinture ou dans le dos : au rang j, sinon au premier qui convient (un bouclier ne va pas avec une arme à deux mains)
  keepSets(s, i); const { L, a } = setsOf.all(s, i), n = itemInfo(key).slot === 'off' ? 1 : 0, two = (q) => !!L[q][0] && !!itemInfo(L[q][0]).two, R = [0, 1, 2].filter((q) => q !== a), held = from.startsWith('slot:');
  const to = j ?? (n ? R.find((q) => L[q][1] === key) ?? R.find((q) => L[q][0] && !two(q) && !L[q][1]) ?? R.find((q) => !L[q][0]) ?? R.find((q) => !two(q)) : R.find((q) => !L[q][0]) ?? R[1]);
  if (to === undefined) return nope('Tes autres armes se tiennent à deux mains : pas de bras pour un bouclier.'); if (!held && !n && s.ext[i].gear.weapon === key) return nope('Tu en as déjà une en main.'); if (held) unequipSlot(s, i, n ? 'off' : 'weapon');
  const x = putSet(s, i, to, n ? 'off' : 'weapon', key); return x.ok ? done(`${label(key)} : à portée de main`, { k: key, from: `set:${to}:${n ? 'off' : 'weapon'}` }) : nope(x.why);
}
function away(s, i, key, from) { // retour au sac
  const [k, a, b] = from.split(':'); if (k === 'belt') { setBelt(s, i, +a, null); return done(`${label(key)} : au sac`, { k: key, from: 'bag' }, false); }
  if (k === 'cloth') return use(s, i, key); if (k === 'set') { const x = putSet(s, i, +a, b, ''); return x.ok ? done(`${label(key)} : au sac`, { k: key, from: 'bag' }) : nope(x.why); }
  if (a === 'bag') return changeBag(s, i, ''); if (a === 'weapon' || a === 'off') keepSets(s, i); const x = unequipSlot(s, i, a); return x.ok ? done(`${label(x.key)} : au sac`, { k: x.key, from: 'bag' }) : nope('Rien à ranger.');
}

function accept(key, from, to) {
  const r = itemInfo(key), [k, a, b] = to.split(':'); if (to === from) return to === 'bag'; if (from === 'flat') return false;
  if (k === 'slot') return r.slot === a; if (k === 'set') return r.slot === b; if (k === 'belt') return !!r.use && !isCloth(key); if (k === 'cloth') return isCloth(key);
  return k === 'bag';
}
function drop(el, app, key, from, to, p) {
  const s = app.state, i = s.playerIdx, [k, a] = to.split(':');
  act(el, app, () => {
    if (k === 'bag') { const c = p && drawGrid.at(p.hot, p.x, p.y, +p.src.dataset.w || 1, +p.src.dataset.h || 1), r = from === 'bag' ? null : away(s, i, key, from); if (c && (!r || r.ok)) slide(s, i, key, from === 'bag' ? p.src.dataset.j | 0 : 0, c[0], c[1]); return r || { sel: { k: key, from: 'bag', j: p.src.dataset.j | 0 } }; }
    if (k === 'belt') { if (from.startsWith('belt:')) setBelt(s, i, +from.slice(5), null); const x = setBelt(s, i, +a, key); return x.ok ? done(`${label(key)} : à la ceinture`, { k: key, from: to }, false) : nope('Ça ne tient pas à la ceinture.'); }
    if (k === 'set') return hang(s, i, key, from, +a); if (from.startsWith('set:') && itemInfo(key).slot === 'weapon') return swap(s, i, +from.split(':')[1]); return k === 'cloth' ? use(s, i, key) : wear(s, i, key);
  });
}
function quick(el, app, key, from) { // double-toucher : l'action évidente
  const s = app.state, i = s.playerIdx, r = itemInfo(key);
  act(el, app, () => (from.startsWith('set:') ? swap(s, i, +from.split(':')[1]) : from.startsWith('slot:') || from.startsWith('cloth:') ? away(s, i, key, from) : r.slot && !isCloth(key) ? wear(s, i, key) : r.use ? use(s, i, key, app, el) : {}));
}

// Ce qu'on peut faire de l'objet choisi : [[libellé, geste, principal ?]…].
function acts(el, app, s, i, r, from) {
  const out = [], go = (lb, fn, main) => out.push([lb, () => act(el, app, fn), main]), arm = r.slot === 'weapon' || r.slot === 'off', k = r.key, at = from.split(':');
  if (at[0] === 'set') go('Prendre en main', () => swap(s, i, +at[1]), 1); else if (at[0] === 'cloth') go('Ôter', () => use(s, i, k), 1);
  else if (at[0] === 'slot') { if (arm) go('À la ceinture', () => hang(s, i, k, from)); go(at[1] === 'bag' ? 'Ôter' : 'Au sac', () => away(s, i, k, from), !arm); }
  else if (isCloth(k)) go('Enfiler', () => use(s, i, k), 1); else if (r.slot) { go(arm ? 'En main' : 'Porter', () => wear(s, i, k), 1); if (arm) go('À la ceinture', () => hang(s, i, k, from)); }
  if (r.use && !isCloth(k)) { go(r.use, () => use(s, i, k, app, el), 1); if (at[0] !== 'belt' && from !== 'flat') go('À la ceinture', () => { const b = beltState(s, i), j = b[0] ? (b[1] ? 0 : 1) : 0; return setBelt(s, i, j, k).ok ? done(`${label(k)} : à la ceinture`, { k, from: 'belt:' + j }, false) : nope('Ça ne tient pas à la ceinture.'); }); }
  if (at[0] === 'set' || at[0] === 'belt') go('Au sac', () => away(s, i, k, from));
  if (/^(hide|pelt|sinew)$/.test(k) && sackless(s.ext[i]) && hasBag.need(s.ext[i].inv).vi >= 0) go('Faire un sac', () => { const x = makeIt(s, i, 'hidebag', hasBag.need(s.ext[i].inv).vi); return x.ok ? done('Un sac en peau de bête, sur ton dos', { k: 'hidebag', from: 'slot:bag' }) : nope('Il manque quelque chose.'); }, 1); // la recette de l'Atelier, sans quitter le sac
  const put = (n) => () => { const was = r.equipped && r.n <= n, x = dropItem(s, i, k, n); return x.ok ? { ok: true, gear: was, msg: `${r.label}${x.n > 1 ? ' ×' + x.n : ''} : à tes pieds` } : nope(''); }; // rien n'est détruit : au sol, visible, à reprendre (ground.js)
  if (k !== 'copper' && !(at[1] === 'bag' && at[0] === 'slot')) { go('Poser', put(1)); if (r.n > 1) go('Tout poser', put(r.n)); }
  return out;
}

export function renderInventory(el, app) {
  el.replaceChildren(); const s = app.state, i = s.playerIdx; if (i < 0) return el;
  if (grantStarterKit(s, i)) refreshPlayerMesh(app); if (settleBag(s, i)) refreshPlayerMesh(app);
  const items = listInventory(s, i), wrap = h('div', 'dv-wrap', el), again = () => renderInventory(el, app); let r = view.sel && items.find((x) => x.key === view.sel.k); if (!r) { view.sel = null; view.full = false; }
  renderDoll(h('div', 'dv-left', wrap), app, view); const right = h('div', 'dv-right', wrap), { grid } = drawGrid(right, s, i, view);
  drawCard(right, s, i, r && { ...r, equipped: /^(slot|cloth)/.test(view.sel.from) }, r ? acts(el, app, s, i, r, view.sel.from) : [], view, again);
  wrap.addEventListener('click', (e) => { const b = e.target.closest('[data-set],[data-tidy]'); if (!b) return; if (b.dataset.tidy) act(el, app, () => { openBag.tidy(s, i); return { ok: true, msg: 'Tout est rangé, du plus grand au plus petit' }; }); else act(el, app, () => swap(s, i, +b.dataset.set)); });
  bindDrag(wrap, {
    accept, onDrop: (k, f, t, p) => drop(el, app, k, f, t, p),
    onTap: (k, f, src) => { const j = src.dataset.j | 0; view.full = false; if (view.sure !== 'bag' + k && !(view.sure === 'bag' && f === 'slot:bag')) { view.msg = ''; view.sure = ''; } view.sel = { k, from: f, j }; again(); },
    onDouble: (k, f) => quick(el, app, k, f),
    onHover: (hot, x, y, src) => { const w = +src.dataset.w || 1, ht = +src.dataset.h || 1; drawGrid.shade(grid, hot === grid ? drawGrid.at(grid, x, y, w, ht) : null, w, ht); }
  });
  return el;
}
