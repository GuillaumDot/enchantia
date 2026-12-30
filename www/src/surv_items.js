// www/src/surv_items.js — Les objets de la survie (pur, 0 DOM/Three/aléa, sans autre import que les sacs : lu par le Sac, l'Atelier et l'origine des
// objets avant même que le monde soit branché). La gourde en peau garde son eau dans sa clé : waterskin (vide), waterskin_1 …
// waterskin_4 (pleine : quatre gorgées d'un quart de litre) ; deux gourdes entamées font deux piles, et le sac, la sauvegarde, le sol,
// le troc les gardent telles quelles. Le fil se file à la main (lin, laine ou tendons battus : deux brins par botte), la corde se
// tresse de quatre brins, l'aiguille se taille dans un os. Une gourde se coud à l'aiguille : il en faut une au sac (elle y reste).
// Le sac en peau de bête (hidebag) se fait avec une seule chasse : deux peaux percées au couteau, lacées des tendons de la bête.
import { BAGS, bestBag, wornBag } from './bags.js';
export const SKIN = Object.freeze({ cap: 4, gulp: 50, g0: 300, gw: 250, sip: 60 }); // gorgées ; soif ôtée par gorgée ; grammes à vide, par gorgée ; soif qui fait boire en route
export const isSkin = (k) => k === 'waterskin' || /^waterskin_[1-4]$/.test(k);
export const skinLevel = (k) => (k === 'waterskin' ? 0 : +String(k).slice(10) | 0);
export const skinKey = (l) => (l > 0 ? 'waterskin_' + Math.min(SKIN.cap, l | 0) : 'waterskin');
const mv = (inv, a, b) => { inv[a]--; if (!inv[a]) delete inv[a]; inv[b] = (inv[b] | 0) + 1; };

// Gourdes d'un sac : { n gourdes, water gorgées, room gorgées qui manquent }.
export function skinsIn(inv) {
  let n = 0, w = 0; if (!inv) return { n, water: w, room: 0 };
  for (let l = 0; l <= SKIN.cap; l++) { const c = inv[skinKey(l)] | 0; n += c; w += c * l; }
  return { n, water: w, room: n * SKIN.cap - w };
}
skinsIn.on = (inv) => [1, 2, 3, 4, 0].map(skinKey).find((k) => inv && inv[k] > 0) || ''; // celle qu'on a vraiment à la ceinture : l'entamée d'abord, comme on boit
// Une gorgée, prise à la gourde la moins pleine (on finit celle qu'on a entamée). true si l'on a bu.
export function sipFrom(inv) {
  if (!inv) return false;
  for (let l = 1; l <= SKIN.cap; l++) { const k = skinKey(l); if ((inv[k] | 0) > 0) { mv(inv, k, skinKey(l - 1)); return true; } }
  return false;
}
// Remplit les gourdes du sac, au plus max gorgées (la plus pleine d'abord : vite prête). Retourne les gorgées versées.
export function fillIn(inv, max = 1e9) {
  let g = 0; if (!inv) return 0;
  for (let l = SKIN.cap - 1; l >= 0; l--) {
    const k = skinKey(l);
    while ((inv[k] | 0) > 0 && g + SKIN.cap - l <= max) { mv(inv, k, skinKey(SKIN.cap)); g += SKIN.cap - l; }
  }
  return g;
}

const FR = { thread: 'Fil', sinew: 'Tendons', needle: 'Aiguille en os', rope: 'Corde', ...Object.fromEntries(Object.keys(BAGS).map((k) => [k, BAGS[k].fr])) };
const USE = { thread: 'coudre une gourde, recoudre habits et plaies, tresser une corde', sinew: 'se battent et se filent : un fil solide', needle: 'coudre une gourde, recoudre une plaie (reste au sac)', rope: 'lier, hisser, attacher', ...Object.fromEntries(Object.keys(BAGS).map((k) => [k, BAGS[k].use])) };
const KIND = { thread: 'material', sinew: 'material', needle: 'tool', rope: 'material' }, GR = { thread: 20, sinew: 80, needle: 10, rope: 600, satchel: 900, hidebag: 1400, basket: 1800, pack: 1900, bigpack: 3200 };
// Fiche d'un objet de la survie au format d'inventory.itemInfo, ou null.
export function survInfo(key) {
  if (isSkin(key)) {
    const l = skinLevel(key), lab = l >= SKIN.cap ? ' (pleine)' : l ? ` (${l}/${SKIN.cap})` : ' (vide)';
    return { key, kind: 'tool', label: 'Gourde en peau' + lab, icon: 'waterskin', grams: SKIN.g0 + l * SKIN.gw, ...(l ? { use: 'Boire' } : {}),
      stats: { Eau: `${l}/${SKIN.cap} gorgées`, Gorgée: 'Soif −' + SKIN.gulp, Remplir: 'à une rivière ou à un puits' } };
  }
  if (!FR[key]) return null;
  const b = BAGS[key]; if (b) return { key, kind: 'armor', slot: 'bag', label: b.fr, icon: key, grams: GR[key], stats: { Cases: b.w * b.h, Port: b.use } }; // un sac se porte, comme une armure
  return { key, kind: KIND[key], label: FR[key], icon: key, grams: GR[key], stats: { Usage: USE[key] } };
}

// Fabriquer à la main : prend inp au sac de i (rend ce qui n'est qu'un outil : l'aiguille), ajoute n out. { ok, out, n } ou { ok: false, reason }.
export function makeSew(s, i, out, inp, n = 1, keep = '') {
  const e = s.ext[i], inv = e && e.inv; if (!inv) return { ok: false, reason: 'materials' };
  for (const k in inp) if ((inv[k] | 0) < inp[k]) return { ok: false, reason: 'materials' };
  for (const k in inp) if (k !== keep) { inv[k] -= inp[k]; if (!inv[k]) delete inv[k]; }
  inv[out] = (inv[out] | 0) + n; wornBag.gain(e, out);
  return { ok: true, out, n };
}
const V = (out, inp, n, tag, keep) => ({ out, inp, n, ...(tag ? { tag } : {}), make: (s, i) => makeSew(s, i, out, inp, n, keep) });
// Recettes de l'Atelier (craft_book.recipeBook) : même forme que les siennes.
export const SEW_BOOK = Object.freeze([
  { id: 'thread', cat: 'material', label: 'Fil', bench: 'hand', icon: 'thread', note: 'Filé au fuseau : deux brins par botte',
    vars: [V('thread', { flax: 1 }, 2, 'Lin'), V('thread', { wool: 1 }, 2, 'Laine'), V('thread', { sinew: 1 }, 2, 'Tendons')] },
  { id: 'rope', cat: 'material', label: 'Corde', bench: 'hand', icon: 'rope', vars: [V('rope', { thread: 4 }, 1)] },
  { id: 'needle', cat: 'tool', label: 'Aiguille en os', bench: 'hand', icon: 'needle', note: 'Taillée dans un os : deux par os', vars: [V('needle', { bones: 1 }, 2)] },
  { id: 'waterskin', cat: 'tool', label: 'Gourde en peau', bench: 'hand', icon: 'waterskin', note: 'Cousue à l\'aiguille, qui reste au sac. Vide : à remplir à l\'eau',
    vars: [V('waterskin', { hide: 1, thread: 2, needle: 1 }, 1, 'Peau', 'needle'), V('waterskin', { pelt: 1, thread: 2, needle: 1 }, 1, 'Fourrure', 'needle')] },
  { id: 'hidebag', cat: 'tool', label: 'Sac en peau de bête', bench: 'hand', icon: 'hidebag', note: 'Percé au couteau, lacé de tendons : ni fil ni aiguille',
    vars: [V('hidebag', { hide: 2, sinew: 1 }, 1, 'Peaux'), V('hidebag', { pelt: 2, sinew: 1 }, 1, 'Fourrures'), V('hidebag', { hide: 1, pelt: 1, sinew: 1 }, 1, 'Peau et fourrure')] },
  { id: 'satchel', cat: 'tool', label: 'Besace', bench: 'hand', icon: 'satchel', note: 'Dix-huit cases, en bandoulière',
    vars: [V('satchel', { hide: 2, thread: 3, needle: 1 }, 1, 'Peau', 'needle'), V('satchel', { pelt: 2, thread: 3, needle: 1 }, 1, 'Fourrure', 'needle')] },
  { id: 'basket', cat: 'tool', label: 'Hotte d\'osier', bench: 'hand', icon: 'basket', note: 'Tressée : trente cases, au dos', vars: [V('basket', { reed: 6, branch: 2 }, 1, 'Roseaux')] },
  { id: 'pack', cat: 'tool', label: 'Sac à dos', bench: 'hand', icon: 'pack', note: 'Quarante cases, au dos', vars: [V('pack', { leather: 3, thread: 4, needle: 1 }, 1, 'Cuir', 'needle'), V('pack', { hide: 4, thread: 4, needle: 1 }, 1, 'Peau', 'needle')] },
  { id: 'bigpack', cat: 'tool', label: 'Grand ballot', bench: 'hand', icon: 'bigpack', note: 'Cuir sur une armature de bois : cinquante cases', vars: [V('bigpack', { leather: 4, branch: 4, rope: 2 }, 1, 'Cuir')] }
]);
// Un sac sur soi, quel qu'il soit (bags.js).
export const hasBag = (inv) => !!bestBag(inv);
// Ce qui manque à ce sac pour en lacer un : { skin peaux, sinew tendons, vi variante faisable de la recette hidebag, -1 sinon }.
hasBag.need = (inv = {}) => {
  const h = inv.hide | 0, p = inv.pelt | 0, t = inv.sinew | 0;
  return { skin: Math.max(0, 2 - h - p), sinew: t > 0 ? 0 : 1, vi: t < 1 || h + p < 2 ? -1 : h >= 2 ? 0 : p >= 2 ? 1 : 2 };
};
// Où trouver ce qui manque (craft_book.whereOf).
export const SEW_WHERE = Object.freeze([[/^thread$/, 'Filer lin, laine ou tendons (à la main)'], [/^sinew$/, 'Dépecer une bête'], [/^needle$/, 'Tailler un os (à la main)'], [/^bones$/, 'Dépecer une bête (traque)']]);
