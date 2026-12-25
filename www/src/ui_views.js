// www/src/ui_views.js — Vues : Matrice Craft, Carte au Fusain, Registre du Fief, Panneau Famille, Herbier/Bestiaire.
import { getNpc } from './state.js';
import { getCell } from './grid.js';
import { renderCraft } from './ui_craft.js';
import { revealFog, updateFieldGuide } from './explore.js';
import { renderWorldMap } from './ui_map.js';
import { renderFief, renderHome } from './ui_fief.js';
import { ugOf, mineAt } from './mine_map.js';
import { CK } from './mine_plan.js';
import { depthOf } from './under.js';
import { drainKind } from './drain_map.js';
import { DK } from './drain_plan.js';

const h = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };
const SURF = ['#3b4630', '#5a4a36', '#7a705e', '#6a6864', '#13222e', '#4f3f2a', '#806c46', '#cfd4da', '#46382c', '#8a8478'];

export function renderCraftMatrix(el, s, idx, app) { return renderCraft(el, app || { state: s }); } // Atelier v2 : ui_craft.js

export function renderCharcoalMap(el, s, app, open) { return renderWorldMap(el, s, app, open); } // carte complète : ui_map.js

// Mini-carte ronde du HUD : 1 px = 1 case autour du joueur, brouillard respecté, PNJ proches en points.
renderCharcoalMap.mini = (cv, s, p) => {
  const g = cv.getContext('2d'), R = cv.width >> 1, out = {};
  g.clearRect(0, 0, cv.width, cv.width); g.fillStyle = '#17120d'; g.fillRect(0, 0, cv.width, cv.width); const U = mineAt(s, p.gridX, p.gridY); if (U) return miniMine(cv, g, s, p, U, R); if (p.gridX < -1024) return miniDrain(cv, g, s, p, R);
  for (let y = -R; y < R; y += 2) for (let x = -R; x < R; x += 2) {
    if (x * x + y * y > R * R || !revealFog.isRevealed(s, p.gridX + x, p.gridY + y)) continue;
    g.fillStyle = SURF[getCell(s.grid, p.gridX + x, p.gridY + y) & 15] || '#333'; g.fillRect(x + R, y + R, 2, 2);
  }
  for (let i = 0; i < s.npcCount; i++) {
    if (i === s.playerIdx) continue;
    const n = getNpc(s, i, out), dx = n.gridX - p.gridX, dy = n.gridY - p.gridY;
    if (!(n.bitFlags & 1) || n.bitFlags & 8 || dx * dx + dy * dy > (R - 3) * (R - 3)) continue;
    g.fillStyle = n.bitFlags & 4096 ? '#d0402a' : n.bitFlags & 256 ? '#b09060' : '#e8dcc0'; g.fillRect(dx + R - 1.5, dy + R - 1.5, 3, 3);
  }
  g.fillStyle = '#2a1a10'; for (const q of s.pins) g.fillRect(q.x - p.gridX + R - 2, q.y - p.gridY + R - 2, 4, 4);
  return cv;
};

// Au fond d'une mine : la galerie telle qu'on l'a parcourue, trois points par case, les gens et les bêtes qu'on y croise.
function miniMine(cv, g, s, p, U, R) {
  const V = U.vu || (U.vu = new Set()), out = {}, Z = 3; for (let y = -7; y <= 7; y++) for (let x = -7; x <= 7; x++) if (x * x + y * y < 50) { const k = ugOf.K(p.gridX + x, p.gridY + y); if (U.at.has(k)) V.add(k); }
  const dot = (x, y, w, c) => { const a = (x - p.gridX) * Z, b = (y - p.gridY) * Z; if (a * a + b * b < (R - 3) * (R - 3)) { g.fillStyle = c; g.fillRect(R + a - w / 2, R + b - w / 2, w, w); } };
  for (const k of V) { const x = (k | 0) >> 16, y = (k << 16) >> 16; if (depthOf(x) === depthOf(p.gridX)) dot(x, y, Z, U.at.get(k) === CK.shaft ? '#e9cf8c' : '#8d7a62'); }
  for (let i = 0; i < s.npcCount; i++) { if (i === s.playerIdx) continue; const n = getNpc(s, i, out); if (Math.abs(n.gridX - p.gridX) < 9 && Math.abs(n.gridY - p.gridY) < 9 && n.bitFlags & 1 && !(n.bitFlags & 8)) dot(n.gridX, n.gridY, 4, n.bitFlags & 4096 ? '#d0402a' : n.bitFlags & 256 ? '#b09060' : '#e8dcc0'); }
  return cv;
}

// Dans l'égout : les boyaux autour du héros, l'eau en bleu, les échelles en or, qui est là.
function miniDrain(cv, g, s, p, R) {
  const out = {}, Z = 3, r = Math.ceil(R / Z), dot = (x, y, w, c) => { const a = x * Z, b = y * Z; if (a * a + b * b < (R - 3) * (R - 3)) { g.fillStyle = c; g.fillRect(R + a - w / 2, R + b - w / 2, w, w); } };
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { const k = drainKind(s, p.gridX + x, p.gridY + y); if (k) dot(x, y, Z, k === DK.foot ? '#e9cf8c' : k === DK.run || k === DK.pool ? '#3f6a72' : k >= DK.old ? '#6f5f4c' : k === DK.nook ? '#7d6a4c' : '#8f8878'); }
  for (let i = 0; i < s.npcCount; i++) { if (i === s.playerIdx || Math.abs(s.dv.getInt16(i * 64 + 4, true) - p.gridX) > 9) continue; const n = getNpc(s, i, out); if (Math.abs(n.gridY - p.gridY) < 9 && n.bitFlags & 1 && !(n.bitFlags & 8)) dot(n.gridX - p.gridX, n.gridY - p.gridY, 4, n.bitFlags & 4096 ? '#d0402a' : n.bitFlags & 256 ? '#b09060' : '#e8dcc0'); }
  return cv;
}

export function renderDomainRegistry(el, s) { return renderFief(el, s); } // registre du fief : ui_fief.js

export function renderFamilyPanel(el, s, idx) { return renderHome(el, s, idx); } // foyer : ui_fief.js

// Herbier, puis bestiaire : une pastille par plante ou bête (« ??? » tant qu'on ne l'a pas vue), et ce qu'on sait de chaque bête connue.
export function renderFieldGuide(el, s) {
  const G = updateFieldGuide; el.replaceChildren();
  for (const [title, kinds] of [['Herbier', ['herb']], ['Bestiaire', ['beast', 'fauna']]]) {
    const box = h('div', 'guide', el), lore = []; h('h4', '', box, title);
    for (const kind of kinds) for (const k of G.lists[kind]) {
      const on = G.has(s, kind, k); h('span', on ? 'chip on' : 'chip', box, on ? G.fr(kind, k) : '???');
      if (on && G.lore(kind, k)) lore.push(`${G.fr(kind, k)} : ${G.lore(kind, k)}`);
    }
    for (const t of lore) h('p', '', box, t);
  }
  return el;
}
