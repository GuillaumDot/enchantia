// www/src/zone_craft.js — Ce qu'on fait des matières des zones (pur, 0 DOM/Three/aléa) : aucune n'est là pour rien. L'argile cuit en briques et le
// calcaire en chaux, les deux font un mur ; le silex arme des flèches et un briquet ; le soufre et la graisse, un baume ; le coke fond l'acier
// (forge_work.smelt le prend tout seul) ; le cristal vitre une lanterne ; le basalte fait la meule d'un moulin et les murs d'un château ;
// l'orichalque trempe les lames (forge_parts.COATS). L'or les dore. Recettes de l'Atelier : même forme que craft_book.
//   RES_BOOK, RES_WHERE (craft_book) ; MADE (origin : de quoi c'est fait) ; clayMenu, clayDig (l'argile d'une berge, survival.useEnv)
import { getNpc, setNpc } from './state.js';
import { makeSew } from './surv_items.js';
import { bankAt, clayAct } from './zone_res.js';
import { variantOf } from './zone_canon.js'; import { hf } from './settle_grid.js';
import { GOOD } from './zone_goods.js';
import { emitSound } from './npc_sense.js';

const V = (out, inp, n, tag, keep) => ({ out, inp, n, ...(tag ? { tag } : {}), make: (s, i) => makeSew(s, i, out, inp, n, keep) });
const R = (id, cat, label, bench, icon, note, vars) => ({ id, cat, label, bench, icon, note, vars });
export const RES_BOOK = Object.freeze([
  R('brick', 'material', 'Briques', 'fire', GOOD.brick.icon, 'Moulées, séchées, cuites au feu de branches', [V('brick', { clay: 2, branch: 1 }, 2)]),
  R('lime', 'material', 'Chaux', 'fire', GOOD.lime.icon, 'Le calcaire cuit une nuit devient chaux', [V('lime', { limestone: 2, branch: 1 }, 2)]),
  R('wall_brick', 'build', 'Mur maçonné', 'stone', 'build', 'Le mur en pierre, sans carrière', [V('wall_stone', { brick: 4, lime: 1 }, 1, 'Briques'), V('wall_stone', { limestone: 4, lime: 1 }, 1, 'Calcaire')]),
  R('castle_basalt', 'build', 'Mur du château', 'stone', 'build', 'Le basalte ne craint ni bélier ni gel', [V('castle_wall', { basalt: 4, lime: 1 }, 1, 'Basalte')]),
  R('mill_basalt', 'build', 'Moulin à bras', 'stone', 'build', 'Une meule de basalte mord sans s\'user', [V('mill', { basalt: 3, plank: 6 }, 1, 'Basalte')]),
  R('arrow_flint', 'ammo', 'Flèches à pointe de silex', 'hand', 'arrow', 'Ni forge ni établi : dix par botte', [V('arrow', { flint: 1, branch: 2, feather: 1 }, 10)]),
  R('firesteel', 'tool', 'Briquet', 'hand', GOOD.firesteel.icon, GOOD.firesteel.say, [V('firesteel', { flint: 1, ingot_iron: 1 }, 1)]),
  R('sulfur_balm', 'care', 'Baume soufré', 'fire', 'care', GOOD.sulfur_balm.say, [V('sulfur_balm', { sulfur: 1, fat: 1 }, 2)]),
  R('steel_coke', 'material', 'Lingot d\'acier au coke', 'forge', 'ingot:steel', 'Moitié moins de charge que le charbon', [V('ingot_steel', { ingot_iron: 2, coke: 1 }, 1, 'Coke'), V('ingot_iron', { ore_iron: 2, coke: 1 }, 1, 'Fer')]),
  R('ingot_orichalc', 'material', 'Lingot d\'orichalque', 'forge', GOOD.ingot_orichalc.icon, GOOD.ingot_orichalc.say, [V('ingot_orichalc', { ore_orichalc: 3, ingot_steel: 1, coke: 2 }, 1)]),
  R('lantern', 'tool', 'Lanterne', 'forge', 'campfire', 'Vitrée de cristal : ni vent ni pluie', [V('lantern', { crystal: 1, ingot_iron: 2 }, 1)])
]);
const land = (z) => variantOf.of(hf.seed, z).name; // le nom que porte ce pays dans ce monde-ci : celui de la carte et des annonces
export const RES_WHERE = Object.freeze([[/^clay$/, `Berges des rivières, ${land(1)} (à la main)`], [/^limestone$/, `Casser la roche, ${land(1)} (pioche)`], [/^flint$/, `Roches et filons, ${land(3)}`], [/^sulfur$/, `Filons, ${land(3)} et ${land(5)}`],
  [/^coke$/, `Filons, ${land(4)}, ou un forgeron de là-bas`], [/^basalt$/, `Casser la roche, ${land(5)} (pioche)`], [/^crystal$/, `Filons, ${land(4)}`], [/^ore_orichalc$/, `Filons, ${land(5)}`], [/^ore_(silver|gold)$/, `Filons, ${land(4)}`], [/^ore_starsteel$/, `Filons, ${land(5)}`],
  [/^(brick|lime)$/, `À cuire soi-même (Atelier), ou un maçon, ${land(1)}`], [/^(firesteel|sulfur_balm)$/, 'À faire soi-même (Atelier)'], [/^ingot_orichalc$/, 'Fondre l\'orichalque à la forge']]);
export const MADE = Object.freeze(Object.fromEntries(RES_BOOK.filter((r) => GOOD[r.vars[0].out] || r.id === 'lantern').map((r) => [r.vars[0].out, Object.freeze({ inp: r.vars[0].inp, bench: r.bench })])));

// À la berge : « Prendre de l'argile » quand elle en porte (useEnv.menu, useEnv.more). À pleines mains : aucun outil.
export function clayMenu(s, i, k, m, x, y) { if (k === 'water' && bankAt(s, x, y)) m.push({ k: 'clay', label: 'Prendre de l\'argile' }); }
const N = {};
export function clayDig(s, i, it, o) {
  if (o !== 'clay' || !it) return null; const r = clayAct(s, it.x, it.y); if (!r) return { ok: false, text: 'Plus que du sable : la berge se refera.' };
  const e = s.ext[i], inv = e.inv || (e.inv = {}), n = getNpc(s, i, N); inv.clay = (inv.clay | 0) + r.got; setNpc(s, i, { fatigue: Math.min(255, n.fatigue + 8) }); emitSound(s, it.x, it.y, 5, 'work', i);
  return { ok: true, text: `+ ${r.got} argile — la terre colle aux mains`, clip: 'loot_chest', loot: { clay: r.got } };
}

// Le maçon d'un bourg fait ce que fait le héros, avec les mêmes recettes : un jour il tire du pays sa matière (l'argile des berges, le calcaire
// du Foyer, le basalte de la Frontière), un autre il la cuit sur un feu de branches prises au bois du bourg (barter_day.setAside, qui la lui fait
// payer). Il vend ses briques, sa chaux ou son basalte comme les autres leur part. { k, n, raw, q, fire } ou null (rien à tirer, ou assez d'avance).
const EARTH = Object.freeze([null, ['clay', 'limestone'], ['clay', 'limestone'], ['clay'], null, ['basalt']]), KILN = Object.freeze({ clay: 'brick', limestone: 'lime' }), HEAP = 6;
clayDig.mason = (inv, z, h) => {
  const L = EARTH[z]; if (!L) return null; const has = (k) => (inv && inv[k]) | 0;
  for (let m = 0; m < L.length; m++) { const raw = L[(h + m) % L.length], k = KILN[raw]; if (!k) return has(raw) < HEAP ? { k: raw, n: 2 } : null; const v = RES_BOOK.find((r) => r.id === k).vars[0], q = v.inp[raw]; if (has(k) >= HEAP) continue; return has(raw) >= q ? { k, n: v.n, raw, q, fire: v.inp.branch } : { k: raw, n: 2 }; }
  return null;
};
