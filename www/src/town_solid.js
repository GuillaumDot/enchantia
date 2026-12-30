// www/src/town_solid.js — Emprise au sol des bourgs (pur, sans Three) : maisons (parcelle 3x3, ou plus grande : room_fit.js), bâtiments de fonction,
// mobilier de place (puits, étals, braseros, sanctuaire), tonneaux / caisses / bois des abords, tombes, clôtures et murets tracés.
// Règle unique : un objet ferme ce que son modèle couvre (foot.js), rien d'autre ; aucune liste d'exceptions (on passe sous le linge et
// sous une arche, pas à travers une meule ni une barque). Un bâtiment remplit ses cases closes (room_fit.js le met à leur taille).
// grid.genCell pose le drapeau Occ (bit 20) sur les cases de townSolid.walk : héros, PNJ et bêtes ne les traversent plus.
// Jamais bloquant : rues, routes, portes de ville, case devant chaque porte (ancre des PNJ et des LOCATIONS) ; sauf ce que couvre le rempart
// tel qu'on le dessine (piles de portail, tours, pans : gate_frame.js).
// Deux lectures : townSolid (case entière dès qu'un décor y loge : plans des maisons, voies des charrettes, panneaux, grimpe) et
// townSolid.walk (où l'on passe vraiment).
// townSolid.dress(t, l) : ce qui se pose devant et autour du bâtiment l (accessoire de façade, tombes), dessiné par gfx_town.js.
import { SETTLEMENTS, TC, townCell } from './settlement.js';
import { SITES } from './settle_sites.js';
import { OUTER } from './settle_strait.js';
import { FOOTR, footOf, footDiscs, cellShut } from './foot.js';
import { fenceAt, fitFences } from './fence_line.js';
import { lotCells } from './room_fit.js';
import { heart } from './settle_halls.js';
import { gateShut, wallsOf } from './gate_frame.js';

const K = (x, y) => (((x & 0xffff) << 16) | (y & 0xffff)) >>> 0;
const SOLID = new Set(), KEEP = new Set(), CNT = new Map(); // CNT : combien de choses rendent la case solide
const WALK = new Map(), PEND = []; // WALK : case fermée au pas -> qui la ferme (id d'objet de movables.js, -1 : ce qui ne bouge pas) ; PEND : objets à emprise
const solid = (k) => { SOLID.add(k); CNT.set(k, (CNT.get(k) | 0) + 1); };
const walk = (k, id = -1) => { const l = WALK.get(k); if (!l) WALK.set(k, [id]); else if (!l.includes(id)) l.push(id); };
const ACC = { tavern: 'prop_barrel', tavern_port: 'boat_row', smithy: 'forge_anvil', temple: 'shrine_z1', barracks: 'banner_z5', prison: 'prop_barricade', bathhouse: 'prop_well', mill: 'prop_cart',
  herbalist: 'mushroom_cluster_01', stable: 'haystack', black_market: 'prop_crate_02', cemetery: 'tombstone_01' }; // la fonction se lit de loin : un accessoire devant la porte

function lot(x, y) { for (const c of lotCells(x, y)) { solid(K(c[0], c[1])); walk(K(c[0], c[1])); } } // parcelle 3x3, ou la pièce agrandie (room_fit.js)
function prop(k, x, y, rot = 0, sx = 1, id = -1, sz = footOf.sz(k, sx)) { // id : celui de movables.js (lieu * 1024 + rang), pour libérer ce qu'il fermait quand il part
  const f = footOf.any(k); if (!f) return; // rien qui dépasse le genou : on marche dessus (champignons, cultures)
  const o = { id, k, x, y, rot, sx, sz, D: null }; PEND.push(o);
  if (Math.max(f.x1 - f.x0, f.z1 - f.z0) * sx < 2.6 && Math.abs(f.x0 + f.x1) + Math.abs(f.z0 + f.z1) < 0.8) { solid(K(Math.round(x), Math.round(y))); return; }
  const n = new Map(), D = discs(o); for (let i = 0; i < D.length; i += 3) { const c = K(Math.round(D[i] / 2), Math.round(D[i + 1] / 2)); n.set(c, (n.get(c) | 0) + 1); }
  for (const [c, q] of n) if (q >= 5) solid(c); // grand objet (barque, ponton, grotte, arche) : les cases où il pèse vraiment
}
const discs = (o) => o.D || (o.D = footDiscs.any(o.k, o.x, o.y, o.rot, o.sx, o.sz));
function dress(t, l) { // [clé, x, y, rot, rang d'objet déplaçable ou -1, …]
  const fn = l.loc || l.shop, k = ACC[fn] || l.acc, fx = Math.sin(l.rot), fy = Math.cos(l.rot), out = []; if (!k) return out;
  out.push([k, l.x + fx * 1.9 + fy * 0.9, l.y + fy * 1.9 - fx * 0.9, l.rot + 0.4, t.props.length + t.lots.indexOf(l)]);
  if (fn !== 'cemetery') return out;
  out.push(['shrine_z1', l.x, l.y, l.rot, -1]); // l'oratoire au milieu de l'enclos, les tombes derrière
  for (let i = 0; i < 6; i++) out.push(['tombstone_01', l.x - fx * (2.4 + (i >> 1) * 1.1) + fy * ((i & 1) * 1.6 - 0.8), l.y - fy * (2.4 + (i >> 1) * 1.1) - fx * ((i & 1) * 1.6 - 0.8), l.rot + ((K(i * 7 + (l.x | 0), l.y | 0) * 2654435761 >>> 24) / 255 - 0.5) * 0.5, -1]);
  return out;
}

for (const t of SETTLEMENTS) {
  for (const l of t.lots) {
    if (l.loc !== 'cemetery') lot(l.x, l.y);
    KEEP.add(K(l.door[0], l.door[1]));
    for (const [k, x, y, rot, i] of dress(t, l)) prop(k, x, y, rot, 1, i < 0 ? -1 : t.id * 1024 + i);
  }
  const C = wallsOf.castle(t); if (C) for (const c of C.through) KEEP.add(K(c[0], c[1])); // porte du château : élargie comme on la dessine, son passage reste libre
  t.props.forEach((p, i) => prop(p.k, p.x, p.y, p.rot, C && p.k === 'castle_gate_z5' ? C.sx : p.sx || 1, t.id * 1024 + i));
  for (const w of t.works || []) lot(w.x, w.y); // bergerie, cabane de bûcheron, chapelle, donjon (settle_kits.js)
  for (const f of t.farms) { if (f.house) lot(f.house.x, f.house.y); prop('haystack', f.hay[0], f.hay[1], f.a); }
  for (const q of t.garden || []) if (!/crop/.test(q.m)) prop(q.m, q.x, q.y, q.rot, q.s, -1, q.s); // objets des cours (garden_fill.js)
}
for (const t of SITES) { // auberge, cabane des bûcherons, feu, piles de bois, butin du repaire (settle_sites.js) ; postes des habitants libres
  for (const l of t.lots) if (l.key === 'stilt_hut' && !lotCells.room(l.x, l.y)) prop(l.key, l.x, l.y, l.rot, l.sx); else lot(...heart(l)); // hutte sur pilotis d'un repaire : dessinée telle quelle
  t.props.forEach((p, i) => prop(p.k, p.x, p.y, p.rot, p.sx || 1, t.id * 1024 + i));
  for (const a of t.anchors) KEEP.add(K(a.x, a.y));
}
for (const t of OUTER.places) t.props.forEach((p) => prop(p.k, p.x, p.y, p.rot, p.sx || 1)); // chaussée et parvis du Grand Pont, citadelle
for (const t of SETTLEMENTS) for (const fm of t.farms) fitFences.unlock(t, fm, (x, y) => SOLID.has(K(x, y))); // un champ fermé de tous côtés : une barrière s'ouvre
for (const [x, y] of fenceAt.cells()) { const k = K(x, y); solid(k); walk(k); } // clôtures et murets : toute case sous une lisse ferme le pas (fence_line.js)
// Les rues, routes et portes restent praticables (un tonneau ne coupe jamais une ruelle d'une case).
const lane = (k) => { const x = (k >>> 16) << 16 >> 16, y = (k & 0xffff) << 16 >> 16, c = townCell(x, y); return KEEP.has(k) || c === TC.STREET || c === TC.ROAD || c === TC.GATE; };
for (const k of [...SOLID, ...WALK.keys()]) if (lane(k)) { SOLID.delete(k); WALK.delete(k); }
for (const [x, y] of gateShut.cells()) { const k = K(x, y); solid(k); walk(k); } // sous une pile de portail, une tour, un pan : fermé (gate_frame.js)

// Les objets à emprise : chaque case qu'ils approchent est jugée, à sa première lecture, avec tous les pleins qui la touchent
// (foot.cellShut). Plus où tenir debout : fermée ; un bord fermé : fermée du côté qui porte le plus de l'objet (l'étal à cheval sur deux
// cases n'en ferme qu'une). NEAR : case -> objets assez proches pour compter (de la boîte de leur modèle) ; MEMO : verdicts rendus.
const NEAR = new Map(), MEMO = new Map(), R = 1 + FOOTR.body + 0.2, D = []; // pleins qui comptent : à moins d'une demi-case + corps + disque
for (const o of PEND) {
  const f = footOf.any(o.k), e = Math.hypot(Math.max(-f.x0, f.x1), Math.max(-f.z0, f.z1)) * Math.max(1, o.sx) + R, r = e / 2;
  for (let cy = Math.round(o.y - r); cy <= Math.round(o.y + r); cy++) for (let cx = Math.round(o.x - r); cx <= Math.round(o.x + r); cx++) { const k = K(cx, cy), l = NEAR.get(k); if (l) l.push(o); else NEAR.set(k, [o]); }
}
const share = (l, cx, cy, gone) => { let n = 0; if (l) for (const o of l) if (!gone || !gone(o.id)) n += cellShut.share(discs(o), cx, cy); return n; };
function judge(k, gone) { // ferme-t-elle au pas ? la liste de ceux qui la ferment, ou null ; gone(id) : ceux qui sont partis ne comptent plus
  if (!gone && MEMO.has(k)) return MEMO.get(k);
  let out = WALK.get(k) || null; const l = NEAR.get(k);
  if (out && gone) { out = out.filter((i) => i < 0 || !gone(i)); if (!out.length) out = null; }
  if (l && !lane(k)) {
    const cx = (k >>> 16) << 16 >> 16, cy = (k & 0xffff) << 16 >> 16, hit = []; D.length = 0;
    for (const o of l) { if (gone && gone(o.id)) continue; const Q = discs(o), n0 = D.length; for (let i = 0; i < Q.length; i += 3) if (Math.abs(Q[i] - cx * 2) < R + Q[i + 2] && Math.abs(Q[i + 1] - cy * 2) < R + Q[i + 2]) D.push(Q[i], Q[i + 1], Q[i + 2]); if (D.length > n0) hit.push(o.id); }
    if (hit.length && cellShut.close(D, cx, cy, (nx, ny) => { const nk = K(nx, ny), w = WALK.get(nk); return w && w.includes(-1) ? -1 : share(NEAR.get(nk), nx, ny, gone); })) { out = out ? out.slice() : []; for (const i of hit) if (!out.includes(i)) out.push(i); } // seuls ceux qui y touchent la ferment
  }
  if (!gone) MEMO.set(k, out); return out;
}

export function townSolid(x, y) { return SOLID.has(K(x, y)); }
townSolid.dress = dress;
townSolid.count = () => SOLID.size;
townSolid.n = (x, y) => (SOLID.has(K(x, y)) ? CNT.get(K(x, y)) | 0 : 0);
townSolid.walk = (x, y) => !!judge(K(x, y)); // fermée au pas (grid.genCell : drapeau Occ)
townSolid.who = (x, y) => judge(K(x, y)); // qui la ferme : ids d'objets de movables.js (-1 : ce qui ne bouge pas), ou null
townSolid.left = (x, y, gone) => !!judge(K(x, y), gone); // reste-t-elle fermée quand ceux que gone(id) désigne sont partis ? (movables.js)
// L'objet posé qui pèse le plus sur la case { id, k, x, y, rot, sx, sz }, ou null ; gone(id) : ceux qui sont partis (thing_at.js : ce qu'on grimpe).
townSolid.on = (x, y, gone) => { let b = null, n = 0; for (const o of NEAR.get(K(x, y)) || []) { if (gone && gone(o.id)) continue; const q = cellShut.share(discs(o), x, y); if (q > n) { n = q; b = o; } } return b; };
