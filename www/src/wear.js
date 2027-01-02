// www/src/wear.js — Les couches d'une tenue (pur, rendu seulement), à la façon des emplacements d'un jeu moderne (GTA : dessous,
// dessus, manteau, accessoires) : chaque pièce a sa place et ses voisines permises, rien ne traverse rien. Appelé à la fin de
// npc_look.deriveNpcLook, après garb.js et groom.js : ce qu'on porte pour de vrai (armure, casque, bouclier, arme) gagne sur l'habit
// de tous les jours. Rend aussi L.tk : de combien le corps rentre sous ce qui le couvre, en mètres, par morceau [torse, haut du bras,
// avant-bras et main, cuisse, jambe], pour que la peau ne perce jamais l'étoffe, chez le maigre comme chez le gros (gfx_cloth.js).
// Les habits suivent la même morphologie que le corps (mêmes morphs, human_rig.humanMorphs) : ils s'adaptent, la peau reste dessous.

// Ce que chaque pièce couvre : torse, haut du bras, avant-bras, cuisse, jambe.
export const COVER = Object.freeze({ tunic: [1, 1, 0, 1, 0], vest: [1, 0, 0, 0, 0], robe: [1, 1, 0, 1, 1], tabard: [1, 0, 0, 0, 0], apron: [1, 0, 0, 1, 0], rags: [1, 1, 0, 1, 0],
  gown: [1, 1, 0, 1, 1], surcot: [1, 0, 0, 1, 0], coat: [1, 1, 1, 0, 0], doublet: [1, 1, 1, 0, 0], smock: [1, 1, 1, 1, 0], habit: [1, 1, 1, 1, 1] }); // habits des tailleurs (textile.js)
const ARMOR = [null, [1, 1, 1, 0, 0], [1, 1, 0, 1, 0], [1, 1, 1, 1, 1]]; // gambison, mailles, plates (jambières comprises)
// Surcouches permises par-dessus chaque armure : une tunique ou une robe sur des mailles, les mailles la traversent.
const OVER_OK = [null, /^(none|tabard|apron|vest)$/, /^(none|tabard)$/, /^(none|tabard)$/];
const LIVERY = /^(guard|king|warlord)$/; // ceux qui portent leurs couleurs par-dessus l'armure
const cl = (v) => Math.max(0, Math.min(1, v));

export function wearLook(L) {
  const a = L.armor | 0;
  if (a && !OVER_OK[a].test(L.over || 'none')) L.over = LIVERY.test(L.role) ? 'tabard' : 'none'; // l'armure d'abord
  if (a) L.bare = 0; // pas d'armure à même la peau : une chemise dessous
  if (L.weapon && L.tool && L.tool !== 'lantern') L.tool = null; // une main droite : l'arme ou l'outil
  if (L.off && L.tool === 'lantern') L.tool = null; // une main gauche : le bouclier ou la lanterne
  if (L.back === 'quiver' && L.weapon !== 'wpn_bow') L.back = 'pack'; // carquois sans arc ni arbalète : un sac
  if (L.hair && /^(kettle|nasal|horned|coif|bascinet|greathelm)$/.test(L.head) && /^(wild|curly)$/.test(L.hair.style)) L.hair = { ...L.hair, style: 'short' }; // tignasse rentrée sous le casque
  const fk = cl(((L.fat ?? 100) - 100) / 140), mk = cl(((L.fit ?? 100) - 120) / 100), c = [0, 0, 0, 0, 0];
  for (const v of [COVER[L.over], ARMOR[a]]) if (v) for (let k = 0; k < 5; k++) c[k] = Math.max(c[k], v[k]);
  if (L.gloves) c[2] = 1;
  L.tk = c.map((v, k) => (v ? +((k ? 0.006 + 0.016 * fk + 0.006 * mk : 0.012 + 0.04 * fk + 0.008 * mk) * (a >= 2 && k < 2 ? 1.4 : 1)).toFixed(4) : 0));
  return L;
}
