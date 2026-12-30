// www/src/bags.js — Les sacs (pur, sans import). Un sac est une pièce d'équipement (ext.gear.bag), comme une armure : c'est lui qui donne
// les cases (bag_grid.js) ; sans sac, il ne reste que les poches et la ceinture. Même règle pour le héros et pour chaque habitant.
// look : le sac dessiné au dos (carry.js) ; w, h : ses cases ; role : le sac du métier (outfit.kitOf).
const B = (look, w, h, fr, un, use) => Object.freeze({ look, w, h, fr, un, use });
export const BAGS = Object.freeze({
  satchel: B(1, 6, 3, 'Besace', 'une besace', 'en bandoulière : léger, vite plein'),
  hidebag: B(5, 7, 4, 'Sac en peau de bête', 'un sac en peau de bête', 'au dos : fait d\'une seule chasse'),
  basket: B(4, 6, 5, 'Hotte d\'osier', 'une hotte', 'au dos : haute, pour les longs objets'),
  pack: B(2, 8, 5, 'Sac à dos', 'un sac à dos', 'au dos : de quoi voyager'),
  bigpack: B(3, 10, 5, 'Grand ballot', 'un gros ballot', 'au dos : la charge d\'un marchand')
});
export const POCKETS = Object.freeze({ w: 4, h: 2, fr: 'Poches et ceinture' }), GRID = Object.freeze({ w: 10, h: 5 });
export const ROLE_BAG = Object.freeze({ merchant: 'bigpack', farmer: 'basket', wanderer: 'satchel', scholar: 'satchel', carter: 'satchel', mayor: 'satchel', merc: 'pack', hunter: 'hidebag' });
const KEYS = Object.keys(BAGS), room = (k) => (BAGS[k] ? BAGS[k].w * BAGS[k].h : 0), KG = [[19, 'bigpack'], [8, 'pack'], [2.5, 'satchel']];

export const isBag = (k) => k in BAGS;
// Le plus grand sac d'un inventaire, '' sans sac.
export const bestBag = (inv) => { let b = ''; for (const k of KEYS) if (inv && inv[k] > 0 && room(k) > room(b)) b = k; return b; };
// Le sac porté : celui choisi (gear.bag), aucun si on l'a ôté (null), sinon le plus grand qu'on ait. need : il faut l'avoir pour de bon.
export function wornBag(e, need = true) {
  if (!e || e.bare) return ''; const g = e.gear || {}, inv = e.inv || {};
  if (g.bag === null) return ''; if (isBag(g.bag) && (!need || inv[g.bag] > 0)) return g.bag;
  return bestBag(inv);
}
// « Ôté » (null) ne vaut que tant qu'on a encore un sac à remettre : le prochain sac trouvé ira au dos.
wornBag.clear = (e) => { if (e && e.gear && e.gear.bag === null && !bestBag(e.inv)) delete e.gear.bag; };
// Un sac plus grand que celui du dos y prend sa place, sauf s'il a été ôté exprès.
wornBag.gain = (e, k) => { const g = e && e.gear; if (g && g.bag && isBag(k) && room(k) > room(g.bag)) delete g.bag; };
bestBag.room = room;
// Le plus petit sac qui offre au moins n cases ; le plus grand s'il n'y en a pas d'assez grand.
bestBag.from = (n) => { let b = ''; for (const k of KEYS) if (room(k) >= n && (!b || room(k) < room(b))) b = k; return b || 'bigpack'; };
// Ce que porte au dos un habitant dont le sac n'est pas noté : celui de son métier, ou ce qu'il faut pour kg kilos.
wornBag.guess = (role, kg) => { let b = ROLE_BAG[role] || ''; for (const [q, k] of KG) if (kg >= q) { if (room(k) > room(b)) b = k; break; } return b; };
