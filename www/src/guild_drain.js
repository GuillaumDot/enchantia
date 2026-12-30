// www/src/guild_drain.js — Le repaire des voleurs donne aussi sur l'égout du bourg (pur : 0 DOM/Three/aléa). Au fond, là où le réseau passe au plus près de
// la cave, des planches mal jointes : qui connaît le repaire les pousse et y entre par-dessous ; du repaire, l'échelle propose de descendre à l'égout.
// Qui traîne là la nuit entend parler derrière les planches, et a trouvé. Le réseau des égouts (drain_map.js, drain_walk.js) est branché par
// chores.installChores, après installDrains : linkSewer(drain_map, drain_walk). Sans lui, rien ne change.
import { setNpc } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { roomById } from './interiors.js';
import { surfX } from './under.js';
import { setLevel } from './levels.js';
import { landing, useMine } from './mine_walk.js';
import { zoneGraph } from './zone_graph.js';
import { findStair } from './stairs.js';
import { PRIO } from './act_rank.js';
import { DEN, denRoom } from './guild_den.js';
import { guildOf } from './guild.js';
import { denKnown, denFolk, findDen, stepFind } from './guild_find.js';

export const LINK = { drain_map: null, drain_walk: null };
const D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]], OFF = [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3], [6, 0], [-6, 0], [0, 6], [0, -6]], cheb = (a, b, x, y) => Math.max(Math.abs(a - x), Math.abs(b - y));

// Les planches du repaire dn, au fond : [X, y], ou null. Loin du pied d'une échelle, qui garde son geste à elle. Le tracé vient de la graine : on ne le cherche qu'une fois.
export function plankOf(s, town, rm) {
  if (!LINK.drain_map || !rm) return null; const M = s._gdr || (s._gdr = new Map()); if (M.has(rm.id)) return M.get(rm.id); const { drainNear, footAt, drainKind } = LINK.drain_map, wall = (q) => !drainKind || D4.some(([a, b]) => !drainKind(s, q[0] + a, q[1] + b)), { x, y } = rm.stair, o = drainNear(s, town, x, y); let c = null, bd = 1e9;
  if (o) for (const [a, b] of OFF) { const q = drainNear(s, town, surfX(o[0]) + a, o[1] + b), d = Math.hypot(surfX(q[0]) - x, q[1] - y) + (wall(q) ? 0 : 6); if (d < bd && !footAt(s, q[0], q[1], 1)) { bd = d; c = q; } } M.set(rm.id, c); return c;
}
const near = (s, p, r, f) => { const x = surfX(p.gridX); for (const T of SETTLEMENTS) { if (!DEN.towns.test(T.kind) || cheb(T.x, T.y, x, p.gridY) > (T.r | 0) + 16) continue; const G = guildOf(s, T.id), rm = G && denRoom(G.r), c = rm && plankOf(s, T.id, rm); if (c && cheb(c[0], c[1], p.gridX, p.gridY) <= r) return f(G, rm, c); } return null; };

// Au fond (findDrain.more) : le geste devant les planches, pour qui connaît le repaire.
export const findPlank = (s, p) => (s.net ? null : near(s, p, 1, (G, rm, c) => (denKnown(s, G) ? { kind: 'drain', sub: 'den', id: 'drden', rid: rm.id, label: 'Entrer', name: DEN.pin, x: c[0], y: c[1], dist: cheb(c[0], c[1], p.gridX, p.gridY), tier: PRIO.door } : null))); // un invité entre au repaire avec son hôte
findPlank.near = near; // le rendu (gfx_plank.js)
const train = (s, idx) => { if (s.squad) { s.squad.tr = null; s.squad.fk = ''; } return useMine.train ? useMine.train(s, idx, true) : []; }, move = (s, i, x, y) => { setNpc(s, i, { gridX: x, gridY: y }); if (zoneGraph.stamp) zoneGraph.stamp(s, i); if (s.rt && i !== s.playerIdx) s.rt[i] = undefined; };
// Entrer par-dessous (useDrain.more), avec les siens : on débouche au pied de l'échelle de la cave.
export function pushPlank(s, idx, it) {
  if (it.sub !== 'den') return null; if (idx !== s.playerIdx) return { ok: false, text: '' }; const rm = roomById(it.rid); if (!rm || !rm.stair) return { ok: false, text: 'Un mur, rien d\'autre.' }; const L = train(s, idx), { x, y } = rm.stair;
  move(s, idx, x, y); for (const i of L) move(s, i, rm.in[0], rm.in[1]); if (!setLevel.climb(s, rm, DEN.k)) { const z = landing(s, idx, it.x, it.y); move(s, idx, z[0], z[1]); for (const i of L) move(s, i, z[0], z[1]); return { ok: false, text: 'Les planches sont clouées.' }; }
  if (useMine.train && useMine.train.back) useMine.train.back(s); return { ok: true, text: DEN.pin }; // le cheval laissé à la bouche vient l'attendre devant la grange
}
// Du repaire vers l'égout (stairs.js, au choix de l'échelle).
const hole = (s, r) => (r.lv === DEN.k && !!LINK.drain_map && roomIs(s, r) && plankOf(s, r.town, r) ? 'Descendre : l\'égout' : '');
const roomIs = (s, r) => { const G = guildOf(s, r.town); return !!G && G.r.dn === r.id; };
hole.use = (s, idx, r) => { const c = plankOf(s, r.town, r); if (!c) return { ok: false, text: 'Rien que de la terre.' }; const L = train(s, idx); for (const i of [idx, ...L]) { const z = landing(s, i, c[0], c[1]); move(s, i, z[0], z[1]); } setLevel(s, r, 0); return { ok: true, text: 'L\'égout, derrière les planches.' }; };
findStair.hole = hole;
// Chaque minute, au fond : des voix derrière les planches, le repaire est trouvé.
stepFind.deep = (s, p) => !!near(s, p, 2, (G) => !denKnown(s, G) && denFolk(s, G.gid).length > 0 && findDen(s, G, 'drain'));

// Branchement : les deux modules de l'égout (null les débranche).
export function linkSewer(map, walk) {
  const old = LINK.drain_walk; LINK.drain_map = map || null; LINK.drain_walk = walk || null; if (walk) { LINK.drain_walk.findDrain.more = findPlank; LINK.drain_walk.useDrain.more = pushPlank; } else if (old) { old.findDrain.more = null; old.useDrain.more = null; } return !!walk;
}
