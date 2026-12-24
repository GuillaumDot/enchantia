// www/src/wild_water.js — La soif des bêtes sauvages (pur, 0 DOM/Three/aléa). Avant, aucune bête ne buvait : sa soif restait à zéro.
// Ici elle monte d'heure en heure (peu en dormant ; la pluie, la neige et la rosée de l'hiver désaltèrent un peu), et la bête va boire à
// la rivière, au lac, à l'étang ou à la mare la plus proche de son gîte : près du héros on la voit marcher jusqu'à la berge et boire,
// museau à l'eau (npc_routine : stepNpcRoutines.water ; npc_life : geste drink) ; au loin, l'aller-retour se résume à l'aube et au
// crépuscule. Sans eau à portée elle dépérit : le groupe assoiffé change de pays (wild_home.js), la bête qui ne trouve rien meurt de soif
// (life.js, cause 'needs', why 'thirst'). Bétail (auge : water_goals), bêtes du héros et des PNJ, goules et monstres n'en relèvent pas.
// État : la soif de l'état chaud (octet 21). Cache transitoire s.wt.wm : l'eau la plus proche par carré de 4 cases (l'eau ne bouge pas).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { getCell } from './grid.js';
import { transientOf } from './climate.js';
import { barnOf } from './fodder.js';
import { tameKind, FAUNA, FAUNA_KINDS } from './fauna.js';
import { grass, forage, wildness } from './habitat.js';

const FL = MATH_CAPS.FLAGS;
// reach : cases entre le gîte et l'eau qu'une harde fait chaque jour (far : loup, ours, lynx, qui couvrent un grand territoire) ;
// gain / hunt / doze : soif par heure (brouteur, chasseur, endormi) ; rain / snow : ce que la pluie, la neige, la rosée rendent par heure ;
// thirsty : elle part boire ; parched : assoiffée, le groupe cherche un pays mieux arrosé ; hours : l'aube et le crépuscule, où l'on boit.
export const WATER = Object.freeze({ reach: 30, far: 46, gain: 7, hunt: 6, doze: 2, rain: 4, snow: 4, thirsty: 100, parched: 180, look: 3,
  hours: Object.freeze([5, 6, 7, 8, 17, 18, 19, 20, 21]) });
const FAR = { wolf: 1, bear: 1 }, SP = ['wolf', 'boar', 'bear', 'stag'], FOOD = { boar: 1, bear: 1 }, HUNT = { wolf: 1 };
const COVER = { wolf: 0.5, bear: 0.5, boar: 0.4 }, DR = { wolf: 1, boar: 1, bear: 1, stag: 1 }; // les bêtes des bois aiment le couvert ; cerf et chamois, le pays ouvert
for (const k of FAUNA_KINDS) { const F0 = FAUNA[k], L = F0.land || {}; if (L.far) FAR[k] = 1; if (L.cover) COVER[k] = L.cover; if (F0.pred) HUNT[k] = 1; else if (F0.wood) FOOD[k] = 1; if (!F0.dry) DR[k] = 1; } // la faune : sa fiche (fauna.js)
export const DRINKS = Object.freeze(DR); // espèces qui boivent d'elles-mêmes
export const spOf = (n, e) => (e && e.kind) || SP[n.beastVar & 3];
export const reachOf = (sp) => (FAR[sp] ? WATER.far : WATER.reach);
const isWater = (s, x, y) => getCell.water(s.grid, x, y);

// Bête sauvage qui boit d'elle-même (ni bétail à l'auge, ni bête tenue, ni goule, ni monstre).
export function drinker(s, n, e) {
  if (!(n.bitFlags & FL.BEAST) || n.bitFlags & FL.PLAYER) return false;
  if (!e) return true;
  return !(e.boss || e.tamed || e.follow || e.mst !== undefined || e.farm !== undefined || (e.kind && !DRINKS[e.kind]) || tameKind(e)) && barnOf(s, e) < 0;
}

function crown(s, x, y, d) { // première case d'eau à d cases tout juste de (x, y), ou null
  for (let dy = -d; dy <= d; dy++) {
    const step = Math.abs(dy) === d ? 1 : 2 * d;
    for (let dx = -d; dx <= d; dx += step || 1) if (isWater(s, x + dx, y + dy)) return [x + dx, y + dy];
  }
  return null;
}
// L'eau la plus proche de (x, y) à WATER.far cases (lue au centre de son carré de 4 cases) : [x, y] ou null. Lecture clairsemée.
export function waterOf(s, x, y) {
  const T = transientOf(s), M = T.wm || (T.wm = new Map()), k = ((x >> 2) + 8192) * 16384 + ((y >> 2) + 8192);
  let v = M.get(k);
  if (v !== undefined) return v;
  v = null; for (let d = 0; d <= WATER.far + 2 && !v; d++) v = crown(s, (x & ~3) + 2, (y & ~3) + 2, d);
  if (M.size > 20000) M.clear();
  M.set(k, v); return v;
}
// La même recherche à petits pas : q = [x, y, couronne], n cases neuves au plus (rend ce qu'il en reste, -1 si la recherche n'a pas abouti).
// Ce qui est lu reste (grid.getCell.water) : waterOf ne coûte alors plus rien. L'éclaireur de wild_home.js s'en sert le soir.
waterOf.ahead = (s, q, n) => {
  const n0 = getCell.water.n() + n;
  for (; q[2] <= WATER.far + 2; q[2]++) { if (getCell.water.n() >= n0) return -1; if (crown(s, (q[0] & ~3) + 2, (q[1] & ~3) + 2, q[2])) break; }
  return Math.max(0, n0 - getCell.water.n());
};
// Distance (cases) de (x, y) à l'eau la plus proche, Infinity s'il n'y en a pas à portée de lecture.
export const waterDist = (s, x, y) => { const w = waterOf(s, x, y); return w ? Math.hypot(w[0] - x, w[1] - y) : Infinity; };
// Un gîte (x, y) a-t-il de l'eau à portée de l'espèce sp ?
export const wetFor = (s, sp, x, y) => waterDist(s, x, y) <= reachOf(sp) && !(wetFor.foul && wetFor.foul(s, waterOf(s, x, y))); // foul : l'eau morte du fleuve (artery_river.js)
// Ce que vaut le lieu (x, y) pour l'espèce sp : de quoi manger (l'herbe ; glands, racines et baies ; ou le gibier qu'ils nourrissent),
// de l'eau à portée (-1 sans), un couvert pour les bêtes des bois. Sert au premier peuplement (wild_life) et aux départs (wild_home).
export function livable(s, sp, x, y) {
  const d = waterDist(s, x, y), R = reachOf(sp), gr = grass(s.seed, x, y), fo = FOOD[sp] || HUNT[sp] ? forage(s.seed, x, y) : 0;
  return (FOOD[sp] ? fo : HUNT[sp] ? (gr + fo) / 2 : gr) + (d <= R ? 1 - (d / R) * 0.6 : -1) + (COVER[sp] || 0) * wildness(s.seed, x, y);
}
// (x, y) touche-t-il l'eau (la bête y boit sans bouger) ?
export function atWater(s, x, y) {
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (isWater(s, x + dx, y + dy)) return true;
  return false;
}

// La berge où boire près de l'eau (wx, wy) : [x, y, eau x, eau y], une case de terre libre au bord, choisie par slot (la harde s'étale).
export function bankOf(s, wx, wy, slot = 0) {
  const T = transientOf(s), B = T.wb || (T.wb = new Map()), k = (wx + 8192) * 16384 + (wy + 8192); let L = B.get(k);
  if (!L) {
    L = [];
    for (let d = 1; d <= WATER.look && L.length < 8; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== d || L.length >= 8) continue;
      const x = wx + dx, y = wy + dy; if (isWater(s, x, y) || (s.blocked && s.blocked(x, y))) continue;
      for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (isWater(s, x + ox, y + oy)) { L.push([x, y, x + ox, y + oy]); break; }
    }
    if (B.size > 4000) B.clear();
    B.set(k, L);
  }
  return L.length ? L[slot % L.length] : null;
}

const seen = (s, i) => !!(s.rt && s.rt[i] && s.tick - s.rt[i].seen < 20);
// Une heure de soif pour la bête sauvage i (needs.js, à chaque heure). Retourne true si la bête en relève.
export function thirstHour(s, i, n, e, hour, winter) {
  if (!drinker(s, n, e)) return false;
  const asleep = n.bitFlags & FL.ASLEEP, wx = s.weather | 0, pred = FAR[spOf(n, e)] || (n.beastVar & 3) === 0;
  let t = (n.thirst | 0) + (asleep ? WATER.doze : pred ? WATER.hunt : WATER.gain) - (wx === 2 || wx === 3 ? WATER.rain : 0) - (winter || wx === 4 ? WATER.snow : 0);
  if (!asleep && t >= 30 && atWater(s, n.gridX, n.gridY)) { // au bord de l'eau : elle boit
    t = 0; if (wetFor.sick) wetFor.sick(s, i, n); if (seen(s, i)) s.events.push({ t: 'beast_drink', idx: i, x: n.gridX, y: n.gridY, tick: s.tick });
  } else if (!asleep && !seen(s, i) && t >= WATER.thirsty && (WATER.hours.includes(hour) || t >= WATER.parched)) { // hors de vue : l'aller-retour à l'eau
    const c = (e && e.den) || [n.gridX, n.gridY];
    if (wetFor(s, spOf(n, e), c[0], c[1])) t = 0;
  }
  setNpc(s, i, { thirst: Math.max(0, Math.min(255, t)) });
  return true;
}

// Routine près du héros (npc_routine.plan, pour les bêtes) : assoiffée et éveillée, la bête marche jusqu'à la berge la plus proche
// de son gîte, face à l'eau (r.wat : elle boit une fois arrivée, npc_life). Retourne true si la cible est posée.
export function waterGoal(s, i, n, r, act) {
  r.wat = 0;
  if (act === 'sleep' || (n.thirst | 0) < WATER.thirsty) return false;
  const e = s.ext[i]; if (!drinker(s, n, e)) return false;
  const c = (e && e.den) || [r.hx, r.hy], w = waterOf(s, c[0], c[1]);
  if (!w || Math.hypot(w[0] - c[0], w[1] - c[1]) > reachOf(spOf(n, e))) return false;
  const b = bankOf(s, w[0], w[1], Math.imul(i, 0x9e3779b1) >>> 0); if (!b) return false; // chacun sa place sur la berge
  r.tx = b[0]; r.ty = b[1]; r.fx = b[2]; r.fy = b[3]; r.face = 1; r.wat = 1;
  return true;
}

// Soif moyenne des membres ids (wild_home : un groupe assoiffé change de pays).
export function thirstOf(s, ids) {
  let t = 0, k = 0;
  for (const i of ids) { const n = getNpc(s, i, {}); if (n.bitFlags & FL.ALIVE) { t += n.thirst | 0; k++; } }
  return k ? Math.round(t / k) : 0;
}
