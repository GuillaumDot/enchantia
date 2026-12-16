// www/src/rite_ready.js — Un sort préparé (pur, 0 DOM/Three/aléa). Hors combat, on peut tracer son cercle d'avance là où l'on se
// tient, avec les mêmes matières que le Cercle (circle.js) : elles sont prises tout de suite. Le cercle attend, tracé au sol, que son
// auteur le libère : au combat, s'il n'a pas quitté son cercle, il le déclenche pour 1 PA au lieu de 3 (même puissance, même
// contrecoup). Il s'efface au bout de 3 heures de jeu, ou dès que son auteur s'en éloigne ou tombe (matières perdues).
// Un cercle qui attend se voit : à la ville, au temple, chez quelqu'un, on s'en inquiète (unease.js lit riteReady).
// État transitoire s.rite = { idx: [élément, tick de fin, x, y] }, jamais sauvegardé. Événements 'rite_ready', 'rite_fade'.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { CIRCLES, RITE, ritePlan, castCircle } from './circle.js';

const FL = MATH_CAPS.FLAGS, N = {};
export const READY = Object.freeze({ last: 1800, ap: 1, reach: 1 }); // 3 h de jeu ; libéré pour 1 PA ; il faut se tenir à 1 case au plus du centre
const cheb = (n, r) => Math.max(Math.abs(n.gridX - r[2]), Math.abs(n.gridY - r[3]));
const inv = (s, i) => (s.ext[i] || (s.ext[i] = { inv: {} })).inv || (s.ext[i].inv = {});

// Le cercle qui attend le signal de i : [élément, fin, x, y] ou null.
export function riteReady(s, i) { const r = s.rite && s.rite[i]; return r && r[1] > s.tick ? r : null; }

// Tracer d'avance le cercle `elem` là où se tient i. { ok, why, text }
export function readyRite(s, i, elem) {
  const c = CIRCLES[elem]; if (!c) return { ok: false, why: 'unknown', text: 'Aucun cercle de ce nom.' };
  if (s.combat) return { ok: false, why: 'fight', text: 'Pas au milieu des coups : un cercle d\'avance se trace au calme.' };
  if (riteReady(s, i)) return { ok: false, why: 'ready', text: 'Un cercle attend déjà ton signal.' };
  const p = ritePlan(s, i, elem); if (!p.ok) return { ok: false, why: p.why, text: p.why === 'level' ? `Il te faut Cercle ${p.lvl}.` : 'Il te manque de quoi tracer.' };
  const I = inv(s, i), n = getNpc(s, i, N); for (const k in c.need) I[k] -= c.need[k];
  (s.rite || (s.rite = {}))[i] = [elem, s.tick + READY.last, n.gridX, n.gridY];
  s.events.push({ t: 'rite_ready', idx: i, elem, x: n.gridX, y: n.gridY, tick: s.tick });
  return { ok: true, why: '', text: `${c.fr} tracé à tes pieds : il attend ton signal. Reste dedans, il ne coûtera qu'${READY.ap} PA.` };
}

// Au combat : libérer le cercle préparé (1 PA). On rend un instant les matières et les PA que castCircle reprend, puis on trace.
export function releaseRite(s, i) {
  const r = riteReady(s, i), cb = s.combat; if (!r || !cb) return { ok: false, why: r ? 'calm' : 'none', text: r ? 'Ton cercle attend le combat.' : 'Aucun cercle préparé.' };
  const n = getNpc(s, i, N); if (cheb(n, r) > READY.reach) return { ok: false, why: 'far', text: 'Tu n\'es plus dans ton cercle.' };
  const slot = Array.prototype.indexOf.call(cb.slots, i); if (slot < 0 || cb.slots[cb.turn] !== i || cb.ap[slot] < READY.ap) return { ok: false, why: 'ap', text: 'Pas maintenant.' };
  const c = CIRCLES[r[0]], I = inv(s, i), add = RITE.ap - READY.ap;
  for (const k in c.need) I[k] = (I[k] | 0) + c.need[k];
  cb.ap[slot] += add;
  const out = castCircle(s, i, r[0]);
  if (!out.ok) { for (const k in c.need) I[k] -= c.need[k]; cb.ap[slot] -= add; return out; }
  delete s.rite[i];
  return out;
}

// Une fois par seconde : le cercle s'efface à son heure, si son auteur meurt ou s'en éloigne hors combat.
export function stepRites(s) {
  const R = s.rite; if (!R || s.tick % 10) return 0;
  let k = 0;
  for (const key in R) {
    const i = +key, r = R[key], n = getNpc(s, i, N);
    const gone = r[1] <= s.tick || !(n.bitFlags & FL.ALIVE) || (!s.combat && cheb(n, r) > RITE.radius);
    if (!gone) { k++; continue; }
    delete R[key]; s.events.push({ t: 'rite_fade', idx: i, elem: r[0], x: r[2], y: r[3], tick: s.tick });
  }
  return k;
}
