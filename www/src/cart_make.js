// www/src/cart_make.js — D'où viennent les attelages et les chevaux (pur, 0 DOM/Three ; aléa = graine). Une charrette se fait au bourg
// qui a ses gens du bois (charrons : bourg de bûcherons, ville, bourg fortifié), avec ses planches et une grume pour l'essieu. Ses
// roues sont cerclées de fer là où une forge travaille à côté du charron et a du fer (c.rim : elles s'usent moins et cassent deux
// fois moins), tout en bois ailleurs. Le cheval vient d'un éleveur (bourg à écurie) : un poulain y devient cheval de selle ou de trait
// tous les quelques jours s'il y a du grain pour le nourrir, d'un niveau qui dit sa force, son allure et son prix (rosse 1 …
// percheron 5 ; meilleur là où l'on a du grain de moulin ou des pâtures). Le bourg qui fait la charrette l'achète, ou le cavalier
// qui part sur les routes (riders.js). État : s.w.stud = { bourg: [niveaux des chevaux prêts à vendre] }.
import { MATH_CAPS } from './data_world.js';
import { dispatchIntent, hash2D } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { worldOf } from './climate.js';
import { townOf } from './economy.js';
import { NODE } from './cart_road.js';

const FL = MATH_CAPS.FLAGS, GRAIN = 0, WOOD = 5, PLANK = 6, IRON = 8, TOOL = 9;
export const MAKE = Object.freeze({ plank: 8, wood: 2, iron: 2, stud: 4, foal: 5, fodder: 8, base: 30, per: 25 });
// planches, grumes, barres de fer d'une charrette ; chevaux prêts au plus par écurie ; jours entre deux poulains ; grain qu'il a
// mangé ; prix d'un cheval = base + per x niveau.
export const HORSE_FR = Object.freeze(['', 'une rosse', 'un cheval de trait', 'un bon trait', 'un fort trait', 'un percheron']);
const has = (T, k) => (T.lots || []).some((l) => l.loc === k) || (T.locs || []).includes(k) || (T.shops || []).includes(k);
const feat = (T, k) => (T.feat || []).includes(k);

// Le bourg T a-t-il ses charrons ? (bûcherons, ville ou bourg)
export const wrightOf = (T) => !!T && T.r > 0 && (feat(T, 'lumber') || T.kind === 'city' || T.kind === 'town');
// Y cercle-t-on les roues de fer ? (un charron et une forge à côté)
export const smithOf = (T) => wrightOf(T) && has(T, 'smithy');
// Éleveur de chevaux : un bourg à écurie.
export const studOf = (T) => !!T && T.r > 0 && has(T, 'stable');
export const horsePrice = (lv) => MAKE.base + MAKE.per * lv;
// Niveau du cheval de l'être i (2 : un cheval de trait ordinaire, les vieilles sauvegardes).
export const horseLv = (s, i) => (i >= 0 && s.ext[i] && s.ext[i].lv) || 2;

// Le poulain n de l'écurie du bourg T devenu cheval : son niveau (1 à 5).
export function foalOf(s, T, n) {
  const h = hash2D(T.id * 31 + n, s.day, s.seed ^ 0xf0a1) >>> 0, q = 2 + (feat(T, 'pasture') || has(T, 'mill') ? 1 : 0);
  return Math.max(1, Math.min(5, q - 1 + (h % 3) + (h % 11 === 0 ? 1 : 0)));
}
export function studs(s) {
  const W = worldOf(s); if (W.stud) return W.stud;
  W.stud = {}; for (const T of SETTLEMENTS) if (studOf(T)) W.stud[T.id] = [foalOf(s, T, 0), foalOf(s, T, 1)];
  return W.stud;
}
// Un jour aux écuries : tous les MAKE.foal jours un poulain devient cheval, si le bourg a le grain pour l'avoir nourri. Retourne le nombre.
export function stepStudDay(s) {
  const S = studs(s); let n = 0;
  for (const id in S) {
    const L = S[id], t = townOf(s, +id); if (!t || L.length >= MAKE.stud || (s.day + +id) % MAKE.foal || t.g[GRAIN] < MAKE.fodder * 2) continue;
    t.g[GRAIN] -= MAKE.fodder; L.push(foalOf(s, SETTLEMENTS[id], L.length)); n++;
  }
  return n;
}
// Le meilleur cheval qu'on peut payer `purse` au plus chez les éleveurs, le plus proche de (x, y) à niveau égal. -> { id, lv, price } | null.
export function horseFor(s, x, y, purse, min = 1) {
  const S = studs(s); let best = null, bs = -1e9;
  for (const id in S) for (const lv of S[id]) {
    const price = horsePrice(lv), T = SETTLEMENTS[id]; if (lv < min || price > purse) continue;
    const sc = lv * 1000 - Math.hypot(T.x - x, T.y - y); if (sc > bs) { bs = sc; best = { id: +id, lv, price }; }
  }
  return best;
}
// L'achat : le cheval quitte l'écurie, son prix va à la caisse de l'éleveur.
export function buyHorse(s, o) {
  const L = studs(s)[o.id], j = L ? L.indexOf(o.lv) : -1; if (j < 0) return false;
  L.splice(j, 1); townOf(s, o.id).c += o.price; return true;
}
// Un cheval vivant dans le monde (bête de la simulation, proie possible des loups) : niveau lv, fiche minimale. Retourne son index.
export function spawnHorse(s, x, y, lv, more) {
  const i = dispatchIntent(s, { type: 'spawn', npc: { gridX: x, gridY: y, zone: 1, faction: 3, bitFlags: FL.BEAST, beastVar: 3, stage: 0, copper: 0, level: lv, hp: 100 + lv * 15, maxHp: 100 + lv * 15 } });
  if (i >= 0) s.ext[i] = Object.assign({ kind: 'horse', lv, calm: 1e12, home: [x, y] }, more);
  return i;
}
// Niveau d'un cheval des premiers attelages (avant toute écurie) : surtout des chevaux de trait ordinaires.
export const firstLv = (s, id) => [1, 2, 2, 2, 3, 3, 4][(hash2D(id, 0x4072e, s.seed) >>> 0) % 7];

// Un bourg à charrons fait une charrette : planches, une grume pour l'essieu, deux barres de fer pour cercler les roues s'il a sa forge
// (sinon deux planches de plus), une hache de bord s'il a des outils ; il achète le cheval chez l'éleveur. Retourne { T, rim, lv, ax,
// price } (caravan.js attelle), ou null si nul bourg n'a de quoi.
export function buildCart(s) {
  let best = null, bs = -1;
  for (const T of SETTLEMENTS) {
    if (!wrightOf(T) || !(NODE[T.key] || []).length) continue;
    const t = townOf(s, T.id); if (!t) continue;
    const rim = smithOf(T) && t.g[IRON] >= MAKE.iron ? 1 : 0, pl = MAKE.plank + (rim ? 0 : 2);
    if (t.g[PLANK] < pl || t.g[WOOD] < MAKE.wood) continue;
    const o = horseFor(s, T.x, T.y, t.c - 20); if (!o) continue;
    const sc = t.c + t.g[PLANK] * 2; if (sc > bs) { bs = sc; best = { T, t, rim, pl, o }; }
  }
  if (!best) return null;
  const { T, t, rim, pl, o } = best; buyHorse(s, o); t.c -= o.price;
  t.g[PLANK] -= pl; t.g[WOOD] -= MAKE.wood; if (rim) t.g[IRON] -= MAKE.iron;
  let ax = 0; if (t.g[TOOL] >= 1) { t.g[TOOL] -= 1; ax = 1; }
  return { T, rim, lv: o.lv, ax, price: o.price };
}
