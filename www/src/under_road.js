// www/src/under_road.js — Le réseau souterrain (pur, 0 DOM/Three ; aléa = graine). Sous l'île, de vieilles galeries relient les bas-fonds du Foyer (Z1) aux
// ruines du nord et du sud (Z4) : deux bouches de chaque côté, toujours sur un vrai lieu (la cité, le repaire des bas-fonds ; les ruines, une mine). En ville
// et au village, c'est une bouche d'égout contre un mur de la rue (sewer.js) ; ailleurs, une entrée de galerie. La nuit, une bande y fait passer son
// butin : de vrais biens pris aux charrettes, portés par un de ses hommes, vendus au bourg de l'autre bout avec les pièces de ce bourg ; une bande affamée y passe tout entière. La bande ou la pègre d'à côté garde la bouche : un homme en faction, un
// péage. On peut boucher une bouche (pierres) ; ses gardiens la déblaient, le héros aussi. Le héros y descend à pied (drain_walk.js), ou traverse d'une traite, une torche à la main : des heures sous terre.
//   Z.a.ug : [état 0..100 (0 : plus rien ne passe), jour de réouverture prévu, puis l'état 0..100 de chacune des quatre bouches (A0, A1 en Z1 ; B0, B1 en Z4)]
//   Z.a.uq : [[bande, porteur, bouche de départ, d'arrivée, heure absolue d'arrivée, cuivres, { bien: n }, retour 0/1], …]
//   Le vampire qui gîte près d'une bouche des ruines ressort certaines nuits dans les bas-fonds (zone_night.js : stepBlood.way) ; une bouche bouchée l'arrête.
//   mouthsOf(s) -> [{ m, z, x, y, name, sew, px, py, rot, gx, gy }] (sew : une bouche d'égout ; px, py, rot : où et comment elle est posée ; gx, gy : où se tient qui la garde)   holderOf(s, m) -> le groupe qui la tient, ou null   stepUnder(s, Z, beat, t)   underMenu, underAct
//   underAct.no(s, idx, it) -> pourquoi le héros ne peut pas y descendre, ou '' : l'écran le demande avant d'ouvrir la grille (sewer_fx.js)
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { getCell, checkClearance } from './grid.js';
import { SETTLEMENTS } from './settlement.js';
import { SITES } from './settle_sites.js';
import { MINES } from './settle_coron.js';
import { zoneGraph } from './zone_graph.js';
import { SUB } from './zone_canon.js';
import { transientOf } from './climate.js';
import { townOf, goodPrice } from './economy.js';
import { stepCarts } from './caravan.js';
import { registry, groupsOf, setState, note, tally } from './causes.js';
import { townNear } from './habitat.js';
import { relocate, inView } from './cause_acts.js';
import { dropAt } from './ground.js';
import { passTime } from './rest.js';
import { landing } from './mine_walk.js';
import { findStair } from './stairs.js';
import { witnesses, addRepute } from './repute.js';
import { emitSound } from './npc_sense.js';
import { PRIO } from './act_rank.js';
import { znOf, BEAT } from './zone_state.js';
import { keepShare } from './foyer_loot.js';
import { stepBlood } from './zone_night.js';
import { zoneNests } from './zone_lairs.js';
import { FAUNA } from './fauna.js';
import { livedIn, drainSpot, sewerWords } from './sewer.js';
import { roomAt } from './interiors.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, GID = 0, WHO = 1, FROM = 2, TO = 3, AT = 4, COIN = 5, LOAD = 6, BACK = 7, r1 = (v) => Math.round(v * 10) / 10, cheb = (a, b, x, y) => Math.max(Math.abs(a - x), Math.abs(b - y));
// near : une bande à tant de cases d'une bouche s'en sert, hold : la tient ; from : heure des départs ; pace : cases par heure sous terre ; load : butin qui vaut le voyage ; sale : prix payé (part) ;
// toll : péage (cuivres) ; dig : ce que les gardiens déblaient par jour ; every : jours entre deux passages d'une bande entière ; stone : pierres pour boucher ; clear : ce que rend un geste ; ear : portée du gardien ; crypt : du gîte d'un vampire à la bouche
export const UNDERWAY = Object.freeze({ near: 150, hold: 110, from: 22, pace: 45, load: 3, sale: 0.75, toll: 12, dig: 14, every: 3, stone: 6, clear: 20, ear: 8, tire: 14, wall: 8, mason: 10, crypt: 85 });
const Zof = (s) => (s.w && s.w.zn) || null, ugState = (Z, m) => (Z.a.ug[2 + m] === undefined ? 100 : Z.a.ug[2 + m]), sideOf = (m) => (m < 2 ? 0 : 1);

// Une case libre au sec tout près d'un lieu : la bouche ; jamais dans le cercle d'un golem (il garde souvent la même ruine), qui frapperait qui en sort.
const calm = (s) => { const G = zoneNests(s, 'golem', FAUNA.golem.nest), ring = FAUNA.golem.ring[0]; return (u, v) => G.every((q) => cheb(q.x, q.y, u, v) > ring); };
function spot(s, x, y, r0, far) { const was = s.grid.sparse; if (!was) getCell.sparse(s.grid, true); let q = null; for (let r = r0; r < r0 + 24 && !q; r++) for (let k = 0; k < 16 && !q; k++) { const a = k * Math.PI / 8, u = Math.round(x + Math.cos(a) * r), v = Math.round(y + Math.sin(a) * r), c = getCell(s.grid, u, v); if ((c & 15) !== 4 && !(c >>> 24) && !(c & (1 << 20)) && checkClearance(s.grid, u, v, 1) && far(u, v)) q = [u, v]; } if (!was) getCell.sparse(s.grid, false); return q || [Math.round(x), Math.round(y)]; }
export function mouthsOf(s) {
  const T = transientOf(s); if (T.ugm) return T.ugm; const G = zoneGraph.of(s), L = [], quiet = calm(s), add = (z, t, r) => { // dans un lieu habité, contre un mur de sa rue ; ailleurs, au plus près du lieu
    const H = livedIn(t), D = H && drainSpot(s, H, t.x, t.y, quiet), q = D ? [D.x, D.y] : spot(s, t.x, t.y, r, quiet), m = L.length;
    L.push({ m, z, x: q[0], y: q[1], name: H ? sewerWords.title(H) : t.name, sew: !!H, px: D ? D.px : q[0], py: D ? D.py : q[1], rot: D ? D.rot : H ? 0 : m * 1.7, gx: D ? D.gx : q[0], gy: D ? D.gy : q[1] });
  };
  const city = SETTLEMENTS.filter((t) => t.zone === 1 && t.r > 0).sort((a, b) => b.r - a.r)[0] || SETTLEMENTS[0], cave = city.lots.find((l) => l.key === 'bldg_tavern' || l.kind === 'tavern' || l.loc === 'tavern') || city.lots.find((l) => l.kind === 'shack') || city;
  const a = G.zones[0].poles[SUB.MOBS - 1], b = G.zones[3].poles[SUB.LOOT - 1]; add(1, { x: cave.x, y: cave.y, town: SETTLEMENTS.indexOf(city) }, 3); add(1, a, 4); add(4, b, 4); // la rue de la taverne ; les bas-fonds ; les ruines
  const far = MINES.filter((m) => G.zones[3].poles.some((p) => p.mines.includes(m.key))).sort((p, q) => Math.hypot(q.x - b.x, q.y - b.y) - Math.hypot(p.x - b.x, p.y - b.y))[0]; add(4, far || SITES.find((q, j) => G.zones[3].sites.includes(j)) || G.zones[3].poles[SUB.MOBS - 1], 5); // la mine de Z4 la plus éloignée des ruines
  return (T.ugm = L);
}
const wayLen = (A, B) => Math.max(80, Math.hypot(A.x - B.x, A.y - B.y)), hoursOf = (A, B) => Math.max(3, Math.ceil(wayLen(A, B) / UNDERWAY.pace));
const pairOf = (s, Z, m) => { const L = mouthsOf(s), me = L[m]; let b = null, bd = 1e9; for (const q of L) if (sideOf(q.m) !== sideOf(m) && ugState(Z, q.m) > 0) { const d = wayLen(me, q); if (d < bd) { bd = d; b = q; } } return b; }; // l'autre bout : la bouche ouverte la plus proche

export function holderOf(s, m) { // la bande, le repaire ou la pègre d'à côté
  if (!s.w || !s.w.cz) return null; const q = mouthsOf(s)[m], R = registry(s).g; let b = null, bd = UNDERWAY.hold;
  for (const g of groupsOf(s).G.values()) { const r = R[g.id]; if (!r || !g.n || (r.k !== 'band' && r.k !== 'gang' && r.k !== 'hold')) continue; const c = r.k === 'gang' ? [SETTLEMENTS[r.t[1]].x, SETTLEMENTS[r.t[1]].y] : [g.x, g.y], d = Math.hypot(c[0] - q.x, c[1] - q.y); if (d < bd) { bd = d; b = g; } }
  return b;
}
function sentry(s, Z) { // un homme de la bande en faction à la bouche ; il quitte son poste si la bande s'en va ou si la bouche se ferme
  const L = mouthsOf(s), want = new Map(); for (const q of L) { const g = ugState(Z, q.m) > 0 && holderOf(s, q.m); if (!g) continue; const i = g.ids.find((j) => j !== g.lead && s.ext[j] && !s.ext[j].ugq && !want.has(j) && !(getNpc(s, j, N).bitFlags & (FL.PRISON | FL.COMBAT))) ; if (i !== undefined && g.n > 1) want.set(i, q); }
  for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (e && e.ugp && !want.has(i)) { e.home = e.ugp[1]; e.work = e.ugp[2]; delete e.ugp; } }
  for (const [i, q] of want) { const e = s.ext[i], n = getNpc(s, i, N); if (!e.ugp) e.ugp = [q.m, e.home, e.work]; e.ugp[0] = q.m; e.home = [q.gx, q.gy]; e.work = [q.gx, q.gy]; if (!inView(s, n.gridX, n.gridY) && !inView(s, q.x, q.y)) { const c = landing(s, i, q.gx, q.gy); setNpc(s, i, { gridX: c[0], gridY: c[1] }); zoneGraph.stamp(s, i); } }
}
const guardAt = (s, q) => { for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (!e || !e.ugp || e.ugp[0] !== q.m) continue; const n = getNpc(s, i, N); if (n.bitFlags & FL.ALIVE && !(n.bitFlags & (FL.ASLEEP | FL.PRISON)) && cheb(n.gridX, n.gridY, q.x, q.y) <= UNDERWAY.ear) return i; } return -1; };

const at = (s, i, q) => { if (inView(s, q.x, q.y)) return false; const n = getNpc(s, i, N); if (inView(s, n.gridX, n.gridY)) return false; const c = landing(s, i, q.x, q.y); setNpc(s, i, { gridX: c[0], gridY: c[1] }); zoneGraph.stamp(s, i); return true; };
function depart(s, Z, I, R, t) { // la nuit tombée : chaque bande qui a du butin l'envoie de l'autre côté
  const L = mouthsOf(s); let k = 0;
  for (const g of I.G.values()) {
    const r = R[g.id]; if (!r || (r.k !== 'band' && r.k !== 'hold') || g.near || g.n < 2 || !r.l || r.lay > t.d || Z.a.uq.some((c) => c[GID] === g.id)) continue; let load = 0; const go = {}, keep = keepShare(s, g); // la part du trésor qui reste au repaire (foyer_loot.js)
    for (const j in r.l) { const q = r.l[j] - Math.ceil(r.l[j] * keep); if (q > 0) { go[j] = q; load += q; } } if (load < UNDERWAY.load) continue;
    let A = null, ad = UNDERWAY.near; for (const q of L) { const d = Math.hypot(q.x - g.x, q.y - g.y); if (d < ad && ugState(Z, q.m) > 0) { ad = d; A = q; } } const B = A && pairOf(s, Z, A.m); if (!B) continue;
    const i = g.ids.find((j) => j !== g.lead && s.ext[j] && !s.ext[j].ugp && !(getNpc(s, j, N).bitFlags & (FL.PRISON | FL.COMBAT))); if (i === undefined || !at(s, i, A)) continue;
    const H = holderOf(s, A.m), fee = H && H.id !== g.id ? Math.min(r.c | 0, UNDERWAY.toll) : 0; if (fee) { r.c -= fee; const h = R[H.id]; if (h.k === 'gang') setNpc(s, H.lead, { copper: getNpc(s, H.lead, N).copper + fee }); else h.c = (h.c | 0) + fee; }
    s.ext[i].ugq = 1; Z.a.uq.push([g.id, i, A.m, B.m, t.h + Math.ceil(ad / 60) + hoursOf(A, B), 0, go, 0]); for (const j in go) if (!((r.l[j] -= go[j]) > 0)) delete r.l[j]; if (!Object.keys(r.l).length) delete r.l; note(s, 'under', g.id, { from: A.m, to: B.m, load: Math.round(load) }); k++;
  }
  return k;
}
function sell(s, c, q) { // de l'autre côté, personne ne reconnaît la marque sur les sacs
  const T = (townNear(q.x, q.y, null) || {}).T, w = T && townOf(s, T.id); if (!w) return 0; let got = 0;
  for (const k in c[LOAD]) { const p = Math.max(0.5, goodPrice(s, T.id, +k) * UNDERWAY.sale), n = Math.min(c[LOAD][k], Math.floor(Math.max(0, w.c) / p)); if (n <= 0) continue; w.g[+k] = r1(w.g[+k] + n); w.c = r1(w.c - n * p); got += n * p; c[LOAD][k] -= n; if (!(c[LOAD][k] > 0)) delete c[LOAD][k]; }
  c[COIN] = Math.floor(c[COIN] + got); if (got >= 1) { note(s, 'smuggle', c[GID], { town: T.id, coins: Math.floor(got) }, 1); znOf.tell(s, 'under', q.z, { on: 1, town: T.id, coins: Math.floor(got), m: q.m }); } return got;
}
function arrive(s, Z, R, t) {
  const L = mouthsOf(s), Q = Z.a.uq; for (let j = Q.length - 1; j >= 0; j--) {
    const c = Q[j], i = c[WHO], e = s.ext[i], n = getNpc(s, i, N), r = R[c[GID]];
    if (!e || !e.ugq || !(n.bitFlags & FL.ALIVE) || n.bitFlags & FL.PRISON) { const inv = {}; for (const k in c[LOAD]) if (c[LOAD][k] >= 1) inv[stepCarts.items[k]] = Math.floor(c[LOAD][k]); if (c[COIN]) inv.copper = c[COIN]; if (n.gridX || n.gridY) dropAt(s, n.gridX, n.gridY, inv, { title: 'Butin de contrebande' }); if (e) delete e.ugq; Q.splice(j, 1); continue; } // le porteur est mort ou pris : le butin est là où il est tombé
    if (t.h < c[AT]) continue; const to = L[c[TO]];
    if (ugState(Z, c[TO]) <= 0) { const o = pairOf(s, Z, c[FROM]); if (o && o.m !== c[TO]) { c[TO] = o.m; c[AT] = t.h + hoursOf(to, o); } else if (ugState(Z, c[FROM]) > 0) { [c[FROM], c[TO]] = [c[TO], c[FROM]]; c[AT] = t.h + hoursOf(to, L[c[TO]]); c[BACK] = 1; } else c[AT] = t.h + 6; continue; } // bouchée : on revient sur ses pas ; des deux côtés : on attend dessous
    if (!at(s, i, to)) { c[AT] = t.h + 1; continue; }
    if (!c[BACK]) { sell(s, c, to); [c[FROM], c[TO]] = [c[TO], c[FROM]]; c[BACK] = 1; c[AT] = t.h + 4 + hoursOf(L[c[FROM]], L[c[TO]]); continue; }
    if (r) { r.c = (r.c | 0) + c[COIN]; if (Object.keys(c[LOAD]).length) { const l = r.l || (r.l = {}); for (const k in c[LOAD]) l[k] = (l[k] | 0) + c[LOAD][k]; } } delete e.ugq; const h = e.den || e.home; if (h) at(s, i, { x: h[0], y: h[1] }); Q.splice(j, 1);
  }
}
function people(s, Z, I, R, t) { // une bande que la faim tient depuis deux jours passe de l'autre côté : là-bas, d'autres routes
  if (t.d % UNDERWAY.every) return 0; const L = mouthsOf(s);
  for (const g of I.G.values()) {
    const r = R[g.id]; if (!r || r.k !== 'band' || g.near || r.lay > t.d || (r.h | 0) < 2 || Z.a.uq.some((c) => c[GID] === g.id)) continue; const A = L.find((q) => ugState(Z, q.m) > 0 && Math.hypot(q.x - g.x, q.y - g.y) < UNDERWAY.near), B = A && pairOf(s, Z, A.m); if (!B) continue;
    const h = hash2D(g.id, t.d, s.seed ^ 0x0e5) >>> 0; for (let k = 0; k < 36; k++) { const a = (h % 628) / 100 + k * 0.52, D = 30 + (k / 12 | 0) * 7, x = Math.round(B.x + Math.cos(a) * D), y = Math.round(B.y + Math.sin(a) * D), c = getCell(s.grid, x, y), T = townNear(x, y, null); if ((c & 15) === 4 || !checkClearance(s.grid, x, y, 2) || (T && T.d < 12) || !relocate(s, g.ids, x, y, true)) continue;
      setState(s, g.id, 'roam'); delete r.w; delete r.t; r.h = 0; g.x = x; g.y = y; note(s, 'move', g.id, { x, y, why: 'under' }); return 1; }
  }
  return 0;
}
export function shutMouth(s, m, d = 0) { const Z = Zof(s), U = Z.a.ug; while (U.length < 6) U.push(100); U[2 + m] = 0; U[1] = Math.max(U[1] | 0, d); sum(Z); znOf.tell(s, 'under', mouthsOf(s)[m].z, { on: 0, m }); }
function sum(Z) { const U = Z.a.ug; U[0] = Math.min(Math.max(ugState(Z, 0), ugState(Z, 1)), Math.max(ugState(Z, 2), ugState(Z, 3))); if (U[0] > 0) U[1] = 0; }

// Celui du bourg qui mure la cave, payé pour cela : le maçon, sinon le plus pauvre des hommes valides. -1 : personne, on ne mure pas.
function mason(s, id) { let b = -1, bc = 1e9; for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (!e || e.town !== id || e.grp !== undefined || i === s.playerIdx) continue; const n = getNpc(s, i, N), st = n.ageLife & 7; if (!(n.bitFlags & FL.ALIVE) || !(n.bitFlags & FL.CIVIL) || n.bitFlags & (FL.HOSTILE | FL.PRISON | FL.BEAST) || st < 3 || st > 4) continue; const c = n.copper - (e.job === 'mason' ? 1e6 : 0); if (c < bc) { bc = c; b = i; } } return b; }

export function stepUnder(s, Z, beat, t) {
  if (!s.w.cz || beat === BEAT.MIN) return 0; const R = registry(s).g, I = groupsOf(s), U = Z.a.ug;
  if (beat === BEAT.HOUR) { arrive(s, Z, R, t); return t.hour === UNDERWAY.from ? depart(s, Z, I, R, t) : 0; }
  for (const q of mouthsOf(s)) {
    const H = holderOf(s, q.m), st = ugState(Z, q.m); if (st > 0 && st < 100) U[2 + q.m] = Math.min(100, st + UNDERWAY.dig); // le passage rouvert s'élargit
    if (st <= 0 && H && H.n > 1 && (t.d >= (U[1] | 0) || (hash2D(q.m, t.d, s.seed ^ 0xd16) >>> 0) % 7 === 0)) { U[2 + q.m] = UNDERWAY.dig; znOf.tell(s, 'under', q.z, { on: 1, m: q.m }); } // ses gardiens la déblaient, en une semaine à peu près
    if (st > 0 && H && R[H.id].k === 'gang' && q.m === 0 && tally.of(s, R[H.id]) >= 5) { const T = SETTLEMENTS[R[H.id].t[1]], w = townOf(s, T.id); if (w && w.c > 150 && w.g[6] >= 4 && (hash2D(t.d, 9, s.seed) >>> 0) % 4 === 0) { const i = mason(s, T.id); if (i >= 0) { w.g[6] -= 4; w.c -= UNDERWAY.mason; setNpc(s, i, { copper: getNpc(s, i, N).copper + UNDERWAY.mason }); shutMouth(s, q.m, t.d + UNDERWAY.wall); } } } // le bourg volé de trop fait murer la cave
  }
  sum(Z); sentry(s, Z); return people(s, Z, I, R, t);
}
// Le bourg où ressort un vampire dont la crypte (x, y) est près d'une bouche ouverte des ruines ; null sinon.
function deadWay(s, x, y) { const Z = Zof(s), A = Z && mouthsOf(s).find((q) => q.z === 4 && ugState(Z, q.m) > 0 && Math.hypot(q.x - x, q.y - y) < UNDERWAY.crypt), B = A && pairOf(s, Z, A.m), t = B && townNear(B.x, B.y, null); return t && t.T && t.T.zone === B.z ? t.T : null; }
stepUnder.install = (s, Z) => { stepBlood.way = deadWay; if (!Z.a.uq) Z.a.uq = []; while (Z.a.ug.length < 6) Z.a.ug.push(100); };

// --- Le héros à la bouche ---
export function findUnder(s, p) {
  const Z = Zof(s); if (!Z || p.gridX < -1024 || p.gridX > 1024 || roomAt(p.gridX, p.gridY)) return null; const q = mouthsOf(s).find((o) => cheb(o.x, o.y, p.gridX, p.gridY) <= 1); if (!q) return null; const menu = underMenu(s, s.playerIdx, q), W = sewerWords(q);
  return { kind: 'env', sub: 'under', id: 'ug' + q.m, name: q.name, x: q.x, y: q.y, m: q.m, sew: q.sew, dist: cheb(q.x, q.y, p.gridX, p.gridY), label: (menu.length > 1 ? `${W.label}${guardAt(s, q) >= 0 ? `, ${UNDERWAY.toll} c` : ''}` : menu[0].label) + (menu.length > 1 ? ' …' : ''), menu, tier: PRIO.door }; // court : il tient sur le bouton ; la durée et le péage en toutes lettres sont au menu
}
export function underMenu(s, idx, q) { const Z = Zof(s), W = sewerWords(q), open = ugState(Z, q.m) > 0, g = guardAt(s, q), B = open && pairOf(s, Z, q.m); return open ? [{ k: 'ug_in', label: `${W.in}${g >= 0 ? `, ${UNDERWAY.toll} cuivres de péage` : ''}` }, { k: 'ug_go', label: `${W.go}${B ? ` : ${hoursOf(q, B)} heures dans le noir` : ''}${g >= 0 ? `, ${UNDERWAY.toll} cuivres de péage` : ''}` }, { k: 'ug_shut', label: W.shut }] : [{ k: 'ug_dig', label: W.dig }]; }
const light = (s, e) => (e.lit > s.tick ? '' : (e.inv.torch | 0) > 0 ? 'torch' : (e.inv.lantern | 0) > 0 ? 'lantern' : 'none');
const mouthAt = (s, it) => mouthsOf(s)[it.m ?? mouthsOf(s).findIndex((m) => cheb(m.x, m.y, it.x, it.y) <= 1)];
const held = (s, n) => (n.bitFlags & FL.PRISON || s.arrest ? 'On te tient. Réponds d\'abord.' : findStair.busy && findStair.busy(s) ? 'Pose d\'abord ce que tu portes.' : n.fatigue > 235 ? 'Tu ne tiens plus debout.' : '');
export function underAct(s, idx, it, o) {
  if (o !== 'ug_go' && o !== 'ug_in' && o !== 'ug_shut' && o !== 'ug_dig') return null; const Z = Zof(s), q = Z && mouthAt(s, it), e = s.ext[idx], n = getNpc(s, idx, P), no = (text) => ({ ok: false, text }), stop = o === 'ug_go' ? underAct.no(s, idx, it) : o === 'ug_in' ? (q ? '' : 'Il n\'y a pas de passage ici.') : q ? held(s, n) : 'Il n\'y a pas de passage ici.';
  if (stop) return no(stop); if (o === 'ug_in') return underAct.walk ? underAct.walk(s, idx, { ...q, id: 'm' + q.m }) : no(''); const inv = e.inv || (e.inv = {}), W = sewerWords(q);
  if (o === 'ug_shut') { if ((inv.stone | 0) < UNDERWAY.stone) return no(`Il te faut ${UNDERWAY.stone} pierres pour boucher ce trou.`); if (guardAt(s, q) >= 0) return no('On la garde : on ne te laissera pas faire.'); inv.stone -= UNDERWAY.stone; if (!inv.stone) delete inv.stone; setNpc(s, idx, { fatigue: Math.min(255, n.fatigue + UNDERWAY.tire * 2) }); emitSound(s, q.x, q.y, 9, 'work', idx); shutMouth(s, q.m, s.day + UNDERWAY.wall); const T = (townNear(q.x, q.y, null) || {}).T; if (T && T.zone === q.z && witnesses(s, q.x, q.y, idx).length) addRepute(s, T.id, 4, 0); return { ok: true, clip: 'loot_chest', text: W.done }; }
  if (o === 'ug_dig') { setNpc(s, idx, { fatigue: Math.min(255, n.fatigue + UNDERWAY.tire) }); emitSound(s, q.x, q.y, 9, 'work', idx); const D = transientOf(s), k = (D.ugd = D.ugd || {}); k[q.m] = (k[q.m] | 0) + UNDERWAY.clear; if (k[q.m] < 100) return { ok: true, text: `Tu dégages des pierres (${k[q.m]} %).`, clip: 'loot_chest' }; delete k[q.m]; Z.a.ug[2 + q.m] = 100; sum(Z); znOf.tell(s, 'under', q.z, { on: 1, m: q.m }); return { ok: true, text: W.open, clip: 'loot_chest' }; }
  const B = pairOf(s, Z, q.m), fee = underAct.toll.pay(s, idx, q);
  if (light(s, e) === 'torch') { inv.torch -= 1; if (!inv.torch) delete inv.torch; } const mates = []; for (let i = 0; i < s.npcCount; i++) { const f = s.ext[i]; if (i !== idx && f && (f.follow || f.tamed) && f.kind !== 'horse' && f.kind !== 'cow' && !/^(hold|goto)$/.test(f.order || '')) { const m = getNpc(s, i, N); if (m.bitFlags & FL.ALIVE && cheb(m.gridX, m.gridY, q.x, q.y) <= 12) mates.push(i); } }
  const h = hoursOf(q, B), out = B.sew ? [B.x + Math.round(Math.sin(B.rot)), B.y + Math.round(Math.cos(B.rot))] : [B.x, B.y], go = (i) => { const c = landing(s, i, out[0], out[1]); setNpc(s, i, { gridX: c[0], gridY: c[1] }); zoneGraph.stamp(s, i); const r = s.rt && s.rt[i]; if (r) { r.path = null; r.act = ''; r.tx = c[0]; r.ty = c[1]; r.stuck = 0; r.halt = null; } return c; }; passTime(s, h * 60, { wake: (st) => (getNpc(st, idx, N).bitFlags & FL.ALIVE ? '' : 'dead') });
  if (!(getNpc(s, idx, N).bitFlags & FL.ALIVE)) return no('Le noir se referme.'); const c = go(idx); for (const i of mates) go(i); if (s.squad) { s.squad.tr = null; s.squad.fk = ''; } const m = getNpc(s, idx, N); setNpc(s, idx, { fatigue: Math.min(255, m.fatigue + UNDERWAY.tire) });
  s.events.push({ t: 'under_go', idx, x: c[0], y: c[1], from: q.m, to: B.m, h, fee, tick: s.tick }); return { ok: true, to: B.m, text: `${h} heures ${W.way}. ${B.sew ? `Tu ressors par les ${B.name[0].toLowerCase()}${B.name.slice(1)}` : `Tu ressors : ${B.name}`}.` };
}
underAct.hours = hoursOf; underAct.walk = null; // descendre à pied par la bouche q (drain_walk.js)
underAct.toll = (s, q) => (q.m !== undefined && guardAt(s, q) >= 0 ? UNDERWAY.toll : 0); // le péage de la bouche q, s'il y a quelqu'un pour le prendre
underAct.toll.pay = (s, idx, q) => { const fee = underAct.toll(s, q), g = fee ? guardAt(s, q) : -1; if (fee) { setNpc(s, idx, { copper: getNpc(s, idx, N).copper - fee }); setNpc(s, g, { copper: getNpc(s, g, N).copper + fee }); } return fee; };
underAct.no = (s, idx, it) => {
  const Z = Zof(s), q = Z && mouthAt(s, it), e = s.ext[idx], n = getNpc(s, idx, P); if (!q) return 'Il n\'y a pas de passage ici.'; const no = held(s, n); if (no) return no;
  if (!(ugState(Z, q.m) > 0 && pairOf(s, Z, q.m))) return 'Bouché : de l\'autre côté non plus, rien ne passe.'; if (s.ext.some((f) => f && f.follow && f.order === 'ride')) return sewerWords(q).low;
  if (light(s, { lit: e.lit, inv: e.inv || {} }) === 'none') return 'Il fait noir là-dessous : il te faut une torche.'; return guardAt(s, q) >= 0 && n.copper < UNDERWAY.toll ? `« ${UNDERWAY.toll} pièces, ou tu restes au jour. »` : '';
};
