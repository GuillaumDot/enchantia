// www/src/stairs.js — Prendre l'escalier (pur) : le geste « Monter » ou « Descendre » quand le héros est devant la cage de son bâtiment ou à côté, sans
// cloison entre eux ; les deux au choix quand la même cage monte et descend. Refusé en plein combat, à un prisonnier, à qui l'on arrête, et les bras
// pris par un corps ou une caisse. Le changement de niveau lui-même : levels.js ; le corps qui monte et les pas : stairs_fx.js, stair_walk.js.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { roomAt, roomById, furnAt } from './interiors.js';
import { setLevel } from './levels.js';
import { PRIO, aimAt } from './act_rank.js';
import { roomBlock } from './doors.js';

const FL = MATH_CAPS.FLAGS, N = {}, UP = 'stup', DOWN = 'stdn', HOLE = 'sthole';
const nameOf = (r, k) => { if (!k) return 'Rez-de-chaussée'; const f = r.floors.find((q) => q.k === k) || (roomAt.den && roomAt.den(r)); return k < 0 ? f.spec.rooms[0][0] : k > 1 ? 'Combles' : 'Étage'; };
const has = (s, r, k) => k === 0 || (r.floors.some((f) => f.k === k) && !(k > 0 && roomBlock.works && roomBlock.works.gut(s, r.x, r.y))) || (k === -1 && !!findStair.den && findStair.den(s, r)); // la trappe d'un repaire de voleurs, quand le héros la connaît (guild_find.js) ; plus d'étage sous un toit tombé (works.js)
const why = (s, p) => (s.combat ? 'Pas en plein combat !' : p.bitFlags & FL.PRISON ? 'Le geôlier garde l\'escalier.' : s.arrest ? 'On te tient. Réponds d\'abord.' : findStair.busy && findStair.busy(s) ? 'Pose d\'abord ce que tu portes.' : '');

// À la case de devant (r.stair.f) ou à côté de la cage, assez près pour en faire le tour : il vaut une porte. n : l'être qui le prend.
const reach = (r, x, y) => { const c = r.stair; return Math.max(Math.abs(c.x - x), Math.abs(c.y - y), Math.abs(c.f[0] - x), Math.abs(c.f[1] - y)) <= 1 && !furnAt.cut(x, y, c.x, c.y) && !furnAt.cut(x, y, c.f[0], c.f[1]); };
// Au pied de l'escalier et tourné vers lui : c'est lui qu'il veut, à égalité avec qui se tient là (la visée tranche) ; sinon les gens d'abord, comme pour une porte.
const faced = (c, p) => { const l = aimAt.look; return !!l && (l.id === undefined || l.id === p.entityId) && c.f[0] === p.gridX && c.f[1] === p.gridY && -(l.fx * c.n[0] + l.fy * c.n[1]) > 0.7; };
export function findStair(s, p) {
  if (s.net) return null; // invité d'une île ouverte : une maison ne montre qu'un niveau, celui de son hôte ; il le suit (levels.js)
  const r = roomAt(p.gridX, p.gridY), c = r && r.stair; if (!c || !roomAt.on(r, p.gridX, p.gridY)) return null;
  if (!reach(r, p.gridX, p.gridY) || why(s, p)) return null;
  const up = has(s, r, r.lv + 1), dn = has(s, r, r.lv - 1); if (!up && !dn) return null; const k = r.lv < 0 || (up && r.lv === 0) || !dn ? r.lv + 1 : r.lv - 1, it = { kind: 'room', sub: k > r.lv ? UP : DOWN, label: k > r.lv ? 'Monter' : 'Descendre', name: nameOf(r, k), rid: r.id, id: 'st' + r.id, x: c.x, y: c.y, dist: 1, tier: faced(c, p) ? PRIO.talk : PRIO.door };
  if (up && dn) { it.label = it.name = 'Escalier'; it.menu = [{ k: UP, label: `Monter : ${nameOf(r, r.lv + 1)}` }, { k: DOWN, label: `Descendre : ${nameOf(r, r.lv - 1)}` }]; }
  const hole = findStair.hole ? findStair.hole(s, r) : ''; if (hole) { it.label = it.name = 'Échelle'; it.menu = [{ k: UP, label: `Monter : ${nameOf(r, r.lv + 1)}` }, { k: HOLE, label: hole }]; } // du repaire vers l'égout (guild_drain.js)
  return it;
}
findStair.at = (s, p, x, y) => { const r = roomAt(x, y); return r && r.stair && r.stair.x === x && r.stair.y === y ? findStair(s, p) : null; }; // tapé du doigt
findStair.is = (it) => !!it && it.kind === 'room' && (it.sub === UP || it.sub === DOWN);
// Le chemin du corps dans la cage, du niveau lo au niveau du dessus (up) ou l'inverse : points [x, z, montée de 0 à 1, 1 sur les marches], en m ; yaw : face à
// l'échelle. L'escalier remplit sa case et tourne : on le prend devant à droite, il monte vers le fond, fait demi-tour contre le mur et débouche devant à gauche,
// à l'aplomb de la trémie. Toujours à 0,5 m des murs, on entre et on sort côté pièce. L'échelle est au fond à gauche. Modèles : scripts/decor/levels.mjs
// (repère de la cage : +z vers la pièce ; RISERS, SIDE, NOSE et OUT y ont les mêmes valeurs).
const RISERS = 14, SIDE = 0.5, NOSE = 0.95, OUT = 1.3, BEND = Math.PI * SIDE, LEN = NOSE * 2 + BEND, ARC = 12, SHOW = 0.92; // marches ; écart de la foulée au milieu, nez de la première marche, pied de l'escalier dans la pièce, demi-tour, ligne de foulée (m) ; tronçons du demi-tour ; part de la montée où l'étage apparaît
findStair.way = (r, lo, up) => {
  const L = r.levels.get(lo), it = L && L.items.find((q) => q.stair && /^int_(stair_|ladder)/.test(q.k)); if (!it) return null;
  const c = Math.cos(it.rot), n = Math.sin(it.rot), at = (x, z, h) => [it.x * 2 + x * c + z * n, it.y * 2 - x * n + z * c, h], lad = it.k === 'int_ladder';
  if (lad) { const P = [at(-0.62, OUT, 0), at(-0.62, 0.05, 0), at(-0.62, -0.5, 1), at(-0.62, OUT, 1)]; return { pts: up ? P : P.reverse(), yaw: it.rot + Math.PI, steps: null, at: SHOW }; }
  const on = (m) => { const h = Math.min(1, m / LEN + 0.5 / RISERS), a = (m - NOSE) / SIDE, p = m <= NOSE ? at(SIDE, NOSE - m, h) : a >= Math.PI ? at(-SIDE, m - NOSE - BEND, h) : at(Math.cos(a) * SIDE, -Math.sin(a) * SIDE, h); p.push(1); return p; }; // à m mètres du nez de la première marche
  const pts = [at(SIDE, OUT, 0), on(0)]; for (let i = 0; i <= ARC; i++) pts.push(on(NOSE + (BEND * i) / ARC)); pts.push(on(LEN - LEN / RISERS / 2), at(-SIDE, OUT, 1));
  const m = (x, z, soft) => { const dx = x - it.x * 2, dz = z - it.y * 2, u = dx * c - dz * n, v = dx * n + dz * c; if (!soft && (Math.abs(u) > 0.97 || v > NOSE || v < -0.97)) return null; return v >= 0 ? (u > 0 ? NOSE - v : NOSE + BEND + v) : NOSE + Math.atan2(-v, u) * SIDE; };
  return { pts: up ? pts : pts.reverse(), turn: 1, at: SHOW, steps: { n: RISERS, len: LEN, s: m } }; // steps : les marches du modèle (stair_walk.js)
};
// Pris d'à côté de la cage (le corps en x, z, m) : le coin par où passer pour en faire le tour, ou null.
findStair.round = (r, x, z) => { const c = r.stair, [nx, ny] = c.n, dx = x - c.x * 2, dz = z - c.y * 2, u = dx * ny - dz * nx, v = dx * nx + dz * ny; if (v > 1.05) return null; const q = Math.sign(u) * 1.25; return [c.x * 2 + q * ny + 1.25 * nx, c.y * 2 - q * nx + 1.25 * ny]; };
findStair.UP = UP; findStair.DOWN = DOWN;
// Devant la cage, le héros pousse contre elle vers (dx, dy) : il la prend ; quand elle monte et descend, tout droit ou à droite il monte, vers la gauche (la trémie) il descend. { it, opt } ou null.
export function bumpStair(s, idx, dx, dy) {
  const p = getNpc(s, idx, N), r = roomAt(p.gridX, p.gridY), c = r && r.stair; if (!c || c.f[0] !== p.gridX || c.f[1] !== p.gridY) return null;
  const it = findStair(s, p), [nx, ny] = c.n, l = Math.hypot(dx, dy) || 1, side = (dx * ny - dy * nx) / l; if (!it || (dx * nx + dy * ny) / l > -0.6) return null; // il va ailleurs
  if (!it.menu) return { it, opt: it.sub }; const opt = side < -0.15 ? DOWN : UP; return it.menu.some((q) => q.k === opt) ? { it, opt } : null;
}
// Le pouce pousse vers (wx, wy), direction libre, devant la cage : à 37° près il la prend tout droit au lieu de glisser à côté (à 53° près quand elle monte et
// descend : c'est de biais qu'il choisit). Le pas droit vers elle, ou null.
bumpStair.aim = (s, idx, wx, wy) => {
  const p = getNpc(s, idx, N), r = roomAt(p.gridX, p.gridY), c = r && r.stair; if (!c || c.f[0] !== p.gridX || c.f[1] !== p.gridY) return null; const it = findStair(s, p), l = Math.hypot(wx, wy);
  return it && l > 0 && -(wx * c.n[0] + wy * c.n[1]) >= (it.menu ? 0.6 : 0.8) * l ? { dx: -c.n[0], dy: -c.n[1] } : null;
};
findStair.den = null; findStair.hole = null; findStair.busy = null; // posé par sim_core : les bras pris (tote.js)

// { ok, text } ; opt : stup | stdn, le choix au menu.
export function useStair(s, idx, it, opt) {
  const r = roomById(it.rid), p = getNpc(s, idx, N), c = r && r.stair; if (idx !== s.playerIdx || !c || !roomAt.on(r, p.gridX, p.gridY) || !reach(r, p.gridX, p.gridY)) return { ok: false, text: 'Trop loin de l\'escalier.' };
  const no = why(s, p); if (no) return { ok: false, text: no };
  if (opt === HOLE) return findStair.hole && findStair.hole(s, r) ? findStair.hole.use(s, idx, r) : { ok: false, text: '' };
  const k = r.lv + ((opt || it.sub) === UP ? 1 : -1); return has(s, r, k) && setLevel.climb(s, r, k) ? { ok: true, text: nameOf(r, k), lv: k } : { ok: false, text: 'L\'escalier ne va pas plus loin.' };
}
