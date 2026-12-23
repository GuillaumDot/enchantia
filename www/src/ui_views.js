// www/src/ui_views.js — Vues : Matrice Craft, Carte au Fusain, Registre du Fief, Panneau Famille, Herbier/Bestiaire.
import { getNpc } from './state.js';
import { getCell } from './grid.js';
import { renderCraft } from './ui_craft.js';
import { revealFog, updateFieldGuide } from './explore.js';
import { renderWorldMap } from './ui_map.js';
import { renderFief, renderHome } from './ui_fief.js';

const h = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };
const SURF = ['#3b4630', '#5a4a36', '#7a705e', '#6a6864', '#13222e', '#4f3f2a', '#806c46', '#cfd4da', '#46382c', '#8a8478'];

export function renderCraftMatrix(el, s, idx, app) { return renderCraft(el, app || { state: s }); } // Atelier v2 : ui_craft.js

export function renderCharcoalMap(el, s, app) { return renderWorldMap(el, s, app); } // carte complète : ui_map.js

// Mini-carte ronde du HUD : 1 px = 1 case autour du joueur, brouillard respecté, PNJ proches en points.
renderCharcoalMap.mini = (cv, s, p) => {
  const g = cv.getContext('2d'), R = cv.width >> 1, out = {};
  g.clearRect(0, 0, cv.width, cv.width); g.fillStyle = '#17120d'; g.fillRect(0, 0, cv.width, cv.width);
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
