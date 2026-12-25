// www/src/merc_life.js — La vie d'une compagnie entre deux contrats (pur, 0 DOM/Three ; aléa : hachage). Elle mange sur ses vivres, achète son pain
// au bourg voisin, paie ses hommes, qui boivent leur solde à la taverne. Riche, elle recrute : volontaires sans attaches, déserteurs que
// plus personne ne paie. Pauvre, elle perd ses hommes un à un ; affamée et menée par un capitaine sans scrupules, elle prend la route et
// devient une bande ; menée par un honnête homme, elle se disperse. Sans ouvrage, elle lève le camp vers le pays qui a le plus besoin d'elle,
// et un pays qui appelle en vain finit par voir se lever une compagnie de plus.
//   seedMercs(s) les premières compagnies   mealsHour(s, hour)   lifeDay(s)   turnBand(s, gid)   disband(s, gid)
import { missionOf } from './amity_envoy.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { registry, recOf, groupsOf, setState, note } from './causes.js';
import { townNear, roadNear } from './habitat.js';
import { townOf, goodPrice, townPay } from './economy.js';
import { inView, toOutlaw, relead } from './cause_acts.js';
import { willOf } from './mind_will.js';
import { isRoyal } from './royals.js';
import { volunteers } from './zone_raid.js';
import { living } from './zone_ledger.js';
import { MERC, mercOf, mercAt, crewOf, captainOf, campSpot, found, enlist, discharge, landOf } from './merc.js';
import { demandsOf, townNeed } from './merc_need.js';
import { sign, march, finish } from './merc_work.js';

const N = {}, r1 = (v) => Math.round(v * 10) / 10, roll = (s, a, k) => hash2D(a, s.day, s.seed ^ k) >>> 0;
// stock : jours de vivres qu'on garde ; kit : ce que coûte l'équipement d'une recrue ; rich : bourse par homme qui fait recruter ; quit, wreck : jours
// sans solde avant qu'un homme parte, que la compagnie tourne mal ; idle : jours sans ouvrage avant de lever le camp ; call : jours d'appels
// sans réponse qui en font lever une ; ease : ce qu'un homme garde en poche avant d'aller boire ; far : le héros ne voit pas naître les premières
export const LIFE_M = Object.freeze({ stock: 4, kit: 12, rich: 26, quit: 3, wreck: 6, idle: 4, call: 6, ease: 14, far: 90, lure: 70, sly: 0.5 });
const DAYS = [7, 12, 19];

// Au premier jour (ou pour une partie d'avant elles) : des vétérans qu'on ne solde plus, là où l'on aura besoin d'eux ; deux compagnies sur la première île, une sur l'autre.
export function seedMercs(s) {
  const M = mercOf(s), p = s.playerIdx >= 0 ? getNpc(s, s.playerIdx, N) : null, hx = p ? p.gridX : 0, hy = p ? p.gridY : 0; let k = 0; M.d = s.day;
  for (const ok of [(T) => T.zone === 2, (T) => T.zone === 3, (T) => T.zone >= 4].slice(0, MERC.first)) {
    const L = SETTLEMENTS.filter((T) => T.r > 0 && ok(T) && Math.hypot(T.x - hx, T.y - hy) > LIFE_M.far && !inView(s, T.x, T.y, 50)).sort((a, b) => townNeed(s, b.id).sc - townNeed(s, a.id).sc || roll(s, a.id, 0x91c) - roll(s, b.id, 0x91c));
    for (const T of L) { const P = campSpot(s, T, T.x, T.y, 7); if (!P) continue; const n = 5 + roll(s, T.id, 0x2b7) % 2; if (found(s, { x: P[0], y: P[1], n, lv: 3 + T.zone, c: n * MERC.start }) >= 0) k++; break; }
  }
  return k;
}

export function mealsHour(s, hour) { // sur les vivres communs, au camp ou au poste
  if (!DAYS.includes(hour)) return 0; const M = mercAt(s); let k = 0;
  for (const gid in M.g) { const r = recOf(s, gid); if (r) for (const i of crewOf(s, gid)) { const n = getNpc(s, i, N); if (n.hunger < 40 || r.f < 1 / 3) continue; r.f = Math.max(0, r1(r.f - 1 / 3)); setNpc(s, i, { hunger: Math.max(0, n.hunger - 70), thirst: Math.max(0, n.thirst - 60) }); k++; } }
  return k;
}

function supply(s, C, r, n) { // le pain se paie au marché du bourg le plus proche ; sans un sou, ils braconnent et cueillent
  if (r.f >= n * 2) return; const T = (townNear(C.x, C.y, null) || {}).T, t = T && townOf(s, T.id); let want = Math.ceil(n * LIFE_M.stock - r.f);
  if (t) for (const k of [1, 0, 3]) { const p = goodPrice(s, T.id, k), q = Math.floor(Math.min(want, Math.max(0, t.g[k] - (t.pop || 0) * 0.5), r.c / Math.max(0.5, p))); if (q > 0) { t.g[k] = r1(t.g[k] - q); townPay(s, T.id, q * p); r.c = Math.max(0, Math.floor(r.c - q * p)); r.f = r1(r.f + q); want -= q; } if (want <= 0) return; }
  if (r.f < n) r.f = r1(r.f + n * 0.6);
}
function wages(s, C, r, L) { // la solde ; ce qui dépasse leurs besoins, ils le boivent au bourg
  const w = C.k ? MERC.wage : MERC.idle, ok = r.c >= L.length * w, T = (townNear(C.x, C.y, null) || {}).T; C.un = ok ? 0 : (C.un | 0) + 1;
  if (ok) r.c -= L.length * w;
  for (const i of L) { const n = getNpc(s, i, N); let c = (n.copper | 0) + (ok ? w : 0), sp = 0; if (c > LIFE_M.ease && T) { sp = Math.ceil((c - LIFE_M.ease) / 5); c -= sp; townPay(s, T.id, sp); } setNpc(s, i, { copper: c, moral: Math.max(0, Math.min(255, n.moral + (ok ? (sp ? 4 : 1) : -12))) }); }
  if (r.c > L.length * 90 && T) { const sp = Math.floor((r.c - L.length * 90) / 4); r.c -= sp; townPay(s, T.id, sp); } // la bourse trop lourde s'allège en vin, en lames et en chevaux
}

// Qui s'enrôlerait près de (x, y) : des volontaires sans attaches du bourg voisin, des déserteurs qui vivent dans les bois.
const busy = (s, i, e) => e.cart !== undefined || !!(e.walk || e.lift || e.jt || e.mj || e.mp || e.guet || e.plot) || isRoyal(s, i) || !!missionOf(s, i); // un prince, un comploteur, un attelage, un patron, une mine, un guet, une ambassade : il a déjà donné sa parole
export function hopefuls(s, x, y, max = 3) {
  const T = (townNear(x, y, null) || {}).T, out = [];
  for (let i = 0; i < s.npcCount && out.length < max; i++) { const e = s.ext[i]; if (!e || e.was !== 'soldier' || e.grp !== undefined || e.follow || !living(s, i)) continue; const n = getNpc(s, i, N); if (Math.hypot(n.gridX - x, n.gridY - y) <= LIFE_M.lure && !inView(s, n.gridX, n.gridY)) out.push(i); }
  if (T && Math.hypot(T.x - x, T.y - y) <= LIFE_M.lure + T.r && (townOf(s, T.id) || {}).pop > 9) for (const i of volunteers(s, T.id, 8)) { const e = s.ext[i], n = getNpc(s, i, N); if (out.length < max && !busy(s, i, e) && e.spouse == null && e.fiance == null && !(e.children || []).length && !['smith', 'innkeeper', 'merchant', 'priest'].includes(e.job) && (n.copper < 40 || willOf(s, i).brave > 0.75)) out.push(i); }
  return out;
}
function recruit(s, gid, C, r, L) {
  if (C.w || L.length >= MERC.men || (!C.k && L.length > 5) || r.c < L.length * LIFE_M.rich || C.rp < 25 || (roll(s, +gid, 0x44d) % 3 && L.length >= MERC.low + 1) || inView(s, C.x, C.y)) return -1; const i = hopefuls(s, C.x, C.y, 1)[0]; if (i === undefined) return -1;
  const T = (townNear(C.x, C.y, null) || {}).T; r.c -= LIFE_M.kit; if (T) townPay(s, T.id, LIFE_M.kit); enlist(s, i, gid); sign.tell(s, 'join', gid, { idx: i }); return i;
}
const sever = (s, gid) => { for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (e && e.follow && e.grp === +gid) delete e.grp; } }; // ceux que le héros a loués ne sont plus d'aucune compagnie (merc_talk.back les rend à la vie civile)
// Le héros enrôlé n'a plus de compagnie : own, il emporte sa solde due ; sinon elle reste à la bourse.
const unroll = (s, M, gid, r, own) => { const he = M.he; if (!he || he[0] !== +gid) return; delete M.he; if (own && s.playerIdx >= 0) setNpc(s, s.playerIdx, { copper: getNpc(s, s.playerIdx, N).copper + he[2] }); else if (r) r.c += he[2]; };
// Affamée et sans honneur, la compagnie se fait bande : elle rançonne la route la plus proche. On saura d'où elle vient (causes.ORIGIN.merc).
export function turnBand(s, gid) {
  const M = mercAt(s), C = M.g[gid], r = recOf(s, gid), L = crewOf(s, gid), w = roadNear(C.x, C.y), den = [C.x, C.y], T = (townNear(C.x, C.y, null) || {}).T; if (w.r < 0) return false; if (C.k) finish(s, gid, 'gone');
  sign.tell(s, 'band', gid, { n: L.length, at: T ? T.id : -1 }); sever(s, gid); unroll(s, M, gid, r, false); delete M.g[gid]; campSpot.moved(s); Object.assign(r, { k: 'band', st: 'ambush', d: s.day, o: ['merc', T ? T.id : -1], t: ['r', w.r], w: [w.x, w.y], p: den }); delete r.lay;
  for (const i of L) { toOutlaw(s, i, +gid, den, r.w); } relead(s, L); groupsOf(s, true); note(s, 'aim', +gid, { road: w.r }); return true;
}
export function disband(s, gid) { // chacun rentre chez soi
  const M = mercAt(s), C = M.g[gid], r = recOf(s, gid), L = crewOf(s, gid); if (C.k) finish(s, gid, 'gone'); unroll(s, M, gid, r, true); if (r && L.length) { const each = Math.floor(r.c / L.length); for (const i of L) setNpc(s, i, { copper: getNpc(s, i, N).copper + each }); r.c = 0; }
  sign.tell(s, 'gone', gid, { at: (townNear(C.x, C.y, null) || { T: { id: -1 } }).T.id }); for (const i of L) discharge(s, i); sever(s, gid); delete M.g[gid]; campSpot.moved(s); delete registry(s).g[gid]; groupsOf(s, true); // le feu s'éteint quand la compagnie n'est plus (les départs relisent s.blocked)
}

function roam(s, gid, C) { // sans ouvrage : vers le bourg qui a le plus de mal, sur la même île ; jamais sous les yeux du héros
  const land = landOf(C.x, C.y), L = SETTLEMENTS.filter((T) => T.r > 0 && landOf(T.x, T.y) === land).map((T) => [townNeed(s, T.id).sc - Math.hypot(T.x - C.x, T.y - C.y) / 20 + (roll(s, T.id + +gid * 31, 0x771) % 8) - (Math.hypot(T.x - C.x, T.y - C.y) < T.r + 45 ? 30 : 0), T]).sort((a, b) => b[0] - a[0]);
  for (const [, T] of L.slice(0, 3)) { const P = campSpot(s, T, C.x, C.y, +gid); if (P) { C.id = 0; march(s, gid, P); return true; } } return false;
}
function rise(s, M) { // un pays appelle en vain depuis des jours : des volontaires se donnent un capitaine
  if (Object.keys(M.g).length >= MERC.max) return -1;
  for (const z in M.u) { if (M.u[z] < LIFE_M.call) continue; for (const D of demandsOf(s).filter((q) => SETTLEMENTS[q.at].zone === +z).sort((a, b) => b.mx - a.mx)) { const T = SETTLEMENTS[D.at], P = !inView(s, T.x, T.y, 40) && campSpot(s, T, D.x, D.y); if (!P) continue; const ids = hopefuls(s, P[0], P[1], 4); if (ids.length < MERC.low) continue;
    let c = 0; for (const i of ids) { const n = getNpc(s, i, N), v = n.copper >> 1; c += v; setNpc(s, i, { copper: n.copper - v }); } const gid = found(s, { x: P[0], y: P[1], ids, c }); if (gid >= 0) { delete M.u[z]; sign.tell(s, 'found', gid, { at: T.id, n: ids.length }); return gid; } } }
  return -1;
}

export function lifeDay(s) {
  const M = mercAt(s), out = { paid: 0, left: 0, join: 0, gone: 0 };
  for (const gid of Object.keys(M.g)) {
    const C = M.g[gid], r = recOf(s, gid), out0 = !!(C.k && C.k.st === 2); let L = crewOf(s, gid); if (!r || L.length < (out0 ? 1 : 2)) { // out0 : la troupe est au combat, on ne la défait pas en route
      const J = (groupsOf(s).G.get(+gid) || { ids: [] }).ids.filter((i) => s.ext[i] && s.ext[i].grp === +gid && s.ext[i].jl !== undefined).length; if (r && J && L.length + J > 1) continue; // les autres sont en geôle : on les attend
      if (r) disband(s, gid); else { delete M.g[gid]; campSpot.moved(s); } out.gone++; continue; }
    const cap = captainOf(s, gid); wages(s, C, r, L); supply(s, C, r, L.length); if (!C.un) out.paid++; if (!C.k) C.id++; if (!(s.day % 4)) C.rp += Math.sign(MERC.renown - C.rp); // on oublie, le bien comme le mal
    if (out0) { setState(s, gid, C.k.t); continue; }
    if (C.un >= LIFE_M.wreck || (C.un >= LIFE_M.quit && L.length <= MERC.low)) { const W = willOf(s, cap), near = inView(s, C.x, C.y); if (near) continue; if (W.greed >= LIFE_M.sly && W.kind < 0.55 && L.length >= MERC.low) turnBand(s, gid); else disband(s, gid); out.gone++; continue; }
    if (C.un >= LIFE_M.quit) { const i = L.filter((j) => j !== cap && !inView(s, getNpc(s, j, N).gridX, N.gridY)).sort((a, b) => getNpc(s, a, N).moral - getNpc(s, b, N).moral)[0]; if (i !== undefined) { sign.tell(s, 'quit', gid, { idx: i }); discharge(s, i); out.left++; L = crewOf(s, gid); } }
    else if (recruit(s, gid, C, r, L) >= 0) out.join++;
    if (!C.k && !C.w && C.id >= LIFE_M.idle && !inView(s, C.x, C.y)) roam(s, gid, C); if (C.k) setState(s, gid, C.k.t);
  }
  if (rise(s, M) >= 0) out.join++; return out;
}
