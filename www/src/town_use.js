// www/src/town_use.js — À quoi sert chaque bâtiment d'un bourg (pur). Un bourg loge autant de foyers que la scène peut en montrer
// (USE.CAP : chaque humain riggé visible coûte ~15 draw calls ; hameaux et villages : tous leurs logis) ; ses autres bâtiments ne
// sont pas des maisons vides : grenier du bourg près de la place, entrepôts du marché ou du port, ateliers des artisans, granges en
// lisière quand le bourg a des champs, remises au fond des masures. Lu par town_life (foyers, artisans), interiors (pièce et
// meubles), locks (serrures). Rien ni personne là par hasard : un atelier a son artisan (ext.atel), le grenier garde le grain du bourg.
import { hf } from './settle_grid.js';

export const USE = Object.freeze({
  CAP: Object.freeze({ city: 13, town: 8, village: 99, hamlet: 99 }), // foyers logés (avant : 10, 6, 5, 3)
  FR: Object.freeze({ workshop: 'Atelier', granary: 'Grenier', store: 'Entrepôt', barn: 'Grange', shed: 'Remise' }),
  CRAFT: Object.freeze(['sabotier', 'tanneur', 'tonnelier', 'charpentier', 'potier', 'cordier', 'vannier', 'sellier', 'chandelier', 'boisselier'])
});

// Les logis du bourg, dans l'ordre où town_life y installe les foyers : bâtiments à fonction d'abord (taverne, forge…), puis maisons.
export function homesOf(t) {
  const n = USE.CAP[t.kind] | 0; if (!n) return [];
  const fn = (l) => l.loc || l.shop, top = (l) => !fn(l) && l.tier === 2, nob = t.lots.find((l) => l.q === 'noble' && !fn(l)); // la demeure noble (crown.manor) d'abord
  const man = t.lots.filter(top).sort((a, b) => (b === nob) - (a === nob)).slice(0, 2); // deux demeures au plus : le reste des beaux quartiers reste aux foyers ordinaires
  return [...t.lots.filter(fn), ...man, ...t.lots.filter((l) => !fn(l) && !man.includes(l))].slice(0, n);
}

// Donne un usage (l.use) à chaque bâtiment sans foyer. Appelé une fois, après le tracé des bourgs (settlement.js).
export function useLots(towns) {
  for (const t of towns) {
    if (!USE.CAP[t.kind]) continue;
    const homes = new Set(homesOf(t)), rest = t.lots.filter((l) => !homes.has(l) && !l.loc && !l.shop);
    if (!rest.length) continue;
    const d = (l) => Math.hypot(l.x - t.x, l.y - t.y) / Math.max(1, t.r), trade = !!(t.spots && t.spots.harbor) || !!t.market || t.kind === 'city';
    rest.sort((a, b) => d(a) - d(b))[0].use = 'granary'; // le grenier du bourg : au plus près de la place (economy : réserves du bourg)
    let shops = Math.ceil(homes.size / 2); // un atelier pour deux foyers : il y a quelqu'un pour y travailler (town_life.crafts)
    for (const l of rest) {
      if (l.use) continue;
      const h = hf(l.x * 7 + 3, l.y, 0x5e1), r = d(l);
      l.use = l.kind === 'shack' ? 'shed'
        : shops > 0 && r < 0.8 ? (shops--, 'workshop')
        : r > 0.7 ? (t.farms.length && h < 0.6 ? 'barn' : 'stable') // en lisière : grange côté champs, écurie
        : trade || h < 0.5 ? 'store' : 'shed'; // près du marché ou des quais : entrepôts
      if (l.use === 'workshop') l.craft = USE.CRAFT[(h * 997 | 0) % USE.CRAFT.length];
    }
  }
}
// Les trois premiers ateliers restés libres (les grandes salles ont pris les leurs) habillent le bourg : tailleur, tisserand, teinturier (textile_day.js)
useLots.cloth = (towns) => { for (const t of towns) t.lots.filter((l) => l.use === 'workshop' && !l.part).slice(0, 3).forEach((l, k) => { l.craft = ['tailleur', 'tisserand', 'teinturier'][k]; l.acc = ['prop_tailor', 'prop_loom', 'prop_dye_vat'][k]; }); }; // acc : son poste devant la porte (town_solid.dress)
useLots.count = (t) => t.lots.reduce((n, l) => n + (l.use ? 1 : 0), 0);
