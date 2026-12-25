// www/src/moot_go.js — Venir à la réunion (pur, 0 DOM/Three/aléa) : qui vient, où il se tient, comment il y va. Ceux du lieu qui ne sont ni de
// garde ni en route laissent leur ouvrage une demi-heure avant, les plus loin d'abord, et se rangent devant l'estrade, tournés vers qui parle ; deux
// gardes l'encadrent ; l'accusé est tiré de sa cellule. Rien ne se fait loin du héros. Celui que le héros ne voit pas est déjà en place, ou au
// bord de ce qu'il voit ; les autres marchent (crochet npc_routine.drive, acte 'moot'). L'enfant n'est pas mené voir pendre.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { stepNpcRoutines } from './npc_routine.js';
import { stepMind } from './mind.js';
import { isWatch } from './law_npc.js';
import { bondOf } from './npc_bonds.js';
import { tradeOf } from './livelihood.js';
import { freeAt } from './crown.js';
import { bookMoot, mootSpot, stepMoots, personIs, MOOT } from './moot.js';
import { mootFar, mootNext, WAY } from './moot_way.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, NEAR = MATH_CAPS.NEAR_M / MATH_CAPS.CELL_M;
export const CROWD = Object.freeze({ max: 22, far: 44, band: 9, home: 46, early: 34, out: 12 }); // spectateurs au plus (iPhone), distance du héros où l'on s'en occupe, membres d'une bande, d'où l'on vient (cases) ; minutes : le plus tôt où l'on quitte son ouvrage, sortir de chez soi
const STAY = /^(innkeeper|soldier|watch|scout)$/;
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));

// Peut-il venir ? Vivant, debout, libre de son temps ; band : numéro de la bande, sinon le bourg place.
function comes(s, i, place, band) {
  const e = s.ext[i], n = getNpc(s, i, N); if (!e || i === s.playerIdx || !(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.BEAST | FL.PRISON | FL.PLAYER | FL.COMBAT | FL.FLEE)) return false;
  if (band >= 0) return e.grp === band && !e.follow;
  return e.town === place && !(n.bitFlags & FL.HOSTILE) && !e.follow && e.cart === undefined && !e.go && !e.lg && !e.guet && !(e.ko > s.tick) && !STAY.test(tradeOf(s, i, n, e));
}
// Range la foule de l'affaire : { i -> { x, y, fx, fy, id, role, go } }, une fois, quand le héros est à portée.
function muster(s, it, m) {
  const T = bookMoot.tr(s), K = bookMoot.kind[it.k], L = [], seat = m.seats.slice(), at = m.at, band = it.t >= MOOT.camp ? it.t - MOOT.camp : -1, me = [];
  const put = (i, c, role, f) => { if (!(i >= 0) || i === s.playerIdx || T.G.has(i) || !c) return; if (T.led && T.led.has(i) && T.led.get(i).back) T.led.delete(i); const n = getNpc(s, i, N), far = mootFar(s, n.gridX, n.gridY, m.x, m.y); T.G.set(i, { x: c[0], y: c[1], cx: m.x, cy: m.y, fx: f[0], fy: f[1], id: it.i, role, ox: n.gridX, oy: n.gridY, go: -Math.min(role === 'crowd' ? CROWD.early : MOOT.gather, 4 + (far >= 0 ? far * WAY.per : CROWD.out + cheb(n.gridX, n.gridY, c[0], c[1]) * WAY.per)) }); me.push(i); };
  const who = K.cast ? K.cast(s, it) : {}, front = at(0, 3), acc = personIs(s, it.a); if (who.only) { if (m.post) put(acc, m.post, 'post', [m.post[0] + front[0] - m.x, m.post[1] + front[1] - m.y]); T.at.set(it.i, me); return me; } // au pilori : personne n'est convoqué
  const hole = m.big ? at(it.k === 'rope' ? -1 : 1, 0) : at(2, 0);
  put(who.speaker, [m.x, m.y], 'speaker', front); put(acc, hole, 'accused', it.k === 'rope' ? front : [m.x, m.y]);
  if (band < 0) { // deux gardes du bourg, de part et d'autre
    const post = (m.big ? [[-2, 1], [2, 1], [-2, 0], [2, 0]] : [[-1, 0], [1, 1], [-1, 1]]).map(([u, v]) => at(u, v)).filter((c) => !(s.blocked && s.blocked(c[0], c[1])) && !(m.post && m.post[0] === c[0] && m.post[1] === c[1])), g = [];
    for (let i = 0; i < s.npcCount && it.k !== 'say'; i++) { const e = s.ext[i]; if (!e || e.town !== it.t || e.follow || e.go || T.G.has(i)) continue; const n = getNpc(s, i, N); if (n.bitFlags & FL.PRISON || !isWatch(s, i, n)) continue; g.push([cheb(n.gridX, n.gridY, m.x, m.y), i]); }
    g.sort((a, b) => a[0] - b[0]); for (let k = 0; k < 2 && k < post.length && g[k]; k++) put(g[k][1], post[k], 'guard', front);
  }
  for (let i = 0; i < s.npcCount; i++) {
    if (T.G.has(i) || !comes(s, i, it.t, band)) continue; const n = getNpc(s, i, N), kid = (n.ageLife & 7) < 3; if (it.k === 'rope' && kid) continue;
    const d = cheb(n.gridX, n.gridY, m.x, m.y); if (d > CROWD.home && band < 0) continue; const b = acc >= 0 ? bondOf(s, acc, i) : '', v = personIs(s, it.b) === i;
    L.push([v || b === 'kin' ? -100 : b === 'friend' ? -40 : 0, d + (hash2D(n.entityId, it.i, s.seed) >>> 0) % 24, i]);
  }
  L.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  for (const [, , i] of L.slice(0, band >= 0 ? CROWD.band : CROWD.max)) { const c = seat.shift(); if (!c) break; put(i, c, 'crowd', [m.x, m.y]); }
  T.at.set(it.i, me); return me;
}
// Crochet stepMoots.crowd, chaque minute de l'affaire : la foule se forme dès que le héros approche, et chacun est où il doit être.
function crowd(s, it, dt) {
  const p = s.playerIdx, m = p >= 0 && mootSpot(it); if (!m) return; const T = bookMoot.tr(s), h = getNpc(s, p, P), hx = h.gridX, hy = h.gridY, d = cheb(hx, hy, m.x, m.y);
  let L = T.at.get(it.i); if (d > CROWD.far) { if (L) { for (const i of L) T.G.delete(i); T.at.delete(it.i); } return; }
  const blind = !!(s.soc && s.soc.jail && !s.soc.jail.out); // le héros est en cellule : il ne voit personne arriver
  if (!L) { if (it.k !== 'post' && s.w.mt.L.some((q) => q !== it && q.t === it.t && q.k !== 'post' && T.at.has(q.i))) return; L = muster(s, it, m); } // une affaire à la fois sur la place : la foule de l'une reste pour l'autre
  for (const i of L) {
    const q = T.G.get(i); if (!q || dt < q.go) continue; const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE)) { T.G.delete(i); continue; }
    if (q.role === 'accused' || q.role === 'post') free(s, i, n, it);
    if (cheb(n.gridX, n.gridY, q.x, q.y) <= 2) continue; const unseen = blind || cheb(n.gridX, n.gridY, hx, hy) > NEAR; if (!unseen) continue; // il marche de lui-même
    const c = blind || cheb(q.x, q.y, hx, hy) > NEAR ? (dt > -8 ? [q.x, q.y] : null) : edge(s, q, n, hx, hy); if (!c) continue;
    setNpc(s, i, { gridX: c[0], gridY: c[1], bitFlags: getNpc(s, i, N).bitFlags & ~FL.ASLEEP }); if (s.rt) s.rt[i] = undefined;
  }
}
// Il arrive de trop loin pour qu'on l'ait vu marcher : il est déjà au bord de ce que voit le héros, sur le chemin de sa place.
function edge(s, q, n, hx, hy) {
  const w = mootNext.enter(s, n, q, (x, y) => cheb(x, y, hx, hy) <= NEAR - 2); if (w) return freeAt(s, w[0], w[1]); // par le chemin ; en ligne droite, il revenait sans cesse derrière la même maison
  const dx = n.gridX - q.x, dy = n.gridY - q.y, L = Math.max(1, Math.hypot(dx, dy));
  for (let k = L; k > 4; k--) { const x = Math.round(q.x + dx / L * k), y = Math.round(q.y + dy / L * k); if (cheb(x, y, hx, hy) <= NEAR - 2) return freeAt(s, x, y); }
  return null;
}
function free(s, i, n, it) { // l'accusé quitte sa cellule, encadré : ni verrou ni fuite tant qu'on le juge
  if (!(n.bitFlags & FL.PRISON)) return; const e = s.ext[i], out = crowd.out && crowd.out(s, i, it);
  delete e.go; setNpc(s, i, { bitFlags: n.bitFlags & ~(FL.PRISON | FL.ASLEEP), ...(out ? { gridX: out[0], gridY: out[1] } : {}) }); if (s.rt) s.rt[i] = undefined;
}
crowd.out = null; // trial.js : la porte de la geôle, si elle est à portée du bourg

const goes = (s, i) => { const T = s._moot; if (!T) return null; const d = T.led && T.led.get(i); if (d) { d.fx = d.x; d.fy = d.y + 1; d.role = d.back ? 'back' : 'led'; return d; } const q = T.G.size && T.G.get(i); if (!q) return null; const it = s.w.mt.L.find((x) => x.i === q.id); return it && bookMoot.clock(s) - bookMoot.due(it) >= q.go ? q : null; };
// Où en est i : sa place dans la réunion en cours, ou null (gestes, paroles : moot_fx.js).
export const mootSeat = (s, i) => goes(s, i);

// Pose les crochets, une fois par monde (idempotent).
export function installMootGo(s) {
  stepMoots.crowd = crowd;
  const D = stepNpcRoutines.drive; if (!D || !D.moot) { const f = Object.assign((s2, i, n, r, act) => { const q = goes(s2, i), w = q && mootNext(s2, n, q); return q ? { act: 'moot', tx: w[0], ty: w[1], fx: q.fx, fy: q.fy, with: -1, verb: '' } : D ? D(s2, i, n, r, act) : null; }, D || {}, { moot: 1 }); stepNpcRoutines.drive = f; }
  const H = stepMind.hold; if (!H || !H.moot) { const f = Object.assign((s2, i) => !!goes(s2, i) || (H ? H(s2, i) : false), H || {}, { moot: 1 }); stepMind.hold = f; }
  return s;
}
installMootGo.crowd = crowd;
// La séance levée, l'orateur venu de loin (le roi : son château est hors les murs) rentre par le chemin de la place ; sa routine butait contre le rempart.
stepMoots.back = (s, it, i) => {
  const T = s._moot, q = T && T.G.get(i); if (!q || q.role !== 'speaker' || it.t >= MOOT.camp) return; const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || cheb(n.gridX, n.gridY, q.ox, q.oy) < 16 || mootFar(s, n.gridX, n.gridY, q.ox, q.oy) < 0) return;
  (T.led || (T.led = new Map())).set(i, { x: q.ox, y: q.oy, end: bookMoot.clock(s) + 100, back: 1 });
};
// Attend-on encore l'orateur ou l'accusé, que le héros voit venir ?
stepMoots.wait = (s, it) => {
  const T = s._moot, L = T && T.at.get(it.i), p = s.playerIdx; if (!L || p < 0) return false; const h = getNpc(s, p, P), hx = h.gridX, hy = h.gridY;
  return L.some((i) => { const q = T.G.get(i); if (!q || !/^(speaker|accused|post)$/.test(q.role)) return false; const n = getNpc(s, i, N); return !!(n.bitFlags & FL.ALIVE) && cheb(n.gridX, n.gridY, q.x, q.y) > 2 && cheb(n.gridX, n.gridY, hx, hy) <= NEAR; });
};
