// www/src/dream_back.js — Le rêve revient (pur, headless) : certaines nuits, et chaque fois qu'il s'évanouit, le héros retrouve la brume du
// début. Ce qu'il y voit est vrai : l'état réel, à cet instant, de ses proches, de ses ennemis, de sa faute. Rien à y gagner, rien d'écrit.
//   dreamBack(s, why, mins)   -> ce qu'il rêve, '' s'il dort sans rêve. why : 'sleep' (mins dormies d'affilée) ou 'faint' (évanoui).
// Une partie d'avant le rêve (sans ext.past, dream_mem.js) dort comme avant.
import { MATH_CAPS } from './data_world.js';
import { SETTLEMENTS } from './settlement.js';
import { getNpc, hash2D } from './state.js';
import { personOf } from './npc_names.js'; import { aP, deP } from './npc_story.js';

const FL = MATH_CAPS.FLAGS, N = {}, H = {};
export const RETURN = Object.freeze({ mins: 240, one: 3, near: 60 }); // sommeil assez long pour rêver ; une nuit sur trois ; cases où un ennemi est « tout près »
const KIN = ['{n} t\'appelle depuis l\'autre bout d\'un pont. Tu cours. Le pont s\'allonge.', '{n} met une écuelle de plus sur la table, et attend.', 'La voix de {n}, derrière une porte. Tu n\'as pas la clé.'];
const GONE = ['{n} est au bord de ton lit, sans ombre, et ne dit rien. Tu comprends.', 'Tu marches avec {n} dans la neige. Une seule trace de pas derrière vous.'];
const FAR = ['{n} compte des pièces, loin d\'ici. À chaque pièce, ton nom.', '{n} rit dans une salle pleine. Toi, tu es dehors, sous la pluie.'], NEAR = ['{n} marche dans la brume. Tu entends déjà ses pas.', '{n} est là, tout près, et te cherche du mauvais côté.'];
const DEAD = ['{n} est au fond de l\'eau et te regarde passer. C\'est fini, dit l\'eau.'], LAW = ['Des gardes sans visage, {a}. Ils tiennent un papier. C\'est ton portrait.', 'Une corde pend sur la place {d}. Personne n\'a dit pour qui.'];
const FAINT = ['La brume, encore. Une main te repousse : pas maintenant.', 'Tu tombes sans fin. Puis quelqu\'un, très loin, prononce ton nom.', 'Il fait si doux, ici. Il faut pourtant y retourner.'], PLAIN = ['La brume du premier jour. Tu cherches ton visage, et tu le trouves.', 'Trois images passent. Tu n\'en retiens aucune.'];

export function dreamBack(s, why, mins = 0) {
  const me = s.playerIdx, e = me >= 0 && s.ext[me], q = e && e.past; if (!q || !(getNpc(s, me, H).bitFlags & FL.ALIVE)) return '';
  const h = hash2D(s.day * 7 + (why === 'faint' ? 3 : 0), me + 11, s.seed ^ 0xd2ea) >>> 0, of = (L, k) => L[(h >>> 9) % L.length].replace('{n}', k);
  if (why === 'faint') return of(FAINT, ''); if (mins < RETURN.mins || h % RETURN.one) return '';
  const L = [], who = (i) => i >= 0 && i < s.npcCount && !(getNpc(s, i, N).bitFlags & FL.BEAST) && N; let n; // un humain garde sa place, même mort (memo.js) ; le Livre des Liens, lui, oublie les morts à minuit
  if ((n = who(q[0]))) L.push(of(n.bitFlags & FL.ALIVE ? KIN : GONE, personOf(s, q[0]).first));
  if ((n = who(q[1]))) L.push(of(!(n.bitFlags & FL.ALIVE) ? DEAD : Math.max(Math.abs(n.gridX - H.gridX), Math.abs(n.gridY - H.gridY)) <= RETURN.near ? NEAR : FAR, personOf(s, q[1]).first));
  const T = SETTLEMENTS.find((t) => t.id === q[2]), law = s.soc && s.soc.law && s.soc.law[q[2]]; if (T && law && law[0] > 0) L.push(of(LAW, '').replace('{a}', aP(T.id)).replace('{d}', deP(T.id)));
  return L.length ? L[(h >>> 4) % L.length] : of(PLAIN, '');
}
