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
import { heightAt, reliefCell } from './relief.js';
import { boardAt } from './board_spot.js';

const C = 2, DECK_TOP = 0.36, BW = 2.05, R = {}; // dessus du tablier de bridge_wood au-dessus de sa base, largeur du modèle (m)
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
const BATCH = /castle_wall|wall_wood|watchtower|fence|market_stall|prop_well|tomb|haystack|woodpile|prop_barrel|prop_crate|laundry|signpost|prop_lantern|stump|log_fallen|pillar_broken|palisade|int_bench|prop_cart|ore_|boat_row|ruin_wall|rubble/;
const HOUSE = /^house_z1|^stilt_hut/, ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const NEAR = 58, FAR = 100; // streaming : un bourg est instancié à moins de r + NEAR cases du joueur, libéré au-delà de r + FAR (RAM iPhone)
const STYLE = { // architecture par région : [modèles de maison, échelle de base] — pilotis des marais, bois des forêts, pierre des marches
  stilt: [['stilt_hut', 'stilt_hut', 'stilt_hut'], 0.86], wood: [['house_z1_03', 'house_z1_01', 'house_z1_03'], 0.88], stone: [['house_z1_02', 'house_z1_01', 'house_z1_02'], 1]
};
let curT = null, cur = null, lotId = 0; // lotId : pièce visitable du bâtiment en cours de pose (interiors.js) -> masqué quand on y entre
function put(spawn, ctx, key, x, y, rot, sx = 1, sz = sx, pi = -1) { // pi : rang de l'objet déplaçable (movables.js), suivi par gfx_heft
  if (curT && (BATCH.test(key) || (lotId && HOUSE.test(key)))) { (cur.batch[key] || (cur.batch[key] = [])).push({ x, y, rot, sx, sz, lot: lotId, pi, h: heightAt(ctx.grid, x, y) }); return null; } // maisons : 2 draw calls par modèle et par bourg, plus 2 par maison
  const a = spawn(ctx, key, x * C, y * C, rot); if (!a) return null;
  a.position.y = heightAt(ctx.grid, x, y); if (sx !== 1 || sz !== 1) a.scale.set(sx, 1, sz); // chaque pièce à l'altitude de son replat (relief.js)
  a.userData.town = 1; if (pi >= 0 && cur) cur.mv.set(pi, { a, parts: null, p: { x, y } }); if (SMALL.test(key)) a.userData.vr = 22; else if (lotId) a.userData.lot = lotId; // petits décors : visibles de plus près (draw calls)
  if (cur) { cur.pieces.push(a); const an = FIRE_ANCHORS[key]; if (an && ctx.fireFx) ctx.fireFx.sp.push({ a, an }); } // torches, braseros, feux : flammes (gfx_fire)
  return a;
}

export function placeTowns(ctx, spawn, load) { // à l'init : rien n'est instancié ; townTick construit les bourgs proches (streaming)
  ctx.townTick = townTick; ctx.townLoad = load; ctx.townSpawn = spawn; ctx.townObjs = new Map(); ctx.setPieces = ctx.setPieces || []; // liste vide : updateSetPieces appelle quand même townTick
  ctx.bridgeScan = ROADS.map((r) => new Uint8Array(r.cells.length >> 1)); ctx.bridgeSpawn = spawn;
  return SETTLEMENTS.length + SITES.length;
}

function buildTown(ctx, t) {
  const spawn = ctx.townSpawn, rec = { t, pieces: [], groups: [], batch: {}, lots: [], mv: new Map(), dead: false }; curT = t; cur = rec; ctx.townObjs.set(t.id, rec);
  if (t.farms) { // bourg (settlement.js)
    const [HS, base] = STYLE[t.style] || [HOUSES, 0];
    for (const l of t.lots) {
      const fx = Math.sin(l.rot), fy = Math.cos(l.rot), j = (hv(l.x, l.y, 1) - 0.5) * 0.12, fn = l.loc || l.shop; // légère irrégularité d'alignement
      lotId = (roomAt(l.x, l.y) || cur).id | 0;
      if (fn && LOC[fn]) {
        const [b, acc] = LOC[fn];
        put(spawn, ctx, b, l.x, l.y, l.rot + j); lotId = 0;
        put(spawn, ctx, acc, l.x + fx * 1.9 + fy * 0.9, l.y + fy * 1.9 - fx * 0.9, l.rot + 0.4, 1, 1, t.props.length + t.lots.indexOf(l));
        if (fn === 'cemetery') for (let i = 0; i < 6; i++) put(spawn, ctx, 'tombstone_01', l.x - fx * (2.4 + (i >> 1) * 1.1) + fy * ((i & 1) * 1.6 - 0.8), l.y - fy * (2.4 + (i >> 1) * 1.1) - fx * ((i & 1) * 1.6 - 0.8), l.rot + (hv(i, l.x, 3) - 0.5) * 0.5);
      } else if (l.kind === 'shack') put(spawn, ctx, 'stilt_hut', l.x, l.y, l.rot + j * 2, 0.8 + hv(l.x, l.y, 4) * 0.1); // faubourg
      else if (base) put(spawn, ctx, HS[(hv(l.x, l.y, 2) * 3) | 0], l.x, l.y, l.rot + j, base + (l.tier | 0) * 0.07 + hv(l.x, l.y, 4) * 0.08);
      else {
        const [v, sc] = TIER[l.tier | 0], k = l.tier === 2 ? 'house_z1_02' : HOUSES[(hv(l.x, l.y, 2) * 3 + v) % 3 | 0];
        put(spawn, ctx, k, l.x, l.y, l.rot + j, sc + hv(l.x, l.y, 4) * 0.08);
      }
    }
    lotId = 0;
    const tg = GATES.filter((g) => g.town === t.id); // portails centrés sur le passage réel de la rue + herse mobile (gfx_interior)
    for (const w of t.walls) { const g = tg.find((q) => Math.hypot(q.x - w.x, q.y - w.y) < 0.55 + q.w * 0.6); if (g) continue; const [k, sx] = WALL[w.k === 'gate' ? 'wall' : w.k]; put(spawn, ctx, k, w.x, w.y, w.rot, w.sx || sx, 1); }
    for (const g of tg) {
      const rot = -g.a - Math.PI / 2, sx = g.w * 0.85, a = put(spawn, ctx, 'castle_gate_z5', g.x, g.y, rot, sx, 1.25), b = put(spawn, ctx, 'prop_portcullis', g.x, g.y, rot, sx * 0.98, 1);
      if (a) a.scale.y = 1 + (sx - 1) * 0.45; if (b) { b.scale.y = (a ? a.scale.y : 1) * 1.08; b.userData.vr = 0; (ctx.gateProps || (ctx.gateProps = [])).push({ a: b, g }); }
    }
    for (const f of t.farms) {
      const dx = Math.cos(f.a), dy = Math.sin(f.a);
      lotId = f.house ? (roomAt(f.house.x, f.house.y) || cur).id | 0 : 0;
      if (f.house) put(spawn, ctx, HS[(hv(f.house.x, f.house.y, 5) * 3) | 0], f.house.x, f.house.y, f.house.rot, base || 1);
      lotId = 0; put(spawn, ctx, 'haystack', f.hay[0], f.hay[1], f.a);
      for (const q of f.fence) put(spawn, ctx, 'fence_wood', q[0], q[1], Math.atan2(-dx, -dy) + (q[2] ? Math.PI / 2 : 0), 1.9, 1);
    }
  } else for (const l of t.lots) { lotId = (roomAt(l.x, l.y) || cur).id | 0; put(spawn, ctx, l.key, l.x, l.y, l.rot, l.sx, l.sx); } // lieu de regroupement (settle_sites.js)
  lotId = 0;
  t.props.forEach((p, i) => put(spawn, ctx, p.k, p.x, p.y, p.rot, p.sx || 1, p.sx && !BATCH.test(p.k) ? p.sx : 1, i));
  const bd = boardAt(t.id); if (bd) put(spawn, ctx, 'notice_board', bd.x, bd.y, bd.rot); // panneau d'affichage de la place (boards.js), hors t.props : les rangs des objets déplaçables ne bougent pas
  curT = cur = null;
  for (const k in rec.batch) ctx.townLoad(k).then((root) => root && !rec.dead && batch(ctx, rec, k, root));
}

function dropTown(ctx, rec) { // bourg trop loin : objets retirés de la scène, des décors suivis et des feux (géométries partagées conservées)
  rec.dead = true; ctx.townObjs.delete(rec.t.id);
  const gone = new Set(rec.pieces);
  for (const a of rec.pieces) { ctx.scene.remove(a); for (const r of a.userData.roofs || []) r.material.dispose(); }
  for (const g of rec.groups) { ctx.scene.remove(g); for (const im of g.children) im.dispose(); }
  ctx.setPieces = (ctx.setPieces || []).filter((a) => !gone.has(a));
  if (ctx.fireFx) ctx.fireFx.sp = ctx.fireFx.sp.filter((q) => !gone.has(q.a));
  if (ctx.gateProps) ctx.gateProps = ctx.gateProps.filter((q) => !gone.has(q.a));
  for (const id of rec.lots) ctx.lotInst.delete(id);
}

const _o = new THREE.Object3D(), _m = new THREE.Matrix4();
function batch(ctx, rec, key, root) {
  const list = rec.batch[key], g = new THREE.Group(); root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh) return;
    const im = new THREE.InstancedMesh(o.geometry, o.material, list.length); im.castShadow = im.receiveShadow = true;
    list.forEach((p, i) => {
      _o.position.set(p.x * C, p.h, p.y * C); _o.rotation.set(0, p.rot, 0); _o.scale.set(p.sx, key.startsWith('pillar') ? p.sx : 1, p.sz); _o.updateMatrix(); im.setMatrixAt(i, _m.multiplyMatrices(_o.matrix, o.matrixWorld));
      if (p.pi >= 0) { let e = rec.mv.get(p.pi); if (!e) rec.mv.set(p.pi, e = { a: null, parts: [], p, key }); e.parts.push({ im, i, w: o.matrixWorld }); }
      if (p.lot) { const L = ctx.lotInst || (ctx.lotInst = new Map()); let e = L.get(p.lot); if (!e) { L.set(p.lot, e = { x: p.x * C, z: p.y * C, parts: [], cut: false }); rec.lots.push(p.lot); } e.parts.push({ im, i, m: _m.clone() }); } // instance masquable (maison ouverte en coupe)
    });
    im.computeBoundingSphere(); g.add(im);
  });
  g.userData = { town: rec.t.id, t: rec.t, key: 'batch_' + key }; ctx.scene.add(g); rec.groups.push(g);
}

function stream(ctx, cx, cy) { // au plus un bourg construit par passage (pas de à-coup), les plus proches d'abord
  let best = null, bd = 1e9;
  for (const t of ALL) {
    const d = Math.hypot(t.x - cx, t.y - cy) - (t.r || 6), rec = ctx.townObjs.get(t.id);
    if (rec) { if (d > FAR) dropTown(ctx, rec); else for (const g of rec.groups) g.visible = d < 12 + (ctx.view || 36) * 0.5; }
    else if (d < NEAR && d < bd) { bd = d; best = t; }
  }
  if (best) buildTown(ctx, best);
  return best ? 1 : 0;
}

// Ponts : la rivière dépend de la graine (biome.js) -> on lit le relief autour du joueur ; une travée = route au-dessus de l'eau
// (relief.js : on marche plus haut que l'eau). Une suite de travées encadrée de terre = des tabliers bridge_wood posés à hauteur de
// marche et élargis à la chaussée ; dans un bourg la route sur l'eau est un quai plein, sans pont.
export function cutLot(e, on) { if (e.cut === on) return; e.cut = on; for (const q of e.parts) { q.im.setMatrixAt(q.i, on ? ZERO : q.m); q.im.instanceMatrix.needsUpdate = true; } } // masque / rétablit une maison instanciée

const span = (g, x, y) => { reliefCell(g, x, y, R); return R.water === R.water && R.walk > R.water + 0.1; };
function townTick(ctx, px, pz) {
  const g = ctx.grid; if (!g || (ctx.townT = (ctx.townT | 0) + 1) % 20 !== 1) return 0;
  const cx = px / C, cy = pz / C; let n = 0;
  stream(ctx, cx, cy);
  roadMarksTick(ctx, cx, cy); // bornes, lanternes et cairns le long des routes et sentiers
  featTick(ctx, cx, cy); // curiosités naturelles : ruines, pierres levées, troncs couchés (biome_feat.js)
  ROADS.forEach((r, ri) => {
    const st = ctx.bridgeScan[ri], c = r.cells;
    for (let i = 0; i < st.length; i++) {
      if (st[i] || Math.abs(c[i * 2] - cx) > 30 || Math.abs(c[i * 2 + 1] - cy) > 30) continue;
      st[i] = span(g, c[i * 2], c[i * 2 + 1]) ? 2 : 1;
    }
    for (let i = 1; i < st.length; i++) {
      if (st[i] !== 2 || st[i - 1] !== 1) continue;
      let j = i; while (j < st.length && st[j] === 2) j++;
      if (j >= st.length || st[j] !== 1) continue; // fin de pont pas encore lue
      const x0 = c[i * 2 - 2], y0 = c[i * 2 - 1], x1 = c[j * 2], y1 = c[j * 2 + 1], len = Math.hypot(x1 - x0, y1 - y0);
      const m = Math.max(2, Math.round(len * C / 4)), ux = (y1 - y0) / len, uy = -(x1 - x0) / len, k0 = (i + j) >> 1, mx = c[k0 * 2], my = c[k0 * 2 + 1]; // tablier en travées de 4 m (pas un seul modèle étiré)
      let wp = 0, wn = 0, hy = 0; while (wp < 2 && span(g, Math.round(mx + ux * (wp + 1)), Math.round(my + uy * (wp + 1)))) wp++; while (wn < 2 && span(g, Math.round(mx - ux * (wn + 1)), Math.round(my - uy * (wn + 1)))) wn++;
      for (let k = i; k < j; k++) hy += reliefCell(g, c[k * 2], c[k * 2 + 1], R).walk / (j - i);
      const ox = ux * (wp - wn) / 2, oy = uy * (wp - wn) / 2; // la chaussée fait 2 ou 3 cases : le tablier la couvre toute
      for (let q = 0; q < m; q++) { const a = put(ctx.bridgeSpawn, ctx, 'bridge_wood', x0 + (x1 - x0) * (q + 0.5) / m + ox, y0 + (y1 - y0) * (q + 0.5) / m + oy, Math.atan2(x1 - x0, y1 - y0) + (q ? 0 : Math.PI), (wp + wn + 1) * C / BW, len * C / 4 / m * 1.8); if (a) a.position.y = hy - DECK_TOP; } // le modèle a un trou de planches au premier tiers : travées allongées de 80 % qui se chevauchent, la première retournée
      for (let k = i; k < j; k++) st[k] = 3; n++;
    }
  });
  return n;
}
