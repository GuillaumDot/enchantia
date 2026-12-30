// www/src/mine_walk.js — Entrer dans une mine et en sortir (pur, 0 DOM/Three/aléa). On y passe comme on passe une porte : devant la bouche, le bouton dit
// « Entrer » ; au fond, « Sortir » au bout de la galerie de roulage, « Descendre » et « Remonter » à la descenderie. Marcher droit dans la bouche
// (ou vers le jour) suffit aussi. Le héros a vraiment changé de case (under.js) : la partie se sauve et se recharge au fond. Ses compagnons
// présents suivent, et qui lui court après ; le cheval attend dehors. Pas en plein combat, ni les bras chargés, ni en selle, et pas dans une galerie
// que le porion a fermée après un éboulement. Le fondu et les pas : mine_fx.js.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { ugOf, mineAt } from './mine_map.js';
import { planCell, planAt } from './mine_plan.js';
import { depthOf, surfX, underX } from './under.js';
import { occupied } from './npc_path.js';
import { findStair } from './stairs.js';
import { mineState, MN } from './mine.js';
import { PRIO } from './act_rank.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
const cheb = (x, y, u, v) => Math.max(Math.abs(x - u), Math.abs(y - v)), LABEL = { in: 'Entrer', out: 'Sortir', down: 'Descendre', up: 'Remonter' };
export const VERBS = Object.freeze(['in', 'out', 'down', 'up', 'dig']);

// Où l'on passe : la case du jour devant la bouche, celle d'où part la galerie, la descenderie (étage k).
export function mouthOf(s, U) {
  if (U.out) return U.out;
  for (let a = -1; a >= -5; a--) for (const b of [0, 1, -1, 2, -2]) { const c = planCell(U.m, a, b); if (!s.blocked || !s.blocked(c[0], c[1])) return (U.out = c); }
  return (U.out = planCell(U.m, -1, 0));
}
export const gateOf = (U, b = 0) => { const [x, y] = planCell(U.m, 0, b); return [underX(x, 1), y]; };
export const shaftOf = (U, k = 1) => { ugOf.dig(U); const [x, y] = planCell(U.m, U.plan.shaft[0], U.plan.shaft[1]); return [underX(x, k), y]; };
const sunk = (U) => { ugOf.dig(U); return U.at.has(ugOf.K(...shaftOf(U, 1))) && U.at.has(ugOf.K(...shaftOf(U, 2))); }; // la descenderie est percée

// La mine est-elle fermée (déblai après un éboulement) ? Jamais une vieille mine, ni celle qu'on a ouverte soi-même.
export const shutOf = (s, U) => (!U.wild && !U.made ? (mineState(s, U.src)[MN.shut] > s.day ? mineState(s, U.src)[MN.shut] - s.day : 0) : 0);

// La case libre la plus proche de (x, y), en suivant le sol, pour l'être i.
export function landing(s, i, x, y, max = 60) {
  const seen = new Set([x * 65536 + y]), q = [[x, y]];
  for (let h = 0; h < q.length && h < max; h++) { const [u, v] = q[h]; if (!(s.blocked && s.blocked(u, v)) && !occupied(s, u, v, i)) return q[h]; for (const [dx, dy] of D8) { const a = u + dx, b = v + dy, k = a * 65536 + b; if (!seen.has(k) && !(s.blocked && s.blocked(a, b))) { seen.add(k); q.push([a, b]); } } }
  return [x, y];
}

const his = (s, p) => s.playerIdx >= 0 && s.dv.getUint32(s.playerIdx * 64, true) === p.entityId; // ses bras, sa selle, son garde : pas ceux d'un invité (online_host.js)
const why = (s, p, U, k, me = his(s, p)) => (s.combat ? 'Pas en plein combat !' : p.bitFlags & FL.PRISON || (me && s.arrest) ? 'On te tient. Réponds d\'abord.' : me && findStair.busy && findStair.busy(s) ? 'Pose d\'abord ce que tu portes.'
  : me && riding(s) ? 'Descends de cheval d\'abord : la galerie est basse.' : k === 'in' && shutOf(s, U) ? `Fermée : la galerie s'est éboulée, on déblaie. Reviens dans ${shutOf(s, U) > 1 ? shutOf(s, U) + ' jours' : 'un jour'}.` : '');
const riding = (s) => { for (const e of s.ext) { if (e && e.follow && e.order === 'ride') return true; } return false; };

// Le passage à portée du héros : { kind: 'mine', sub, key, label, name, x, y, dist, tier } ou null.
export function findMine(s, p) {
  const x = p.gridX, y = p.gridY, k = depthOf(x); let U, sub, at, d;
  if (!k) {
    for (const Q of ugOf(s).list) { if (cheb(x, y, Q.m.cave[0], Q.m.cave[1]) > 6) continue; const o = mouthOf(s, Q); d = Math.min(cheb(x, y, o[0], o[1]), cheb(x, y, Q.m.cave[0], Q.m.cave[1])); if (d <= 1) { U = Q; sub = 'in'; at = Q.m.cave; break; } }
    if (!U) return findMine.open ? findMine.open(s, p) : null; // un versant où percer la sienne (mine_found.js)
  } else {
    U = mineAt(s, x, y); if (!U) return null; const [a, b] = planAt(U.m, surfX(x), y);
    if (k === 1 && a <= 1 && b >= 0 && b <= 1) { sub = 'out'; at = gateOf(U, b); d = a; } else { const c = shaftOf(U, k); d = cheb(x, y, c[0], c[1]); if (d > 1 || !sunk(U)) return null; sub = k === 1 ? 'down' : 'up'; at = c; }
  }
  return { kind: 'mine', sub, key: U.key, label: LABEL[sub], name: sub === 'in' ? U.name : sub === 'out' ? 'Au jour' : sub === 'down' ? 'Étage du fond' : 'Galerie haute', id: 'mn' + U.key + sub, x: at[0], y: at[1], dist: d, tier: sub === 'in' ? PRIO.door : d ? PRIO.door : PRIO.held };
}
findMine.is = (it) => !!it && it.kind === 'mine' && VERBS.includes(it.sub);

// Fait passer l'être i par le passage k de la mine U. Rend la case où il arrive.
export function pass(s, i, U, k) {
  const c = k === 'in' ? gateOf(U) : k === 'out' ? mouthOf(s, U) : shaftOf(U, k === 'down' ? 2 : 1), q = landing(s, i, c[0], c[1]);
  setNpc(s, i, { gridX: q[0], gridY: q[1] }); const r = s.rt && s.rt[i]; if (r) { r.path = null; r.act = ''; r.tx = q[0]; r.ty = q[1]; r.stuck = 0; r.halt = null; } return q;
}

// Le héros passe ; { ok, text, key, sub }. opt est là pour la forme commune des gestes.
export function useMine(s, idx, it) {
  if (it.sub === 'dig') return useMine.open(s, idx, it); // ouvrir une mine (mine_found.heroOpen)
  const U = ugOf(s).by.get(it.key), p = getNpc(s, idx, P); if (!U) return { ok: false, text: 'La mine n\'est plus là.' };
  const no = why(s, p, U, it.sub), old = !no && it.sub === 'in' && !s.net && (idx === s.playerIdx || (s.ext[idx] || {}).peer) && useMine.before ? useMine.before(s, U) : null; if (no) return { ok: false, text: no };
  const near = useMine.train(s, idx, it.sub === 'in'), q = pass(s, idx, U, it.sub); if (idx === s.playerIdx && s.squad) { s.squad.tr = null; s.squad.fk = ''; } for (const i of near) pass(s, i, U, it.sub);
  if (it.sub === 'out' && idx === s.playerIdx) useMine.train.back(s);
  s.events.push({ t: 'mine_go', idx, key: U.key, k: it.sub, x: q[0], y: q[1], tick: s.tick });
  if (useMine.after && !s.net) useMine.after(s, idx, U, it.sub); // l'équipe à son poste, qui habite là (mine_crew.js, mine_life.js)
  return { ok: true, key: U.key, sub: it.sub, text: it.sub === 'in' ? U.name + (old ? '. ' + useMine.before.say(s, U) : '') : it.sub === 'out' ? 'Le jour' : it.sub === 'down' ? 'Étage du fond' : 'Galerie haute' };
}
// Qui passe avec le héros : ses compagnons présents, qui lui court après ; into : le cheval et la vache attendent dehors (train.back : ils le rejoignent). Aussi l'égout (drain_walk.js).
useMine.train = (s, idx, into) => {
  const p = getNpc(s, idx, P), x0 = p.gridX, y0 = p.gridY, near = []; if (idx !== s.playerIdx) return near;
  for (let i = 0; i < s.npcCount; i++) {
    const n = getNpc(s, i, N); if (i === idx || cheb(n.gridX, n.gridY, x0, y0) > 12 || !(n.bitFlags & FL.ALIVE) || n.bitFlags & FL.PRISON) continue; const e = s.ext[i] || {}, t = s.th && s.th[i];
    if (e.follow || e.tamed) { if (e.kind === 'horse' || e.kind === 'cow') { if (into && (e.order || 'follow') === 'follow') { e.order = 'hold'; e.ax = n.gridX; e.ay = n.gridY; e.wq = 1; } } else if (!/^(hold|goto)$/.test(e.order || '')) near.push(i); } // le cheval attend devant la mine
    else if (t && t.st >= 3 && t.m !== 'stalk' && cheb(n.gridX, n.gridY, x0, y0) <= 3 && (!(n.bitFlags & FL.BEAST) || e.kind !== 'horse')) near.push(i); // lancé à tes trousses : le noir ne l'arrête pas
  }
  return near;
};
useMine.train.back = (s) => { for (const e of s.ext) { if (!e || !e.wq) continue; delete e.wq; if (e.order === 'hold' && e.follow) e.order = 'follow'; } };
useMine.train.held = (s, p, me = his(s, p)) => (s.combat ? 'Pas en plein combat !' : p.bitFlags & FL.PRISON || (me && s.arrest) ? 'On te tient. Réponds d\'abord.' : me && findStair.busy && findStair.busy(s) ? 'Pose d\'abord ce que tu portes.' : me && riding(s) ? 'Descends de cheval d\'abord : on n\'entre là qu\'à pied.' : '');
useMine.no = (s, idx, it) => { const U = ugOf(s).by.get(it.key); return U ? why(s, getNpc(s, idx, P), U, it.sub) : 'La mine n\'est plus là.'; }; // ce qui empêche de passer, ou '' (mine_fx.js : pas de fondu pour rien)
useMine.after = useMine.open = useMine.before = null; // before : qui habite là, posé avant que le héros voie la galerie (mine_life.js)

// Le héros pousse droit dans la bouche, ou vers le jour au bout de la galerie : le passage à prendre, ou null (input_move.js).
export function bumpMine(s, idx, dx, dy) {
  if (s.net) return null; // invité : par le bouton, que l'hôte refait
  const p = getNpc(s, idx, P), it = findMine(s, p); if (!it || (it.sub !== 'in' && it.sub !== 'out')) return null;
  const U = ugOf(s).by.get(it.key), f = dx * U.m.in[0] + dy * U.m.in[1]; if (it.sub === 'in' ? f <= 0 : f >= 0 || it.dist) return null;
  if (it.sub === 'in' && cheb(p.gridX, p.gridY, it.x, it.y) && cheb(p.gridX + dx, p.gridY + dy, it.x, it.y)) return null; return it; // il faut vraiment viser la bouche
}
