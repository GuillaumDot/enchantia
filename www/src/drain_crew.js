// www/src/drain_crew.js — Ceux qui se servent des égouts (pur, 0 DOM/Three ; aléa = graine), par les mêmes bouches et les mêmes boyaux que le héros :
//   0 dormeur : sans toit, trop pauvre pour l'auberge ou refusé parce qu'elle est pleine, il descend au soir dans un réduit au sec et remonte à l'aube
//   1 cureur : chaque matin la cité et le bourg paient un homme sans le sou pour curer la rigole        2 ronde : un garde descend voir, le soir
//   3 fuyard : un voleur poursuivi plonge par la bouche la plus proche et attend que ça se calme         4 porteur : la contrebande passe vraiment sous tes pieds
//   7 terré : l'habitant recherché se cache au fond (drain_hide.js)        8 brigand : sa bande se terre sous le bourg (drain_band.js)
//   5 ratier, 6 abrité de la pluie : drain_folk.js, qui pose aussi les bêtes du fond ; la crue (drain_water.js) ferme les réduits et renvoie le cureur
// Loin du héros on les pose où ils en sont (stepDrains, à la minute) ; près de lui, ils marchent (drainStep, crochet npc_routine.lodge).
// État : ext.dn = [genre, bourg, fin (minute absolue), case du fond x, y, d'où il vient x, y]. Porteur : seulement le genre, le reste est dans s.w.zn.a.uq.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { roomAt } from './interiors.js';
import { levelOf, realX } from './fold.js';
import { townWage } from './economy.js';
import { npcRole } from './npc_look.js'; import { tradeOf } from './livelihood.js'; import { stepMind } from './mind.js';
import { stepNpcRoutines, scheduleAct } from './npc_routine.js';
import { wardKind } from './ward.js';
import { reactOf } from './npc_react.js';
import { stoop } from './stance.js';
import { transientOf } from './climate.js';
import { farStep, freeNear, inBubble } from './mind_go.js'; import { mineAt } from './mine_map.js'; import { pass } from './mine_walk.js';
import { inView } from './cause_acts.js';
import { INN, guestsOf } from './inn_stay.js';
import { stepLight } from './light.js';
import { propsOf } from './mine_props.js';
import { chaseThief } from './pilfer_run.js';
import { underAct } from './under_road.js';
import { underX, surfX } from './under.js';
import { DK } from './drain_plan.js';
import { stuffOf } from './drain_props.js';
import { heroKin } from './zone_ledger.js';
import { LOW, LAYER, drainUnit, drainOf, drainRoute, drainKind, mouthsNear, mouthShut } from './drain_map.js';
import { under, outOf, passDrain, drainLeg, wayIn, wayOut } from './drain_walk.js';

// from, till, up : heures du dormeur ; late : passé cette heure, l'auberge n'a plus de place pour qui a de quoi ; reach : cases jusqu'à la bouche ; clean : heures du cureur, pay ce que le bourg lui donne ; round : heures de la ronde ;
// stop : minutes à chaque arrêt [cureur, ronde] ; dive : cases jusqu'à la bouche où plonge un voleur ; hide : minutes qu'il y reste
export const DCREW = Object.freeze({ from: 21.4, till: 23.8, late: 22.8, up: 5.3, reach: 45, clean: [8, 11], pay: 3, round: [20, 21.2], stop: [14, 5], dive: 16, hide: [70, 120] });
const FL = MATH_CAPS.FLAGS, N = {}, P = {}, now = (s) => s.day * 1440 + s.minute, cheb = (x, y, a, b) => Math.max(Math.abs(x - a), Math.abs(y - b)), BAD = FL.BEAST | FL.HOSTILE | FL.PRISON | FL.DEAD | FL.GHOST | FL.CARCASS | FL.PLAYER | FL.COMBAT | FL.FLEE | FL.EMPLOYEE;

export function crewOf(s) { const T = transientOf(s); if (!T.dns) { T.dns = new Set(); s.ext.forEach((e, i) => { if (e && e.dn) T.dns.add(i); }); } return T.dns; } // relu de la sauvegarde au premier appel
const memo = (s) => { const T = transientOf(s); return T.dnm || (T.dnm = new Map()); }; // la marche au loin (mind_go.farStep)
export function leaveDrain(s, i) { const e = s.ext[i], n = getNpc(s, i, N), r = s.rt && s.rt[i], z = e.dn && !e.dn[0]; delete e.dn; crewOf(s).delete(i); if (z && n.bitFlags & FL.ASLEEP) setNpc(s, i, { bitFlags: n.bitFlags & ~FL.ASLEEP }); if (r) Object.assign(r, { act: '', path: null, tx: n.gridX, ty: n.gridY, stuck: 0, hw: null }); }
const SHOP = /^(smith|weaver|tailor|dyer|mapper|miller|groom|herbalist|merchant|innkeeper)$/; // qui tient commerce n'est pas à la rue : il ne cure pas
const free = (s, i, n, e) => n.bitFlags & FL.ALIVE && n.bitFlags & FL.CIVIL && !(n.bitFlags & BAD) && (n.ageLife & 7) >= 3 && !e.follow && !e.tamed && e.cart === undefined && !e.lift && !e.er && !e.ride && !e.go && !e.lg && !e.dn && !e.jl && !e.ugq && !(e.ko > s.tick) && levelOf(n.gridX) === null && !(s.rt && s.rt[i] && s.rt[i].in) && !roomAt(n.gridX, n.gridY) && !(stepMind.due && stepMind.due(s, i)) && !heroKin(s, i);
const near = (s, U, n) => { let d = 1e9; for (const q of U.mouths) if (!mouthShut(s, q)) d = Math.min(d, cheb(q.x, q.y, n.gridX, n.gridY)); return d; };
function send(s, i, n, kind, id, end, c) { s.ext[i].dn = [kind, id, end, c[0], c[1], n.gridX, n.gridY]; crewOf(s).add(i); const r = s.rt && s.rt[i]; if (r) { r.lk = 0; r.lt = 0; r.hw = null; } }
function bed(s, U) { const T = new Set(); for (const j of crewOf(s)) { const G = s.ext[j].dn; if (G && G.length > 3) T.add(G[3] * 65536 + G[4]); } if (stepDrains.wet && stepDrains.wet(s, U.id)) return null; const c = U.plan.nooks.find((q) => !T.has(underX(q[0], LAYER) * 65536 + q[1])); return c ? [underX(c[0], LAYER), c[1]] : null; } // un couchage que personne n'a pris

function evening(s, t) { // qui n'a pas de lit et rien pour en louer un
  const no = guestsOf(s).no; for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || e.town === undefined || e.house || e.dn || e.grp !== undefined || i === s.playerIdx) continue; const n = getNpc(s, i, N); if (s.minute < DCREW.late * 60 && n.copper >= INN.purse && !(no && no[i] === s.day)) continue;
    if (!free(s, i, n, e) || e.guet || e.unit !== undefined || /^(guard|child)$/.test(npcRole(n, e))) continue; const T = SETTLEMENTS[e.town]; if (!T || cheb(T.x, T.y, n.gridX, n.gridY) > T.r + DCREW.reach) continue;
    const U = drainUnit(s, e.town); if (!U || near(s, U, n) > DCREW.reach) continue; const c = bed(s, U); if (c) send(s, i, n, 0, e.town, (s.day + 1) * 1440 + Math.round(DCREW.up * 60) + (i % 7) * 5, c);
  }
}
const beat = (s, U) => U.beat || (U.beat = [...U.plan.at].filter(([k, v]) => v === DK.run && !((((k | 0) >> 16) + ((k << 16) >> 16)) % 3)).map(([k]) => [(k | 0) >> 16, (k << 16) >> 16]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(([x, y]) => { const d = [[0, 1], [0, -1], [1, 0], [-1, 0]].find(([a, b]) => { const k = drainKind(s, underX(x + a, LAYER), y + b); return k === DK.walk || k === DK.hall; }); return d && [underX(x + d[0], LAYER), y + d[1], underX(x, LAYER), y]; }).filter(Boolean)); // le long de la rigole, tous les trois pas
function rounds(U) { if (U.rnd) return U.rnd; const L = [...U.mouths.map((q) => drainOf.foot(q)), [underX(U.plan.hall[0], LAYER), U.plan.hall[1]]], R = [L.shift()]; while (L.length) { const [x, y] = R[R.length - 1], b = L.reduce((m, q, i) => (cheb(q[0], q[1], x, y) < cheb(L[m][0], L[m][1], x, y) ? i : m), 0); R.push(L.splice(b, 1)[0]); } return (U.rnd = R); } // d'échelle en échelle et par la citerne, au plus près
function hire(s, kind, end) { // un homme par cité et par bourg : le plus pauvre à curer, un garde du guet, son quart fini, à faire la ronde
  for (const T of SETTLEMENTS) {
    if (T.kind !== 'city' && T.kind !== 'town') continue; const id = SETTLEMENTS.indexOf(T); if ([...crewOf(s)].some((j) => { const G = s.ext[j] && s.ext[j].dn; return G && G[0] === kind && G[1] === id; })) continue; let b = -1, bc = 1e9;
    for (let i = 0; i < s.npcCount; i++) {
      const e = s.ext[i]; if (!e || e.town !== id || i === s.playerIdx || (kind === 1 && (e.guet || e.atel || SHOP.test(tradeOf(s, i)))) || e.unit !== undefined || e.mj !== undefined) continue; const n = getNpc(s, i, N), o = npcRole(n, e), c = kind === 2 ? (hash2D(i, s.day, 0x2d) >>> 0) % 997 : n.copper + (e.house ? 40 : 0);
      if (c >= bc || !free(s, i, n, e) || n.bitFlags & FL.ASLEEP || cheb(T.x, T.y, n.gridX, n.gridY) > T.r + 6 || (kind === 2 ? o !== 'guard' || scheduleAct(wardKind(s, i, n, 'guard'), s.minute, i, s.seed | 0) !== 'social' || scheduleAct(wardKind(s, i, n, 'guard'), s.minute + 90, i, s.seed | 0) === 'watch' || (s.wd && s.wd.up && s.wd.up[i] !== undefined) : !/^(beggar|farmer)$/.test(o))) continue; b = i; bc = c;
    }
    if (b < 0) continue; const U = drainUnit(s, id); if (!U || (stepDrains.wet && stepDrains.wet(s, id))) continue; const n = getNpc(s, b, N), L = kind === 2 ? rounds(U) : beat(s, U); if (!L.length || near(s, U, n) > DCREW.reach) continue;
    if (kind === 1) { const w = townWage(s, id, DCREW.pay); if (w <= 0) continue; send(s, b, n, 1, id, end, L[0]); setNpc(s, b, { copper: n.copper + w }); if (stepDrains.cured) stepDrains.cured(s, id); } else send(s, b, n, 2, id, end, L[0]);
  }
}

// --- Où il doit être maintenant : [x, y, face x, face y] ; null : rien à faire en bas ---
function wayBelow(s, a, b) { const D = drainUnit.reg(s), W = D.ways || (D.ways = new Map()), k = a * 8 + b, A = D.road.L[a], B = D.road.L[b]; let q = W.get(k); if (!q || q.rev !== D.rev || q.t < s.day) W.set(k, (q = { rev: D.rev, t: s.day, L: A && B ? drainRoute(s, ...drainOf.foot(A), ...drainOf.foot(B)) : null })); return q.L; }
function porter(s, i, ahead) { // la contrebande : à quelle case de la galerie elle en est
  const c = s.w && s.w.zn && (s.w.zn.a.uq || []).find((q) => q[1] === i); if (!c) return undefined; const L = drainUnit.reg(s).road.L, T = underAct.hours(L[c[2]], L[c[3]]) * 60, f = 1 - (c[4] * 60 - now(s)) / T; if (!(f > 0)) return null;
  const W = wayBelow(s, c[2], c[3]); if (!W) return drainOf.foot(L[c[2]]); const j = Math.min(W.length - 2, Math.floor(Math.min(1, f) * (W.length / 2 - 1) + ahead) * 2); return [W[j], W[j + 1]];
}
function goal(s, i, G, ahead = 0) {
  if (G[0] === 4) return porter(s, i, ahead); const t = now(s); if (t >= G[2]) return [G[5], G[6]]; if (G[0] !== 1 && G[0] !== 2 && G[0] !== 5) return [G[3], G[4]];
  const U = drainUnit(s, G[1]), L = U && (G[0] === 1 ? beat(s, U) : rounds(U)); if (!L || !L.length) return [G[5], G[6]]; const st = DCREW.stop[G[0] - 1] || 8, M = memo(s), m = M.get(i) || M.set(i, {}).get(i);
  if (!ahead || m.at === undefined) { m.at = Math.floor(t / st) % L.length; m.t = 0; return L[m.at]; } const c = L[m.at], n = getNpc(s, i, N); // loin du héros, l'heure dit où il en est ; sous ses yeux, il fait toute l'étape, puis passe à la suivante
  if (cheb(n.gridX, n.gridY, c[0], c[1]) > 1) return c; if (!m.t) m.t = t; else if (t - m.t >= st) { m.t = 0; m.at = (m.at + 1) % L.length; } return L[m.at];
}
const lie = (s, i, on) => { const f = getNpc(s, i, N).bitFlags; if (!!(f & FL.ASLEEP) !== on) setNpc(s, i, { bitFlags: on ? f | FL.ASLEEP : f & ~FL.ASLEEP }); };

// Près du héros p. true : il est en main, la routine n'y touche pas.
export function drainStep(s, i, n, r, p) {
  const G = s.ext[i].dn; if (s.ext[i].ko > s.tick) return false; const o = reactOf(s, i), c = goal(s, i, G, 3); if (c === undefined) { leaveDrain(s, i); return false; } if (c === null) return false;
  if (o && /^(engage|hail|fray)$/.test(o.act)) { r.act = 'busy'; return true; } if (o && o.act !== 'shelter') { lie(s, i, false); if (!under(n.gridX)) leaveDrain(s, i); return false; } // une affaire qui presse
  Object.assign(r, { seen: s.tick, dv: 0, face: 0, wit: -1, in: 0, rw: null }); if (r.halt && stepNpcRoutines.halt && stepNpcRoutines.halt(s, i, n, r, o)) return true; const back = G[0] !== 4 && now(s) >= G[2], up = r.wk > s.tick;
  if (!(n.bitFlags & FL.ASLEEP) && G[0] !== 4 && G[0] !== 3 && cheb(n.gridX, n.gridY, p.gridX, p.gridY) <= 1 && !(stepNpcRoutines.pass && stepNpcRoutines.pass(s, i)) && !(stepNpcRoutines.tire && stepNpcRoutines.tire(s, i, n, r))) { r.act = 'wake'; return true; } // le héros est là : on s'arrête un instant pour lui parler
  const here = n.gridX === c[0] && n.gridY === c[1]; if (here && !back) { r.act = G[0] ? (G[0] === 1 ? 'work' : G[0] >= 6 ? 'wake' : 'patrol') : 'sleep'; if (!G[0]) lie(s, i, !up); else if (G[0] === 3 || G[0] === 7) { r.act = 'wake'; stoop(s, i, 2, 40, 'thief'); } if (c.length > 2) { r.face = 1; r.fx = c[2]; r.fy = c[3]; } r.tx = c[0]; r.ty = c[1]; return true; }
  if (back && !under(n.gridX) && cheb(n.gridX, n.gridY, c[0], c[1]) <= 1) { leaveDrain(s, i); return true; } if (up && !G[0] && under(n.gridX) && !back) return true; // réveillé : il attend, puis se recouche
  lie(s, i, false); r.act = G[0] === 2 ? 'patrol' : 'wake'; if (drainLeg(s, i, getNpc(s, i, N), r, c, p, G[0] === 3 ? 6 : 12) < 0 && (r.dnl = (r.dnl | 0) + 1) > 40) { r.dnl = 0; if (!under(n.gridX)) leaveDrain(s, i); else G[2] = Math.min(G[2], now(s)); } return true;
}
function far(s, i, G, used) { // hors de vue : à la minute ; used : les bouches où quelqu'un vient de passer, un par minute
  const n = getNpc(s, i, N), c = goal(s, i, G), t = now(s); if (c === undefined) return leaveDrain(s, i); if (c === null) return 0; const back = G[0] !== 4 && t >= G[2], deep = under(n.gridX), M = memo(s), m = M.get(i) || M.set(i, {}).get(i);
  const put = (x, y) => { setNpc(s, i, { gridX: x, gridY: y }); if (s.rt && s.rt[i]) Object.assign(s.rt[i], { path: null, act: '', tx: x, ty: y }); }, by = (q, k) => { if (used.has(q.id)) return 0; used.add(q.id); lie(s, i, false); passDrain(s, i, q, k); M.delete(i); return 0; };
  if (under(c[0])) {
    if (!inView(s, c[0], c[1])) { if (!deep && G[0] !== 4) { const q = wayIn(s, c, n.gridX, n.gridY), k = q ? farStep(s, i, m, q.x, q.y, 1) : -1; if (k < 0) { M.delete(i); return leaveDrain(s, i); } if (!k) return 0; } put(c[0], c[1]); if (!G[0]) lie(s, i, true); return 0; }
    if (deep) { const W = drainRoute(s, n.gridX, n.gridY, c[0], c[1]); if (W && W.length) put(W[0], W[1]); return 0; } // le héros est là-dessous : il arrive par les boyaux
    const q = wayIn(s, c, n.gridX, n.gridY), k = q ? farStep(s, i, m, q.x, q.y, 1) : -1; return k < 0 ? leaveDrain(s, i) : k ? by(q, 'in') : 0;
  }
  if (deep) { const q = wayOut(s, n.gridX, n.gridY); return q ? by(q, 'out') : 0; }
  if (back && farStep(s, i, m, c[0], c[1], 1)) { M.delete(i); leaveDrain(s, i); } return 0;
}
// Un voleur en fuite (pilfer_run.flee) : la bouche la plus proche, si elle est moins loin que son poursuivant.
function hole(s, i, x, y) { const n = getNpc(s, i, N); if (n.gridX < -1024 || n.gridX > 1024) return null; let b = null, bd = DCREW.dive + 1; for (const q of mouthsNear(s, n.gridX, n.gridY, DCREW.dive)) { if (mouthShut(s, q) || q.town === undefined) continue; const d = cheb(q.x, q.y, n.gridX, n.gridY); if (d < bd && cheb(q.x, q.y, x, y) > d) { bd = d; b = q; } } const U = b && drainUnit(s, b.town); return U && bed(s, U) ? b : null; } // pas de réduit libre : il se cache ailleurs
function dive(s, i, q) { const n = getNpc(s, i, N), U = drainUnit(s, q.town), c = U && bed(s, U); if (!c || cheb(n.gridX, n.gridY, q.x, q.y) > 1) return false; const e = s.ext[i]; if (e.dn) leaveDrain(s, i); send(s, i, n, 3, q.town, now(s) + DCREW.hide[0] + (hash2D(i, s.tick, 0x3d) >>> 0) % DCREW.hide[1], c); passDrain(s, i, q, 'in'); return true; }

// À chaque minute (chores.stepChores).
export function stepDrains(s) {
  const D = drainUnit.reg(s), C = crewOf(s), h = s.minute / 60, p = s.playerIdx >= 0 ? getNpc(s, s.playerIdx, P) : null; if (D.left) { const q = D.L.filter((o) => o.u === undefined).sort((a, b) => (p ? Math.hypot(a.T.x - p.gridX, a.T.y - p.gridY) - Math.hypot(b.T.x - p.gridX, b.T.y - p.gridY) : 0))[0]; if (q) drainUnit(s, q.id); } // un réseau par minute, le plus proche d'abord : aucun n'attend qu'on y descende
  if (h >= DCREW.from && h <= DCREW.till && s.minute % 10 === 5) evening(s); if (s.minute === DCREW.clean[0] * 60) hire(s, 1, s.day * 1440 + DCREW.clean[1] * 60); if (s.minute === DCREW.round[0] * 60) hire(s, 2, s.day * 1440 + DCREW.round[1] * 60);
  if (s.w && s.w.zn) for (const c of s.w.zn.a.uq || []) { const e = s.ext[c[1]]; if (e && e.ugq && !e.dn) { e.dn = [4]; C.add(c[1]); } }
  if (p && under(p.gridX) && s.blocked(p.gridX, p.gridY)) { const q = wayOut(s, p.gridX, p.gridY); if (q) { passDrain(s, s.playerIdx, q, 'out'); p.gridX = 0; } } // une partie sauvée au fond d'un réseau retracé depuis : il se retrouve dehors, pas dans la roche
  if (s.minute % 10 === 0) lost(s); const used = new Set(); for (const i of [...C]) { const e = s.ext[i], G = e && e.dn, n = getNpc(s, i, N); if (!G) { C.delete(i); continue; } if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & FL.PRISON || e.follow || e.tamed) { delete e.dn; C.delete(i); continue; } if ((G[0] < 3 || G[0] > 4) && G[0] !== 8 && (n.bitFlags & FL.HOSTILE || e.town !== G[1] || e.cart !== undefined)) { leaveDrain(s, i); continue; } if (!G[0] && e.house) G[2] = Math.min(G[2], now(s)); if (n.bitFlags & (FL.COMBAT | FL.FLEE) || inBubble(s, n)) continue; far(s, i, G, used); }
  return C.size;
}
stepDrains.keep = null; // (s, i, e) -> true : il vit en bas, on l'y laisse (le repaire d'un autre module)
stepDrains.wet = null; stepDrains.cured = null; Object.assign(stepDrains, { free, near, send, rounds }); // drain_folk.js : (s, bourg) -> le quai est sous l'eau ; la rigole vient d'être curée ; de quoi envoyer d'autres gens en bas
function lost(s) { for (let i = 0; i < s.npcCount; i++) { if (s.dv.getInt16(i * 64 + 4, true) >= LOW || i === s.playerIdx) continue; const n = getNpc(s, i, N), e = s.ext[i] || (s.ext[i] = {}); if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.PRISON | FL.COMBAT) || e.dn || e.follow || e.tamed || (stepDrains.keep && stepDrains.keep(s, i, e))) continue; const q = wayOut(s, n.gridX, n.gridY), h = e.home || e.den || (q ? outOf(q) : [surfX(n.gridX), n.gridY]); e.dn = [3, -1, 0, n.gridX, n.gridY, realX(h[0]), h[1]]; crewOf(s).add(i); } } // descendu à la suite du héros, congédié en bas : il remonte

// Loin du héros, qui part d'en bas vers un lieu du jour (mind_go.farStep) sort d'abord : bouche d'égout, entrée de la mine, sinon le sol au-dessus.
function rise(s, i, n) {
  if (under(n.gridX)) { const q = wayOut(s, n.gridX, n.gridY); if (q) { passDrain(s, i, q, 'out'); return; } }
  const U = mineAt(s, n.gridX, n.gridY); if (U) { pass(s, i, U, 'out'); return; }
  const x = surfX(n.gridX), c = freeNear(s, x, n.gridY, 8) || [x, n.gridY]; setNpc(s, i, { gridX: c[0], gridY: c[1] });
}

// À poser une fois (chores.installChores), après l'auberge (installInns).
export function installDrains(s) {
  const inn = stepNpcRoutines.lodge; if (inn && !inn.dn) { const f = (st, i, n, r, p) => (st.ext[i].dn ? drainStep(st, i, n, r, p) : inn(st, i, n, r, p)); f.dn = 1; stepNpcRoutines.lodge = f; }
  farStep.rise = rise; chaseThief.hole = hole; chaseThief.dive = dive; stepLight.mine = (st, x, y, sky, L) => (x < LOW ? stuffOf.lamps(st, x, y, sky, L, drainUnit.reg(st), (a, u, v, r) => mouthsNear(a, u, v, r).filter((m) => !mouthShut(a, m))) : propsOf.lamps(st, x, y, sky, L)); return s;
}
