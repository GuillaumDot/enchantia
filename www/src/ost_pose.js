// www/src/ost_pose.js — Ce qu'un homme d'ost a l'air de faire quand il ne marche pas (pur) : un clip d'attente selon la phase, l'heure et sa place. null : rien de spécial.
import { getNpc } from './state.js';
import { MATH_CAPS } from './data_world.js';
import { PH, ostOf, nowMin } from './ost.js';
import { fileOf, wtO, campAt } from './ost_march.js';
import { captMe } from './war_captives.js';
import { SIEGE, ramAt } from './siege.js';

const FL = MATH_CAPS.FLAGS, N = {};
// Le rang de l'homme i dans sa colonne (le chef est 0), relu une fois par minute.
export function rankOf(s, o, i) { const M = wtO(s).file || (wtO(s).file = new Map()), t = nowMin(s); let r = M.get(o.id); if (!r || r.t !== t) M.set(o.id, r = { t, L: fileOf(s, o) }); return r.L.indexOf(i); }
const IDLE = ['sit_ground', 'talk', 'arms_crossed', 'sit_ground', 'idle', 'hands_hips'], HALL = ['idle', 'arms_crossed', 'guard', 'talk'];
export function ostPose(s, i) {
  const e = s.ext[i]; if (!e || !s.w || !s.w.ost) return null; if (e.ost === undefined) return captMe(s, i) && !(s.rt && s.rt[i]) ? 'bound' : null; const o = ostOf(s, i); if (!o || getNpc(s, i, N).bitFlags & (FL.ASLEEP | FL.COMBAT)) return null;
  const m = rankOf(s, o, i), h = (s.minute / 60) | 0, night = h >= 20 || h < 6; if (o.bt) return 'guard_blade'; if (o.ph === PH.muster) return HALL[m & 3]; if (o.ph === PH.hold || o.ph === PH.wall) return night && m % 3 === 0 ? 'hold_lantern' : 'guard';
  if (o.ph === PH.camp && o.as) return m < SIEGE.ranks && o.e >= 1 ? 'push_heavy' : 'guard_shield_hi'; if (o.ph === PH.camp && !night) { if (ramAt(o) && o.e < 1 && m > 0 && m <= 3) return 'chop'; if (m === 4 || m === 5) return 'guard'; return IDLE[(m + ((s.minute / 40) | 0)) % IDLE.length]; }
  return campAt(s, o) ? (m % 4 === (h & 3) ? 'hold_lantern' : 'sit_ground') : null;
}
// Au camp, sur le mur, en garnison, on ne garde pas sa hotte au dos : on se bat les épaules libres. En route, chacun porte la sienne.
export const laid = (s, i, e) => { if (e.ost === undefined || !s.w || !s.w.ost) return false; const o = ostOf(s, i); return !!o && (o.ph === PH.camp || o.ph === PH.wall || o.ph === PH.hold); };
// Le geste d'un fait d'armes (gest_events.js) : le chef sonne du cor, lève la lame, les hommes crient, jurent ou exultent.
export function ostGest(s, e, G) {
  const o = s.w && s.w.ost ? s.w.ost.L.find((q) => q.t === e.town && q.to === e.to) : null, c = o && o.c >= 0 ? o.c : -1, all = (clip, r = 9, late = 0) => ({ at: [e.x, e.y, r], c: clip, o: null, f: -1, fc: [e.x, e.y], cd: 6, late });
  switch (e.k) {
    case 'depart': case 'siege': return c >= 0 ? [G(c, 'blow_horn', null, -1, { cd: 6 })] : [];
    case 'storm': case 'betrayed': return c >= 0 ? [G(c, 'raise_blade', null, -1, { cd: 6 }), all('war_cry', 9, 0.8)] : [];
    case 'battle': case 'breach': return [all('war_cry')]; case 'sortie': return [all('startle')]; case 'won': return e.x === undefined ? [] : [all('cheer', 8, 0.6)]; case 'lift': return c >= 0 ? [G(c, 'shrug', null, -1, { cd: 6 })] : [];
    default: return [];
  }
}
