// www/src/walk_fx.js — Le corps devant ce qui dépasse du sol (rendu). loco.js fait passer chacun à côté d'un rocher trop haut, poser le
// pied sur ce qui est bas et se hisser sur ce qui arrive à la poitrine (bumps.js) ; foot_plant.js pose les pieds sur la pente et sur
// les pierres. Ici : qui sait se hisser (le héros, et ceux que la grimpe a rendus agiles : climb.climbLevel) et le geste « mantle »
// (clips_climb.js) quand loco signale qu'un corps monte sur une bosse (mv.bm). Une seconde sur deux on refait la liste des proches.
import './foot_plant.js';
import './phys_rig.js'; // le corps physique, enchaîné sur foot_plant (pas posés, bassin porté, buste à ressorts)
import './ground_guard.js'; // rien du corps sous le sol (assis, couché, à genoux, mort, gestes au ras du sol), après le corps physique
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { playAction } from './anim3d.js';
import { playAt } from './audio.js';
import { climbLevel } from './climb.js';

export const WALK = Object.freeze({ agile: 25, near: 32, every: 1 }); // niveau de grimpe qui fait monter sur un rocher en marchant ; m ; s
const FL = MATH_CAPS.FLAGS, N = {};

// i se hisse-t-il sur un rocher en passant ? Le héros toujours ; un PNJ vivant, debout, assez grimpeur ; jamais une bête.
export function agileOf(s, i) {
  if (i === s.playerIdx) return true;
  const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.BEAST | FL.DEAD)) return false;
  return climbLevel(s, i, n) >= WALK.agile;
}

// Chaque image (input_move.js). Retourne le nombre de corps qui se sont hissés.
export function stepWalkFx(app, dt) {
  const s = app.state, ctx = app.ctx; if (!s || !ctx || !ctx.entityMeshes) return 0;
  const W = app.walkFx || (app.walkFx = { t: 0, near: [] });
  if ((W.t -= dt) <= 0) {
    W.t = WALK.every; W.near.length = 0;
    const pm = ctx.entityMeshes.get(s.playerIdx + 1); if (!pm) return 0;
    for (const [id, m] of ctx.seen || ctx.entityMeshes) {
      if (!m.visible || Math.hypot(m.position.x - pm.position.x, m.position.z - pm.position.z) > WALK.near) continue;
      const i = id - 1; if (i < 0 || i >= s.npcCount) continue;
      m.userData.agile = agileOf(s, i); W.near.push(m);
    }
  }
  let k = 0;
  for (const m of W.near) {
    const mv = m.userData.mv; if (!mv || !mv.bm) continue;
    mv.bm = 0; k++;
    if (m.userData.rig) playAction(m, 'mantle'); // les mains sur le dessus, un genou, debout dessus
    playAt('syn_equip_cloth', m.position.x, m.position.y + 0.6, m.position.z, 0.5);
  }
  return k;
}
