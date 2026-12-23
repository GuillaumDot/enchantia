// www/src/cart_body.js — La caisse et l'essieu s'usent, eux aussi (pur, 0 DOM/Three/aléa). À côté des roues (cart_wear.js : c.wr, c.wh),
// chaque case roulée fatigue la caisse (c.bd, 0 à 100 : planches fendues, clous qui lâchent, ridelles perdues), plus en charge, dans la
// boue, sur le bas-côté, et d'un coup quand elle verse ; une roue cassée qu'on traîne l'ébranle. L'essieu se dessèche (c.dry, 0 à 100) :
// graissé, il ménage les roues ; sec, il grince et les use presque deux fois plus vite. Une caisse à bout, ou une vieille caisse
// sur une mauvaise case, casse son essieu (c.bk = minutes depuis la panne) : l'attelage reste sur place tant que personne ne l'a remonté
// (cart_care.js, cart_rescue.js). Une caisse fatiguée porte moins (roomOf). c.pt : rapiécée de planches neuves, tant que le charron ne
// l'a pas reprise. Vieilles parties : champs absents, tout est neuf.
export const BODY = Object.freeze({ max: 100, base: 0.011, mud: 0.005, side: 0.04, load: 0.0004, hub: 0.1, tip: 22, brk: 0.000012, old: 30,
  dry: 0.05, wet: 0.008, grind: 65, tired: 35, frail: 70, haul: 0.65 });
// caisse, par case : sol ferme, par point de boue, bas-côté, par unité chargée, roue cassée traînée ; quand elle verse ; risque de base
// que l'essieu cède et usure où il commence à compter ; essieu : par case, par point de boue ; il grince ; caisse fatiguée, à bout ;
// part de la charge qu'une caisse à bout porte encore.
const r1 = (v) => Math.round(v * 1000) / 1000;

// Ce que l'essieu fait à l'usure des roues : 0,85 bien graissé, 1,65 à sec.
export const dryK = (c) => 0.85 + (c.dry || 0) / 125;
// Risque que l'essieu cède en entrant sur une case (0..1) : rien sur une caisse saine.
export function snapRisk(c, mud, ld, side) {
  const o = (c.bd || 0) - BODY.old; return o <= 0 ? 0 : BODY.brk * o * (1 + mud / 8) * (side ? 3 : 1) * (0.6 + ld / 45) * (1 + (c.dry || 0) / 100);
}
// Après chaque case roulée (cart_wear.wearStep) : la graisse s'en va, la caisse fatigue. roll : tirage 0..1 (2 : pas ici, il tient encore
// jusqu'à la sortie du passage). Vrai si l'essieu vient de casser.
export function bodyStep(c, mud, ld, side, roll) {
  c.dry = Math.min(100, r1((c.dry || 0) + BODY.dry + mud * BODY.wet));
  c.bd = r1((c.bd || 0) + BODY.base + mud * BODY.mud + (side ? BODY.side : 0) + ld * BODY.load + (c.wh === 2 ? BODY.hub : 0));
  if (roll > 1 || (c.bd < BODY.max && roll >= snapRisk(c, mud, ld, side))) { c.bd = Math.min(c.bd, BODY.max); return false; }
  c.bd = Math.min(c.bd, 95); c.bk = 1; return true;
}
// Ce que la caisse porte encore, sur `full` unités.
export const roomOf = (c, full) => ((c.bd || 0) >= BODY.frail ? Math.floor(full * BODY.haul) : full);
// Son état en mots ('' : rien à redire).
export function bodyText(c) {
  if (c.bk > 0) return 'à terre, l\'essieu rompu';
  const b = c.bd || 0;
  return b >= BODY.frail ? 'disloquée, la caisse tient par des cordes' : (c.dry || 0) >= BODY.grind ? 'à sec de graisse, l\'essieu crie' : b >= BODY.tired ? 'branlante, des planches ont lâché' : '';
}
