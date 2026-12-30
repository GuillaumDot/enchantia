// www/src/sf_read.js — Le Souffle, 3 : lire les corps (pur, 0 DOM/Three ; hachage, jamais d'aléa : relire ne change pas ce qu'on voit).
// Chaque intention se trahit : une épaule qui recule, un regard qui file, des pattes qui se ramassent (TELL). Le corps ne ment pas, le
// héros le comprend plus ou moins : ses rangs, ses souffles passés face à cet adversaire, la nuit, la pluie, la distance, la fatigue.
//   niveau 0 : on voit le corps, sans savoir ; 1 : il attaque, il se garde, il bouge ; 2 : le geste exact ; 3 : le geste, sa cible, et la ruse.
// Une feinte se lit comme un vrai coup, sauf au niveau 3. Même règle pour les PNJ qui lisent le héros (clarity sert à sf_mind.js).
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { MOVES, ATT, DEF, BEAST_FR } from './sf_moves.js';
import { discLevel, D } from './disciplines.js';
import { rankOf } from './knack.js';
import { elanOf } from './sf_mods.js';
import { mistAt } from './strait.js';
import { SPELLS } from './spells.js';

const FL = MATH_CAPS.FLAGS, A0 = {}, B0 = {};
export const SIGHT = Object.freeze({ base: 36, rank: 9, lvl: 0.45, traque: 0.25, seen: 7, seenMax: 28, night: 16, mist: 14, far: 3, tired: 10, elan: 3, sly: 0.35, wait: 14, spread: 26, at: [30, 52, 82] });
const clamp = (lo, hi, v) => (v < lo ? lo : v > hi ? hi : v);

// Clarté (0-100) avec laquelle me lit t.
export function clarity(s, me, t) {
  const a = getNpc(s, me, A0), b = getNpc(s, t, B0), cb = s.combat, beast = b.bitFlags & FL.BEAST;
  let v = SIGHT.base + (a.bitFlags & FL.BEAST ? 12 : rankOf(s, me) * SIGHT.rank + discLevel(s, me, D.MELEE) * SIGHT.lvl + discLevel(s, me, D.TRAQUE) * SIGHT.traque * (beast ? 2 : 1));
  v += Math.min(SIGHT.seenMax, ((cb && cb.sn && cb.sn[me + '>' + t]) | 0) * SIGHT.seen); // on s'habitue à un adversaire
  v -= (beast ? (b.level | 0) : discLevel(s, t, D.MELEE)) * SIGHT.sly;
  if (s.minute < 330 || s.minute >= 1260) v -= SIGHT.night;
  const wx = s.weather | 0; if (wx === 1 || mistAt(s.grid.seed, a.gridX, a.gridY) > 0.5) v -= SIGHT.mist; else if (wx === 2 || wx === 3) v -= SIGHT.mist * 0.5; // brouillard, pluie
  v -= Math.max(0, Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY)) - 2) * SIGHT.far;
  if (a.fatigue > 150) v -= SIGHT.tired; if ((a.intox | 0) > 80) v -= SIGHT.tired; if (a.hp < a.maxHp * 0.3) v -= SIGHT.tired * 0.5;
  v += elanOf(s, me) * SIGHT.elan + ((cb && cb.calm && cb.calm[me] === cb.round) ? SIGHT.wait : 0); // il a repris haleine : il voit mieux
  return clamp(0, 100, Math.round(v + (clarity.more ? clarity.more(s, me, t) : 0)));
}
clarity.more = null; // f(s, me, t) -> bonus (un ennemi déjà rencontré, une bête connue : sf_world.js)

const FAM = { att: 'Il attaque', def: 'Il se garde', pas: 'Il bouge', voix: 'Il ouvre la bouche', soin: 'Il s\'occupe d\'une plaie', rien: 'Il attend' };
// Ce que me comprend du geste act (celui de t ce souffle) : { lvl, k (le geste cru, faux si on est trompé), fam, fr, tell, on, false }.
export function readOf(s, me, t, act) {
  const beast = !!(getNpc(s, t, B0).bitFlags & FL.BEAST), c = clarity(s, me, t), h = (hash2D(t * 7 + me, (s.combat ? s.combat.round : 0) * 131, s.seed) >>> 0) % (SIGHT.spread + 1);
  const v = c + h - (SIGHT.spread >> 1), lvl = v >= SIGHT.at[2] ? 3 : v >= SIGHT.at[1] ? 2 : v >= SIGHT.at[0] ? 1 : 0, lie = act.k === 'feint' && lvl < 3, k = lie ? act.as || 'strike' : act.k, m = MOVES[k];
  return { lvl, c, k, fam: m.fam === 'ruse' ? 'att' : m.fam, lie, on: lvl >= 3 || act.t === me ? act.t : -1, sp: k === 'cast' && lvl >= 2 ? act.sp : '', fr: lvl >= 2 ? (beast ? BEAST_FR[k] : k === 'cast' && SPELLS[act.sp] ? SPELLS[act.sp].fr : m.fr) : lvl === 1 ? FAM[m.fam === 'ruse' ? 'att' : m.fam] : '?', tell: tellOf(s, t, act, lvl) };
}

// Le langage du corps : une phrase par geste, trois au plus par geste pour ne pas se répéter.
const TELL = Object.freeze({
  quick: ['Son poids passe sur la pointe des pieds.', 'Ses doigts se resserrent, l\'épaule reste basse.', 'Il inspire court.'],
  strike: ['Son épaule recule d\'un pouce.', 'Son arme s\'écarte, son regard se pose sur vous.', 'Il arme son bras.'],
  heavy: ['Ses appuis s\'enfoncent, ses deux mains montent.', 'Il se ramasse, tout son dos tire en arrière.', 'Son souffle gronde, l\'arme part loin derrière.'],
  final: ['Il se redresse, sûr de lui.', 'Il ne regarde plus que votre gorge.'],
  feint: ['Son épaule recule, mais ses pieds ne suivent pas.', 'Son regard ne va pas où va son arme.'],
  shove: ['Il baisse le front, épaule en avant.', 'Ses mains s\'ouvrent.'],
  guard: ['Ses coudes se referment.', 'Son menton rentre, sa garde monte.', 'Il cale son pied arrière.'],
  dodge: ['Ses talons quittent le sol.', 'Son buste flotte, prêt à partir de côté.'],
  shoot: ['Son œil se ferme à demi.', 'Son coude monte à hauteur d\'oreille.'],
  cast: ['Ses doigts tracent quelque chose, l\'air tremble.', 'Une lueur lui monte le long des bras.'],
  talk: ['Ses bras s\'écartent, il va parler.', 'Il cherche votre regard.'],
  care: ['Sa main cherche une plaie.', 'Il fouille à sa ceinture.'],
  move: ['Il mesure la distance.', 'Il cherche un passage des yeux.'],
  flee: ['Il regarde derrière vous.', 'Son corps est déjà tourné vers l\'ailleurs.'],
  wait: ['Il reprend haleine.', 'Il vous observe, immobile.']
});
const WILD = Object.freeze({
  quick: ['Ses babines se retroussent.', 'Sa tête part en avant par à-coups.'], strike: ['Ses oreilles se couchent.', 'Il baisse l\'encolure.'],
  heavy: ['Il s\'aplatit, les pattes ramassées.', 'Il gratte le sol, la tête basse.'], feint: ['Il avance, mais son arrière-train reste en retrait.', 'Il gronde sans se ramasser.'],
  shove: ['Il se dresse de tout son poids.'], dodge: ['Il décrit un arc sans vous quitter des yeux.', 'Ses pattes croisent, il tourne.'], guard: ['Il fait le gros dos.'], talk: ['Son grondement monte du ventre.'],
  move: ['Il trotte vers vous, le museau bas.'], flee: ['Sa queue tombe, il regarde le large.'], wait: ['Il vous flaire.'], care: ['Il lèche une plaie.'], final: ['Il ne gronde plus.']
});
export function tellOf(s, i, act, lvl = 0) {
  if (act.k === 'cast' && lvl >= 2 && SPELLS[act.sp]) return SPELLS[act.sp].tell + (act.hold ? ' Il retient.' : ''); const h = hash2D(i, (s.combat ? s.combat.round : 0) * 17 + 5, s.seed) >>> 0, beast = getNpc(s, i, B0).bitFlags & FL.BEAST;
  const k = act.k === 'feint' && lvl < 3 && h & 4 ? act.as || 'strike' : act.k, L = (beast && WILD[k]) || TELL[k] || TELL.wait; // une fois sur deux, le corps d'un feinteur se trahit : le héros s'y trompe, pas le joueur attentif
  return L[(h >>> 4) % L.length];
}
// Un mot pour l'écran : « Frapper fort ? » (geste cru) ou la famille ; danger : ce geste me vise-t-il ?
export const isThreat = (r) => !!(ATT[r.k] || r.fam === 'att'); export const isGuarded = (r) => !!DEF[r.k];
