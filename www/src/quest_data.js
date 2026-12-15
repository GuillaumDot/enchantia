// www/src/quest_data.js — Catalogue des quêtes (pur, aucune écriture d'état) : chaînes en 3 étapes par métier, petits travaux
// journaliers, lieux visés, textes d'objectif et de récompense. Quatre genres : fetch (rapporter), hunt (abattre),
// visit (se rendre sur place puis revenir), deliver (porter un colis : payé à l'arrivée).
import { LOCATIONS } from './data_world.js';
import { SETTLEMENTS } from './settlement.js';
import { SITES } from './settle_sites.js';
import { PLACE_NAMES } from './map_data.js';
import { itemName } from './interact_env.js';

export const QUEST_KINDS = Object.freeze(['fetch', 'hunt', 'visit', 'deliver', 'spectre']); // spectre : prime des gardes (ghost_hunt.js)
// Étape : genre, clé (objet / cible / lieux possibles), quantité, cuivre, objets offerts, demande, remerciement.
const S = (k, key, n, rw, it, t, end) => ({ k, key, n, rw, it, t, end });
export const CHAINS = Object.freeze({
  farmer: { name: 'Les loups de la bergerie', steps: [
    S('hunt', 'wolf', 2, 35, null, 'Les loups ont saigné deux brebis cette nuit. Abats-en 2 et je te paie.', 'Deux de moins. Mes bêtes dormiront mieux.'),
    S('fetch', 'pelt', 2, 30, { milk: 2 }, 'Le gel arrive. Rapporte-moi 2 fourrures pour couvrir les agneaux.', 'Bien épaisses. Tiens, du lait frais en plus.'),
    S('hunt', 'bear', 1, 80, { honey: 2, bread: 2 }, 'Un ours éventre mes ruches. Personne n\'ose y aller. Toi, peut-être ?', 'Tu l\'as eu ! Tout le village te doit une fière chandelle.')] },
  hunter: { name: 'La grande traque', steps: [
    S('fetch', 'hide', 2, 25, null, 'Je rachète les peaux propres. Apporte-m\'en 2 : cerf ou sanglier.', 'Du beau travail, pas une entaille.'),
    S('hunt', 'boar', 2, 40, { arrow: 10 }, 'Les sangliers retournent les collets. Abats-en 2, je fournis les flèches.', 'Voilà qui calmera la harde.'),
    S('fetch', 'antler', 2, 70, { arrow: 20 }, 'Le bailli veut des trophées. Rapporte 2 bois de cerf, et tu chasseras avec moi.', 'Magnifiques. Tu es des nôtres, maintenant.')] },
  smith: { name: 'Le fer des hauteurs', steps: [
    S('fetch', 'ore_', 2, 40, null, 'Ramène-moi 2 minerais des hauteurs rocheuses, je te ferai un prix.', 'Bon filon. La forge va chanter.'),
    S('fetch', 'stone', 3, 25, { torch: 1 }, 'Mes meules sont usées. Il me faut 3 pierres bien dures.', 'Parfait pour affûter.'),
    S('deliver', ['haches', 'saules', 'brumeval'], 1, 60, { dagger_iron: 1 }, 'Ma commande est prête. Porte ces fers à leur destinataire : on te paiera sur place.', '')] },
  merchant: { name: 'La route du cuivre', steps: [
    S('fetch', 'plank', 4, 20, null, 'Ma charrette a cassé un essieu. Coupe-moi 4 planches.', 'Elle roulera jusqu\'au port avec ça.'),
    S('deliver', ['relais', 'brumeval', 'saules'], 1, 45, { ale: 2 }, 'J\'ai un colis en retard. Porte-le pour moi : on te paiera à l\'arrivée.', ''),
    S('hunt', 'bandit', 3, 90, { rope: 1, torch: 2 }, 'Des brigands rançonnent mes convois. Débarrasse la route de 3 d\'entre eux.', 'La route est sûre ! Voilà ta part, et largement.')] },
  priest: { name: 'Les malades de l\'hiver', steps: [
    S('fetch', 'herb', 3, 20, null, 'Mes malades ont besoin d\'herbes médicinales. Cueille-m\'en 3.', 'Elles sont fraîches. Merci, mon enfant.'),
    S('visit', ['autel', 'cemetery'], 1, 35, { bandage: 2 }, 'Va prier pour eux sur un lieu saint, puis reviens me dire ce que tu as vu.', 'Ta prière a porté : la fièvre est tombée.'),
    S('fetch', 'honey', 2, 40, { bandage: 3, tourniquet: 1 }, 'Il me faut 2 pots de miel pour le baume des convalescents.', 'Ils te doivent la vie. Prends ceci, tu en auras l\'usage.')] },
  scholar: { name: 'Les pierres anciennes', steps: [
    S('fetch', 'mushroom', 3, 18, null, 'Les champignons des sous-bois m\'intéressent. 3 suffiront.', 'Fascinant. Regarde ces lamelles…'),
    S('visit', ['autel', 'carrefour'], 1, 35, null, 'On parle de gravures plus vieilles que le royaume. Va les voir et décris-les moi.', 'Ces signes… je les ai vus dans un seul livre.'),
    S('visit', ['cemetery', 'cendres', 'haches'], 1, 55, { relic: 1 }, 'La même marque serait gravée ailleurs. Vérifie pour moi, j\'ai peur d\'avoir raison.', 'C\'est donc vrai. Garde cette relique : elle te protégera mieux que moi.')] },
  guard: { name: 'Les Écorcheurs', steps: [
    S('fetch', 'meat', 3, 22, null, 'Les gars de la tour ont faim. Rapporte 3 viandes.', 'Ça nous tiendra la semaine.'),
    S('visit', ['ecorcheurs'], 1, 50, null, 'Les Écorcheurs ont un repaire palissadé. Approche-toi sans te faire prendre et reviens me dire ce que tu as vu.', 'Une seule porte, des guetteurs… Bien observé.'),
    S('hunt', 'bandit', 4, 120, { helm_cap: 1 }, 'Il est temps de frapper. Abats 4 de ces chiens et la garde te devra beaucoup.', 'Ils ne s\'en relèveront pas. Ce casque est à toi, soldat.')] }
});
// Petits travaux (un par jour et par habitant, une fois sa chaîne terminée ; seuls travaux des métiers sans chaîne).
export const JOBS = Object.freeze({
  farmer: [S('fetch', 'pelt', 2, 30), S('hunt', 'wolf', 2, 35), S('fetch', 'berries', 4, 15)],
  hunter: [S('fetch', 'hide', 2, 25), S('hunt', 'boar', 2, 40), S('fetch', 'meat', 3, 22)],
  smith: [S('fetch', 'ore_', 2, 40), S('fetch', 'stone', 3, 20)],
  merchant: [S('fetch', 'plank', 4, 20), S('deliver', ['relais', 'saules', 'brumeval'], 1, 40), S('deliver', ['moulin', 'cendres'], 1, 45)],
  priest: [S('fetch', 'herb', 3, 20), S('visit', ['autel', 'cemetery'], 1, 30)],
  scholar: [S('fetch', 'mushroom', 3, 18), S('visit', ['cemetery', 'autel'], 1, 35)],
  guard: [S('fetch', 'meat', 3, 22), S('hunt', 'bandit', 2, 60)],
  scout: [S('visit', ['carrefour', 'cendres'], 1, 30), S('visit', ['haches', 'saules'], 1, 30), S('visit', ['moulin', 'relais'], 1, 30)]
});
const TARGET = { wolf: ['loup', 'loups'], boar: ['sanglier', 'sangliers'], bear: ['ours', 'ours'], stag: ['cerf', 'cerfs'], bandit: ['brigand', 'brigands'] };
const HINT = { pelt: 'Sur les loups, à dépecer au couteau.', hide: 'Sur les cerfs et les sangliers, à dépecer au couteau.', meat: 'Sur le gibier abattu.', antler: 'Sur les cerfs des prairies.',
  ore_: 'Dans les roches des hauteurs, à la pioche.', stone: 'Sur les rochers, à la pioche.', plank: 'Sur les arbres, à la hache.', herb: 'Dans les buissons et les prés.',
  mushroom: 'Au pied des arbres des sous-bois.', honey: 'Chez les fermiers, ou dans les fourrés.', berries: 'Dans les buissons.',
  wolf: 'Les meutes rôdent dans les pinèdes.', boar: 'Dans les bois profonds et les marais.', bear: 'Sur les hauteurs et dans les pinèdes.', stag: 'Dans les prairies.',
  bandit: 'Camps au bord des routes, et le Repaire des Écorcheurs.' };
const JOB_TEXT = { fetch: (q) => `J'ai besoin de ${q.n} × ${itemName(itemKey(q.key))}. Tu peux m'en trouver ?`, hunt: (q) => `Il y a trop de ${TARGET[q.key][1]} par ici. Abats-en ${q.n}.`,
  visit: (q) => `Va voir comment vont les choses du côté de ${q.place}, et reviens me le dire.`,
  spectre: (q) => `Le spectre ${de(q.foe)} tue la nuit, ${q.place}. ${q.vic > 1 ? q.vic + ' des nôtres n\'en sont pas revenus' : 'Un des nôtres n\'en est pas revenu'}. Le bourg paie qui l'en délivre.`, deliver: (q) => `Ce colis doit arriver à ${q.place}. On te paiera sur place.` };

const itemKey = (k) => (k === 'ore_' ? 'ore_iron' : k);
const de = (n) => (/^[AEIOUYÉÈ]/i.test(n || '') ? 'd\'' : 'de ') + n;
export const targetName = (key, n = 2) => (TARGET[key] || [key, key])[n > 1 ? 1 : 0];

export function placeOf(key) { // lieu nommé -> { x, y, name, r } : rayon d'arrivée (le repaire s'observe de loin)
  const t = SITES.find((p) => p.key === key) || SETTLEMENTS.find((p) => p.key === key);
  if (t) return { x: t.x, y: t.y, name: t.name, r: t.kind === 'bandit' ? 15 : Math.max(5, (t.r || 3) + 1) };
  const l = LOCATIONS.find((p) => p.key === key);
  return l ? { x: l.x, y: l.y, name: PLACE_NAMES[key] || key, r: 4 } : null;
}
export function townNear(x, y) { // nom du bourg ou du lieu le plus proche (« pour Aldric, à Brumeval »)
  let best = '', bd = 40;
  for (const t of SETTLEMENTS.concat(SITES)) { const d = Math.hypot(t.x - x, t.y - y) - (t.r || 0); if (d < bd) { bd = d; best = t.name; } }
  return best;
}
export const stepDef = (q) => (q.ch && CHAINS[q.role] ? CHAINS[q.role].steps[q.ch - 1] : null);
export const rewardText = (q) => [`${q.reward} cuivre`].concat(Object.keys(q.it || {}).map((k) => `${q.it[k]} × ${itemName(k)}`)).join(', ');
export function goalText(q) {
  const k = q.kind || 'fetch';
  return k === 'spectre' ? `Faire taire le spectre ${de(q.foe)}, ${q.place}` : k === 'hunt' ? `Abattre ${q.n} ${targetName(q.key, q.n)}` : k === 'visit' ? `Se rendre : ${q.place}` : k === 'deliver' ? `Livrer le colis : ${q.place}`
    : `Rapporter ${q.n} × ${itemName(itemKey(q.key))}`;
}
export const offerText = (q) => `${(stepDef(q) || {}).t || JOB_TEXT[q.kind](q)}\n${goalText(q)}. Récompense : ${rewardText(q)}.`;
export function endText(q) {
  const d = stepDef(q), last = d && q.ch >= CHAINS[q.role].steps.length;
  return d && d.end ? d.end + (last ? '' : ' J\'ai encore besoin de toi, si tu veux.') : `Parfait, tu es fiable. Voilà ${q.reward} cuivre.`;
}
// Fiche d'une quête pour le journal, le dialogue et le suivi à l'écran. `have` = avancement courant (quests.questHave).
export function questInfo(q, have = 0) {
  const k = q.kind || 'fetch', ch = q.ch && CHAINS[q.role], ready = have >= q.n, who = q.who || 'un habitant';
  return { title: ch ? ch.name : k === 'spectre' ? 'Prime : spectre' : k === 'hunt' ? 'Prime de chasse' : k === 'visit' ? 'Reconnaissance' : k === 'deliver' ? 'Livraison' : 'Commande',
    step: ch ? `${q.ch}/${ch.steps.length}` : '', goal: ready ? `Retourner voir ${who}` : goalText(q), have, n: q.n, ready, kind: k,
    count: k === 'fetch' || k === 'hunt' ? `${have}/${q.n}` : '', giver: who + (q.at ? ', ' + q.at : ''), reward: rewardText(q),
    hint: ready ? '' : k === 'spectre' ? 'La nuit, près de ses os. Argent, acier d\'étoile ou torche ; ou mets ses os en terre de jour.' : k === 'visit' || k === 'deliver' ? (k === 'deliver' ? 'Payé à l\'arrivée.' : 'Suivez la marque ◆ de la boussole.') : HINT[q.key] || '' };
}
