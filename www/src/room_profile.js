// www/src/room_profile.js — Ce qu'une pièce doit au rang de son bourg (pur, fixé par la graine) : grade 0 (hameau, chaumière) à 3 (demeure de
// cité). Le grade règle la hauteur sous plafond, la clarté et ce qui s'ajoute au plan de son type (room_plan.PLANS puis PLANS.more). La taille
// ne change pas : elle vient de room_fit (le modèle dessiné dehors est celui qu'on visite). Une grande salle (r.hall) a sa hauteur à elle (hall_plan.HALL_H).
import { SETTLEMENTS } from './settlement.js';
import { HALL_H } from './hall_plan.js';

const RANK = { city: 3, town: 2, village: 1 }, HIGH = { temple: 0.7, tavern: 0.2, tavern_port: 0.2, inn: 0.2, manor: 0.2, shack: -0.2, cottage: -0.1, shed: -0.2 };
const by = new Map(); for (const t of SETTLEMENTS) by.set(t.id, RANK[t.kind] | 0);

export function profileOf(r) { // { grade, h (m), light (1 = d'avant) }
  const hall = r.hall && HALL_H[r.type], g = (by.get(r.town) | 0) + (r.type === 'manor' ? 1 : /^(cottage|shack|shed|barn)$/.test(r.type) ? -2 : 0), grade = Math.max(0, Math.min(3, g));
  return { grade, h: hall || Math.max(2.5, 2.6 + grade * 0.1 + (HIGH[r.type] || 0)), light: 0.9 + grade * 0.1 };
}
