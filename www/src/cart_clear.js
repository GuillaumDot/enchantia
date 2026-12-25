// www/src/cart_clear.js — Rien ni personne ne reste dans un attelage (pur). Un attelage tient deux cases, celle du cheval et celle de
// la caisse ; une épave, la sienne. Les passants des bourgs les contournent déjà (collide.js, npc_path.js), les cavaliers aussi
// (riders.js). Restent ceux que d'autres rouages mènent sans regarder : marcheurs des routes, porteurs de nouvelles, quelqu'un qui
// sort de chez lui. clearRigs les range, une fois par minute, après tout le monde : quiconque n'est pas de l'équipage fait un pas
// de côté, vers le bas-côté le plus proche, jamais à travers. sideOf : la case libre où se ranger.
import { MATH_CAPS } from './data_world.js';
import { setNpc } from './state.js';
import { occupantAt } from './collide.js';
import { cartsOf } from './caravan.js';

const FL = MATH_CAPS.FLAGS, ST = 64, RING = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2]];
const key = (x, y) => x * 4096 + y;

// Cases tenues par les attelages et les épaves : clé -> charrette (cheval compris, même en marche).
export function rigCells(s) {
  const K = new Map();
  for (const c of cartsOf(s)) if (c.rot < 99) { K.set(key(c.cx, c.cy), c); if (c.st < 2) K.set(key(c.x, c.y), c); }
  return K;
}
// Case libre où l'être j se range depuis (x, y) : ni décor, ni attelage, ni personne ; d'abord de côté par rapport à l'attelage c.
export function sideOf(s, K, c, j, x, y) {
  const ax = c ? c.x - c.cx : 0, ay = c ? c.y - c.cy : 0; let best = null, bd = 1e9;
  for (const [dx, dy] of RING) {
    const nx = x + dx, ny = y + dy; if (K.get(key(nx, ny)) || s.blocked(nx, ny) || occupantAt(s, nx, ny, j) >= 0) continue;
    const d = Math.abs(dx) + Math.abs(dy) + Math.abs(dx * ax + dy * ay) * 0.5; if (d < bd) { bd = d; best = [nx, ny]; } // dans l'axe : on resterait devant les roues
  }
  return best;
}
// Fin de minute : nul autre que l'équipage sur les cases d'un attelage. Retourne le nombre d'êtres rangés.
export function clearRigs(s) {
  if (!s.blocked || !cartsOf(s).length) return 0;
  const K = rigCells(s), dv = s.dv, hx = s.playerIdx >= 0 ? dv.getInt16(s.playerIdx * ST + 4, true) : 1e9, hy = s.playerIdx >= 0 ? dv.getInt16(s.playerIdx * ST + 6, true) : 1e9; let n = 0;
  for (let j = 0, b = 0; j < s.npcCount; j++, b += ST) {
    const x = dv.getInt16(b + 4, true), y = dv.getInt16(b + 6, true), c = K.get(key(x, y)); if (!c || j === c.h || j === c.drv || j === s.playerIdx) continue;
    const f = dv.getUint32(b + 32, true), e = s.ext[j]; if (!(f & FL.ALIVE) || f & FL.DEAD || (e && (e.cart === c.id || e.ride || e.lift || e.rider !== undefined))) continue; // équipage, voyageurs à bord ; cavalier et monture : riders.js
    const to = sideOf(s, K, c, j, x, y); if (!to) continue;
    setNpc(s, j, { gridX: to[0], gridY: to[1] }); n++; if (s.rt && s.rt[j]) s.rt[j].path = null;
    if (Math.abs(x - hx) < 30 && Math.abs(y - hy) < 30) s.events.push({ t: 'nudge', idx: j, by: c.h, how: 'aside', tick: s.tick }); // vu : il s'écarte comme devant le héros
  }
  return n;
}
