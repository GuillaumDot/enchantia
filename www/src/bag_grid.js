// www/src/bag_grid.js — Les cases du sac (pur) : chaque objet a sa taille (une dague 1×2, une épée 1×3, une cuirasse 2×3…), chaque case ne
// tient qu'un objet, les petites choses s'empilent. packIn range une liste dans une grille L×H : d'abord aux places retenues, puis au premier
// trou ; si ça ne tient pas, il range tout du plus grand au plus petit avant de dire que le sac est plein. Un objet plus haut que le sac s'y
// couche. Clés et papiers vont à part, dans une poche plate : ils ne prennent pas de case.
import { itemInfo } from './inventory.js';
import { armOf } from './arms.js';
import { BAGS } from './bags.js';

const T = {}, put = (list, w, h, st = 1) => { for (const k of list.split(' ')) T[k] = [w, h, st]; };
put('dagger knife seax knuckles sling whip francisca hatchet sickle waterskin lantern', 1, 2);
put('sword shortsword falchion sabre rapier axe mace club warpick morningstar flail warhammer javelin rod', 1, 3);
put('spear staff pike halberd bill pitchfork scythe trident longsword greatsword', 1, 4); put('greataxe maul bow longbow crossbow pickaxe', 2, 3);
put('pavise', 2, 3); put('torch', 1, 2, 4); put('arrow bolt', 1, 2, 30); put('log plank', 2, 1, 6); put('branch', 2, 1, 5); put('hide pelt', 2, 1, 2); put('leather', 2, 1, 4);
put('satchel hidebag', 2, 2); put('basket pack', 2, 3); put('bigpack', 3, 3);
const FLAT = /^(key_|wr_|deed|letter|note|map$|book(?!shelf))|^(paper|quest)/, MEMO = new Map(), STACK = 2500;
export const isFlat = (k) => FLAT.test(k); // clés et papiers : la poche plate

// Taille d'un objet : { w, h, st (combien par case) }.
export function cellsOf(key) {
  let r = MEMO.get(key); if (r) return r;
  const a = armOf(key), t = T[key] || T[a ? a.base : key.replace(/_\d$/, '')], i = itemInfo(key), g = Math.max(1, i.grams | 0);
  if (t) r = { w: t[0], h: t[1], st: t[2] };
  else if (i.slot === 'armor') r = { w: 2, h: 3, st: 1 };
  else if (i.slot === 'off' || i.slot === 'head') r = { w: 2, h: 2, st: 1 };
  else if (key.startsWith('cl_')) r = g < 300 ? { w: 1, h: 1, st: 1 } : { w: 2, h: 2, st: 1 };
  else if (g >= 2500) r = { w: 2, h: 2, st: g >= 4000 ? 2 : 1 };
  else r = { w: 1, h: 1, st: Math.max(1, Math.min(20, Math.floor(STACK / g))) };
  MEMO.set(key, r); return r;
}

// items : [{ k, n }], pos : { clé: [case, …] } (case = y × 10 + x) -> { tiles: [{ k, n, x, y, w, h, j }], over: [{ k, n }], used, moved }.
export function packIn(items, W, H, pos = null) {
  const T1 = [];
  for (const { k, n } of items) { const c = cellsOf(k), flat = c.h > H && c.w <= H; let j = 0; for (let q = n; q > 0; q -= c.st) T1.push({ k, n: Math.min(q, c.st), w: flat ? c.h : c.w, h: flat ? c.w : c.h, j: j++, x: -1, y: -1 }); }
  const big = [...T1].sort((a, b) => b.w * b.h - a.w * a.h || b.h - a.h);
  let r = lay(big, W, H, pos); if (r.over.length && pos) { const q = lay(big, W, H, null); if (q.over.length < r.over.length) { r = q; r.moved = true; } }
  return r;
}
function lay(L, W, H, pos) {
  const G = new Uint8Array(W * H), tiles = [], over = [], wait = []; let used = 0;
  const free = (t, x, y) => { if (x < 0 || y < 0 || x + t.w > W || y + t.h > H) return false; for (let b = y; b < y + t.h; b++) for (let a = x; a < x + t.w; a++) if (G[b * W + a]) return false; return true; };
  const set = (t, x, y) => { for (let b = y; b < y + t.h; b++) for (let a = x; a < x + t.w; a++) G[b * W + a] = 1; used += t.w * t.h; tiles.push({ ...t, x, y }); };
  for (const t of L) { const c = pos && pos[t.k] && pos[t.k][t.j]; if (c >= 0 && free(t, c % 10, (c / 10) | 0)) set(t, c % 10, (c / 10) | 0); else wait.push(t); }
  next: for (const t of wait) {
    for (let y = 0; y + t.h <= H; y++) for (let x = 0; x + t.w <= W; x++) if (free(t, x, y)) { set(t, x, y); continue next; }
    over.push({ k: t.k, n: t.n });
  }
  return { tiles, over, used, moved: false };
}
// Les places à retenir d'un rangement.
packIn.pos = (tiles) => { const p = {}; for (const t of tiles) (p[t.k] = p[t.k] || [])[t.j] = t.y * 10 + t.x; return p; };
export const gridOf = (bag) => BAGS[bag] || null;
