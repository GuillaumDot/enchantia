// www/src/ui_read.js — Fenêtre de lecture : un parchemin par-dessus le jeu. Le texte vient de writings.readDoc (brouillé selon vos
// lettres), la carte est tracée depuis wr_maps.mapView (lieux là où l'auteur les a crus, routes entre deux lieux portés, croix de danger ;
// noms lisibles seulement si l'on sait lire). En bas : ce que la lecture vous a appris, Copier (si vous savez écrire et avez papier et
// fusain). Le papier vierge ouvre le pupitre : dresser sa propre carte, copier un écrit du sac. Fermeture : ✕, Échap, toucher hors du
// parchemin.
import { KINDS, docOf, docsIn } from './wr_store.js';
import { mapView, DANGER_FR } from './wr_maps.js';
import { LIT_FR, literacy } from './letters.js';
import { readDoc, canWrite, writeOwn } from './writings.js';
import { hapticTap, resolveSoundAsset } from './native_bridge.js';

const h = (tag, cls, parent, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (parent) parent.appendChild(e); return e; };
const CSS = `.rd{position:fixed;inset:0;z-index:45;display:flex;align-items:center;justify-content:center;background:rgba(6,4,2,.55);pointer-events:auto;-webkit-user-select:none;user-select:none}
.rd[hidden]{display:none!important}
.rd-pg{position:relative;width:min(560px,86vw);max-height:88vh;overflow-y:auto;padding:18px 22px 12px;border-radius:6px;color:#2a1c10;font:15px/1.38 Georgia,serif;
background:radial-gradient(ellipse at 50% 40%,#efe0bc 0%,#e0c99a 70%,#c9ab72 100%);box-shadow:0 10px 40px #000c,inset 0 0 38px #8a6a3a88;border:1px solid #6a4c28}
.rd-pg h3{margin:0 34px 2px 0;font:bold 19px/1.2 Georgia,serif;font-variant:small-caps;letter-spacing:.04em;color:#3a2410}
.rd-meta{font-size:11px;color:#6a4c2c;margin-bottom:8px;font-style:italic}.rd-ln{margin:0 0 5px}.rd-sign{text-align:right;font-style:italic;margin-top:8px}
.rd-copy{text-align:right;font-size:11px;color:#6a4c2c}.rd-fx{margin-top:8px;padding:6px 8px;border-left:3px solid #8a5a1e;background:#b98a4a22;font-size:13px;color:#4a2c10}
.rd-x{position:absolute;right:8px;top:8px;width:36px;height:36px;border-radius:18px;border:1px solid #6a4c28;background:#e8d4a8;color:#3a2410;font-size:16px}
.rd-ft{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}.rd-ft button{flex:1;min-height:42px;min-width:120px;border-radius:6px;border:1px solid #6a4c28;background:#3a2a18;color:#f0dcb0;font:14px Georgia,serif}
.rd-ft button[disabled]{opacity:.45}.rd-why{font-size:12px;color:#7a2a1a;margin-top:4px;min-height:16px}
.rd-map{display:block;width:100%;height:auto;margin:4px 0 6px;border-radius:3px;background:#e6d2a6}
@media (max-height:440px){.rd-pg{font-size:13.5px;line-height:1.3;padding:12px 18px 8px}.rd-ln{margin:0 0 2px}.rd-pg h3{font-size:17px}.rd-ft button{min-height:38px}.rd-map{max-height:46vh;width:auto;margin:4px auto 6px}}`;

function ui(app) {
  if (app.readUi) return app.readUi;
  const U = app.readUi = { el: null, pg: null, key: null };
  if (typeof document === 'undefined') return U;
  h('style', null, document.head).textContent = CSS;
  U.el = h('div', 'rd', document.body); U.el.hidden = true;
  U.pg = h('div', 'rd-pg', U.el);
  for (const t of ['pointerdown', 'pointerup', 'touchstart', 'wheel']) U.el.addEventListener(t, (e) => e.stopPropagation(), { passive: true });
  U.el.addEventListener('click', (e) => { if (e.target === U.el) closeReader(app); });
  window.addEventListener('keydown', (e) => { if (!U.el.hidden && e.code === 'Escape') closeReader(app); });
  return U;
}
export function closeReader(app) { const U = ui(app); if (U.el) U.el.hidden = true; U.key = null; if (app.readUi && app.readUi.onClose) app.readUi.onClose(); }

function head(U, app, title, meta) {
  U.pg.textContent = '';
  const x = h('button', 'rd-x', U.pg, '✕'); x.title = 'Fermer'; x.onclick = () => closeReader(app);
  h('h3', null, U.pg, title); if (meta) h('div', 'rd-meta', U.pg, meta);
}
function foot(U, app, btns) {
  const ft = h('div', 'rd-ft', U.pg), why = h('div', 'rd-why', U.pg);
  for (const [label, fn, off] of btns) { const b = h('button', null, ft, label); if (off) b.disabled = true; b.onclick = () => { const m = fn(); if (m) why.textContent = m; }; }
  return why;
}

// Lire un écrit du sac (clé wr_…).
export function openReader(app, key) {
  const s = app.state, i = s.playerIdx, U = ui(app), out = readDoc(s, i, key); if (!U.el || !out) return null;
  const r = out.r, K = KINDS[r.k] || KINDS.let;
  U.key = key; U.el.hidden = false; hapticTap('light'); resolveSoundAsset('ui_tap')();
  head(U, app, out.title, `${docOf.fr(r)}, ${K.sup} · J${r.d}${r.c ? ' · copie' : ''} · vous : ${LIT_FR[out.lit]}`);
  if (r.k === 'map') drawMap(h('canvas', 'rd-map', U.pg), mapView(s, r), out.lit);
  for (const l of out.lines) h('p', 'rd-ln', U.pg, l);
  if (out.sign) h('div', 'rd-sign', U.pg, '— ' + out.sign);
  if (r.c) h('div', 'rd-copy', U.pg, `Copié de la main de ${r.c}.`);
  if (out.fx.length) { const fx = h('div', 'rd-fx', U.pg); for (const f of out.fx) h('div', null, fx, f); }
  const c = canWrite(s, i, 'copy', key);
  const why = foot(U, app, [['Fermer', () => closeReader(app)], ['Copier', () => copyIt(app, key), literacy(s, i) < 3]]);
  if (literacy(s, i) >= 3 && !c.ok) why.textContent = c.why;
  return out;
}
function copyIt(app, key) {
  const s = app.state, r = writeOwn(s, s.playerIdx, 'copy', key); if (!r.ok) return r.why;
  hapticTap('medium'); return 'Copie faite : elle est dans votre sac.';
}

// Le pupitre : écrire sur du papier vierge.
export function openWriter(app) {
  const s = app.state, i = s.playerIdx, U = ui(app); if (!U.el) return null;
  const lit = literacy(s, i); U.key = 'paper'; U.el.hidden = false;
  head(U, app, 'Écrire', `Papier : ${s.ext[i].inv.paper | 0} · fusain : ${s.ext[i].inv.charcoal | 0} · vous : ${LIT_FR[lit]}`);
  if (lit < 3) { h('p', 'rd-ln', U.pg, 'Vous ne savez pas assez vos lettres pour écrire. Un lettré, un copiste ou un écrivain public peut vous les apprendre, contre quelques cuivres.'); foot(U, app, [['Fermer', () => closeReader(app)]]); return { lit }; }
  h('p', 'rd-ln', U.pg, 'Dresser une carte de ce que vous savez du pays (lieux vus, dangers marqués), ou recopier un écrit que vous portez.');
  const m = canWrite(s, i, 'map'), btns = [['Dresser ma carte', () => { const r = writeOwn(s, i, 'map'); return r.ok ? 'Votre carte est dans le sac.' : r.why; }, !m.ok]];
  for (const k of docsIn(s, i).slice(0, 4)) { const d = docOf(s, k); if (d) btns.push([`Copier : ${docOf.fr(d)}`, () => copyIt(app, k)]); }
  btns.push(['Fermer', () => closeReader(app)]);
  const why = foot(U, app, btns); if (!m.ok) why.textContent = m.why;
  return { lit };
}

// Tracé de la carte : cadre sur les lieux portés, routes, lieux, croix ; un illettré ne voit que des signes.
function drawMap(cv, v, lit) {
  const W = 520, H = 300; cv.width = W; cv.height = H; const g = cv.getContext && cv.getContext('2d'); if (!g) return;
  const pts = [...v.places.map((p) => [p.x, p.y]), ...v.dangers.map((d) => [d.x, d.y])]; if (!pts.length) { g.fillStyle = '#5a3c1c'; g.font = 'italic 16px Georgia'; g.fillText('Une feuille presque blanche.', 150, 150); return; }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const span = Math.max(x1 - x0, (y1 - y0) * W / H, 60), sc = (W - 60) / span, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const X = (x) => W / 2 + (x - cx) * sc, Y = (y) => H / 2 + (y - cy) * sc;
  g.strokeStyle = '#7a5a30'; g.lineWidth = 1.5; g.setLineDash([5, 4]);
  for (const rd of v.roads) { g.beginPath(); for (let j = 0; j + 1 < rd.length; j += 2) (j ? g.lineTo : g.moveTo).call(g, X(rd[j]), Y(rd[j + 1])); g.stroke(); }
  g.setLineDash([]); g.font = '13px Georgia'; g.textAlign = 'center';
  for (const p of v.places) {
    const x = X(p.x), y = Y(p.y); g.fillStyle = '#3a2410'; g.beginPath();
    if (p.town) g.arc(x, y, 5, 0, 7); else { g.moveTo(x, y - 6); g.lineTo(x + 5, y + 4); g.lineTo(x - 5, y + 4); }
    g.fill(); g.fillText(lit ? p.name : '〰〰', x, y - 9);
  }
  g.strokeStyle = '#8a2a1a'; g.lineWidth = 2.5; g.fillStyle = '#8a2a1a'; g.font = 'italic 11px Georgia';
  for (const d of v.dangers) { const x = X(d.x), y = Y(d.y); g.beginPath(); g.moveTo(x - 5, y - 5); g.lineTo(x + 5, y + 5); g.moveTo(x + 5, y - 5); g.lineTo(x - 5, y + 5); g.stroke(); if (lit) g.fillText(DANGER_FR[d.k] || 'Danger', x, y + 16); }
  g.fillStyle = '#5a3c1c'; g.font = 'bold 12px Georgia'; g.fillText('N', W - 20, 20); g.beginPath(); g.moveTo(W - 20, 24); g.lineTo(W - 24, 36); g.lineTo(W - 16, 36); g.fill();
}
openReader.isOpen = (app) => !!(app.readUi && app.readUi.el && !app.readUi.el.hidden);
