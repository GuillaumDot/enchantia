// www/src/mine_found.js — Ouvrir une mine (pur ; aléa = graine). Sur un versant de vallée ou de mont, au sec et loin des maisons, celui qui a une pioche
// et du bois pour le cadre perce la roche : une bouche, huit cases de galerie, et la montagne est à lui. La mine du héros est un domaine (fief.js) :
// les gens qu'il y embauche creusent et étaient à sa place. Un bourg à court de minerai ou de charbon, qui a des outils, des planches et des
// paysans sans atelier, ouvre la sienne : l'équipe y monte chaque matin, ce qu'elle abat va au bourg. Gardé dans s.w.mf (mine_map.mineFrom).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { worldOf } from './climate.js';
import { townOf } from './economy.js';
import { tradeOf } from './livelihood.js';
import { toolOwned } from './tool_hand.js';
import { placeName } from './repute.js';
import { foundDomain } from './fief.js';
import { mineLine, MINE } from './mine.js';
import { mineSpot, mineGround } from './mine_sites.js';
import { PLAN } from './mine_plan.js';
import { ugOf, ugState, mineFrom, UGS } from './mine_map.js';
import { mouthOf, landing, findMine, useMine } from './mine_walk.js';
import { crewBelow } from './mine_crew.js';
import { UNDER } from './under.js';
import { PRIO, aimAt } from './act_rank.js';
import { birth } from './tidings.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, G = { wood: 5, plank: 6, ore: 7, tool: 9, coal: 12 }, r1 = (v) => Math.round(v * 10) / 10, cheb = (x, y, u, v) => Math.max(Math.abs(x - u), Math.abs(y - v));
export const FOUND = Object.freeze({ plank: 8, log: 4, tired: 60, mine: 3, towns: 4, crew: 3, from: 20, to: 44, gap: 5, low: 12, cap: 110, yield: 0.8, need: 1.2 }); // cadre, fatigue, mines du héros, des bourgs, équipe, distance (cases), jours entre deux
const DIRS = ugOf.dirs, listOf = (s) => (s.w && s.w.mf) || [];
mineFrom.nom = (t) => (t < 0 ? 'Ma mine' : `Mine neuve ${placeName.of(t)}`);

// Le sous-sol d'une bouche en (x, y), sens (dx, dy) : libre de toute autre mine ?
function room(s, x, y, dx, dy) {
  const a = PLAN.A + 2, b = PLAN.B + 1, X = [x, x + dx * a], Y = [y, y + dy * a], x0 = Math.min(...X) - (dx ? 0 : b), x1 = Math.max(...X) + (dx ? 0 : b), y0 = Math.min(...Y) - (dy ? 0 : b), y1 = Math.max(...Y) + (dy ? 0 : b);
  if (x0 < UNDER.EDGE + 4 || x1 > 1000) return false; return !ugOf(s).list.some((U) => (U.x0 <= x1 && U.x1 >= x0 && U.y0 <= y1 && U.y1 >= y0) || Math.hypot(U.m.cave[0] - x, U.m.cave[1] - y) < 26);
}
// Peut-on ouvrir une mine ici (à deux cases près) ? { x, y, dx, dy, side, zone, ore } ou null. R : rayon de recherche.
export function digSite(s, x, y, R = 2) {
  for (let r = 0; r <= R; r++) for (let v = -r; v <= r; v++) for (let u = -r; u <= r; u++) {
    if (Math.max(Math.abs(u), Math.abs(v)) !== r) continue; const X = x + u, Y = y + v, sd = mineSpot(s.seed, X, Y, FOUND.need); if (!sd || !room(s, X, Y, sd.dx, sd.dy)) continue;
    if (crowded(s, X, Y)) continue; return { x: X, y: Y, dx: sd.dx, dy: sd.dy, side: sd.side, zone: sd.zone, ore: mineSpot.ore(s.seed, X, Y, sd.side, sd.zone) };
  }
  return null;
}
const crowded = (s, x, y) => (s.structures || []).some((t) => t && !t.gone && cheb(t.x, t.y, x, y) < 6) || (s.domains || []).some((d) => d.ug && cheb(d.x, d.y, x, y) < 26);

// Ouvre la mine : la bouche se perce, le registre se refait, personne ne reste pris dans la roche. by : -1 le héros, sinon le bourg.
export function openMine(s, q, by = -1) {
  const W = worldOf(s), rec = [q.x, q.y, DIRS.findIndex((d) => d[0] === q.dx && d[1] === q.dy), Math.max(0, ugOf.ore(q.ore)), by, s.day], g = s.grid; (W.mf || (W.mf = [])).push(rec);
  const m = mineFrom(rec); for (const k of mineGround(m).keys()) { g.edits.delete(k); g.active.delete(k); if (s.cut) delete s.cut[((k >>> 16) << 16 >> 16) + ',' + ((k & 0xffff) << 16 >> 16)]; }
  ugOf.reset(s); const U = ugOf(s).by.get(m.key); ugOf.dig(U); ugState(s, U);
  for (let i = 0; i < s.npcCount; i++) { const n = getNpc(s, i, N); if (cheb(n.gridX, n.gridY, q.x, q.y) > 5 || !s.blocked(n.gridX, n.gridY)) continue; const o = mouthOf(s, U), c = landing(s, i, o[0], o[1]); setNpc(s, i, { gridX: c[0], gridY: c[1] }); if (s.rt && s.rt[i]) s.rt[i].path = null; }
  s.events.push({ t: 'mine_open', key: U.key, x: q.x, y: q.y, by, tick: s.tick }, { t: 'placed', kind: 'mine', x: q.x, y: q.y, tick: s.tick }); return U;
}
const mine0 = (s) => listOf(s).filter((r) => r[4] < 0).length;

// Le bouton du héros : devant un versant qui s'y prête, la pioche au sac. Regardé une fois par case.
export function findDig(s, p) {
  if (p.gridX < UNDER.EDGE || s.combat || mine0(s) >= FOUND.mine || toolOwned(s, s.playerIdx, 'mine') === null) return null; const k = p.gridX * 65536 + p.gridY, C = s.ugq; let q = C && C.k === k && C.n === listOf(s).length ? C.q : undefined;
  if (q === undefined) { q = digSite(s, p.gridX, p.gridY, 1); s.ugq = { k, n: listOf(s).length, q }; }
  const l = aimAt.look, up = q && l && l.fx * q.dx + l.fy * q.dy > 0.8 && !heroOpen.no(s, s.playerIdx, { site: q }); // face au versant, le bois du cadre au sac : c'est bien ce qu'il veut, avant le buisson d'à côté
  return q && { kind: 'mine', sub: 'dig', label: 'Ouvrir une mine', name: q.side === 'val' ? 'Flanc de vallée' : 'Flanc de mont', id: 'mndig', x: q.x, y: q.y, dist: 1, aim: up ? 0.1 : 1, tier: up ? PRIO.world : PRIO.world + 1, site: q };
}
const wood = (inv) => ((inv.plank | 0) >= FOUND.plank ? 'plank' : (inv.log | 0) >= FOUND.log ? 'log' : '');
export function heroOpen(s, idx, it) {
  const no = heroOpen.no(s, idx, it), e = s.ext[idx], n = getNpc(s, idx, N), q = it.site || digSite(s, n.gridX, n.gridY, 2), w = wood(e.inv); if (no) return { ok: false, text: no };
  e.inv[w] -= FOUND[w]; if (!e.inv[w]) delete e.inv[w]; setNpc(s, idx, { fatigue: Math.min(255, n.fatigue + FOUND.tired) });
  const U = openMine(s, q, -1), o = mouthOf(s, U); claim(s, idx, U, o); return { ok: true, sub: 'dig', key: U.key, text: `Ta mine est ouverte : du ${{ iron: 'fer', copper: 'cuivre', coal: 'charbon', silver: 'l\'argent', gold: 'l\'or', starsteel: 'l\'astracier' }[U.ore]} au bout du pic.`.replace(/du l'/, 'de l\'') };
}
// Ce qui manque pour ouvrir ici, ou ''.
heroOpen.no = (s, idx, it) => {
  const e = s.ext[idx], n = getNpc(s, idx, N); if (!((it && it.site) || digSite(s, n.gridX, n.gridY, 2))) return 'Rien à percer ici : il faut un versant, au sec, loin des maisons.';
  return s.combat ? 'Pas en plein combat !' : toolOwned(s, idx, 'mine') === null ? 'Il te faut une pioche.' : n.fatigue > 190 ? 'Tu tiens à peine debout : repose-toi d\'abord.' : !wood(e.inv) ? `Pour le cadre de l'entrée : ${FOUND.plank} planches ou ${FOUND.log} bûches.` : '';
};
function claim(s, idx, U, o) { // la mine devient un bien du héros : on y embauche, on y range, on y vend
  const near = s.domains.find((d) => d.owner === idx && d.kind === 'mine' && !d.ug && cheb(d.x, d.y, o[0], o[1]) < 24); if (near) return bind(near, U, o); if (s.domains.length >= 250) return null;
  const d = { id: s.domains.length + 1, owner: idx, name: 'Ma mine', kind: 'mine', town: -1, x: o[0], y: o[1], employees: [], flow: 3, laws: 0, stock: { food: 6, plank: 4 }, treasury: 0, caravans: [], rivals: {}, steward: -1, lastSeen: s.day }; s.domains.push(d);
  setNpc(s, idx, { domainId: d.id }); if (!(s.milestones & 2)) { s.milestones |= 2; s.events.push({ t: 'milestone', key: 'domain_claimed', tick: s.tick }); } return bind(d, U, o);
}
const bind = (d, U, o) => { d.ug = U.key; d.ore = 'ore_' + U.ore; d.x = o[0]; d.y = o[1]; return d; };
foundDomain.mine = (s, idx, d) => { if (mine0(s) >= FOUND.mine) return false; const q = digSite(s, d.x, d.y, 4); if (!q) return false; const U = openMine(s, q, -1); bind(d, U, mouthOf(s, U)); if (d.stock.plank) d.stock.plank = Math.max(0, d.stock.plank - FOUND.plank); return true; };

// Un jour des mines ouvertes en jeu (world_tick) : ce qu'on abat, le boisage, et parfois un bourg qui ouvre la sienne.
export function stepFoundDay(s) {
  const L = listOf(s);
  for (const r of L) {
    const U = ugOf(s).by.get(`f${r[0]}_${r[1]}`); if (!U) continue; const S = ugState(s, U), C = crewBelow(s, U), d = r[4] < 0 && s.domains.find((q) => q.ug === U.key), t = r[4] >= 0 ? townOf(s, r[4]) : null, hands = C.length;
    if (t) { if (hands < 2) hire(s, U, r[4], FOUND.crew - hands); if (S[UGS.shore] < 25) { /* on n'abat rien : on attend du bois */ } else { const k = r[3] === 2 ? G.coal : G.ore; t.g[k] = r1(Math.max(t.g[k], Math.min(FOUND.cap, t.g[k] + hands * MINE.cut * FOUND.yield * (t.g[G.tool] >= 1 ? 1 : 0.6)))); t.g[G.tool] = r1(Math.max(0, t.g[G.tool] - hands * 0.02)); } }
    let w = S[UGS.shore] - hands * 3; if (w < 80 && t) { const k = t.g[G.plank] >= 1 ? G.plank : t.g[G.wood] >= 2 ? G.wood : -1; if (k >= 0) { t.g[k] = r1(t.g[k] - (k === G.wood ? 2 : 1)); w += 14; } } else if (w < 80 && d && hands && (d.stock.plank | 0) > 0) { d.stock.plank--; w += 14; }
    S[UGS.shore] = Math.max(0, Math.min(100, r1(w))); if (d && hands && S[UGS.shore] < 30) s.events.push({ t: 'mine_weak', key: U.key, x: r[0], y: r[1], tick: s.tick });
  }
  if (s.day < 4 || L.some((r) => r[4] >= 0 && s.day - r[5] < FOUND.gap) || L.filter((r) => r[4] >= 0).length >= FOUND.towns) return 0;
  const T = SETTLEMENTS.filter((t) => t.r > 0 && !(t.spots && t.spots.mine) && !L.some((r) => r[4] === t.id)); if (!T.length) return 0; const t = T[(hash2D(s.day, 77, s.seed) >>> 0) % T.length]; return townOpen(s, t) ? 1 : 0;
}
// Le bourg T ouvre-t-il une mine aujourd'hui ? Il en a besoin, de quoi le faire, et des bras.
export function townOpen(s, T) {
  const t = townOf(s, T.id); if (!t || Math.min(t.g[G.ore], t.g[G.coal]) >= FOUND.low || t.g[G.tool] < 2 || t.g[G.plank] + t.g[G.wood] < 8) return null; const free = idle(s, T.id); if (free.length < FOUND.crew) return null;
  const p = getNpc(s, s.playerIdx, P); let b = null; for (let i = 0; i < 40; i++) { const h = hash2D(i, s.day, s.seed ^ (T.id * 977)) >>> 0, a = (h % 628) / 100, R = FOUND.from + ((h >>> 12) % (FOUND.to - FOUND.from)), x = Math.round(T.x + Math.cos(a) * R), y = Math.round(T.y + Math.sin(a) * R); if (cheb(x, y, p.gridX, p.gridY) < 30) continue; const q = digSite(s, x, y, 0); if (q && (!b || R < b.R)) { b = q; b.R = R; } }
  if (!b) return null; for (let n = 8; n > 0;) { const k = t.g[G.plank] >= 1 ? G.plank : G.wood, u = Math.min(n, Math.max(1, Math.floor(t.g[k]))); t.g[k] = r1(Math.max(0, t.g[k] - u)); n -= u; } t.g[G.tool] = r1(t.g[G.tool] - 1);
  const U = openMine(s, b, T.id); hire(s, U, T.id, FOUND.crew); birth(s, 'mine', { at: T.id, x: b.x, y: b.y, lv: 1, u: 'mine' + U.key, a: [T.id] }); return U;
}
function idle(s, tn) { const out = []; for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (!e || e.town !== tn || e.site !== undefined || e.mj || e.jt || e.follow || e.unit !== undefined || e.parents) continue; const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || !(n.bitFlags & FL.CIVIL) || n.bitFlags & (FL.EMPLOYEE | FL.PRISON | FL.HOSTILE) || (n.ageLife & 7) < 3 || (n.ageLife & 7) > 4 || n.hp < n.maxHp * 0.6 || tradeOf(s, i, n, e) !== 'peasant') continue; out.push(i); } return out; }
function hire(s, U, tn, k) { const o = mouthOf(s, U); for (const i of idle(s, tn).slice(0, k)) { const e = s.ext[i]; e.mj = 'hewer'; e.mine = U.key; e.work = [o[0], o[1]]; e.wf = [U.m.cave[0], U.m.cave[1]]; e.inv = e.inv || {}; if (s.rt) delete s.rt[i]; } s.ugc = null; }
mineLine.more = (s, i) => { const e = s.ext[i], U = e && e.mine && ugOf(s).by.get(e.mine); if (!U || !U.made) return ''; const S = ugState(s, U); return `J'abats au front de taille, à la mine neuve. ${S[UGS.shore] < 30 ? 'Le boisage craque : il faudrait du bois.' : U.n < 60 ? 'On commence à peine : tout est à creuser.' : 'La galerie s\'enfonce, et le filon tient bon.'}`; };
findMine.open = findDig; useMine.open = heroOpen;
