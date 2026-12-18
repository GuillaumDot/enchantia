// www/src/herd_fx.js — La fuite lisible d'une bête de harde (rendu, retouche après beast_gait ; la simulation décale les départs et
// aligne les caps : herd_run.js). Au départ, un sursaut de 0,2 s (tête haute, avant relevé, le tronc qui se soulève) ; pendant la
// course, un regard en arrière vers la menace toutes les 1,5 à 3 s ; à l'arrêt, 2 à 4 s tête haute tournée vers ce qu'elle a fui.
// Source de la menace : u.srcX / u.srcZ (life_anim). Euler seulement, bornes du rig (beast_phase), 0 allocation par image.
import { ANIM_HOOKS } from './anim_blend.js';

export const HERDFX = Object.freeze({ jolt: 0.2, up: 0.05, pitch: -0.2, head: -0.4, look: [1.5, 3], lookD: 0.6, yaw: 0.6, after: [2, 4], aYaw: 0.9, aHead: -0.3 });
const bump = (x) => (x > 0 && x < 1 ? Math.sin(x * Math.PI) : 0);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const hz = (u, k) => ((Math.imul(((u.entityId | 0) + 1) * 0x9e37 + k, 0x85ebca6b) >>> 0) % 1000) / 1000; // tirage propre à la bête et au k-ième geste

// Angle (rad) de la menace par rapport à l'avant du corps, ou 0 si inconnue.
export function srcYaw(mesh) {
  const u = mesh.userData; if (!u.srcOn || !mesh.position) return 0;
  return wrap(Math.atan2(u.srcX - mesh.position.x, u.srcZ - mesh.position.z) - mesh.rotation.y);
}

function herdFx(R, dt, mesh) {
  const u = mesh.userData, P = R.P, H = R.info.hipH, sp = P.spine || P.root, hd = P.head;
  const F = R.hf || (R.hf = { m: '', jt: 9, lt: 0, ln: 2, lw: 9, ls: 1, af: 9, ad: 0, k: 0 }), flee = u.mood === 'flee';
  if (flee && F.m !== 'flee') { F.jt = 0; F.lt = 0; F.ln = HERDFX.look[0] + hz(u, ++F.k) * (HERDFX.look[1] - HERDFX.look[0]); }
  if (!flee && F.m === 'flee' && !/^(die|death)/.test(R.act)) { F.af = 0; F.ad = HERDFX.after[0] + hz(u, ++F.k) * (HERDFX.after[1] - HERDFX.after[0]); }
  F.m = u.mood; F.jt += dt; F.af += dt;
  const j = F.jt < HERDFX.jolt ? bump(F.jt / HERDFX.jolt) : 0;
  if (j && sp) { sp.position.y += j * HERDFX.up * H; sp.rotation.x += j * HERDFX.pitch; }
  if (!hd) return;
  if (j) hd.rotation.x += j * HERDFX.head;
  if (flee) { // regard en arrière, du côté de la menace
    F.lt += dt; if (F.lt > F.ln) { F.lt = 0; F.lw = 0; F.ln = HERDFX.look[0] + hz(u, ++F.k) * (HERDFX.look[1] - HERDFX.look[0]); const a = srcYaw(mesh); F.ls = a ? Math.sign(a) : hz(u, F.k + 7) < 0.5 ? -1 : 1; }
    F.lw += dt; const w = bump(F.lw / HERDFX.lookD);
    if (w) { hd.rotation.y += F.ls * HERDFX.yaw * w; hd.rotation.x += HERDFX.aHead * 0.5 * w; }
  } else if (F.af < F.ad && u.mood !== 'chase' && u.mood !== 'stalk') { // arrêtée : tête haute vers ce qu'elle a fui
    const w = Math.min(1, F.af / 0.3, (F.ad - F.af) / 0.5), a = srcYaw(mesh) || Math.PI;
    hd.rotation.y += Math.max(-HERDFX.aYaw, Math.min(HERDFX.aYaw, a)) * w; hd.rotation.x += HERDFX.aHead * w;
    if (sp) sp.rotation.y += Math.max(-0.2, Math.min(0.2, a * 0.2)) * w; // le buste suit un peu
  }
}

const last = ANIM_HOOKS.beastPost;
ANIM_HOOKS.beastPost = (R, dt, mesh) => { if (last) last(R, dt, mesh); herdFx(R, dt, mesh); };
