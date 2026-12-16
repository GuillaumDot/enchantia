// www/src/gfx_ground_items.js — L'objet seul, posé au sol, se reconnaît : armes couchées (lame au métal de l'objet), bouclier,
// armures pliées, casques, outils, vivres, flacons, soins, torche, corde, coffre, prothèses… Ce qui n'a pas de forme à lui devient
// un ballot ficelé. Mêmes pièces que gfx_ground_kit.js : [forme, couleur, sx, sy, sz, x, y, z, rx, ry, rz, métal].
import { H, TINT, sack } from './gfx_ground_kit.js';
import { armParts } from './arms_shape.js';

const WOOD = 0x7a5a38, GRIP = 0x4a3020, ROPE = 0xd2bc8e, PI = Math.PI;
const tint = (k) => TINT[k.slice(k.lastIndexOf('_') + 1)] || TINT.iron;
const haft = (len, x = 0, r = 0.04) => ['cyl', WOOD, r, len, r, x, 0.03, 0, 0, 0, H];

function blade(len, w, c) { // dague, épée, espadon : lame, garde, fusée, pommeau
  return [['box', c, len, 0.014, w, len / 2 + 0.1, 0.025, 0, 0, 0, 0, 1], ['cone', c, w, w * 1.3, 0.014, len + 0.1 + w * 0.65, 0.025, 0, 0, 0, -H, 1], ['box', TINT.bronze, 0.035, 0.035, w * 3.2, 0.09, 0.03, 0, 0, 0, 0, 1],
    ['cyl', GRIP, 0.042, 0.17, 0.042, 0, 0.03, 0, 0, 0, H], ['sph', c, 0.065, 0.065, 0.065, -0.11, 0.03, 0, 0, 0, 0, 1]];
}
function axe(len, c) { return [haft(len), ['box', c, 0.14, 0.03, 0.2, len / 2 - 0.1, 0.035, 0.11, 0, 0, 0, 1], ['box', c, 0.2, 0.022, 0.07, len / 2 - 0.1, 0.035, 0.22, 0, 0, 0, 1]]; }
const WEAPON = {
  dagger: (c) => blade(0.26, 0.05, c), sword: (c) => blade(0.74, 0.065, c), greatsword: (c) => blade(1.1, 0.09, c), axe: (c) => axe(0.78, c),
  mace: (c) => [haft(0.56), ['sph', c, 0.15, 0.15, 0.15, 0.3, 0.075, 0, 0, 0, 0, 1], ...[0, 1, 2, 3].map((i) => ['box', c, 0.05, 0.2, 0.03, 0.3, 0.075, 0, i * PI / 4, 0, 0, 1])],
  staff: (c) => [haft(1.7, 0, 0.03), ['cyl', c, 0.036, 0.08, 0.036, 0.83, 0.03, 0, 0, 0, H, 1], ['cyl', c, 0.036, 0.08, 0.036, -0.83, 0.03, 0, 0, 0, H, 1]],
  spear: (c) => [haft(1.6, 0, 0.034), ['cone', c, 0.07, 0.26, 0.03, 0.93, 0.03, 0, 0, 0, -H, 1]],
  bow: () => [['arc', WOOD, 1.1, 0.5, 1, 0, 0.03, 0, -H, 0, 0], ['box', 0xe6dfd0, 1.1, 0.006, 0.006, 0, 0.03, 0]],
  crossbow: (c) => [['box', WOOD, 0.62, 0.05, 0.06, 0, 0.04, 0], ['arc', c, 0.6, 0.24, 1, 0.26, 0.06, 0, -H, H, 0, 1], ['box', 0xe6dfd0, 0.006, 0.006, 0.6, 0.26, 0.06, 0]],
  sling: () => [['box', 0x7c5230, 0.7, 0.008, 0.02, 0, 0.012, 0, 0, 0.3, 0], ['box', 0x8c6238, 0.14, 0.012, 0.09, 0, 0.014, 0, 0, 0.3, 0]]
};
const SUIT = { gambeson: [0xb8a078, 0], leather: [0x7c5230, 0], mail: [0x8e949c, 1], plate: [0xc2c8d0, 1] };
function suit(k) { // cuirasse posée à plat sur le dos : torse large, épaules courtes, basque évasée, encolure et emmanchures sombres
  const [c, m] = SUIT[k], d = 0x241c16, out = [['cyl', c, 0.15, 0.62, 0.54, 0, 0.085, 0, 0, 0, -H, m], ['cyl', c, 0.22, 0.14, 0.11, -0.17, 0.075, 0.31, H, 0, 0, m], ['cyl', c, 0.22, 0.14, 0.11, -0.17, 0.075, -0.31, H, 0, 0, m], ['cyl', c, 0.155, 0.1, 0.6, 0.27, 0.085, 0, 0, 0, -H, m],
    ['cyl', d, 0.1, 0.02, 0.22, -0.315, 0.09, 0, 0, 0, H], ['cyl', d, 0.16, 0.02, 0.075, -0.17, 0.075, 0.385, H, 0, 0], ['cyl', d, 0.16, 0.02, 0.075, -0.17, 0.075, -0.385, H, 0, 0]];
  if (k === 'gambeson') for (let i = -2; i <= 2; i++) out.push(['box', 0x9a8460, 0.56, 0.012, 0.014, 0, 0.162 - Math.abs(i) * 0.013, i * 0.08]);
  if (k === 'leather') out.push(['box', 0x4a3020, 0.05, 0.02, 0.4, 0.12, 0.158, 0], ['box', TINT.bronze, 0.07, 0.03, 0.06, 0.12, 0.165, 0, 0, 0, 0, 1]);
  if (k === 'mail') out.push(['cyl', 0x767c84, 0.16, 0.05, 0.61, 0.3, 0.085, 0, 0, 0, H, 1]);
  if (k === 'plate') out.push(['box', 0xdfe4ea, 0.5, 0.02, 0.03, 0, 0.165, 0, 0, 0, 0, 1], ['cyl', 0xdfe4ea, 0.17, 0.05, 0.3, -0.27, 0.09, 0, 0, 0, H, 1]);
  return out;
}
function shield(c) { return [['cyl', 0x8f6d44, 0.72, 0.05, 0.72, 0, 0.07, 0, 0.14, 0, 0.05], ['tor', c, 0.72, 0.72, 0.3, 0, 0.075, 0, H + 0.14, 0, 0, 1], ['dome', c, 0.2, 0.16, 0.2, 0, 0.1, 0, 0.14, 0, 0.05, 1], ['box', 0x74562f, 0.7, 0.012, 0.05, 0, 0.1, 0, 0.14, 0.6, 0.05]]; }
const HELM = { hood: [0x6a5a48, 0], cap: [0x7c5230, 0], skullcap: [TINT.iron, 1], nasal: [TINT.iron, 1], kettle: [TINT.iron, 1], horned: [TINT.iron, 1] };
function helm(k) {
  const [c, m] = HELM[k] || HELM.cap, out = [['dome', c, 0.36, 0.38, 0.4, 0, 0, 0, 0, 0, 0, m]];
  if (k === 'nasal') out.push(['box', c, 0.04, 0.16, 0.02, 0, 0.03, 0.2, 0, 0, 0, 1], ['tor', c, 0.36, 0.4, 0.22, 0, 0.02, 0, H, 0, 0, 1]);
  if (k === 'kettle') out.push(['cyl', c, 0.56, 0.02, 0.6, 0, 0.02, 0, 0, 0, 0, 1]);
  if (k === 'horned') for (const e of [-1, 1]) out.push(['cone', 0xe2dac2, 0.07, 0.24, 0.07, e * 0.2, 0.16, 0, 0, 0, -e * 0.9]);
  if (k === 'hood') out.push(['cone', c, 0.2, 0.26, 0.2, 0, 0.1, -0.2, -1.2, 0, 0]);
  return out;
}
const flask = (c, round, cork = 0xb89868) => (round ? [['sph', c, 0.2, 0.2, 0.2, 0, 0.1, 0], ['cyl', c, 0.06, 0.1, 0.06, 0, 0.23, 0], ['cyl', cork, 0.05, 0.04, 0.05, 0, 0.3, 0]]
  : [['cyl', c, 0.13, 0.22, 0.13, 0, 0.11, 0], ['tap', c, 0.13, 0.07, 0.13, 0, 0.255, 0], ['cyl', c, 0.05, 0.09, 0.05, 0, 0.33, 0], ['cyl', cork, 0.045, 0.035, 0.045, 0, 0.39, 0]]);
const bowl = (c) => [['tap', 0x6a4a30, 0.32, 0.12, 0.32, 0, 0.06, 0, PI], ['cyl', c, 0.27, 0.02, 0.27, 0, 0.115, 0], ['cyl', 0x8a6a48, 0.02, 0.24, 0.02, 0.12, 0.15, 0.03, 0, 0, 1]];
const lump = (c, w = 0.3, c2) => [['sph', c, w, w * 0.5, w * 0.72, 0, w * 0.24, 0], ...(c2 ? [['sph', c2, w * 0.5, w * 0.3, w * 0.5, w * 0.2, w * 0.36, w * 0.06]] : [])];
const bunch = (c, n, r = 0.07) => Array.from({ length: n }, (_, i) => ['sph', c, r, r, r, Math.cos(i * 2.4) * r * (i ? 1.1 : 0), r * 0.5 + (i > 4 ? r * 0.8 : 0), Math.sin(i * 2.4) * r * (i ? 1.1 : 0)]);
const parcel = () => [['box', 0xa27c4a, 0.36, 0.24, 0.28, 0, 0.12, 0, 0, 0.3, 0], ['box', ROPE, 0.37, 0.25, 0.03, 0, 0.12, 0, 0, 0.3, 0], ['box', ROPE, 0.03, 0.25, 0.29, 0, 0.12, 0, 0, 0.3, 0]];
const SHAPE = {
  bread: () => [['sph', 0xc9904a, 0.36, 0.18, 0.21, 0, 0.09, 0], ...[-1, 0, 1].map((i) => ['box', 0xe6c088, 0.02, 0.02, 0.15, i * 0.09, 0.175 - Math.abs(i) * 0.012, 0, 0, 0.4, 0])],
  meat: () => [...lump(0xa83c34, 0.32, 0xe8d6bc), ['cyl', 0xe2dac2, 0.045, 0.2, 0.045, -0.2, 0.07, 0, 0, 0, H], ['sph', 0xe2dac2, 0.08, 0.07, 0.08, -0.31, 0.07, 0]],
  fish: () => [['sph', 0x9fb0b8, 0.44, 0.1, 0.17, 0, 0.05, 0], ['cone', 0x7f9098, 0.16, 0.14, 0.03, -0.27, 0.05, 0, 0, 0, -H], ['sph', 0x1a1a1a, 0.025, 0.025, 0.025, 0.15, 0.08, 0.05]],
  cheese: () => [['cyl', 0xe2bc50, 0.32, 0.13, 0.32, 0, 0.065, 0], ['cyl', 0xc89c38, 0.33, 0.03, 0.33, 0, 0.015, 0]],
  stew: () => bowl(0x8a4a28), porridge: () => bowl(0xd8c8a0), pie: () => [['cyl', 0xc89850, 0.34, 0.08, 0.34, 0, 0.04, 0], ['dome', 0xb07a38, 0.3, 0.1, 0.3, 0, 0.08, 0]],
  roast: () => [...lump(0x8a4a2a, 0.36, 0xb06a38), ['cyl', 0xe2dac2, 0.04, 0.16, 0.04, 0.22, 0.09, 0, 0, 0, H]],
  jerky: () => [0, 1, 2].map((i) => ['box', 0x6a2c24, 0.3, 0.015, 0.06, 0, 0.012 + i * 0.012, (i - 1) * 0.07, 0, (i - 1) * 0.25, 0]),
  berries: () => bunch(0x8a2048, 7), egg: () => bunch(0xf0e8d8, 3, 0.11), mushroom: () => [0, 1, 2].flatMap((i) => { const x = Math.cos(i * 2.1) * 0.1, z = Math.sin(i * 2.1) * 0.1, s = 1 - i * 0.2; return [['cyl', 0xe6dcc4, 0.05 * s, 0.12 * s, 0.05 * s, x, 0.06 * s, z], ['dome', i ? 0xb8926a : 0xa8452f, 0.2 * s, 0.16 * s, 0.2 * s, x, 0.11 * s, z]]; }),
  turnip: () => [['sph', 0xe8e0e4, 0.2, 0.18, 0.2, 0, 0.09, 0], ['dome', 0x9a5a9a, 0.2, 0.16, 0.2, 0, 0.1, 0], ['cone', 0x5a8a48, 0.12, 0.22, 0.12, 0, 0.27, 0]], cabbage: () => [['sph', 0x6a9a4a, 0.3, 0.26, 0.3, 0, 0.13, 0], ['sph', 0x8ab868, 0.2, 0.18, 0.2, 0.03, 0.2, 0.02]],
  honey: () => [['cyl', 0xb8702e, 0.2, 0.2, 0.2, 0, 0.1, 0], ['cyl', 0xe6dcc4, 0.22, 0.04, 0.22, 0, 0.21, 0], ['tor', ROPE, 0.21, 0.21, 0.4, 0, 0.19, 0, H]], salt: () => sack(1).map((p) => p.map((v, i) => (i >= 2 && i <= 7 ? v * 0.55 : v))),
  rot: () => lump(0x3e3c28, 0.26, 0x56603a), fat: () => lump(0xe8dcc0, 0.24), heart: () => lump(0x7a1c22, 0.22, 0x9a2c30), scale: () => [0, 1, 2].map((i) => ['cone', 0x3f8f86, 0.2, 0.03, 0.26, i * 0.1 - 0.1, 0.02 + i * 0.012, 0, H, i * 0.5, 0, 1]),
  milk: () => [['tap', 0xd8d0c0, 0.2, 0.26, 0.2, 0, 0.13, 0, PI], ['cyl', 0xf4f0e6, 0.17, 0.01, 0.17, 0, 0.255, 0], ['arc', 0xd8d0c0, 0.14, 0.14, 1, 0.12, 0.14, 0, 0, 0, -H]],
  ale: () => flask(0x6a4a20), wine: () => flask(0x35552f), mead: () => flask(0xc89a30), oil: () => flask(0x8a8230, 1), water: () => flask(0x6a8aa8, 1),
  bandage: () => [['cyl', 0xeee6d6, 0.16, 0.13, 0.16, 0, 0.08, 0, H], ['cyl', 0xcfc6b4, 0.06, 0.135, 0.06, 0, 0.08, 0, H], ['box', 0xeee6d6, 0.22, 0.008, 0.12, 0.16, 0.006, 0, 0, 0.2, 0]],
  tourniquet: () => [['tor', 0x7c5230, 0.26, 0.26, 0.5, 0, 0.02, 0, H], ['cyl', WOOD, 0.03, 0.22, 0.03, 0.1, 0.045, 0, 0, 0.6, H]],
  torch: () => [haft(0.55), ['cyl', 0x2a2420, 0.09, 0.17, 0.09, 0.3, 0.045, 0, 0, 0, H], ['cyl', 0x5a4a38, 0.1, 0.03, 0.1, 0.22, 0.045, 0, 0, 0, H]],
  rope: () => [['tor', ROPE, 0.4, 0.4, 0.75, 0, 0.04, 0, H], ['tor', 0xc4ae80, 0.36, 0.36, 0.75, 0.01, 0.1, 0.01, H, 0, 0], ['cyl', ROPE, 0.06, 0.2, 0.06, 0.2, 0.07, 0, 0, 0.5, H]],
  campfire: () => [...[0, 1, 2, 3, 4, 5].map((i) => ['rock', i & 1 ? 0x8f8c86 : 0x74716c, 0.13, 0.1, 0.13, Math.cos(i * 1.05) * 0.24, 0.04, Math.sin(i * 1.05) * 0.24, i, i, 0]), ...[0, 1, 2].map((i) => ['cyl', 0x5a4030, 0.06, 0.36, 0.06, Math.cos(i * 2.1) * 0.06, 0.14, Math.sin(i * 2.1) * 0.06, 0.6 * Math.cos(i * 2.1 + H), 0, 0.6 * Math.sin(i * 2.1 + H)])],
  chest: () => [['box', 0x7a5a38, 0.46, 0.24, 0.3, 0, 0.12, 0], ['cyl', 0x8a6a42, 0.3, 0.46, 0.3, 0, 0.24, 0, 0, 0, H], ['box', TINT.iron, 0.04, 0.4, 0.31, -0.14, 0.2, 0, 0, 0, 0, 1], ['box', TINT.iron, 0.04, 0.4, 0.31, 0.14, 0.2, 0, 0, 0, 0, 1], ['box', TINT.bronze, 0.06, 0.07, 0.02, 0, 0.22, 0.16, 0, 0, 0, 1]],
  hatchet: () => axe(0.5, TINT.iron), pickaxe: () => [haft(0.72), ['cone', TINT.iron, 0.07, 0.3, 0.05, 0.32, 0.035, 0.14, H, 0, 0, 1], ['cone', TINT.iron, 0.07, 0.3, 0.05, 0.32, 0.035, -0.14, -H, 0, 0, 1]],
  sickle: () => [haft(0.26, -0.2, 0.045), ['arc', TINT.iron, 0.4, 0.4, 0.5, 0.1, 0.03, 0, -H, 0.5, 0, 1]], rod: () => [haft(1.5, 0, 0.022), ['box', 0xe6dfd0, 0.5, 0.004, 0.004, 0.55, 0.03, 0.1, 0, 0.4, 0], ['sph', 0xb04030, 0.04, 0.04, 0.04, 0.3, 0.03, 0.2]],
  peg: () => [['tap', WOOD, 0.1, 0.5, 0.1, 0, 0.05, 0, 0, 0, H], ['cyl', 0x4a3020, 0.13, 0.08, 0.13, -0.24, 0.065, 0, 0, 0, H]], hook: () => [['cyl', 0x4a3020, 0.12, 0.16, 0.12, 0, 0.06, 0, 0, 0, H], ['arc', TINT.iron, 0.16, 0.16, 1.2, 0.16, 0.06, 0, -H, 0, 0, 1]],
  articulated: () => [['cyl', TINT.steel, 0.09, 0.3, 0.09, -0.16, 0.05, 0, 0, 0, H, 1], ['sph', TINT.bronze, 0.11, 0.11, 0.11, 0, 0.055, 0, 0, 0, 0, 1], ['cyl', TINT.steel, 0.08, 0.3, 0.08, 0.14, 0.05, 0.05, 0, -0.4, H, 1]],
  paper: () => [['box', 0xeee6d0, 0.26, 0.006, 0.34, 0, 0.004, 0, 0, 0.3, 0], ['cyl', 0xe2d8bc, 0.05, 0.3, 0.05, 0.12, 0.03, 0.04, H, 0.3, 0]], relic: () => [['box', TINT.gold, 0.14, 0.05, 0.14, 0, 0.025, 0, 0, 0, 0, 1], ['tap', TINT.gold, 0.12, 0.2, 0.12, 0, 0.15, 0, 0, 0, 0, 1], ['sph', TINT.gold, 0.1, 0.1, 0.1, 0, 0.3, 0, 0, 0, 0, 1]]
};
const BUILD = /^(wall_|door_|roof|bed|table|chair|rug|bookshelf|cupboard|candelabra|alchemy_table|forge_master|mill)/;

// Pièces de l'objet `key`, couché à l'origine, long selon X.
SHAPE.book = () => [['box', 0x6a3c20, 0.24, 0.07, 0.32, 0, 0.035, 0, 0, 0.4, 0], ['box', 0xe8dcbc, 0.22, 0.05, 0.3, 0.012, 0.036, 0, 0, 0.4, 0]]; // écrit relié (livre, carnet)
export function itemParts(key) {
  if (key.startsWith('wr_')) return SHAPE[/^wr_(cpt|chro|abc|grim|jrn)_/.test(key) ? 'book' : 'paper'](); // écrits (wr_store.js) : relié ou feuille
  const base = key.slice(0, key.lastIndexOf('_') < 0 ? key.length : key.lastIndexOf('_'));
  if (SHAPE[key]) return SHAPE[key]();
  if (WEAPON[base]) return WEAPON[base](tint(key));
  if (base === 'shield') return shield(tint(key));
  const arm = armParts(key), up = /^(buckler|kite|pavise)_/.test(key); // armes et boucliers ajoutés (arms_shape.js) ; bouclier couché face au ciel (+Z -> +Y)
  if (arm && arm.length) return arm.map((p) => { const q = p.slice(); if (up) { const y = q[6] || 0; q[6] = (q[7] || 0) + 0.02; q[7] = -y; q[8] = (q[8] || 0) - H; } else q[6] = (q[6] || 0) + 0.03; return q; });
  if (SUIT[base]) return suit(base);
  if (key.startsWith('helm_')) return helm(key.slice(5));
  if (/^(potion|prep)_/.test(key)) { let h = 0; for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0; return flask([0x8a3aa8, 0x3a8a6a, 0xa83a4a, 0x3a6aa8, 0xa88a3a][h % 5], 1); }
  if (BUILD.test(key)) return [...[0, 1, 2, 3].map((i) => ['box', i & 1 ? 0xb08a58 : 0xa07c4c, 0.9, 0.045, 0.2, 0, 0.03 + (i >> 1) * 0.05, (i & 1) * 0.22 - 0.11, 0, 0.05 * (i - 1.5), 0]), ['box', ROPE, 0.03, 0.12, 0.46, -0.25, 0.06, 0], ['box', ROPE, 0.03, 0.12, 0.46, 0.25, 0.06, 0]];
  return parcel();
}
