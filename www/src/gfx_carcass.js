// www/src/gfx_carcass.js — Les bêtes mortes qu'on n'a pas vues tomber : le cheval d'un convoi pillé, la proie d'une nuit, la carcasse
// retrouvée en reprenant la partie. Tuée sous nos yeux, une bête reste couchée (fx_router.js) ; les autres n'étaient pas dessinées du
// tout. Une fois par demi-seconde : toute carcasse à portée se couche sur le flanc ; dépecée ou dévorée, elle disparaît.
import { MATH_CAPS } from './data_world.js';
import { playAction } from './anim3d.js';

const FL = MATH_CAPS.FLAGS, LAID = new Set();
export const CARCASS = Object.freeze({ far: 30, every: 30 }); // cases du héros, images

export function carcassTick(ctx, s, p) {
  if ((ctx.frame | 0) % CARCASS.every) return 0;
  for (const m of LAID) { const f = flags(s, (m.userData.entityId | 0) - 1); if (f & FL.CARCASS && !(f & FL.ALIVE)) continue; m.userData.keepVisible = false; LAID.delete(m); }
  let k = 0;
  for (let i = 0; i < s.npcCount; i++) {
    const f = flags(s, i); if (!(f & FL.CARCASS) || f & FL.ALIVE) continue;
    if (Math.abs(s.dv.getInt16(i * 64 + 4, true) - p.gridX) > CARCASS.far || Math.abs(s.dv.getInt16(i * 64 + 6, true) - p.gridY) > CARCASS.far) continue;
    const m = ctx.entityMeshes.get(s.dv.getUint32(i * 64, true)); if (!m || m.userData.keepVisible === true) continue;
    m.userData.keepVisible = true; LAID.add(m); playAction(m, 'die'); k++;
  }
  return k;
}
const flags = (s, i) => (i >= 0 && i < s.npcCount ? s.dv.getUint32(i * 64 + 32, true) : 0);
