// www/src/combo_ai.js — Le coup que choisit un combattant IA (pur, 0 aléa) : il suit son enchaînement (combo.comboNext) comme le
// héros suit le sien : la zone du coup (tête, buste, jambes), le membre (pied, genou, coude, pommeau, bouclier). Le novice frappe au
// plus large (le buste) ; dès manieur il vise la tête ou les jambes quand l'enchaînement le demande, si ses chances restent
// raisonnables (COMBO.aim) ; sinon il frappe au buste. Un coup de membre trop cher (PA) ou hors d'atteinte : l'arme à la place.
import { hash2D } from './state.js';
import { previewAction } from './combat.js';
import { comboNext, COMBO } from './combo.js';

const C = {}, PART = { h: 1, t: 0 };
export function comboAct(s, a, t) {
  const c = comboNext(s, a, t, C), legs = 4 + (hash2D(a, t + (s.tick >>> 4)) & 1);
  const act = { kind: 'attack', targetIdx: t, part: c.zone === 'l' ? legs : PART[c.zone] | 0 };
  if (c.limb) act.limb = c.limb; else if (c.rank < 2) act.part = 0; // le novice frappe au plus large
  if (act.part) { const pv = previewAction(s, a, act); if (!pv.ok || pv.hit < COMBO.aim) act.part = 0; } // trop risqué : au buste
  if (act.limb && !previewAction(s, a, act).ok) { delete act.limb; act.part = 0; } // pied trop cher ou hors d'atteinte : l'arme
  return act;
}
