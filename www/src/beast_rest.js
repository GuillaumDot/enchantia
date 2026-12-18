// www/src/beast_rest.js — Se coucher en deux temps, se soumettre, jouer (rendu, retouche après mob_fx ; Euler, 0 allocation). Le coucher
// de beast_gait (un seul fondu pour les quatre pattes) est repris patte par patte selon beast_lie.lieStep : l'avant puis l'arrière
// chez les sabots, assis puis glissé chez les pattes ; le tronc bascule (0,28 rad au plus) et descend ; l'alerte relève d'urgence.
// Soumission (loup, chien : u.bsT secondes, devant u.bsA) : l'avant abaissé, tête basse et détournée, queue rentrée. Petits qui
// jouent (u.mood 'play', partenaire u.bpP posé par beast_groom) : révérence de jeu toutes les 3 s, la tête vers l'autre ; la mère
// (u.bpW) les suit des yeux. LOD : seulement près (u.lodNear) ; loin, la pose de beast_gait.
import './mob_fx.js'; // ses crochets d'abord : on s'y enchaîne
import { ANIM_HOOKS } from './anim_blend.js';
import { BP2, lieNew, lieStep, lieTilt, cueAt, canid } from './beast_lie.js';

const LH = [-1.35, -1.1], LK = [0.2, 1.9]; // la pose couchée de beast_gait (hanche, genou ; avant, arrière)
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), cl = (a, m) => Math.max(-m, Math.min(m, a));
const yawTo = (mesh, o) => wrap(Math.atan2(o.position.x - mesh.position.x, o.position.z - mesh.position.z) - mesh.rotation.y);
const URGENT = /^(alert|flee)$/;

function lie(R, dt, u, P, sp, H) {
  let L = R.bl; if (!L) { L = R.bl = lieNew(); L.f = L.r = R.lie > 0.5 ? 1 : 0; } // vue de près pour la première fois : là où elle en est
  if (R.dead > 0.01) { L.f = L.r = 0; L.ph = 0; return; }
  lieStep(L, u.kind, /^(rest|sleep)/.test(R.act), URGENT.test(u.mood || ''), dt);
  const df = L.f - R.lie, dr = L.r - R.lie, dm = (df + dr) / 2; if (Math.abs(df) + Math.abs(dr) < 1e-3) return;
  for (const l of P.legs) {
    const i = l.front ? 0 : 1, d = l.front ? df : dr; if (!l.hip) continue;
    l.hip.rotation.x += LH[i] * d; if (l.knee) l.knee.rotation.x += LK[i] * d; else l.hip.rotation.x += Math.abs(LK[i] * d) * 0.15;
  }
  if (sp) { sp.position.y -= dm * H * 0.62; sp.rotation.x += lieTilt(L) + dm * 0.04; }
  if (P.head) P.head.rotation.x -= dm * 0.1; if (P.tail) P.tail.rotation.x += dm * 0.3;
}

function submit(R, dt, u, P, sp, H, mesh) { // u.bsT : secondes restantes ; u.bsA : devant qui
  const S = R.bs || (R.bs = { w: 0, sd: 1 }), on = u.bsT > 0 && canid(u.kind) && R.dead < 0.01 && !URGENT.test(u.mood || '');
  if (u.bsT > 0) u.bsT -= dt;
  S.w += ((on ? 1 : 0) - S.w) * Math.min(1, dt * BP2.fade); if (S.w < 0.01) return;
  const B = BP2.sub, w = S.w; if (on && u.bsA && u.bsA.position) S.sd = yawTo(mesh, u.bsA) >= 0 ? -1 : 1; // la tête se détourne de l'autre
  if (sp) { sp.position.y -= B.y * H * w; sp.rotation.x += B.pitch * w; }
  if (P.head) { const h = P.head.rotation.x; P.head.rotation.x += (Math.min(0.9, Math.max(h, 0) + B.head) - h) * w; P.head.rotation.y += (S.sd * B.turn - P.head.rotation.y) * w; } // tête basse et détournée, même levée vers quelqu'un
  if (P.tail) P.tail.rotation.x += B.tail * w;
  for (const l of P.legs) if (l.front && l.knee) l.knee.rotation.x += 0.35 * w;
}

function play(R, dt, u, P, sp, H, mesh) {
  const S = R.bpl || (R.bpl = { w: 0, m: 0 }), on = u.mood === 'play' && R.dead < 0.01, seed = u.entityId | 0;
  S.w += ((on ? 1 : 0) - S.w) * Math.min(1, dt * 3);
  const o = u.bpW && u.bpW.parent ? u.bpW : null; S.m += ((o ? 1 : 0) - S.m) * Math.min(1, dt * 3); // la mère regarde ses petits
  if (S.m > 0.01 && o && P.head) { P.head.rotation.y += (cl(yawTo(mesh, o), BP2.play.look) - P.head.rotation.y) * S.m; P.head.rotation.x -= 0.1 * S.m; }
  if (S.w < 0.01) return;
  const B = BP2.play, bow = cueAt(seed, R.t, B.slot, B.bow, 7) * S.w, p = u.bpP && u.bpP.parent ? u.bpP : null;
  if (bow > 0) { // révérence : l'avant bas, l'arrière haut
    if (sp) { sp.rotation.x += B.pitch * bow; sp.position.y -= 0.06 * H * bow; }
    for (const l of P.legs) if (l.front && l.hip) { l.hip.rotation.x -= B.hip * bow; if (l.knee) l.knee.rotation.x += B.knee * bow; }
    if (P.tail) P.tail.rotation.x -= 0.4 * bow;
  }
  if (p && P.head) P.head.rotation.y += (cl(yawTo(mesh, p), B.look) - P.head.rotation.y) * S.w * 0.8; // les yeux sur l'autre petit
}

function rest(R, dt, mesh) {
  const u = mesh.userData, P = R.P; if (!P || !P.legs) return;
  if (u.lodNear === false) { if (R.bl) { R.bl.f = R.bl.r = R.lie > 0.5 ? 1 : 0; R.bl.ph = 0; } return; } // loin : la pose de beast_gait
  const sp = P.spine || P.root, H = R.info.hipH;
  lie(R, dt, u, P, sp, H); submit(R, dt, u, P, sp, H, mesh); play(R, dt, u, P, sp, H, mesh);
}

const last = ANIM_HOOKS.beastPost;
ANIM_HOOKS.beastPost = (R, dt, mesh) => { if (last) last(R, dt, mesh); rest(R, dt, mesh); };
