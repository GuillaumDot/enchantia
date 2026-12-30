// www/src/moot_go.js — Venir à la réunion (pur, 0 DOM/Three/aléa) : qui vient, où il se tient, comment il y va. Ceux du lieu qui ne sont ni de
// garde ni en route laissent leur ouvrage une demi-heure avant, les plus loin d'abord, et se rangent devant l'estrade, tournés vers qui parle ; deux
// gardes l'encadrent ; l'accusé est tiré de sa cellule. Rien ne se fait loin du héros. Celui que le héros ne voit pas est déjà en place, ou au
// bord de ce qu'il voit ; les autres marchent (crochet npc_routine.drive, acte 'moot'). L'enfant n'est pas mené voir pendre.
// Quand le roi parle (kind.all), tout son bourg vient : gardes, soldats, aubergiste et enfants compris ; ne manquent que le prisonnier, le blessé à
// terre, celui qui se bat, le compagnon du héros et ceux qui sont sur les routes. Les petits devant, la famille royale derrière lui, la garde autour.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { stepNpcRoutines } from './npc_routine.js';
import { stepMind } from './mind.js';
import { isWatch } from './law_npc.js';
import { bondOf } from './npc_bonds.js';
import { tradeOf } from './livelihood.js';
import { freeAt } from './crown.js'; import { realX } from './fold.js';
import { wardKind } from './ward.js';
import { upOf, goDown } from './ward_wall.js';
import { aboard, alight } from './cart_lift.js';
import { cartsOf } from './caravan.js';
import { bookMoot, mootSpot, stepMoots, personIs, MOOT } from './moot.js';
import { mootAt } from './moot_spot.js';
import { mootFar, mootNext, WAY } from './moot_way.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, NEAR = MATH_CAPS.NEAR_M / MATH_CAPS.CELL_M;
export const CROWD = Object.freeze({ max: 22, far: 44, band: 9, home: 46, early: 34, out: 12, all: 70, eve: 300 }); // spectateurs au plus (iPhone), distance du héros où l'on s'en occupe, membres d'une bande, d'où l'on vient (cases) ; minutes : le plus tôt où l'on quitte son ouvrage, sortir de chez soi ; all : d'où l'on vient quand le roi parle ; eve : minutes avant de parler où l'on ne s'éloigne plus
const STAY = /^(innkeeper|soldier|watch|scout)$/, KIN = [[-1, -1], [1, -1], [0, -1], [-1, 0], [1, 0]]; // qui garde son poste les autres jours ; places de la famille royale sur l'estrade
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));

// Peut-il venir ? Vivant, debout, libre de son temps ; band : numéro de la bande, sinon le bourg place ; all : le roi parle, chacun laisse son poste.
function comes(s, i, place, band, all) {
  const e = s.ext[i], n = getNpc(s, i, N); if (!e || i === s.playerIdx || !(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.BEAST | FL.PRISON | FL.PLAYER | FL.COMBAT | FL.FLEE)) return false;
  if (band >= 0) return e.grp === band && !e.follow;
  return e.town === place && !(n.bitFlags & FL.HOSTILE) && !e.follow && e.cart === undefined && !e.go && !e.lg && !e.dn && !(e.ko > s.tick) && (all || (!e.guet && !STAY.test(tradeOf(s, i, n, e))));
}
// Minute (avant l'heure dite, négative) où il laisse son ouvrage pour être à sa place à temps.
function leave(s, n, q) { const far = mootFar(s, n.gridX, n.gridY, q.cx, q.cy); return -Math.min(q.role === 'crowd' && !q.all ? CROWD.early : MOOT.gather, (q.all ? 9 : 4) + (far >= 0 ? far * WAY.per : CROWD.out + cheb(n.gridX, n.gridY, q.x, q.y) * WAY.per)); }
// Range la foule de l'affaire : { i -> { x, y, fx, fy, id, role, go } }, une fois, quand le héros est à portée.
function muster(s, it, m) {
  const T = bookMoot.tr(s), K = bookMoot.kind[it.k], L = [], all = !!(K.all && K.all(s, it)), seat = (all ? mootAt.wide(m) : m.seats).filter((c) => !(s.blocked && s.blocked(c[0], c[1]))), at = m.at, band = it.t >= MOOT.camp ? it.t - MOOT.camp : -1, me = [];
  const put = (i, c, role, f, rk = 0) => { if (!(i >= 0) || i === s.playerIdx || T.G.has(i) || !c) return; if (T.led && T.led.has(i) && T.led.get(i).back) T.led.delete(i); const n = getNpc(s, i, N), q = { x: c[0], y: c[1], cx: m.x, cy: m.y, fx: f[0], fy: f[1], id: it.i, role, rk, ox: n.gridX, oy: n.gridY, all }; q.go = leave(s, n, q); T.G.set(i, q); me.push(i); };
  const who = K.cast ? K.cast(s, it) : {}, front = at(0, 3), acc = personIs(s, it.a); if (who.only) { if (m.post) put(acc, m.post, 'post', [m.post[0] + front[0] - m.x, m.post[1] + front[1] - m.y]); T.at.set(it.i, me); return me; } // au pilori : personne n'est convoqué
  const hole = m.big ? at(it.k === 'rope' ? -1 : 1, 0) : at(2, 0);
  put(who.speaker, [m.x, m.y], 'speaker', front); put(acc, hole, 'accused', it.k === 'rope' ? front : [m.x, m.y]);
  if (m.big) (who.kin || []).filter((i) => comes(s, i, it.t, -1, 1)).forEach((i, k) => put(i, KIN[k] && at(...KIN[k]), 'kin', front)); // les siens, derrière lui
  if (band < 0) { // deux gardes du bourg, de part et d'autre
    const post = (m.big ? [[-2, 1], [2, 1], [-2, 0], [2, 0]] : [[-1, 0], [1, 1], [-1, 1]]).map(([u, v]) => at(u, v)).filter((c) => !(s.blocked && s.blocked(c[0], c[1])) && !(m.post && m.post[0] === c[0] && m.post[1] === c[1])), g = [];
    for (let i = 0; i < s.npcCount && (all || it.k !== 'say'); i++) { const e = s.ext[i]; if (!e || e.town !== it.t || e.follow || e.go || e.dn || e.cart !== undefined || T.G.has(i)) continue; const n = getNpc(s, i, N); if (n.bitFlags & FL.PRISON || !isWatch(s, i, n)) continue; g.push([cheb(n.gridX, n.gridY, m.x, m.y), i]); }
    g.sort((a, b) => a[0] - b[0]); for (let k = 0; k < (all ? 4 : 2) && k < post.length && g[k]; k++) put(g[k][1], post[k], 'guard', front);
  }
  for (let i = 0; i < s.npcCount; i++) {
    if (T.G.has(i) || !comes(s, i, it.t, band, all)) continue; const n = getNpc(s, i, N), kid = (n.ageLife & 7) < 3; if (it.k === 'rope' && kid) continue;
    const d = cheb(all ? realX(n.gridX) : n.gridX, n.gridY, m.x, m.y); if (d > (all ? CROWD.all : CROWD.home) && band < 0) continue; const b = acc >= 0 ? bondOf(s, acc, i) : '', v = personIs(s, it.b) === i;
    L.push([v || b === 'kin' ? -100 : b === 'friend' ? -40 : all && kid ? -20 : all && isWatch(s, i, n) ? 40 : 0, d + (hash2D(n.entityId, it.i, s.seed) >>> 0) % 24, i]);
  }
  L.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  for (const [rk, , i] of L.slice(0, band >= 0 ? CROWD.band : all ? L.length : CROWD.max)) { const c = seat.shift(); if (!c) break; put(i, c, 'crowd', [m.x, m.y], rk); }
  T.at.set(it.i, me); return me;
}
// Un bourg entier se serre sans se croiser : deux qui n'y sont pas encore échangent leurs places si l'on marche moins ; la séance prête à
// s'ouvrir, qui a trouvé une case libre devant l'estrade y reste.
function settle(s, T, L, m, dt) {
  const A = []; for (const i of L) { const q = T.G.get(i), n = q && q.role === 'crowd' && getNpc(s, i, N); if (n) A.push([q, n.gridX, n.gridY]); }
  const far = (a, q) => cheb(a[1], a[2], q.x, q.y);
  for (let j = 0; j < A.length; j++) for (let k = j + 1; k < A.length; k++) { const a = A[j], b = A[k], p = a[0], q = b[0]; if (p.rk !== q.rk || far(a, p) + far(b, q) <= far(a, q) + far(b, p)) continue; const x = p.x, y = p.y; p.x = q.x; p.y = q.y; q.x = x; q.y = y; p.w = q.w = null; }
  if (dt < -2) return; const free = new Map(mootAt.wide(m).map((c, k) => [c[0] * 65536 + c[1], k])); for (const [q] of A) free.delete(q.x * 65536 + q.y);
  for (const a of A) { const q = a[0], k = a[1] * 65536 + a[2]; if (far(a, q) && free.has(k)) { free.delete(k); q.x = a[1]; q.y = a[2]; q.w = null; } }
}
// Crochet stepMoots.crowd, chaque minute de l'affaire : la foule se forme dès que le héros approche, et chacun est où il doit être.
function crowd(s, it, dt) {
  const p = s.playerIdx, m = p >= 0 && mootSpot(it); if (!m) return; const T = bookMoot.tr(s), h = getNpc(s, p, P), hx = h.gridX, hy = h.gridY, d = cheb(hx, hy, m.x, m.y);
  let L = T.at.get(it.i); if (d > CROWD.far) { if (L) { for (const i of L) T.G.delete(i); T.at.delete(it.i); } return; }
  const blind = !!(s.soc && s.soc.jail && !s.soc.jail.out); // le héros est en cellule : il ne voit personne arriver
  if (!L) { if (it.k !== 'post' && s.w.mt.L.some((q) => q !== it && q.t === it.t && q.k !== 'post' && T.at.has(q.i))) return; L = muster(s, it, m); } // une affaire à la fois sur la place : la foule de l'une reste pour l'autre
  const all = L.some((i) => (T.G.get(i) || {}).all); if (all) settle(s, T, L, m, dt);
  for (const i of L) {
    const q = T.G.get(i); if (!q) continue; const n = getNpc(s, i, N); if (all && dt < q.go) q.go = leave(s, n, q); if (dt < q.go) continue; if (!(n.bitFlags & FL.ALIVE)) { T.G.delete(i); continue; } // il a bougé depuis l'appel : on compte d'où il est
    if (q.role === 'accused' || q.role === 'post') { if ((s.ext[i] || {}).peer) { stand(s, i, n, q); continue; } free(s, i, n, it); }
    if (aboard(s, i)) { const c = cartsOf(s).find((o) => o.id === s.ext[i].lift[0]); if (c) alight(s, c, i, 'here'); } // il a oublié l'heure : il saute de la charrette
    if (cheb(n.gridX, n.gridY, q.x, q.y) <= 2) continue; const unseen = blind || cheb(realX(n.gridX), n.gridY, hx, hy) > NEAR; if (!unseen) continue; // il marche de lui-même
    if (upOf(s, i)) { goDown(s, i); continue; } // du haut du rempart, par l'escalier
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
// L'invité d'une île ouverte (online_host.js) ne se laisse pas mener par l'emploi du temps : la garde l'amène à sa place, et il y reste tenu.
function stand(s, i, n, q) { if (!(n.bitFlags & FL.PRISON) || cheb(n.gridX, n.gridY, q.x, q.y) > 1) setNpc(s, i, { gridX: q.x, gridY: q.y, bitFlags: (n.bitFlags | FL.PRISON) & ~FL.ASLEEP }); }
function free(s, i, n, it) { // l'accusé quitte sa cellule, encadré : ni verrou ni fuite tant qu'on le juge
  if (!(n.bitFlags & FL.PRISON)) return; const e = s.ext[i], out = crowd.out && crowd.out(s, i, it);
  delete e.go; setNpc(s, i, { bitFlags: n.bitFlags & ~(FL.PRISON | FL.ASLEEP), ...(out ? { gridX: out[0], gridY: out[1] } : {}) }); if (s.rt) s.rt[i] = undefined;
}
crowd.out = null; // trial.js : la porte de la geôle, si elle est à portée du bourg

const goes = (s, i) => { const T = s._moot; if (!T) return null; const d = T.led && T.led.get(i); if (d) { d.fx = d.x; d.fy = d.y + 1; d.role = d.back ? 'back' : 'led'; return d; } const q = T.G.size && T.G.get(i); if (!q) return null; const it = s.w.mt.L.find((x) => x.i === q.id); return it && bookMoot.clock(s) - bookMoot.due(it) >= q.go ? q : null; };
// Parle-t-il devant son monde dans les heures qui viennent ? Le roi avait pris une charrette l'après-midi de son discours.
function speaks(s, i) { const M = s.w && s.w.mt, c = M && M.L.length ? bookMoot.clock(s) : 0; return !!c && M.L.some((it) => { const d = bookMoot.due(it) - c, K = bookMoot.kind[it.k]; return d > -60 && d < CROWD.eve && K && K.cast && K.cast(s, it).speaker === i; }); }
// Où en est i : sa place dans la réunion en cours, ou null (gestes, paroles : moot_fx.js).
export const mootSeat = (s, i) => goes(s, i);
mootSeat.all = (s, x, y, r = CROWD.far) => { let k = 0; if (s._moot) for (const q of s._moot.G.values()) if (q.all && cheb(q.cx, q.cy, x, y) <= r) k++; return k; }; // combien de gens le roi a-t-il devant lui, près de (x, y) ?

// Pose les crochets, une fois par monde (idempotent).
export function installMootGo(s) {
  stepMoots.crowd = crowd; wardKind.off = (s2, i) => { const A = s2.wd && s2.wd.al, e = s2.ext[i]; return !!goes(s2, i) && !(A && e && A[e.town] > s2.tick); }; // appelé sur la place, le guetteur laisse son quart et descend du rempart ; l'alerte donnée, il y retourne
  const D = stepNpcRoutines.drive; if (!D || !D.moot) { const f = Object.assign((s2, i, n, r, act) => { const q = goes(s2, i), w = q && mootNext(s2, n, q); return q ? { act: 'moot', tx: w[0], ty: w[1], fx: q.fx, fy: q.fy, with: -1, verb: '' } : D ? D(s2, i, n, r, act) : null; }, D || {}, { moot: 1 }); stepNpcRoutines.drive = f; }
  stepMind.due = (s2, i) => !!goes(s2, i) || speaks(s2, i); const H = stepMind.hold; if (!H || !H.moot) { const f = Object.assign((s2, i) => !!goes(s2, i) || (H ? H(s2, i) : false), H || {}, { moot: 1 }); stepMind.hold = f; }
  return s;
}
installMootGo.crowd = crowd;
// La séance levée, l'orateur et les siens, venus de loin (le roi : son château est hors les murs), rentrent par le chemin de la place ; leur routine
// butait contre le rempart.
stepMoots.back = (s, it) => {
  const T = s._moot; if (!T || it.t >= MOOT.camp) return;
  for (const [i, q] of T.G) {
    if (q.id !== it.i || (q.role !== 'speaker' && q.role !== 'kin')) continue; const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || cheb(n.gridX, n.gridY, q.ox, q.oy) < 16 || mootFar(s, n.gridX, n.gridY, q.ox, q.oy) < 0) continue;
    (T.led || (T.led = new Map())).set(i, { x: q.ox, y: q.oy, end: bookMoot.clock(s) + 100, back: 1 });
  }
};
// Attend-on encore l'orateur ou l'accusé, que le héros voit venir ?
stepMoots.wait = (s, it) => {
  const T = s._moot, L = T && T.at.get(it.i), p = s.playerIdx; if (!L || p < 0) return false; const h = getNpc(s, p, P), hx = h.gridX, hy = h.gridY;
  return L.some((i) => { const q = T.G.get(i); if (!q || !/^(speaker|accused|post)$/.test(q.role)) return false; const n = getNpc(s, i, N); return !!(n.bitFlags & FL.ALIVE) && cheb(n.gridX, n.gridY, q.x, q.y) > (q.role === 'speaker' ? 1 : 2) && cheb(n.gridX, n.gridY, hx, hy) <= NEAR; });
};
