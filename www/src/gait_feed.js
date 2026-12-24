// www/src/gait_feed.js — Donne à chaque corps visible sa démarche (gait.js) : son poids, celui de son armure et de son sac, son âge,
// sa blessure. Refait toutes les 1,5 s pour les êtres proches (npc_life L.near), le héros et ses compagnons ; loco.js et human_pose.js
// la lisent (u.gait) ; le profil du corps u.bodyK (body_k.js) et la foulée raccourcie u.strideMul (anim_flow.js) sont refaits au même pas. Un être sans démarche calculée marche comme un homme moyen sans charge.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { bodyKg } from './heft.js';
import { gaitOf } from './gait.js';
import { beastGait } from './beast_step.js';
import { bodyKOf } from './body_k.js';
import './gait_mods.js'; // la marche qui montre la charge, la boiterie, la fatigue (lit u.bodyK)

const FL = MATH_CAPS.FLAGS, N = {}, EVERY = 1.5;

function feed(s, i, m) { // une démarche, refaite sur place (objet gardé par le mesh)
  const u = m.userData; if (!u.rig) return; const n = getNpc(s, i, N), e = s.ext[i]; if (u.beast) { u.gait = beastGait(bodyKg(n, e), u.gait || {}); return; } // une bête : l'élan et le virage de sa masse
  const L = u.look || {}, hurt = (n.injuryFlags & 12) || n.hp < n.maxHp * 0.35 ? 1 : 0;
  u.gait = gaitOf(bodyKg(n, e), (n.carryGrams | 0) / 1000, Math.min(3, L.armor | 0), L.old | 0, hurt, (n.entityId | 0) * 2654435761, !!(n.bitFlags & FL.PLAYER), u.gait || {});
  const K = u.bodyK = bodyKOf(n, e, u.bodyK || {}); u.strideMul = 1 - 0.25 * Math.max(0, K.load - 0.2) / 0.8 * (L.age === 1 ? 1.4 : 1); // profil du corps (gait_mods.js) ; chargé : pas plus courts, aussi au LOD1 (anim_flow)
}

// Chaque image (anim_sim.stepSimAnim) : un tour toutes les 1,5 s, réparti sur ce qui est à l'écran.
export function stepGait(ctx, s, A, dt) {
  if ((A.gtT = (A.gtT || 0) - dt) > 0) return; A.gtT = EVERY;
  const L = ctx.npcLife, M = ctx.entityMeshes, hero = M.get(s.playerIdx + 1);
  if (hero) feed(s, s.playerIdx, hero);
  if (L && L.near) for (const it of L.near) if (it.mesh && it.i >= 0) feed(s, it.i, it.mesh);
  for (let k = 0; k < s.ext.length; k++) { const e = s.ext[k]; if (e && e.follow && !e.tamed) { const m = M.get(k + 1); if (m && m.visible) feed(s, k, m); } }
}
