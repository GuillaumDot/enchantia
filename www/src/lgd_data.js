// www/src/lgd_data.js — Les bêtes légendaires (pur, données) : une par espèce au plus, un vieux meneur que le pays a laissé vieillir et
// que ses hauts faits finissent par faire nommer (lgd_life.js l'élit). Ici, ce qui le distingue : son nom, son allure, ses coups, ses
// signes, sa dépouille. Une bête légendaire porte ext.lgd = 1 ; son espèce dit le reste (lgdSheet).
import { faunaOf, faunaName } from './fauna.js';

const F = Object.freeze;
export const LGD = F({ first: 2, start: 2, gap: 4, max: 6, age: 20, old: 3, mourn: 30, town: F([18, 80]), apart: 30, span: 130, move: 6, ring: 5, near: 60, hp: 3, lv: 6, dmg: 1.3, anger: 9, dead: 6, hush: 10, wit: 14, duel: F([0.32, 82, 14, 30]) });
// n : têtes qu'il faut à son groupe · w : à quel point le pays parle de cette bête (départage) · war : il fait face et attaque ; sinon il fuit,
// et ne se bat qu'acculé · push : pas dont son coup fait reculer · call : les siens accourent · venom : dose par morsure · init : vivacité ·
// tint : [r, v, b, part] sur sa robe · tr : dépouille [nom, prix] · trace : signe de son passage · look : ce qu'en dit qui l'a aperçu ·
// sh : forme du signe (gfx_lgd) · f : féminin.
const L = (fr, n, w, tint, tr, trace, look, sh, more) => F({ fr, n, w, tint: F(tint), tr: F(tr), trace, look, sh, war: 0, push: 0, call: 0, venom: 0, init: 0, ...more });
export const LEGENDS = F({
  wolf: L('le Vieux Gris', 4, 16, [0.3, 0.31, 0.34, 0.75], ['Croc du Vieux Gris', 140], 'Des empreintes de loup larges comme une main, dont un doigt manque', 'un loup cendré, borgne, haut comme un veau', 'paw', { war: 1, call: 1 }),
  boar: L('le Roi des Sangliers', 4, 16, [0.06, 0.055, 0.055, 0.85], ['Défenses du Roi des Sangliers', 150], 'Une souille profonde, la boue encore marquée d\'un flanc énorme', 'un sanglier noir, une défense brisée, gros comme un âne', 'wallow', { war: 1, push: 2 }),
  bear: L('le Balafré', 1, 11, [0.045, 0.03, 0.022, 0.85], ['Griffe du Balafré', 160], 'Un tronc lacéré à hauteur d\'homme et demi', 'un ours presque noir au mufle fendu, plus haut qu\'une porte', 'claw', { war: 1, push: 1 }),
  stag: L('le Grand Dix-Cors', 5, 8, [0.93, 0.92, 0.88, 0.8], ['Ramure du Grand Dix-Cors', 170], 'Un frottis : l\'écorce arrachée, du velours blanc accroché', 'un cerf blanc à la ramure immense', 'claw', { push: 1, init: 2 }),
  fox: L('le Goupil', 1, 6, [0.86, 0.84, 0.8, 0.5], ['Queue du Goupil', 90], 'Des plumes, et des pas de renard qui reviennent sur eux-mêmes', 'un renard à la queue blanche, qui se retourne pour vous regarder', 'feather', { init: 4 }),
  lynx: L('l\'Ombre', 1, 8, [0.05, 0.05, 0.07, 0.92], ['Peau de l\'Ombre', 170], 'Une proie hissée dans une fourche d\'arbre', 'un lynx noir, qu\'on ne voit qu\'aux yeux', 'bones', { war: 1, init: 3, f: 1 }),
  chamois: L('le Vieux Bouc', 5, 4, [0.04, 0.035, 0.032, 0.85], ['Cornes du Vieux Bouc', 120], 'Une corniche foulée, du poil noir pris aux pierres', 'un chamois noir aux cornes longues comme le bras', 'claw', { push: 1, init: 2 }),
  roe: L('le Brocard d\'or', 3, 1, [0.94, 0.76, 0.36, 0.6], ['Massacre du Brocard d\'or', 120], 'Une couchette grattée dans les feuilles, encore tiède', 'un chevreuil à la robe d\'or pâle', 'bed', { init: 3 }),
  ghoul: L('la Mère des fosses', 3, 9, [0.72, 0.74, 0.68, 0.6], ['Cœur noir de la Mère des fosses', 170], 'Une fosse ouverte à la main, vide', 'une goule haute comme deux hommes, blanche comme craie', 'wallow', { war: 1, call: 1, venom: 10, f: 1 }),
  aurochs: L('le Taureau roux', 4, 9, [0.52, 0.2, 0.08, 0.65], ['Corne du Taureau roux', 160], 'Le sol labouré à coups de corne sur dix pas', 'un aurochs roux aux cornes larges comme une charrette', 'wallow', { war: 1, push: 3 }),
  tarpan: L('l\'Étalon gris', 4, 7, [0.6, 0.62, 0.68, 0.7], ['Crins de l\'Étalon gris', 110], 'Des traces de sabots lancés au galop, une seule file, sans fer', 'un cheval pommelé que personne n\'a jamais approché', 'paw', { push: 1, init: 3, tame: 1 }),
  elk: L('le Vieux Palmé', 1, 6, [0.42, 0.36, 0.27, 0.7], ['Palmure du Vieux Palmé', 150], 'L\'écorce d\'un saule rongée bien au-dessus d\'un homme', 'un élan gris aux palmes grandes comme des boucliers', 'claw', { war: 1, push: 2 }),
  rat: L('le Roi des rats', 4, 5, [0.6, 0.5, 0.46, 0.75], ['Queue nouée du Roi des rats', 90], 'Un tas de grains rongés, d\'os et de crottes', 'un rat blême, gros comme un chien de ferme, suivi de tous les autres', 'bones', { war: 1, call: 1, venom: 6 }),
  basilisk: L('Œil-de-pierre', 1, 8, [0.5, 0.12, 0.1, 0.45], ['Œil d\'Œil-de-pierre', 180], 'Une mue entière, sèche, longue comme deux hommes', 'un basilic à crête rouge, un œil gris comme un caillou', 'bed', { war: 1, venom: 14 }),
  troll: L('le Vieux des pierres', 1, 9, [0.32, 0.4, 0.24, 0.5], ['Dent du Vieux des pierres', 190], 'Des rochers retournés, trop lourds pour des hommes', 'un troll au dos couvert de mousse', 'stones', { war: 1, push: 2 })
});
export const LGD_KINDS = F(Object.keys(LEGENDS));
const WILD = ['wolf', 'boar', 'bear', 'stag'], BASE = { wolf: 'Loup', boar: 'Sanglier', bear: 'Ours', stag: 'Cerf' };

// La fiche de légende d'un être (null : une bête comme les autres).
export const lgdSheet = (n, e) => (e && e.lgd ? LEGENDS[lgdSheet.kind(n, e)] || null : null);
lgdSheet.kind = (n, e) => (e && e.kind) || WILD[n.beastVar & 3];
// « du Vieux Gris », « de l'Ombre », « d'Œil-de-pierre » ; « au », « à l' » avec to.
export function lgdDe(k, to = false) {
  const t = LEGENDS[k].fr;
  if (t.startsWith('le ')) return (to ? 'au ' : 'du ') + t.slice(3);
  return (to ? 'à ' : /^[ŒAEIOUÉ]/.test(t) ? 'd\'' : 'de ') + t;
}
export const lgdCap = (k) => LEGENDS[k].fr[0].toUpperCase() + LEGENDS[k].fr.slice(1);
// Nom affiché : le sien si le héros le connaît (ext.lgd = 2 : on le lui a dit, ou il l'a reconnu à ses signes), sinon « Loup hors d'âge ».
export function lgdName(n, e) {
  if (!e || !e.lgd) return ''; const k = lgdSheet.kind(n, e);
  return !LEGENDS[k] ? '' : e.lgd > 1 ? lgdCap(k) : `${BASE[k] || faunaName(k)} hors d'âge`;
}
lgdName.base = (k) => BASE[k] || faunaName(k);
// Sa dépouille dans un sac (lgd_wolf…), et la fiche de l'objet au format d'inventory.itemInfo (null : autre objet).
export const lgdTrophy = (k) => 'lgd_' + k;
const ICON = { claw: 'antler', paw: 'bones', wallow: 'tusk', bones: 'pelt', feather: 'pelt', bed: 'hide', stones: 'bones' };
export function lgdInfo(key) {
  const k = key.startsWith('lgd_') ? key.slice(4) : '', T = LEGENDS[k]; if (!T) return null;
  return { key, kind: 'material', label: T.tr[0], icon: ICON[T.sh], grams: 900, price: T.tr[1], stats: { Dépouille: 'preuve de la mort ' + lgdDe(k), Valeur: T.tr[1] + ' cuivres' } };
}
// Ce que la bête e ajoute à la dose de sa morsure (branché sur fauna.venomOf.more).
export const lgdVenom = (e) => (e && e.lgd && faunaOf(e) && LEGENDS[e.kind] ? LEGENDS[e.kind].venom : 0);
