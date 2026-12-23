// www/src/combo_ai.js — Le coup que choisit un combattant IA (pur, 0 aléa) : il suit son enchaînement (combo.comboNext) comme le
// héros suit le sien : la zone du coup (tête, buste, jambes), le membre (pied, genou, coude, pommeau, bouclier). Le novice frappe au
// plus large (le buste) ; dès manieur il vise la tête ou les jambes quand l'enchaînement le demande, si ses chances restent
// raisonnables (COMBO.aim) ; sinon il frappe au buste. Un coup de membre trop cher (PA) ou hors d'atteinte : l'arme à la place.
import { hash2D } from './state.js';
import { previewAction } from './combat.js';
import { comboNext, COMBO } from './combo.js'; import { woundNeed } from './combat_body.js';

const C = {}, W = {}, PART = { h: 1, t: 0 }, LIMB = 0.8; // LIMB : un coup de membre qui rend moins que cette part de l'arme (par PA) ne se tente pas
const yieldOf = (p) => (p.min + p.max) * p.hit / Math.max(1, p.ap);
export function comboAct(s, a, t) {
  const c = comboNext(s, a, t, C), legs = 4 + (hash2D(a, t + (s.tick >>> 4)) & 1);
  const act = { kind: 'attack', targetIdx: t, part: c.zone === 'l' ? legs : PART[c.zone] | 0 };
  if (c.limb) act.limb = c.limb; else if (c.rank < 2) act.part = 0; // le novice frappe au plus large
  if (act.part) { // trop risqué, ou un coup qui ne sonnerait ni ne briserait rien : au buste
    const pv = previewAction(s, a, act), w = woundNeed(s, a, t, act.part, W), need = act.part === 1 ? w.daze : w.bone || w.cut;
    if (!pv.ok || pv.hit < COMBO.aim || (!act.limb && !(need > 0 && (pv.min + pv.max) / 2 >= need))) act.part = 0;
  }
  if (act.limb) { // pied trop cher, hors d'atteinte ou perdu contre l'armure : l'arme
    const l = previewAction(s, a, act), w = previewAction(s, a, { kind: 'attack', targetIdx: t, part: 0 });
    if (!l.ok || (w.ok && yieldOf(l) < yieldOf(w) * LIMB)) { delete act.limb; act.part = 0; }
  }
  return act;
}
