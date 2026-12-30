// www/src/gfx_world.js — Le monde vivant rendu visible (côté rendu) : charrettes derrière leur cheval (épaves penchées, poussées
// sur le bas-côté, qui s'affaissent en pourrissant), empreintes dans la neige et la boue (une seule InstancedMesh), flammes des
// maisons, des ouvrages et de l'herbe qui brûlent (ancres confiées à gfx_fire : lumière, braises, fumée), ruines à la place des
// maisons effondrées ou brûlées. Tout est créé à l'approche du héros et retiré au loin ; rien n'est alloué dans la boucle.
import * as THREE from '../vendor/three.module.min.js';
import { getAssetSync } from './asset_manifest.js';
import { SETTLEMENTS } from './settlement.js';
import { roomAt } from './interiors.js';
import { cutLot } from './gfx_town.js';
import { carcassTick } from './gfx_carcass.js'; // bêtes mortes hors de notre vue
import { cartsOf } from './caravan.js'; import { swapCart, stepCart } from './cart_rig.js'; import { seatDriver, seatRiders, releaseDrivers } from './cart_fx.js'; import { seatLift } from './cart_flag_fx.js'; import { cargoTick, docksTick } from './gfx_cargo.js'; import { seatUsers } from './gfx_use.js'; import { harnessTick } from './gfx_harness.js';
import { eachTrack } from './tracks.js';
import { campDrivers } from './gfx_bivouac.js';
import { eachBlaze, burningAt } from './fire.js';
import { wearOf, lotKey, ENTROPY } from './entropy.js';
import { groundMatrix } from './gfx_terrain.js';
import { stepGhostGfx } from './gfx_ghost.js';
import { stepSmallGfx } from './gfx_small.js';
import { stepWoodGfx } from './gfx_small_wood.js'; import { stepWaterGfx } from './gfx_small_water.js'; import { stepOpenGfx } from './gfx_small_open.js';
import { groundSmooth } from './loco.js'; // hauteur d'une case, exacte même hors de la fenêtre du relief
import { FAUNA, FAUNA_KINDS } from './fauna.js';
import { stepLgdGfx } from './gfx_lgd.js';

const FAR = 36, PRINTS = 160, FLAMES = 10, _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0);
const SIZE = { human: [0.44, 0.8], hero: [0.44, 0.8], horse: [1.2, 1.8], bear: [0.6, 0.7], boar: [0.36, 0.5], stag: [0.36, 0.55], wolf: [0.32, 0.5], fox: [0.2, 0.3], lynx: [0.3, 0.35], chamois: [0.26, 0.4], roe: [0.24, 0.38], ghoul: [0.4, 0.7], ...Object.fromEntries(FAUNA_KINDS.filter((k) => FAUNA[k].look).map((k) => [k, FAUNA[k].look.print])) };
const groundY = (ctx, x, y) => { const h = ctx.hmap ? groundSmooth.cell(ctx.hmap, x, y) : 0; return Number.isFinite(h) ? h : 0.1; };

function state(ctx) {
  if (ctx.world) return ctx.world;
  const prints = new THREE.InstancedMesh(new THREE.CircleGeometry(0.5, 10).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }), PRINTS);
  prints.count = 0; prints.frustumCulled = false; prints.renderOrder = 1; prints.setColorAt(0, _c.setHex(0x333333)); ctx.scene.add(prints);
  const flames = []; for (let i = 0; i < FLAMES; i++) { const a = new THREE.Object3D(); ctx.scene.add(a); flames.push({ a, an: [0, 0, 0, 1], on: false }); }
  return (ctx.world = { carts: new Map(), ruins: new Map(), prints, flames, t: 9, seen: new Set(), drv: new Set(), held: new Set() });
}

function carts(ctx, G, s, p, dt) { // chaque image : la charrette suit son cheval (ou rejoint sa case), timon tourné vers lui
  G.seen.clear(); G.held.clear();
  for (const c of cartsOf(s)) {
    if (Math.abs(c.cx - p.gridX) > FAR || Math.abs(c.cy - p.gridY) > FAR) continue;
    let o = G.carts.get(c.id); const nu = swapCart(o, c, dt); // première vue, épave, ou .glb arrivé à la place du repli (cart_rig.js)
    if (nu) { if (o) ctx.scene.remove(o); else { nu.position.set(c.cx * 2, groundY(ctx, c.cx, c.cy), c.cy * 2); nu.userData.yaw = Math.atan2(c.x - c.cx, c.y - c.cy); } o = nu; ctx.scene.add(o); G.carts.set(c.id, o); }
    if (!o) continue;
    G.seen.add(c.id);
    o.userData.tied = stepCart(ctx, o, c, dt, groundY(ctx, c.cx, c.cy), s); // attelée : brancards au flanc du cheval, roues qui tournent ; épave : penchée sur le bas-côté
    const dm = seatDriver(ctx, s, o, c, G); if (dm) G.held.add(dm); seatLift(ctx, s, o, c, G, dt); // le roulier sur son banc, à la roue, ou dans la bâche (cart_fx.js), et qui il a pris à son bord
    cargoTick(o, c, dt); // ce qu'elle transporte, sur le plancher (gfx_cargo.js)
  }
  campDrivers(ctx, s, G, p); // les rouliers à leur bivouac, assis au feu ou couchés (gfx_bivouac.js)
  campDrivers.lodgers(ctx, s, G, p); // les clients couchés sur une natte à l'auberge
  seatRiders(ctx, s, G); // les cavaliers sur leur cheval
  seatUsers(ctx, s, G, dt); // assis, couchés sur un banc, une caisse, une charrette (gfx_use.js)
  releaseDrivers(G, G.held);
  for (const [id, o] of G.carts) if (!G.seen.has(id)) { ctx.scene.remove(o); G.carts.delete(id); }
  docksTick(ctx, s, p, G, FAR, groundY); // bornes de chargement des relais
  harnessTick(ctx, s, G, dt); // colliers, traits, guides, rênes, longe (gfx_harness.js)
}

function prints(ctx, G, s, p) { // empreintes : une ellipse par pas, orientée, qui rétrécit en vieillissant ; ornières pour les attelages
  const im = G.prints; let n = 0;
  eachTrack(s, (x, y, dir, kind, g, age) => {
    if (n >= PRINTS || Math.abs(x - p.gridX) > FAR || Math.abs(y - p.gridY) > FAR) return;
    const z = SIZE[kind] || SIZE.wolf, f = 1 - age * 0.55, side = ((x * 7 + y * 13) & 1) - 0.5;
    groundMatrix(ctx, _m, x * 2 + Math.cos(dir * Math.PI / 4) * side * 0.4, y * 2 + Math.sin(dir * Math.PI / 4) * side * 0.4, 0.06, -dir * Math.PI / 4, z[0] * f, z[1] * f); im.setMatrixAt(n, _m); // empreinte couchée sur la pente
    im.setColorAt(n, _c.setHex(g === 2 ? 0x3b4756 : 0x231b12)); n++;
  });
  im.count = n; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
}

function flames(ctx, G, s, p) { // jusqu'à dix foyers proches : maisons (deux flammes hautes), ouvrages, herbe
  const F = ctx.fireFx; if (!F) return 0; let n = 0;
  const put = (x, y, h, sc) => { if (n >= FLAMES) return; const f = G.flames[n++]; f.a.position.set(x * 2, groundY(ctx, Math.round(x), Math.round(y)) + h, y * 2); f.an[3] = sc; };
  eachBlaze(s, (b) => { // la façade s'embrase côté porte (les flammes lèchent le mur, visibles de la rue), puis le faîtage et l'arrière
    if (Math.abs(b.x - p.gridX) > 60 || Math.abs(b.y - p.gridY) > 60) return;
    const k = 1.3 + Math.min(1.7, b.heat / 45), dx = b.door[0] - b.x, dy = b.door[1] - b.y, l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l;
    put(b.door[0], b.door[1], 0.9, k * 1.2); put(b.door[0] - uy * 1.1, b.door[1] + ux * 1.1, 2.4, k); put(b.door[0] + uy * 1.1, b.door[1] - ux * 1.1, 2, k * 0.9);
    if (b.heat > 30) { put(b.x, b.y, 6, k * 1.6); put(b.x - ux * l, b.y - uy * l, 1.6, k); }
  });
  for (const st of s.structures) if (st.fire > 0 && !st.broken && Math.abs(st.x - p.gridX) < FAR && Math.abs(st.y - p.gridY) < FAR) put(st.x, st.y, 0.8, 1.2);
  if (s.grid.active.size) for (const k of s.grid.active) { if (n >= FLAMES) break; const x = ((k >>> 16) << 16) >> 16, y = ((k & 0xffff) << 16) >> 16; if (Math.abs(x - p.gridX) < FAR && Math.abs(y - p.gridY) < FAR && burningAt(s, x, y)) put(x, y, 0.2, 0.9); }
  for (let i = 0; i < FLAMES; i++) { const f = G.flames[i], on = i < n; if (on === f.on) continue; f.on = on; if (on) F.sp.push(f); else { const j = F.sp.indexOf(f); if (j >= 0) F.sp.splice(j, 1); } }
  return n;
}

function ruins(ctx, G, s, p) { // maison à l'état de ruine : le modèle instancié s'efface, il reste un pan de mur et des gravats
  const L = ctx.lotInst; if (!L || !s.w || !s.w.lots) return;
  for (const T of SETTLEMENTS) {
    if (!(T.r > 0) || Math.abs(T.x - p.gridX) > T.r + 60 || Math.abs(T.y - p.gridY) > T.r + 60) continue;
    for (const l of T.lots || []) {
      if (l.part) continue; const key = lotKey(l), w = wearOf(s, key), gone = w >= ENTROPY.ruin, had = G.ruins.get(key); if (!gone && !had) continue;
      const room = roomAt(Math.round(l.x), Math.round(l.y)), e = room && L.get(room.id | 0);
      if (gone) {
        if (e && !e.cut) cutLot(e, true);
        if (!had) { const a = getAssetSync('ruin_wall_01'), b = getAssetSync('rubble_pile'); if (!a || !b) continue; const y = groundY(ctx, Math.round(l.x), Math.round(l.y)); a.position.set(l.x * 2, y, l.y * 2); a.rotation.y = l.rot || 0; b.position.set(l.x * 2 + 1.4, y, l.y * 2 + 0.8); b.scale.setScalar(1.5); if (w >= ENTROPY.burnt) for (const o of [a, b]) o.traverse((q) => { if (q.isMesh && q.material && q.material.color) { q.material = q.material.clone(); q.material.color.multiplyScalar(0.35); } }); ctx.scene.add(a, b); G.ruins.set(key, [a, b]); }
      } else { for (const o of had) ctx.scene.remove(o); G.ruins.delete(key); if (e) cutLot(e, false); } // rebâtie : la maison revient
    }
  }
}

// Chaque image, après les décors (render3d) : p = héros. Retourne le nombre de charrettes affichées.
export function stepWorldGfx(ctx, s, p, dt) {
  const G = state(ctx), me = p; if (ctx.twin && ctx.twin.on) p = ctx.twin.p; // du fond d'une mine, près de la bouche : le dehors vit encore (gfx_twin.js)
  carts(ctx, G, s, p, dt); carcassTick(ctx, s, me); stepGhostGfx(ctx, s, me, dt); if (p.gridX >= -1024) { stepSmallGfx(ctx, s, p, dt); stepWoodGfx(ctx, s, p, dt); stepWaterGfx(ctx, s, p, dt); stepOpenGfx(ctx, s, p, dt); } // morts apparus (gfx_ghost.js) ; lièvres, oiseaux, abeilles, corbeaux (gfx_small.js) ; écureuils, passereaux, papillons, lucioles (gfx_small_wood.js) ; hérons, canards, mouettes, grenouilles, feux follets (gfx_small_water.js) ; perdrix, rapace, marmottes, chocards, corneilles (gfx_small_open.js)
  if ((G.t += dt) < 0.35) return G.carts.size;
  G.t = 0; prints(ctx, G, s, p); stepLgdGfx(ctx, s, p); flames(ctx, G, s, p); ruins(ctx, G, s, p);
  return G.carts.size;
}
