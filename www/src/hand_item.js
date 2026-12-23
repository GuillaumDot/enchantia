// www/src/hand_item.js — Ce que les habitants portent dans leurs bras se voit (rendu, PNJ proches ; la simulation n'en sait rien). La tenue dit
// quoi (gest_trade : carry, carry_heavy, carry_sack, pour_grain, stack_logs), le métier précise : caisse, fagot, pierre, panier, sac sur
// l'épaule, sac qu'on verse, bûche. Le seau (s.mind[i].wb, water_goals.js) et le panier (s.mind[i].pk, market_trip.js) reviennent à bout de
// bras du puits et du marché, jusqu'à ce qu'on les vide. Les mains vont sur l'objet, qui suit le buste (anim_touch : u.hold, la même prise que
// les objets soulevés, gfx_tote.js : jamais les deux) ; il paraît en 0,25 s, se pose (set_quick, set_one) puis s'efface. ITEM.max au plus.
import * as THREE from '../vendor/three.module.min.js';
import { put, bakeKit, kitMesh, BOX, CYL, SPH, TOR, KC, METAL } from './gfx_carry_kit.js';
import { gearParts } from './gfx_carry_gear.js';
import { gearPack } from './gear_pack.js';
import { loadAsset } from './asset_manifest.js';
import { drawPasses } from './gfx_passes.js';
import { stepGrip } from './gfx_grip.js';

export const ITEM = Object.freeze({ max: 10, near: 22 * 22, far: 30 * 30, fade: 0.25, down: 0.4, keep: 0.25 }); // fardeaux à la fois ; m² ; s
const PI = Math.PI, GREY = 0x6e6a64, ON = new Set(), base = (n) => { const i = n.indexOf('@'); return i > 0 ? n.slice(0, i) : n; }, sm = (x) => x * x * (3 - 2 * x), clamp = (x) => Math.max(0, Math.min(1, x));
const vC = new THREE.Vector3(), vH = new THREE.Vector3(), vL = new THREE.Vector3(), vR = new THREE.Vector3();
const LOAD = /^(carry|carry_heavy|carry_sack|pour_grain|stack_logs)$/, FARM = /^(peasant|farmer|herbalist|child|home|sorter|fisher)$/, LUMBER = /^(logger|timberman)$/, STONE = /^(mason|miner|hewer|putter)$/;

// Volumes (origine au centre, X en travers, Y vers le haut, Z devant), en m : taille w, h, d ; hy : hauteur des mains sous le buste ; under : les mains dessous.
const SHAPE = {
  crate: { w: 0.4, h: 0.3, d: 0.3, hy: -0.22, f: (L) => { put(L, BOX(), METAL.wood, 0, 0, 0, 0.38, 0.27, 0.28); for (const x of [-0.185, 0.185]) for (const z of [-0.135, 0.135]) put(L, BOX(), KC.wood, x, 0, z, 0.035, 0.3, 0.035); } },
  basket: { w: 0.31, h: 0.43, d: 0.25, hy: -0.2, s: 0.74, f: () => gearParts('basket') },
  wood: { w: 0.76, h: 0.23, d: 0.24, hy: -0.27, under: 0.2, y: -0.1, f: () => gearParts('wood') },
  stone: { w: 0.34, h: 0.22, d: 0.26, hy: -0.28, f: (L) => { put(L, SPH(6, 4), GREY, 0, 0, 0, 0.19, 0.13, 0.15, 0.2, 0.4, 0.1); put(L, BOX(), GREY, 0.01, -0.01, 0, 0.27, 0.17, 0.21, 0, 0.12, 0.05); } },
  sack: { w: 0.3, h: 0.23, d: 0.58, f: () => gearParts('sack') }, pour: { w: 0.23, h: 0.5, d: 0.28, s: 0.9, f: () => gearParts('sack') },
  log: { w: 0.62, h: 0.14, d: 0.14, f: (L) => { put(L, CYL(8, 0.07, 0.075), 0x5a4a36, 0, 0, 0, 1, 0.62, 1, 0, 0, PI / 2); for (const x of [-0.311, 0.311]) put(L, CYL(8, 0.06, 0.06), 0x9a7c50, x, 0, 0, 1, 0.006, 1, 0, 0, PI / 2); } },
  pail: { w: 0.26, h: 0.4, d: 0.26, f: (L) => { put(L, CYL(10, 0.13, 0.1), KC.wood, 0, -0.29, 0, 1, 0.24, 1); put(L, CYL(10, 0.115, 0.115), 0x26343a, 0, -0.176, 0, 1, 0.015, 1); // l'eau, sombre, sous le bord
    for (const [y, r] of [[-0.2, 0.129], [-0.36, 0.111]]) put(L, TOR(0.05, 14), METAL.iron, 0, y, 0, r, r, r, PI / 2, 0, 0, 1); put(L, TOR(0.04, 12, PI), METAL.iron, 0, -0.17, 0, 0.125, 0.15, 0.125, 0, 0, 0, 1); } } // anse en l'air, la main au sommet
};
const TOTE = { pail: 'carry_side', basket: 'carry' }, PUT = { pail: 'set_one', crate: 'set_quick', basket: 'set_quick', wood: 'set_quick', stone: 'set_quick' };

// Ce que porte celui qui tient la pose `clip`, de métier `trade`, au but m (s.mind[i]) ; back : sa hotte ('basket' : pas un second panier) ; '' : rien.
export function itemFor(clip, trade, m, back) {
  if (m && m.wb > 0) return 'pail'; if (m && m.pk > 0) return 'basket';
  switch (clip) {
    case 'carry': return FARM.test(trade || '') && back !== 'basket' ? 'basket' : 'crate';
    case 'carry_heavy': return LUMBER.test(trade || '') ? 'wood' : STONE.test(trade || '') ? 'stone' : 'crate';
    case 'carry_sack': return 'sack'; case 'pour_grain': return 'pour'; case 'stack_logs': return 'log';
    default: return '';
  }
}

let crate = null; // la caisse du décor, réduite (www/models/prop_crate.glb), dès qu'elle est là ; le volume simple en attendant
function crateOf() {
  if (crate === null && typeof document !== 'undefined') { crate = 0; loadAsset('prop_crate').then((o) => { if (!o || o.userData.procedural) return; const B = new THREE.Box3().setFromObject(o), z = B.getSize(new THREE.Vector3()), g = new THREE.Group(), S = SHAPE.crate;
    o.position.set(-(B.min.x + B.max.x) / 2, -(B.min.y + B.max.y) / 2, -(B.min.z + B.max.z) / 2); g.add(o); g.scale.set(S.w / z.x, S.h / z.y, S.d / z.z); crate = g; }, () => {}); }
  return crate ? crate.clone(true) : null;
}
function build(k) { // { o : l'objet (échelle 0..1 pour le fondu) }, le volume dessous
  const S = SHAPE[k], o = new THREE.Group(), c = k === 'crate' ? crateOf() : null; o.name = 'HandItem';
  if (c) o.add(c); else { const L = []; const p = S.f(L) || L, b = kitMesh(bakeKit('hand|' + k + gearPack.rev, p), 'HandItem'); if (S.s) b.scale.setScalar(S.s); if (S.y) b.position.y = S.y;
    if (k === 'sack') { b.rotation.y = PI / 2; } else if (k === 'pour') { b.rotation.z = PI / 2; b.position.set(0.1, -0.05, 0); } o.add(b); } // le sac couché sur l'épaule, le long du pas ; debout dans les bras
  if (stepGrip.solid) stepGrip.solid(o); if (drawPasses.solid) drawPasses.solid(o); return o;
}
const handL = (R) => { const L = R.lods && R.lods[R.cur]; return L && L.root ? L.hiL || (L.hiL = L.root.getObjectByName('Hand_L')) : null; };

// Par image, d'après le buste c et la main droite h (monde) : l'objet dans le repère du corps, les deux mains dessus.
function pose(S, m, c, h) {
  const o = S.o, Z = SHAPE[S.k], C = m.worldToLocal(vC.copy(c)), H = S.h; if (!o || !Z) return;
  const dn = S.dn >= 0 ? sm(clamp(S.dn / ITEM.down)) : 0; let x = 0, y, z;
  if (S.k === 'pail') { const P = m.worldToLocal(vH.copy(h)); x = P.x; z = P.z + 0.02; y = P.y - 0.07; y += (0.41 - y) * dn; }
  else if (S.k === 'log' || S.k === 'pour') {
    const l = handL(m.userData.rig), P = m.worldToLocal(vH.copy(h)); if (l) { m.worldToLocal(l.getWorldPosition(vL)); o.rotation.y = Math.atan2(P.z - vL.z, vL.x - P.x); P.add(vL).multiplyScalar(0.5); } else P.x = 0; x = P.x; y = P.y; z = P.z + (S.k === 'log' ? 0.02 : 0.05);
    const e = S.k === 'pour' && m.userData.rig.flow.stance; if (e) o.rotation.x = 0.95 * sm(clamp(e.t < 1.6 ? e.t / 0.8 : (2.4 - e.t) / 0.7)); // le sac bascule avec les bras
  } else if (S.k === 'sack') { x = C.x - 0.25; y = C.y + 0.23; z = C.z - 0.02; o.rotation.z = 0.06; }
  else { z = C.z + 0.27 + Z.d / 2 + 0.1 * dn; x = C.x; const y0 = C.y + Z.hy; y = y0 + (Z.h / 2 + 0.02 - y0) * dn; }
  o.position.set(x, y, z); if (!H.l) return;
  const w = Z.under || Z.w / 2 + 0.02, hy = Z.under ? y - Z.h / 2 : y, hz = Z.under ? z : z - Z.d * 0.1; m.localToWorld(H.l.copy(vL.set(x + w, hy, hz))); m.localToWorld(H.r.copy(vR.set(x - w, hy, hz)));
}

function take(m, u, S, k) { // il l'a dans les bras
  const Z = SHAPE[k], two = !!Z.hy; S.k = k; S.o = build(k); S.f = 0; S.dn = -1; S.go = false; S.chk = 0; ON.add(m); m.add(S.o); S.o.scale.setScalar(0.001);
  S.h = { l: two ? new THREE.Vector3() : null, r: two ? new THREE.Vector3() : null, w: 1, k: 0, tip: two ? 0.6 : 0, put: (c, f, h) => pose(S, m, c, h) }; u.hold = S.h;
}
function drop(m) { const u = m.userData, S = u.itS; ON.delete(m); if (!S || !S.o) return; S.o.removeFromParent(); S.o = null; S.k = ''; if (u.hold === S.h) { S.h.w = 0; S.h.put = null; } if (S.tote && u.tote === S.tote) u.tote = null; S.tote = ''; }

// Par image et par PNJ proche (anim_live.stepAnimLive). a : son activité (npc_routine.npcActivity) ; ok : vivant, éveillé, hors combat ; d2 : m² au héros.
export function stepHandItem(s, i, m, R, a, ok, d2, dt) {
  const u = m.userData, F = R.flow; let S = u.itS; if (!F || (!S && !ok)) return;
  const e = F.stance && !F.stance.out ? F.stance : null, n = e ? base(e.D.name) : '', md = s.mind && s.mind[i], use = ok && !(u.tote && !(S && u.tote === S.tote)) && !u.wlS && !u.beast; // à bras déjà pris (gfx_tote), à la manivelle : rien
  const lo = LOAD.test(n) && !(S && S.tote); // la tenue que lui donne son propre panier ne l'y retient pas
  let k = use && (lo || (md && (md.wb > 0 || md.pk > 0))) ? itemFor(lo ? n : '', u.bear ? u.bear.trade : '', md, u.look && u.look.back) : '';
  if (!S) { if (!k) return; S = u.itS = { k: '', o: null, f: 0, dn: -1, go: false, chk: 0, tote: '', h: null }; }
  if (!S.o) { if (k && !u.duo && d2 < ITEM.near && ON.size < ITEM.max && u.lodNear !== false && (!u.hold || !u.hold.w)) take(m, u, S, k); else return; }
  if (S.k !== k && !S.go) { // il s'en défait : arrêté, il pose ; sinon il l'a rendu, l'objet s'efface
    S.go = true; const c = PUT[S.k], still = ok && !(u.spd > 0.2) && !(F.act && !F.act.out) && c && R.has(c); if (S.tote && u.tote === S.tote) u.tote = null; if (still && R.play(m, c)) S.dn = 0;
  }
  if (S.go) { if (S.dn >= 0) S.dn += dt; if (S.dn < 0 || S.dn > ITEM.down) { S.f -= dt / ITEM.fade; S.h.w = 0; } if (!ok) S.f = 0; if (S.f <= 0) return drop(m); }
  else {
    const T = md && (md.wb > 0 || md.pk > 0) ? TOTE[k] : ''; if (T && !u.tote) { u.tote = S.tote = T; }
    if (S.tote && (S.chk -= dt) <= 0) { S.chk = ITEM.keep; if (!F.dead && !(F.act && !F.act.out) && n !== S.tote) R.play(m, S.tote); } // en marchant aussi
    else if (!S.tote && e && u.spd > 0.3 && a && a.act !== 'work') { S.go = true; R.play(m, 'idle'); } // la journée finie, il ne rentre pas la caisse aux bras
    const on = S.k !== 'log' || (e && e.t > 0.35 && e.t < 1.9); S.f = clamp(S.f + (on ? dt : -dt) / ITEM.fade); // la bûche : du tas à la pile
  }
  if (d2 > ITEM.far) return drop(m);
  if (u.hold !== S.h && S.h.w && !u.hold) u.hold = S.h; S.o.visible = S.f > 0; S.o.scale.setScalar(Math.max(0.001, sm(clamp(S.f))));
}
stepHandItem.drop = drop;
stepHandItem.sweep = () => { for (const m of ON) if (!m.parent || !m.visible) drop(m); return ON.size; }; // corps retirés de la scène ou cachés (anim_live, une fois par image)
