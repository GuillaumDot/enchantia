// www/src/foot_bumps.js — Les objets des bourgs dans le registre des bosses (pur : ni rendu, ni page, ni aléa). Un banc, une caisse,
// un étal, une charrette n'ont plus la case entière pour eux (town_solid.js, foot.js) : on passe à côté d'eux dans la case. Pour que
// le corps ne les traverse pas, chacun inscrit ses pleins mesurés sur son modèle (foot.footRects : quelques rectangles) comme boîtes
// dures de bumps.js, que loco.js contourne et où personne ne se tient debout en marchant. gfx_town les pose avec le bourg et les ôte
// avec lui ; gfx_heft les déplace avec l'objet poussé ou posé, et les retire tant qu'il est dans des bras.
import { footOf, footRects } from './foot.js';
import { bumpAdd } from './bumps.js';


// Inscrit dans B (registre g) les boîtes de l'objet k posé au point monde (wx, wz), tourné de rot (rotation.y), étiré sx, sz ;
// id : l'objet déplaçable (movables.js) ou -1 ; tw : son bourg (bumpReset.town). Retourne le nombre de boîtes.
export function footBumps(B, k, wx, wz, rot = 0, sx = 1, sz = sx, id = -1, tw = -1) {
  const f = B && footOf(k); if (!f) return 0;
  const R = footRects(k), c = Math.cos(rot), s = Math.sin(rot); let n = 0;
  for (let i = 0; i < R.length; i += 4) {
    const mx = (R[i] + R[i + 1]) / 2 * sx, mz = (R[i + 2] + R[i + 3]) / 2 * sz; // centre du rectangle, repère du modèle
    const e = bumpAdd(B, 'g', wx + mx * c + mz * s, wz - mx * s + mz * c, rot, (R[i + 3] - R[i + 2]) / 2 * sz, (R[i + 1] - R[i]) / 2 * sx, f.top, 'box', id); // le long du cap : l'axe z du modèle
    if (e) { e.tw = tw; n++; }
  }
  return n;
}
