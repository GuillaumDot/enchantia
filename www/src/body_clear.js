// www/src/body_clear.js — Le corps, ce qu'il porte et ce qu'il tient ne traversent pas le décor (rendu seul). La simulation range les
// êtres par cases ; le décor, lui, est fait de vrais modèles (murs, étals, tonneaux, troncs) qui débordent ou serrent le passage.
// stepClear tient à jour la carte des obstacles autour du héros (decor_field.js : relevée par petits bouts, quelques images, quand il
// s'est déplacé, que le temps a passé ou qu'une charrette a bougé). Puis, pour chaque humain riggé proche d'un obstacle, après sa pose
// (human_anim : ANIM_HOOKS.clearPost) :
//  - le bassin, le buste, la tête et les bouts de ce qu'il porte au dos ou à la ceinture (espadon, arc, bouclier, sac) sont lus sur la
//    carte : s'ils entrent dans un obstacle, le corps fait un pas de côté (u.clr, que loco.js pose par-dessus sa route) ; en marche il
//    ne fait que se déporter, jamais il n'est retenu ; il revient à sa place quand le passage est dégagé ;
//  - la main et les bouts de l'arme tenue : le bras se replie (deux os, climb_ik.twoBone) pour que la lame s'arrête au mur ; ce que le
//    bras ne peut pas rendre, le corps immobile le rend en reculant ;
//  - la cape ne se soulève pas plus que la place libre derrière le dos (u.capeMax, lu par capeSway).
// Qui vient toucher quelque chose exprès (u.spot, u.lnP : s'adosser, tendre la main) vise une place calculée sur les cases ; le vrai
// modèle déborde souvent de sa case : le corps s'arrête contre la vraie surface (rayon réduit : il la touche), et l'adossé qui flotte
// devant son mur recule jusqu'à lui. Assis, couché, juché, en train de grimper : rien. Le corps n'est pas déplacé s'il pousse un objet,
// ni par un rocher que la marche enjambe déjà (bumps.js). La simulation garde le dernier mot : le pas de côté ne dépasse pas 60 cm, et
// qui marche droit dans un objet que sa route traverse le traverse encore (c'est sa route qu'il faudrait changer).
import * as THREE from '../vendor/three.module.min.js';
import { ANIM_HOOKS } from './anim_blend.js';
import { FIELD, fieldJob, runJob, fieldAt } from './decor_field.js';
import { bumpTop } from './bumps.js';
import { twoBone } from './climb_ik.js';
import { bodyRadius } from './body_col.js';

// cloth : épaisseur d'étoffe ajoutée au tronc mesuré (body_col.bodyRadius.fromMesh) ; head / gear / hand : rayons (m) ; max : écart du corps au plus ; pull : repli de la main au plus ; margin : place libre avant de
// revenir ; cape : longueur d'une cape ; budget : ms de relevé par image ; reach : au-delà (m d'un obstacle), on ne lit rien ; step : pas
// de la lecture le long d'une arme (m) ; soft : part du rayon gardée par qui touche exprès ; seek : l'adossé rejoint son mur jusque-là (m).
export const CLEAR = Object.freeze({ cloth: 0.03, head: 0.15, gear: 0.05, hand: 0.07, max: 0.6, pull: 0.45, margin: 0.12, cape: 0.9, budget: 0.7, reach: 1.7, step: 0.2, soft: 0.65, seek: 0.6 });
const LOW = /^(sit|sleep|lie|prone|die|down|ko|kneel|crouch|swim|ride|mount|climb|fly|carry_wounded|rise)/, LEAN = /^lean_(back|side)/, ARM = [['UpperArm_L', 'LowerArm_L', 'Hand_L'], ['UpperArm_R', 'LowerArm_R', 'Hand_R']];
const BODY = ['Hips', 'Chest', 'Head'], NAMES = BODY.concat(...ARM), PTS = new WeakMap(), DOWN = new THREE.Vector3(0, -1, 0);
const v = new THREE.Vector3(), vT = new THREE.Vector3(), vS = new THREE.Vector3(), vC = new THREE.Vector3(), o = { d: 0, gx: 0, gz: 0, bot: 0, top: 0, sx: 0, sz: 0 }, acc = [0, 0, 0, 0, 9, 0, 0];
let FLD = null;

// Chaque image (input_move.js) : la carte du décor suit le héros. Rend la carte active (ou null).
export function stepClear(app, dt) {
  const ctx = app.ctx, s = app.state; if (!ctx || !s || !ctx.entityMeshes) return null;
  const D = ctx.obst || (ctx.obst = { F: null, B: null, J: null, dirty: 0, n: 0, sig: 0 }), pm = ctx.entityMeshes.get(s.playerIdx + 1); if (!pm) return (FLD = null);
  const px = pm.position.x, pz = pm.position.z, h = FIELD.n * FIELD.cell / 2; let sig = 0;
  if (ctx.world && ctx.world.carts) for (const c of ctx.world.carts.values()) if (Math.abs(c.position.x - px) < h + 2 && Math.abs(c.position.z - pz) < h + 2) sig += Math.round(c.position.x * 4) * 3 + Math.round(c.position.z * 4) * 7 + Math.round(c.rotation.y * 8); // une charrette proche a bougé : la carte a vieilli
  if (sig !== D.sig || pm.userData.strain > 0.05) D.dirty = 1; // ou le héros pousse un objet
  if (D.F) D.F.t += dt;
  if (D.J) { if (runJob(D.J, CLEAR.budget)) { D.B = D.F; D.F = D.J.F; D.J = null; D.n++; } }
  else if (!D.F || Math.hypot(px - D.F.cx, pz - D.F.cz) > FIELD.move || D.F.t > FIELD.every || (D.dirty && D.F.t > 0.4)) {
    D.dirty = 0; D.sig = sig; D.J = fieldJob(ctx, px, pz, pm.userData.gh || ctx.hmap, D.B, !D.F); D.B = null; // après le premier, les matrices de la dernière image suffisent : le décor ne bouge pas
    if (!D.F) { runJob(D.J); D.F = D.J.F; D.J = null; D.n++; } // premier relevé : d'un coup
  }
  return (FLD = D.F);
}

function extremes(g) { // les bouts d'une pièce : ses sommets les plus loin sur chaque axe (repère de la pièce), sans doublon
  let P = PTS.get(g); if (P) return P;
  const pos = g.attributes.position, best = [0, 0, 0, 0, 0, 0], val = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9]; P = []; PTS.set(g, P); if (!pos.count) return P;
  for (let i = 0; i < pos.count; i++) { const c = [pos.getX(i), pos.getY(i), pos.getZ(i)]; for (let a = 0; a < 3; a++) { if (c[a] < val[a * 2]) { val[a * 2] = c[a]; best[a * 2] = i; } if (c[a] > val[a * 2 + 1]) { val[a * 2 + 1] = c[a]; best[a * 2 + 1] = i; } } }
  for (const i of best) { const q = new THREE.Vector3().fromBufferAttribute(pos, i); if (!P.some((w) => w.distanceToSquared(q) < 4e-4)) P.push(q); }
  return P;
}

function init(L) {
  const C = { b: {}, q0: {}, q1: {}, on: [], gear: [], gt: 0, h: [[0, 0], [0, 0]] };
  for (const n of NAMES) { C.b[n] = L.root.getObjectByName(n); C.q0[n] = new THREE.Quaternion(); C.q1[n] = new THREE.Quaternion(); }
  C.ok = NAMES.every((n) => C.b[n]); L.clr = C; return C;
}

function gearOf(C, L, u) { // ce qui se porte et se tient : chaque maillage sous les mains, le dos, le buste, les hanches (gfx_carry.js)
  const G = C.gear, seen = new Set(), hands = [L.sock && L.sock.Socket_HandL, L.sock && L.sock.Socket_HandR]; G.length = 0;
  const take = (root) => { if (root) root.traverse((m) => { if (!m.isMesh || !m.geometry || !m.geometry.attributes.position || seen.has(m)) return; seen.add(m); let hand = -1; for (let p = m; p && p !== L.root; p = p.parent) { if (p === hands[0]) hand = 0; else if (p === hands[1]) hand = 1; } G.push({ m, pts: extremes(m.geometry), hand }); }); };
  if (u.carryS) for (const x of u.carryS.objs) take(x);
  if (L.sock) for (const k of ['Socket_HandR', 'Socket_HandL', 'Socket_Back', 'Socket_Lantern']) take(L.sock[k]);
  return G;
}

function clearPre(R, L) { // défait la retouche de l'image d'avant (seulement là où le mixer n'a rien réécrit)
  const C = L.clr; if (!C || !C.on.length) return;
  for (const n of C.on) { const b = C.b[n]; if (b.quaternion.equals(C.q1[n])) b.quaternion.copy(C.q0[n]); }
  C.on.length = 0;
}

const reset = (A) => { A[0] = A[1] = A[2] = A[3] = 0; A[4] = 9; };
const add = (A, pen) => { const x = o.gx * pen, z = o.gz * pen; if (x > A[0]) A[0] = x; if (x < A[1]) A[1] = x; if (z > A[2]) A[2] = z; if (z < A[3]) A[3] = z; };
// L'obstacle lu dans o gêne-t-il ce qui occupe les hauteurs y0..y1 ? La carte ne garde qu'une tranche : ce qui en touche le bas descend
// jusqu'au sol, ce qui en touche le haut est un mur qui continue (la poignée d'un espadon au dos dépasse la tête).
const band = (y0, y1, feet) => (o.top >= y0 || o.top >= feet + FIELD.hi - 0.05) && (o.bot <= y1 || o.bot <= feet + FIELD.lo + 0.03);

function hit(F, p, r, feet, A, B) { // un volume du corps (centre p, rayon r, des pieds à p.y) : cumule dans A l'écart qui le sort du décor
  if (!fieldAt(F, p.x, p.z, o) || !band(feet + FIELD.lo + 0.05, p.y + 0.1, feet)) return;
  if (o.d - r < A[4]) { A[4] = o.d - r; A[5] = o.gx; A[6] = o.gz; } // le plus près, et de quel côté
  if (o.d < r && !(B && bumpTop(B, o.sx - o.gx * 0.15, o.sz - o.gz * 0.15) > 0)) add(A, r - o.d); // un rocher qu'on enjambe : la marche s'en charge
}

// Ce qui part du corps en (ax, ay, az) et finit en q (rayon r) : lu à petits pas depuis le corps. Le premier obstacle approché dit de quel
// côté rester : un mur mince a du vide des deux côtés, et le bout seul, passé derrière, tirerait du mauvais côté.
function reach(F, ax, ay, az, q, r, feet, A) {
  const dx = q.x - ax, dz = q.z - az, n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / CLEAR.step));
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = ax + dx * t, z = az + dz * t, y = ay + (q.y - ay) * t;
    if (!fieldAt(F, x, z, o) || o.d >= (i < n ? CLEAR.step : r) || !(o.gx || o.gz) || !band(y - 0.05, y + 0.05, feet)) continue;
    const pen = r - o.d - ((q.x - x) * o.gx + (q.z - z) * o.gz); if (pen > 0) { add(A, pen); return; } // le bout est-il passé derrière cette face ?
  }
}

function clearPost(R, L, u, dt, mesh) {
  const F = FLD, c = u.clr || (u.clr = [0, 0]), C = L.clr || init(L), p = mesh.position, mv = u.mv || {};
  const feet = p.y - (mv.lift || 0), quiet = !F || !C.ok || u.beast || u.seat || u.lift || u.off || u.vlt || LOW.test(R.fu || R.lo || '');
  if (quiet || !fieldAt(F, p.x, p.z, o) || o.d > CLEAR.reach) { // posé ailleurs (vite rendu à sa place), ou rien à portée
    if (c[0] || c[1]) { const k = Math.exp(-dt * (quiet ? 6 : 1.2)); c[0] *= k; c[1] *= k; if (Math.abs(c[0]) + Math.abs(c[1]) < 0.004) c[0] = c[1] = 0; }
    u.capeMax = 9; C.h[0][0] = C.h[0][1] = C.h[1][0] = C.h[1][1] = 0; return;
  }
  const s = R.holder ? R.holder.scale.x : 1, fx = Math.sin(mesh.rotation.y), fz = Math.cos(mesh.rotation.y), B = u.gh && u.gh.bumps;
  L.root.updateWorldMatrix(true, true);
  if ((C.gt -= dt) <= 0) { C.gt = 0.5; gearOf(C, L, u); }
  vC.setFromMatrixPosition(C.b.Chest.matrixWorld); const dB = fieldAt(F, vC.x, vC.z, o) ? o.d - CLEAR.hand : 9, far = (q) => Math.hypot(q.x - vC.x, q.z - vC.z) < dB; // trop loin du décor pour y toucher : rien à lire
  let lx = 0, lz = 0;
  for (let j = 0; j < 2; j++) { // 1. la main et l'arme tenue : le bras se replie
    const H = C.b[ARM[j][2]], h = C.h[j]; reset(acc); vT.setFromMatrixPosition(H.matrixWorld); vS.setFromMatrixPosition(C.b[ARM[j][0]].matrixWorld);
    if (!far(vT)) reach(F, vS.x, vS.y, vS.z, vT, CLEAR.hand * s, feet, acc);
    for (const G of C.gear) if (G.hand === j && G.m.visible) for (const q of G.pts) if (!far(v.copy(q).applyMatrix4(G.m.matrixWorld))) reach(F, vT.x, vT.y, vT.z, v, CLEAR.gear, feet, acc);
    const k = Math.min(1, dt * 16); h[0] += (acc[0] + acc[1] - h[0]) * k; h[1] += (acc[2] + acc[3] - h[1]) * k;
    const hl = Math.hypot(h[0], h[1]); if (hl < 0.004) continue;
    const f = hl > CLEAR.pull ? CLEAR.pull / hl : 1; if (f < 1) { lx += h[0] * (1 - f); lz += h[1] * (1 - f); }
    vT.x += h[0] * f; vT.z += h[1] * f; twoBone(C, j, vT, DOWN, 1, 0);
  }
  for (const n of C.on) C.q1[n].copy(C.b[n].quaternion);
  reset(acc); // 2. le corps et ce qu'il porte
  const soft = (u.spot && !u.spot.talk) || u.lnP || LEAN.test(R.fu || '') ? CLEAR.soft : 0;
  const bR = bodyRadius.fromMesh(mesh) + CLEAR.cloth, hR = u.age !== undefined && (u.age & 7) < 3 ? bR * 0.62 : CLEAR.head * s;
  for (const n of BODY) hit(F, v.setFromMatrixPosition(C.b[n].matrixWorld), (n === 'Head' ? hR : bR) * (soft || 1), feet, acc, B);
  for (const G of C.gear) if (G.hand < 0 && G.m.visible) for (const q of G.pts) if (!far(v.copy(q).applyMatrix4(G.m.matrixWorld))) reach(F, vC.x, vC.y, vC.z, v, CLEAR.gear, feet, acc);
  let px = acc[0] + acc[1], pz = acc[2] + acc[3]; const held = u.strain > 0.05 || u.push > 0;
  if (held) px = pz = 0; else if (!soft && (u.spd || 0) > 0.3 && Number.isFinite(mv.hd)) { const hx = Math.sin(mv.hd), hz = Math.cos(mv.hd), al = px * hx + pz * hz; px -= al * hx; pz -= al * hz; } // en marche : de côté seulement
  else { px += lx; pz += lz; if (!px && !pz && acc[4] > 0.03 && acc[4] < CLEAR.seek && LEAN.test(R.fu || '')) { px = -acc[5] * acc[4]; pz = -acc[6] * acc[4]; } } // immobile : il recule de ce que le bras n'a pas pu rendre ; adossé loin de son mur : il le rejoint
  if (px || pz) { const k = Math.min(1, dt * 8); c[0] += px * k; c[1] += pz * k; }
  else if ((held || acc[4] > CLEAR.margin) && (c[0] || c[1])) { const k = Math.exp(-dt * 1.2); c[0] *= k; c[1] *= k; if (Math.abs(c[0]) + Math.abs(c[1]) < 0.004) c[0] = c[1] = 0; }
  const cl = Math.hypot(c[0], c[1]); if (cl > CLEAR.max) { c[0] *= CLEAR.max / cl; c[1] *= CLEAR.max / cl; }
  vC.x -= fx * 0.18 * s; vC.z -= fz * 0.18 * s; // 3. la cape : la place libre derrière le dos
  u.capeMax = dB < CLEAR.cape + 0.3 && fieldAt(F, vC.x, vC.z, o) && band(feet + FIELD.lo, vC.y, feet) && o.gx * fx + o.gz * fz > 0.05 ? Math.asin(Math.max(0, Math.min(1, (o.d / Math.max(0.25, o.gx * fx + o.gz * fz) - 0.04) / (CLEAR.cape * s)))) : 9;
}

ANIM_HOOKS.clearPre = clearPre;
ANIM_HOOKS.clearPost = clearPost;
