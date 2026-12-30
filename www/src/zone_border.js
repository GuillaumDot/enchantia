// www/src/zone_border.js — Les passages d'une zone à l'autre, et les postes qu'on y tient (pur). Les passages sont ceux du tracé : l'endroit où
// chaque chaussée change de zone (un pont, la porte d'un bourg, un défilé), et le sentier des bois là où aucune route ne relie deux zones voisines
// (arêtes du graphe, zone_graph.js). Un poste tenu, c'est de vrais gardes ou de vrais ouvrages à cet endroit : une garnison voisine y envoie des
// hommes (l'ordre de marche d'army.js : ext.m0, unité.m), le héros y bâtit (mur, palissade, porte) ou y laisse des compagnons. Il retient les bandes, les meutes et les
// migrations ; il ne bloque aucune case : les habitants, les rouliers et les cavaliers passent comme avant. Un pont rompu (bridge_state.js)
// ne laisse passer personne, hors gel : bandes et meutes prennent un autre passage, et l'on n'y poste plus de gardes.
//   passesOf() -> [{ i, a, b (zones, a < b ; b 0 : l'île PvP), x, y, kind: 'bridge' | 'gate' | 'pass', name, br (clé du pont), road (indice de ROADS ou -1), royal }]
//   holdOf(s, p) -> { guards, works, hold 0..0,9 } ; borderFlow(s, a, b) -> part de ce qui passe encore entre deux zones voisines (1 : passages ouverts)
//   mayCross(s, gid, x0, y0, x1, y1) -> le groupe gid peut-il aller de l'une à l'autre case aujourd'hui ? (même zone : toujours) ; .pass : par où
//   stepBorders(s, d)   chaque jour : relève les hommes rentrés, envoie une garnison tenir le passage d'où vient la menace. { t: 'zone', k: 'post', z, p, town, n }
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { SETTLEMENTS, ROADS } from './settlement.js';
import { BRIDGE, bridgeAt } from './bridge_plan.js';
import { OUTER } from './settle_strait.js';
import { ARMY, rosters } from './army.js';
import { inView, bring } from './cause_acts.js';
import { townOf } from './economy.js';
import { SUB, ZSTATE } from './zone_canon.js';
import { zoneGraph, subZoneAt } from './zone_graph.js';
import { zoneState, znOf, bridgeOk } from './zone_state.js';
import { frozen } from './climate.js';

// near : cases autour du passage où l'on compte gardes et ouvrages ; guard, work : ce que chacun retient ; most : un poste ne ferme jamais tout ; apart : écart entre
// deux passages ; span : cases de chaussée où l'on cherche un pont ; gate : distance d'une porte ; days, men, units : durée, hommes et postes d'une garnison ; wood : bûches par jour
export const BORDER = Object.freeze({ near: 10, guard: 0.22, work: 0.1, most: 0.9, apart: 30, span: 14, gate: 14, reach: ARMY.reach + 30, days: 4, men: 3, units: 2, wood: 1 });
const FL = MATH_CAPS.FLAGS, N = {}, WORK = { castle_wall: 2, castle_gate: 3, wall_wood: 1, wall_stone: 2, door: 1, door_wood: 1 }, WOOD = 5; // WOOD : rang du bois dans economy.GOODS
let L = null;

export function passesOf() {
  if (L) return L; const seed = zoneGraph.of().seed, at = (x, y) => { const c = subZoneAt.both(seed, x, y); return c >= 0x8000 ? 0 : c & 255; }, out = [];
  const add = (a, b, x, y, road, r) => { if (a > b) [a, b] = [b, a]; const q = r && [...OUTER.places, ...OUTER.passes].find((o) => (o.pass || o).a === a && (o.pass || o).b === b && (o.pass || o).road === road && Math.hypot(o.x - x, o.y - y) <= BORDER.apart); if (q) { x = q.x; y = q.y; } // tenu à la porte runique, sinon entre les deux épaules du col (settle_master.js)
    if (out.some((p) => p.a === a && p.b === b && Math.hypot(p.x - x, p.y - y) < BORDER.apart)) return; out.push({ i: out.length, a, b, x, y, road, royal: r && r.royal ? 1 : 0, ...what(r, x, y) }); };
  ROADS.forEach((r, k) => { const c = r.cells; let z = at(c[0], c[1]); for (let j = 2; j < c.length; j += 2) { const q = at(c[j], c[j + 1]); if (q !== z && q && z && Math.abs(q - z) === 1) add(z, q, c[j], c[j + 1], k, r); if (q) z = q; } });
  const G = zoneGraph(seed); for (let z = 1; z < 5; z++) if (!out.some((p) => p.a === z && p.b === z + 1)) { // aucune chaussée : le sentier des bois, d'un repaire à l'autre
    const P = G.zones[z - 1].poles[SUB.MOBS - 1], Q = G.zones[z].poles[SUB.MOBS - 1], n = Math.max(1, Math.round(Math.hypot(Q.x - P.x, Q.y - P.y))); let hit = null;
    for (let j = 0; j <= n && !hit; j++) { const x = Math.round(P.x + (Q.x - P.x) * j / n), y = Math.round(P.y + (Q.y - P.y) * j / n); if (at(x, y) === z + 1) hit = [x, y]; } if (hit) add(z, z + 1, hit[0], hit[1], -1, null);
  }
  for (const t of SETTLEMENTS) { const g = (t.gates || []).find((q) => q.to && q.to[0] === -1); if (g) out.push({ i: out.length, a: 5, b: 0, x: Math.round(g.x), y: Math.round(g.y), road: -1, royal: 1, kind: 'gate', name: 'la porte du Grand Pont' }); }
  return (L = out);
}
function what(r, x, y) { // la porte runique, un pont sur la chaussée, la porte d'un bourg clos, sinon un défilé
  if (r && r.royal && OUTER.places.some((t) => t.kind === 'runes' && Math.hypot(t.x - x, t.y - y) < 2)) return { kind: 'gate', name: 'la porte runique' };
  if (r) { const c = r.cells; let j = 0, bd = 1e9; for (let k = 0; k < c.length; k += 2) { const d = Math.abs(c[k] - x) + Math.abs(c[k + 1] - y); if (d < bd) { bd = d; j = k; } }
    for (let k = Math.max(0, j - BORDER.span * 2); k <= Math.min(c.length - 2, j + BORDER.span * 2); k += 2) { const b = bridgeAt(c[k], c[k + 1]); if (b && !b.quay) return { kind: 'bridge', name: 'le ' + BRIDGE.NAME[b.type], br: bridgeOk.key(b) }; } }
  for (const t of SETTLEMENTS) if ((t.walls || []).length && (t.gates || []).some((g) => Math.hypot(g.x - x, g.y - y) <= BORDER.gate)) return { kind: 'gate', name: 'la porte ' + (/^Les /.test(t.name) ? 'des ' + t.name.slice(4) : /^[AEIOUYÉ]/.test(t.name) ? 'd\'' + t.name : 'de ' + t.name) };
  return { kind: 'pass', name: r ? 'le défilé' : 'le sentier des bois' };
}

const HOLD = new WeakMap(); // monde -> { at, m } : compté une fois par heure de jeu, jamais sauvegardé
export function holdOf(s, p) {
  const at = s.day * 24 + Math.floor(s.minute / 60); let c = HOLD.get(s); if (!c || c.at !== at) HOLD.set(s, c = { at, m: {} }); if (c.m[p.i]) return c.m[p.i];
  let guards = 0, works = 0; const near = (x, y) => Math.max(Math.abs(x - p.x), Math.abs(y - p.y)) <= BORDER.near;
  for (let i = 0, b = 0; i < s.npcCount; i++, b += 64) { if (!near(s.dv.getInt16(b + 4, true), s.dv.getInt16(b + 6, true))) continue; const e = s.ext[i], f = s.dv.getUint32(b + 32, true); if (e && f & FL.ALIVE && !(f & (FL.BEAST | FL.HOSTILE | FL.PLAYER)) && (e.unit !== undefined || e.qt !== undefined || e.follow || f & FL.EMPLOYEE)) guards++; }
  for (const q of s.structures || []) if (WORK[q.kind] && !q.broken && q.hp > 0 && near(q.x, q.y)) works += WORK[q.kind];
  return (c.m[p.i] = { guards, works, hold: Math.min(BORDER.most, guards * BORDER.guard + works * BORDER.work) });
}
holdOf.fresh = (s) => HOLD.delete(s); // on vient de bâtir, ou d'envoyer des hommes

const cutAt = (s, p) => p.br !== undefined && !bridgeOk(s, p.br) && !frozen(s); // le pont de ce passage est tombé, et l'eau n'est pas prise
export function borderFlow(s, a, b) { const P = passesOf().filter((p) => p.a === Math.min(a, b) && p.b === Math.max(a, b)); return P.length ? P.reduce((v, p) => v + (cutAt(s, p) ? 0 : 1 - holdOf(s, p).hold), 0) / P.length : 1; }

export function mayCross(s, gid, x0, y0, x1, y1) {
  if (!s.w || !s.w.zn) return true; const seed = (s.grid ? s.grid.seed : s.seed) >>> 0, z = (x, y) => { const c = subZoneAt.both(seed, Math.round(x), Math.round(y)); return c >= 0x8000 ? 0 : c & 255; };
  const a = z(x0, y0), b = z(x1, y1); if (a === b || !a || !b) return true;
  for (let k = Math.min(a, b); k < Math.max(a, b); k++) { const p = mayCross.pass(k, x0, y0, s); if (!p || (hash2D(gid, s.day * 8 + k, s.seed ^ 0xb04d) >>> 0) % 100 < holdOf(s, p).hold * 100) return false; }
  return true;
}
mayCross.pass = (a, x, y, s = null) => { let best = null, bd = 1e9; for (const p of passesOf()) if (p.a === a && p.b === a + 1 && !(s && cutAt(s, p))) { const d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = p; } } return best; };

function relieve(s, i, e) { // il rentre : son toit, son poste d'avant (ext.bp : le poste tenu au passage, { k, x, y, fx, fy, h toit, u maison })
  const q = e.bp, n = getNpc(s, i, N), at = q.h || e.work; delete e.bp; if (q.h) e.home = q.h; if (q.u) e.house = q.u; if (e.m0) { e.work = e.m0; delete e.m0; } if (s.rt) s.rt[i] = null;
  if (at && !inView(s, n.gridX, n.gridY) && !inView(s, at[0], at[1])) { const c = bring.free(s, at[0], at[1]); if (c) setNpc(s, i, { gridX: c[0], gridY: c[1] }); }
}
function picket(s, R, ro, uid, p) { // la moitié de la garnison au plus, jamais son capitaine ; sous les yeux du héros ils y vont à pied (npc_routine)
  const u = R.u[uid], T = SETTLEMENTS[u.t], l = Math.hypot(p.x - T.x, p.y - T.y) || 1, fx = Math.round(p.x + (p.x - T.x) / l * 5), fy = Math.round(p.y + (p.y - T.y) / l * 5); let sent = 0;
  for (const i of ro[uid]) {
    const e = s.ext[i], n = getNpc(s, i, N); if (i === u.c || e.m0 || e.bp || sent >= Math.min(BORDER.men, Math.max(1, ro[uid].length >> 1))) continue;
    const c = bring.free(s, p.x + [0, 2, -2][sent], p.y + [1, 2, 2][sent]); if (!c) continue;
    e.m0 = e.work; e.bp = { k: 'entry', x: c[0], y: c[1], fx, fy, h: e.home, u: e.house }; e.work = c; e.wf = [fx, fy]; e.home = c; delete e.house; if (s.rt) s.rt[i] = null; sent++;
    if (!inView(s, n.gridX, n.gridY) && !inView(s, c[0], c[1])) setNpc(s, i, { gridX: c[0], gridY: c[1], bitFlags: n.bitFlags & ~FL.ASLEEP });
  }
  if (sent) { u.m = [p.x, p.y, s.day + BORDER.days]; holdOf.fresh(s); znOf.tell(s, 'post', p.a, { p: p.i, town: u.t, n: sent, x: p.x, y: p.y }); }
  return sent;
}

export function stepBorders(s) {
  const R = s.w && s.w.rk; if (!R || !R.u) return 0; const kept = new Set(); let k = 0;
  for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (!e || !e.bp || e.pik) continue; if (e.unit === undefined) delete e.bp; else if (!e.m0 || !R.u[e.unit] || !R.u[e.unit].m) relieve(s, i, e); else kept.add(e.unit); }
  for (const uid of kept) { const t = townOf(s, R.u[uid].t); if (t && t.g[WOOD] >= BORDER.wood) t.g[WOOD] = Math.round((t.g[WOOD] - BORDER.wood) * 10) / 10; else R.u[uid].m[2] = s.day; } // le feu du poste brûle le bois du bourg : plus de bûches, on rentre
  if (kept.size >= BORDER.units) return 0;
  const ro = rosters(s, R), bad = (z) => { const v = zoneState(s, z); return v === ZSTATE.HELD || v === ZSTATE.CORRUPT ? 2 : v === ZSTATE.WILD ? 1 : 0; };
  for (const p of passesOf()) {
    if (!p.b || kept.size + k >= BORDER.units || cutAt(s, p) || holdOf(s, p).hold >= 0.4) continue; let best = -1, bd = BORDER.reach;
    R.u.forEach((u, uid) => { const T = SETTLEMENTS[u.t]; if (!T || u.r || u.m || u.n || ro[uid].length < 3) return; const own = T.zone, far = own === p.a ? p.b : own === p.b ? p.a : 0; if (!far || bad(far) <= bad(own)) return; const d = Math.hypot(T.x - p.x, T.y - p.y); if (d < bd) { bd = d; best = uid; } }); // le bourg du côté le plus calme garde sa porte
    if (best >= 0 && picket(s, R, ro, best, p)) k++;
  }
  return k;
}
