// www/src/climb_path.js — Le raccourci par-dessus (pur, headless, 0 aléa). Un habitant en chemin bute sur un rocher, une clôture, un
// tonneau, un pan de ruine : si le détour est long (ou s'il n'y en a pas) et que l'obstacle est à sa portée, il passe par-dessus d'un
// mouvement, comme le héros (climb.startClimb, franchissement dans le sens de la marche). Jamais une enceinte, un toit ni une tour : on
// ne franchit pas le rempart d'un bourg pour aller au puits (ça, c'est l'affaire des brigands : climb_ai.js). npc_path.stepPath appelle
// s.vault quand le détour calculé est trop long ; installClimb (climb_ai.js) l'y pose.
import { getNpc } from './state.js';
import { MATH_CAPS } from './data_world.js';
import { CLIMB, siteAt } from './climb_site.js'; import { thingAt } from './thing_at.js';
import { aloft, climbPlan, startClimb } from './climb.js';

const FL = MATH_CAPS.FLAGS, N = {};
export const VAULT = Object.freeze({ detour: 5, top: CLIMB.ledge, kinds: /^(rock|stone|ruin|prop)$/ }); // cases de détour qui valent un passage par-dessus ; hauteur au plus ; ce qu'un passant franchit

// Le détour (chemin P de npc_path) mérite-t-il un passage par-dessus ? P n'atteint pas (tx, ty), ou fait plus de detour cases de trop.
export function detourLong(P, x0, y0, tx, ty) { return detourLong.of(P, x0, y0, tx, ty) > VAULT.detour; }
// Cases de trop que fait ce chemin (99 : il n'y arrive pas).
detourLong.of = (P, x0, y0, tx, ty) => { const n = P.length >> 1; return !n || P[P.length - 2] !== tx || P[P.length - 1] !== ty ? 99 : n - Math.max(Math.abs(tx - x0), Math.abs(ty - y0)); };

// i passe par-dessus la case voisine (n.gridX + dx, n.gridY + dy) et retombe derrière, si c'est sensé. true : il s'y est lancé.
export function vaultOver(s, i, n, dx, dy) {
  if (i === s.playerIdx || (!dx && !dy) || (dx && dy) || aloft(s, i)) return false; // droit devant seulement : pas d'angle de mur
  if (!n) n = getNpc(s, i, N);
  if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.COMBAT | FL.PRISON | FL.ASLEEP)) return false;
  const x = n.gridX + dx, y = n.gridY + dy, o = s.blocked && s.blocked(x, y) ? siteAt(s, x, y, n.gridX, n.gridY) : null;
  if (!o || !VAULT.kinds.test(o.k) || o.top > VAULT.top || o.sheer) return false;
  const bx = x + dx, by = y + dy; if (!s.blocked || s.blocked(bx, by) || s.blocked(bx, by, i) || thingAt.apart(n.gridX, n.gridY, bx, by, s)) return false; // il faut où retomber
  const pl = climbPlan(s, i, x, y, n); if (!pl || !pl.cross) return false;
  return !!startClimb(s, i, x, y, [dx, dy]);
}
