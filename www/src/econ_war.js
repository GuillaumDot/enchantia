// www/src/econ_war.js — La guerre de l'argent (pur, 0 DOM/Three/aléa). Quatre armes, toutes jouées avec de la vraie matière :
//   embargo  [a, b, bien (-1 : tout), dernier jour]            les étals de a ne vendent plus ce bien aux rouliers de b ni à qui part vers b ; un tiers
//            peut toujours l'acheter et le revendre : le monde trouve ses détours, et une garde fâchée ferme les yeux (contrebande)
//   blocus   [a, b, route, dernier jour, x, y, [hommes]]       deux gardes de a barrent la route ; la moitié de ce qu'un attelage de b y passe est saisie
//   rafle    [a, b, bien, cuivres, dernier jour, faux]         les rouliers de a raflent ce bien au marché de b avec l'argent de leur maire et le ramènent
//            chez eux ; faux : de la fausse monnaie, que la caisse de b découvre en fumée une semaine plus tard
//   épées rachetées (merc_need.demandsOf.src)                  payer la compagnie de b pour qu'elle reste au camp
// Toujours un coût pour qui frappe : ce qu'on ne vend plus ne rentre plus en caisse. Un maire ne frappe que là où ça tient (power_flow.holdOf).
// État : s.w.pw.e, .b, .h ; .fk = { bourg: [cuivres faux, jour où on s'en aperçoit, qui les a frappés] }.
import { MATH_CAPS } from './data_world.js';
import { SETTLEMENTS } from './settlement.js';
import { getNpc, hash2D } from './state.js';
import { townOf, goodPrice, townPay } from './economy.js';
import { cartsOf, stepCarts } from './caravan.js';
import { PATHS } from './cart_road.js';
import { tradeOf } from './livelihood.js';
import { townIds, tie, warm, rankOf, WHY, pactOf, banned } from './amity.js';
import { demandsOf, canPay } from './merc_need.js';
import { mercAt } from './merc.js';
import { groupsOf } from './causes.js';
import { pwOf, pwCheck, waysTo } from './power.js';
import { flowsOf, holdOf, carted } from './power_flow.js';
import { blockOf, chainOf } from './power_need.js';
import { chiefMind, hears, AIM } from './chief.js';
import { moodsOf, sour, clanWhy } from './clans.js';
import { ruled, wants, DEC } from './decree.js';
import { herald, PN } from './power_lines.js';

const FL = MATH_CAPS.FLAGS, N = {}, FOOD = [0, 1, 2, 3], roll = (s, a, b, n) => (hash2D(a, s.day * 17 + b, s.seed ^ 0x3c0) >>> 0) % n;
export const ECON = Object.freeze({ pace: 5, days: 12, hold: 0.18, risk: 0.2, near: 2, seize: 0.5, men: 2, coins: 140, over: 1.25, leave: 0.15, fake: 7, max: 6, out: 11, start: 6 });
const L = (s, k) => (s.w && s.w.pw && s.w.pw[k]) || [];
const put = (s, k, x) => { const P = pwOf(s); (P[k] || (P[k] = [])).push(x); return x; };
const drop = (s, k, test) => { const P = pwOf(s); if (!P[k]) return 0; const n = P[k].length; P[k] = P[k].filter((x) => !test(x)); const d = n - P[k].length; if (!P[k].length) delete P[k]; return d; };

// -- Embargo --------------------------------------------------------------------------------------------------------------------------------------
export const embargoOf = (s, a, b, k = -2) => L(s, 'e').find((x) => x[0] === a && x[1] === b && (k === -2 || x[2] === -1 || x[2] === k || (x[2] < 2 && k < 2 && x[2] >= 0))) || null;
export function embargo(s, a, b, k = -1, days = ECON.days) {
  const o = embargoOf(s, a, b); if (o) { o[2] = o[2] === k ? k : -1; o[3] = s.day + days; return o; } if (a === b || L(s, 'e').length >= ECON.max) return null;
  warm(s, a, b, -7, WHY.embargo); herald(s, PN.embargo, [a, b, k], a, 1); s.events.push({ t: 'embargo', k: 'set', from: a, town: b, good: k, tick: s.tick }); if (embargo.on) embargo.on(s, a, b); return put(s, 'e', [a, b, k, s.day + days]);
}
export function openUp(s, a, b, say = true) { const n = drop(s, 'e', (x) => x[0] === a && x[1] === b); if (n && say) { warm(s, a, b, 4, WHY.peace); herald(s, PN.open, [a, b], a, 0); s.events.push({ t: 'embargo', k: 'end', from: a, town: b, tick: s.tick }); } return n; }
// caravan.trade : l'attelage c peut-il acheter le bien k au bourg T pour l'emporter vers U ? Greniers fermés (decree.js), embargo.
export function may(s, c, T, U, k) {
  if (k < 2 && ruled(s, T.id, DEC.granary)) return false; if (!L(s, 'e').length) return true;
  const x = embargoOf(s, T.id, U.id, k) || embargoOf(s, T.id, c.own, k); return !x || (sour(s, T.id, 3) && roll(s, c.id, T.id, 2) === 0); // la garde est fâchée : un sac sur deux passe sous la bâche
}

// -- Rafle : les rouliers de a, servis avant tout le monde (stepCarts.first) ------------------------------------------------------------------------
export function corner(s, a, b, k, coins, fake = 0) {
  const t = townOf(s, a); if (!t || a === b || L(s, 'h').some((x) => x[0] === a)) return null; const n = fake ? coins : Math.min(coins, Math.max(0, Math.floor(t.c - t.pop * 2))); if (n < 30) return null; if (!fake) t.c -= n;
  s.events.push({ t: 'corner', k: fake ? 'fake' : 'set', from: a, town: b, good: k, c: n, tick: s.tick }); return put(s, 'h', [a, b, k, n, s.day + ECON.days, fake ? 1 : 0]);
}
export function first(s, c, T, U) {
  if (c.lot && !(c.g[c.lot[1]] > 0)) delete c.lot; // pillé, versé : le lot est perdu, pas la suite
  if (c.lot && T.id === c.lot[0]) { const t = townOf(s, T.id), n = Math.min(c.g[c.lot[1]] | 0, c.lot[2]); if (n > 0) { t.g[c.lot[1]] += n; c.g[c.lot[1]] -= n; carted(s, c, T.id, c.lot[1], -n); if (!(c.g[c.lot[1]] > 0)) delete c.g[c.lot[1]]; } delete c.lot; } // rentré au bourg : le lot était payé
  const h = c.lot ? null : L(s, 'h').find((x) => x[1] === T.id && x[0] === c.own); if (!h || banned(s, h[0], T.id)) return; const k = h[2]; if (k < 2 && ruled(s, T.id, DEC.granary)) return; const t = townOf(s, T.id), p = Math.max(0.3, goodPrice(s, T.id, k) * ECON.over); let load = 0; for (const q in c.g) load += c.g[q]; if (c.g[k]) return;
  const n = Math.floor(Math.min(t.g[k] * (1 - ECON.leave), 34 - load, h[3] / p)); if (n < 3) return; const pay = Math.round(n * p); t.g[k] -= n; t.c += pay; h[3] -= pay; c.g[k] = n; c.lot = [h[0], k, n]; carted(s, c, T.id, k, n);
  if (!h[6]) { h[6] = 1; warm(s, h[0], T.id, -5, WHY.rival); herald(s, PN.raid, [h[0], T.id, k], T.id, 1); if (corner.on) corner.on(s, h[0], T.id); } // on a vu les charrettes repartir pleines
  if (h[5]) { const F = pwOf(s).fk || (pwOf(s).fk = {}), o = F[T.id]; F[T.id] = [(o ? o[0] : 0) + pay, o ? o[1] : s.day + ECON.fake, h[0]]; } s.events.push({ t: 'corner', k: 'buy', id: c.id, from: h[0], town: T.id, good: k, n, x: c.x, y: c.y, tick: s.tick });
}

// -- Blocus : deux hommes et une perche en travers de la route --------------------------------------------------------------------------------------
export const blockadeOf = (s, a, b) => L(s, 'b').find((x) => x[0] === a && x[1] === b) || null;
const men = (s, a) => { const out = []; for (let i = 0; i < s.npcCount && out.length < 12; i++) { const e = s.ext[i]; if (!e || e.town !== a || e.site !== undefined || e.follow || e.unit !== undefined || e.ost !== undefined || e.pik || e.levy || e.hos) continue; const n = getNpc(s, i, N); if ((n.bitFlags & (FL.ALIVE | FL.HOSTILE | FL.PRISON)) === FL.ALIVE && tradeOf(s, i) === 'watch' && n.hp > n.maxHp / 2) out.push(i); } return out; };
export function blockade(s, a, b, days = ECON.days) {
  const W = waysTo(a, b), M = men(s, a); if (!W.length || M.length < 2 || blockadeOf(s, a, b) || L(s, 'b').length >= 3) return null;
  const r = W[0], P = PATHS[r], T = SETTLEMENTS[a], n = P.length / 2, head = Math.hypot(P[0] - T.x, P[1] - T.y) < Math.hypot(P[(n - 1) * 2] - T.x, P[(n - 1) * 2 + 1] - T.y); let q = head ? 0 : n - 1; const d = head ? 1 : -1;
  while (q + d > 2 && q + d < n - 3 && Math.hypot(P[q * 2] - T.x, P[q * 2 + 1] - T.y) < (T.r | 0) + ECON.out) q += d; const x = P[q * 2], y = P[q * 2 + 1], who = M.slice(0, Math.min(ECON.men, M.length - 1)); // il reste toujours un garde au bourg ; hors les murs, sur la route de b
  who.forEach((i, j) => { const e = s.ext[i], w = side(s, x, y, j ? -1 : 1); e.pik = e.work || [T.x, T.y]; e.work = w; e.bp = { k: 'entry', x: w[0], y: w[1], fx: 2 * w[0] - T.x, fy: 2 * w[1] - T.y }; if (s.rt) s.rt[i] = null; }); // ward_posts.postOf : la perche est leur poste
  warm(s, a, b, -10, WHY.embargo); herald(s, PN.block, [a, b, r], a, 2); s.events.push({ t: 'barrage', k: 'set', from: a, town: b, r, x, y, tick: s.tick }); if (blockade.on) blockade.on(s, a, b); return put(s, 'b', [a, b, r, s.day + days, x, y, who]);
}
const side = (s, x, y, j) => { for (let q = 1; q < 5; q++) for (const [u, v] of [[q * j, 0], [0, q * j], [q * j, q * j]]) if (!s.blocked(x + u, y + v)) return [x + u, y + v]; return [x, y]; };
export function unblock(s, a, b) { const x = blockadeOf(s, a, b); if (!x) return false; for (const i of x[6]) { const e = s.ext[i]; if (e && e.pik) { e.work = e.pik; delete e.pik; delete e.bp; if (s.rt) s.rt[i] = null; } } drop(s, 'b', (q) => q === x); s.events.push({ t: 'barrage', k: 'end', from: a, town: b, r: x[2], tick: s.tick }); return true; }
// Chaque minute de jour, s'il y a un blocus : l'attelage qui passe la perche y laisse la moitié de sa charge, versée au bourg qui barre.
export function stepBlockades(s) {
  const B = L(s, 'b'), h = s.minute / 60; if (!B.length || h < 6 || h >= 20) return 0; let k = 0;
  for (const x of B) { if (!x[6].some((i) => up(s, i))) continue; for (const c of cartsOf(s)) { if (c.st !== 0 || c.sz === s.day || (c.own !== x[1] && c.to !== x[1]) || c.own === x[0] || Math.max(Math.abs(c.x - x[4]), Math.abs(c.y - x[5])) > ECON.near) continue;
    const t = townOf(s, x[0]); let n = 0; for (const g in c.g) { const q = Math.floor(c.g[g] * ECON.seize); if (q > 0) { c.g[g] -= q; t.g[g] += q; n += q; } } c.sz = s.day; k++; s.events.push({ t: 'barrage', k: 'seize', id: c.id, from: x[0], town: x[1], n, x: c.x, y: c.y, tick: s.tick }); } }
  return k;
}
const up = (s, i) => !!(s.ext[i] && s.ext[i].pik && !s.ext[i].follow) && (getNpc(s, i, N).bitFlags & (FL.ALIVE | FL.PRISON)) === FL.ALIVE;

// -- Ce qu'un maire décide, un jour sur cinq ----------------------------------------------------------------------------------------------------------
// Le bien dont b dépend le plus et qu'il tient de a : [bien, part].
export function leverOf(s, a, b) { const by = {}; for (const f of flowsOf(s, b)) if (f.id === a) by[f.k] = f.n; let g = -1; for (const k in by) if (g < 0 || by[k] > by[g]) g = +k; return [g, holdOf(s, a, b)]; }
export function econMove(s, a) { // -> [arme, contre qui, bien] | null
  const m = chiefMind(s, a), t = townOf(s, a); if (m.i < 0 || !t) return null; const foes = townIds().filter((b) => b !== a && waysTo(a, b).length && waysTo(a, b).length < 4 && !(pactOf(s, a, b) || (econMove.bound && econMove.bound(s, a, b)))).map((b) => [b, tie(s, a, b)]).filter((x) => rankOf(x[1]) < 0).sort((x, y) => x[1] - y[1] || x[0] - y[0]);
  for (const [b, v] of foes.slice(0, 2)) {
    const war = econMove.atWar && econMove.atWar(s, a, b), hard = m.war + (war ? 3 : 0) + (v <= -45 ? 1 : 0), [k, hold] = leverOf(s, a, b), rich = t.c / Math.max(1, t.pop);
    if (k >= 0 && hold >= ECON.hold && !embargoOf(s, a, b) && hard >= 2 && !(m.aim === AIM.people && FOOD.includes(k)) && holdOf(s, b, a) < hold * (war ? 2 : 1)) return ['embargo', b, k]; // un bon maire n'affame personne, et nul ne coupe qui le nourrit
    if (hard >= 4 && !blockadeOf(s, a, b) && moodsOf(s, a)[3] >= 30 && L(s, 'b').length < 3 && L(s, 'b').every((x) => x[0] !== a) && men(s, a).length >= 2) return ['block', b, -1];
    if ((m.guile >= 1 || m.aim === AIM.wealth || war) && hard >= 2 && rich >= 12 && !L(s, 'h').some((x) => x[0] === a)) { const u = townOf(s, b), g = u.g[0] > 20 ? 0 : u.g[9] > 2 ? 9 : 5; if (known(s, a, b) && u.g[g] > 6) return ['corner', b, g, m.guile >= 3 && m.word <= 1 && rich < 20 ? 1 : 0]; }
  }
  return null;
}
const known = (s, a, b) => holdOf(s, a, b) > 0.05 || L(s, 'sp').some((p) => p[1] === a && p[2] === b) || hears(s, a, 'pw', (x) => herald.about(x, b)).length > 0; // il a su où ça ferait mal
export function econDay(s) {
  const out = [], P = pwOf(s);
  for (const x of [...L(s, 'e')]) { const m = chiefMind(s, x[0]), own = moodsOf(s, x[0])[0], war = econMove.atWar && econMove.atWar(s, x[0], x[1]); if (!war && (x[3] < s.day || tie(s, x[0], x[1]) > -12 || (own < 22 && m.war < 3) || (townOf(s, x[0]) || { c: 0 }).c < 0)) { openUp(s, x[0], x[1]); out.push([x[0], 'open', x[1]]); } }
  for (const x of [...L(s, 'b')]) { const war = econMove.atWar && econMove.atWar(s, x[0], x[1]); if ((x[3] < s.day && !war) || !x[6].some((i) => up(s, i)) || (!war && tie(s, x[0], x[1]) > -20)) { unblock(s, x[0], x[1]); out.push([x[0], 'unblock', x[1]]); } else if (war && x[3] < s.day) x[3] = s.day + 4; }
  for (const x of [...L(s, 'h')]) if (x[4] < s.day || (x[3] < 6 && !x[6])) { if (!x[5]) townPay(s, x[0], x[3]); drop(s, 'h', (q) => q === x); }
  for (const b in P.fk || {}) { const f = P.fk[b]; if (s.day < f[1]) continue; const t = townOf(s, +b); t.c -= f[0]; warm(s, +b, f[2], -14, WHY.plot); herald(s, PN.forged, [+b, f[2], f[0]], +b, 1); if (econDay.forged) econDay.forged(s, +b, f[2]); s.events.push({ t: 'corner', k: 'forged', town: +b, from: f[2], c: f[0], tick: s.tick }); delete P.fk[b]; if (!Object.keys(P.fk).length) delete P.fk; }
  if (s.day >= ECON.start) for (const a of townIds()) { if ((s.day + a) % ECON.pace !== 2) continue; const w = econMove(s, a); if (!w) continue; const ok = w[0] === 'embargo' ? embargo(s, a, w[1], w[2]) : w[0] === 'block' ? blockade(s, a, w[1]) : corner(s, a, w[1], w[2], Math.min(ECON.coins, Math.floor(townOf(s, a).c * 0.15)), w[3]); if (ok) out.push([a, w[0], w[1], w[2]]); }
  return out;
}

// La compagnie que paie b se rachète : a met de quoi la laisser au camp (merc_need : trêve payée).
function outbid(s) {
  const M = mercAt(s), out = []; if (!M || !econMove.foes) return out;
  for (const [gid, C] of Object.entries(M.g)) { if (!C.k || C.k.t !== 'guard' || C.k.by && C.k.by[0] !== 't') continue; const g = groupsOf(s).G.get(+gid); for (const a of g ? econMove.foes(s, C.k.at) : []) { const mx = Math.floor(canPay(s, a) * 0.7); if (mx >= 40) { out.push({ id: `w${a}:${gid}`, t: 'truce', by: ['t', a], at: a, n: 0, j: 6, x: g.x, y: g.y, g: +gid, mx, sc: 28, why: 'war', to: +gid }); break; } } }
  return out;
}
// Crochets.
export function installEcon() {
  stepCarts.may = may; stepCarts.first = first; if (!demandsOf.src.includes(outbid)) demandsOf.src.push(outbid);
  if (!(stepCarts.bias || {}).econ) { const f0 = stepCarts.bias, f = (s, c, T, U) => { const B = s.w && s.w.pw && s.w.pw.b; return (f0 ? f0(s, c, T, U) : 1) * (c.lot && U.id === c.lot[0] ? 6 : 1) * (B && B.some((x) => x[1] === U.id && x[0] !== c.own && waysTo(T.id, U.id).includes(x[2])) ? ECON.risk : 1); }; f.econ = 1; f.clan = 1; f.base = f0; stepCarts.bias = f; } // un lot payé rentre ; un barrage se contourne
  if (!blockOf.more.includes(shutBy)) blockOf.more.push(shutBy); if (!chainOf.local.includes(raided)) chainOf.local.push(raided); if (!wants.more.includes(guard)) wants.more.push(guard); if (!clanWhy.more.includes(feel)) clanWhy.more.push(feel);
}
export const raidOn = (s, b) => L(s, 'h').find((x) => x[1] === b && x[6]) || null; // la rafle que b a vue passer
function raided(s, id, k) { const h = id < 100 ? raidOn(s, id) : null; return h && (h[2] === k || (h[2] < 2 && k < 4)) ? ['corner', h[0]] : null; }
function guard(s, id, m, add) { const h = raidOn(s, id); if (h && h[2] < 2) add(DEC.granary, 9, 4); } // on ferme les greniers avant qu'ils soient vides
function shutBy(s, a, b) { const e = a < 100 && b < 100 ? embargoOf(s, a, b) : null; if (e) return ['embargo', a]; const x = L(s, 'b').find((q) => q[1] === b && waysTo(a, b).includes(q[2])); return x ? ['block', x[0]] : null; }
function feel(s, id, c, add) { const E = L(s, 'e'), B = L(s, 'b'); if (c === 0) { add(-7 * E.filter((x) => x[0] === id).length, 'on nous interdit de vendre'); add(-7 * E.filter((x) => x[1] === id).length, 'on refuse de nous vendre'); add(-10 * B.filter((x) => x[1] === id).length, 'la route est barrée'); } if (c === 3) add(-3 * B.filter((x) => x[0] === id).length, 'on dort sur la route à tenir une perche'); if (c === 4) add(-5 * (E.filter((x) => x[1] === id).length + B.filter((x) => x[1] === id).length), 'on nous coupe les vivres'); }
(pwCheck.more || (pwCheck.more = [])).push((s, P) => { const ok = (i) => SETTLEMENTS[i] && SETTLEMENTS[i].r > 0; for (const x of [...(P.e || []), ...(P.b || []), ...(P.h || [])]) if (!ok(x[0]) || !ok(x[1]) || x[0] === x[1]) return 'arme d\'argent mal formée : ' + JSON.stringify(x); return (P.e || []).length > ECON.max || (P.b || []).length > 3 ? 'trop d\'embargos' : ''; });
