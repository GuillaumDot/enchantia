// www/src/town_solid.js — Emprise au sol des bourgs (pur, sans Three) : maisons (parcelle 3x3, ou plus grande : room_fit.js), bâtiments de fonction,
// mobilier de place (puits, étals, braseros, sanctuaire), tonneaux / caisses / bois des abords, tombes, clôtures et murets tracés.
// grid.genCell pose le drapeau Occ (bit 20) sur les cases de townSolid.walk : héros, PNJ et bêtes ne les traversent plus.
// Jamais bloquant : rues, routes, portes de ville, case devant chaque porte (ancre des PNJ et des LOCATIONS) ; sauf ce que couvre le rempart
// tel qu'on le dessine (piles de portail, tours, pans : gate_frame.js).
// Deux lectures : townSolid (case entière dès qu'un décor y loge : plans des maisons, voies des charrettes, panneaux, grimpe) et
// townSolid.walk (où l'on passe vraiment) : un objet n'y ferme que ce que son modèle couvre (foot.js), maisons et murs par cases.
import { SETTLEMENTS, TC, townCell } from './settlement.js';
import { SITES } from './settle_sites.js';
import { footOf, footDiscs, cellShut } from './foot.js';
import { fenceAt } from './fence_line.js';
import { lotCells } from './room_fit.js';
import { gateShut } from './gate_frame.js';

const K = (x, y) => (((x & 0xffff) << 16) | (y & 0xffff)) >>> 0;
const SOLID = new Set(), KEEP = new Set(), CNT = new Map(); // CNT : combien de choses rendent la case solide
const WALK = new Map(), PEND = []; // WALK : case fermée au pas -> qui la ferme (id d'objet de movables.js, -1 : ce qui ne bouge pas) ; PEND : objets à emprise
const solid = (k) => { SOLID.add(k); CNT.set(k, (CNT.get(k) | 0) + 1); };
const walk = (k, id = -1) => { const l = WALK.get(k); if (!l) WALK.set(k, [id]); else if (!l.includes(id)) l.push(id); };
// Décors traversables : linge étendu (on passe dessous), champignons, bannière plantée au sol ; meule = ancre du fermier.
const SOFT = /laundry|mushroom|banner|boat|haystack/;
const ACC = { tavern: 'prop_barrel', tavern_port: 0, smithy: 'forge_anvil', temple: 'shrine_z1', barracks: 0, prison: 'prop_barricade', bathhouse: 'prop_well', mill: 'prop_cart', herbalist: 0, stable: 0, black_market: 'prop_crate_02', cemetery: 'tombstone_01' };

function lot(x, y) { for (const c of lotCells(x, y)) { solid(K(c[0], c[1])); walk(K(c[0], c[1])); } } // parcelle 3x3, ou la pièce agrandie (room_fit.js)
function prop(k, x, y, rot = 0, sx = 1, id = -1) { // id : celui de movables.js (lieu * 1024 + rang), pour libérer ce qu'il fermait quand il part
  if (SOFT.test(k)) return;
  const c = K(Math.round(x), Math.round(y)); solid(c);
  if (footOf(k)) PEND.push({ id, k, x, y, rot, sx, D: null }); else walk(c, id);
}
function huge(k, x, y, rot, sx) { // grand décor fixe d'un lieu (points remarquables, settle_marks.js) : 3x3 cases ; arche géante : ses deux piles, on passe dessous
  const big = (c) => { solid(c); walk(c); };
  if (/archway/.test(k)) { for (const d of [-0.8, 0.8]) big(K(Math.round(x + Math.cos(rot) * d * sx), Math.round(y - Math.sin(rot) * d * sx))); return; }
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) big(K(Math.round(x) + dx, Math.round(y) + dy));
}

for (const t of SETTLEMENTS) {
  for (const l of t.lots) {
    lot(l.x, l.y); KEEP.add(K(l.door[0], l.door[1]));
    const fx = Math.sin(l.rot), fy = Math.cos(l.rot), a = ACC[l.loc || l.shop];
    if (a) prop(a, l.x + fx * 1.9 + fy * 0.9, l.y + fy * 1.9 - fx * 0.9, l.rot + 0.4, 1, t.id * 1024 + t.props.length + t.lots.indexOf(l)); // accessoire de façade (gfx_town LOC)
    if (l.loc === 'cemetery') for (let i = 0; i < 6; i++) prop('tomb', l.x - fx * (2.4 + (i >> 1) * 1.1) + fy * ((i & 1) * 1.6 - 0.8), l.y - fy * (2.4 + (i >> 1) * 1.1) - fx * ((i & 1) * 1.6 - 0.8));
  }
  t.props.forEach((p, i) => prop(p.k, p.x, p.y, p.rot, p.sx || 1, t.id * 1024 + i));
  for (const w of t.works || []) lot(w.x, w.y); // bergerie, cabane de bûcheron, chapelle, donjon (settle_kits.js)
  for (const f of t.farms) if (f.house) lot(f.house.x, f.house.y);
  for (const q of t.garden || []) if (!/crop/.test(q.m)) prop(q.m, q.x, q.y, q.rot, q.s); // objets des cours (garden_fill.js)
}
for (const t of SITES) { // auberge, cabane des bûcherons, feu, piles de bois, butin du repaire (settle_sites.js) ; postes des habitants libres
  for (const l of t.lots) lot(l.x, l.y);
  t.props.forEach((p, i) => (p.sx >= 2 ? huge : prop)(p.k, p.x, p.y, p.rot, p.sx || 1, t.id * 1024 + i));
  for (const a of t.anchors) KEEP.add(K(a.x, a.y));
}
for (const [x, y] of fenceAt.cells()) { const k = K(x, y); solid(k); walk(k); } // clôtures et murets : toute case sous une lisse ferme le pas (fence_line.js)
// Les rues, routes et portes restent praticables (un tonneau ne coupe jamais une ruelle d'une case).
const lane = (k) => { const x = (k >>> 16) << 16 >> 16, y = (k & 0xffff) << 16 >> 16, c = townCell(x, y); return KEEP.has(k) || c === TC.STREET || c === TC.ROAD || c === TC.GATE; };
for (const k of [...SOLID, ...WALK.keys()]) if (lane(k)) { SOLID.delete(k); WALK.delete(k); }
for (const [x, y] of gateShut.cells()) { const k = K(x, y); solid(k); walk(k); } // sous une pile de portail, une tour, un pan : fermé (gate_frame.js)

// Les objets à emprise : chaque case qu'ils approchent est jugée, à sa première lecture, avec tous les pleins qui la touchent
// (foot.cellShut). Plus où tenir debout : fermée ; un bord fermé : fermée du côté qui porte le plus de l'objet (l'étal à cheval sur deux
// cases n'en ferme qu'une). NEAR : case -> objets assez proches pour compter (de la boîte de leur modèle) ; MEMO : verdicts rendus.
const NEAR = new Map(), MEMO = new Map(), R = 1 + 0.3 + 0.2, D = []; // pleins qui comptent : à moins d'une demi-case + corps + disque
for (const o of PEND) {
  const f = footOf(o.k), e = Math.hypot(Math.max(-f.x0, f.x1), Math.max(-f.z0, f.z1)) * Math.max(1, o.sx) + R, r = e / 2;
  for (let cy = Math.round(o.y - r); cy <= Math.round(o.y + r); cy++) for (let cx = Math.round(o.x - r); cx <= Math.round(o.x + r); cx++) { const k = K(cx, cy), l = NEAR.get(k); if (l) l.push(o); else NEAR.set(k, [o]); }
}
const discs = (o) => o.D || (o.D = footDiscs(o.k, o.x, o.y, o.rot, o.sx));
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
townSolid.count = () => SOLID.size;
townSolid.n = (x, y) => (SOLID.has(K(x, y)) ? CNT.get(K(x, y)) | 0 : 0);
townSolid.walk = (x, y) => !!judge(K(x, y)); // fermée au pas (grid.genCell : drapeau Occ)
townSolid.who = (x, y) => judge(K(x, y)); // qui la ferme : ids d'objets de movables.js (-1 : ce qui ne bouge pas), ou null
townSolid.left = (x, y, gone) => !!judge(K(x, y), gone); // reste-t-elle fermée quand ceux que gone(id) désigne sont partis ? (movables.js)
