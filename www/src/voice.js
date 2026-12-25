// www/src/voice.js — La voix de chacun (pur, 0 DOM/Three/aléa). Deux habitants ne parlent pas pareil : chacun garde deux interjections
// (selon son caractère et le pays d'où il vient), une façon d'appeler l'autre (selon son âge, son métier, ce qu'il pense de lui), un tic
// de fin de phrase, un juron, un dicton, une longueur de parole (le taciturne coupe court, le jovial en rajoute) et son propre salut.
// Tout se tire de la graine et de l'état : rien dans la sauvegarde. voiced(s, i, texte, h) habille une réplique sans en changer le sens
// (jamais de mot coupé, la majuscule de la réplique gardée) ; hello(s, i) est son salut à lui ; voiceOf(s, i) sa fiche (outils, tests).
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { traitsOf } from './hero_traits.js';
import { personOf } from './npc_names.js';
import { storyOf } from './npc_story.js';
import { npcRole } from './npc_look.js';

const FL = MATH_CAPS.FLAGS, N = {};
const HEY = { // en tête de réplique, par caractère : chacun en garde deux
  stoic: ['Bon.', 'Soit.', 'Hm.'], hot: ['Morbleu !', 'Sacrebleu !', 'Bon sang !', 'Tonnerre !'], wary: ['Hm.', 'Tiens donc.', 'Bon.', 'Voyons.'],
  bold: ['Ha !', 'Allons !', 'Parbleu !'], gentle: ['Oh…', 'Ma foi.', 'Ah, tu sais…'], proud: ['Écoute bien.', 'Sache-le.', 'Retiens ça.'],
  sly: ['Hé.', 'Tiens, tiens.', 'Entre nous…'], dreamy: ['Ah…', 'Oh…', 'Tiens…'], thrifty: ['Bah.', 'Eh.', 'Ma foi.'], hardy: ['Bah !', 'Pfff.', 'Allez.'],
  jovial: ['Ha ha !', 'Eh bien !', 'Ma foi !', 'Bonne mère !'], grim: ['Hm.', 'Bah.', '…'], pious: ['Par la flamme !', 'Flamme sainte !', 'Que les dieux m\'entendent.'],
  curious: ['Oh !', 'Tiens !', 'Dis donc !'], greedy: ['Pardi !', 'Ma foi !', 'Miséricorde !'], loyal: ['Ma foi.', 'Eh bien !', 'Ah !'] };
const LAND = { sailor: 'Par les marées !', fisher: 'Mer et vent !', shepherd: 'Par mes brebis !', miner: 'Coup de grisou !', lumber: 'Nom d\'une souche !',
  smith: 'Par l\'enclume !', herbalist: 'Par les simples !', jester: 'Hop là !', novice: 'Flamme sainte !', pilgrim: 'Flamme sainte !', bastard: 'Par mon sang !', orphan: 'Eh !' }; // le pays d'où l'on vient
const TIC = [', crois-moi.', ', voilà tout.', ', c\'est moi qui te le dis.', ', que veux-tu.', ', pas vrai ?', ', sur ma tête.', ', tu sais.', ', va.',
  ', hein ?', ', parole.', ', foi de {job}.', ', si tu veux mon avis.', ', tu peux me croire.', ', je te le dis.', ', pour sûr.', ', vois-tu.'];
const OATH = ['Par tous les diables', 'Nom d\'un chien', 'Morbleu', 'Sacrebleu', 'Diantre', 'Ventrebleu', 'Tonnerre de feu', 'Saperlotte'];
export const SAYINGS = Object.freeze(['Qui sème le vent récolte la tempête.', 'Pierre qui roule n\'amasse pas mousse.', 'Le loup ne vient jamais seul.',
  'À chaque jour suffit sa peine.', 'Chat échaudé craint l\'eau froide.', 'Mieux vaut tenir que courir.', 'Il n\'y a pas de fumée sans feu.', 'Qui dort dîne.',
  'L\'hiver n\'a jamais mangé le printemps.', 'Bien mal acquis ne profite jamais.', 'Le grain ne lève pas sous la neige.', 'Une main lave l\'autre.',
  'Le pain d\'autrui est toujours plus dur.', 'Qui vole un œuf vole un bœuf.', 'Petit à petit, l\'oiseau fait son nid.', 'Les dieux aident ceux qui se lèvent tôt.',
  'Après la pluie, le beau temps.', 'Tant va la cruche à l\'eau qu\'à la fin elle se casse.', 'La nuit porte conseil.', 'Qui a bu boira.',
  'L\'enclume ne craint pas le marteau.', 'La forêt a des oreilles.', 'Mer calme n\'a jamais fait bon marin.', 'Ce qui vient de la flûte s\'en va par le tambour.',
  'Chacun voit midi à sa porte.', 'La faim fait sortir le loup du bois.', 'On ne tond pas un œuf.', 'Le soc rouille quand le bras se repose.']);
const JOB_SAY = { smith: 20, fisher: 22, sailor: 22, hunter: 21, priest: 15, farmer: 10, peasant: 10, logger: 21, merchant: 23, innkeeper: 19, beggar: 12 }; // son dicton de métier
const JOB_FR = { smith: ['forgeron', 'forgeronne'], farmer: ['paysan', 'paysanne'], merchant: ['marchand', 'marchande'], guard: ['garde', 'garde'], hunter: ['chasseur', 'chasseresse'],
  priest: ['prêtre', 'prêtresse'], scout: ['éclaireur', 'éclaireuse'], beggar: ['gueux', 'gueuse'], wanderer: ['voyageur', 'voyageuse'] }; // [homme, femme]
const CALL = { // façon d'appeler l'autre : [homme, femme]
  warm: [['l\'ami', 'l\'amie'], ['mon ami', 'mon amie'], ['compagnon', 'compagne']], cold: [['toi', 'toi'], ['l\'étranger', 'l\'étrangère']],
  old: [['mon gars', 'ma fille'], ['petit', 'petite'], ['mon garçon', 'ma petite']], merchant: [['messire', 'ma dame'], ['mon brave', 'ma brave']],
  guard: [['étranger', 'étrangère'], ['citoyen', 'citoyenne']], any: [['voyageur', 'voyageuse'], ['étranger', 'étrangère'], ['l\'ami', 'l\'amie'], ['mon brave', 'ma brave']] };
const HELLO = { // le salut de chacun selon son caractère (deux formules, il en garde une) ; {H} bonjour/bonsoir, {c} sa façon d'appeler
  stoic: ['{H}.', '{H}, {c}.'], hot: ['Qu\'est-ce qu\'il y a, {c} ?', '{H}. Fais vite.'], wary: ['Qu\'est-ce que tu veux, {c} ?', '{H}… Je t\'écoute.'],
  bold: ['{H}, {c} ! Approche.', 'Ha, {c} ! Te voilà.'], gentle: ['{H}, {c}. Tout va comme tu veux ?', '{H} à toi, {c}.'], proud: ['{H}. Je t\'écoute, {c}.', 'Parle, {c}.'],
  sly: ['Tiens, {c}… {H}.', '{H}, {c}. Qu\'est-ce qui t\'amène par ici ?'], dreamy: ['Oh… {H}, {c}.', '{H}. Je ne t\'avais pas vu venir.'],
  thrifty: ['{H}, {c}. Je n\'ai pas toute la journée.', '{H}.'], hardy: ['{H}, {c} !', 'Salut, {c}.'], jovial: ['{H}, {c} ! Quel bon vent t\'amène ?', 'Ha ! {H}, {c} !'],
  grim: ['Hm. {c}.', '{H}.'], pious: ['Que la flamme te garde, {c}.', '{H}, {c}. Que les dieux te gardent.'], curious: ['{H}, {c} ! Quoi de neuf ?', 'Tiens, {c} ! Raconte.'],
  greedy: ['{H}, {c} ! Tu as mangé ?', '{H} ! Assieds-toi, {c}.'], loyal: ['{H}, {c}. Qu\'y a-t-il pour ton service ?', '{H}, {c}.'] };
const ROLE_HELLO = { merchant: '{H}, {c} ! Tu cherches quelque chose ?', guard: '{c}. Pas d\'histoires ici.', beggar: 'Une piécette, {c} ?', child: '{H} !', priest: 'Que la flamme te garde, {c}.' };
const TERSE = new Set(['grim', 'stoic', 'wary']), CHATTY = new Set(['jovial', 'curious', 'dreamy', 'greedy', 'gentle']);
const hh = (s, i, k) => hash2D(i * 31 + k, 0x70c1, s.seed | 0) >>> 0;

// Sa fiche de voix : { hey: [2], tic, call(to), oath, saying, terse, chatty, hello }. Cache transitoire s._vo (par graine et par être).
export function voiceOf(s, i) {
  const C = s._vo && s._vo.seed === s.seed ? s._vo : (s._vo = { seed: s.seed, m: new Map(), u: new Map() });
  const n = getNpc(s, i, N), key = n.entityId | 0, got = C.m.get(key); if (got) return got;
  const st = storyOf(s, i), tm = traitsOf(s, i).temper.k, ori = st && st.before, L = HEY[tm] || HEY.stoic, a = hh(s, i, 1), role = npcRole(n, s.ext[i]); // le pays d'où il vient : son histoire (npc_story)
  const hey = [L[a % L.length], LAND[ori] && a % 3 === 0 ? LAND[ori] : L[(a + 1 + ((a >>> 4) % (L.length - 1))) % L.length]];
  const age = st ? st.age : 30, J = JOB_FR[role] || JOB_FR[st && st.fam], job = J ? J[personOf(s, i).sex ? 1 : 0] : '', t0 = TIC[hh(s, i, 2) % TIC.length];
  const tic = t0.includes('{job}') ? (job && age >= 16 ? t0.replace('de {job}', (/^[aeiouéèêh]/i.test(job) ? 'd\'' : 'de ') + job) : ', parole.') : t0, js = JOB_SAY[role] ?? JOB_SAY[st && st.fam];
  const saying = SAYINGS[js !== undefined && hh(s, i, 3) % 3 === 0 ? js : hh(s, i, 4) % SAYINGS.length];
  const v = { tm, role, age, hey, tic, oath: OATH[hh(s, i, 5) % OATH.length], saying, terse: TERSE.has(tm), chatty: CHATTY.has(tm),
    hello: (role !== 'farmer' && ROLE_HELLO[role] && hh(s, i, 6) % 3) ? ROLE_HELLO[role] : (HELLO[tm] || HELLO.stoic)[hh(s, i, 7) & 1], ck: hh(s, i, 8) };
  C.m.set(key, v); return v;
}

// Comment i appelle l'autre (to : le héros par défaut) : selon ce qu'il en pense, son âge, son métier.
export function callOf(s, i, to = s.playerIdx) {
  const v = voiceOf(s, i), f = to >= 0 ? personOf(s, to).sex : 0, e = s.ext[i] || {}, op = to === s.playerIdx ? e.op : undefined;
  const P = op !== undefined && op >= 30 ? CALL.warm : op !== undefined && op <= -20 ? CALL.cold : v.age >= 55 ? CALL.old : CALL[v.role] || CALL.any;
  return P[v.ck % P.length][f ? 1 : 0];
}

// Son salut à lui, à l'heure qu'il est.
export function hello(s, i, to = s.playerIdx) {
  const v = voiceOf(s, i), hr = (s.minute | 0) / 60, H = hr >= 18 || hr < 5 ? 'Bonsoir' : hr < 11 && v.ck & 1 ? 'Le bonjour' : v.ck & 2 ? 'Bien le bonjour' : 'Bonjour';
  const t = v.hello.replace('{H}', H).replace('{c}', callOf(s, i, to));
  return t.charAt(0).toUpperCase() + t.slice(1);
}

const opens = (t) => /^(Hm|Bon|Soit|Ha|Hé|Eh|Oh|Ah|Bah|Pfff|Allez|Allons|Tiens|Ma foi|Pardi|Pour sûr|Vrai|Morbleu|Sacrebleu|Parbleu|Par |Flamme|Que les dieux|Dis donc|Miséricorde|Bonne mère|Écoute|Sache|Retiens|Voyons|Entre nous|Tu veux mon avis|Je vais te dire|Mer et|Coup de|Nom d|Tonnerre|…)/.test(t);
const first = (t) => { const m = /^.*?[.!?…](?=\s|$)/.exec(t); return m ? m[0] : t; };

const GRAVE = /[Pp]arlons d'autre chose|terre lui soit légère|encore mal|pris des miens|perdu des miens|m'a tout pris|tout perdu|repose au cimetière|On en a enterré|porte le deuil|n'ai plus personne|l'écorce des arbres|veillé les malades|jeté ma lance|n'en parle pas|sous (?:mon|son) aile|[Jj]e t'écoute|^Il y a eu |Récompense :/; // un deuil, un refus, un prix : ni « Ha ! » ni « parole »
// Habille la réplique t de la voix de i (h : un hachage de l'instant ; même h, même habit). o.bark : une bulle (le taciturne coupe à la
// première phrase) ; o.plain : ni interjection ni tic. Le sens ne change jamais : on ajoute devant, on termine autrement, rien d'autre.
export function voiced(s, i, t, h = 0, o = {}) {
  if (!t || i < 0 || i === s.playerIdx || i >= s.npcCount || o.plain) return t || '';
  const n = getNpc(s, i, N); if (n.bitFlags & (FL.BEAST | FL.PLAYER) || (n.ageLife & 7) < 2 || GRAVE.test(t)) return t;
  const v = voiceOf(s, i), k = (h >>> 0) ^ v.ck, U = s._vo.u, g = U.get(n.entityId | 0) || [9, 9]; let out = t; g[0]++; g[1]++; // répliques depuis son dernier « Ha ! », son dernier tic
  if (o.bark && v.terse) { const f = first(out); if (f.length >= 24 && !/[?:]$/.test(f)) out = f; } // le taciturne coupe court, jamais avant d'avoir rien dit
  if (!opens(out) && g[0] >= 2 && k % (v.chatty ? 3 : v.terse ? 8 : 5) === 0) { out = v.hey[(k >>> 3) & 1] + ' ' + out; g[0] = 0; }
  if (/[^.…]\.$/.test(out) && !/,[^,.]{1,26}\.$| ans\.$/.test(out) && !out.endsWith(v.tic) && out.length < 150 && g[1] >= 3 && (k >>> 5) % (v.chatty ? 2 : v.terse ? 6 : 3) === 0) { out = out.slice(0, -1) + v.tic; g[1] = 0; } // un tic toutes les trois répliques au plus
  U.set(n.entityId | 0, g);
  if (o.saying && v.chatty && (k >>> 9) % 4 === 0 && !out.includes(v.saying)) out += ' ' + v.saying;
  return out;
}
// Deux répliques d'un échange (a dit, b répond), chacune de sa voix.
export const voicePair = (s, a, b, pair, h = 0) => (pair ? [voiced(s, a, pair[0], h), voiced(s, b, pair[1], h >>> 7), pair[2]] : pair);
// Son juron, quand le ton monte.
export const oathOf = (s, i) => voiceOf(s, i).oath;
