// www/src/stairs.js — Prendre l'escalier (pur) : le geste « Monter » ou « Descendre » quand le héros est à une case de la cage de son bâtiment, sans
// cloison entre eux ; les deux au choix quand la même cage monte et descend. Refusé en plein combat, à un prisonnier, à qui l'on arrête, et les bras
// pris par un corps ou une caisse. Le changement de niveau lui-même : levels.js ; le fondu et les pas : stairs_fx.js.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { roomAt, roomById, furnAt } from './interiors.js';
import { setLevel } from './levels.js';
import { PRIO } from './act_rank.js';

const FL = MATH_CAPS.FLAGS, N = {}, UP = 'stup', DOWN = 'stdn', HOLE = 'sthole';
const nameOf = (r, k) => { if (!k) return 'Rez-de-chaussée'; const f = r.floors.find((q) => q.k === k) || (roomAt.den && roomAt.den(r)); return k < 0 ? f.spec.rooms[0][0] : k > 1 ? 'Combles' : 'Étage'; };
const has = (s, r, k) => k === 0 || r.floors.some((f) => f.k === k) || (k === -1 && !!findStair.den && findStair.den(s, r)); // la trappe d'un repaire de voleurs, quand le héros la connaît (guild_find.js)
const why = (s, p) => (s.combat ? 'Pas en plein combat !' : p.bitFlags & FL.PRISON ? 'Le geôlier garde l\'escalier.' : s.arrest ? 'On te tient. Réponds d\'abord.' : findStair.busy && findStair.busy(s) ? 'Pose d\'abord ce que tu portes.' : '');

// Sur la marche même, l'escalier passe avant les gens d'à côté (rien d'autre à y faire) ; à une case, il vaut une porte.
export function findStair(s, p) {
  const r = roomAt(p.gridX, p.gridY), c = r && r.stair; if (!c || !roomAt.on(r, p.gridX, p.gridY)) return null;
  const d = Math.max(Math.abs(c.x - p.gridX), Math.abs(c.y - p.gridY)); if (d > 1 || (d && furnAt.cut(p.gridX, p.gridY, c.x, c.y)) || why(s, p)) return null;
  const up = has(s, r, r.lv + 1), dn = has(s, r, r.lv - 1), k = r.lv < 0 || (up && r.lv === 0) || !dn ? r.lv + 1 : r.lv - 1, it = { kind: 'room', sub: k > r.lv ? UP : DOWN, label: k > r.lv ? 'Monter' : 'Descendre', name: nameOf(r, k), rid: r.id, id: 'st' + r.id, x: c.x, y: c.y, dist: d, tier: d ? PRIO.door : PRIO.held }; // debout sur la marche, l'escalier passe devant les meubles
  if (up && dn) { it.label = it.name = 'Escalier'; it.menu = [{ k: UP, label: `Monter : ${nameOf(r, r.lv + 1)}` }, { k: DOWN, label: `Descendre : ${nameOf(r, r.lv - 1)}` }]; }
  const hole = findStair.hole ? findStair.hole(s, r) : ''; if (hole) { it.label = it.name = 'Échelle'; it.menu = [{ k: UP, label: `Monter : ${nameOf(r, r.lv + 1)}` }, { k: HOLE, label: hole }]; } // du repaire vers l'égout (guild_drain.js)
  return it;
}
findStair.at = (s, p, x, y) => { const r = roomAt(x, y); return r && r.stair && r.stair.x === x && r.stair.y === y ? findStair(s, p) : null; }; // tapé du doigt
findStair.is = (it) => !!it && it.kind === 'room' && (it.sub === UP || it.sub === DOWN);
findStair.den = null; findStair.hole = null; findStair.busy = null; // posé par sim_core : les bras pris (tote.js)

// { ok, text } ; opt : stup | stdn, le choix au menu.
export function useStair(s, idx, it, opt) {
  const r = roomById(it.rid), p = getNpc(s, idx, N), c = r && r.stair; if (!c || !roomAt.on(r, p.gridX, p.gridY) || Math.max(Math.abs(c.x - p.gridX), Math.abs(c.y - p.gridY)) > 1) return { ok: false, text: 'Trop loin de l\'escalier.' };
  const no = why(s, p); if (no) return { ok: false, text: no };
  if (opt === HOLE) return findStair.hole && findStair.hole(s, r) ? findStair.hole.use(s, idx, r) : { ok: false, text: '' };
  const k = r.lv + ((opt || it.sub) === UP ? 1 : -1); return has(s, r, k) && setLevel.climb(s, r, k) ? { ok: true, text: nameOf(r, k), lv: k } : { ok: false, text: 'L\'escalier ne va pas plus loin.' };
}
