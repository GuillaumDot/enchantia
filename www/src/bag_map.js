// www/src/bag_map.js — Carte du Sac (pur) : une case = un kilo. Un objet occupe autant de cases que sa pile pèse (au moins une),
// en un bloc lisible (2 kg = 2×1, 4 kg = 2×2…) ; les cases libres sont la force qui reste : jusqu'à la charge du corps, à l'aise,
// puis « chargé » jusqu'à une fois et demie (le pas ralentit), au-delà « surchargé » (mêmes seuils que la jauge, ui_inv_doll.js).

export const KG_CELL = 1000; // grammes par case
const SHAPES = [null, [1, 1], [2, 1], [3, 1], [2, 2], [3, 2], [3, 2], [4, 2], [4, 2], [3, 3]]; // cases -> [largeur, hauteur]

// Bloc d'une pile de `grams` : { cells (kilos arrondis, 1 au moins), w, h } ; au-delà de 9 kg, 3×3 et le poids écrit dessus.
export function tileOf(grams) {
  const cells = Math.max(1, Math.round((grams | 0) / KG_CELL)), s = SHAPES[Math.min(9, cells)];
  return { cells, w: s[0], h: s[1] };
}

// items = [{ key, grams, n }] (listInventory) ; capKg = charge que le corps porte (getPhysique().carryKg).
// -> { tiles: [{ key, cells, w, h, kg }], used (cases dessinées), cap, max (1,5 × cap), free (cases libres jusqu'à max),
//      heavyAt (= cap : première case « chargé »), over (kg au-delà de max) }
export function bagMap(items, capKg) {
  let used = 0, grams = 0;
  const tiles = (items || []).map((r) => {
    const g = (r.grams | 0) * Math.max(1, r.n | 0), t = tileOf(g);
    used += t.w * t.h; grams += g;
    return { key: r.key, cells: t.cells, w: t.w, h: t.h, kg: Math.round(g / 100) / 10 };
  });
  const cap = Math.max(0, Math.round(capKg || 0)), max = Math.round(cap * 1.5);
  return { tiles, used, cap, max, free: Math.max(0, max - used), heavyAt: cap, over: Math.max(0, Math.round(grams / 100 - max * 10) / 10) };
}
