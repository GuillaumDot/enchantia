// www/src/artery_use.js — Ce que les artères offrent à portée de main (pur, 0 DOM/Three/aléa) : une action à elle, pas une ligne au fond du menu de
// l'eau. Au bout d'un ouvrage rompu, « Rebâtir le pont » d'où que vienne la route ; un pont abîmé, seulement pour qui a de quoi le soigner ; sa barque :
// « Embarquer » à côté d'elle, « Accoster » à flot devant une berge libre. À flot, toucher l'eau rame droit ; on ne débarque que si l'on touche la terre.
//   findBridge(s, p), findBoat(s, p) -> intention d'interact_env.js ({ kind: 'env', sub, name, label, x, y, menu, tier }), ou null (branchées par zone_arteries.js)
//   sailPath(s, x0, y0, gx, gy) -> [[x, y], …] sur l'eau ; la dernière case est la berge si c'est la terre qu'on a touchée
import { PRIO } from './act_rank.js';
import { getCell } from './grid.js';
import { iceAt } from './climate.js';
import { bridgeOf, gapOf, BR } from './bridge_state.js';
import { BRIDGE } from './bridge_plan.js';
import { navigateWater } from './explore.js';

export const REACH = Object.freeze({ gap: 3, deck: 1, boat: 2, sail: 40 }); // cases : jusqu'au trou d'un ouvrage, jusqu'au tablier abîmé, jusqu'à sa barque ; rayon du trajet à la rame
const cheb = (a, b, c, d) => Math.max(Math.abs(a - c), Math.abs(b - d)), D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const intent = (sub, name, k, label, x, y, d) => ({ kind: 'env', sub, name, label, x, y, dist: d, menu: [{ k, label }], tier: PRIO.use });

export function findBridge(s, p) {
  const A = s.w && s.w.zn && s.w.zn.a.br; if (!A || p.gridX < -1024) return null; let o = null, bd = 99; const inv = (s.ext[s.playerIdx] || {}).inv || {};
  for (const k in A) {
    const b = bridgeOf(k), st = A[k][BR.ST]; if (!b || st >= 100) continue; const down = st <= 0; if (!down && (inv[b.type >= BRIDGE.STONE ? 'stone' : 'plank'] | 0) < 2) continue; // abîmé, il se traverse : le bouton n'en parle qu'à qui porte de quoi
    if (Math.min(cheb(b.x0, b.y0, p.gridX, p.gridY), cheb(b.x1, b.y1, p.gridX, p.gridY)) > cheb(b.x0, b.y0, b.x1, b.y1) + 8) continue;
    const G = gapOf(b), r = down ? REACH.gap : REACH.deck; for (let i = 0; i < G.length; i += 2) { const d = cheb(G[i], G[i + 1], p.gridX, p.gridY); if (d <= r && d < bd) { bd = d; o = { x: G[i], y: G[i + 1], down, q: A[k] }; } }
  }
  if (!o) return null; const w = o.q[BR.WOOD] > 0, r = o.q[BR.STONE] > 0, able = !o.down || (!w && !r) || (w && (inv.plank || inv.log)) || (r && (inv.stone || inv.stone_block)); // de quoi poser en main : le chantier passe avant le tas de bois tombé à ses pieds ; les mains vides, le tas d'abord
  const it = intent('bridge', o.down ? 'Pont rompu' : 'Pont abîmé', 'bridge_fix', o.down ? 'Rebâtir le pont' : 'Réparer le pont', o.x, o.y, bd); if (able) it.tier = PRIO.loot - 0.5; return it;
}

const wet = (s, x, y) => { const v = getCell(s.grid, x, y); return (v & 15) === 4 && !iceAt(s, x, y, v); };
const shore = (s, x, y) => { const v = getCell(s.grid, x, y), f = v & 15; return f !== 4 && f !== 3 && !((v >> 20) & 1) && !(s.blocked && s.blocked(x, y, s.playerIdx)); }; // une berge où la barque s'échoue sans dommage (explore.navigateWater)
export function findBoat(s, p) {
  const e = s.ext[s.playerIdx], x = p.gridX, y = p.gridY; if (!e || !e.boat || x < -1024) return null; let q = null, bd = 9;
  if (e.afloat) { for (const [dx, dy] of D8) { const d = Math.hypot(dx, dy); if (d < bd && shore(s, x + dx, y + dy)) { bd = d; q = [x + dx, y + dy]; } } return q && intent('boat', 'Berge', 'boat_land', 'Accoster', q[0], q[1], 1); }
  if (e.boat.x === undefined || cheb(e.boat.x, e.boat.y, x, y) > REACH.boat) return null; bd = 99; // elle est là : la case d'eau d'où la pousser, la plus près d'elle
  for (const [dx, dy] of D8) if (wet(s, x + dx, y + dy)) { const d = Math.hypot(x + dx - e.boat.x, y + dy - e.boat.y); if (d < bd) { bd = d; q = [x + dx, y + dy]; } }
  return q && intent('boat', 'Ta barque', 'boat_go', 'Embarquer', q[0], q[1], 1);
}
findBoat.rest = (s) => { const e = s.ext[s.playerIdx], b = e && !e.afloat && e.boat; return b && b.x !== undefined ? b : null; }; // où il l'a laissée (gfx_build.js, map_zones.js)

const under = (s, x, y, dx, dy) => navigateWater.under(s, x, y, dx, dy); // sous un pont, d'une rive de l'ouvrage à l'autre
export function sailPath(s, x0, y0, gx, gy) { // au large (l'eau seule), jamais par-dessus une pointe de terre ; le but hors d'atteinte : au plus près
  const R = REACH.sail, W = 2 * R + 1, key = (x, y) => (x - x0 + R) * W + (y - y0 + R), from = new Map([[key(x0, y0), -1]]), Q = [[x0, y0]], land = !wet(s, gx, gy); let best = [x0, y0], bd = Math.hypot(gx - x0, gy - y0);
  for (let i = 0; i < Q.length && bd > 0; i++) {
    const [x, y] = Q[i], k = key(x, y); for (const [dx, dy] of D8) {
      let u = x + dx, v = y + dy; if (!wet(s, u, v)) { const o = under(s, u, v, dx, dy); if (!o) continue; [u, v] = o; } else if (dx && dy && !wet(s, u, y) && !wet(s, x, v)) continue; if (Math.abs(u - x0) > R || Math.abs(v - y0) > R || from.has(key(u, v)) || !wet(s, u, v)) continue;
      from.set(key(u, v), k); Q.push([u, v]); const d = Math.hypot(gx - u, gy - v); if (d < bd) { bd = d; best = [u, v]; }
    }
  }
  const out = []; for (let k = key(best[0], best[1]); from.get(k) !== -1; k = from.get(k)) out.push([Math.floor(k / W) - R + x0, (k % W) - R + y0]); out.reverse();
  if (land) { let q = null, qd = bd; for (const [dx, dy] of D8) { const u = best[0] + dx, v = best[1] + dy, d = Math.hypot(gx - u, gy - v); if (d < qd && shore(s, u, v)) { qd = d; q = [u, v]; } } if (q) out.push(q); }
  return out;
}
