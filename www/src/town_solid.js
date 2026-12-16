// www/src/town_solid.js — Emprise au sol des bourgs (pur, sans Three) : maisons (parcelle 3x3), bâtiments de fonction,
// mobilier de place (puits, étals, braseros, sanctuaire), tonneaux / caisses / bois des abords, tombes, clôtures et murets tracés.
// grid.genCell pose le drapeau Occ (bit 20) sur ces cases : héros, PNJ et bêtes ne les traversent plus.
// Jamais bloquant : rues, routes, portes de ville, case devant chaque porte (ancre des PNJ et des LOCATIONS).
import { SETTLEMENTS, TC, townCell } from './settlement.js';
import { SITES } from './settle_sites.js';
import { fenceAt } from './fence_line.js';

const K = (x, y) => (((x & 0xffff) << 16) | (y & 0xffff)) >>> 0;
const SOLID = new Set(), KEEP = new Set(), CNT = new Map(); // CNT : combien de choses rendent la case solide (movables.js ne libère que celles d'un objet seul)
const solid = (k) => { SOLID.add(k); CNT.set(k, (CNT.get(k) | 0) + 1); };
// Décors traversables : linge étendu (on passe dessous), champignons, bannière plantée au sol ; meule = ancre du fermier.
const SOFT = /laundry|mushroom|banner|boat|haystack/;
const ACC = { tavern: 'prop_barrel', tavern_port: 0, smithy: 'forge_anvil', temple: 'shrine_z1', barracks: 0, prison: 'prop_barricade', bathhouse: 'prop_well', mill: 'prop_cart', herbalist: 0, stable: 0, black_market: 'prop_crate_02', cemetery: 'tombstone_01' };

function lot(x, y) { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) solid(K(x + dx, y + dy)); }
function prop(k, x, y, sx = 1, rot = 0) {
  if (SOFT.test(k)) return;
  if (sx >= 2 && /archway/.test(k)) { for (const d of [-0.8, 0.8]) solid(K(Math.round(x + Math.cos(rot) * d * sx), Math.round(y - Math.sin(rot) * d * sx))); return; } // arche géante : ses deux piles, on passe dessous
  const r = sx >= 2 ? 1 : 0; for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) solid(K(Math.round(x) + dx, Math.round(y) + dy)); } // grand décor (points remarquables) : 3x3 cases

for (const t of SETTLEMENTS) {
  for (const l of t.lots) {
    lot(l.x, l.y); KEEP.add(K(l.door[0], l.door[1]));
    const fx = Math.sin(l.rot), fy = Math.cos(l.rot), a = ACC[l.loc || l.shop];
    if (a) prop(a, l.x + fx * 1.9 + fy * 0.9, l.y + fy * 1.9 - fx * 0.9); // accessoire de façade (gfx_town LOC)
    if (l.loc === 'cemetery') for (let i = 0; i < 6; i++) prop('tomb', l.x - fx * (2.4 + (i >> 1) * 1.1) + fy * ((i & 1) * 1.6 - 0.8), l.y - fy * (2.4 + (i >> 1) * 1.1) - fx * ((i & 1) * 1.6 - 0.8));
  }
  for (const p of t.props) prop(p.k, p.x, p.y);
  for (const w of t.works || []) lot(w.x, w.y); // bergerie, cabane de bûcheron, chapelle, donjon (settle_kits.js)
  for (const f of t.farms) if (f.house) lot(f.house.x, f.house.y);
}
for (const t of SITES) { // auberge, cabane des bûcherons, feu, piles de bois, butin du repaire (settle_sites.js) ; postes des habitants libres
  for (const l of t.lots) lot(l.x, l.y);
  for (const p of t.props) prop(p.k, p.x, p.y, p.sx, p.rot);
  for (const a of t.anchors) KEEP.add(K(a.x, a.y));
}
for (const [x, y] of fenceAt.cells()) solid(K(x, y)); // clôtures et murets : toute case sous une lisse, pas seulement le milieu d'une pièce (fence_line.js)
// Les rues, routes et portes restent praticables (un tonneau ne coupe jamais une ruelle d'une case).
for (const k of [...SOLID]) { const x = (k >>> 16) << 16 >> 16, y = (k & 0xffff) << 16 >> 16, c = townCell(x, y); if (KEEP.has(k) || c === TC.STREET || c === TC.ROAD || c === TC.GATE) SOLID.delete(k); }

export function townSolid(x, y) { return SOLID.has(K(x, y)); }
townSolid.count = () => SOLID.size;
townSolid.n = (x, y) => (SOLID.has(K(x, y)) ? CNT.get(K(x, y)) | 0 : 0);
