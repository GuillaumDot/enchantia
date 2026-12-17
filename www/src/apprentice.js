// www/src/apprentice.js — L'apprentissage (pur, 0 DOM/Three/aléa). Un métier s'apprend auprès d'un maître : le héros le lui demande en
// parlant (apprentice_hero.js : trois épreuves qui sont de vraies quêtes, puis la leçon), et les habitants aussi entre eux : un
// adolescent, un jeune sans métier, entre en apprentissage chez le maître de son bourg (celui de son père d'abord). Chaque jour de
// travail, il va à l'ouvrage du maître et l'y regarde faire (cerveau commun, mind.js) ; sa main apprend (knack.js), le savoir du maître
// passe (lore.js), et au bout de douze jours il est reçu : un rang de plus, un souvenir de gratitude (memo.js). Le maître qui meurt
// emporte ce qu'il n'a pas transmis. Sauvegardé : ext.ap = [maître, métier (indice de CRAFT), progrès en demi-jours, jour, eid du maître]
// pour l'apprenti (héros : [maître, métier, étape, jour, eid]) ; ext.apd = métiers déjà reçus (bits).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { tradeOf } from './livelihood.js';
import { knackUse } from './knack.js';
import { LKEY, loreOf, learnLore } from './lore.js';
import { remember } from './memo.js';
import { personOf } from './npc_names.js';
import { chooseGoal } from './mind_goals.js';

const FL = MATH_CAPS.FLAGS, N = {}, O = {};
export const APP = Object.freeze({ lv: 4, days: 24, odds: 6, max: 2, day: 8, lore: [8, 16], hero: 150 });
// [clé, métiers qui l'enseignent, nom, savoir (lore.LORE), geste (knack.FAM), épreuves [genre, objet, nombre, ce que dit le maître, repli]]
export const CRAFT = Object.freeze([
  ['forge', ['smith'], 'la forge', 'forge', 'hammer', [['fetch', 'ore_iron', 3, 'Montre d\'abord que tu sais trouver le fer : trois morceaux de minerai, tirés de la roche.'],
    ['fetch', 'branch', 4, 'Une forge a faim. Rapporte-moi quatre grosses branches de bois mort, qu\'on tienne la chauffe.'], ['fetch', 'stone', 3, 'Trois pierres plates pour refaire le foyer. Après ça, je t\'apprends à tremper.']]],
  ['hunt', ['hunter', 'scout'], 'la chasse', 'trap', 'knife', [['fetch', 'hide', 2, 'Chasser, c\'est d\'abord dépecer proprement. Rapporte-moi deux peaux, sans trous.'],
    ['hunt', 'wolf', 1, 'Maintenant, abats un loup. Approche-le le vent dans la figure.', ['hunt', 'boar', 1, 'Maintenant, abats un sanglier. Un pas de côté quand il charge.']], ['fetch', 'meat', 3, 'Ce qu\'on tue, on le mange : trois morceaux de viande pour la maison.']]],
  ['herbs', ['herbalist', 'priest'], 'les simples', 'herbs', 'bandage', [['fetch', 'herb', 4, 'Les simples d\'abord : quatre herbes, cueillies au matin, pas écrasées.'],
    ['fetch', 'honey', 1, 'Un peu de miel, chez les fermiers ou dans les fourrés : il ferme les plaies.'], ['fetch', 'mushroom', 2, 'Deux champignons des sous-bois. Je te dirai lesquels tuent et lesquels soignent.']]],
  ['wood', ['logger'], 'la cognée', 'wood', 'hatchet', [['fetch', 'plank', 4, 'Quatre planches. Tu verras vite si ton arbre tombe où tu veux.'],
    ['fetch', 'branch', 4, 'Le bois mort, aussi : quatre branches. Rien ne se perd dans la forêt.'], ['fetch', 'plank', 4, 'Encore quatre planches, plus vite cette fois.']]],
  ['fish', ['fisher'], 'la pêche', 'fish', 'rod', [['fetch', 'fish', 3, 'Trois poissons. Peu importe lesquels : je veux voir ta patience.'],
    ['fetch', 'reed', 3, 'Trois roseaux, pour les nasses.'], ['fetch', 'fish', 3, 'Trois poissons encore, mais pris à l\'aube.']]],
  ['ore', ['miner', 'mason'], 'la mine', 'ore', 'pickaxe', [['fetch', 'stone', 4, 'Quatre pierres. Écoute comment sonne la roche sous ta pioche.'],
    ['fetch', 'ore_iron', 2, 'Deux morceaux de minerai de fer. Cherche la veine qui sonne clair.'], ['fetch', 'stone', 4, 'Quatre pierres encore, sans casser ta pioche.']]],
  ['cook', ['innkeeper', 'miller'], 'la cuisine', 'cook', 'pot', [['fetch', 'meat', 3, 'Trois morceaux de viande, pour commencer.'],
    ['fetch', 'berries', 4, 'Quatre poignées de baies, pour la sauce.'], ['fetch', 'mushroom', 2, 'Deux champignons des bois, et je te montre la marmite.']]],
  ['trade', ['merchant'], 'le négoce', 'haggle', 'haggle', [['fetch', 'pelt', 2, 'Deux fourrures, achetées où tu veux : au meilleur prix, c\'est tout l\'art.'],
    ['fetch', 'honey', 2, 'Deux pots de miel, au plus bas prix que tu trouveras.'], ['fetch', 'herb', 3, 'Trois herbes. Si tu les as payées, tu as déjà perdu.']]],
  ['tame', ['groom'], 'le dressage', 'tame', 'tame', [['fetch', 'berries', 3, 'Trois poignées de baies. Une bête se gagne par le ventre.'],
    ['fetch', 'herb', 3, 'Trois herbes fraîches, pour les chevaux.'], ['fetch', 'meat', 2, 'Deux morceaux de viande, pour les chiens.']]],
  ['arms', ['watch', 'soldier'], 'les armes', 'bandit', 'sword', [['fetch', 'hide', 2, 'Du cuir d\'abord, pour ton gambison : deux peaux.'],
    ['hunt', 'bandit', 1, 'Un brigand. Tiens bon trois coups : il lâchera pied.', ['hunt', 'wolf', 1, 'Un loup, à défaut de brigand. Frappe celui qui mène.']], ['hunt', 'wolf', 1, 'Un loup, pour finir.', ['fetch', 'meat', 2, 'Deux morceaux de viande, pour la garde.']]]]
]);
export const CKEY = Object.freeze(Object.fromEntries(CRAFT.map((c, k) => [c[0], k])));
const alive = (s, i) => i >= 0 && i < s.npcCount && !!(getNpc(s, i, O).bitFlags & FL.ALIVE);

// Le métier que i peut enseigner (indice de CRAFT), ou −1 : adulte, vivant, pas hostile, assez avancé.
export function craftOf(s, i) {
  if (i < 0 || i >= s.npcCount || i === s.playerIdx) return -1; const n = getNpc(s, i, N);
  if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.BEAST | FL.HOSTILE) || (n.ageLife & 7) < 3 || (n.level | 0) < APP.lv) return -1;
  const t = tradeOf(s, i, n, s.ext[i] || {}); return CRAFT.findIndex((c) => c[1].includes(t));
}
// Les apprentis de m (indices).
export function pupilsOf(s, m) { const out = []; for (let j = 0; j < s.npcCount; j++) { const a = (s.ext[j] || {}).ap; if (a && a[0] === m && j !== s.playerIdx) out.push(j); } return out; }
export const masterOf = (s, i) => { const a = (s.ext[i] || {}).ap; return a && alive(s, a[0]) && getNpc(s, a[0], O).entityId === a[4] ? a[0] : -1; };

// Chaque nuit : les apprentis avancent (plus vite s'ils sont allés à l'ouvrage la veille), le savoir passe, les reçus ; les orphelins ;
// de nouveaux apprentis (1 chance sur APP.odds par jour pour un jeune sans maître).
export function stepApprenticeDay(s) {
  let k = 0; const M = chooseGoal.mem, H = s.playerIdx;
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || !e.ap || i === H) continue; const a = e.ap, c = CRAFT[a[1]];
    if (!alive(s, i) || !c) { delete e.ap; continue; }
    const m = masterOf(s, i); if (m < 0) { delete e.ap; s.events.push({ t: 'apprentice', k: 'orphan', idx: i, tick: s.tick }); continue; } // le maître emporte ce qu'il n'a pas transmis
    const went = M(s, i).apprent === s.day - 1; a[2] += went ? 2 : 1;
    knackUse(s, i, c[4], went ? APP.day : APP.day / 2);
    for (const at of APP.lore) if (a[2] >= at && a[2] - (went ? 2 : 1) < at) { const b = LKEY[c[3]], bits = loreOf(s, m) & ~loreOf(s, i), pick = (bits >>> b) & 1 ? b : bits ? 31 - Math.clz32(bits) : -1; if (pick >= 0) learnLore(s, i, pick, m); }
    if (a[2] >= APP.days) {
      delete e.ap; e.apd = (e.apd | 0) | (1 << a[1]); const n = getNpc(s, i, N); setNpc(s, i, { level: Math.min(30, (n.level | 0) + 1), maxHp: n.maxHp + 4 });
      remember(s, 'teach', m, i, { w: 6, noWit: 1 }); s.events.push({ t: 'apprentice', k: 'done', idx: i, by: m, c: a[1], tick: s.tick }); k++;
    }
  }
  return k + enrol(s);
}
function enrol(s) {
  const busy = new Map(); for (let j = 0; j < s.npcCount; j++) { const a = (s.ext[j] || {}).ap; if (a) busy.set(a[0], (busy.get(a[0]) | 0) + 1); }
  let k = 0;
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || e.ap || e.follow || i === s.playerIdx || e.town === undefined) continue; const n = getNpc(s, i, N), age = n.ageLife & 7;
    if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.BEAST | FL.HOSTILE) || !(age === 2 || (age === 3 && (n.level | 0) < 3)) || (hash2D(i * 17, s.day, s.seed | 0) >>> 0) % APP.odds) continue;
    let m = -1; for (const p of e.parents || []) { const c = craftOf(s, p); if (c >= 0 && !((e.apd | 0) >> c & 1) && (busy.get(p) | 0) < APP.max && (s.ext[p] || {}).town === e.town) { m = p; break; } } // le métier du père, de la mère
    if (m < 0) { const C = []; for (let j = 0; j < s.npcCount; j++) { const c = craftOf(s, j); if (c >= 0 && j !== i && (s.ext[j] || {}).town === e.town && (busy.get(j) | 0) < APP.max && !((e.apd | 0) >> c & 1)) C.push(j); } if (C.length) m = C[(hash2D(i, s.day, 77) >>> 0) % C.length]; }
    if (m < 0) continue;
    e.ap = [m, craftOf(s, m), 0, s.day, getNpc(s, m, O).entityId]; if (!e.kn) e.kn = {}; busy.set(m, (busy.get(m) | 0) + 1); k++;
    s.events.push({ t: 'apprentice', k: 'start', idx: i, by: m, c: e.ap[1], tick: s.tick });
  }
  return k;
}

// mind_goals (chooseGoal.more) : aux heures de travail, l'apprenti va à l'ouvrage du maître et le regarde faire (1 h 30), une fois par jour.
export function apprentGoal(s, i, act) {
  const e = s.ext[i]; if (!e || !e.ap || act !== 'work' || i === s.playerIdx || chooseGoal.mem(s, i).apprent === s.day) return null;
  const m = masterOf(s, i); if (m < 0) return null; const em = s.ext[m] || {}, w = em.work || em.home; const q = getNpc(s, m, O), x = w ? w[0] : q.gridX, y = w ? w[1] : q.gridY;
  return { k: 'apprent', sc: 62, S: [{ k: 'go', x, y, r: 2 }, { k: 'wait', min: 90 }], o: { mem: 'apprent' } };
}
// Entre maître et apprenti, en bulles (chatMore.more) : un conseil, une réponse.
const TIP = { forge: 'Plus bas, le marteau. Laisse-le tomber, ne le pousse pas.', hunt: 'Le vent, petit. Toujours le vent dans la figure.', herbs: 'Celle-là, jamais : regarde la tige, elle est tachée.',
  wood: 'Entaille du côté où il penche, je te l\'ai déjà dit.', fish: 'Tu bouges trop. Le poisson te voit.', ore: 'Écoute : ça sonne sourd. Tape plus à gauche.', cook: 'Le sel à la fin ! À la fin !',
  trade: 'Ne dis jamais ton prix le premier.', tame: 'Ne le regarde pas dans les yeux, pas encore.', arms: 'Garde haute. Encore. Tes bras tombent.' };
export function apChat(s, a, b) {
  const [m, p] = masterOf(s, b) === a ? [a, b] : masterOf(s, a) === b ? [b, a] : [-1, -1]; if (m < 0) return [];
  const c = CRAFT[s.ext[p].ap[1]]; return [[TIP[c[0]] || 'Regarde bien.', `Oui, ${personOf(s, m).sex === 1 ? 'maîtresse' : 'maître'}.`]];
}
// Ce qu'il dit de ce qu'il fait (mindLine.more) : l'apprenti en route vers l'ouvrage.
export function apLine(s, i) { const m = masterOf(s, i); if (m < 0) return ''; const c = CRAFT[s.ext[i].ap[1]]; return `Je vais chez ${personOf(s, m).first} : ${personOf(s, m).sex === 1 ? 'elle' : 'il'} m'apprend ${c[2]}.`; }
