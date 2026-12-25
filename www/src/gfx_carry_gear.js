// www/src/gfx_carry_gear.js — Sacs, outils et fardeaux portés, en volumes simples (mêmes règles que gfx_carry_kit.js : pièces en
// repère local, +Y vers le haut ou vers le fer, fusionnées par os). Sacs centrés, face contre le corps vers +Z. Objets de ceinture :
// origine au passant, ce qui pend descend (bourse, gourde, couteau), ce qui se glisse dans la ceinture a le fer en haut (hachette,
// marteau, faucille, torche). Longs objets centrés (sanglés au sac). Fardeaux du dessus : origine au pied, couchés le long de X.
import { gearPack } from './gear_pack.js';
import { GEAR_DATA } from './gear_data.js';
import { put, place, BOX, CYL, SPH, TOR, KC, METAL, armParts } from './gfx_carry_kit.js';

const PI = Math.PI, IRON = METAL.iron;
const B = {
  satchel: (L) => { put(L, BOX(), KC.leather, 0, 0, 0, 0.28, 0.22, 0.09); put(L, BOX(), KC.leather2, 0, 0.07, 0.03, 0.29, 0.1, 0.05, 0.25); put(L, SPH(5, 4), METAL.bronze, 0, 0.02, 0.05, 0.015, 0.015, 0.01, 0, 0, 0, 1); },
  pack: (L) => { put(L, BOX(), 0x7a6a50, 0, 0, 0, 0.34, 0.42, 0.2); put(L, BOX(), 0x6a4a30, 0, 0.17, -0.005, 0.35, 0.16, 0.21, 0.08); put(L, BOX(), KC.leather2, 0, -0.03, -0.1, 0.2, 0.18, 0.04);
    for (const x of [-0.11, 0.11]) put(L, BOX(), KC.leather2, x, 0, 0.1, 0.04, 0.44, 0.012); },
  big: (L) => { put(L, SPH(9, 7), KC.linen, 0, 0, 0, 0.27, 0.36, 0.19); put(L, BOX(), 0x585040, 0, -0.18, 0.02, 0.42, 0.2, 0.26);
    for (const y of [-0.12, 0.12]) put(L, TOR(0.08, 14), KC.rope, 0, y, 0, 0.26, 0.2, 0.5, PI / 2, 0, 0); put(L, CYL(8, 0.09, 0.09), 0x5a3a32, 0, 0.38, 0, 1, 0.5, 1, 0, 0, PI / 2); },
  hidebag: (L) => { put(L, SPH(9, 7), 0x6a5138, 0, -0.03, 0, 0.17, 0.2, 0.1); put(L, SPH(7, 5), 0x7d6244, 0, 0.17, 0, 0.09, 0.06, 0.06); put(L, TOR(0.14, 10), KC.rope, 0, 0.14, 0, 0.07, 0.05, 0.1, PI / 2, 0, 0); }, // sac en peau : poche de fourrure, col froncé d'un tendon
  basket: (L) => { put(L, CYL(10, 0.2, 0.14), KC.straw, 0, 0, 0, 1, 0.55, 1); put(L, TOR(0.12, 14), 0x6e5c3a, 0, 0.27, 0, 0.2, 0.2, 0.2, PI / 2, 0, 0);
    for (let k = 0; k < 4; k++) put(L, SPH(6, 5), k & 1 ? 0x4e6a2e : 0x7a5a32, Math.cos(k * 1.6) * 0.09, 0.28, Math.sin(k * 1.6) * 0.09, 0.06, 0.05, 0.06); },
  roll: (L, o) => { const l = o.long ? 0.62 : 0.5, r = o.long ? 0.07 : 0.085; put(L, CYL(8, r, r), o.long ? 0x5a5040 : 0x5a3a32, 0, 0, 0, 1, l, 1, 0, 0, PI / 2);
    for (const x of [-l / 3, l / 3]) put(L, TOR(0.12, 10), KC.leather2, x, 0, 0, r * 1.05, r * 1.05, r * 1.05, 0, PI / 2, 0); },
  purse: (L, o) => { const k = o.big ? 1.4 : 1; put(L, SPH(7, 5), KC.leather, 0, -0.06 * k, 0, 0.045 * k, 0.055 * k, 0.035 * k); put(L, CYL(5, 0.012, 0.012), KC.rope, 0, -0.005, 0, 1, 0.03, 1); },
  purse_big: (L) => B.purse(L, { big: 1 }),
  flask: (L) => { put(L, SPH(7, 6), 0x7a6444, 0, -0.1, 0, 0.05, 0.055, 0.045); put(L, SPH(6, 5), 0x7a6444, 0, -0.035, 0, 0.03, 0.032, 0.03); put(L, CYL(5, 0.01, 0.012), KC.dark, 0, -0.005, 0, 1, 0.03, 1); },
  skin: (L) => { put(L, SPH(8, 6), KC.leather, 0, -0.11, 0, 0.065, 0.085, 0.04); put(L, CYL(6, 0.014, 0.02), KC.leather2, 0, -0.02, 0, 1, 0.04, 1); put(L, CYL(5, 0.012, 0.012), KC.wood, 0, 0.005, 0, 1, 0.025, 1); }, // gourde en peau : outre plate, col lié, bouchon de bois
  torch: (L) => { put(L, CYL(6, 0.015, 0.018), KC.wood, 0, 0.05, 0, 1, 0.42, 1); put(L, CYL(7, 0.032, 0.026), 0x2a2018, 0, 0.29, 0, 1, 0.1, 1); },
  lantern: (L) => { put(L, BOX(), 0x2a2420, 0, -0.06, 0, 0.12, 0.012, 0.12); put(L, BOX(), 0xf2c060, 0, -0.14, 0, 0.09, 0.15, 0.09); put(L, CYL(6, 0.07, 0.05), 0x2a2420, 0, -0.23, 0, 1, 0.04, 1);
    for (const d of [-1, 1]) for (const e of [-1, 1]) put(L, BOX(), 0x2a2420, d * 0.05, -0.14, e * 0.05, 0.012, 0.16, 0.012); put(L, TOR(0.15, 10, PI), IRON, 0, -0.04, 0, 0.05, 0.05, 0.05); }, // anse à la main, corps pendu dessous
  hatchet: (L) => { place(L, armParts('axe', { met: IRON }), 0, -0.4, 0, 0, 0, 0, 0.62); },
  hammer: (L) => { put(L, CYL(6, 0.015, 0.017), KC.wood, 0, -0.1, 0, 1, 0.36, 1); put(L, BOX(), IRON, 0, 0.1, 0, 0.13, 0.05, 0.05, 0, 0, 0, 1); },
  sickle: (L) => { put(L, CYL(6, 0.016, 0.018), KC.wood, 0, -0.08, 0, 1, 0.14, 1); put(L, TOR(0.06, 10, PI * 1.2), IRON, 0.11, 0.02, 0, 0.12, 0.12, 0.08, 0, 0, 0, 1); },
  tongs: (L) => { for (const d of [-1, 1]) put(L, BOX(), IRON, 0, -0.1, 0, 0.012, 0.4, 0.012, 0, 0, d * 0.05, 1); },
  knife: (L) => { place(L, armParts('dagger', { met: IRON, sh: 1 }), 0, -0.07, 0, PI, 0, 0, 0.8); },
  pickaxe: (L) => { put(L, CYL(6, 0.018, 0.02), KC.wood, 0, 0, 0, 1, 0.9, 1); put(L, BOX(), IRON, 0, 0.42, 0, 0.5, 0.04, 0.035, 0, 0, 0, 1); },
  rod: (L) => { put(L, CYL(5, 0.006, 0.012), 0x6a5a40, 0, 0, 0, 1, 2.1, 1); put(L, TOR(0.2, 8), KC.linen, 0, -0.75, 0.02, 0.03, 0.03, 0.03); },
  staff: (L) => { put(L, CYL(6, 0.02, 0.024), KC.wood, 0, 0, 0, 1, 1.7, 1); },
  shovel: (L) => { put(L, CYL(6, 0.017, 0.018), KC.wood, 0, -0.1, 0, 1, 1, 1); put(L, BOX(), IRON, 0, 0.5, 0, 0.2, 0.26, 0.02, 0, 0, 0, 1); },
  scythe: (L) => { put(L, CYL(6, 0.017, 0.019), KC.wood, 0, 0, 0, 1, 1.6, 1); put(L, TOR(0.04, 12, PI * 0.7), IRON, 0.25, 0.68, 0, 0.32, 0.18, 0.1, 0, 0, PI, 1); },
  pitchfork: (L) => { put(L, CYL(6, 0.017, 0.018), KC.wood, 0, 0, 0, 1, 1.5, 1); put(L, BOX(), IRON, 0, 0.76, 0, 0.16, 0.02, 0.015, 0, 0, 0, 1);
    for (const x of [-0.07, 0, 0.07]) put(L, BOX(), IRON, x, 0.88, 0, 0.012, 0.24, 0.012, 0, 0, 0, 1); },
  hoe: (L) => { put(L, CYL(6, 0.017, 0.019), KC.wood, 0, 0, 0, 1, 1.4, 1); put(L, BOX(), IRON, 0, 0.7, 0.06, 0.13, 0.03, 0.14, 0.3, 0, 0, 1); },
  wood: (L) => { for (let k = 0; k < 6; k++) put(L, CYL(6, 0.035, 0.038), k & 1 ? 0x4e3e2e : 0x5a4a36, 0, 0.04 + (k >> 1) * 0.06, ((k % 2) - 0.5) * 0.08 + (k >> 2) * 0.03, 1, 0.66 + (k % 3) * 0.04, 1, 0, 0, PI / 2);
    put(L, TOR(0.1, 10), KC.rope, 0, 0.1, 0, 0.12, 0.12, 0.12, 0, PI / 2, 0); },
  sack: (L) => { put(L, SPH(8, 6), KC.linen, 0, 0.12, 0, 0.24, 0.13, 0.15); put(L, CYL(5, 0.02, 0.03), KC.rope, 0.24, 0.12, 0, 1, 0.08, 1, 0, 0, PI / 2); },
  hide: (L) => { put(L, CYL(8, 0.1, 0.1), 0x5e4a38, 0, 0.1, 0, 1, 0.56, 1, 0, 0, PI / 2); for (const x of [-0.18, 0.18]) put(L, TOR(0.1, 10), KC.leather2, x, 0.1, 0, 0.105, 0.105, 0.105, 0, PI / 2, 0); }
};
// Pièces d'un objet porté (clé d'objet du sac ou nom de gfx_carry : satchel, pack, big, basket, hidebag, roll, purse, flask…). null si inconnu.
export function gearParts(key, o = {}) { const p = packed(key, o); if (p) return p; const f = B[key]; if (!f) return null; const L = []; f(L, o); return L; }
gearParts.has = (k) => !!B[k];

// L'objet modelé (gear_pack.js) ramené aux conventions ci-dessus : sac et couverture tournés face au corps et centrés en profondeur, outil
// de ceinture le fer juste au-dessus du passant, long objet centré (tranchant vers +X), couteau au fourreau pointe en bas.
const BAGS = { satchel: 1, pack: 1, big: 1, basket: 1, hidebag: 1, roll: 1 }, AT_BELT = { hatchet: 't_hatchet', hammer: 't_hammer', sickle: 't_sickle', tongs: 't_tongs' };
const LONGS = { pickaxe: 't_pick', rod: 't_rod', staff: 'staff', shovel: 't_shovel', scythe: 't_scythe', pitchfork: 'pitchfork', hoe: 't_hoe' }, SAME = { torch: 't_torch', lantern: 't_lantern', purse_big: 'purse' };
function packed(key, o) {
  const k = key === 'roll' && o.long ? 'roll_long' : AT_BELT[key] || LONGS[key] || SAME[key] || key, p = GEAR_DATA[k] ? gearPack(k, { sheath: k === 'knife' ? 1 : 0 }) : null; if (!p) return null;
  const b = GEAR_DATA[k].box;
  if (BAGS[key]) return place([], p, 0, 0, b[5] / 2, 0, PI, 0);
  if (AT_BELT[key]) return place([], p, 0, 0.12 - b[4], 0, 0, PI / 2, 0);
  if (key === 'knife') return place([], p, 0, -0.03, 0, PI, PI / 2, 0);
  if (LONGS[key]) return gearParts.mid(place([], p, 0, 0, 0, 0, key === 'shovel' ? 0 : PI / 2, 0), k);
  return key === 'purse_big' ? place([], p, 0, 0, 0, 0, 0, 0, 1.4) : p;
}
// Pièces d'un long objet, centrées sur sa mi-longueur ; au-delà de 2 m il monte au lieu de traîner par terre.
gearParts.mid = (parts, k) => { const b = GEAR_DATA[k].box, h = (b[4] - b[1]) / 2; return place([], parts, 0, -(b[4] + b[1]) / 2 + Math.max(0, h - 1), 0); };
