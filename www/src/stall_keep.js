// www/src/stall_keep.js — Qui tient quel étal, et comment on s'y aborde (pur, 0 DOM/Three/aléa). Le marchand dont le poste est à
// quelques pas prend l'étal le plus proche ; les autres étals sont à qui veut y vendre sa part du jour (stall_life.js : but « stand »,
// jour de marché). Le vendeur se tient derrière son comptoir, le client devant ; s'il y a du monde, on attend son tour un pas en arrière.
// État transitoire : s.wt.stK = { d (jour), by: Map étal -> [qui, 1 marchand | 0 pour quelques heures], of: Map marchand -> étal }. Rien
// n'est sauvegardé : au chargement les marchands reprennent leur étal, les autres y reviennent d'eux-mêmes.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { transientOf } from './climate.js';
import { occupantAt } from './collide.js';
import { scheduleAct } from './npc_routine.js';
import { freeNear, inBubble } from './mind_go.js';
import { tradeOf } from './livelihood.js';
import { stallsOf, stallAt, SITE } from './stall_site.js';

const FL = MATH_CAPS.FLAGS, N = {}, J = {}, OFF = FL.HOSTILE | FL.PRISON | FL.COMBAT | FL.FLEE | FL.GHOST;
// reach : cases du poste d'un marchand à l'étal qu'il peut tenir ; walk : cases à faire encore, on l'attend devant ; turn : minutes d'attente au plus
export const KEEP = Object.freeze({ reach: 4.5, walk: 9, turn: 45, lean: 0.77, mid: 0.04 }); // mid, lean : milieu du comptoir et distance où chacun se tient, le corps contre le bord (emprise de market_stall : un test l'impose)
const cheb = (n, c) => Math.max(Math.abs(n.gridX - c[0]), Math.abs(n.gridY - c[1]));
const fit = (s, i) => { const f = getNpc(s, i, J).bitFlags; return !!(f & FL.ALIVE) && !(f & OFF) && !!s.ext[i] && !s.ext[i].follow; };

function book(s) { // le registre du jour
  const T = transientOf(s); if (T.stK && T.stK.d === s.day) return T.stK;
  const K = T.stK = { d: s.day, by: new Map(), of: new Map() }, L = [];
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || e.job !== 'merchant' || !e.work || e.town === undefined || e.cart !== undefined || !fit(s, i) || tradeOf(s, i) === 'innkeeper') continue; // le tavernier sert dans sa salle (hall_life.js)
    for (const o of stallsOf(e.town)) { const d = Math.hypot(o.x - e.work[0], o.y - e.work[1]); if (d <= KEEP.reach) L.push([d, i, o.id]); }
  }
  for (const [, i, id] of L.sort((a, b) => a[0] - b[0] || a[1] - b[1])) if (!K.of.has(i) && !K.by.has(id) && stallAt(s, id)) { K.of.set(i, id); K.by.set(id, [i, 1]); }
  return K;
}
// Qui tient l'étal id aujourd'hui (-1 : personne). keeperAt.shop : un marchand de métier ?
export function keeperAt(s, id) {
  const K = book(s), q = K.by.get(id); if (!q) return -1;
  if (q[1]) return fit(s, q[0]) ? q[0] : -1;
  const m = s.mind && s.mind[q[0]]; if (m && m.sid === id && fit(s, q[0])) return q[0];
  back(K, id); const k = K.by.get(id); return k && fit(s, k[0]) ? k[0] : -1; // il a remballé, ou n'est plus en état
}
const back = (K, id) => { K.by.delete(id); for (const [i, o] of K.of) if (o === id) { K.by.set(id, [i, 1]); return; } }; // l'étal prêté revient au marchand du jour, s'il en avait un
keeperAt.shop = (s, id) => { const q = book(s).by.get(id); return !!(q && q[1]); };
keeperAt.of = (s, id) => { for (const [i, o] of book(s).of) if (o === id) return i; return -1; }; // le marchand du jour, même parti ou empêché (shop_hours.js)
// Prendre un étal libre pour quelques heures (m : son plan en cours, qui le tient tant qu'il dure). Vrai s'il est à lui.
keeperAt.take = (s, id, i, m) => { const k = keeperAt(s, id); if (k >= 0 && k !== i) return false; if (book(s).of.has(i) || !stallAt(s, id)) return false; m.sid = id; book(s).by.set(id, [i, 0]); return true; };
keeperAt.mine = (s, i) => book(s).of.get(i) ?? -1; // l'étal du marchand i (-1 : il n'en a pas)
keeperAt.leave = (s, i, m) => { const K = book(s), q = m.sid !== undefined && K.by.get(m.sid); if (q && q[0] === i && !q[1]) back(K, m.sid); m.sid = undefined; };
// Un étal libre du bourg t, le plus près de (x, y), ou null.
keeperAt.free = (s, t, x, y) => { let b = null, bd = 1e9; for (const o of stallsOf(t)) { const d = Math.hypot(o.x - x, o.y - y); if (d < bd && keeperAt(s, o.id) < 0 && stallAt(s, o.id)) { bd = d; b = o; } } return b; };

// L'étal que tient i (stallAt), ou null.
export function stallOf(s, i) {
  const id = book(s).of.get(i) ?? ((s.mind && s.mind[i]) || N).sid; return id === undefined || keeperAt(s, id) !== i ? null : stallAt(s, id);
}
// Est-il à son étal pour servir ? 2 : derrière son comptoir ; 1 : il y vient, on peut l'attendre ; 0 : non (la nuit, le repas, une course).
// Loin du héros personne ne marche jusqu'à son poste : le marchand y est aux heures de travail.
export function tending(s, i, S = stallOf(s, i)) {
  if (!S) return 0; const n = getNpc(s, i, N); if (n.bitFlags & FL.ASLEEP) return 0; const d = cheb(n, S.back), m = s.mind && s.mind[i];
  if (m && m.sid !== S.id) return 0; if (d === 0) return 2; if (m) return d <= KEEP.walk ? 1 : 0;
  const r = s.rt && s.rt[i]; if (inBubble(s, n)) return r && r.act === 'work' && !r.in && r.tx === S.back[0] && r.ty === S.back[1] && d <= KEEP.walk ? 1 : 0;
  return scheduleAct('civil', s.minute, i, s.seed | 0, s.weather | 0) === 'work' ? 2 : 0;
}
// Derrière un comptoir pour servir, ou devant, en affaire ? (npc_life.js : on les voit d'abord.)
tending.busy = (s, i) => { const m = s.mind && s.mind[i]; return m && m.k === 'stall' ? !!m.t : tending(s, i) === 2; };
// Tous ceux qui servent en ce moment dans le bourg t : [[qui, étal]].
export function servingIn(s, t) { const L = []; for (const o of stallsOf(t)) { const i = keeperAt(s, o.id), S = i >= 0 ? stallAt(s, o.id) : null; if (S && tending(s, i, S)) L.push([i, S]); } return L; }

// npc_routine.plan, au travail (stepNpcRoutines.post) : le marchand va derrière son comptoir, face à ses clients.
export function stallPost(s, i, n, r) {
  if (r.role !== 'merchant') return false; const S = stallOf(s, i); if (!S) return false;
  r.tx = S.back[0]; r.ty = S.back[1]; r.fx = S.cx; r.fy = S.cy; return true;
}
// Chaque minute (stall_life.stepStalls) : le marchand qu'on a écarté de sa place (quelqu'un s'y tenait, un chemin bouché) y revient dès qu'elle est libre.
stallPost.again = (s, id) => {
  const i = keeperAt(s, id), r = i >= 0 && s.rt && s.rt[i]; if (!r || r.act !== 'work' || r.in || r.dv || (s.mind && s.mind[i])) return false;
  const n = getNpc(s, i, N), S = inBubble(s, n) ? stallAt(s, id) : null; if (!S || (r.tx === S.back[0] && r.ty === S.back[1]) || occupantAt(s, S.back[0], S.back[1], i) >= 0 || !stallPost(s, i, n, r)) return false;
  r.face = 1; r.path = null; r.stuck = 0; return true;
};

// Crochet mind_verbs.runStep.counter : aller voir j quand il tient un étal, c'est venir devant son comptoir ; s'il y a déjà quelqu'un, faire
// la queue. -> 1 arrivé, 0 en route ou il attend, -1 il renonce ; null : j n'est pas à un étal (on va à lui comme avant).
export function counter(s, i, m, j, reach) {
  const S = stallOf(s, j); if (!S || !tending(s, j, S)) return null;
  const n = getNpc(s, i, N), held = (c) => occupantAt(s, c[0], c[1], i) >= 0, mine = m.sfc && m.sfd === S.id && S.front.some((c) => c[0] === m.sfc[0] && c[1] === m.sfc[1]);
  if (!inBubble(s, n)) { const g = reach(s, i, m, S.front[0][0], S.front[0][1], 1); if (g > 0 && !m.t && tending(s, j, S) < 2) return wait(s, m); if (g > 0) m.sfw = 0; return g; } // loin du héros, personne ne se gêne
  if (m.sfd !== S.id) m.sfw = 0; // un autre vendeur : l'attente repart de zéro
  if (!mine || held(m.sfc)) { m.sfd = S.id; m.sfc = S.front.find((c) => !held(c)) || null; }
  if (m.sfc) { m.sfq = null; const g = reach(s, i, m, m.sfc[0], m.sfc[1], 0); if (g > 0 && !m.t && tending(s, j, S) < 2) return wait(s, m); if (g > 0) m.sfw = 0; return g; } // le vendeur arrive : on l'attend
  const x = Math.round(S.x + S.ux * SITE.line), y = Math.round(S.y + S.uy * SITE.line);
  if (!m.sfq || held(m.sfq)) m.sfq = freeNear.open(s, x, y, 2, n.gridX, n.gridY, i); if (!m.sfq) return wait(s, m);
  const g = reach(s, i, m, m.sfq[0], m.sfq[1], 0); return g > 0 ? wait(s, m) : g;
}
const wait = (s, m) => { const now = s.day * 1440 + (s.minute | 0); if (!m.sfw) m.sfw = now; if (now - m.sfw <= KEEP.turn) return 0; m.sfw = 0; return -1; };

// a et b de part et d'autre d'un comptoir ? { S, k: qui tient l'étal (0 : a, 1 : b), lx: où le client se tient, le long du comptoir (m) } ou null.
export function across(s, a, b, max = 3.3) {
  for (const [k, j, i] of [[0, a, b], [1, b, a]]) {
    const S = stallOf(s, j); if (!S) continue; const n = getNpc(s, j, N); if (cheb(n, S.back) > 0) continue;
    const c = getNpc(s, i, J), q = stallAt.local(S, c.gridX * 2, c.gridY * 2); if (q.lz > 0.3 && q.lz < max && Math.abs(q.lx) < 2.6) return { S, k, lx: Math.max(-1.05, Math.min(1.05, q.lx)) };
  }
  return null;
}
// Leurs places au comptoir, l'un en face de l'autre (m) : [celle de a, celle de b]. at : à quelle distance du milieu (KEEP.lean : on se tend la main).
across.pins = (q, at = KEEP.lean) => { const v = stallAt.point(q.S, q.lx, KEEP.mid - at), c = stallAt.point(q.S, q.lx, KEEP.mid + at); return q.k ? [c, v] : [v, c]; };
