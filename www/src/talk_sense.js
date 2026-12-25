// www/src/talk_sense.js — Des réponses qui se tiennent (pur, 0 DOM/Three/aléa). Un habitant dit le même métier quand on lui demande
// « Qui es-tu ? » et « De quoi vis-tu ? » (le vrai, celui de livelihood.tradeOf, pas le rôle de son histoire) ; une femme se dit
// paysanne, pêcheuse, prêtresse ; un voisin décrit l'autre par ce qu'il fait vraiment (« Elle tient l'auberge »).
// Lu par npc_talk (qui es-tu, réveil), npc_goals (le but du métier), reserve_talk (voisin qui décrit l'autre, « De quoi vis-tu ? »).
import { tradeOf, TRADES } from './livelihood.js';
import { MJ } from './mine_jobs.js';
import { personOf } from './npc_names.js';
import { frozen } from './climate.js';
import { TX } from './textile_jobs.js';

// Métier -> [je …, il/elle …]. Les postes de la mine (mine_jobs.MJ) disent « la mine ».
export const JOB_FR = Object.freeze({ peasant: ['je travaille la terre', 'travaille la terre'], farmer: ['je tiens une ferme', 'tient une ferme'],
  miller: ['je tiens le moulin', 'tient le moulin'], smith: ['je bats le fer', 'bat le fer'], mason: ['je taille la pierre et je bâtis', 'taille la pierre'],
  fisher: ['je pêche', 'pêche'], logger: ['je fends le bois', 'fend le bois'], miner: ['je descends à la mine', 'descend à la mine'], hunter: ['je chasse', 'chasse'],
  groom: ['je soigne les chevaux', 'soigne les chevaux'], merchant: ['je fais commerce', 'tient boutique'], innkeeper: ['je tiens l\'auberge', 'tient l\'auberge'],
  priest: ['je sers le temple', 'sert le temple'], herbalist: ['je soigne par les simples', 'soigne par les simples'], mage: ['j\'étudie les arts anciens', 'étudie les arts anciens'],
  carter: ['je mène une charrette de bourg en bourg', 'mène une charrette'], watch: ['je porte la lance du bourg', 'est du guet'], scout: ['je piste et je guide', 'piste et guide'], home: ['je tiens la maison', 'tient la maison'],
  mapper: ['je dessine des cartes', 'dessine des cartes'], beggar: ['je tends la main', 'tend la main'], mayor: ['je suis maire du bourg', 'tient la mairie'], soldier: ['je sers dans la troupe du roi', 'sert dans la troupe du roi'], ...TX.say });
// Le métier au féminin (livelihood.TRADES donne le masculin ; mine_jobs.MJ porte déjà le sien).
export const FEM = Object.freeze({ paysan: 'paysanne', fermier: 'fermière', meunier: 'meunière', forgeron: 'forgeronne', 'maçon': 'maçonne', 'pêcheur': 'pêcheuse',
  'bûcheron': 'bûcheronne', mineur: 'mineuse', chasseur: 'chasseresse', palefrenier: 'palefrenière', marchand: 'marchande', 'prêtre': 'prêtresse', milicien: 'milicienne',
  'éclaireur': 'éclaireuse', mendiant: 'mendiante', soldat: 'soldate', ...TX.fem });
const keyOf = (s, i) => { if ((s.ext[i] || {}).job === 'carter') return 'carter'; const k = tradeOf(s, i); return MJ[k] ? 'miner' : k; };

// « Voilà dix ans que … » : le vrai métier à la première personne ('' hors des bourgs ou pour un brigand : l'histoire parle).
export const jobSay = (s, i) => { const J = JOB_FR[keyOf(s, i)]; return J ? J[0] : ''; };
// Ce qu'un voisin dit qu'il fait (« Il pêche ») ; '' si l'on ne sait pas.
export const jobDoes = (s, i) => { const J = JOB_FR[keyOf(s, i)]; return J ? J[1] : ''; };
// Le nom du métier, accordé (« pêcheuse », « porion »).
export function jobName(s, i) {
  const k = tradeOf(s, i), f = personOf(s, i).sex;
  if (MJ[k]) return f ? MJ[k][3] : MJ[k][0];
  const m = TRADES[k] && TRADES[k][0]; if (!m || k === 'home' || k === 'child') return '';
  return f ? FEM[m] || m : m;
}
// Avec l'article : « la pêcheuse », « l'aubergiste ».
export function jobNoun(s, i) { const n = jobName(s, i); return n ? (/^[aeiouéèêh]/i.test(n) ? 'l\'' : personOf(s, i).sex ? 'la ' : 'le ') + n : ''; }
// « Je suis paysan. » dit par une femme : « Je suis paysanne. » (la ligne vient de livelihood.tradeLine, d'un autre fil).
export function lifeSay(s, i, text) {
  if (!text || !personOf(s, i).sex) return text;
  return text.replace(/(^|\. )Je suis ([^ .,]+)\./, (all, a, m) => `${a}Je suis ${FEM[m] || m}.`);
}
// Accorde les marques « {e} » d'une ligne au sexe de l'habitant.
export const agree = (line, f) => line.replace(/\{e\}/g, f ? 'e' : '');
// La voix ensommeillée selon l'heure : la nuit, ou le jour pour qui a veillé (guet de nuit).
export function sleepGreet(s, role) {
  const h = Math.floor((s.minute | 0) / 60) % 24;
  if (h >= 21 || h < 6) return 'Mmh… quoi ? Il fait nuit…';
  return role === 'guard' ? 'Mmh… j\'ai veillé toute la nuit. Laisse-moi dormir…' : 'Mmh… quoi ? Laisse-moi dormir encore un peu…';
}
// Le but du moment des métiers que l'histoire range sous un autre rôle (bûcheron, pêcheur, aubergiste…) : { k, line } ou null.
const GOAL_FR = { mayor: ['post', 'Je tiens la mairie : la dîme, les querelles, le puits, tout finit sur ma table.'],
  mapper: ['map', 'Il reste des blancs sur ma carte, et personne pour aller y voir.'], logger: ['wood', 'Je fends pour l\'hiver : le bourg brûle plus de bois qu\'on ne croit.', 'Par ce froid, tout le bourg vient me demander du bois.'],
  fisher: ['fish', 'Je sors la barque à l\'aube : le poisson n\'attend pas.', 'Le port est pris par la glace. Je ravaude mes filets en attendant.'],
  miner: ['ore', 'Je descends au fond chaque matin. Le minerai part à la forge.'], mason: ['build', 'Il y a toujours un mur à relever. Sans planches ni pierre, pas de chantier.'],
  miller: ['mill', 'La meule tourne tant qu\'il arrive du grain. Si le grenier se vide, le bourg aura faim.'], home: ['home', 'Je tiens la maison : le pot, le linge, les petits.'],
  innkeeper: ['inn', 'Je tiens la salle : les voyageurs ont soif, et ils laissent leurs nouvelles avec leurs sous.'], groom: ['horse', 'Les chevaux d\'abord : l\'eau, l\'avoine, les fers.'],
  herbalist: ['herbs', 'Je cueille les simples avant qu\'ils ne fanent. L\'hiver, on vient me les acheter.'], ...TX.goal };
export function jobGoal(s, i) { const k = keyOf(s, i), G = GOAL_FR[k]; return G ? { k: G[0], line: k === 'home' && !((s.ext[i] || {}).children || []).length ? 'Je tiens la maison : le pot, le linge, le potager.' : (G[2] && (k === 'fisher' ? frozen(s) : s.season === 1) && G[2]) || G[1] } : null; }
