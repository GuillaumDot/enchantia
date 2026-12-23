// www/src/body_reap.js — Rend la mémoire des corps qu'on ne voit plus (iPhone : la page est tuée quand elle en prend trop).
// Le corps détaillé d'un habitant (deux niveaux de détail, os, habits, mélangeur d'animations) était monté à la première approche et gardé
// jusqu'à la fin de la partie : cinq bourgs traversés, 130 corps, et ça ne redescendait jamais. Ici, loin et caché depuis un moment, il
// est défait (freeBody) puis l'habitant reprend sa silhouette légère, comme au chargement d'une partie ; il se remonte s'il revient en vue.
import { unfitRig } from './gfx_layers.js';

export const REAP = { keep: 24, after: 15, every: 0.25, most: 2, far: 1.3 }; // corps cachés gardés prêts ; secondes caché ; rythme ; défaits au plus par passe ; distance (× la portée de l'image)
const NEVER = /^(die|down|death)/, OLD = [];

// Défait un corps retiré du monde : ce qu'il a en propre (os, tenue, objets portés cuits), jamais ce que les autres partagent.
export function freeBody(m) {
  if (!m || !m.isObject3D) return null; const u = m.userData, R = u.rig; u.gone = true; // un montage encore en route se défait en arrivant (human_anim.js)
  if (R && R.flow) for (const L of R.lods) if (L) { unfitRig(L.root); L.mixer.stopAllAction(); L.mixer.uncacheRoot(L.root); }
  m.traverse((o) => { if (o.skeleton) o.skeleton.dispose(); else if (o.name === 'Carry' && o.geometry) o.geometry.dispose(); });
  m.removeFromParent(); return m;
}

const busy = (s, i, u, cb) => u.keepVisible || u.ghost || u.fight || u.duo || u.seat || u.tote || NEVER.test(u.anim || '') || i === s.playerIdx || (s.ext[i] && s.ext[i].follow) || (cb && cb.slots.includes(i));

// Par image : app.buildMeshes refait la silhouette de qui manque. Rend le nombre de corps défaits.
export function stepReap(app, dt) {
  const ctx = app.ctx, s = app.state, S = ctx.reap || (ctx.reap = { t: 0, n: 0 }); if ((S.t += dt) < REAP.every) return 0;
  const step = S.t, r2 = (ctx.cull2 || 2304) * REAP.far * REAP.far, fx = ctx.focus.x, fz = ctx.focus.z; S.t = 0; OLD.length = 0; let hid = 0;
  for (const [id, m] of ctx.entityMeshes) {
    const u = m.userData; if (!u.rig || !u.rig.flow) continue;
    if (m.visible) { u.hidT = 0; continue; }
    hid++; u.hidT = (u.hidT || 0) + step; const dx = m.position.x - fx, dz = m.position.z - fz;
    if (u.hidT > REAP.after && dx * dx + dz * dz > r2 && m.parent === ctx.scene && !busy(s, id - 1, u, s.combat)) OLD.push(id);
  }
  if (hid <= REAP.keep || !OLD.length) return 0;
  OLD.sort((a, b) => ctx.entityMeshes.get(b).userData.hidT - ctx.entityMeshes.get(a).userData.hidT); // les plus longtemps cachés d'abord
  const n = Math.min(REAP.most, OLD.length, hid - REAP.keep);
  for (let k = 0; k < n; k++) { const m = ctx.entityMeshes.get(OLD[k]); ctx.entityMeshes.delete(OLD[k]); freeBody(m); }
  app.buildMeshes(); S.n += n; return n;
}
