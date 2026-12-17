// www/src/fauna.js — La faune venue compléter le pays (pur, données et petites règles, 0 import de règle : causes, beast_mood, herd,
// combat, taming… la lisent sans cycle). Chaque espèce a sa raison d'être dans la chaîne du monde, jamais « pour peupler » :
//   renard  : la lisière des fermes ; lièvres et mulots (small_life), et les poules quand il a faim — c'est le voleur du poulailler.
//   lynx    : le chasseur discret des pinèdes et des hauteurs ; chamois, faons, renards, chèvres égarées. Un seul par grand territoire.
//   chamois : la harde des hautes terres et des névés, là où cerfs et vaches ne montent pas ; elle nourrit lynx, loups et ours d'en haut.
//   chevreuil : le petit cerf des bois ; il broute ronces, pousses et glands sous le couvert, là où le cerf ne trouve pas d'herbe, sort
//             aux lisières à l'aube et au crépuscule ; c'est la proie du lynx et des loups des forêts, et il fait vivre les bois de jour.
//   goule   : la charognarde des ruines et des champs de tombes ; elle vit des morts sans sépulture et des tombes qu'elle fouille la nuit,
//             s'éteint quand le pays enterre ses morts, pullule quand on les laisse. Le feu et la lumière la tiennent à distance.
// Une espèce = ext.kind sur une base beastVar (0 chasseur, 3 gibier) : emploi du temps, cris, allure suivent la base, le reste vient d'ici.
import { LAND as B } from './land.js';

const F = (o) => Object.freeze(o);
// v : beastVar de base · hp : PV [petit, adulte] · lvl : niveau adulte · sz : têtes d'un groupe au peuplement · cause : nature de la fiche
// (s.w.cz) · bio : biomes du gîte · spot : curiosités du gîte (biome_feat : 3 pierres, 4 chaos, 5 bosquet, 7 ruines, 8 tanière) ·
// night : nocturne · pred : chasseur (isPredator) · flee : fuit au combat · prey : ce qu'il prend vivant · tr : comme BEAST_TRAITS ·
// birth : un jour sur `birth` une portée (nourri ; renard et lynx au printemps, chamois hors de l'hiver) · litter : petits · room : têtes au plus.
export const FAUNA = F({
  fox: F({ v: 0, fr: 'Renard', frs: 'renards', hp: F([20, 32]), lvl: 2, sz: F([1, 2]), cause: 'fox', bio: F([B.MEADOW, B.BIRCH, B.HEATH, B.DEEPWOOD, B.PINEWOOD]), spot: F([5, 8, 2]),
    night: 1, pred: 1, flee: 1, prey: F(['chicken']), tr: F({ hp: [20, 32, 48], dmg: [4, 7, 11], dt: [0, 1, 2], loot: ['pelt'], flee: true }), birth: 2, litter: F([2, 3]), room: 4 }),
  lynx: F({ v: 0, fr: 'Lynx', frs: 'lynx', hp: F([38, 80]), lvl: 7, sz: F([1, 1]), cause: 'lynx', bio: F([B.PINEWOOD, B.HIGHLAND, B.BIRCH, B.DEEPWOOD]), spot: F([4, 8]),
    pred: 1, prey: F(['roe', 'chamois', 'fox', 'goat', 'sheep', 'stag0']), tr: F({ hp: [38, 80, 130], dmg: [8, 15, 24], dt: [1, 2, 4], loot: ['pelt', 'meat'] }), birth: 3, litter: F([1, 2]), room: 3 }),
  chamois: F({ v: 3, fr: 'Chamois', frs: 'chamois', hp: F([26, 48]), lvl: 2, sz: F([3, 5]), cause: 'herd', bio: F([B.HIGHLAND, B.ALPINE, B.HEATH]), spot: F([4, 3]),
    flee: 1, tr: F({ hp: [26, 48, 70], dmg: [4, 8, 12], dt: [1, 2, 3], loot: ['hide', 'meat'], flee: true }), birth: 4, litter: F([1, 1]), room: 7 }),
  roe: F({ v: 3, fr: 'Chevreuil', frs: 'chevreuils', hp: F([18, 36]), lvl: 2, sz: F([2, 3]), cause: 'herd', bio: F([B.DEEPWOOD, B.BIRCH, B.PINEWOOD]), spot: F([5, 2]),
    flee: 1, tr: F({ hp: [18, 36, 52], dmg: [3, 6, 9], dt: [0, 1, 2], loot: ['hide', 'meat'], flee: true }), birth: 4, litter: F([1, 2]), room: 3 }),
  ghoul: F({ v: 0, fr: 'Goule', frs: 'goules', hp: F([50, 90]), lvl: 8, sz: F([2, 3]), cause: 'ghoul', bio: F([B.MARSH, B.BOG, B.DEEPWOOD, B.HEATH, B.HIGHLAND]), spot: F([7]),
    night: 1, pred: 1, carrion: 1, prey: F([]), tr: F({ hp: [50, 90, 140], dmg: [9, 16, 26], dt: [2, 3, 5], loot: ['bones'] }), birth: 6, litter: F([1, 1]), room: 5 })
});
export const FAUNA_KINDS = Object.freeze(Object.keys(FAUNA));
// Ce que vaut une proie pour qui la mange (points de faim), en plus de food_chain.MEAT.
export const FAUNA_MEAT = F({ fox: 60, lynx: 150, chamois: 260, roe: 200, ghoul: 0 });

// La fiche d'espèce d'un être (null : bête d'avant, bétail, humain).
export const faunaOf = (e) => (e && e.kind && FAUNA[e.kind]) || null;
// e.kind marque d'ordinaire le bétail ou un monstre unique : vrai si ce kind-là n'est PAS de la faune sauvage d'ici.
export const tameKind = (e) => !!(e && e.kind && !FAUNA[e.kind]);
// Nom d'espèce (« Renard ») ou null.
export const faunaName = (k) => (FAUNA[k] ? FAUNA[k].fr : null);
// Crocs, griffes, dépouille : la table de combat de l'espèce, sinon null (combat.js garde BEAST_TRAITS par beastVar).
export const faunaTraits = (e) => { const F0 = faunaOf(e); return F0 ? F0.tr : null; };

// Le chasseur he (ext) prend-il la proie vivante q (état) / qe (ext) ? Bêtes d'avant : oui (règle inchangée d'eco_hunt).
export function eats(he, q, qe) {
  const H = faunaOf(he); if (!H) return !faunaOf(qe) || qe.kind === 'chamois' || qe.kind === 'roe'; // loups et ours : le gibier des hauteurs et des bois
  const k = (qe && qe.kind) || ['wolf', 'boar', 'bear', 'stag'][q.beastVar & 3];
  return H.prey.includes(k) || (k === 'stag' && !(q.stage | 0) && H.prey.includes('stag0'));
}

// Heure de sortie : la nuit pour un nocturne (crépuscule à l'aube, 20 h 30 - 5 h 30).
export const nightOut = (minute) => minute < 330 || minute >= 1230;

// Un petit grandit au bout de `grow` jours (populateHerds.breed les fait grandir) : PV adultes de son espèce.
export const GROW = 8;
export const adultHp = (e) => { const F0 = faunaOf(e); return F0 ? F0.hp[1] : 80; };

// Une bête de l'espèce k au peuplement ou à l'arrivée : champs de l'état chaud (pour state.spawn / cause_acts.bring).
export function faunaNpc(k, young = false, hunger = 60) {
  const F0 = FAUNA[k], hp = F0.hp[young ? 0 : 1];
  return { faction: 3, bitFlags: 256, beastVar: F0.v, stage: young ? 0 : 1, hp, maxHp: hp, level: young ? 1 : F0.lvl, hunger };
}
