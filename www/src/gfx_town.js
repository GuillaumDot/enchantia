// www/src/gfx_town.js — Rendu des bourgs de settlement.js avec les modèles du manifeste : maisons tournées vers leur rue,
// bâtiments de fonction (taverne, forge, temple, caserne…), remparts + portes + tours, étals et braseros sur la place,
// fermes (maison, meule, clôture), poteaux aux portes, ponts posés à la volée là où une route coupe l'eau.
// Le monde compte une vingtaine de bourgs et de lieux : seuls ceux proches du joueur existent dans la scène (streaming).
import * as THREE from '../vendor/three.module.min.js';
import { SETTLEMENTS } from './settlement.js';
import { SITES } from './settle_sites.js';
import { OUTER } from './settle_strait.js';
import { roadMarksTick } from './gfx_road_marks.js';
import { featTick } from './gfx_feat.js';
import { FIRE_ANCHORS } from './gfx_fire.js';
import { roomAt, GATES } from './interiors.js';
import { heightAt } from './relief.js';
import { bridgeTick } from './gfx_bridge.js';
import { dressGate } from './gfx_gate.js';
import { footOf } from './gfx_found.js';
import { boardAt } from './board_spot.js'; import { mootAt } from './moot_spot.js';
import { footBumps } from './foot_bumps.js';
import { bumpReg, bumpReset } from './bumps.js';
import { fenceMesh } from './gfx_fence.js';
import { gardenPieces } from './gfx_garden.js';
import { BLDG, lotCells, modelFor } from './room_fit.js';
import { townSolid } from './town_solid.js';
import { footOf as emprise } from './foot.js';
import { wallKey } from './rampart.js';
import { wallsOf } from './gate_frame.js';
import { heart } from './settle_halls.js';
import { thingAt } from './thing_at.js';
import { shadowMerge } from './gfx_shadow.js'; import { lotGeo } from './gfx_send.js'; import { winGlows } from './win_light.js'; import { sleepWhenHidden } from './gfx_passes.js';

const C = 2;
const SMALL = /int_|prop_|fence|tomb|wood|laundry|hay|anvil|mushroom|boat|banner|sign/;
const WOODY = thingAt.WOODY; // architecture par région : les mêmes pour l'œil et pour la grimpe (thing_at.js)
const ALL = [...SETTLEMENTS, ...SITES, ...OUTER.places];
const hv = (x, y, k) => { let h = Math.imul(x | 0, 73856093) ^ Math.imul(y | 0, 19349663) ^ Math.imul(k, 83492791); h = Math.imul(h ^ (h >>> 13), 0x5bd1e995); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };

// Décors répétés (remparts, clôtures, étals, tonneaux…) : 1 InstancedMesh par sous-maillage et par bourg -> quelques draw calls
const BATCH = { test: emprise.batch }; // même liste que l'emprise au sol : ces instances ne s'étirent qu'en largeur (foot.js)
const HOUSE = { test: (k) => !!BLDG[k] }, ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const NEAR = 58, FAR = 100; // streaming : un bourg est instancié à moins de r + NEAR cases du joueur, libéré au-delà de r + FAR (RAM iPhone)
let curT = null, cur = null, lotId = 0; // lotId : pièce visitable du bâtiment en cours de pose (interiors.js) -> masqué quand on y entre
function put(spawn, ctx, key, x, y, rot, sx = 1, sz = sx, pi = -1, sy = 1) { // pi : rang de l'objet déplaçable (movables.js), suivi par gfx_heft
  const fb = curT && footBumps(ctx.bumps || (ctx.bumps = ctx.hmap.bumps = bumpReg()), key, x * C, y * C, rot, sx, sz, pi >= 0 ? curT.id * 1024 + pi : -1, curT.id) && pi >= 0 ? [key, rot, sx, sz, curT.id] : null; // ses pleins, boîtes dures que les corps contournent (foot_bumps.js) ; fb : elles le suivent quand on le déplace (gfx_heft)
  if (curT && (BATCH.test(key) || HOUSE.test(key))) { const b = { x, y, rot, sx, sy, sz, lot: lotId, pi, h: heightAt(ctx.grid, x, y), fb }, an = FIRE_ANCHORS[key]; (cur.batch[key] || (cur.batch[key] = [])).push(b);
    if (an && ctx.fireFx) { const a = b.lamp = new THREE.Object3D(); a.position.set(x * C, b.h, y * C); a.rotation.y = rot; (cur.lamps || (cur.lamps = [])).push(a); ctx.fireFx.sp.push({ a, an }); } return null; } // un décor dessiné par lot éclaire aussi (lanternes des rues) : b.lamp le suit quand on l'emporte (gfx_heft)
  // maisons : 2 draw calls par modèle et par bourg, plus 2 par maison
  const a = spawn(ctx, key, x * C, y * C, rot); if (!a) return null;
  a.position.y = heightAt(ctx.grid, x, y); if (sx !== 1 || sz !== 1 || sy !== 1) a.scale.set(sx, sy, sz); // chaque pièce à l'altitude de son replat (relief.js)
  if (cur) cur.solo.push({ key, a, x, y, rot, sx, sz }); // fondations posées au chargement du modèle (found.js)
  a.userData.town = 1; if (pi >= 0 && cur) cur.mv.set(pi, { a, parts: null, p: { x, y }, fb }); if (SMALL.test(key)) a.userData.vr = 22; else if (lotId) a.userData.lot = lotId; // petits décors : visibles de plus près (draw calls)
  if (cur) { cur.pieces.push(a); const an = FIRE_ANCHORS[key]; if (an && ctx.fireFx) ctx.fireFx.sp.push({ a, an }); } // torches, braseros, feux : flammes (gfx_fire)
  return a;
}

function room(spawn, ctx, x, y, type, rot, style, k = '') { // bâtiment : le modèle de sa fonction, à la taille et à l'équerre de ses cases closes (room_fit.js)
  const m = thingAt.block(x, y, type, rot, style, k);
  return put(spawn, ctx, m.k, m.x, m.y, m.rot, m.sx, m.sz, -1, m.sy);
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
  ctx.bridgeSpawn = spawn;
  return SETTLEMENTS.length + SITES.length;
}

const openWay = (ctx, a) => { if (a) (ctx.gateProps || (ctx.gateProps = [])).push({ a, d: a }); }; // porte du château : on y passe à toute heure, ses battants peints ne la ferment pas (gfx_gate.js)
function buildTown(ctx, t) {
  const spawn = ctx.townSpawn, rec = { t, pieces: [], groups: [], batch: {}, solo: [], lots: [], mv: new Map(), dead: false }; curT = t; cur = rec; ctx.townObjs.set(t.id, rec);
  if (t.farms) { // bourg (settlement.js)
    const st = WOODY[t.style] || '';
    for (const l of t.lots) {
      if (l.neo) continue; const type = modelFor.type(l); // maison bâtie en jeu : gfx_works.js
      const [hx, hy] = heart(l); lotId = (roomAt(hx, hy) || cur).id | 0;
      if (type !== 'cemetery' && !l.part) room(spawn, ctx, hx, hy, type, l.rot, st); // l.part : aile d'une grande salle (settle_halls.js)
      lotId = 0; for (const [k, x, y, rot, i] of townSolid.dress(t, l)) put(spawn, ctx, k, x, y, rot, 1, 1, i); // accessoire de façade, tombes
    }
    lotId = 0;
    const tg = GATES.filter((g) => g.town === t.id); // portails dans l'axe du rempart, sur le passage réel de la rue + herse mobile (gfx_interior)
    for (const w of wallsOf(t)) { const [k, sx] = wallKey(t, w); put(spawn, ctx, k, w.x, w.y, w.rot, w.sx || sx, 1); } // pans rognés et comblés jusqu'aux portails (gate_frame.js)
    for (const b of wallKey.planks(t)) put(spawn, ctx, 'rampart_plank', b.x, b.y, b.rot, b.len, 1, -1, b.h); // passerelles des angles (rampart.js)
    for (const g of tg) {
      const rot = g.f.rot, sx = g.f.sx, a = put(spawn, ctx, 'castle_gate_z5', g.x, g.y, rot, sx, 1.25), b = put(spawn, ctx, 'prop_portcullis', g.x, g.y, rot, sx * 0.98, 1);
      if (a) a.scale.y = 1 + (sx - 1) * 0.45; if (b) { b.scale.y = (a ? a.scale.y : 1) * 1.08; b.userData.vr = 0; const dr = dressGate(ctx, a, b, g, sx, a ? a.scale.y : 1); cur.pieces.push(dr.grp); (ctx.gateProps || (ctx.gateProps = [])).push({ a: b, g, d: a, dr }); } // battants vers l'intérieur (gfx_gate.js)
    }
    for (const f of t.farms) {
      lotId = f.house ? (roomAt(f.house.x, f.house.y) || cur).id | 0 : 0;
      if (f.house) room(spawn, ctx, f.house.x, f.house.y, 'farm', f.house.rot, st);
      lotId = 0; put(spawn, ctx, 'haystack', f.hay[0], f.hay[1], f.a);
    }
    for (const w of t.works || []) { lotId = w.hall ? (roomAt(w.x, w.y) || cur).id | 0 : 0; room(spawn, ctx, w.x, w.y, '', w.rot, st, w.k); } lotId = 0; // bâtiments de travail des motifs (settle_kits.js)
  } else for (const l of t.lots) { const [hx, hy] = heart(l); lotId = (roomAt(hx, hy) || cur).id | 0; if (l.key === 'stilt_hut' && !lotCells.room(l.x, l.y)) put(spawn, ctx, l.key, l.x, l.y, l.rot, l.sx, l.sx); else room(spawn, ctx, hx, hy, 'cabin', l.rot, 'wood'); } // lieu de regroupement (settle_sites.js)
  lotId = 0;
  const cg = wallsOf.castle(t); // porte du château élargie sur l'escalier de sa rue (gate_frame.js)
  t.props.forEach((p, i) => (t.kind === 'mark' && p.sx > 1.3 ? big(spawn, ctx, p, i) : (cg || t.outer) && p.k === 'castle_gate_z5' ? openWay(ctx, put(spawn, ctx, p.k, p.x, p.y, p.rot, cg ? cg.sx : p.sx, cg ? cg.sx : p.sx, i)) : put(spawn, ctx, p.k, p.x, p.y, p.rot, p.sx || 1, p.sx && !BATCH.test(p.k) ? p.sx : 1, i)));
  const fz = fenceMesh(ctx, t); for (const w of fz.stones) put(spawn, ctx, 'ruin_wall_01', w.x, w.y, w.rot, w.sx, 1); // clôtures et murets tracés (fence_line.js, gfx_fence.js)
  if (fz.g) { ctx.scene.add(fz.g); rec.groups.push(fz.g); }
  for (const q of gardenPieces(t)) put(spawn, ctx, q.m, q.x, q.y, q.rot, q.s, q.s); // cours, potagers et haies (gfx_garden.js), en proportion : town_solid ferme à la même taille
  const bd = boardAt(t.id); if (bd) put(spawn, ctx, 'notice_board', bd.x, bd.y, bd.rot); // panneau d'affichage de la place (boards.js), hors t.props : les rangs des objets déplaçables ne bougent pas
  const mo = mootAt(t.id); if (mo) { put(spawn, ctx, mo.big ? 'moot_stage' : 'moot_stone', mo.x, mo.y, mo.rot); if (mo.post) put(spawn, ctx, 'moot_pillory', mo.post[0], mo.post[1], mo.rot); } // l'estrade de la place et son pilori (moot_spot.js) ; la potence : moot_fx.js
  curT = cur = null;
  const pl = [], keys = new Set([...Object.keys(rec.batch), ...rec.solo.map((q) => q.key)]); // chaque construction épouse le relief (found.js)
  Promise.all([...keys].map((k) => ctx.townLoad(k).then((root) => {
    if (!root || rec.dead) return; const fp = footOf(k, root);
    if (rec.batch[k]) { footOf.fit(ctx.grid, k, fp, rec.batch[k], pl); batch(ctx, rec, k, root); }
    for (const q of rec.solo) if (q.key === k) { dye(q.a, rec.t, k); footOf.fit(ctx.grid, k, fp, [q], pl); if (!q.k) { q.a.position.y = q.h; if (q.tx || q.tz) q.a.rotation.set(q.tx, q.a.rotation.y, q.tz, 'YXZ'); } }
  }, () => null))).then(() => { rec.solo = null; const im = !rec.dead && footOf.plinths(pl); if (!im) return; const g = new THREE.Group(); g.add(im); g.userData = { town: rec.t.id, t: rec.t, key: 'found' }; ctx.scene.add(g); rec.groups.push(sleepWhenHidden.still(g)); });
}

function dropTown(ctx, rec) { // bourg trop loin : objets retirés de la scène, des décors suivis et des feux (géométries partagées conservées)
  rec.dead = true; ctx.townObjs.delete(rec.t.id); bumpReset.town(ctx.bumps, rec.t.id); // ses boîtes dures partent avec lui
  const gone = new Set(rec.pieces); for (const a of rec.lamps || []) gone.add(a);
  for (const a of rec.pieces) { ctx.scene.remove(a); for (const r of a.userData.roofs || []) r.material.dispose(); }
  for (const g of rec.groups) { ctx.scene.remove(g); for (const im of g.children) { im.dispose(); lotGeo.free(im.geometry); } }
  ctx.setPieces = (ctx.setPieces || []).filter((a) => !gone.has(a));
  if (ctx.fireFx) ctx.fireFx.sp = ctx.fireFx.sp.filter((q) => !gone.has(q.a));
  if (ctx.gateProps) ctx.gateProps = ctx.gateProps.filter((q) => !gone.has(q.a));
  for (const id of rec.lots) ctx.lotInst.delete(id);
}

// Un lot est dessiné en entier dès qu'un coin s'en voit : les pièces lourdes d'un bourg (remparts, maisons) vont donc par voisinage, et ce qui
// est derrière soi ou loin de la zone d'ombre n'est plus envoyé. Un lot léger reste d'un bloc : un dessin de plus coûte plus que ses triangles.
const HEAVY = 3000, SPAN = 9; // triangles à partir desquels on partage ; étendue (cases) en dessous de laquelle on ne partage plus
function bunches(list, tris) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const p of list) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
  if (list.length * tris < HEAVY || Math.max(x1 - x0, y1 - y0) <= SPAN) return [list];
  const k = x1 - x0 > y1 - y0 ? 'x' : 'y', mid = k === 'x' ? (x0 + x1) / 2 : (y0 + y1) / 2;
  return [...bunches(list.filter((p) => p[k] <= mid), tris), ...bunches(list.filter((p) => p[k] > mid), tris)];
}

const _m = new THREE.Matrix4(), _tc = new THREE.Color(), DYED = new Map(), STONY = /^(bldg_|hall_|house_|castle_|ruin_wall|wall_|rampart|tavern|mill|pillar|watchtower_z2|archway)/;
const hue = (t, key) => (t.tint && STONY.test(key) ? _tc.setRGB(t.tint[0], t.tint[1], t.tint[2]) : null); // la pierre du pays : basalte, glace, terre brûlée, cendre des tombes (settle_style.js)
function dye(a, t, key) { // pièce seule (portes, tours) : sa matière teintée, une par pays
  if (hue(t, key)) a.traverse((o) => { if (!o.isMesh || !o.material || !o.material.color || o.name === 'ombre') return; const m0 = o.material, id = m0.uuid + t.pays; let m = DYED.get(id); if (!m) { DYED.set(id, m = m0.clone()); m.onBeforeCompile = m0.onBeforeCompile; m.customProgramCacheKey = m0.customProgramCacheKey; m.color.multiply(_tc); DYED.set(m.uuid + t.pays, m); } o.material = m; });
}
function batch(ctx, rec, key, root) { // un groupe par voisinage, une ombre par modèle et non par matière (gfx_shadow.js)
  const ms = []; root.updateMatrixWorld(true); root.traverse((o) => { if (o.isMesh) ms.push(o); });
  const sh = shadowMerge(root, ms), tris = ms.reduce((n, o) => n + (o.geometry.index || o.geometry.attributes.position).count / 3, 0);
  for (const list of bunches(rec.batch[key], tris)) {
    const g = new THREE.Group();
    for (const o of ms.concat(sh.fused)) {
      const im = new THREE.InstancedMesh(lotGeo(o.geometry), o.material, list.length); im.castShadow = im.receiveShadow = true;
      const wl = ctx.fireFx && HOUSE.test(key) && o.name !== 'ombre' && o.geometry.getAttribute('_surf');
      if (!sh.own.has(o)) { im.layers.mask = o.layers.mask; if (o.name === 'ombre') { im.name = 'ombre'; im.receiveShadow = false; im.userData.noGrip = 1; } else im.castShadow = false; }
      list.forEach((p, i) => {
        im.setMatrixAt(i, footOf.mat(_m, p, p.sx, key.startsWith('pillar') ? p.sx : p.sy || 1, p.sz, o.matrixWorld)); // cisaillé : le rempart suit la pente
        if (wl) winGlows(o.geometry, _m.elements, (x, y, z, f) => { const a = { position: { x, y, z }, rotation: { y: 0 } }; (rec.lamps || (rec.lamps = [])).push(a); ctx.fireFx.sp.push({ a, an: [0, 0, 0, 0, f, winGlows.reach2] }); }); // ses fenêtres qui veillent éclairent le sol (win_light.js)
        if (p.pi >= 0) { let e = rec.mv.get(p.pi); if (!e) rec.mv.set(p.pi, e = { a: null, parts: [], p, key }); e.parts.push({ im, i, w: o.matrixWorld }); }
        if (p.lot) { const L = ctx.lotInst || (ctx.lotInst = new Map()); let e = L.get(p.lot); if (!e) { L.set(p.lot, e = { x: p.x * C, z: p.y * C, parts: [], cut: false }); rec.lots.push(p.lot); } e.parts.push({ im, i, m: _m.clone(), k: key }); } // instance masquable (maison ouverte en coupe)
      });
      if (im.name !== 'ombre' && hue(rec.t, key)) for (let i = 0; i < list.length; i++) im.setColorAt(i, _tc);
      im.computeBoundingSphere(); g.add(im);
    }
    g.userData = { town: rec.t.id, t: rec.t, key: 'batch_' + key }; ctx.scene.add(g); rec.groups.push(sleepWhenHidden.still(g));
  }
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

export function cutLot(e, on) { if (e.cut === on) return; e.cut = on; for (const q of e.parts) { if (q.off) q.off.visible = !on; q.im.setMatrixAt(q.i, on || q.off ? ZERO : q.m); q.im.instanceMatrix.needsUpdate = true; } } // masque / rétablit une maison instanciée (q.off : sa porte tourne, gfx_doors.js dessine ce groupe à la place)

function townTick(ctx, px, pz) {
  const g = ctx.grid; if (!g || (ctx.townT = (ctx.townT | 0) + 1) % 20 !== 1) return 0;
  const cx = px / C, cy = pz / C; let n = 0;
  stream(ctx, cx, cy);
  roadMarksTick(ctx, cx, cy); // bornes, lanternes et cairns le long des routes et sentiers
  featTick(ctx, cx, cy); // curiosités naturelles : ruines, pierres levées, troncs couchés (biome_feat.js)
  n += bridgeTick(ctx, cx, cy, (k, x, y, rot, sx, sz) => put(ctx.bridgeSpawn, ctx, k, x, y, rot, sx, sz)); // ponts : tabliers et planchers (gfx_bridge.js)
  return n;
}
