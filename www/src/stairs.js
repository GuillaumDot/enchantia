// www/src/stairs.js — Prendre l'escalier (pur) : le geste « Monter » ou « Descendre » quand le héros est à une case de la cage de son bâtiment, sans
// cloison entre eux ; les deux au choix quand la même cage monte et descend. Refusé en plein combat, à un prisonnier, à qui l'on arrête, et les bras
// pris par un corps ou une caisse. Le changement de niveau lui-même : levels.js ; le corps qui monte et les pas : stairs_fx.js, stair_walk.js.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { roomAt, roomById, furnAt } from './interiors.js';
import { setLevel } from './levels.js';
import { PRIO } from './act_rank.js';
import { roomBlock } from './doors.js';

const FL = MATH_CAPS.FLAGS, N = {}, UP = 'stup', DOWN = 'stdn', HOLE = 'sthole';
const nameOf = (r, k) => { if (!k) return 'Rez-de-chaussée'; const f = r.floors.find((q) => q.k === k) || (roomAt.den && roomAt.den(r)); return k < 0 ? f.spec.rooms[0][0] : k > 1 ? 'Combles' : 'Étage'; };
const has = (s, r, k) => k === 0 || (r.floors.some((f) => f.k === k) && !(k > 0 && roomBlock.works && roomBlock.works.gut(s, r.x, r.y))) || (k === -1 && !!findStair.den && findStair.den(s, r)); // la trappe d'un repaire de voleurs, quand le héros la connaît (guild_find.js) ; plus d'étage sous un toit tombé (works.js)
const why = (s, p) => (s.combat ? 'Pas en plein combat !' : p.bitFlags & FL.PRISON ? 'Le geôlier garde l\'escalier.' : s.arrest ? 'On te tient. Réponds d\'abord.' : findStair.busy && findStair.busy(s) ? 'Pose d\'abord ce que tu portes.' : '');

// Sur la marche même, l'escalier passe avant les gens d'à côté (rien d'autre à y faire) ; à une case, il vaut une porte.
export function findStair(s, p) {
  if (s.net) return null; // invité d'une île ouverte : une maison ne montre qu'un niveau, celui de son hôte ; il le suit (levels.js)
  const r = roomAt(p.gridX, p.gridY), c = r && r.stair; if (!c || !roomAt.on(r, p.gridX, p.gridY)) return null;
  const d = Math.max(Math.abs(c.x - p.gridX), Math.abs(c.y - p.gridY)); if (d > 1 || (d && furnAt.cut(p.gridX, p.gridY, c.x, c.y)) || why(s, p)) return null;
  const up = has(s, r, r.lv + 1), dn = has(s, r, r.lv - 1); if (!up && !dn) return null; const k = r.lv < 0 || (up && r.lv === 0) || !dn ? r.lv + 1 : r.lv - 1, it = { kind: 'room', sub: k > r.lv ? UP : DOWN, label: k > r.lv ? 'Monter' : 'Descendre', name: nameOf(r, k), rid: r.id, id: 'st' + r.id, x: c.x, y: c.y, dist: d, tier: d ? PRIO.door : PRIO.held }; // debout sur la marche, l'escalier passe devant les meubles
  if (up && dn) { it.label = it.name = 'Escalier'; it.menu = [{ k: UP, label: `Monter : ${nameOf(r, r.lv + 1)}` }, { k: DOWN, label: `Descendre : ${nameOf(r, r.lv - 1)}` }]; }
  const hole = findStair.hole ? findStair.hole(s, r) : ''; if (hole) { it.label = it.name = 'Échelle'; it.menu = [{ k: UP, label: `Monter : ${nameOf(r, r.lv + 1)}` }, { k: HOLE, label: hole }]; } // du repaire vers l'égout (guild_drain.js)
  return it;
}
findStair.at = (s, p, x, y) => { const r = roomAt(x, y); return r && r.stair && r.stair.x === x && r.stair.y === y ? findStair(s, p) : null; }; // tapé du doigt
findStair.is = (it) => !!it && it.kind === 'room' && (it.sub === UP || it.sub === DOWN);
// Le chemin du corps dans la cage, du niveau lo au niveau du dessus (up) ou l'inverse : points [x, z, montée de 0 à 1], en m ; yaw : face à l'échelle. La volée va
// de gauche à droite au fond de la case, l'échelle est contre le mur dans le coin gauche (modèles : scripts/decor/levels.mjs, repère de la cage).
findStair.way = (r, lo, up) => {
  const L = r.levels.get(lo), it = L && L.items.find((q) => q.stair && /^int_(stair_|ladder)/.test(q.k)); if (!it) return null;
  const c = Math.cos(it.rot), n = Math.sin(it.rot), at = (x, z, h) => [it.x * 2 + x * c + z * n, it.y * 2 - x * n + z * c, h], lad = it.k === 'int_ladder';
  const m = it.k === 'int_stair_stone' ? 10 : 11, pts = lad ? [at(-0.62, 0.45, 0), at(-0.62, 0.05, 0), at(-0.62, -0.5, 1), at(-0.62, 0.45, 1)] : [at(-0.95, 0.3, 0), at(-0.95, -0.5, 0.5 / m), at(0.95 - 0.95 / m, -0.5, 1), at(0.95, 0.3, 1)];
  return { pts: up ? pts : pts.reverse(), yaw: lad ? it.rot + Math.PI : undefined, steps: lad ? null : { a: at(-0.95, -0.5).slice(0, 2), b: at(0.95, -0.5).slice(0, 2), n: m, w: 0.42 } }; // steps : les marches du modèle (stair_walk.js)
};
findStair.UP = UP; findStair.DOWN = DOWN;
// Debout au pied de l'escalier, le héros pousse vers (dx, dy) sans pouvoir avancer : contre la volée il monte, vers la trémie (à gauche) il descend ; { it, opt } ou null.
export function bumpStair(s, idx, dx, dy) {
  const p = getNpc(s, idx, N), r = roomAt(p.gridX, p.gridY), c = r && r.stair; if (!c || c.x !== p.gridX || c.y !== p.gridY) return null;
  const it = findStair(s, p), L = it && r.levels.get(r.lv); if (!L || !L.face) return null; const [nx, ny] = L.face, side = dx * ny - dy * nx; if (dx * nx + dy * ny > 0) return null; // il s'en va vers la pièce
  if (!it.menu) return { it, opt: it.sub }; const opt = side < 0 ? DOWN : UP; return it.menu.some((q) => q.k === opt) ? { it, opt } : null;
}
findStair.den = null; findStair.hole = null; findStair.busy = null; // posé par sim_core : les bras pris (tote.js)

// { ok, text } ; opt : stup | stdn, le choix au menu.
export function useStair(s, idx, it, opt) {
  const r = roomById(it.rid), p = getNpc(s, idx, N), c = r && r.stair; if (idx !== s.playerIdx || !c || !roomAt.on(r, p.gridX, p.gridY) || Math.max(Math.abs(c.x - p.gridX), Math.abs(c.y - p.gridY)) > 1) return { ok: false, text: 'Trop loin de l\'escalier.' };
  const no = why(s, p); if (no) return { ok: false, text: no };
  if (opt === HOLE) return findStair.hole && findStair.hole(s, r) ? findStair.hole.use(s, idx, r) : { ok: false, text: '' };
  const k = r.lv + ((opt || it.sub) === UP ? 1 : -1); return has(s, r, k) && setLevel.climb(s, r, k) ? { ok: true, text: nameOf(r, k), lv: k } : { ok: false, text: 'L\'escalier ne va pas plus loin.' };
}
