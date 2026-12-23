// www/src/job_quota.js — L'objectif du jour chez le patron (pur, 0 DOM/Three/aléa). Un seul : la tâche que donne le patron (boss_day.
// giveMission), tirée d'abord de ce qui manque vraiment au bourg pour son métier (economy.goodPrice : un bien rare y coûte plus cher),
// sinon des ouvrages ordinaires du métier (boss_lines.MIS). Rendre ce qui manquait remplit le stock du bourg et vaut une prime ; le
// reste (paie, reproche, renvoi) est jugé par boss_day.closeDay. Rien à sauvegarder : la tâche est une quête, les heures sont au contrat.
import { townOf, goodPrice, townTake, GOODS } from './economy.js';
import { heroJob, shiftOf, TKEYS } from './boss.js';
import { questHave } from './quests.js';
import { TX } from './textile_jobs.js';

// scarce : prix sur prix de référence (un bien à moitié de sa réserve voulue) qui fait une pénurie ; prime : part du gage ajoutée ;
// late : heure à partir de laquelle on peut dire « en retard » ; warn : part de la tâche ou des heures sous laquelle on l'est
export const QUOTA = Object.freeze({ scarce: 1.4, prime: 0.3, late: 840, warn: 0.6 });
const REF = [1, 3, 4, 3, 2, 1, 2, 5, 12, 14, 4, 3, 3]; // prix de référence d'economy.js (BASE)
const ASK = { // bien du bourg -> ce que le héros rapporte : objet, nombre, ce que dit le patron
  wood: ['branch', 5, 'Le bourg n\'a presque plus de bois. Cinq branches avant ce soir : les cheminées n\'attendent pas.'], plank: ['plank', 4, 'Plus une planche en réserve au bourg. Il m\'en faut quatre avant ce soir.'],
  ore: ['ore_', 3, 'La réserve de minerai est à sec. Trois morceaux avant ce soir, d\'où tu veux.'], coal: ['ore_coal', 3, 'Plus de charbon au bourg. Trois morceaux, ou le feu s\'éteint.'],
  meat: ['meat', 3, 'Il n\'y a plus de viande au bourg. Trois morceaux avant ce soir.'], fish: ['fish', 4, 'Le marché est vide. Quatre poissons avant ce soir.'],
  herb: ['herb', 4, 'L\'armoire aux simples est vide. Quatre herbes avant ce soir.'], cloth: ['hide', 2, 'Plus une peau au bourg. Deux avant ce soir, propres.'] };
const TRADE = { smith: ['coal', 'ore'], farmer: ['wood'], fisher: ['fish'], logger: ['wood', 'plank'], miner: ['ore', 'coal'], foreman: ['ore', 'coal', 'plank'], mason: ['plank'], hunter: ['meat', 'cloth'],
  groom: ['herb'], innkeeper: ['meat', 'fish', 'wood'], priest: ['herb'], herbalist: ['herb'], mage: ['herb'], miller: ['plank'], merchant: ['cloth', 'fish'], ...TX.quota };

// Ce qui manque le plus au bourg tn pour le métier t : { good, item, n, say, rare }, ou null si rien ne manque.
export function bossNeed(s, tn, t) {
  if (tn === undefined || !townOf(s, tn)) return null; let best = null;
  for (const g of TRADE[t] || []) { const k = GOODS.indexOf(g), r = goodPrice(s, tn, k) / REF[k]; if (r >= QUOTA.scarce && (!best || r > best.rare)) best = { good: g, item: ASK[g][0], n: ASK[g][1], say: ASK[g][2], rare: Math.round(r * 10) / 10 }; }
  return best;
}
// La tâche rendue remplit pour de bon le stock du bourg. Retourne vrai si c'était une pénurie.
export function feedTown(s, tn, q) { if (!q || !q.good || q.fail || q.fed) return false; q.fed = 1; townTake(s, tn, q.good, -q.n); return true; }

// L'objectif du jour du héros, pour l'écran : { done, tgt, state (1 en avance, -1 en retard, 0), what }, ou null hors contrat.
export function dayGoal(s) {
  const h = heroJob(s); if (!h || h.ph !== 1 || h.d !== s.day) return null;
  const q = h.ms === 1 ? (s.quests || []).find((x) => x.jb && !x.done && x.giver === h.be) : null, sh = shiftOf(s, h.b), len = Math.max(60, sh.len) * 0.75, worked = Math.min(1, h.wk / len);
  const gone = Math.max(0, Math.min(1, (s.minute - sh.a) / (sh.z - sh.a))), low = s.minute >= QUOTA.late && worked < gone * QUOTA.warn;
  if (q && (q.kind || 'fetch') === 'fetch') { const n = questHave(s, q); return { done: n, tgt: q.n, state: n >= q.n ? 1 : low ? -1 : 0, what: 'task' }; }
  return { done: Math.floor(h.wk / 60), tgt: Math.max(1, Math.round(len / 60)), state: worked >= 1 ? 1 : low ? -1 : 0, what: 'hours', t: TKEYS[h.t] };
}
