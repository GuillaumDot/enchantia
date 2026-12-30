// www/src/settle_grid.js — Grille d'occupation des bourgs et lieux de regroupement (pur, ZÉRO import : data_world -> settlement
// en dépend). Une case garde le code le plus « fort » ; un mur coupé par une rue devient porte. Partagée par settlement.js
// (villes, villages, hameaux) et settle_sites.js (auberges-relais, camps, sanctuaires).
export const TC = Object.freeze({ NONE: 0, CLEAR: 1, TOWN: 2, FARM: 3, YARD: 4, LOT: 5, WALL: 6, ROAD: 7, STREET: 8, PLAZA: 9, GATE: 10 });

// Graine du monde : posée AVANT le chargement des modules (boot.js dans le navigateur, outils Node : globalThis.ENCHANTIA_SEED),
// sinon 7. Tous les bourgs et lieux en découlent : hf() est salé par elle, settle_land.js lit le terrain de cette graine.
const SEED = (globalThis.ENCHANTIA_SEED ?? 7) >>> 0, saltOf = (s) => Math.imul(s ^ 0x51ed270b, 0x9e3779b1) | 0; let SALT = saltOf(SEED);
export const hf = (a, b, c = 0) => { // hachage 0..1 local, déterministe pour une graine du monde (hf.seed)
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(c | 0, 0x9e3779b9) ^ SALT;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
hf.seed = SEED;
hf.use = (seed) => { SALT = saltOf(seed >>> 0); }; // les tirages d'une autre graine (townCell.sites : essais, outils) ; hf.use(hf.seed) pour revenir

const DIR = new Array(65536).fill(null), B = [1e9, 1e9, -1e9, -1e9], PAVE = new Set(), TKIND = new Map(); // dalles des places et avenues, arbres plantés (et leur genre)
const K = (x, y) => (x + 4096) * 8192 + (y + 4096);
// Les cases posées, par blocs de 32 × 32 octets (DIR, rangés par la clé K) : le code de la case, plus 128 si un arbre y est planté. Le tracé
// d'un monde les relit trois millions de fois, puis chaque case fabriquée une fois : une table d'octets, et non un dictionnaire.
const cells = {
  get(k) { const b = DIR[(k >> 18) << 8 | ((k >> 5) & 255)]; return b && k === (k | 0) ? b[((k >> 13) & 31) << 5 | (k & 31)] & 127 : 0; }, // une place entre deux cases ne porte rien
  set(k, v) { const d = (k >> 18) << 8 | ((k >> 5) & 255), b = DIR[d] || (DIR[d] = new Uint8Array(1024)), i = ((k >> 13) & 31) << 5 | (k & 31); b[i] = (b[i] & 128) | v; },
  tree(k) { const b = DIR[(k >> 18) << 8 | ((k >> 5) & 255)]; return !!b && k === (k | 0) && b[((k >> 13) & 31) << 5 | (k & 31)] > 127; },
  plant(k, on) { const d = (k >> 18) << 8 | ((k >> 5) & 255), b = DIR[d] || (DIR[d] = new Uint8Array(1024)), i = ((k >> 13) & 31) << 5 | (k & 31); b[i] = (b[i] & 127) | (on ? 128 : 0); }
};
const up = (o, c) => (o === TC.WALL ? (c === TC.STREET || c === TC.ROAD || c === TC.GATE ? TC.GATE : o) : c > o ? c : o); // une rue traverse l'enceinte : porte ; un quai, une place ou une cour ne percent jamais le rempart
export function put(x, y, c) {
  x = Math.round(x); y = Math.round(y);
  if (put.bed && c > TC.CLEAR && c !== TC.ROAD && c !== TC.STREET && put.bed(x, y)) return; // le lit du Fleuve commun ne se comble pas : seuls une route, une rue ou un sentier le passent, sur un pont
  const k = K(x, y), o = cells.get(k) | 0, n = up(o, c);
  if (cells.tree(k)) return; // un arbre planté garde sa case (carré d'herbe dans le pavé)
  if (put.hold) { if (n !== o && !HELD.has(k)) HELD.set(k, o); } else if (HELD.has(k)) HELD.set(k, up(HELD.get(k), c)); // sous une réservation : ce qui s'y pose vraiment
  if (n === o) return;
  if (put.late && !LATE.has(k)) LATE.set(k, o);
  cells.set(k, n);
  if (x < B[0]) B[0] = x; if (y < B[1]) B[1] = y; if (x > B[2]) B[2] = x; if (y > B[3]) B[3] = y;
}
put.bed = null; // (x, y) => case du chenal ? posé par settle_land.js (ce module reste sans import)
put.brook = null; // (x, y, r) => de l'eau à r cases ? posé par settle_land.js, terrain 2 seulement : une maison ne se pose ni dans un ruisseau ni sur sa berge
put.set = (x, y, c) => { put(x, y, c); cells.set(K(x, y), c); }; // pose sans monter : la muraille reprend son vrai tracé (settle_wall.js)
// Réservation : tant que put.hold est levé, une case posée tient seulement la place (tout ce qui se pose ensuite la voit prise) ;
// put.free() rend à chaque case ce qu'elle porte vraiment et rend la liste de ces cases (settle_path.js y trace les vrais sentiers).
// cellAt.base : la case telle que le bourg la voyait pendant sa pose (les portes des maisons s'y règlent : interiors.js).
const HELD = new Map(), LATE = new Map(); put.hold = put.late = false;
put.free = () => { const l = [...HELD.keys()]; for (const [k, o] of HELD) { LATE.set(k, cells.get(k)); cells.set(k, o); } HELD.clear(); put.late = true; return l; };
put.clear = (x, y, c) => { const k = K(Math.round(x), Math.round(y)); cells.set(k, c); LATE.delete(k); if (HELD.has(k)) HELD.set(k, c); }; // case rendue à un code plus faible (mur ou parcelle qui change de place : settle_halls.js, settle_castle.js)
export function cellAt(x, y) { return x < B[0] || x > B[2] || y < B[1] || y > B[3] ? 0 : cells.get(K(x, y)) | 0; }
cellAt.base = (x, y) => { const k = K(x, y), v = LATE.get(k); return v === undefined ? cells.get(k) | 0 : v; };
export const at = (x, y) => cellAt(Math.round(x), Math.round(y));
export const cellKey = K;
export function pave(x, y) { PAVE.add(K(Math.round(x), Math.round(y))); } // dalle de pierre (grid.genCell : SURF.PAVE) au lieu du pavé rond
export const paved = (x, y) => PAVE.has(K(x, y));
export function plant(x, y, kind = 0) { // arbre planté : lu par settle_feat.townWet (2 = arbre), jamais sur une rue ou une maison ; kind 0 verger, alignement, place · 1 bosquet de village (essence du pays) · 2 arbre de haie ou de coin de champ
  x = Math.round(x); y = Math.round(y); put(x, y, TC.TOWN); const k = K(x, y);
  if ((cells.get(k) | 0) > TC.YARD) return false; cells.plant(k, true); if (kind) TKIND.set(k, kind); return true;
}
export const planted = (x, y) => cells.tree(K(x, y));
plant.cut = (x, y) => { const k = K(x, y); cells.plant(k, false); TKIND.delete(k); }; // abattu : une salle s'étend là (settle_halls.js)
planted.kind = (x, y) => TKIND.get(K(x, y)) | 0;
export function disk(cx, cy, r, c) { for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) put(x, y, c); }
export function freeRect(x, y, hw, max = TC.TOWN) { for (let dy = -hw; dy <= hw; dy++) for (let dx = -hw; dx <= hw; dx++) if (at(x + dx, y + dy) > max || (put.bed && put.bed(x + dx, y + dy))) return false; return !put.brook || !put.brook(x, y, hw + 1); }
export function fillRect(x, y, hw, c) { for (let dy = -hw; dy <= hw; dy++) for (let dx = -hw; dx <= hw; dx++) put(x + dx, y + dy, c); }

// Sentier : ligne brisée tremblée entre deux points, cases de rue (praticables) sans écraser bâtiments ni murs.
export function track(x0, y0, x1, y1, seed, c = TC.STREET, wide = 0) { // wide : 2e case côté normale (sentier bien lisible)
  const l = Math.hypot(x1 - x0, y1 - y0), out = [];
  for (let u = 0; u <= l; u += 0.4) {
    const t = u / Math.max(1, l), w = Math.sin(Math.PI * t) * (hf(seed, 5) - 0.5) * l * 0.3, nx = -(y1 - y0) / (l || 1), ny = (x1 - x0) / (l || 1);
    const x = Math.round(x0 + (x1 - x0) * t + nx * w), y = Math.round(y0 + (y1 - y0) * t + ny * w), o = at(x, y);
    if (o === TC.LOT || o === TC.YARD) continue;
    const n = out.length, lx = out[n - 2], ly = out[n - 1]; if (put.bed && n && x !== lx && y !== ly && (put.bed(x, y) || put.bed(lx, ly))) { put(x, ly, c); out.push(x, ly); } // un pas en biais au-dessus du fleuve : une case fait le coude, sinon personne ne passe
    put(x, y, o === TC.WALL ? TC.STREET : c); out.push(x, y);
    if (wide) { const x2 = Math.round(x0 + (x1 - x0) * t + nx * (w + 1)), y2 = Math.round(y0 + (y1 - y0) * t + ny * (w + 1)), o2 = at(x2, y2); if (o2 < TC.YARD && !(put.bed && put.bed(x2, y2) && !put.bed(x, y))) put(x2, y2, c); } // le long du fleuve, la 2e case ne mord pas sur son lit
  }
  return out;
}
