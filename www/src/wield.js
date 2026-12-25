// www/src/wield.js — Arme en main ou rangée (pur, 0 DOM/Three/aléa). Même règle pour le héros et pour chaque habitant : on dégaine
// quand on le veut (bouton du héros, PNJ qui répond à une lame tirée devant lui), au combat (et le héros garde ensuite sa lame en main
// tant qu'il ne la rengaine pas), la recrue suit son chef, le garde de faction tient sa lance et son bouclier, le brigand qui va
// attaquer tire son arme (alerte de threat.js). Hors combat et hors service, une arme en main se voit et se remarque (unease.js).
// État transitoire s.wld = { d: { idx: [1, raison, tick de fin (0 = tant qu'il veut)] } }, jamais sauvegardé : au chargement tout est rangé.
// Événement 'wield' { idx, on, at, w, why } quand l'arme passe de la main au fourreau ou l'inverse par un choix (le rendu joue le geste).
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { armInfo, shieldInfo } from './carry.js';

const FL = MATH_CAPS.FLAGS, N = {}, O = {};
export const WIELD = Object.freeze({ answer: 300, mateR: 12 }); // une lame tirée en réponse reste en main 30 min de jeu ; la recrue suit son chef à 12 cases
export const WHY_FR = Object.freeze({ own: 'lame au clair', fight: 'au combat', mate: 'suit son chef', duty: 'de faction', threat: 'va frapper', answer: 'répond à une lame', train: 's\'exerce' });
const W = (s) => s.wld || (s.wld = { d: {} });
const DUTY = /^(watch|patrol|drill)$/; // à l'exercice aussi, l'arme est en main (drill.js)

// Clé de l'arme que i peut tirer ('' : poings nus, enfant, bête).
export function bladeOf(s, i) {
  const e = s.ext && s.ext[i], g = e && e.gear; if (!g) return '';
  return armInfo(g.weapon) ? g.weapon : '';
}
const shieldOf = (s, i) => { const g = s.ext && s.ext[i] && s.ext[i].gear; return g && shieldInfo(g.off) ? g.off : ''; };

// Garde de faction : classe garde, habitant d'un bourg, à son poste ou en ronde (routine npc_routine, quart du guet).
export function onDuty(s, i, n = getNpc(s, i, O)) {
  const e = (s.ext && s.ext[i]) || {}, r = s.rt && s.rt[i];
  return n.faction === 1 && !(n.bitFlags & FL.HOSTILE) && ((e.cls ?? n.primaryDisc) & 7) === 0 && !!r && DUTY.test(r.act || '');
}

// Pourquoi i a l'arme en main ('' = rangée) : fight, own, answer, mate, threat, duty. Un bouclier seul se met au bras comme une arme.
export function wieldWhy(s, i) {
  const n = getNpc(s, i, N), f = n.bitFlags;
  if (!(f & FL.ALIVE) || f & (FL.BEAST | FL.ASLEEP | FL.PRISON) || (n.ageLife & 7) < 2 || !(bladeOf(s, i) || shieldOf(s, i))) return '';
  if (f & FL.COMBAT && s.combat) return 'fight';
  const d = W(s).d[i]; if (d && (!d[2] || d[2] > s.tick)) return d[1] || 'own';
  const e = s.ext[i] || {};
  if (e.follow && s.playerIdx >= 0 && s.playerIdx !== i) { const p = getNpc(s, s.playerIdx, O); if (Math.max(Math.abs(p.gridX - n.gridX), Math.abs(p.gridY - n.gridY)) <= WIELD.mateR && (W(s).d[s.playerIdx] || (p.bitFlags & FL.COMBAT && s.combat))) return 'mate'; }
  const th = s.th && s.th[i]; if (th && th.st >= 2 && f & FL.HOSTILE) return 'threat';
  if (onDuty(s, i, n)) return 'duty';
  return '';
}
// L'arme est-elle en main ? En pleine paroi les mains sont sur les prises : elle attend au fourreau, et revient en haut ou au sol.
const onWall = (s, i) => { const c = s.up && s.up.on && s.up.on[i]; return !!c && c.ph !== 'fly' && !(c.ph === 'top' && c.hold); };
export const wieldOf = (s, i) => (wieldWhy(s, i) && !onWall(s, i) ? 1 : 0);

// Une lame tirée qui se remarque : hors combat, hors service (le garde à son poste, la recrue derrière son chef n'inquiètent personne).
export function brandishing(s, i) { const w = wieldWhy(s, i); return w === 'own' || w === 'answer' || w === 'threat'; }

function tell(s, i, before, why) {
  const after = wieldWhy(s, i); if (!before === !after) return false;
  const A = armInfo(bladeOf(s, i)); s.events.push({ t: 'wield', idx: i, on: after ? 1 : 0, at: A ? A.at : shieldOf(s, i) ? 'shield' : '', w: A ? A.base : '', why: after || why, tick: s.tick });
  return true;
}

// Tirer (on = 1) ou rengainer (on = 0) par choix. why : 'own' (le héros, un habitant) ou 'answer' (en réponse, ticks : durée).
// Rend true si l'arme a changé de place. Au combat la lame reste en main quoi qu'on veuille.
export function setWield(s, i, on, why = 'own', ticks = 0) {
  if (on && !bladeOf(s, i) && !shieldOf(s, i)) return false;
  const before = wieldWhy(s, i), D = W(s).d; if (before === 'fight') return false; // au combat, la lame reste où elle est
  if (on) D[i] = [1, why, ticks ? s.tick + ticks : 0]; else delete D[i];
  return tell(s, i, before, why);
}
export function toggleWield(s, i) { return setWield(s, i, wieldOf(s, i) ? 0 : 1, 'own'); }

// Chaque pas : le héros qui entre en combat garde ensuite sa lame en main (il la rengaine lui-même) ; les lames tirées en réponse
// retournent au fourreau à leur heure ; une arme déséquipée sort de la liste.
export function stepWield(s) {
  const D = W(s).d, p = s.playerIdx;
  if (s.combat && p >= 0 && !D[p] && getNpc(s, p, N).bitFlags & FL.COMBAT && bladeOf(s, p)) D[p] = [1, 'own', 0]; // le geste « draw » du début de combat est joué par anim_live
  for (const k in D) {
    const i = +k, d = D[k];
    if (!(d[2] && d[2] <= s.tick) && (bladeOf(s, i) || shieldOf(s, i))) continue;
    const before = d[1]; delete D[k];
    if (!(getNpc(s, i, N).bitFlags & FL.COMBAT && s.combat)) tell(s, i, before, before);
  }
}
