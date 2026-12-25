// www/src/guild_night.js — Les nuits du repaire (pur : 0 DOM/Three ; aléa = graine). Le jour, un voleur est un voisin comme un autre ; vers dix heures du
// soir, il sort de chez lui, traverse le bourg endormi, entre dans la grange et descend par la trappe. Le chef compte la bourse commune au coffre,
// les autres jouent et parlent autour de la table, chacun un soir sur deux ; avant l'aube ils sont tous rentrés. Tant qu'ils se terrent (r.lay),
// personne n'y vient. Même chemin que le service des grandes salles (hall_life.js, acte 'serve') : le seuil, la porte, la place ; ici l'escalier
// en plus. Rien n'est sauvegardé : tout se relit de la nuit, de l'heure et de la fiche de la bande.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { roomAt } from './interiors.js';
import { realX } from './fold.js';
import { roomEnter, roomStay, roomLeave, pickSpot } from './room_walk.js';
import { stepNpcRoutines } from './npc_routine.js';
import { waypoint } from './mind_go.js';
import { UNDER, surfX } from './under.js';
import { recOf } from './causes.js';
import { membersOf } from './guild.js';
import { feedGuild } from './guild_job.js';
import { feedHeist } from './guild_hero.js';
import { stepFind } from './guild_find.js';
import './guild_drain.js';
import { DEN, denRoom, denPlaces } from './guild_den.js';

const FL = MATH_CAPS.FLAGS, N = {}, Z = {}, NEAR = MATH_CAPS.NEAR_M / MATH_CAPS.CELL_M, AWAKE = /^(social|eat|wander|wake|shelter|drink|sleep|work)$/;
// boss, mate : heures [début, fin], comptées depuis midi de la veille de l'aube (25,5 = une heure et demie) ; jit : décalage de chacun ; every : un soir sur combien
export const NIGHT = Object.freeze({ boss: Object.freeze([21.5, 25.6]), mate: Object.freeze([22.1, 26.2]), jit: 0.6, every: 2 });
const hourOf = (s) => { const h = s.minute / 60; return h < 12 ? h + 24 : h; }, dawnOf = (s) => (s.minute < 720 ? s.day : s.day + 1), h32 = (s, a, b) => hash2D(a | 0, b | 0, (s.seed | 0) ^ 0x2fd) >>> 0;

// Qui est au repaire à cette heure de cette nuit ? [[i, 'boss' | 'mate']], le chef en tête ; vide de jour, ou quand la bande se terre.
export function denCrew(s, gid, r = recOf(s, gid)) {
  const h = hourOf(s), D = dawnOf(s), out = []; if (!r || h < NIGHT.boss[0] || h > NIGHT.mate[1] + 0.1 || r.lay > s.day || !denRoom(r)) return out;
  for (const i of membersOf(s, gid)) {
    const e = s.ext[i], f = getNpc(s, i, N).bitFlags; if (f & (FL.PRISON | FL.COMBAT | FL.FLEE) || e.follow || e.go || e.lg || e.dn || e.ugp || e.ugq || e.jl !== undefined || e.cart !== undefined) continue;
    const boss = e.lead === -1, W = boss ? NIGHT.boss : NIGHT.mate, j = boss ? 0 : ((h32(s, i, D) % 100) / 100) * NIGHT.jit; if (!boss && (h32(s, D, i) >>> 3) % NIGHT.every) continue;
    if (h >= W[0] + j && h < W[1] - j) out.push([i, boss ? 'boss' : 'mate']);
  }
  return out;
}

// Les gens attendus cette minute dans les repaires proches du héros : Map i -> { rm, k, L (places, la meilleure d'abord) }.
function duties(s) {
  const key = s.day * 1440 + Math.floor(s.minute); if (s._gn && s._gn.key === key) return s._gn.M;
  const M = new Map(); s._gn = { key, M }; const h = hourOf(s); if (h < NIGHT.boss[0] || h > NIGHT.mate[1] || s.playerIdx < 0) return M;
  const p = getNpc(s, s.playerIdx, Z), hx = surfX(p.gridX), R = s.w && s.w.cz && s.w.cz.g; for (const g in R || {}) {
    const r = R[g]; if (r.k !== 'gang') continue; const T = SETTLEMENTS[r.t[1]], rm = denRoom(r); if (!T || !rm || Math.max(Math.abs(T.x - hx), Math.abs(T.y - p.gridY)) > NEAR + (T.r | 0) + 8) continue;
    const P = denPlaces(rm), all = [...P.seats, ...P.stand]; for (const [i, k] of denCrew(s, +g, r)) M.set(i, { rm, k, L: k === 'boss' && P.trunk ? [P.trunk, ...all] : all });
  }
  return M;
}
export const denDuty = (s, i) => duties(s).get(i) || null;

// Crochet npc_routine.habit : à ses heures, l'acte est 'serve' (r.cer : une course peut attendre demain, mind.js).
function denAct(s, i, n, act) {
  const v = AWAKE.test(act) && s.ext[i] && s.ext[i].grp !== undefined ? denDuty(s, i) : null; if (!v) return denAct.prev ? denAct.prev(s, i, n, act) : act;
  const r = s.rt && s.rt[i]; if (r) r.cer = 1; return 'serve';
}
function goTo(s, i, r, v) { // sa place : la première libre ; il la garde
  const w = r.rw, k = DEN.k; if (w && w.rid === v.rm.id && (w.k | 0) === k && !w.out && v.L.some((q) => q[0] === w.to[0] && q[1] === w.to[1] && q[4] === w.use)) return;
  const q = v.L.find((c) => !pickSpot.taken(s, v.rm, c[0], c[1], i, k)); if (q) r.rw = { rid: v.rm.id, to: [q[0], q[1]], k, use: q[4], ix: q[2], iy: q[3], go: 1, t: 0, act: 'serve' }; else if (!w || w.out) r.rw = null;
}
// Crochet npc_routine.tavern : aller au repaire, descendre, tenir sa place, remonter.
function denStep(s, i, n, r, act) {
  const P = denStep.prev, e = s.ext[i], v = act === 'serve' && e && e.grp !== undefined ? denDuty(s, i) : null, here = r.in ? roomAt(n.gridX, n.gridY) : null;
  if (v && here === v.rm) { r.in = 2; r.dnr = 1; r.sv = null; r.tvo = v.rm.out; goTo(s, i, r, v); if (n.bitFlags & FL.ASLEEP) setNpc(s, i, { bitFlags: n.bitFlags & ~FL.ASLEEP }); roomStay(s, i, n, r, 'eat'); return true; }
  if (r.in === 2 && r.dnr) {
    if (here && e.house && roomAt(e.house[0], e.house[1]) === here && /^(sleep|eat|shelter)$/.test(act)) { r.in = 1; r.dnr = 0; r.rw = null; r.sa = ''; return false; } // il loge au-dessus
    if (roomLeave.out(s, i, n, r, r.tvo || (here && here.out) || [r.hx, r.hy])) { r.dnr = 0; r.tvo = null; }
    return r.in === 2;
  }
  if (v && r.in === 2) return P ? P(s, i, n, r, act) : false; // attablé à la taverne : il en ressort d'abord
  if (v && !r.in) {
    const o = v.rm.out, far = Math.max(Math.abs(n.gridX - o[0]), Math.abs(n.gridY - o[1])) > 10; // de loin, d'étape en étape par les rues
    if (far && (!r.hw || r.hwk !== v.rm.id || (n.gridX === r.hw[0] && n.gridY === r.hw[1]))) { r.hw = waypoint(s, n, o[0], o[1]); r.hwk = v.rm.id; }
    const q = far && r.hw ? r.hw : o; if (r.tx !== q[0] || r.ty !== q[1]) { r.tx = q[0]; r.ty = q[1]; r.fx = v.rm.in[0]; r.fy = v.rm.in[1]; r.face = 1; r.path = null; }
    if (!roomEnter.visit(s, i, n, r, v.rm, act)) return false; // en chemin, ou la porte est prise
    r.dnr = 1; r.sv = null; r.tvo = o; r.rw = null; goTo(s, i, r, v); return true;
  }
  return v || !P ? false : P(s, i, n, r, act);
}
denStep.plan = (s, i, r) => {
  const v = r.act === 'serve' ? denDuty(s, i) : null; if (v) { r.tx = v.rm.out[0]; r.ty = v.rm.out[1]; r.fx = v.rm.in[0]; r.fy = v.rm.in[1]; r.face = 1; return true; }
  return denStep.prev && denStep.prev.plan ? denStep.prev.plan(s, i, r) : false;
};

const home = (s, i) => { const e = s.ext[i], h = e.home || (e.town !== undefined ? [SETTLEMENTS[e.town].x, SETTLEMENTS[e.town].y] : null); if (!h) return false; setNpc(s, i, { gridX: h[0], gridY: h[1] }); if (s.rt) s.rt[i] = undefined; return true; }; // rentré chez lui, sans témoin
// Chaque minute, autour du héros : qui a son soir au repaire et que personne ne voit y est déjà ; qui y serait resté rentre chez lui.
export function stepDen(s) {
  const p = s.playerIdx; if (p < 0 || !s.w || !s.w.cz) return 0; stepFind(s); const M = duties(s), me = getNpc(s, p, Z), low = me.gridX < UNDER.EDGE, hx = surfX(me.gridX), hy = me.gridY, cheb = (x, y) => Math.max(Math.abs(x - hx), Math.abs(y - hy)), inside = roomAt(me.gridX, hy); let k = 0; // low : le héros est sous terre, à l'aplomb du bourg ; il ne voit personne
  if (s.minute % 10 === 0) for (const g in s.w.cz.g) { // la nuit est finie, ou le héros est loin : plus personne en bas
    const r = s.w.cz.g[g], rm = r.k === 'gang' ? denRoom(r) : null; if (!rm || inside === rm) continue; const away = low || cheb(rm.x, rm.y) > NEAR;
    for (const i of membersOf(s, +g)) { const n = getNpc(s, i, N); if (denRoom.holds(rm, n) && !M.has(i) && away && !(n.bitFlags & (FL.PRISON | FL.COMBAT)) && home(s, i)) k++; }
  }
  if (s.combat) return k;
  for (const [i, v] of M) {
    const n = getNpc(s, i, N), at = roomAt(n.gridX, n.gridY); if (at === v.rm || cheb(v.rm.x, v.rm.y) >= NEAR || inside === v.rm || (!low && cheb(v.rm.out[0], v.rm.out[1]) <= 5)) continue;
    const seen = Math.max(Math.abs(realX(n.gridX) - me.gridX), Math.abs(n.gridY - hy)) <= NEAR && !(at && at !== inside); if (seen) continue; // on le voit : il y va à pied
    const q = v.L.find((c) => !pickSpot.taken(s, v.rm, c[0], c[1], i, DEN.k)); if (!q) continue;
    setNpc(s, i, { gridX: roomAt.x(v.rm, q[0], DEN.k), gridY: q[1], bitFlags: n.bitFlags & ~FL.ASLEEP }); k++;
    const r = s.rt && s.rt[i]; if (r) Object.assign(r, { in: 2, dnr: 1, sv: null, tvo: v.rm.out, act: 'serve', path: null, rw: { rid: v.rm.id, to: [q[0], q[1]], k: DEN.k, use: q[4], ix: q[2], iy: q[3], go: 0, t: s.tick, act: 'serve' } });
  }
  return k;
}
// À poser une fois (chores.installChores), après les grandes salles et l'auberge : sans effet la deuxième fois.
export function installDen(s) {
  if (s.taps) for (const f of [feedGuild, feedHeist]) if (!s.taps.includes(f)) s.taps.push(f);
  const R = stepNpcRoutines; if (R.habit !== denAct) { denAct.prev = R.habit || null; R.habit = denAct; } if (R.tavern !== denStep) { denStep.prev = R.tavern || null; R.tavern = denStep; } return s;
}
