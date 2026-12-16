// www/src/haul_tote.js — L'habitant qui range dans ses bras (pur, headless, 0 aléa). Ce qu'il peut soulever (tote.js : sa force contre le
// poids), il ne le pousse pas case par case : il va le prendre, le rapporte contre lui jusqu'à sa place et l'y repose (haul.js lui confie
// le rangement, j.arms). Il marche moins vite chargé ; quelqu'un sur la place : il attend et le dit ; la place prise par autre chose : il
// le pose à côté. Si on l'interrompt (peur, combat, sommeil), ce qu'il portait tombe à ses pieds (tote.stepTote) et le rangement s'arrête.
import { getNpc } from './state.js';
import { objInfo, liftKg } from './heft.js';
import { getPhysique } from './ecology.js';
import { BODY } from './body.js';
import { MOVE, kgOf, canRest } from './movables.js';
import { toteOf, liftObj, putDown, putSpot } from './tote.js';

const N = {}, D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
export const ARMS = Object.freeze({ pace: 9, slow: 7, quit: 900, wait: 60 }); // pas par case (+ slow à la limite de ses forces) ; patience
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));

// L'habitant w pourra-t-il le porter (poids, charge déjà sur lui) ? Les meubles bâtis et ce qui est fixé ne se portent pas.
export function armsJob(s, w, o) {
  if (!o || o.st || objInfo(o.k).fixed || (o.rec && o.rec[4] & MOVE.HELD)) return 0;
  const n = getNpc(s, w, N), kg = kgOf(s, o);
  return kg <= liftKg(s, w) && (n.carryGrams | 0) + kg * 1000 <= getPhysique(n).carryKg * 1000 * BODY.pinned ? 1 : 0;
}

function beside(s, x, y, n) { // case libre voisine de (x, y), la plus proche de l'habitant
  let best = null, bd = 1e9;
  for (const [dx, dy] of D8) { const cx = x + dx, cy = y + dy; if (s.blocked(cx, cy)) continue; const d = cheb(cx, cy, n.gridX, n.gridY) + (dx && dy ? 0.5 : 0); if (d < bd) { bd = d; best = [cx, cy]; } }
  return best;
}
function go(j, c, tx, ty, pace) { Object.assign(j.ov, { x: c[0], y: c[1], cx: tx, cy: ty, pace }); }

// Un pas d'un rangement à bras (haul.work). end() clôt le rangement ; say(kind, idx, o) fait parler. Retourne toujours true.
export function armsWork(s, j, o, n, end, say, poke) {
  const w = j.who, a = toteOf(s, w), mine = a && a.id === o.id;
  if (!mine) { // aller le prendre
    if (!o.rec || o.rec[4] & MOVE.HELD) return end(), true; // quelqu'un d'autre le porte, ou il est déjà rentré
    if (cheb(n.gridX, n.gridY, o.x, o.y) <= 1 && !(n.gridX === o.x && n.gridY === o.y)) {
      const c = liftObj(s, w, o); if (!c.ok) return end(), true;
      j.t = s.tick; j.lifted = 1; poke(s, w); return true;
    }
    const c = beside(s, o.x, o.y, n); if (!c || s.tick - j.t > ARMS.quit) return end(), true;
    if (j.ov.x !== c[0] || j.ov.y !== c[1]) { go(j, c, o.x, o.y, ARMS.pace); poke(s, w); }
    return true;
  }
  const hx = o.hx, hy = o.hy, r = Math.min(1, kgOf(s, o) / Math.max(1, liftKg(s, w))), pace = Math.round(ARMS.pace + ARMS.slow * r * r);
  if (cheb(n.gridX, n.gridY, hx, hy) <= 1 && !(n.gridX === hx && n.gridY === hy)) { // à côté de sa place : il l'y repose
    const why = canRest(s, a, hx, hy, [w]);
    if (!why) { putDown(s, w, null, '', [hx, hy]); say(s, 'done', w, a); return end(), true; }
    if (why === 'being' && s.tick - j.t < ARMS.quit) { if (++j.wait === ARMS.wait) say(s, 'move', w, a); return true; }
    const c = putSpot(s, w, [hx - n.gridX, hy - n.gridY]); if (c) putDown(s, w, null, '', c); return end(), true; // la place est prise : à côté
  }
  const c = beside(s, hx, hy, n); if (!c || s.tick - j.t > ARMS.quit) return end(), true;
  if (j.ov.x !== c[0] || j.ov.y !== c[1] || j.ov.pace !== pace) { go(j, c, hx, hy, pace); poke(s, w); }
  return true;
}

// Le rangement s'arrête (haul.drop) : s'il porte encore l'objet, il le pose là où il est.
export function armsDrop(s, j) { const a = toteOf(s, j.who); if (a && a.id === j.id) putDown(s, j.who, null, ''); }
