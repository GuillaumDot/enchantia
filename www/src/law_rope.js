// www/src/law_rope.js — La mise à mort se fait sur la place, jamais en cachette (pur, 0 DOM/Three/aléa). Quand aucun juge ne peut tenir procès (pas de
// seigneur, agenda plein, lieu-dit sans place), le condamné est mené au bourg le plus proche qui a une place, et la garde l'y pend à huit heures,
// devant tout le monde, avec tout ce qui peut encore arriver au pied de la potence (trial_rope.js : la grâce, la corde coupée). La corde sans
// cérémonie (theft_law.hang) ne reste que pour un monde sans place du tout. seatOf : le bourg qui juge, ou qui pend, pour le lieu tn.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { placeById } from './repute.js';
import { TOWNS_LAW, lordOf } from './laws.js';
import { npcSentence } from './law_npc.js';
import { hang } from './theft_law.js';
import { mootAt } from './moot_spot.js';
import { bookMoot, mtOf, personOfIdx, MOOT } from './moot.js';
import { CRIMES } from './trial_end.js';

const FL = MATH_CAPS.FLAGS, N = {};
export const GALLOWS = Object.freeze({ hold: 30, doomed: 5 }); // jours de cellule en attendant ; gravité de qui a fui la corde : plus de procès pour lui

// Le bourg où l'on répond d'un méfait commis en tn : lui-même, sinon le plus proche. judge : il y faut aussi un seigneur (qui ne soit pas le héros).
export function seatOf(s, tn, judge = false) {
  const ok = (id) => { if (!mootAt(id)) return false; if (!judge) return true; const l = lordOf(s, id); return l.idx >= 0 && l.idx !== s.playerIdx; };
  if (!s.w || !(tn >= 0)) return -1; if (ok(tn)) return tn; const t = placeById(tn); if (!t) return -1;
  const d = (o) => Math.hypot(o.x - t.x, o.y - t.y); let b = -1, bd = 1e9; for (const o of TOWNS_LAW) if (d(o) < bd && ok(o.id)) { bd = d(o); b = o.id; } return b;
}

// i sera pendu demain matin sur la place (crime key, commis en tn). Rend l'affaire, ou null (aucune place, aucune cellule, agenda plein).
export function gallows(s, i, tn, key = 'blood', o = {}) {
  const e = s.ext[i], n = getNpc(s, i, N), t = seatOf(s, tn); if (!e || t < 0 || i === s.playerIdx || !(n.bitFlags & FL.ALIVE)) return null;
  const a = personOfIdx(s, i), was = mtOf(s).L.find((q) => q.a && q.a[0] === a[0] && q.a[1] === a[1] && !q.off); if (was) return was; // déjà promis à un juge, ou à la corde
  if (!npcSentence.jail(s, i, t, GALLOWS.hold)) return null; e.cv = s.day;
  const it = bookMoot(s, { t, k: 'rope', d: s.day + 1, m: MOOT.rope, a, c: Math.max(0, CRIMES.indexOf(key)), l: 4, ...(o.victim >= 0 ? { b: personOfIdx(s, o.victim) } : {}) });
  if (!it) { e.rope = 1; e.jl = s.day + 2; return null; } // trop d'affaires en cours : il attend, on réessaie à l'aube (law_npc.stepLawNpcDay)
  delete e.rope; bookMoot.tell(s, it, 'judged', { idx: i, by: -1, pen: 'rope', law: key }); return it;
}

export function installRope() { hang.square = (s, i, tn, key, victim) => !!gallows(s, i, tn, key, { victim }) || !!(s.ext[i] || {}).rope; }
