// www/src/pass_fx.js — Le croisement à l'image : ce que pass_by.js a lu (épaules qui se touchent, marcheur qui bute sur quelqu'un d'arrêté)
// devient un geste. Épaules : le buste de chacun part à l'opposé du côté touché et revient (ressort d'anim_touch.joltBody), plus fort si
// l'un courait ; l'étoffe frotte (son « body », bas). Quelqu'un d'arrêté sur la route : celui qui marche lui pose la main à l'épaule
// (reachFor, la main du côté où il passe, seulement si elle est libre), l'autre cède du buste. La rotation des épaules, elle, est posée
// par anim_touch.rigPost (u.pbS.q). Appelé par render3d.js, juste après body_sep.js, sur les mêmes corps.
import { joltBody, reachFor, TOUCH } from './anim_touch.js';
import { stepBodySep } from './body_sep.js';
import { PASS, stepPassBy } from './pass_by.js';

const OUT = [], free = (u) => !u.hold && !u.tote && !u.reach && !u.fight && !u.lnP && !(u.push > 0);
export function stepPassFx(meshes, n, dt) {
  OUT.length = 0; const k = stepPassBy(meshes, n, dt, stepBodySep.caps, OUT);
  for (let q = 0; q < OUT.length; q += PASS.rec) {
    const a = meshes[OUT[q]], b = meshes[OUT[q + 1]], sa = OUT[q + 2], sb = OUT[q + 3], f = OUT[q + 4], ua = a.userData, ub = b.userData;
    if (OUT[q + 5]) { // la main à l'épaule de celui qui ne bouge pas, puis il passe
      if (!ua.rig || !free(ua)) continue; const dx = a.position.x - b.position.x, dz = a.position.z - b.position.z, d = Math.hypot(dx, dz) || 1, r = stepBodySep.caps[OUT[q + 1]].r * 0.9;
      reachFor(a, b.position.x + (dx / d) * r, b.position.y + 1.34 * (b.scale.y || 1), b.position.z + (dz / d) * r, { hand: sa > 0 ? 'L' : 'R', in: 0.24, hold: 0.3, out: 0.45, k: 0.8 });
      if (ub.rig) joltBody(b, sb * 1.2, 0.22 + 0.2 * f);
      continue;
    }
    if (ua.rig) joltBody(a, sa * 1.25, 0.16 + 0.34 * f); if (ub.rig) joltBody(b, sb * 1.25, 0.16 + 0.34 * f);
    if (TOUCH.sound && ua.lodNear !== false) TOUCH.sound('body', a, 'edge_by');
  }
  return k;
}
