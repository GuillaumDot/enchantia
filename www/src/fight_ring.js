// www/src/fight_ring.js — À plusieurs, à terre, au corps à corps (rendu, près de la caméra pour les retouches) :
//  - encerclé (2 ennemis ou plus à moins de 2,5 m) : le buste se tourne vers la bissectrice des menaces (pondérée : armé × 1,3, le plus
//    proche × 1,2), 0,45 rad au plus, rendu à zéro pendant qu'un coup part ; les yeux vont de l'un à l'autre toutes les 0,6 à 1,2 s
//    (fatigué : plus lentement) ;
//  - à terre (lie_hurt) avec un ennemi conscient à moins de 2 m : garde au sol (ground_guard) les yeux sur lui, coup de pied quand il
//    approche à 1,3 m (kick_up, toutes les 2 à 3,2 s au plus), ramper en arrière sur les coudes (crawl_back, 0,35 m, 0,7 m au plus,
//    jamais une jambe blessée) ; personne autour : il se laisse retomber (lie_hurt) ; relevé : il revient sur sa case ;
//  - corps à corps (coup de genou ou de coude à moins de 1,3 m) : l'autre est tiré jusqu'à 0,6 m de bassin à bassin (0,5 m au plus),
//    la main gauche saisit sa nuque (anim_touch.reachFor), les deux bustes penchent l'un vers l'autre (0,3 ; le tiré : 0,25), regards
//    croisés, jusqu'à 0,4 s après le contact.
// foesNear(s, M, i, m, r, out) : les ennemis vivants de i à moins de r m, du plus proche au plus loin (fight_more, fight_end).
import './talk_more.js'; // ses crochets d'abord : on s'y enchaîne
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { ANIM_HOOKS } from './anim_blend.js';
import { addOf, addAxes, addTurn, addUndo } from './rig_add.js';
import { holdLook } from './body_focus.js';
import { reachFor } from './anim_touch.js';
import { faceToward } from './loco.js';
import { fightLate } from './fight_fx.js';
import { armOf } from './combat_body.js';
import * as THREE from '../vendor/three.module.min.js';

export const RING = Object.freeze({ r: 2.5, every: 0.5, twist: 0.45, fade: 4, gaze: [0.6, 1.2], tired: 0.4, ground: 2, kick: 1.3, kickT: [2, 3.2], crawl: [4, 6], crawlD: 0.35, crawlMax: 0.7,
  crawlT: 1.2, home: 3, clinch: 1.3, lean: 0.3, pulled: 0.25, after: 0.4, gap: 0.6, pullMax: 0.5, nape: 0.06 });
const FL = MATH_CAPS.FLAGS, V = new THREE.Vector3(), N = {}, N2 = {}, RG = new Set(), GF = new Set(), CL = new Set(), F2 = [], G = { t: 0, g: 0 }, UP = addAxes.UP;
const LYING = /^(lie_hurt|ground_guard)$/, CLOSE = /^(knee_strike|elbow_strike)(@|$)/, NAMES = ['Spine', 'Chest'];
const sm = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x)), clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const span = (u, k, a, b) => a + ((hash2D(u.entityId | 0, k | 0, 0x41C) >>> 0) % 1000) / 1000 * (b - a);
const human = (m) => !!(m && m.parent !== null && m.userData.rig && m.userData.rig.flow && !m.userData.beast);
const stanceName = (m) => { const st = m.userData.rig.flow.stance; return st ? st.D.name : ''; };

export function foesNear(s, M, i, m, r, out) {
  out.length = 0; const cb = s && s.combat; if (!cb || !M || !m) return out;
  const h = !!(getNpc(s, i, N).bitFlags & FL.HOSTILE);
  for (const j of cb.slots || []) {
    if (j < 0 || j === i) continue; const b = getNpc(s, j, N2); if (!(b.bitFlags & FL.ALIVE) || b.bitFlags & FL.DEAD || !!(b.bitFlags & FL.HOSTILE) === h) continue;
    const o = M.get(j + 1); if (!o || o.parent === null) continue;
    const d = Math.hypot(o.position.x - m.position.x, o.position.z - m.position.z); if (d > r) continue;
    o.userData.rgD = d; let k = out.length; out.push(o); while (k > 0 && out[k - 1].userData.rgD > d) { out[k] = out[k - 1]; k--; } out[k] = o; // du plus proche au plus loin
  }
  return out;
}

function ring(s, M, i, m) { // la bissectrice des menaces, les adversaires à regarder tour à tour
  const u = m.userData, L = foesNear(s, M, i, m, RING.r, F2), S = u.rgS || (u.rgS = { bis: 0, w: 0, on: 0, foes: [], gi: 0, gt: 0 });
  S.on = L.length >= 2 ? 1 : 0; S.foes.length = 0; if (!S.on) return;
  let x = 0, z = 0;
  for (let k = 0; k < L.length && k < 6; k++) { const o = L[k], d = Math.max(0.3, o.userData.rgD), j = (o.userData.entityId | 0) - 1, w = (armOf(s, j).base === 'fists' ? 1 : 1.3) * (k ? 1 : 1.2);
    x += ((o.position.x - m.position.x) / d) * w; z += ((o.position.z - m.position.z) / d) * w; S.foes.push(o); }
  S.bis = Math.atan2(x, z); RG.add(m);
}

function ground(s, M, i, m) { // à terre : garde au sol, coup de pied, ramper
  const u = m.userData, R = u.rig, F = R.flow, st = stanceName(m); if (!LYING.test(st) || F.dead || u.koV) return;
  const o = foesNear(s, M, i, m, RING.r, F2)[0], d = o ? o.userData.rgD : 9, S = u.gfS || (u.gfS = { kt: 0, ct: 0, k: 0, off: 0, lg: [0, 0], vx: 0, vz: 0, mv: 0 }); GF.add(m);
  if (!o || d > RING.ground) { if (st === 'ground_guard' && !(F.act && !F.act.out)) R.play(m, 'lie_hurt'); return; } // plus personne : il se laisse retomber
  faceToward(m, o.position.x, o.position.z); holdLook(m, { m: o, sec: 1.2, pri: 2 }); // les pieds vers lui, les yeux sur lui
  if (st === 'lie_hurt') { R.play(m, 'ground_guard'); return; }
  if (F.act && !F.act.out) return; S.kt -= RING.every; S.ct -= RING.every;
  if (d < RING.kick && S.kt <= 0) { R.play(m, 'kick_up'); S.kt = span(u, ++S.k, RING.kickT[0], RING.kickT[1]); return; }
  const leg = ((getNpc(s, i, N).injuryFlags | 0) | (u.injury | 0)) & 12;
  if (!leg && S.ct <= 0 && S.off < RING.crawlMax - 0.05 && R.play(m, 'crawl_back')) { // il recule sur les coudes, loin de lui
    S.ct = span(u, ++S.k, RING.crawl[0], RING.crawl[1]); S.mv = RING.crawlT; S.vx = (m.position.x - o.position.x) / Math.max(0.3, d); S.vz = (m.position.z - o.position.z) / Math.max(0.3, d);
  }
}

function stepGround(m, dt) { // le corps glisse au sol pendant qu'il rampe ; relevé, il revient sur sa case
  const u = m.userData, S = u.gfS; if (!S) { GF.delete(m); return; }
  const down = m.parent !== null && LYING.test(stanceName(m)) || /^(crawl_back|kick_up)$/.test(u.rig.fu || '');
  if (S.mv > 0 && down) { const k = Math.min(S.mv, dt) / RING.crawlT, add = Math.min(RING.crawlMax - S.off, RING.crawlD * k); S.mv -= dt; S.off += add; S.lg[0] += S.vx * add; S.lg[1] += S.vz * add; }
  else if (!down) { const k = Math.max(0, 1 - dt * RING.home); S.lg[0] *= k; S.lg[1] *= k; S.off *= k; S.mv = 0; }
  if (Math.abs(S.lg[0]) + Math.abs(S.lg[1]) < 1e-3 && !down) { if (u.lng === S.lg) u.lng = null; u.gfS = null; GF.delete(m); return; }
  if (!u.lng || u.lng === S.lg) u.lng = S.lg;
}

// Corps à corps : genou ou coude de près (fight_fx.strike, au départ du coup, après la fente ; t : délai jusqu'au contact). L'autre est tiré
// jusqu'à 0,6 m de bassin à bassin (u.lng), la main va sur sa nuque, là où il sera.
fightLate.onBlow = (a, m, c, t) => {
  if (!CLOSE.test(c) || !human(a) || !human(m) || !a.userData.lodNear) return;
  const dx = m.position.x - a.position.x, dz = m.position.z - a.position.z, L = Math.hypot(dx, dz); if (L > RING.clinch || L < 1e-3) return;
  const g = a.userData.lgo, end = L - (g ? g.d : 0), pull = clamp(end - RING.gap, 0, RING.pullMax), ux = dx / L, uz = dz / L, d = t + RING.after, k = m.scale ? m.scale.y || 1 : 1;
  const nk = m.getObjectByName('Neck'), p = nk ? nk.getWorldPosition(V) : V.set(m.position.x, m.position.y + 1.45 * k, m.position.z); // sa nuque, là où il sera tiré
  reachFor(a, p.x + ux * (RING.nape - pull), p.y, p.z + uz * (RING.nape - pull), { hand: 'L', in: Math.min(0.3, t * 0.8), hold: d - Math.min(0.3, t * 0.8), out: 0.35 });
  holdLook(a, { m, sec: d + 0.3, pri: 2 }); holdLook(m, { m: a, sec: d + 0.3, pri: 2 });
  a.userData.clS = { o: m, t: 0, d, k: RING.lean, p: 0 }; m.userData.clS = { o: a, t: 0, d, k: RING.pulled, p: pull, x: -ux, z: -uz, lg: [0, 0] }; CL.add(a); CL.add(m);
};
const env = (C) => sm(C.t / 0.3) * (1 - sm((C.t - C.d) / 0.4));
function stepClinch(m, dt) { // le temps de la saisie ; celui qu'on tire avance vers l'autre puis revient
  const u = m.userData, C = u.clS; if (!C) { CL.delete(m); return; } C.t += dt;
  const over = C.t > C.d + 0.4 || !C.o || C.o.parent === null || m.parent === null;
  if (C.lg) { if (over) { if (u.lng === C.lg) u.lng = null; } else if (!u.lng || u.lng === C.lg) { const f = C.p * env(C); C.lg[0] = C.x * f; C.lg[1] = C.z * f; u.lng = C.lg; } }
  if (over) { u.clS = null; CL.delete(m); }
}

// Chaque image (anim_sim.stepSimAnim).
export function stepRing(ctx, s, dt) {
  G.t += dt; const M = ctx.entityMeshes, scan = (G.g -= dt) <= 0; if (scan) G.g = RING.every;
  if (scan && s.combat) for (const i of s.combat.slots || []) { const m = i >= 0 ? M.get(i + 1) : null; if (!human(m)) continue; ring(s, M, i, m); ground(s, M, i, m); }
  if (scan && !s.combat) for (const m of RG) m.userData.rgS.on = 0;
  for (const m of RG) { const S = m.userData.rgS; if (!S.on || m.parent === null) continue; // les yeux de l'un à l'autre
    if ((S.gt -= dt) <= 0 && S.foes.length) { S.gi = (S.gi + 1) % S.foes.length; holdLook(m, { m: S.foes[S.gi], sec: 0.8, pri: 2 }); S.gt = span(m.userData, G.t * 4, RING.gaze[0], RING.gaze[1]) * (1 + RING.tired * Math.min(1, m.userData.tire || 0)); } }
  for (const m of GF) stepGround(m, dt);
  for (const m of CL) stepClinch(m, dt);
}

function post(R, L, u, dt, mesh) {
  const S = u.rgS; if (!S || (!S.on && S.w < 0.01)) return;
  const T = addAxes(addOf(L, 'rgT', NAMES), mesh), A = R.flow && R.flow.act, busy = A && !A.out && A.D.hit > 0, want = S.on && !busy ? 1 : 0;
  S.w += (want - S.w) * Math.min(1, dt * RING.fade); // un coup qui part garde la priorité
  if (S.w < 0.01 && !S.on) { RG.delete(mesh); return; }
  const a = clamp(wrap(S.bis - mesh.rotation.y), -RING.twist, RING.twist) * S.w; addTurn(T, 'Spine', UP, a * 0.4); addTurn(T, 'Chest', UP, a * 0.6);
}
// Avant les autres retouches (donc avant la main d'anim_touch) : les bustes penchés, et la main suit la nuque de l'autre telle qu'elle est.
function lean(L, u, mesh) {
  const C = u.clS, T = addAxes(addOf(L, 'clT', NAMES), mesh), e = env(C); addTurn(T, 'Spine', T.ax, C.k * 0.6 * e); addTurn(T, 'Chest', T.ax, C.k * 0.4 * e);
  const r = u.reach, o = C.o, nk = !C.lg && o && r === u.reachB && r.hand === 'L' ? o.getObjectByName('Neck') : null; if (!nk) return;
  const dx = o.position.x - mesh.position.x, dz = o.position.z - mesh.position.z, L2 = Math.hypot(dx, dz) || 1;
  nk.getWorldPosition(r.p); r.p.x += dx / L2 * RING.nape; r.p.z += dz / L2 * RING.nape;
}

const pre = ANIM_HOOKS.rigPre, last = ANIM_HOOKS.rigPost;
ANIM_HOOKS.rigPre = (R, L) => { addUndo(L.rgT); if (pre) pre(R, L); addUndo(L.clT); };
ANIM_HOOKS.rigPost = (R, L, u, dt, mesh) => { const on = R.flow && !u.beast && dt > 0; if (on && u.clS) lean(L, u, mesh); if (last) last(R, L, u, dt, mesh); if (on) post(R, L, u, dt, mesh); };
