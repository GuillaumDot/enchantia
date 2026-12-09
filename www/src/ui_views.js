// www/src/ui_views.js — Vues : Matrice Craft, Carte au Fusain, Registre du Fief, Panneau Famille, Herbier/Bestiaire.
import { LAWS, CROPS } from './data_world.js';
import { RECIPES, WEAPON_MATRIX, ARMOR_MATRIX } from './data_gear.js';
import { getNpc } from './state.js';
import { getCell } from './grid.js';
import { craftGear } from './crafting.js';
import { craftAtBench } from './building.js';
import { revealFog, updateFieldGuide } from './explore.js';

const h = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };
const STAGE = ['Nourrisson', 'Enfant', 'Ado', 'Adulte', 'Aîné'];
const SURF = ['#3b4630', '#5a4a36', '#7a705e', '#6a6864', '#13222e', '#4f3f2a', '#806c46', '#cfd4da', '#46382c'];

function have(inv, inp) { for (const k in inp) if ((inv[k] | 0) < inp[k]) return false; return true; }

export function renderCraftMatrix(el, s, idx, app) {
  el.replaceChildren();
  const e = s.ext[idx] || { inv: {} };
  const grid = h('div', 'craft-grid', el), msg = h('p', 'craft-msg', el, '');
  const benches = { hand: 'Mains', wood: 'Établi bois', stone: 'Établi pierre', forge: 'Forge' };
  for (const b in benches) {
    const col = h('div', 'craft-col', grid);
    h('h4', '', col, benches[b]);
    for (const k in RECIPES) {
      const r = RECIPES[k];
      if (r.bench !== b) continue;
      const ok = have(e.inv, r.inp);
      const btn = h('button', ok ? 'craft ok' : 'craft', col, `${k} ← ${Object.entries(r.inp).map(([i, n]) => i + '×' + n).join(' ')}`);
      btn.onclick = () => {
        const res = b === 'forge' || b === 'hand' ? craftGear(s, idx, k) : craftAtBench(s, idx, b, k);
        msg.textContent = res.ok ? `Fabriqué : ${res.out || k}` : `Impossible : ${res.reason}`;
        if (res.ok) renderCraftMatrix(el, s, idx, app);
      };
    }
  }
  const forge = h('div', 'craft-col', grid);
  h('h4', '', forge, 'Armes & armures');
  const sel = h('select', '', forge);
  for (const k of [...Object.keys(WEAPON_MATRIX), ...Object.keys(ARMOR_MATRIX)]) h('option', '', sel, k).value = k;
  h('button', 'craft', forge, 'Forger').onclick = () => {
    const r = craftGear(s, idx, sel.value);
    msg.textContent = r.ok ? `Forgé (Q${r.item.q}) — marque ${r.item.mark.toString(16)}` : `Impossible : ${r.reason}`;
  };
  return el;
}

export function renderCharcoalMap(el, s) {
  el.replaceChildren();
  const cv = h('canvas', 'charcoal', el), size = 256, px = s.playerIdx >= 0 ? getNpc(s, s.playerIdx) : { gridX: 0, gridY: 0 };
  cv.width = size; cv.height = size;
  const g = cv.getContext('2d');
  g.fillStyle = 'rgba(216,207,184,.35)'; g.fillRect(0, 0, size, size); // fond fusain Grok en CSS (ui_map_charcoal_bg)
  const step = 2, ox = px.gridX - size, oy = px.gridY - size; // 1 pixel = 2 cases
  for (let y = 0; y < size; y += 2) for (let x = 0; x < size; x += 2) {
    const wx = ox + x * step, wy = oy + y * step;
    if (!revealFog.isRevealed(s, wx, wy)) continue;
    const v = getCell(s.grid, wx, wy);
    g.fillStyle = SURF[v & 15]; g.globalAlpha = 0.75; g.fillRect(x, y, 2, 2);
  }
  g.globalAlpha = 1; g.fillStyle = '#2a1a10';
  for (const p of s.pins) { const x = (p.x - ox) / step, y = (p.y - oy) / step; g.fillRect(x - 2, y - 2, 4, 4); }
  g.fillStyle = '#a01010'; g.beginPath(); g.arc(size / 2, size / 2, 3, 0, 7); g.fill();
  h('p', 'muted', el, `Explorée : ${(revealFog.ratio(s) * 100).toFixed(1)} % · ${s.pins.length}/64 repères`);
  return el;
}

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

export function renderDomainRegistry(el, s) {
  el.replaceChildren();
  const mine = s.domains.filter((d) => d.owner === s.playerIdx);
  if (!mine.length) { h('p', 'muted', el, 'Aucun fief. Revendiquez une clairière (≥ 3 cases libres) avec 200 cuivres.'); return el; }
  for (const d of mine) {
    const box = h('div', 'domain', el);
    h('h4', '', box, `${d.name} — trésor ${d.treasury} · vivres ${d.stock.food | 0}`);
    h('p', '', box, `Employés ${d.employees.length}/12 · caravanes ${d.caravans.length}`);
    const laws = h('div', 'laws', box);
    LAWS.forEach((l, i) => {
      const c = h('label', 'chip', laws); const inp = h('input', '', c); inp.type = 'checkbox'; inp.checked = !!(d.laws & (1 << i));
      inp.onchange = () => { d.laws ^= 1 << i; }; c.append(' ' + l.replace(/_/g, ' '));
    });
    const log = (s.ext[d.owner] || {}).domainLog;
    if (log && log.length) h('p', 'muted', box, 'Intendant : ' + log.join(', '));
  }
  return el;
}

export function renderFamilyPanel(el, s, idx) {
  el.replaceChildren();
  if (idx < 0) return el;
  const e = s.ext[idx] || {};
  if (e.spouse != null) { const sp = getNpc(s, e.spouse); h('p', '', el, `Conjoint·e #${sp.entityId} — moral ${sp.moral}, loyauté ${sp.loyalty}`); }
  else h('p', 'muted', el, 'Sans conjoint·e.');
  for (const c of e.children || []) {
    const k = getNpc(s, c), ek = s.ext[c] || {};
    h('div', 'child', el, `#${k.entityId} · ${STAGE[k.ageLife & 7]} · J${s.day - (ek.born | 0)} · PV ${k.hp}`);
  }
  const fields = s.fields.filter((f) => f.crop !== null);
  if (fields.length) h('p', 'muted', el, 'Champs : ' + fields.map((f) => `${CROPS[f.crop].key} ${(f.stage * 100) | 0}%`).join(', '));
  return el;
}

export function renderFieldGuide(el, s) {
  el.replaceChildren();
  for (const kind of ['herb', 'beast']) {
    const box = h('div', 'guide', el);
    h('h4', '', box, kind === 'herb' ? 'Herbier' : 'Bestiaire');
    const list = updateFieldGuide.lists[kind];
    list.forEach((k, i) => h('span', (s.guide[kind] >> i) & 1 ? 'chip on' : 'chip', box, (s.guide[kind] >> i) & 1 ? k.replace(/_/g, ' ') : '???'));
  }
  return el;
}
