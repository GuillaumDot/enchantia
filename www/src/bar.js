// www/src/bar.js — Ce qui barre la route (pur, headless, 0 aléa). La première moitié de la règle commune : « je vois, je juge ». barAt dit ce
// qui tient une case (quelqu'un, une charrette, un arbre couché, un objet qu'on peut pousser, une porte de ville, de l'eau, un mur) ;
// wayThrough cherche un chemin large (28 cases, 44 pour un but lointain ; npc_path en regarde 18) où l'appelant donne son prix à chaque obstacle : sans prix,
// c'est le chemin libre ; avec un prix, c'est le chemin qu'on se fraie. bar_mind.js compare les deux et choisit, bar_act.js agit.
import { getCell } from './grid.js';
import { occupantAt } from './collide.js';
import { objAt, kgOf } from './movables.js';
import { objInfo } from './heft.js';
import { TC, townCell } from './settlement.js';
import { isBodySolid } from './body_col.js';
import { MATH_CAPS } from './data_world.js';
import { logAt } from './road_log.js';

export const BAR = Object.freeze({ R: 28, far: 44, dear: 200, logKg: 420 }); // rayon de recherche, et quand le but est à plus de 20 cases ; prix au-delà duquel on ne passe pas ; un arbre en travers d'une route pèse trop pour un homme seul
const R = BAR.far, W = 2 * R + 1, M = 512; // M : plus grand que le plus cher des pas (×2)
const COST = new Int32Array(W * W), FROM = new Int32Array(W * W), SEEN = new Int16Array(W * W), Q = Array.from({ length: M }, () => []);
const DX = [1, -1, 0, 0, 1, -1, 1, -1], DY = [0, 0, 1, -1, 1, 1, -1, -1];

// Ce qui tient la case (x, y) pour l'être i : { k, x, y, … } ou null si elle est libre. k : being (who), cart (c), log, obj (o, kg), gate,
// water, wall. still : le décor seul, sans les vivants ni les attelages.
export function barAt(s, x, y, i = -1, still = false) {
  if (!still) {
    const who = occupantAt(s, x, y, i); if (who >= 0) return { k: 'being', x, y, who };
    const C = s.wt && s.wt.cartAt, c = C && C.size ? C.get(x * 4096 + y) : null; if (c && c.h !== i && c.drv !== i) return { k: 'cart', x, y, c };
  }
  if (!s.blocked(x, y) || (s.ford && s.ford(x, y, i))) return null;
  const g = logAt(s, x, y); if (g) return { k: 'log', x, y, g, kg: BAR.logKg };
  const o = objAt(s, x, y); if (o && o.away && !objInfo(o.k).fixed) return { k: 'obj', x, y, o, kg: kgOf(s, o) };
  return { k: (getCell(s.grid, x, y) & 15) === 4 ? 'water' : townCell(x, y) === TC.GATE ? 'gate' : 'wall', x, y };
}

// Chemin de (x0, y0) vers (gx, gy) pour l'être i. price(bar) : ce que coûte d'ouvrir cet obstacle, en cases de détour (BAR.dear ou plus : non) ;
// sans price, rien ne s'ouvre. o.busy : les vivants et les attelages arrêtés comptent aussi (price les juge) ; o.shut : cases (x * 4096 + y) à éviter.
// -> { path [x, y, …], ok (le but est atteint), n (cases), cost, bars (obstacles à ouvrir, dans l'ordre), x, y (où il mène), h (cases qui manquent) }.
export function wayThrough(s, i, x0, y0, gx, gy, price = null, o = {}) {
  COST.fill(-1); SEEN.fill(0); for (const b of Q) b.length = 0;
  const at = o.busy ? stillOnes(s, i, x0, y0, price) : null, shut = o.shut;
  const see = (k, x, y) => { // 1 : libre ; 2 : fermé ; 3 et plus : prix + 3, une seule lecture par case
    const v = SEEN[k]; if (v) return v;
    let c = shut && shut.has(x * 4096 + y) ? 2 : 0; if (!c && at) { const p = at.get(x * 4096 + y); if (p !== undefined) c = p >= BAR.dear ? 2 : 3 + p; }
    if (!c || c > 2) { const wall = s.blocked(x, y) && !(s.ford && s.ford(x, y, i)); if (wall) { const p = price ? price(barAt(s, x, y, i, true) || {}) : BAR.dear; c = p >= BAR.dear ? 2 : 3 + p; } }
    return (SEEN[k] = c || 1);
  };
  const h = (x, y) => Math.max(Math.abs(gx - x), Math.abs(gy - y)), k0 = R * W + R; let best = k0, bh = h(x0, y0), left = 1, f = 2 * bh; const lim = bh > 20 ? R : BAR.R, lo = R - lim, hi = R + lim;
  COST[k0] = 0; FROM[k0] = -1; Q[f % M].push(k0);
  for (let idle = 0; left > 0 && idle < M; f++) {
    const b = Q[f % M]; if (!b.length) { idle++; continue; } idle = 0;
    while (b.length) {
      const k = b.pop(); left--; const c = k % W, l = (k / W) | 0, x = c - R + x0, y = l - R + y0, hh = h(x, y), g = COST[k]; if (g + 2 * hh !== f) continue; // une meilleure route est passée depuis
      if (hh < bh) { bh = hh; best = k; } if (!hh) { left = 0; break; }
      for (let d = 0; d < 8; d++) {
        const dx = DX[d], dy = DY[d]; if (c + dx < lo || c + dx > hi || l + dy < lo || l + dy > hi) continue;
        const nk = k + dy * W + dx, v = see(nk, x + dx, y + dy); if (v === 2) continue;
        if (dx && dy && (v > 2 || see(k + dx, x + dx, y) > 1 || see(k + dy * W, x, y + dy) > 1)) continue; // ni angle coupé, ni obstacle ouvert de biais
        const ng = g + (dx && dy ? 3 : 2) + (v > 2 ? 2 * (v - 3) : 0); if (COST[nk] >= 0 && COST[nk] <= ng) continue;
        COST[nk] = ng; FROM[nk] = k; Q[(ng + 2 * h(x + dx, y + dy)) % M].push(nk); left++;
      }
    }
  }
  const path = [], bars = [];
  for (let k = best; FROM[k] >= 0; k = FROM[k]) { const x = (k % W) - R + x0, y = ((k / W) | 0) - R + y0; path.push(y, x); if (SEEN[k] > 2) bars.push(barAt(s, x, y, i, !o.busy)); }
  path.reverse(); bars.reverse();
  return { path, ok: !bh, n: path.length >> 1, cost: COST[best] / 2, bars: bars.filter(Boolean), x: (best % W) - R + x0, y: ((best / W) | 0) - R + y0, h: bh };
}

// Vivants arrêtés et attelages autour de (x0, y0), relevés une fois : case -> prix. Qui marche aura bougé avant qu'on y soit : il ne compte pas.
const ASLEEP = MATH_CAPS.FLAGS.ASLEEP, walks = (s, j, x, y, b) => { const r = s.rt && s.rt[j]; return !!r && s.tick - r.seen <= 20 && !(s.dv.getUint32(b + 32, true) & ASLEEP) && (r.tx !== x || r.ty !== y) && !(r.halt && r.halt.t > s.tick); };
function stillOnes(s, i, x0, y0, price) {
  const T = new Map(), dv = s.dv, C = s.wt && s.wt.cartAt, cost = (b) => (price ? price(b) : BAR.dear);
  for (let j = 0, b = 0; j < s.npcCount; j++, b += 64) {
    const x = dv.getInt16(b + 4, true), y = dv.getInt16(b + 6, true); if (j === i || Math.abs(x - x0) > R || Math.abs(y - y0) > R || !isBodySolid(s, j) || walks(s, j, x, y, b)) continue;
    if (Math.max(Math.abs(x - x0), Math.abs(y - y0)) > 8 && !(dv.getUint32(b + 32, true) & ASLEEP)) continue; // éveillé, à plus de huit cases : il aura bougé, ou il s'écartera (un garde sous la porte de la cour)
    T.set(x * 4096 + y, cost({ k: 'being', x, y, who: j }));
  }
  if (C) for (const [q, c] of C) if (c.h !== i && c.drv !== i) T.set(q, cost({ k: 'cart', c, x: c.x, y: c.y }));
  return T;
}
