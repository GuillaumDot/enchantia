// www/src/quest_data.js — Catalogue des quêtes (pur, aucune écriture d'état) : chaînes en 3 étapes par métier (les autres demandes
// naissent de l'état du monde, world_quests.js : plus de petits travaux tirés au hasard), lieux visés, textes d'objectif et de
// récompense. Quatre genres : fetch (rapporter), hunt (abattre), visit (se rendre sur place puis revenir), deliver (porter un colis).
import { LOCATIONS } from './data_world.js';
import { SETTLEMENTS } from './settlement.js';
import { SITES } from './settle_sites.js';
import { PLACE_NAMES } from './map_data.js';
import { itemName } from './interact_env.js';
import { FAUNA, FAUNA_KINDS } from './fauna.js';
import { lgdDe } from './lgd_data.js'; import { stalkHint } from './lgd_trail.js';

export const QUEST_KINDS = Object.freeze(['fetch', 'hunt', 'visit', 'deliver', 'spectre', 'stalk']); // spectre : prime des gardes (ghost_hunt.js) ; stalk : bête légendaire (lgd_trail.js)
// Étape : genre, clé (objet / cible / lieux possibles), quantité, cuivre, objets offerts, demande, remerciement ; why = la cause dans le
// monde sans laquelle l'étape n'est pas proposée (need_why.js), use = ce que le commanditaire fait de ce qu'on rapporte (need_use.js).
const S = (k, key, n, rw, it, t, end, why, use, more) => ({ k, key, n, rw, it, t, end, ...(why ? { why, use } : {}), ...more });
export const CHAINS = Object.freeze({
  farmer: { name: 'Les loups de la bergerie', steps: [
    S('hunt', 'wolf', 2, 35, null, 'Les loups ont saigné deux brebis cette nuit. Abats-en 2 et je te paie.', 'Deux de moins. Mes bêtes dormiront mieux.'),
    S('fetch', 'pelt', 2, 30, { milk: 2 }, 'Le froid vient et ma maisonnée grelotte. Rapporte-moi 2 fourrures : on en coudra des couvertures.', 'Bien épaisses. Les petits dormiront au chaud ; tiens, du lait frais.', 'cold', 'warm'),
    S('hunt', 'bear', 1, 80, { honey: 2, bread: 2 }, 'Un ours éventre mes ruches. Personne n\'ose y aller. Toi, peut-être ?', 'Tu l\'as eu ! Tout le village te doit une fière chandelle.')] },
  hunter: { name: 'La grande traque', steps: [
    S('fetch', 'hide', 2, 25, null, 'Le marché n\'a plus de cuir et les tanneurs chôment. Apporte-moi 2 peaux propres : cerf ou sanglier.', 'Du beau travail, pas une entaille. Elles partent au tannage.', 'stock', 'stock', { good: 'cloth' }),
    S('hunt', 'boar', 2, 40, { arrow: 10 }, 'Les sangliers retournent les collets. Abats-en 2, je fournis les flèches.', 'Voilà qui calmera la harde.'),
    S('fetch', 'meat', 4, 60, { arrow: 20 }, 'Les fumoirs sont vides et le bourg a faim. Rapporte 4 viandes, et tu chasseras avec moi.', 'De quoi fumer pour des semaines. Tu es des nôtres, maintenant.', 'food', 'stock')] },
  smith: { name: 'Le fer des hauteurs', steps: [
    S('fetch', 'ore_', 2, 40, null, 'Le bourg n\'a presque plus de minerai. Ramène-m\'en 2 des hauteurs rocheuses, je te ferai un prix.', 'Bon filon. La forge va chanter.', 'ore', 'stock'),
    S('fetch', 'branch', 4, 20, { torch: 1 }, 'Ma forge mange du bois et le bourg n\'en a plus guère. Ramasse-moi 4 branches mortes au pied des arbres.', 'Ça tiendra la braise toute la journée.', 'fuel', 'stock'),
    S('deliver', ['haches', 'saules', 'brumeval'], 1, 60, { dagger_iron: 1 }, 'Ma commande est prête. Porte ces fers à leur destinataire : on te paiera sur place.', '', 'trade', 'trade', { job: 'smith', u: 2 })] },
  merchant: { name: 'La route du cuivre', steps: [
    S('fetch', 'plank', 4, 20, null, 'Ma maison prend l\'eau. Apporte-moi 4 planches : je la répare moi-même.', 'Le toit tiendra l\'hiver.', 'mend', 'mend'),
    S('deliver', ['relais', 'brumeval', 'saules'], 1, 45, { ale: 2 }, 'Un bourg manque de ce que nous avons de trop. Porte-leur ce chargement : on te paiera à l\'arrivée.', '', 'trade', 'trade'),
    S('hunt', 'bandit', 3, 90, { rope: 1, torch: 2 }, 'Des brigands rançonnent mes convois. Débarrasse la route de 3 d\'entre eux.', 'La route est sûre ! Voilà ta part, et largement.')] },
  priest: { name: 'Les malades de l\'hiver', steps: [
    S('fetch', 'herb', 3, 20, null, 'Un malade a besoin d\'herbes médicinales. Cueille-m\'en 3.', 'Elles sont fraîches. Je vais lui préparer la tisane.', 'sick', 'remedy'),
    S('visit', ['autel', 'cemetery'], 1, 35, { bandage: 2 }, 'Va prier pour nos malades sur un lieu saint, puis reviens me dire ce que tu as vu.', 'Ta prière a porté : la fièvre est tombée.'),
    S('fetch', 'honey', 2, 40, { bandage: 3, tourniquet: 1 }, 'Un blessé a besoin d\'un baume. Il me faut 2 pots de miel.', 'Il te doit la vie. Prends ceci, tu en auras l\'usage.', 'hurt', 'salve')] },
  scholar: { name: 'Les pierres anciennes', steps: [
    S('fetch', 'mushroom', 3, 18, null, 'J\'étudie les champignons des sous-bois, ceux qui guérissent et ceux qui tuent. 3 suffiront.', 'Fascinant. Regarde ces lamelles…', 'study', 'study'),
    S('visit', ['autel', 'carrefour'], 1, 35, null, 'On parle de gravures plus vieilles que le royaume. Va les voir et décris-les moi.', 'Ces signes… je les ai vus dans un seul livre.'),
    S('visit', ['cemetery', 'cendres', 'haches'], 1, 55, { relic: 1 }, 'La même marque serait gravée ailleurs. Vérifie pour moi, j\'ai peur d\'avoir raison.', 'C\'est donc vrai. Garde cette relique : elle te protégera mieux que moi.')] },
  guard: { name: 'Les Écorcheurs', steps: [
    S('fetch', 'meat', 3, 22, null, 'Le marché n\'a plus de viande et les gars de la tour ont faim. Rapporte 3 viandes.', 'Ça nous tiendra la semaine.', 'hungry', 'feed'),
    S('visit', ['ecorcheurs'], 1, 50, null, 'Les Écorcheurs ont un repaire palissadé. Approche-toi sans te faire prendre et reviens me dire ce que tu as vu.', 'Une seule porte, des guetteurs… Bien observé.'),
    S('hunt', 'bandit', 4, 120, { helm_cap: 1 }, 'Il est temps de frapper. Abats 4 de ces chiens et la garde te devra beaucoup.', 'Ils ne s\'en relèveront pas. Ce casque est à toi, soldat.')] }
});
const TARGET = { wolf: ['loup', 'loups'], boar: ['sanglier', 'sangliers'], bear: ['ours', 'ours'], stag: ['cerf', 'cerfs'], bandit: ['brigand', 'brigands'],
  ...Object.fromEntries(FAUNA_KINDS.map((k) => [k, [FAUNA[k].fr.toLowerCase(), FAUNA[k].frs]])) }; // la faune : sa fiche (fauna.js)
const HINT = { pelt: 'Sur les loups, à dépecer au couteau.', hide: 'Sur les cerfs et les sangliers, à dépecer au couteau.', meat: 'Sur le gibier abattu.', antler: 'Sur les cerfs des prairies.', branch: 'Au pied des arbres, à la main.', twig: 'Au pied des arbres, à la main.',
  ore_: 'Dans les roches des hauteurs, à la pioche.', stone: 'Sur les rochers, à la pioche.', plank: 'Sur les arbres, à la hache.', herb: 'Dans les buissons et les prés.',
  mushroom: 'Au pied des arbres des sous-bois.', honey: 'Chez les fermiers, ou dans les fourrés.', berries: 'Dans les buissons.',
  wolf: 'Les meutes rôdent dans les pinèdes.', boar: 'Dans les bois profonds et les marais.', bear: 'Sur les hauteurs et dans les pinèdes.', stag: 'Dans les prairies.',
  bandit: 'Camps au bord des routes, et le Repaire des Écorcheurs.', fox: 'À la lisière des fermes, la nuit.', lynx: 'Dans les pinèdes et sur les hauteurs, à l\'aube et au crépuscule.',
  aurochs: 'Dans les prés et les landes, en troupeau : il charge.', tarpan: 'Sur les landes et les grèves : il fuit de loin.', elk: 'Dans les marais et les boulaies, près de l\'eau.', rat: 'Dans les ruines, les tanières et les marais, la nuit.',
  basilisk: 'Sur les pierres des landes et des ruines, au soleil : son venin tue.', troll: 'Dans les chaos des hautes terres, la nuit : le feu le tient à distance.', golem: 'Dans les Ruines lointaines, planté devant une porte : il est lent, tourne autour.', vampire: 'Dans les cryptes des Ruines : vas-y de jour, il dort, et le soleil le brûle.', chamois: 'Sur les hautes terres et les névés.', roe: 'Dans les bois, aux lisières à l\'aube et au crépuscule.', ghoul: 'Près des ruines et des tombes, la nuit : une torche les tient à distance.' };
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
export const rewardText = (q) => q.rwT || [`${q.reward} cuivre${q.reward > 1 ? 's' : ''}`].concat(Object.keys(q.it || {}).map((k) => `${q.it[k]} × ${itemName(k)}`)).join(', ');
export function goalText(q) {
  const k = q.kind || 'fetch';
  return k === 'stalk' ? `Avoir la tête ${lgdDe(q.key)}` : k === 'cart' ? `Dégager ${q.place}` : k === 'spectre' ? `Faire taire le spectre ${de(q.foe)}, ${q.place}` : k === 'hunt' ? `Abattre ${q.n} ${targetName(q.key, q.n)}` : k === 'visit' ? `Se rendre : ${q.place}` : k === 'deliver' ? `Livrer le colis : ${q.place}`
    : `Rapporter ${q.n} × ${itemName(itemKey(q.key))}`;
}
export const offerText = (q) => `${q.say || (stepDef(q) || {}).t || JOB_TEXT[q.kind](q)}\n${goalText(q)}. Récompense : ${rewardText(q)}.`;
export function endText(q) {
  if (q.endT) return q.endT; // apprentissage : l'épreuve suivante, ou la leçon (apprentice_hero.js)
  const d = stepDef(q), last = d && q.ch >= CHAINS[q.role].steps.length;
  return d && d.end ? d.end + (last ? '' : ' J\'ai encore besoin de toi, si tu veux.') : `Parfait, tu es fiable. Voilà ${q.reward} cuivre${q.reward > 1 ? 's' : ''}.`;
}
// Fiche d'une quête pour le journal, le dialogue et le suivi à l'écran. `have` = avancement courant (quests.questHave).
export function questInfo(q, have = 0) {
  const k = q.kind || 'fetch', ch = q.ch && CHAINS[q.role], ready = have >= q.n, who = q.who || 'un habitant';
  return { title: ch ? ch.name : q.ti ? q.ti : k === 'cart' ? 'Coup de main' : k === 'spectre' ? 'Prime : spectre' : k === 'hunt' ? 'Prime de chasse' : k === 'visit' ? 'Reconnaissance' : k === 'deliver' ? 'Livraison' : 'Commande',
    step: ch ? `${q.ch}/${ch.steps.length}` : '', goal: ready ? `Retourner voir ${who}` : goalText(q), have, n: q.n, ready, kind: k,
    count: k === 'fetch' || k === 'hunt' ? `${have}/${q.n}` : '', giver: who + (q.at ? ', ' + q.at : ''), reward: rewardText(q),
    hint: ready ? '' : k === 'stalk' ? stalkHint(q) : k === 'cart' ? 'Poussez à la roue avec le roulier ; à plusieurs, c\'est mieux.' : k === 'spectre' ? 'La nuit, près de ses os. Argent, acier d\'étoile ou torche ; ou mets ses os en terre de jour.' : k === 'visit' || k === 'deliver' ? (k === 'deliver' ? 'Payé à l\'arrivée.' : 'Suivez la marque ◆ de la boussole.') : HINT[q.key] || '' };
}
