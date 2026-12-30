// www/src/drain_walk.js — Descendre dans l'égout et en remonter (pur, 0 DOM/Three/aléa) : le héros, ses compagnons, qui lui court après, et tout habitant qui a à y
// faire. Dans la rue, le bouton dit « Descendre » devant chaque bouche ; en bas, « Remonter » au pied de chaque échelle, qui ramène à la bouche d'au-dessus :
// on entre par la taverne, on ressort à la porte du bourg. La case d'arrivée est une vraie case (drain_map.js) : la partie se garde au fond. Une bouche condamnée
// ne s'ouvre plus, et des pierres barrent la vieille galerie derrière elle : on les dégage d'en haut comme d'en bas. L'écran : sewer_fx.js.
//   findDrain(s, p) -> { kind: 'drain', sub: 'in' | 'out' | 'dig', … } ou null        useDrain(s, idx, it) -> { ok, text }        useDrain.no -> ce qui empêche, ou ''
//   findDrain.more(s, p) : ce qu'un autre module propose au fond (null par défaut)     walkIn(s, idx, q) : descendre par la bouche q (menu d'under_road.js)
//   passDrain(s, i, q, 'in' | 'out') : l'être i change d'étage par la bouche q         drainLeg(s, i, n, r, [x, y], p) : un pas de l'être i vers cette case, où
//   qu'elle soit (rue ou fond) : il va à la bouche la plus proche, passe, continue ; rend 1 arrivé, 0 en route, -1 s'il n'y arrive pas
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { roomAt } from './interiors.js';
import { realX } from './fold.js';
import { surfX, UNDER } from './under.js';
import { landing, useMine } from './mine_walk.js';
import { stepPath } from './npc_path.js';
import { waypoint } from './mind_go.js';
import { slowOf } from './stance.js';
import { underAct } from './under_road.js';
import { zoneGraph } from './zone_graph.js';
import { PRIO } from './act_rank.js';
import { LOW, drainKind, drainUnit, drainOf, drainRoute, mouthNear, footAt, mouthShut } from './drain_map.js';

const FL = MATH_CAPS.FLAGS, P = {}, N = {}, PACE = 12, TRIES = 16, cheb = (x, y, a, b) => Math.max(Math.abs(x - a), Math.abs(y - b));
const LABEL = { in: 'Descendre', out: 'Remonter', dig: 'Dégager l\'éboulis' };
export const under = (x) => x < LOW; // sous la rue ?
export const outOf = (q) => (q.sew ? [q.x + Math.round(Math.sin(q.rot)), q.y + Math.round(Math.cos(q.rot))] : [q.x, q.y]); // où l'on se retrouve dehors : devant la grille
const act = (sub, q, x, y, d, name) => ({ kind: 'drain', sub, id: 'dr' + sub + q.id, q: q.id, m: q.m, label: LABEL[sub], name, x, y, dist: d, tier: PRIO.door });

export function findDrain(s, p) {
  const x = p.gridX, y = p.gridY;
  if (x >= UNDER.EDGE) { if (x > 1024 || roomAt(x, y)) return null; const q = mouthNear(s, x, y, 1); return q && q.m === undefined ? act('in', q, q.x, q.y, cheb(q.x, q.y, x, y), q.name) : null; } // les quatre bouches du souterrain ont leur menu (under_road.findUnder)
  if (!under(x)) return null; const q = footAt(s, x, y, 1);
  if (q) { const f = drainOf.foot(q); return act(mouthShut(s, q) ? 'dig' : 'out', q, f[0], f[1], cheb(f[0], f[1], x, y), mouthShut(s, q) ? 'Bouche condamnée' : 'Au jour'); }
  const c = drainUnit.neck(s, x, y); if (c) return act('dig', { id: 'n' + c.m, m: c.m }, x - surfX(x) + c.x, c.y, 1, 'Éboulis'); return findDrain.more ? findDrain.more(s, p) : null;
}
findDrain.more = null; // un autre passage au fond (le repaire d'un autre module) : rend une action { kind: 'drain', sub: son mot, id, label, name, x, y, dist, tier } ; useDrain.more(s, idx, it) -> { ok, text } la fait, au plus noir du fondu
// La bouche dont parle le geste it, où que soit le héros.
export function mouthOfAct(s, it) { const x = surfX(it.x), L = [mouthNear(s, x, it.y, 0), footAt(s, it.x, it.y, 0)]; return L.find((q) => q && q.id === it.q) || null; }

// L'être i passe par la bouche q. Rend la case où il arrive.
export function passDrain(s, i, q, k) {
  const c = k === 'in' ? drainOf.foot(q) : outOf(q), z = landing(s, i, c[0], c[1]); setNpc(s, i, { gridX: z[0], gridY: z[1] }); zoneGraph.stamp(s, i);
  const r = s.rt && s.rt[i]; if (r) Object.assign(r, { path: null, act: '', tx: z[0], ty: z[1], stuck: 0, halt: null, dk: 0, hw: null, in: 0, rw: null });
  if (i !== s.playerIdx) s.events.push({ t: 'drain_hop', idx: i, k, q: q.id, x: q.x, y: q.y, tick: s.tick }); return z;
}
function through(s, idx, q, k) { // le héros, et qui le suit
  const near = useMine.train(s, idx, k === 'in'), z = passDrain(s, idx, q, k); if (s.squad && idx === s.playerIdx) { s.squad.tr = null; s.squad.fk = ''; } for (const i of near) passDrain(s, i, q, k); if (k === 'out' && idx === s.playerIdx) useMine.train.back(s);
  s.events.push({ t: 'drain_go', idx, k, q: q.id, x: z[0], y: z[1], tick: s.tick }); return z;
}
export function walkIn(s, idx, q) {
  const no = useDrain.why(s, idx, q, 'in'); if (no) return { ok: false, text: no }; underAct.toll.pay(s, idx, q); through(s, idx, q, 'in'); const e = s.ext[idx] || {}, dark = !(e.lit > s.tick);
  return { ok: true, in: 1, text: (q.sew ? q.name : 'Vieille galerie') + (dark ? '. Il y fait noir : allume une torche.' : '') };
}
underAct.walk = walkIn;
export function useDrain(s, idx, it) {
  if (!LABEL[it.sub]) return (useDrain.more && useDrain.more(s, idx, it)) || { ok: false, text: '' }; if (it.sub === 'dig') { const r = underAct(s, idx, { m: it.m }, 'ug_dig'); return r || { ok: false, text: '' }; } const q = mouthOfAct(s, it); if (!q) return { ok: false, text: 'Il n\'y a pas de passage ici.' };
  if (it.sub === 'in') return walkIn(s, idx, q); const no = useDrain.why(s, idx, q, 'out'); if (no) return { ok: false, text: no }; through(s, idx, q, 'out'); return { ok: true, text: q.sew ? 'La rue' : q.name };
}
useDrain.why = (s, idx, q, k) => {
  const n = getNpc(s, idx, P), no = useMine.train.held(s, n); if (no) return no; if (mouthShut(s, q)) return k === 'in' ? 'Des pierres plein la bouche : on ne passe plus.' : 'Des pierres bouchent la sortie.';
  const fee = k === 'in' ? underAct.toll(s, q) : 0; return fee && n.copper < fee ? `« ${fee} pièces, ou tu restes au jour. »` : '';
};
useDrain.more = null;
useDrain.no = (s, idx, it) => { if (it.sub === 'dig' || !LABEL[it.sub]) return useMine.train.held(s, getNpc(s, idx, P)); const q = mouthOfAct(s, it); return q ? useDrain.why(s, idx, q, it.sub) : 'Il n\'y a pas de passage ici.'; };

// --- Les autres ---
const nearest = (s, L, x, y) => { let b = null, bd = 1e9; for (const q of L) { if (mouthShut(s, q)) continue; const d = Math.hypot(q.x - x, q.y - y); if (d < bd) { bd = d; b = q; } } return b; };
export function wayOut(s, x, y) { const U = under(x) ? drainUnit.at(s, x, y) : null; if (U) return nearest(s, U.mouths, surfX(x), y); const D = drainUnit.reg(s), L = D.road.L.map((m) => ({ ...m, id: 'm' + m.m })); if (under(x) && !drainKind(s, x, y)) for (const q of D.L) if (q.u) L.push(...q.u.mouths); return nearest(s, L, surfX(x), y); } // la sortie de qui se tient au fond
export const wayIn = (s, c, x, y) => { const U = drainUnit.at(s, c[0], c[1]); return U ? nearest(s, U.mouths, x, y) : nearest(s, drainUnit.reg(s).road.L.map((m) => ({ ...m, id: 'm' + m.m })), x, y); }; // la bouche par où aller à la case c du fond

function street(s, i, n, r, c) { // par les rues, d'étape en étape
  const x = realX(n.gridX), far = cheb(x, n.gridY, c[0], c[1]) > 10, k = c[0] * 4096 + c[1]; if (far && (!r.hw || r.hwk !== k || (n.gridX === r.hw[0] && n.gridY === r.hw[1]))) { r.hw = waypoint(s, n, c[0], c[1]); r.hwk = k; }
  const t = far ? r.hw : c, q = t[0] * 4096 + t[1]; if (r.tx !== t[0] || r.ty !== t[1]) { if (r.lk !== q) { r.lk = q; r.lt = 0; } else if ((r.lt = (r.lt | 0) + 1) > TRIES) return false; r.tx = t[0]; r.ty = t[1]; r.path = null; r.stuck = 0; } return true;
}
function below(s, i, n, r, c) { // dans les boyaux : le chemin est tracé d'avance
  const k = c[0] * 4096 + c[1]; if (r.path && r.pk === k && r.pi < r.path.length && r.tx === c[0] && r.ty === c[1]) return true; const W = drainRoute(s, n.gridX, n.gridY, c[0], c[1]);
  if (!W || (r.lk === k && (r.lt = (r.lt | 0) + 1) > TRIES * 4)) return false; if (r.lk !== k) { r.lk = k; r.lt = 0; } r.tx = c[0]; r.ty = c[1]; r.path = W; r.pk = r.wayG = k; r.pi = 0; r.stuck = 0; return true;
}
export function drainLeg(s, i, n, r, c, p = getNpc(s, s.playerIdx, P), pace = PACE) {
  const deep = under(n.gridX), to = under(c[0]); let goal = c, q = null;
  if (deep !== to) { q = to ? wayIn(s, c, n.gridX, n.gridY) : wayOut(s, n.gridX, n.gridY); if (!q) return -1; goal = to ? [q.x, q.y] : drainOf.foot(q); if (cheb(n.gridX, n.gridY, goal[0], goal[1]) <= (to ? 1 : 0)) { passDrain(s, i, q, to ? 'in' : 'out'); return 0; } }
  else if (n.gridX === c[0] && n.gridY === c[1]) return 1;
  if ((s.tick + i * 5) % Math.max(1, Math.round(pace * slowOf(n)))) return 0; if (!(deep ? below(s, i, n, r, goal) : street(s, i, n, r, goal))) return -1; if (r.bh === 2 && s.tick < r.bu && r.bg === r.tx * 4096 + r.ty) return -1; stepPath(s, i, getNpc(s, i, N), r, p, pace < 9); return 0; // il a déjà jugé que ça ne passe pas (bar_act.js)
}
