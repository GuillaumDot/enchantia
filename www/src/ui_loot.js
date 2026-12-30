// www/src/ui_loot.js — Fenêtre de fouille (style Sac : cases inv-*, rareté, ×n) : ce que contient un coffre, un tas, un cadavre, une récolte.
// Toucher une case = prendre 1 ; « Tout » sur la fiche = prendre la pile ; « Tout prendre » vide la boîte. Fermeture : ✕, Échap,
// boîte vide, combat ou joueur qui s'éloigne. Ce qui reste : loot.closeLoot (coffre garde, sinon tas au sol).
import { getNpc } from './state.js';
import { itemInfo, itemRarity } from './inventory.js';
import { iconSvg } from './ui_icons.js';
import { openLoot, takeLoot, closeLoot } from './loot.js';
import { ownerOf } from './owner.js'; import { wornBag } from './bags.js'; import { ownerText } from './origin.js';
import { hapticTap, resolveSoundAsset } from './native_bridge.js';

const P = {};
const FR = { copper: 'Cuivre', plank: 'Planches', stone: 'Pierres', herb: 'Herbes médicinales', berries: 'Baies', mushroom: 'Champignons', meat: 'Viande',
  pelt: 'Fourrure', hide: 'Peau', fish: 'Poisson', reed: 'Roseaux', honey: 'Miel', resin: 'Résine', bones: 'Ossements', relic: 'Relique', rope: 'Corde', torch: 'Torche' };
const info = (k) => k === 'copper' ? { key: k, kind: 'material', label: FR.copper, icon: 'coin' } : Object.assign({}, itemInfo(k), FR[k] ? { label: FR[k] } : {});
const ico = (r) => iconSvg(r.icon, r.mat);
const h = (tag, cls, parent, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; if (parent) parent.appendChild(e); return e; };
const CSS = `.loot{position:fixed;right:max(12px,env(safe-area-inset-right));top:50%;transform:translate(14px,-50%);opacity:0;z-index:31;width:min(300px,42vw);max-height:84vh;
display:flex;flex-direction:column;gap:6px;padding:10px;border-radius:12px;background:rgba(10,8,6,.92);border:1px solid rgba(201,164,92,.45);box-shadow:0 8px 26px #000d,inset 0 0 20px #0008;
color:var(--enc-text,#f3e2c0);font:13px Georgia,serif;transition:opacity .18s,transform .18s;pointer-events:auto;-webkit-user-select:none;user-select:none}
.loot.on{opacity:1;transform:translate(0,-50%)}.loot:not(.on){pointer-events:none}
.loot-hd{display:flex;align-items:center;gap:8px}.loot-hd b{flex:1;color:var(--gold-hi,#f0d28a);font-size:16px;font-variant:small-caps;letter-spacing:.06em}
.loot-x{width:36px;height:36px;border-radius:18px;border:1px solid #5a4630;background:#1a130c;color:var(--gold-hi,#f0d28a);font-size:16px}
.loot-sub{font-size:11px;color:var(--enc-dim,#a8926e);margin-top:-4px}.loot .inv-grid{grid-template-columns:repeat(4,minmax(0,1fr));grid-auto-rows:max-content;overflow-y:auto;overflow-x:hidden;max-height:46vh}
.loot .inv-cell .inv-ico{font-size:32px}.loot .inv-sl{font-size:9px;line-height:1.05;max-width:100%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;color:var(--enc-dim,#a8926e)}.loot .inv-cell.sel{border-color:var(--gold-hi,#f0d28a)}
.loot-nm{min-height:18px;font-size:12px;color:var(--gold-hi,#f0d28a);text-align:center}.loot-ft{display:flex;gap:6px}
.loot-ft button{flex:1;min-height:42px;border-radius:8px;border:1px solid #6a5236;background:#1e160f;color:#e8d4b0;font:14px Georgia,serif}
.loot-ft .loot-all{border-color:var(--gold,#c9a45c);color:var(--gold-hi,#f0d28a)}.loot-ft button:active{background:#3a2c1c}.loot-empty{padding:16px;text-align:center;color:var(--enc-dim,#a8926e)}`;

function ui(app) {
  if (app.lootUi) return app.lootUi;
  const U = app.lootUi = { el: null, box: null, sel: null, onTake: null };
  if (typeof document === 'undefined') return U;
  const st = h('style', null, document.head); st.textContent = CSS;
  U.el = h('div', 'loot', document.body); U.el.hidden = true;
  for (const t of ['pointerdown', 'pointerup', 'touchstart', 'wheel']) U.el.addEventListener(t, (e) => e.stopPropagation(), { passive: true });
  window.addEventListener('keydown', (e) => { if (!U.box) return; if (e.code === 'Escape') closeLootWindow(app); if (e.code === 'KeyR' || e.code === 'Space') { e.preventDefault(); take(app, null); } });
  return U;
}

function take(app, key, n) {
  const U = ui(app), s = app.state, r = takeLoot(s, s.playerIdx, U.box, key, n);
  if (r.ok) { hapticTap('light'); resolveSoundAsset('ui_tap')(); if (U.onTake) U.onTake(r.got); }
  if (r.empty) { draw(app); setTimeout(() => { if (U.box && !Object.keys(U.box.items).length) closeLootWindow(app); }, 260); return r; }
  if (!U.box.items[U.sel]) U.sel = null; U.full = !!r.full;
  draw(app); return r;
}

function draw(app) {
  const U = ui(app), B = U.box; if (!U.el || !B) return;
  U.el.textContent = '';
  const hd = h('div', 'loot-hd', U.el); h('b', null, hd, B.title);
  const x = h('button', 'loot-x', hd, '✕'); x.title = 'Fermer'; x.onclick = () => closeLootWindow(app);
  if (B.sub) h('div', 'loot-sub', U.el, B.sub); if (U.full) h('div', 'loot-sub loot-full', U.el, `Plus de place ${wornBag(app.state.ext[app.state.playerIdx]) ? 'dans ton sac' : 'dans tes poches : il te faut un sac'}.`);
  const keys = Object.keys(B.items);
  if (!keys.length) { h('div', 'loot-empty', U.el, 'Plus rien.'); return; }
  const grid = h('div', 'inv-grid', U.el);
  for (const k of keys) {
    const r = info(k), c = h('button', 'inv-cell' + (U.sel === k ? ' sel' : ''), grid);
    c.style.setProperty('--rar', k === 'copper' ? '#c98a4a' : itemRarity(r).color); c.title = r.label; c.dataset.k = k;
    h('span', 'inv-ico', c).innerHTML = ico(r); h('span', 'inv-sl', c, r.label);
    if (B.items[k] > 1) h('em', 'inv-n', c, '×' + B.items[k]);
    c.onclick = () => { U.sel = k; take(app, k, k === 'copper' ? 0 : 1); }; // le cuivre se prend d'un coup
  }
  for (let i = keys.length; i < 4; i++) h('i', 'inv-cell empty', grid);
  const s = U.sel && B.items[U.sel] ? info(U.sel) : null;
  h('div', 'loot-nm', U.el, s ? `${s.label} ×${B.items[U.sel]}` : 'Touche un objet pour le prendre');
  const ft = h('div', 'loot-ft', U.el);
  if (s && B.items[U.sel] > 1) { const b = h('button', null, ft, 'Toute la pile'); b.onclick = () => take(app, U.sel); }
  const all = h('button', 'loot-all', ft, 'Tout prendre'); all.onclick = () => take(app, null);
}

// Ouvre la fenêtre sur une boîte (loot.openLoot) ou une source { title, x, y, items | ref }. onTake(got) : retour visuel (texte flottant).
export function openLootWindow(app, src, onTake) {
  const s = app.state, U = ui(app);
  if (U.box) closeLootWindow(app);
  U.box = src && src.took ? src : openLoot(s, src); U.sel = null; U.full = false; U.onTake = onTake || null;
  if (src && src.ref && !U.box.sub) { const o = ownerOf(s, { x: U.box.x, y: U.box.y }); if (!o.free) U.box.sub = ownerText(s, o); } // coffre ou tas d'autrui : dit à qui c'est (owner.js)
  if (!(src && src.took)) s.events.push({ t: 'loot_open', tick: s.tick }); // son de fouille (audio_fx.js)
  if (!U.el) return U.box;
  U.el.hidden = false; draw(app); requestAnimationFrame(() => U.el.classList.add('on'));
  return U.box;
}

export function closeLootWindow(app) {
  const U = ui(app); if (!U.box) return;
  closeLoot(app.state, U.box); U.box = null; U.sel = null;
  if (U.el) { U.el.classList.remove('on'); setTimeout(() => { if (!U.box) U.el.hidden = true; }, 200); }
}

// Par frame : ferme si combat ou si le joueur s'éloigne (> 2 cases).
export function stepLootWindow(app) {
  const U = app.lootUi, s = app.state; if (!U || !U.box || !s) return false;
  const p = getNpc(s, s.playerIdx, P);
  if (s.combat || Math.max(Math.abs(p.gridX - U.box.x), Math.abs(p.gridY - U.box.y)) > 2) closeLootWindow(app);
  return !!U.box;
}
