// www/src/gfx_town.js — Rendu des bourgs de settlement.js avec les modèles du manifeste : maisons tournées vers leur rue,
// bâtiments de fonction (taverne, forge, temple, caserne…), remparts + portes + tours, étals et braseros sur la place,
// fermes (maison, meule, clôture), poteaux aux portes, ponts posés à la volée là où une route coupe l'eau.
// Le monde compte une vingtaine de bourgs et de lieux : seuls ceux proches du joueur existent dans la scène (streaming).
import * as THREE from '../vendor/three.module.min.js';
import { SETTLEMENTS, ROADS } from './settlement.js';
import { SITES } from './settle_sites.js';
import { roadMarksTick } from './gfx_road_marks.js';
import { featTick } from './gfx_feat.js';
import { FIRE_ANCHORS } from './gfx_fire.js';
import { roomAt, GATES } from './interiors.js';
import { heightAt } from './relief.js';
import { bridgeTick } from './gfx_bridge.js';
import { dressGate } from './gfx_gate.js';
import { footOf } from './gfx_found.js';
import { boardAt } from './board_spot.js';
import { footBumps } from './foot_bumps.js';
import { bumpReg, bumpReset } from './bumps.js';
import { fenceMesh } from './gfx_fence.js';
import { gardenPieces } from './gfx_garden.js';
import { modelFor } from './room_fit.js';
import { wallsOf } from './gate_frame.js';

const C = 2;
const HOUSES = ['house_z1_01', 'house_z1_02', 'house_z1_03'];
const TIER = [[0, 0.84], [0, 0.96], [1, 1.1]]; // [variante, échelle] : masures en lisière, maisons, demeures de notables au coeur
const LOC = { // bâtiment + accessoire devant la porte : la fonction se lit de loin
  tavern: ['tavern_z1', 'prop_barrel'], tavern_port: ['tavern_z1_02', 'boat_row'], smithy: ['bldg_forge', 'forge_anvil'],
  temple: ['bldg_temple', 'shrine_z1'], barracks: ['bldg_barracks', 'banner_z5'], prison: ['house_z1_03', 'prop_barricade'],
  bathhouse: ['bldg_baths', 'prop_well'], mill: ['bldg_mill', 'prop_cart'], herbalist: ['house_z1_01', 'mushroom_cluster_01'],
  stable: ['bldg_stable', 'haystack'], black_market: ['house_z1_01', 'prop_crate_02'], cemetery: ['shrine_z1', 'tombstone_01']
};
const SMALL = /int_|prop_|fence|tomb|wood|laundry|hay|anvil|mushroom|boat|banner|sign/;
const WALL = { wall: ['castle_wall_z5', 2.05], gate: ['castle_gate_z5', 1.15], tower: ['watchtower_z2', 1], pal: ['wall_wood', 1.03] }; // pal : palissade des villes de bois
const ALL = [...SETTLEMENTS, ...SITES];
const hv = (x, y, k) => { let h = Math.imul(x | 0, 73856093) ^ Math.imul(y | 0, 19349663) ^ Math.imul(k, 83492791); h = Math.imul(h ^ (h >>> 13), 0x5bd1e995); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };

// Décors répétés (remparts, clôtures, étals, tonneaux…) : 1 InstancedMesh par sous-maillage et par bourg -> quelques draw calls
const BATCH = /castle_wall|wall_wood|watchtower|fence|market_stall|prop_well|tomb|haystack|woodpile|prop_barrel|prop_crate|laundry|signpost|prop_lantern|stump|log_fallen|pillar_broken|palisade|int_bench|prop_cart|ore_|boat_row|ruin_wall|rubble|bush_0|crop_stage|prop_fresh/;
const HOUSE = /^house_z1|^stilt_hut/, ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const NEAR = 58, FAR = 100; // streaming : un bourg est instancié à moins de r + NEAR cases du joueur, libéré au-delà de r + FAR (RAM iPhone)
const STYLE = { // architecture par région : [modèles de maison, échelle de base] — bois des marais (plus de pilotis : room_fit.js) et des forêts, pierre des marches
  stilt: [['house_z1_03', 'house_z1_01', 'house_z1_03'], 0.86], wood: [['house_z1_03', 'house_z1_01', 'house_z1_03'], 0.88], stone: [['house_z1_02', 'house_z1_01', 'house_z1_02'], 1]
};
let curT = null, cur = null, lotId = 0; // lotId : pièce visitable du bâtiment en cours de pose (interiors.js) -> masqué quand on y entre
function put(spawn, ctx, key, x, y, rot, sx = 1, sz = sx, pi = -1, sy = 1) { // pi : rang de l'objet déplaçable (movables.js), suivi par gfx_heft
  const fb = curT && footBumps(ctx.bumps || (ctx.bumps = ctx.hmap.bumps = bumpReg()), key, x * C, y * C, rot, sx, sz, pi >= 0 ? curT.id * 1024 + pi : -1, curT.id) && pi >= 0 ? [key, rot, sx, sz, curT.id] : null; // ses pleins, boîtes dures que les corps contournent (foot_bumps.js) ; fb : elles le suivent quand on le déplace (gfx_heft)
  if (curT && (BATCH.test(key) || (lotId && HOUSE.test(key)))) { (cur.batch[key] || (cur.batch[key] = [])).push({ x, y, rot, sx, sy, sz, lot: lotId, pi, h: heightAt(ctx.grid, x, y), fb }); return null; } // maisons : 2 draw calls par modèle et par bourg, plus 2 par maison
  const a = spawn(ctx, key, x * C, y * C, rot); if (!a) return null;
  a.position.y = heightAt(ctx.grid, x, y); if (sx !== 1 || sz !== 1 || sy !== 1) a.scale.set(sx, sy, sz); // chaque pièce à l'altitude de son replat (relief.js)
  if (cur) cur.solo.push({ key, a, x, y, rot, sx, sz }); // fondations posées au chargement du modèle (found.js)
  a.userData.town = 1; if (pi >= 0 && cur) cur.mv.set(pi, { a, parts: null, p: { x, y }, fb }); if (SMALL.test(key)) a.userData.vr = 22; else if (lotId) a.userData.lot = lotId; // petits décors : visibles de plus près (draw calls)
  if (cur) { cur.pieces.push(a); const an = FIRE_ANCHORS[key]; if (an && ctx.fireFx) ctx.fireFx.sp.push({ a, an }); } // torches, braseros, feux : flammes (gfx_fire)
  return a;
}

function room(spawn, ctx, x, y, k0, rot, sx, style) { // bâtiment visitable : le modèle a la taille, l'orientation et la façade de sa pièce (room_fit.js)
  const r = roomAt(Math.round(x), Math.round(y));
  if (!r || !r.in || r.x !== Math.round(x) || r.y !== Math.round(y)) return put(spawn, ctx, k0 === 'stilt_hut' ? 'house_z1_03' : k0, x, y, rot, sx); // pas de pilotis : ce qu'on voit dehors se visite
  const m = modelFor(r, style); return put(spawn, ctx, m.k, m.x, m.y, m.rot, m.sx, m.sz, -1, m.sy);
}

function big(spawn, ctx, p, i) { // pièce d'un point remarquable (settle_marks.js) : seule, à l'échelle entière, vue de plus loin qu'un décor
  const t = curT, rec = cur; curT = null; const a = put(spawn, ctx, p.k, p.x, p.y, p.rot, p.sx, p.sx, i); curT = t;
  if (a) { a.scale.y = p.sx; a.userData.vr = 120; return a; }
  ctx.townLoad(p.k).then(() => { // arbre de la flore (sans repli) : posé quand son modèle arrive
    const b = !rec.dead && spawn(ctx, p.k, p.x * C, p.y * C, p.rot); if (!b) return;
    b.position.y = heightAt(ctx.grid, p.x, p.y); b.scale.setScalar(p.sx); Object.assign(b.userData, { town: 1, vr: 120 }); rec.pieces.push(b);
  });
  return null;
}

export function placeTowns(ctx, spawn, load) { // à l'init : rien n'est instancié ; townTick construit les bourgs proches (streaming)
  ctx.townTick = townTick; ctx.townLoad = load; ctx.townSpawn = spawn; ctx.townObjs = new Map(); ctx.setPieces = ctx.setPieces || []; // liste vide : updateSetPieces appelle quand même townTick
  ctx.bridgeScan = ROADS.map((r) => new Uint8Array(r.cells.length >> 1)); ctx.bridgeSpawn = spawn;
  return SETTLEMENTS.length + SITES.length;
}

function buildTown(ctx, t) {
  const spawn = ctx.townSpawn, rec = { t, pieces: [], groups: [], batch: {}, solo: [], lots: [], mv: new Map(), dead: false }; curT = t; cur = rec; ctx.townObjs.set(t.id, rec);
  if (t.farms) { // bourg (settlement.js)
    const [HS, base] = STYLE[t.style] || [HOUSES, 0];
    for (const l of t.lots) {
      const fx = Math.sin(l.rot), fy = Math.cos(l.rot), j = (hv(l.x, l.y, 1) - 0.5) * 0.12, fn = l.loc || l.shop; // légère irrégularité d'alignement
      lotId = (roomAt(l.x, l.y) || cur).id | 0;
      if (fn && LOC[fn]) {
        const [b, acc] = LOC[fn];
        room(spawn, ctx, l.x, l.y, b, l.rot + j, 1, t.style); lotId = 0;
        put(spawn, ctx, acc, l.x + fx * 1.9 + fy * 0.9, l.y + fy * 1.9 - fx * 0.9, l.rot + 0.4, 1, 1, t.props.length + t.lots.indexOf(l));
        if (fn === 'cemetery') for (let i = 0; i < 6; i++) put(spawn, ctx, 'tombstone_01', l.x - fx * (2.4 + (i >> 1) * 1.1) + fy * ((i & 1) * 1.6 - 0.8), l.y - fy * (2.4 + (i >> 1) * 1.1) - fx * ((i & 1) * 1.6 - 0.8), l.rot + (hv(i, l.x, 3) - 0.5) * 0.5);
      } else if (l.kind === 'shack') room(spawn, ctx, l.x, l.y, 'house_z1_03', l.rot + j * 2, 0.8 + hv(l.x, l.y, 4) * 0.1, 'wood'); // faubourg
      else if (base) room(spawn, ctx, l.x, l.y, HS[(hv(l.x, l.y, 2) * 3) | 0], l.rot + j, base + (l.tier | 0) * 0.07 + hv(l.x, l.y, 4) * 0.08, t.style);
      else {
        const [v, sc] = TIER[l.tier | 0], k = l.tier === 2 ? 'house_z1_02' : HOUSES[(hv(l.x, l.y, 2) * 3 + v) % 3 | 0];
        room(spawn, ctx, l.x, l.y, k, l.rot + j, sc + hv(l.x, l.y, 4) * 0.08, l.tier === 2 ? 'stone' : '');
      }
    }
    lotId = 0;
    const tg = GATES.filter((g) => g.town === t.id); // portails dans l'axe du rempart, sur le passage réel de la rue + herse mobile (gfx_interior)
    for (const w of wallsOf(t)) { const [k, sx] = WALL[w.k]; put(spawn, ctx, k, w.x, w.y, w.rot, w.sx || sx, 1); } // pans rognés et comblés jusqu'aux portails (gate_frame.js)
    for (const g of tg) {
      const rot = g.f.rot, sx = g.f.sx, a = put(spawn, ctx, 'castle_gate_z5', g.x, g.y, rot, sx, 1.25), b = put(spawn, ctx, 'prop_portcullis', g.x, g.y, rot, sx * 0.98, 1);
      if (a) a.scale.y = 1 + (sx - 1) * 0.45; if (b) { b.scale.y = (a ? a.scale.y : 1) * 1.08; b.userData.vr = 0; const dr = dressGate(ctx, a, b, g, sx, a ? a.scale.y : 1); cur.pieces.push(dr.grp); (ctx.gateProps || (ctx.gateProps = [])).push({ a: b, g, d: a, dr }); } // battants vers l'intérieur (gfx_gate.js)
    }
    for (const f of t.farms) {
      lotId = f.house ? (roomAt(f.house.x, f.house.y) || cur).id | 0 : 0;
      if (f.house) room(spawn, ctx, f.house.x, f.house.y, HS[(hv(f.house.x, f.house.y, 5) * 3) | 0], f.house.rot, base || 1, t.style);
      lotId = 0; put(spawn, ctx, 'haystack', f.hay[0], f.hay[1], f.a);
    }
    for (const w of t.works || []) put(spawn, ctx, w.k, w.x, w.y, w.rot, w.sx, w.sx); // bâtiments de travail des motifs (settle_kits.js)
  } else for (const l of t.lots) { lotId = (roomAt(l.x, l.y) || cur).id | 0; if (lotId && /^(house|tavern|stilt)/.test(l.key)) room(spawn, ctx, l.x, l.y, l.key, l.rot, l.sx, 'wood'); else put(spawn, ctx, l.key, l.x, l.y, l.rot, l.sx, l.sx); } // lieu de regroupement (settle_sites.js)
  lotId = 0;
  const cg = wallsOf.castle(t); // porte du château élargie sur l'escalier de sa rue (gate_frame.js)
  t.props.forEach((p, i) => (t.kind === 'mark' && p.sx > 1.3 ? big(spawn, ctx, p, i) : cg && p.k === 'castle_gate_z5' ? put(spawn, ctx, p.k, p.x, p.y, p.rot, cg.sx, cg.sx, i) : put(spawn, ctx, p.k, p.x, p.y, p.rot, p.sx || 1, p.sx && !BATCH.test(p.k) ? p.sx : 1, i)));
  const fz = fenceMesh(ctx, t); for (const w of fz.stones) put(spawn, ctx, 'ruin_wall_01', w.x, w.y, w.rot, w.sx, 1); // clôtures et murets tracés (fence_line.js, gfx_fence.js)
  if (fz.g) { ctx.scene.add(fz.g); rec.groups.push(fz.g); }
  for (const q of gardenPieces(t)) put(spawn, ctx, q.m, q.x, q.y, q.rot, q.s, q.s); // cours, potagers et haies (gfx_garden.js)
  const bd = boardAt(t.id); if (bd) put(spawn, ctx, 'notice_board', bd.x, bd.y, bd.rot); // panneau d'affichage de la place (boards.js), hors t.props : les rangs des objets déplaçables ne bougent pas
  curT = cur = null;
  const pl = [], keys = new Set([...Object.keys(rec.batch), ...rec.solo.map((q) => q.key)]); // chaque construction épouse le relief (found.js)
  Promise.all([...keys].map((k) => ctx.townLoad(k).then((root) => {
    if (!root || rec.dead) return; const fp = footOf(k, root);
    if (rec.batch[k]) { footOf.fit(ctx.grid, k, fp, rec.batch[k], pl); batch(ctx, rec, k, root); }
    for (const q of rec.solo) if (q.key === k) { footOf.fit(ctx.grid, k, fp, [q], pl); if (!q.k) { q.a.position.y = q.h; if (q.tx || q.tz) q.a.rotation.set(q.tx, q.a.rotation.y, q.tz, 'YXZ'); } }
  }, () => null))).then(() => { rec.solo = null; const im = !rec.dead && footOf.plinths(pl); if (!im) return; const g = new THREE.Group(); g.add(im); g.userData = { town: rec.t.id, t: rec.t, key: 'found' }; ctx.scene.add(g); rec.groups.push(g); });
}

function dropTown(ctx, rec) { // bourg trop loin : objets retirés de la scène, des décors suivis et des feux (géométries partagées conservées)
  rec.dead = true; ctx.townObjs.delete(rec.t.id); bumpReset.town(ctx.bumps, rec.t.id); // ses boîtes dures partent avec lui
  const gone = new Set(rec.pieces);
  for (const a of rec.pieces) { ctx.scene.remove(a); for (const r of a.userData.roofs || []) r.material.dispose(); }
  for (const g of rec.groups) { ctx.scene.remove(g); for (const im of g.children) im.dispose(); }
  ctx.setPieces = (ctx.setPieces || []).filter((a) => !gone.has(a));
  if (ctx.fireFx) ctx.fireFx.sp = ctx.fireFx.sp.filter((q) => !gone.has(q.a));
  if (ctx.gateProps) ctx.gateProps = ctx.gateProps.filter((q) => !gone.has(q.a));
  for (const id of rec.lots) ctx.lotInst.delete(id);
}

const _m = new THREE.Matrix4();
function batch(ctx, rec, key, root) {
  const list = rec.batch[key], g = new THREE.Group(); root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh) return;
    const im = new THREE.InstancedMesh(o.geometry, o.material, list.length); im.castShadow = im.receiveShadow = true;
    list.forEach((p, i) => {
      im.setMatrixAt(i, footOf.mat(_m, p, p.sx, key.startsWith('pillar') ? p.sx : p.sy || 1, p.sz, o.matrixWorld)); // cisaillé : le rempart suit la pente
      if (p.pi >= 0) { let e = rec.mv.get(p.pi); if (!e) rec.mv.set(p.pi, e = { a: null, parts: [], p, key }); e.parts.push({ im, i, w: o.matrixWorld }); }
      if (p.lot) { const L = ctx.lotInst || (ctx.lotInst = new Map()); let e = L.get(p.lot); if (!e) { L.set(p.lot, e = { x: p.x * C, z: p.y * C, parts: [], cut: false }); rec.lots.push(p.lot); } e.parts.push({ im, i, m: _m.clone() }); } // instance masquable (maison ouverte en coupe)
    });
    im.computeBoundingSphere(); g.add(im);
  });
  g.userData = { town: rec.t.id, t: rec.t, key: 'batch_' + key }; ctx.scene.add(g); rec.groups.push(g);
}

const _s = new THREE.Sphere();
function near(g, cx, cy) { // distance (cases) du joueur au bord de ce que porte le groupe : une ferme loin du centre reste visible quand on la longe
  let b = g.userData.bs;
  if (!b) { const all = new THREE.Box3(); for (const im of g.children) { if (!im.boundingSphere) im.computeBoundingSphere(); _s.copy(im.boundingSphere).applyMatrix4(im.matrixWorld); all.expandByPoint(_s.center.clone().addScalar(-_s.radius)).expandByPoint(_s.center.clone().addScalar(_s.radius)); } all.getBoundingSphere(_s); b = g.userData.bs = [_s.center.x / C, _s.center.z / C, _s.radius / C]; }
  return Math.hypot(b[0] - cx, b[1] - cy) - b[2];
}
function stream(ctx, cx, cy) { // au plus un bourg construit par passage (pas de à-coup), les plus proches d'abord
  let best = null, bd = 1e9;
  for (const t of ALL) {
    const d = Math.hypot(t.x - cx, t.y - cy) - (t.r || 6), rec = ctx.townObjs.get(t.id);
    if (rec) { if (d > FAR) dropTown(ctx, rec); else for (const g of rec.groups) g.visible = near(g, cx, cy) < 12 + (ctx.view || 36) * 0.5; }
    else if (d < NEAR && d < bd) { bd = d; best = t; }
  }
  if (best) buildTown(ctx, best);
  return best ? 1 : 0;
}

export function cutLot(e, on) { if (e.cut === on) return; e.cut = on; for (const q of e.parts) { q.im.setMatrixAt(q.i, on ? ZERO : q.m); q.im.instanceMatrix.needsUpdate = true; } } // masque / rétablit une maison instanciée

function townTick(ctx, px, pz) {
  const g = ctx.grid; if (!g || (ctx.townT = (ctx.townT | 0) + 1) % 20 !== 1) return 0;
  const cx = px / C, cy = pz / C; let n = 0;
  stream(ctx, cx, cy);
  roadMarksTick(ctx, cx, cy); // bornes, lanternes et cairns le long des routes et sentiers
  featTick(ctx, cx, cy); // curiosités naturelles : ruines, pierres levées, troncs couchés (biome_feat.js)
  n += bridgeTick(ctx, cx, cy, (k, x, y, rot, sx, sz) => put(ctx.bridgeSpawn, ctx, k, x, y, rot, sx, sz)); // ponts : tabliers et planchers (gfx_bridge.js)
  return n;
}
