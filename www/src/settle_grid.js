// www/src/settle_grid.js — Grille d'occupation des bourgs et lieux de regroupement (pur, ZÉRO import : data_world -> settlement
// en dépend). Une case garde le code le plus « fort » ; un mur coupé par une rue devient porte. Partagée par settlement.js
// (villes, villages, hameaux) et settle_sites.js (auberges-relais, camps, sanctuaires).
export const TC = Object.freeze({ NONE: 0, CLEAR: 1, TOWN: 2, FARM: 3, YARD: 4, LOT: 5, WALL: 6, ROAD: 7, STREET: 8, PLAZA: 9, GATE: 10 });

// Graine du monde : posée AVANT le chargement des modules (boot.js dans le navigateur, outils Node : globalThis.ENCHANTIA_SEED),
// sinon 7. Tous les bourgs et lieux en découlent : hf() est salé par elle, settle_land.js lit le terrain de cette graine.
const SEED = (globalThis.ENCHANTIA_SEED ?? 7) >>> 0, SALT = Math.imul(SEED ^ 0x51ed270b, 0x9e3779b1) | 0;
export const hf = (a, b, c = 0) => { // hachage 0..1 local, déterministe pour une graine du monde (hf.seed)
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(c | 0, 0x9e3779b9) ^ SALT;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
hf.seed = SEED;

const cells = new Map(), B = [1e9, 1e9, -1e9, -1e9], PAVE = new Set(), TREE = new Set(), TKIND = new Map(); // dalles des places et avenues, arbres plantés (et leur genre)
const K = (x, y) => (x + 4096) * 8192 + (y + 4096);
export function put(x, y, c) {
  x = Math.round(x); y = Math.round(y);
  const k = K(x, y), o = cells.get(k) | 0;
  if (TREE.has(k)) return; // un arbre planté garde sa case (carré d'herbe dans le pavé)
  if (o === TC.WALL && (c === TC.STREET || c === TC.ROAD)) c = TC.GATE; // une rue traverse l'enceinte : porte
  else if (c <= o || (o === TC.WALL && c !== TC.GATE)) return; // un quai, une place ou une cour ne percent jamais le rempart
  cells.set(k, c);
  if (x < B[0]) B[0] = x; if (y < B[1]) B[1] = y; if (x > B[2]) B[2] = x; if (y > B[3]) B[3] = y;
}
export function cellAt(x, y) { return x < B[0] || x > B[2] || y < B[1] || y > B[3] ? 0 : cells.get(K(x, y)) | 0; }
export const at = (x, y) => cellAt(Math.round(x), Math.round(y));
export const cellKey = K;
export function pave(x, y) { PAVE.add(K(Math.round(x), Math.round(y))); } // dalle de pierre (grid.genCell : SURF.PAVE) au lieu du pavé rond
export const paved = (x, y) => PAVE.has(K(x, y));
export function plant(x, y, kind = 0) { // arbre planté : lu par settle_feat.townWet (2 = arbre), jamais sur une rue ou une maison ; kind 0 verger, alignement, place · 1 bosquet de village (essence du pays) · 2 arbre de haie ou de coin de champ
  x = Math.round(x); y = Math.round(y); put(x, y, TC.TOWN); const k = K(x, y);
  if ((cells.get(k) | 0) > TC.YARD) return false; TREE.add(k); if (kind) TKIND.set(k, kind); return true;
}
export const planted = (x, y) => TREE.has(K(x, y));
planted.kind = (x, y) => TKIND.get(K(x, y)) | 0;
export function disk(cx, cy, r, c) { for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) put(x, y, c); }
export function freeRect(x, y, hw, max = TC.TOWN) { for (let dy = -hw; dy <= hw; dy++) for (let dx = -hw; dx <= hw; dx++) if (at(x + dx, y + dy) > max) return false; return true; }
export function fillRect(x, y, hw, c) { for (let dy = -hw; dy <= hw; dy++) for (let dx = -hw; dx <= hw; dx++) put(x + dx, y + dy, c); }

// Sentier : ligne brisée tremblée entre deux points, cases de rue (praticables) sans écraser bâtiments ni murs.
export function track(x0, y0, x1, y1, seed, c = TC.STREET, wide = 0) { // wide : 2e case côté normale (sentier bien lisible)
  const l = Math.hypot(x1 - x0, y1 - y0), out = [];
  for (let u = 0; u <= l; u += 0.4) {
    const t = u / Math.max(1, l), w = Math.sin(Math.PI * t) * (hf(seed, 5) - 0.5) * l * 0.3, nx = -(y1 - y0) / (l || 1), ny = (x1 - x0) / (l || 1);
    const x = Math.round(x0 + (x1 - x0) * t + nx * w), y = Math.round(y0 + (y1 - y0) * t + ny * w), o = at(x, y);
    if (o === TC.LOT || o === TC.YARD) continue;
    put(x, y, o === TC.WALL ? TC.STREET : c); out.push(x, y);
    if (wide) { const x2 = Math.round(x0 + (x1 - x0) * t + nx * (w + 1)), y2 = Math.round(y0 + (y1 - y0) * t + ny * (w + 1)), o2 = at(x2, y2); if (o2 < TC.YARD) put(x2, y2, c); }
  }
  return out;
}
