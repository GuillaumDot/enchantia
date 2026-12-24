// www/src/zone_threat.js — Mobs → Farm (pur, 0 DOM/Three ; aléa : hachage) : une menace qu'on laisse grandir déborde. La pression d'une zone (Z.n,
// sous-zone Mobs, 0 à 100) monte chaque jour de ce que pèsent ses foyers actifs, et retombe quand ils sont affaiblis ou vidés. Passé un seuil,
// un vrai groupe sort de son foyer et tombe sur le lieu de travail le plus proche : champ, camp de bûcherons, cabanes, mine. L'issue suit les
// forces en présence (ouvriers, soldats du roi tout près) : un ouvrier dépouillé, blessé ou tué, la réserve du lieu emportée au trésor du
// foyer ; ou l'un des assaillants reste sur place. Plus haut encore, le groupe s'installe sur le lieu (une forteresse y détache la moitié des
// siens) : plus rien n'en sort tant qu'on ne l'en chasse pas ; et chaque jour qu'on laisse passer étend son terrain de chasse.
// En zone 1 (départ), on vole, on ne tue pas, on n'occupe jamais. Rien ne se joue sous les yeux du héros.
//   stepThreat.day(s, Z, t, I)   stepThreat(s, Z, t, I) chaque heure   pressOf(s, z)   routOf(s, gid, t) le groupe lâche le lieu qu'il tient
import { getNpc, setNpc, hash2D } from './state.js';
import { recOf, groupsOf, registry } from './causes.js';
import { slay, relocate, inView } from './cause_acts.js';
import { armyAt } from './army.js';
import { townOf } from './economy.js';
import { mineState, MN, goodOf } from './mine.js';
import { MINES } from './settle_coron.js';
import { SUB } from './zone_canon.js';
import { zoneGraph } from './zone_graph.js';
import { FI, NI, FOYER, znOf } from './zone_state.js';
import { loopOf, homeOf, lose, forceOf, r1, LEDGER } from './zone_ledger.js';
import { raider, putHoard } from './foyer_loot.js';
import { holderOf, stepFoyers } from './foyer.js';
import { farmPlaces, handsAt } from './farm_haul.js';
import { lawOf } from './zone_law.js';
import { mayCross } from './zone_border.js';
import { wetFor } from './wild_water.js';

const N = {}, HUNT = { band: 1, hold: 1, pack: 1, bear: 1 };
// Par zone : ce qu'un foyer actif ajoute par jour, seuil des attaques, jours entre deux, part d'attaques mortelles, seuil d'occupation.
export const THREAT = Object.freeze({ grow: [0.8, 1.2, 1.5, 1.8, 2.2], hit: [45, 30, 28, 25, 22], every: [6, 4, 4, 3, 3], kill: [0, 0.3, 0.35, 0.45, 0.55], hold: [1000, 60, 58, 55, 50],
  calm: 4, tired: 3, reach: 90, spread: 15, far: 600, abroad: 40, garrison: 25, hours: [9, 16], fear: 36, bag: 8, crew: Object.freeze({ band: 3, pack: 3, hold: 4, bear: 1 }), soldier: 70, stand: 2.3, hand: 0.4, stay: 10, rent: 12 }); // calm, tired : ce qu'un foyer vidé, affaibli retire par jour ; bag : ce qu'un assaillant emporte ; stay : heures d'une descente sous les yeux du héros ; rent : ce que coûte au bourg un jour de lieu occupé ; reach, spread, far : cases où ils chassent, de plus par jour passé au-dessus du seuil d'occupation, au plus ; abroad : cases de plus pour un lieu d'un autre pays ; crew : têtes pour tenir un lieu ; stand : on ne s'installe pas où les soldats du roi pèsent, ainsi comptés, autant que soi
const roll = (s, a, b, k) => ((hash2D(a, b, s.seed ^ k) >>> 0) % 1000) / 1000;
const node = (Z, z) => Z.n[zoneGraph.node(z, SUB.MOBS)];
export const pressOf = (s, z) => { const Z = s.w && s.w.zn; return Z ? node(Z, z)[NI.PRESS] : 0; };

stepThreat.day = (s, Z, t, I) => { // la pression du jour, et ce que la zone a perdu
  const add = [0, 0, 0, 0, 0];
  Z.f.forEach((F, i) => { const z = F[FI.Z] - 1, H = holderOf(s, i, I); add[z] += F[FI.ST] === FOYER.LIVE ? THREAT.grow[z] * lawOf.at(s, z + 1).press * (H.g ? Math.min(1.5, 0.5 + H.n / 6) : 0.3) : F[FI.ST] === FOYER.WEAK ? -THREAT.tired : F[FI.ST] === FOYER.GONE ? (t.d < F[FI.DUE] ? -THREAT.calm : -0.2) : 0; }); // un lieu qu'on vient de vider soulage ; un lieu vide depuis longtemps ne compte presque plus
  for (let z = 1; z <= 5; z++) { const q = node(Z, z), f = Z.n[zoneGraph.node(z, SUB.FARM)]; q[NI.PRESS] = Math.round(Math.max(0, Math.min(100, q[NI.PRESS] + add[z - 1])) * 10) / 10; f[NI.LOSS] = r1(f[NI.LOSS] * LEDGER.fade); q[NI.DUE] = q[NI.PRESS] >= THREAT.hold[z - 1] ? q[NI.DUE] || t.d : 0; } // DUE du pôle des bêtes : le jour où la menace a passé le seuil
  for (const key in loopOf(s).o) { const p = farmPlaces().find((q) => q.key === key); if (p) lose(s, p.town, THREAT.rent, loopOf(s).o[key][0]); if (p && p.mine) { const S = mineState(s, MINES.find((m) => m.key === p.mine)); S[MN.shut] = Math.max(S[MN.shut], t.d + 1); } } // on n'y descend plus
};

const strayed = (key, g) => { const p = farmPlaces().find((q) => q.key === key); return !p || (!g.near && Math.hypot(p.x - g.x, p.y - g.y) > 30); }; // partis ailleurs d'eux-mêmes : le lieu est libre
const lent = (s, id) => { const r = homeOf(s, id) < 0 && recOf(s, id); return r && r.o && r.o[0] === 'split' ? r.o[1] : -1; }; // la forteresse qui a détaché cette troupe
export function stepThreat(s, Z, t, I) {
  const Q = loopOf(s); let k = 0;
  for (const [key, o] of Object.entries(Q.o)) { const g = I.G.get(o[0]), up = lent(s, o[0]), i = homeOf(s, up < 0 ? o[0] : up); if (!g || strayed(key, g) || (i < 0 ? up < 0 : Z.f[i][FI.ST] !== FOYER.LIVE)) { free(s, key, o, g, i, t, up); k++; } } // une troupe dont la forteresse est tombée n'a plus que ce lieu : elle s'y tient
  for (const id in Q.v || {}) { const g = I.G.get(+id), i = homeOf(s, +id); if (g && i >= 0 && t.h < Q.v[id][1] && Z.f[i][FI.ST] === FOYER.LIVE) continue; if (g && i >= 0) sendHome(s, g, Z.f[i]); delete Q.v[id]; if (!Object.keys(Q.v).length) delete Q.v; }
  if (t.hour < THREAT.hours[0] || t.hour >= THREAT.hours[1]) return k;
  for (let z = 1; z <= 5; z++) {
    if (node(Z, z)[NI.PRESS] < THREAT.hit[z - 1] || t.hour !== THREAT.hours[0] + (hash2D(z, t.d, s.seed ^ 0x7a1) >>> 0) % (THREAT.hours[1] - THREAT.hours[0]) || (t.d + z) % THREAT.every[z - 1]) continue;
    if (sortie(s, Z, z, t, I)) k++;
  }
  return k;
}

// Un groupe de la zone z sort de son foyer, tour à tour ; celui qui n'a aucun lieu de travail à sa portée laisse la place au suivant.
function sortie(s, Z, z, t, I) {
  const Q = loopOf(s), L = [];
  Z.f.forEach((F, i) => { if (F[FI.Z] !== z || F[FI.ST] !== FOYER.LIVE) return; const { g, r } = holderOf(s, i, I); if (g && r && HUNT[r.k] && g.ad >= 1 && !g.near && !(r.lay > t.d) && !Object.values(Q.o).some((o) => o[0] === g.id || o[1] === i)) L.push([i, g, r]); });
  const near = (q) => inView(s, q.x, q.y, 10), since = node(Z, z)[NI.DUE], reach = since ? Math.min(THREAT.far, THREAT.reach + (t.d - since) * THREAT.spread) : THREAT.reach, h = hash2D(t.d, z, s.seed ^ 0x51e) >>> 0;
  for (let m = 0; m < L.length; m++) {
    const [i, g, r] = L[(h + m) % L.length], bold = t.live && z > 1 && r.k === 'band' && !(Q.v && Q.v[g.id]); let p = null, bd = reach;
    for (const q of farmPlaces()) { const d = Math.hypot(q.x - g.x, q.y - g.y) + (q.z === z ? 0 : THREAT.abroad); if (d < bd && !Q.o[q.key] && !(near(q) && !(bold && q.z > 1)) && !(Q.w[q.key] > t.h) && (q.z === z || mayCross(s, g.id, g.x, g.y, q.x, q.y))) { bd = d; p = q; } } // un passage tenu les arrête (zone_border.js)
    if (p) return near(p) ? come(s, p, i, g, t) : raid(s, Z, p, i, g, r, t);
  }
  return false;
}
// Le héros est là : rien ne se tire au sort. La bande se poste au bord de sa vue et descend sur le lieu à pied (npc_routine : ext.work) ; ce qui
// suit se joue sur la grille, coup par coup. Q.v[groupe] = [lieu, heure où ils rentrent].
function come(s, p, i, g, t) {
  const Q = loopOf(s), dx = g.x - p.x, dy = g.y - p.y, D = Math.max(1, Math.hypot(dx, dy)); let k = 0; while (k < D && inView(s, p.x + dx * k / D, p.y + dy * k / D, 7)) k += 2; // 7 : chacun se place à 6 cases au plus du point visé
  if (k < D && !relocate(s, g.ids, Math.round(p.x + dx * k / D), Math.round(p.y + dy * k / D), true)) return false; for (const j of g.ids) s.ext[j].work = [p.x, p.y];
  (Q.v || (Q.v = {}))[g.id] = [p.key, t.h + THREAT.stay]; znOf.tell(s, 'raid', p.z, { i, key: p.key, town: p.town, grp: g.id, x: p.x, y: p.y, won: 0, who: -1, dead: 0, live: 1 }); return true;
}
function sendHome(s, g, F) { // ils rentrent au foyer : portés hors de la vue, à pied sinon
  const r = recOf(s, g.id), at = [F[FI.X], F[FI.Y]]; if (!g.near && !inView(s, at[0], at[1])) relocate(s, g.ids, at[0], at[1], raider(r));
  for (const j of g.ids) { const e = s.ext[j]; if (!e) continue; e.den = at; if (raider(r)) { e.hearth = at; if (r.w) e.work = r.w; } if (Math.hypot(e.home ? e.home[0] - at[0] : 99, e.home ? e.home[1] - at[1] : 99) > 6) e.home = at; }
}

function raid(s, Z, p, i, g, r, t) {
  const Q = loopOf(s), z = p.z, hands = handsAt(s, p).filter((j) => { const n = getNpc(s, j, N); return !inView(s, n.gridX, n.gridY); }).slice(0, 6), A = forceOf(s, g.ids);
  const D = forceOf(s, hands) * THREAT.hand + armyAt(s, p.x, p.y, THREAT.garrison) * THREAT.soldier, won = roll(s, g.id, t.h, 0x3c1) < A / Math.max(1, A + D), ev = { i, key: p.key, town: p.town, grp: g.id, x: p.x, y: p.y, won: won ? 1 : 0, who: -1, dead: 0 };
  Q.w[p.key] = t.h + THREAT.fear; // on n'ose plus y aller de deux jours
  if (!won) { const d = g.ids.find((j) => j !== g.lead); if (g.ad > 1 && d !== undefined && A < D * 2 && slay(s, d, 'farmer', -1, false)) { ev.who = d; ev.dead = 1; } znOf.tell(s, 'raid', z, ev); return true; }
  const v = hands.length ? hands[(hash2D(t.h, g.id, s.seed) >>> 0) % hands.length] : -1; let cost = 0;
  if (v >= 0) {
    const n = getNpc(s, v, N), coins = Math.floor(n.copper * 0.7); setNpc(s, v, { copper: n.copper - coins }); putHoard(s, i, { c: coins }); cost += coins; ev.who = v;
    if (roll(s, v, t.h, 0x91) < THREAT.kill[z - 1] && slay(s, v, raider(r) ? 'band' : 'wild', g.id, false)) { ev.dead = 1; cost += LEDGER.worker; for (const j of raider(r) ? [] : g.ids) setNpc(s, j, { hunger: Math.max(0, getNpc(s, j, N).hunger - 90) }); }
    else setNpc(s, v, { hp: Math.max(10, Math.round(getNpc(s, v, N).hp * 0.6)) });
  }
  if (raider(r)) cost += plunder(s, p, i, g.ids.length * THREAT.bag);
  lose(s, p.town, Math.max(4, cost), g.id); const X = Q.f[i]; if (X && raider(r)) X.from = p.town;
  const f = Z.n[zoneGraph.node(z, SUB.FARM)]; f[NI.LOSS] = r1(f[NI.LOSS] + cost);
  znOf.tell(s, 'raid', z, ev);
  const src = Z.f[i][FI.Z]; // la pression est celle du pays d'où ils viennent ; la zone 1, elle, n'est jamais occupée
  if (z > 1 && node(Z, src)[NI.PRESS] >= THREAT.hold[src - 1] && g.n >= THREAT.crew[r.k] && armyAt(s, p.x, p.y, THREAT.garrison) * THREAT.soldier * THREAT.stand < A) { const id = settleAt(s, p, i, g, r); if (id >= 0) { Q.o[p.key] = [id, i, t.h]; f[NI.DUE] = t.d; znOf.tell(s, 'occupied', z, { ...ev, grp: id, on: 1 }); } }
  return true;
}
// Le groupe s'installe au lieu p et y passe ses journées ; une forteresse ne quitte pas ses murs, elle y envoie une troupe (foyer.js : swarm). Rend qui le tient.
function settleAt(s, p, i, g, r) {
  if (!raider(r)) { const at = lairBy(s, g.sp, p); return at && relocate(s, g.ids, at[0], at[1]) ? g.id : -1; }
  if (r.k !== 'hold') { if (!relocate(s, g.ids, p.x, p.y, true)) return -1; for (const j of g.ids) s.ext[j].work = [p.x, p.y]; return g.id; }
  const at = []; at[FI.X] = p.x; at[FI.Y] = p.y; const id = stepFoyers.swarm(s, g, r, at); if (id < 0) return id;
  const R = recOf(s, id), X = loopOf(s).f[i]; R.w = [p.x, p.y]; let k = 0; for (const e of s.ext) if (e && e.grp === id) { e.work = R.w; k++; } if (X) X.n = Math.max(1, X.n - k); return id; // partis, pas tombés : le foyer n'en est pas affaibli
}
// Ce que la bande emporte du lieu : sa vraie réserve (tas de la mine, bois coupé, gerbes, blé sur pied), au trésor du foyer. Rend sa valeur.
function plunder(s, p, i, bag) {
  const o = { f: 0, l: {} }; let room = bag, v = 0; const take = (k, have) => { const q = Math.floor(Math.min(room, have)); if (q > 0) { room -= q; if (k < 4) { o.f += q; v += q * 2; } else { o.l[k] = (o.l[k] | 0) + q; v += q * 2; } } return Math.max(0, q); };
  if (p.kind === 'site') { const H = loopOf(s).h[p.key] || {}; for (const k in H) H[k] = r1(H[k] - take(+k, H[k])); }
  else if (p.kind === 'mine') { const m = MINES.find((q) => q.key === p.mine), S = mineState(s, m); S[MN.food] = r1(S[MN.food] - take(1, S[MN.food])); S[MN.heap] = r1(S[MN.heap] - take(goodOf(m), S[MN.heap])); }
  else { const T = townOf(s, p.town), H = loopOf(s).h['f' + p.town]; if (H && H[0]) H[0] = r1(H[0] - take(0, H[0])); const grown = T.f[p.i] || 0; if (grown > 50) { const q = take(0, grown * 0.3); T.f[p.i] = r1(Math.max(0, grown - q / 0.7)); } else T.f[p.i] = r1(grown * 0.7); } // blé coupé vert ou piétiné
  putHoard(s, i, o); return v;
}

function lairBy(s, sp, p) { // les bêtes gîtent au lieu même ou tout près, là où elles ont à boire ; sans eau, elles n'y restent pas (wild_home.js)
  for (const d of [0, 10, 18, 25]) for (let k = 0; k < (d ? 8 : 1); k++) { const x = Math.round(p.x + Math.cos(k * Math.PI / 4) * d), y = Math.round(p.y + Math.sin(k * Math.PI / 4) * d); if (wetFor(s, sp, x, y) && !(d && s.blocked && s.blocked(x, y))) return [x, y]; }
  return null;
}
function rejoin(s, g, up) { // la troupe détachée rentre à la forteresse, avec ce qu'elle a
  const R = registry(s).g, a = R[g.id], b = R[up], L = groupsOf(s).G.get(up); if (!a || !b || !L) return g;
  for (const j of g.ids) Object.assign(s.ext[j], { grp: up, lead: L.lead }); b.c = (b.c | 0) + (a.c | 0); b.f = r1((b.f || 0) + (a.f || 0)); for (const k in a.l || {}) (b.l || (b.l = {}))[k] = (b.l[k] | 0) + a.l[k]; delete R[g.id]; s.czi = null; return { ...g, id: up };
}
function free(s, key, o, g, i, t, up = -1) { // chassé, affaibli ou parti : le lieu respire, ce qui reste du groupe rentre
  const Q = loopOf(s), p = farmPlaces().find((q) => q.key === key), F = i >= 0 ? s.w.zn.f[i] : null; delete Q.o[key]; Q.w[key] = t.h + 12;
  if (g && F) sendHome(s, up < 0 ? g : rejoin(s, g, up), F);
  if (p) znOf.tell(s, 'occupied', p.z, { i, key, town: p.town, grp: o[0], x: p.x, y: p.y, on: 0 });
}
export function routOf(s, gid, t) { const Q = loopOf(s), I = groupsOf(s, true); for (const [key, o] of Object.entries(Q.o)) if (o[0] === gid) { const up = lent(s, gid); free(s, key, o, I.G.get(gid), homeOf(s, up < 0 ? gid : up), t, up); } }
