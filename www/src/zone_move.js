// www/src/zone_move.js — Ce qui bouge dans une zone selon son état, chaque jour (pur, aléa = graine). De vrais êtres et de vrais biens, jamais un nombre
// tiré du ciel : la bande ou la meute qui quitte un pays pacifié s'installe dans la zone voisine avec toutes ses têtes ; le grain que les brigands
// prélèvent est retiré de la moisson et entre dans leur garde-manger ; le grain gâté est perdu ; la famille qui s'en va change de bourg.
//   stepZoneMoves(s, G, F, d)   une fois par jour (zone_mood.js) ; G : le graphe, F : zoneFacts, d : le jour joué
//   stepZoneMoves.crop(s, id, q) -> ce qui rentre au grenier d'une moisson de q (economy.stepEconomyDay.crop) ; .migrate(s, G, z) -> [gid, têtes] ou null
//   installZoneMoves(s)         pose les crochets de l'économie et des attelages (sans effet la deuxième fois)
// Événements { t: 'zone', k, z, … } : migrate { to, g, kind, n, x, y, p passage } ; repel { to, g, kind, n, p } (un poste l'a arrêté) ; levy { town, g, n } ;
//   blight { idx } (une bête morte de maladie) ; et 'exodus' { idx, from, town }, comme livelihood.js.
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { townOf, stepEconomyDay } from './economy.js';
import { stepCarts } from './caravan.js';
import { groupsOf, recOf, setState, note } from './causes.js';
import { roadNear, bestRange, beside, densOf } from './habitat.js';
import { relocate, slay, inView } from './cause_acts.js';
import { catchIll } from './body.js';
import { foulWell } from './wells.js';
import { armyAt } from './army.js';
import { OUTLAW } from './outlaws.js';
import { ZSTATE, SUB } from './zone_canon.js';
import { foyersOf, zoneState, znOf, ZI, FOYER } from './zone_state.js';
import { subZoneAt } from './zone_graph.js';
import { lawOf } from './zone_law.js';
import { mayCross, passesOf } from './zone_border.js';
import { walkOf } from './zone_walk.js';

const FL = MATH_CAPS.FLAGS, N = {}, FOOD = [0, 1, 2, 3, 11], r1 = (v) => Math.round(v * 10) / 10, LEAVE = { band: 0, pack: 1, ghoul: 2, bear: 3, lynx: 4 }; // qui part d'un pays pacifié, les plus dangereux d'abord
export const MOVE = Object.freeze({ take: 90, garrison: 2, carts: 4, folk: 8, herd: 4, game: 16 }); // portée d'un prélèvement ; soldats du roi qui l'empêchent ; attelages de plus sur l'île ; habitants sous lesquels un bourg ne perd plus personne ; harde trop petite pour la maladie ; bêtes sous lesquelles elle ne court plus (un pays malade se dépeuple, il ne se vide pas)
const roll = (s, a, b, m) => (hash2D(a, b, s.seed ^ 0x2057) >>> 0) % Math.max(1, m), seedOf = (s) => (s.grid ? s.grid.seed : s.seed) >>> 0;
const zoneAt = (s, x, y) => { const c = subZoneAt.both(seedOf(s), Math.round(x), Math.round(y)); return c >= 0x8000 ? 0 : c & 255; };

export function installZoneMoves() { stepEconomyDay.crop = crop; stepCarts.way = (s, T, U) => lawOf.at(s, U.zone).way; stepCarts.more = (s) => { let k = 0; for (let z = 1; z <= 5; z++) k += lawOf.at(s, z).carts; return Math.min(MOVE.carts, k); }; }

// La moisson du bourg id : la maladie en gâte une part (Corrompu), les bandes du pays prennent la leur (Occupé) : vers leur garde-manger d'abord, le reste au butin qu'elles revendent.
function crop(s, id, q) {
  const T = SETTLEMENTS[id], L = lawOf.at(s, T.zone), left = r1(q * L.crop); if (!L.tithe || inView(s, T.x, T.y, 10) || armyAt(s, T.x, T.y, (T.r | 0) + 8) >= MOVE.garrison) return left; // deux soldats du roi : on ne vient pas se servir
  const R = s.w.cz ? s.w.cz.g : {}; let b = null, bd = 1e9;
  for (const g of groupsOf(s).G.values()) { const r = R[g.id]; if (!r || (r.k !== 'band' && r.k !== 'hold') || !g.ad) continue; const d = Math.hypot(g.x - T.x, g.y - T.y); if ((d <= MOVE.take || zoneAt(s, g.x, g.y) === T.zone) && d < bd) { bd = d; b = g; } }
  if (!b) return left; // personne pour le prendre : rien ne se perd
  const r = R[b.id], part = Math.floor(left * L.tithe), eat = Math.max(0, Math.min(part, Math.ceil(b.n * OUTLAW.larder - (r.f || 0)))); r.f = r1((r.f || 0) + eat);
  if (part > eat) { r.l = r.l || {}; r.l[0] = (r.l[0] | 0) + part - eat; }
  note(s, 'racket', b.id, { town: id, food: part, coins: 0 }, 0.5); znOf.tell(s, 'levy', T.zone, { town: id, g: b.id, n: part });
  return r1(left - part);
}

function spotIn(s, G, I, R, g, r, z) { // un gîte libre dans la zone z : près d'un foyer désert d'abord (foyer.js le lui donnera), sinon d'un foyer du pays ; pour une bande, à portée d'une route, au pire celle d'un passage
  const turn = (Q) => { const k = roll(s, g.id, s.day, Q.length); return [...Q.slice(k), ...Q.slice(0, k)]; }, A = foyersOf(s, z), L = [...turn(A.filter((f) => f.st === FOYER.GONE)), ...turn([...A.filter((f) => f.st !== FOYER.GONE), G.zones[z - 1].poles[SUB.MOBS - 1]]), ...(g.hum ? turn(passesOf().filter((p) => p.road >= 0 && (p.a === z || p.b === z))) : [])], dens = densOf(I, R, Object.keys(R).length ? ['band', 'hold', 'pack', 'bear', 'apex', 'ghoul', 'lynx'] : [], g.id);
  const ok = (c) => c && zoneAt(s, c.x, c.y) === z && !inView(s, c.x, c.y, 8), fit = (x, y) => ok({ x, y });
  for (const a of L) {
    if (g.hum) { const w = roadNear(a.x, a.y); if (w.r < 0 || w.d > 110) continue; const c = beside(s, w.x, w.y, [14, 20, 28], dens, 20, fit); if (ok(c)) return { x: c.x, y: c.y, w }; continue; }
    const c = r.k === 'pack' || r.k === 'bear' ? bestRange(s, I, R, g.sp, a.x, a.y, 60, 1, g.id) : null; if (ok(c)) return c;
    const q = beside(s, a.x, a.y, [8, 16, 26, 38], dens, 20, fit); if (ok(q)) return q;
  }
  return null;
}
function migrate(s, G, z) { // un groupe hostile de la zone z passe dans la suivante, au complet
  if (z >= 5) return null; const I = groupsOf(s), R = s.w.cz ? s.w.cz.g : {}, here = (i) => s.dv.getUint8(i * 64 + 8) === z && !(s.dv.getUint8(i * 64 + 9) & 0x80);
  const L = [...I.G.values()].filter((g) => R[g.id] && LEAVE[R[g.id].k] !== undefined && !(R[g.id].lay > s.day) && !g.near && !g.lgd && g.n && g.ids.every((i) => here(i) && !inView(s, s.dv.getInt16(i * 64 + 4, true), s.dv.getInt16(i * 64 + 6, true)))).sort((a, b) => LEAVE[R[a.id].k] - LEAVE[R[b.id].k] || b.n - a.n || a.id - b.id);
  const tried = {}; for (const g of L) { // trois essais par espèce : des bandes sans route où aller ne retiennent pas les meutes
    if ((tried[R[g.id].k] = (tried[R[g.id].k] | 0) + 1) > 3) continue;
    const r = R[g.id], c = spotIn(s, G, I, R, g, r, z + 1); if (!c) continue; const p = mayCross.pass(z, g.x, g.y, s), o = { to: z + 1, g: g.id, kind: r.k, n: g.n, p: p ? p.i : -1 };
    if (!mayCross(s, g.id, g.x, g.y, c.x, c.y)) { znOf.tell(s, 'repel', z, o); return null; } // le poste du passage les a vus venir : ils font demi-tour
    if (!relocate(s, g.ids, c.x, c.y, g.hum)) continue;
    for (const i of g.ids) { const e = s.ext[i]; e.den = [c.x, c.y]; if (!g.hum) e.home = [c.x, c.y]; else { e.hearth = [c.x, c.y]; e.work = [c.w.x, c.w.y]; } } // qui n'a pas trouvé de place suit à pied
    r.p = [c.x, c.y]; if (g.hum) { r.t = ['r', c.w.r]; r.w = [c.w.x, c.w.y]; } else delete r.t; setState(s, g.id, 'roam'); g.x = c.x; g.y = c.y;
    note(s, 'move', g.id, { x: c.x, y: c.y }); znOf.tell(s, 'migrate', z, { ...o, x: c.x, y: c.y }); return [g.id, g.n];
  }
  return null;
}

const bound = (s, i, e) => i === s.playerIdx || !!walkOf(s, i) || e.unit !== undefined || e.follow || e.tamed || e.grp !== undefined || e.site !== undefined || e.cart !== undefined || e.job === 'king' || e.job === 'mayor' || (e.cls | 0) === 0;
function flee(s, q, d) { // un foyer entier quitte la zone q pour le bourg le plus proche d'une zone qui n'est ni corrompue ni tenue par les bandes
  const calm = (z) => { const v = zoneState(s, z); return v === ZSTATE.PEACE || v === ZSTATE.WILD; }, towns = q.towns.filter((id) => SETTLEMENTS[id].r > 0 && townOf(s, id) && townOf(s, id).pop > MOVE.folk); if (!towns.length) return 0;
  const T = SETTLEMENTS[towns[roll(s, d, q.z, towns.length)]]; let D = null, bd = 1e9;
  for (const U of SETTLEMENTS) { if (!(U.r > 0) || !calm(U.zone) || U.zone === q.z || !townOf(s, U.id)) continue; const dd = Math.hypot(U.x - T.x, U.y - T.y); if (dd < bd) { bd = dd; D = U; } } if (!D) return 0;
  const free = (i) => { const e = s.ext[i]; if (!e || e.town !== T.id || bound(s, i, e)) return false; const n = getNpc(s, i, N); return n.faction === 1 && !!(n.bitFlags & FL.ALIVE) && !(n.bitFlags & (FL.HOSTILE | FL.BEAST | FL.PRISON | FL.EMPLOYEE | FL.GHOST)); }, L = [];
  for (let i = 0; i < s.npcCount; i++) if (free(i) && (getNpc(s, i, N).ageLife & 7) >= 3 && !(s.ext[i].spouse != null && !free(s.ext[i].spouse))) L.push(i);
  if (!L.length) return 0; const i = L[roll(s, d, q.z + 7, L.length)], e = s.ext[i], who = [...new Set([i, e.spouse, ...(e.children || [])])].filter((j) => j != null && s.ext[j] && free(j)), p = [Math.round(D.x), Math.round(D.y) + 1]; let k = 0;
  for (const j of who) { const x = s.ext[j], n = getNpc(s, j, N); if (inView(s, n.gridX, n.gridY)) continue; x.nat ??= T.id; x.town = D.id; delete x.house; delete x.w0; x.hearth = p; x.wf = p; x.home = [p[0] + (k % 3) - 1, p[1] + 3]; x.work = [p[0] + (j % 5) - 2, p[1] + 3]; if ((n.ageLife & 7) >= 3) { x.job = 'beggar'; x.j0 = ''; } if (s.rt) s.rt[j] = null; relocateHome(s, j, x.home); s.events.push({ t: 'exodus', idx: j, from: T.id, town: D.id, tick: s.tick }); k++; }
  return k;
}
function relocateHome(s, j, at) { const den = s.ext[j].den; relocate(s, [j], at[0], at[1]); if (den) s.ext[j].den = den; else delete s.ext[j].den; } // sur la place du bourg qui les accueille ; livelihood.js leur rend un métier

function sicken(s, q, d) { // un habitant pris de flux, une bête sauvage morte de maladie (sa carcasse reste), un puits gâté un jour sur deux
  const towns = q.towns.filter((id) => SETTLEMENTS[id].r > 0), T = towns.length ? SETTLEMENTS[towns[roll(s, d, q.z + 11, towns.length)]] : null, R = s.w.cz ? s.w.cz.g : {}; let k = 0;
  if (T) { const L = []; for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (e && e.town === T.id && i !== s.playerIdx && !e.follow) { const n = getNpc(s, i, N); if (n.bitFlags & FL.ALIVE && !(n.bitFlags & (FL.BEAST | FL.HOSTILE)) && !(n.disease & 63)) L.push(i); } } if (L.length > MOVE.folk) { catchIll(s, L[roll(s, d, q.z + 13, L.length)], 2, 2); k++; } if (!roll(s, d, q.z + 17, 2)) foulWell(s, Math.round(T.x), Math.round(T.y)); }
  const H = [...groupsOf(s).G.values()].filter((g) => R[g.id] && R[g.id].k === 'herd' && zoneAt(s, g.x, g.y) === q.z), left = H.reduce((v, g) => v + g.n, 0), H1 = H.filter((g) => g.n >= MOVE.herd && !g.near && !g.lgd), g = H1.length && left > MOVE.game ? H1[roll(s, d, q.z + 19, H1.length)] : null, v = g ? g.ids.find((i) => i !== g.lead) : -1;
  if (v >= 0 && slay(s, v, 'needs', -1, false)) { znOf.tell(s, 'blight', q.z, { idx: v }); s.czi = null; k++; }
  return k;
}

export function stepZoneMoves(s, G, F, d) {
  let k = 0; for (const q of G.zones) {
    const L = lawOf.at(s, q.z), due = (n) => n > 0 && d % n === q.z % n;
    if (L.rot) for (const id of q.towns) { const t = townOf(s, id); if (t) for (const g of FOOD) t.g[g] = r1(t.g[g] * (1 - L.rot)); }
    if (due(L.leave) && migrate(s, G, q.z)) { s.czi = null; k++; }
    if (due(L.sick)) k += sicken(s, q, d); if (due(L.flee)) k += flee(s, q, d);
  }
  return k;
}
Object.assign(stepZoneMoves, { crop, migrate, flee, sicken });
