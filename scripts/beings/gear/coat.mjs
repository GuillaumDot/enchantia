// scripts/beings/gear/coat.mjs — L'habillage commun des fiches d'objets : item() complète une fiche (teinte, peinture par défaut de
// chaque matière), skin { tag | matière : (c, P) -> couleur } remplace une peinture. Une pièce de matière « steel » est peinte en gris
// clair neutre et prend la couleur de la matière de l'objet (bronze, fer, acier…) ; les autres portent leur vraie couleur.
export const ASH = 0x8a6a44, OAK = 0x6b4c30, DARKWOOD = 0x4b3524, LEATHER = 0x5a3a24, BLACK = 0x33241a, LINEN = 0x9a8c70, HEMP = 0x8d7850;
const BASE = {
  steel: (c, P) => P.steel(c), iron: (c, P) => P.iron(c), brass: (c, P) => P.brass(c), leather: (c, P) => P.leather(c),
  wood: (c, P) => P.wood(c, P.hex(ASH), { seed: c.part, hand: c.tag === 'haft' }),
  canvas: (c, P) => P.canvas(c), cloth: (c, P) => P.canvas(c, P.hex(0x5c4438)),
  wicker: (c, P) => P.lum(P.hex(0xa07c48), 0.45 + 0.75 * P.wicker(c.u, c.v)),
  cord: (c, P) => P.lum(P.hex(0xd6c6a0), 0.68 + 0.55 * P.fract(c.v * 160 + c.s * 2)),
  horn: (c, P) => P.lum(P.hex(0xb59a72), 0.7 + 0.4 * P.fbm(c.x * 40, c.y * 160, c.z * 40, 2)),
  glass: (c, P) => P.lum(P.hex(0xf2c060), 0.8 + 0.3 * P.fbm(c.x * 30, c.y * 30, c.z * 30, 2)),
  bone: (c, P) => P.lum(P.hex(0xcfc4a4), 0.75 + 0.3 * P.fbm(c.x * 50, c.y * 50, c.z * 50, 3))
};
const SKIN = { // peintures par étiquette, communes à toutes les fiches
  grip: (c, P) => P.wrap(c, P.hex(0x4a3020)),
  blade: (c, P) => P.steel(c, { edge: 1.35, fuller: 1 }),
  head: (c, P) => P.steel(c, { edge: 1.3, hammer: 1.25 }),
  flange: (c, P) => P.steel(c, { edge: 1.4, hammer: 1.1 }),
  spike: (c, P) => P.steel(c, { edge: 1.4, hammer: 1.1 }),
  barb: (c, P) => P.steel(c, { edge: 1.4, hammer: 1.1 }),
  beak: (c, P) => P.steel(c, { edge: 1.35, hammer: 1.2 }),
  point: (c, P) => P.steel(c, { edge: 1.35, hammer: 1.1 }),
  tang: (c, P) => P.steel(c, { edge: 0.9, base: 0.68, hammer: 1.3 }),
  scab: (c, P) => P.leather(c, P.hex(0x3d2a1d)),
  string: BASE.cord
};
export const wood = (h, o = {}) => (c, P) => P.wood(c, P.hex(h), { seed: c.part, hand: c.tag === 'haft', ...o });
export const hide = (h, o) => (c, P) => P.leather(c, P.hex(h), o);
export const wrap = (h, turns = 9) => (c, P) => P.wrap(c, P.hex(h), { turns });
// fiche : { key, family, tex (case de l'atlas, texels), tris (budget), parts(K), skin, tint, sheath, points }
export function item(key, family, tex, tris, parts, o = {}) {
  const skin = o.skin || {};
  return { key, family, tex, tris, parts, tint: (tag, mat) => mat === 'steel', ...o, paint: (c, P) => (skin[c.tag] || SKIN[c.tag] || skin[c.mat] || BASE[c.mat] || BASE.wood)(c, P) };
}
export const scabbard = (o = {}) => ({ tris: 300, parts: (K) => { K.scabbard(o); } });
