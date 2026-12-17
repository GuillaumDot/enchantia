// www/src/cart_camp.js — Le bivouac du roulier (pur, 0 DOM/Three/aléa). Quand la nuit le prend en chemin (caravan.js : ni relais ni
// auberge avant l'aube) ou que le sommeil le gagne en plein jour (fatigue), le roulier ne dort plus roulé dans sa bâche : il range
// l'attelage, descend sur le bas-côté (une case libre hors de la chaussée, à deux ou trois pas de sa caisse), va ramasser le bois mort
// au pied des arbres voisins (deadwood.js : le geste du héros), revient, allume un vrai feu de camp (deadwood.kindle : une structure
// de s.structures qui chauffe, éclaire, tient les bêtes à distance), mange au feu, déroule sa couche et dort ; à l'aube (ou reposé,
// après une sieste) il éteint le feu (la place redevient le sol : setCell.tidy), remonte sur son banc et repart. Sans bois mort à
// portée, il défait un fagot de son chargement ; sans rien, camp froid : couché sans feu. Une sieste de jour se passe de feu, sauf
// s'il a froid ou que le soir vient. État : c.cp = { x, y, k, t, f, n, w, m } (sauvegardé avec la charrette) — sa place ; k : 0 il
// descend, 1 il va au bois, 2 il revient, 3 il est au camp, 4 il remonte ; t : minutes de l'étape ; f : indice+1 du feu ; n : sieste ;
// w : arbre visé ; m : arbres déjà visités. Rendu : gfx_bivouac.js ; sommeil : npc_routine.sleeps lit cartSleeps (sim_core).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { getCell, setCell } from './grid.js';
import { TC, cellAt } from './settle_grid.js';
import { SETTLEMENTS } from './settlement.js';
import { deadwoodAt, pickDeadwood, kindle } from './deadwood.js';
import { RECIPES } from './data_gear.js';

const FL = MATH_CAPS.FLAGS, N = {}, INT = 1 << 21, WOOD = 5; // economy.GOODS[5] : le bois
export const BIV = Object.freeze({ nap: 172, rested: 90, cold: 128, wood: 12, trees: 3, walk: 40, bed: 21, dawn: 6, eve: 17, dusk: 19, town: 10 }); // fatigue qui fait s'arrêter le jour, et réveille ; froid ; rayon du bois ; arbres ; minutes de marche ; heures
const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const off = (x, y) => { const k = cellAt(x, y); return k === TC.NONE || k === TC.CLEAR; }; // en pleine nature : ni chaussée, ni champ, ni cour
function open(s, x, y, i = -1) { // case libre : ni eau, ni ouvrage, ni charrette, ni décor, ni personne
  const v = getCell(s.grid, x, y), f = v & 15, A = s.wt && s.wt.cartAt;
  return f !== 3 && f !== 4 && !(v >>> 24) && !(A && A.get(x * 4096 + y)) && !(s.blocked && s.blocked(x, y, i));
}
const bag = (s, i) => { const e = s.ext[i]; return e.inv || (e.inv = {}); };
const has = (v) => { const need = RECIPES.campfire.inp; return Object.keys(need).every((k) => (v[k] | 0) >= need[k]); };
const say = (s, c, k, x, y, more) => s.events.push({ t: 'cart_camp', id: c.id, idx: c.drv, k, x, y, ...more, tick: s.tick });

function spot(s, c, i) { // sa place : hors de la chaussée, à deux ou trois pas de la caisse, une case voisine libre pour le feu
  let best = null, bd = 1e9;
  for (let r = 2; r <= 3 && !best; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const x = c.cx + dx, y = c.cy + dy; if (!off(x, y) || !open(s, x, y, i)) continue;
    if (!D8.some(([ax, ay]) => off(x + ax, y + ay) && open(s, x + ax, y + ay))) continue;
    const d = Math.hypot(dx, dy) + (cheb(x, y, c.x, c.y) < 2 ? 2 : 0); // pas sous le nez du cheval
    if (d < bd) { bd = d; best = [x, y]; }
  }
  return best;
}
function tree(s, x, y) { // l'arbre au bois mort le plus proche de sa place
  let b = null, bd = 1e9;
  for (let dy = -BIV.wood; dy <= BIV.wood; dy++) for (let dx = -BIV.wood; dx <= BIV.wood; dx++) { const d = Math.hypot(dx, dy); if (d < bd && deadwoodAt(s, x + dx, y + dy)) { bd = d; b = [x + dx, y + dy]; } }
  return b;
}
function walk(s, i, n, tx, ty, onto) { // un pas vers (tx, ty) ; true : arrivé (sur la case si onto, sinon à côté)
  if (cheb(n.gridX, n.gridY, tx, ty) <= 1) { if (onto && (n.gridX !== tx || n.gridY !== ty)) setNpc(s, i, { gridX: tx, gridY: ty }); return true; }
  let b = null, bd = 1e9;
  for (const [dx, dy] of D8) { const x = n.gridX + dx, y = n.gridY + dy, d = cheb(x, y, tx, ty) * 8 + Math.abs(x - tx) + Math.abs(y - ty); if (d < bd && !(s.blocked && s.blocked(x, y, i))) { bd = d; b = [x, y]; } }
  if (b) setNpc(s, i, { gridX: b[0], gridY: b[1] }); // au plus près, ou le long de l'obstacle
  return false;
}
function douse(s, c) { // le feu éteint, ses cendres dispersées : la place du feu redevient le sol (sans rien rendre au sac : le bois a brûlé)
  const st = c.cp.f ? s.structures[c.cp.f - 1] : null; c.cp.f = 0;
  if (!st || st.kind !== 'campfire' || st.taken || st.owner !== c.drv) return;
  st.taken = true; st.broken = true;
  const v = getCell(s.grid, st.x, st.y); if (getCell.sidx(v) && s.structures[getCell.sidx(v) - 1] === st) { setCell(s.grid, st.x, st.y, (v & 0x00ffffff & ~INT) >>> 0); setCell.tidy(s.grid, st.x, st.y); }
}

// Le roulier de c s'arrête pour la nuit (nap = 0) ou pour une sieste (1). false : pas de place hors de la route (il dort dans la bâche).
export function pitchCamp(s, c, nap = 0) {
  if (c.cp || !(c.drv >= 0) || c.by || c.bog > 0 || c.tip > 0) return false;
  if (SETTLEMENTS.some((T) => T.r > 0 && Math.hypot(T.x - c.cx, T.y - c.cy) < T.r + BIV.town)) return false; // aux portes d'un bourg : il dort dans la bâche, près des maisons
  const i = c.drv, n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.COMBAT | FL.FLEE | FL.PRISON)) return false;
  const p = spot(s, c, i); if (!p) return false;
  c.cp = { x: p[0], y: p[1], k: 0, t: 0, f: 0 }; if (nap) c.cp.n = 1;
  say(s, c, 'pitch', p[0], p[1], { nap: nap ? 1 : 0 });
  return true;
}
// Le sommeil le gagne-t-il (en plein jour, sur le banc) ?
pitchCamp.tired = (s, c) => c.drv >= 0 && getNpc(s, c.drv, N).fatigue >= BIV.nap;

// Une minute du roulier au bivouac (carter.stepCarter). Retourne 1 tant qu'il campe, 2 quand il a repris les guides.
export function stepBivouac(s, c, i, n, hour) {
  const P = c.cp, v = bag(s, i), sleep = n.bitFlags & FL.ASLEEP; P.t = (P.t | 0) + 1;
  if (P.k === 0) { // il descend de son banc et gagne sa place
    if (!walk(s, i, n, P.x, P.y, true) && P.t <= BIV.walk) return 1;
    if (n.gridX !== P.x || n.gridY !== P.y) setNpc(s, i, { gridX: P.x, gridY: P.y });
    P.k = !P.n || n.cold > BIV.cold || hour >= BIV.eve || hour < BIV.dawn ? 1 : 3; P.t = 0; // la sieste se passe de feu
  }
  if (P.k === 1) { // le bois : du sac, au pied des arbres voisins, sinon un fagot du chargement
    if (!has(v) && !P.w && (P.m | 0) < BIV.trees) { const w = tree(s, P.x, P.y); P.t = 0; if (w) { P.w = w; say(s, c, 'wood', w[0], w[1]); } else P.m = BIV.trees; }
    if (!has(v) && P.w) {
      if (!walk(s, i, n, P.w[0], P.w[1], false) && P.t <= BIV.walk) return 1;
      if (P.t <= BIV.walk) pickDeadwood(s, i, P.w[0], P.w[1]); else P.m = BIV.trees; // l'arbre hors d'atteinte : on n'y retourne pas
      delete P.w; P.m = (P.m | 0) + 1; return 1;
    }
    if (!has(v) && c.g[WOOD] >= 1) { c.g[WOOD] -= 1; if (!(c.g[WOOD] > 0)) delete c.g[WOOD]; v.twig = (v.twig | 0) + 3; v.branch = (v.branch | 0) + 2; say(s, c, 'load', c.cx, c.cy); } // le fagot défait
    P.k = has(v) ? 2 : 3; P.t = 0; delete P.m; if (P.k === 3) say(s, c, 'cold', P.x, P.y);
  }
  if (P.k === 2) { // retour à sa place, le feu
    if (!walk(s, i, n, P.x, P.y, true) && P.t <= BIV.walk) return 1;
    if (n.gridX !== P.x || n.gridY !== P.y) setNpc(s, i, { gridX: P.x, gridY: P.y });
    const r = kindle(s, i, [Math.sign(P.x - c.cx), Math.sign(P.y - c.cy)]); // le feu du côté opposé à la route
    if (v.campfire === 0) delete v.campfire;
    if (r.ok) { P.f = r.sidx; say(s, c, 'fire', r.x, r.y); } else say(s, c, 'cold', P.x, P.y);
    P.k = 3; P.t = 0;
  }
  if (P.k === 3) { // au camp : assis au feu, puis couché ; on lève le camp à l'aube, ou reposé après la sieste
    if (n.gridX !== P.x || n.gridY !== P.y) setNpc(s, i, { gridX: P.x, gridY: P.y });
    const up = P.n ? n.fatigue <= BIV.rested : hour >= BIV.dawn && hour < BIV.dusk;
    if (sleep || !up) return 1;
    douse(s, c); P.k = 4; P.t = 0; say(s, c, 'pack', P.x, P.y);
  }
  if (!walk(s, i, n, c.cx, c.cy, true) && P.t <= BIV.walk) return 1; // il remonte sur son banc
  setNpc(s, i, { gridX: c.cx, gridY: c.cy }); delete c.cp;
  return 2;
}

// Le roulier i dort-il ? (npc_routine.sleeps) undefined : pas au bivouac (son horaire décide, dans la bâche).
export function cartSleeps(s, i, n) {
  const e = s.ext[i], L = s.w && s.w.carts, c = e && e.cart > 0 && L ? L.find((q) => q.id === e.cart) : null, P = c && c.cp;
  if (!P) return undefined;
  if (P.k !== 3) return false; // il marche, ramasse, allume, remonte
  const h = s.minute / 60;
  return P.n ? n.fatigue > BIV.rested : h >= BIV.bed || h < BIV.dawn || n.fatigue >= BIV.nap;
}
