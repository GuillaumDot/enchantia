// www/src/gfx_interior.js — Maison ouverte en coupe (+ appel des portails, gfx_gate.js) (Three). Une seule pièce existe à la fois : celle où se
// tient le héros, ou celle dont il vient d'ouvrir la porte depuis le seuil. Le modèle extérieur (et ses voisins côté caméra) est
// masqué, remplacé par un sol, quatre murs tournés vers l'intérieur (ceux qui font face à la caméra ne se dessinent pas : on voit
// toujours dedans, quel que soit l'angle), la porte qui pivote et les meubles du plan (interiors.js). ~15 draw calls, 0 lumière ajoutée :
// l'âtre passe par les feux existants (gfx_fire). Les habitants de la pièce ouverte redeviennent visibles (ctx.roomShow, lu par npc_life) :
// ils y marchent et se servent des meubles (room_walk.js). Pièce de 3x3 à 5x4 cases (room_fit.js).
import * as THREE from '../vendor/three.module.min.js';
import { getNpc } from './state.js';
import { roomAt, furnAt, roomByOut } from './interiors.js';
import { isOpen } from './doors.js';
import { stepGates } from './gfx_gate.js'; import { stepPlank } from './gfx_plank.js';
import { stepDoorFx } from './gfx_doors.js'; import { LEAF } from './door_leaf.js';
import { loadAsset } from './asset_manifest.js';
import { MATH_CAPS } from './data_world.js';
import { cutLot } from './gfx_town.js';
import { wallStep } from './works.js'; // une maison à ciel ouvert n'a plus de dedans
import { seatSpot, useSpot } from './abord.js';
import { aloft } from './climb.js'; // qui grimpe la façade ne voit pas la maison s'ouvrir sous lui
import { resolveSoundAsset } from './native_bridge.js';
import { decorOf } from './decor.js'; import { hallKind } from './hall_deco.js'; import { batchHall, glaze, trimHall, raysHall, stepHall } from './gfx_hall.js'; // grandes salles : meubles réunis, vitraux, tapis
import { gearShow } from './gfx_gear_show.js'; import { gearPack } from './gear_pack.js'; // armes, outils et paniers modelés
import { groundSmooth } from './loco.js'; // hauteur d'une case, exacte même hors de la fenêtre du relief
import { roomWalkUse } from './room_walk.js';
import { bumpReg, bumpReset } from './bumps.js';
import { footBumps } from './foot_bumps.js'; import { levelParts, levelRise, levelBox, stepLevel } from './gfx_level.js'; import { spawnDecal } from './vfx3d.js'; // étages et caves
import { footOf } from './foot.js';
import { SIT, sitAsk } from './sit_down.js';
import { sitHold } from './sit_fx.js';

const HIP = 0.45, ASLEEP = MATH_CAPS.FLAGS.ASLEEP; // m des fesses à la racine dans le clip assis (gfx_use.js)
const P = {}, H = 2.7, R = 2.98, DW = 0.62, DH = 2.15; // hauteur ordinaire des murs (r.h : celle de la pièce), demi-côté intérieur, demi-largeur et hauteur de la porte (m)
const STONE = /temple|chapel|castle|keep|barracks|prison|bathhouse|smithy/, DIRT = /stable|shack|mill/;
const MATS = {};
function tex(kind) { // planches, dalles ou terre battue ; enduit, pierre ou bois pour les murs (canvas 64 px, une fois)
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), [base, line, n] = { wood: ['#6b4a2e', '#3a2616', 8], slab: ['#77736b', '#4a4640', 4], dirt: ['#5c4a36', '#4e3f2e', 0], plaster: ['#b9a98a', '#8d7c60', 0], rock: ['#8b867c', '#5d5952', 4], logs: ['#6e5236', '#3f2c1a', 6] }[kind];
  g.fillStyle = base; g.fillRect(0, 0, 64, 64); g.fillStyle = line;
  for (let i = 0; i < n; i++) { g.fillRect(0, (i * 64 / n) | 0, 64, 1); if (kind !== 'wood' && kind !== 'logs') g.fillRect(((i * 37) % 64) | 0, (i * 64 / n) | 0, 1, 64 / n); else g.fillRect((i * 23 + 9) % 64, (i * 64 / n) | 0, 1, 64 / n); }
  for (let i = 0; i < 90; i++) { g.globalAlpha = 0.08; g.fillStyle = i & 1 ? '#000' : '#fff'; g.fillRect((i * 29) % 64, (i * 53) % 64, 2, 2); } g.globalAlpha = 1;
  if (kind === 'plaster') { g.fillStyle = '#4a3220'; g.fillRect(0, 0, 64, 3); g.fillRect(0, 44, 64, 3); g.fillRect(30, 0, 3, 64); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
function mat(kind, rx, ry, light = 1) { // light : clarté de la pièce (room_profile.js), un peu plus vive chez les riches
  const k = kind + rx + '_' + ry + '_' + light.toFixed(1); if (MATS[k]) return MATS[k];
  const t = tex(kind); t.repeat.set(rx, ry);
  return (MATS[k] = new THREE.MeshStandardMaterial({ map: t, roughness: 0.92, metalness: 0, emissive: 0x2a1c10, emissiveIntensity: 0.28 * light }));
}

const LOOK = { wood: ['plaster', 'wood'], beam: ['logs', 'wood'], stone: ['rock', 'slab'], rock: ['rock', 'dirt'] }; // niveau : murs, sol
function shell(r, k = 0) { // sol + murs intérieurs (normales vers le centre) + linteau ; repère local : +z = façade de la porte, pièce de r.w x r.dp cases
  const L = k ? r.levels.get(k) : null, HW = L ? L.h : r.h || H, lg = r.light || 1, look = L && LOOK[L.look], pos = [], uv = [], idx = [], dc = (r.col | 0) * 2, X = (((r.w || 3) - 1) >> 1) * 2 + 1 - 0.02, Z0 = (1.5 - (r.dp || 3)) * 2 + 0.02; // murs latéraux, mur du fond (m)
  const quad = (a, b, c, d) => { const i = pos.length / 3; pos.push(...a, ...b, ...c, ...d); const w = Math.hypot(b[0] - a[0], b[2] - a[2]) / 6, h = (d[1] - a[1]) / H; uv.push(0, 0, w, 0, w, h, 0, h); idx.push(i, i + 1, i + 2, i, i + 2, i + 3); };
  const wall = (x0, z0, x1, z1, y0 = 0, y1 = HW) => quad([x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0]);
  wall(-X, Z0, X, Z0); wall(X, Z0, X, R); wall(-X, R, -X, Z0); // fond, droite, gauche
  if (k) wall(X, R, -X, R); else { wall(X, R, dc + DW, R); wall(dc - DW, R, -X, R); wall(dc + DW, R, dc - DW, R, DH, HW); } // façade percée de la porte
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const walls = new THREE.Mesh(g, mat(look ? look[0] : outer(r), 3, 1, lg)); walls.receiveShadow = true;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(X * 2 + 0.5, R - Z0 + 0.5).rotateX(-Math.PI / 2), mat(look ? (k > 0 ? 'wood' : look[1]) : STONE.test(r.type) ? 'slab' : DIRT.test(r.type) ? 'dirt' : 'wood', (r.w || 3), (r.dp || 3), lg)); floor.position.set(0, 0.04, (R + Z0) / 2); floor.receiveShadow = true;
  const o = new THREE.Group(); o.add(floor, walls); if (r.hall && !k) o.add(trimHall(r, X, Z0, R, STONE.test(r.type))); o.userData.at = [X, Z0]; o.rotation.y = Math.atan2(r.d[0], r.d[1]); return o;
}
const outer = (r) => (STONE.test(r.type) ? 'rock' : /cabin|shack|stable/.test(r.type) ? 'logs' : 'plaster');

function close(ctx, A) {
  if (ctx.hmap) { groundSmooth.level(ctx.hmap, null); groundSmooth.walls(ctx.hmap, null); } if (A.k) spawnDecal.sweep(ctx.vfx, levelBox(A.r, 0)); if (A.under) A.under.children.forEach((m) => m.geometry.dispose());
  for (const o of A.objs) ctx.scene.remove(o);
  A.shell.children.forEach((m) => m.geometry.dispose()); if (A.rays) A.rays.geometry.dispose();
  if (A.hall) for (const o of A.objs) o.traverse((m) => m.isInstancedMesh && m.dispose());
  A.cut.forEach(uncut); A.mats.forEach((m) => m.dispose());
  bumpReset.town(ctx.bumps, -2);
  if (ctx.fireFx) ctx.fireFx.sp = ctx.fireFx.sp.filter((q) => !A.objs.includes(q.a));
  ctx.roomIn = 0;
}

function open(ctx, r, s) {
  const k = r.lv | 0, base = (ctx.hmap ? groundSmooth.base(ctx.hmap, r.x, r.y) : 0.1) || 0.1, y0 = base + levelRise(r, k), A = { r, k, nit: r.items.length, base, stairs: [], objs: [], cut: [], mats: [], hung: [], y0, t: 0, door: null, scan: 0, dead: false };
  if (k < 0) spawnDecal.sweep(ctx.vfx, levelBox(r, 0)); if (k && ctx.hmap) groundSmooth.level(ctx.hmap, levelBox(r, y0)); // tout ce qui se pose dans la pièce se pose sur ce plancher
  if (ctx.hmap) groundSmooth.walls(ctx.hmap, levelBox(r, y0)); // et n'en traverse pas les murs (loco.js)
  A.shell = shell(r, k); A.shell.position.set(r.x * 2, y0, r.y * 2); A.shell.scale.y = 0.2; ctx.scene.add(A.shell); A.objs.push(A.shell);
  const B = ctx.bumps || (ctx.hmap && (ctx.bumps = ctx.hmap.bumps = bumpReg()));
  const add = (k, fn, own = 0) => (own ? own.then((o) => o || loadAsset(k)) : loadAsset(k)).then((o) => { if (!o || A.dead) return; fn(o); o.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); ctx.scene.add(o); A.objs.push(o); });
  const deco = decorOf(s, r), hall = !!k || !!hallKind(r), rays = hall && !k && raysHall(r, deco, y0), some = new Set(hall ? batchHall(A, [...r.items, ...deco.filter((d) => !d.g && d.tint === null)], y0, (o, d) => { ctx.scene.add(o); A.objs.push(o); if (d.wall) A.hung.push(o); }) : r.items); A.hall = hall;
  if (k) levelParts(ctx, A, r, k, mat, { part: LOOK[r.levels.get(k).look][0], out: outer(r) }, ...A.shell.userData.at, R);
  if (hall && ctx.fireFx) for (const d of deco) if (d.k === 'int_chandelier') { const a = new THREE.Object3D(); a.position.set(d.x * 2, y0 + d.h - 1.02 * d.sc * (d.sy || 1), d.y * 2); A.objs.push(a); ctx.fireFx.sp.push({ a, an: [0, 0, 0, 0.1] }); } // les cierges du lustre éclairent la salle
  if (rays) { ctx.scene.add(rays); A.objs.push(rays); A.rays = rays; }
  for (const it of r.items) { if (B) footBumps(B, it.k, it.x * 2, it.y * 2, it.rot, it.sc, it.sc, -1, -2); if (some.has(it)) add(it.k, (o) => {
    o.position.set(it.x * 2, y0 + 0.05, it.y * 2); o.rotation.y = it.rot; o.scale.setScalar(it.sc); if (it.sy) o.scale.y *= it.sy; if (it.stair) A.stairs.push([o, o.scale.y, 1]);
    const lid = it.use === 'chest' && o.getObjectByName('Pivot_Lid'); if (lid) (A.lids || (A.lids = [])).push({ x: it.cx, y: it.cy, o: lid, v: 0 });
    if (it.use === 'hearth' && ctx.fireFx) ctx.fireFx.sp.push({ a: o, an: it.k === 'campfire_01' ? [0, 0.3, 0, 0.6] : [0, 0.4, 0.22, 0.5] }); else if (it.k === 'int_candelabra' && ctx.fireFx) ctx.fireFx.sp.push({ a: o, an: ctx.fireFx.anchors[it.k] }); // le chandelier éclaire sa pièce
  }); }
  for (const d of deco) { if (B && !d.wall && !(d.h > 0.2)) footBumps(B, d.k, d.x * 2, d.y * 2, d.rot, d.sc, d.sc, -1, -2); if (!hall || some.has(d) || d.g || d.tint !== null) add(d.k, (o) => { // ce que le foyer a choisi d'y mettre (decor.js) : armes au mur, autel, plantes, tonneaux, tapis teint…
    const own = o.userData.gear; o.position.set(d.x * 2, y0 + 0.05 + (own ? d.gh || o.userData.half : d.h), d.y * 2); o.rotation.set(0, d.rot, d.tilt); o.scale.setScalar(own ? 1 : d.sc); if (d.sy) o.scale.y *= d.sy; if (hall) glaze(o);
    if (d.tint !== null && !own) o.traverse((m) => { if (!m.isMesh) return; const m0 = m.material, m1 = m.material = m0.clone(); m1.onBeforeCompile = m0.onBeforeCompile; m1.customProgramCacheKey = m0.customProgramCacheKey; if (m1.color) m1.color.setHex(d.tint); A.mats.push(m1); });
    if (d.wall) A.hung.push(o);
    if (d.k === 'torch_wall' && ctx.fireFx) ctx.fireFx.sp.push(o.userData.fire = { a: o, an: [0, 0.62, 0.42, 0.22] });
  }, d.g ? gearPack.load().then(() => gearShow(d.g, 'wall')) : 0); }
  if (!k) add('prop_door_wood', (o) => { // battant : charnière sur le montant, s'ouvre loin de qui la pousse, comme vu de la rue (gfx_doors.js)
    const th = Math.atan2(r.d[0], r.d[1]), lx = (r.col | 0) * 2 - DW, cs = Math.cos(th), sn = Math.sin(th);
    o.position.set(r.x * 2 + lx * cs + R * sn, y0 + 0.05, r.y * 2 - lx * sn + R * cs); o.rotation.y = th; o.scale.set(DW * 2 / 0.89, DH / 1.9, 1.4);
    A.door = o.getObjectByName('Pivot_Hinge') || o; A.door0 = A.door.rotation.y; if (isOpen(s, r.id)) A.door.rotation.y += LEAF.open * isOpen.way(s, r.id); // elle vient de tourner dehors
  });
  ctx.roomIn = r.id;
  return A;
}

function cutaway(ctx, A) { // modèle de la maison + voisins situés entre elle et la caméra : masqués (pièces : u.cut lu par updateSetPieces ; maisons instanciées : cutLot)
  const cx = A.r.x * 2, cz = A.r.y * 2, vx = ctx.camera.position.x - cx, vz = ctx.camera.position.z - cz, keep = new Set();
  const hid = (id, x, z) => { const dx = x - cx, dz = z - cz; return id === A.r.id || (dx * dx + dz * dz < 81 && dx * vx + dz * vz > 0); };
  for (const a of ctx.setPieces || []) { const u = a.userData; if (u.lot && hid(u.lot, a.position.x, a.position.z)) { u.cut = true; keep.add(a); } }
  for (const [id, e] of ctx.lotInst || []) if (hid(id, e.x, e.z)) { cutLot(e, true); keep.add(e); }
  for (const a of A.cut) if (!keep.has(a)) uncut(a);
  A.cut = [...keep];
}
const uncut = (a) => { if (a.parts) cutLot(a, false); else a.userData.cut = false; };

// Par frame (appelé par input_move) : ouvre / ferme la pièce en coupe, anime battant et portails.
// Pose le corps u de la case (x, y) à la place que prévoit le meuble it (use : 'bed', 'seat' : dessus ; sinon devant) ; it null : il reprend sa case.
// Le siège et le lit se prennent à pied, en deux temps (sit_down.js) : on ne fait ici que le demander (sit_fx.js tient le corps). a : la pièce ouverte.
function place(u, it, x, y, use, a, i, act) {
  const on = use === 'bed' || use === 'seat', P = !it ? null : on ? seatSpot(it, use === 'bed', 0, x * 2, y * 2) : useSpot(it, x * 2, y * 2);
  if (!P || Math.max(Math.abs(P.x - x * 2), Math.abs(P.z - y * 2)) > 2) { if (u.offU) { u.off = null; u.offU = 0; u.lift = 0; } return; }
  u.offY = P.yaw; if (on) { u.off = null; u.offU = 2; sitOn(u, it, use === 'bed', P, a, i, act); return; }
  if (!u.off) u.off = [0, 0]; u.off[0] = P.x - x * 2; u.off[1] = P.z - y * 2; u.offU = 1; if (!u.sitS) u.lift = 0;
}
function sitOn(u, it, lie, P, a, i, act) { // la demande, faite une fois par meuble
  let q = u.sitQ;
  if (!q || q.key !== it || q.a !== a) {
    const f = footOf.any(it.k) || { x0: -0.3, x1: 0.3, z0: -0.3, z1: 0.3 }, k = it.sc || 1, y = a.y0 + 0.05 + P.y, w = { x: P.x, z: P.z, y: lie ? y : y - HIP, yaw: P.yaw, hi: P.y > SIT.high }, o = { x: it.x * 2, z: it.y * 2, rot: it.rot, x0: f.x0 * k, x1: f.x1 * k, z0: f.z0 * k, z1: f.z1 * k };
    const free = (wx, wz) => { const cx = Math.round(wx / 2), cy = Math.round(wz / 2); return roomAt(cx, cy) === a.r && !furnAt(cx, cy); };
    q = u.sitQ = { key: it, a, i, act, ask: (R, fx, fz, rad) => sitAsk(w, lie, o, fx, fz, rad, R, free) };
  }
  q.i = i; q.act = act; sitHold.ask.set(u, q);
}

export function stepInteriorFx(app, dt) {
  const ctx = app.ctx, s = app.state; if (!ctx || !s || s.playerIdx < 0 || typeof document === 'undefined') return null;
  const I = app.rooms || (app.rooms = { A: null, acc: 0 }), p = getNpc(s, s.playerIdx, P);
  stepPlank(app, p); stepDoorFx(ctx, s, dt, p.gridX, p.gridY); // battants des maisons, vus de la rue (gfx_doors.js) ; planches du repaire, vues de l'égout (gfx_plank.js)
  const at0 = roomAt(p.gridX, p.gridY), at = at0 && wallStep.gut(s, p.gridX, p.gridY) ? null : at0, o = at || aloft(s, s.playerIdx) ? null : roomByOut(p.gridX, p.gridY), q = at && at.in ? at : o && isOpen(s, o.id) ? o : null, r = q && ((I.A && I.A.r === q) || stepDoorFx.wide(ctx, q.id)) ? q : null; // la porte tourne d'abord, la maison s'ouvre en coupe ensuite
  let A = I.A;
  if (A && (A.r !== r || A.k !== (r.lv | 0) || A.nit !== r.items.length)) { A.dead = true; close(ctx, A); A = I.A = null; }
  if (r && !A) { A = I.A = open(ctx, r, s); }
  ctx.below = A && A.k < 0 && ctx.hmap ? ctx.hmap.lv : null; // à la cave : plus rien du dehors (gfx_passes.js, gfx_lighting.js, gfx_fire.js)
  if (!ctx.roomShow) { // habitant rentré : visible dans la pièce ouverte ; assis sur le siège, couché dans le lit, debout devant le meuble dont il se sert (abord.js)
    ctx.roomShow = (x, y, u, i) => {
      const a = app.rooms.A, ok = !!a && roomAt.on(a.r, x, y), f = ok && furnAt(x, y), w = ok && !f && i >= 0 && roomWalkUse(app.state, i), it = f || (w && furnAt(w.x, w.y));
      const rt = i >= 0 && app.state.rt && app.state.rt[i]; place(u, it, x, y, f ? f.use : '', a, i, (rt && rt.act) || ''); if (w && w.use === 'chest') { a.lid = w; a.lidU = u; } return ok;
    };
    ctx.roomShow.free = (u) => place(u, null, 0, 0, '');
  }
  const pm = ctx.entityMeshes && ctx.entityMeshes.get(p.entityId), hf = A && at && furnAt(p.gridX, p.gridY); // le héros couché dans un lit : à sa place, comme les autres
  if (pm && !aloft(s, s.playerIdx)) place(pm.userData, hf && hf.use === 'bed' && p.bitFlags & ASLEEP ? hf : null, p.gridX, p.gridY, 'bed', A, s.playerIdx, 'sleep');
  stepGates(ctx, s, dt, p.gridX, p.gridY); // battants et herses (gfx_gate.js) ; portes et portails vivent dans la simulation (ward_watch.stepWard -> doors.stepDoors)
  if (!A) return null;
  if (A.hall) stepHall(ctx, dt); stepLevel(ctx, A, s, dt);
  A.t += dt; A.shell.scale.y = Math.min(1, 0.2 + A.t * 4); // les murs se lèvent en 0,2 s
  if ((A.scan -= dt) <= 0) {
    A.scan = 0.3; cutaway(ctx, A);
    const h = ctx.hmap ? groundSmooth.base(ctx.hmap, A.r.x, A.r.y) : 0; if (h && Math.abs(h - A.base) > 0.08) { A.dead = true; close(ctx, A); I.A = null; return A.r; } // le relief est arrivé après la pièce (chargement, téléport) : on la repose
    for (const o of A.hung) { o.visible = Math.sin(o.rotation.y) * (ctx.camera.position.x - o.position.x) + Math.cos(o.rotation.y) * (ctx.camera.position.z - o.position.z) > 0; if (o.userData.fire) o.userData.fire.an[3] = o.visible ? 0.22 : 0; } // ce qui pend à un mur escamoté (face à la caméra) disparaît avec lui
  }
  for (const l of A.lids || []) { const on = A.lid && A.lid.x === l.x && A.lid.y === l.y && /^(rummage|count_coins)/.test(A.lidU.act || ''), h = Math.min(dt, 0.05); l.v = (l.v + ((on ? -1.15 : 0) - l.o.rotation.x) * 90 * h) * Math.max(0, 1 - 9 * h); l.o.rotation.x += l.v * h; } A.lid = null; // le couvercle du coffre où l'on fouille (même ressort qu'interact_fx)
  if (A.door) { const on = isOpen(s, A.r.id), t = A.door0 + (on ? LEAF.open * isOpen.way(s, A.r.id) : 0); if (A.on !== undefined && A.on !== on) resolveSoundAsset('door_creak')(); A.on = on; A.door.rotation.y += (t - A.door.rotation.y) * Math.min(1, dt * 7); }
  return A.r;
}
