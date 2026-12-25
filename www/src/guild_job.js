// www/src/guild_job.js — Ce que la faction des voleurs fait de ses nuits (pur : 0 DOM/Three ; aléa = graine). Vers trois heures, hors de la vue du
// héros, un à trois d'entre eux entrent chez qui a la bourse ronde ; les plus riches villes les voient parfois ouvrir la caisse du bourg elle-même.
// Quatre pièces sur dix vont au coffre du repaire, le reste au voleur, et tout finit par se dépenser au bourg : rien ne naît, rien ne se perd.
// Le guet les prend quelquefois (theft_law.npcCaught : amende, geôle, corde, comme pour le héros) ; un garde grassement payé regarde ailleurs.
// Chaque coup, chaque prise, chaque dénonciation nourrit les soupçons (r.sp) : passé le seuil, le guet descend au repaire, prend ceux qu'il y trouve
// et le coffre avec, et la bande se terre avant de s'installer ailleurs. Ceux que l'on soupçonne déjà trop font le guet, ils ne sortent plus.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { townOf, townPay } from './economy.js';
import { setState, note } from './causes.js';
import { inView } from './cause_acts.js';
import { npcRole } from './npc_look.js';
import { roomAt } from './interiors.js';
import { wardStrength, raiseWard, wd } from './ward.js';
import { discLevel, D } from './disciplines.js';
import { npcCaught } from './theft_law.js';
import { stain } from './pilfer.js';
import { traitsOf } from './hero_traits.js';
import { guildOf, membersOf, leaveGuild, thiefRec } from './guild.js';
import { denRoom, moveDen } from './guild_den.js';

const FL = MATH_CAPS.FLAGS, N = {}, r1 = (v) => Math.round(v * 10) / 10, h32 = (s, a, b, k) => hash2D(a | 0, b | 0, (s.seed | 0) ^ k) >>> 0;
// work : % de nuits de travail, plus `each` par voleur ; purse : la moindre bourse qui vaille ; cut : part prise (%), au plus most ; tithe : part du coffre commun ;
// catch : % de prise au départ, + ward par point de force du guet, - la Traque sur `deft`, au plus max ; bribe : prix d'un garde, days : ce qu'il tient ; big : [caisse au moins, voleurs
// au moins, jours entre deux, % par nuit, part %, au plus] ; sus : soupçons par [coup, prise, gros coup, dénonciation] ; raid : seuil, force de guet au moins ; lay : jours à se terrer ; again : jours entre deux descentes ; tell : un voisin parle un jour sur tant, near : cases d'où il voit la grange
export const JOB = Object.freeze({ work: 30, each: 5, purse: 20, cut: 20, most: 40, tithe: 0.4, catch: 5, ward: 0.5, deft: 12, max: 35, bribe: 14, days: 7, big: Object.freeze([260, 4, 10, 12, 10, 80]), sus: Object.freeze([4, 11, 20, 45]), raid: 60, force: 3, lay: 6, again: 12, tell: 30, near: 14 });
const alive = (s, i) => !!(getNpc(s, i, N).bitFlags & FL.ALIVE), free = (s, i) => { const e = s.ext[i], f = getNpc(s, i, N).bitFlags; return !!(f & FL.ALIVE) && !(f & (FL.PRISON | FL.COMBAT)) && !e.go && !e.lg && !e.ugp && !e.ugq && e.jl === undefined; };

export function suspect(s, r, v) { r.sp = Math.max(0, Math.min(100, (r.sp | 0) + Math.round(v * (r.br >= s.day ? 0.5 : 1) * (r.lay > s.day ? 0.3 : 1)))); return r.sp; } // le guet se doute de quelque chose ; acheté, moitié moins ; la bande terrée, il ne voit que des voleurs isolés
// Chance (%) que le voleur i soit pris au bourg id cette nuit.
export function catchChance(s, i, id, r) { const v = JOB.catch + wardStrength(s, id) * JOB.ward - discLevel(s, i, D.TRAQUE) / JOB.deft; return Math.max(1, Math.min(JOB.max, v)) * (r && r.br >= s.day ? 0.5 : 1); }
export const crewOf = (s, L) => L.filter((i) => free(s, i) && (s.ext[i].fl | 0) < 2); // ceux qui sortent cette nuit ; deux fois pris, on reste au guet
export const workNight = (s, gid, r, n, day = s.day) => !(r.lay > day) && h32(s, gid, day, 0x3b1) % 100 < JOB.work + n * JOB.each; // sort-on cette nuit-là (day : le jour de l'aube) ?

// Les bourses rondes du bourg, hors de la vue du héros : ni les leurs, ni le guet, ni les siens si le héros est de la bande.
function marks(s, id, gid) {
  const L = [], pal = s.w && s.w.hb && s.w.hb[0] === gid;
  for (let j = 0; j < s.npcCount; j++) {
    const e = s.ext[j]; if (!e || e.town !== id || e.grp === gid || j === s.playerIdx || (pal && e.follow)) continue; const n = getNpc(s, j, N);
    if ((n.bitFlags & (FL.ALIVE | FL.BEAST | FL.HOSTILE | FL.PRISON)) !== FL.ALIVE || n.copper < JOB.purse || inView(s, n.gridX, n.gridY) || /^(guard|king)$/.test(npcRole(n, e))) continue; L.push([n.copper, j]);
  }
  return L.sort((a, b) => b[0] - a[0]).slice(0, 8).map((q) => q[1]);
}
function lift(s, gid, r, i, id, j) { // une maison endormie : la bourse du dormeur s'allège d'un cinquième
  const c = getNpc(s, j, N).copper | 0, got = Math.min(JOB.most, Math.floor((c * JOB.cut) / 100)); if (got < 2) return 0;
  setNpc(s, j, { copper: c - got }); const t = Math.floor(got * JOB.tithe); r.c = (r.c | 0) + t; setNpc(s, i, { copper: (getNpc(s, i, N).copper | 0) + got - t }); stain(s, i, j, id); return got;
}
function big(s, gid, r, L, id, t) { // la caisse du bourg : un coup préparé, à plusieurs, quand elle déborde
  const B = JOB.big; if (t.c < B[0] || L.length < B[1] || s.day - (r.bh ?? -99) < B[2] || h32(s, gid, s.day, 0x7c5) % 100 >= B[3]) return 0;
  const i = L[0], got = Math.min(B[5], Math.floor((t.c * B[4]) / 100)); r.bh = s.day; suspect(s, r, JOB.sus[2]); raiseWard(s, id);
  if (h32(s, i, s.day, 0x11d) % 100 < catchChance(s, i, id, r) * 1.5) { taken(s, gid, r, i, id); return 0; }
  t.c = r1(t.c - got); r.c = (r.c | 0) + got; s.events.push({ t: 'guild', k: 'heist', p: id, g: gid, coins: got, tick: s.tick }); return got;
}
function taken(s, gid, r, i, id) { const k = npcCaught(s, i, id); s.events.push({ t: 'guild', k: 'caught', p: id, g: gid, idx: i, step: k, tick: s.tick }); return k; }

// Les coups d'une nuit (outlaws.stepOutlawsHour, trois heures). Rend les cuivres pris.
export function nightJobs(s, g, r) {
  const id = r.t[1], T = SETTLEMENTS[id], t = T && townOf(s, id); if (!t) return 0; const L = membersOf(s, g.id), crew = crewOf(s, L);
  if (!crew.length || !workNight(s, g.id, r, L.length)) { if (r.st === 'theft' && !(r.a && s.day - r.a[0] < 4)) setState(s, g.id, r.lay > s.day ? 'lay' : 'idle'); return 0; }
  bribe(s, r, id, L); let got = big(s, g.id, r, crew, id, t), from = -1, n = got ? 1 : 0; const M = marks(s, id, g.id), jobs = 1 + (L.length > 4) + (L.length > 7);
  for (let k = 0; k < jobs && k < crew.length && M.length; k++) {
    const i = crew[(h32(s, s.day, k, 0x25) + k) % crew.length], j = M.splice(h32(s, i, s.day * 4 + k, 0x91) % M.length, 1)[0]; if (!alive(s, i) || !free(s, i)) continue;
    if (h32(s, i * 7 + k, s.day, 0x4f3) % 100 < catchChance(s, i, id, r)) { taken(s, g.id, r, i, id); continue; }
    const c = lift(s, g.id, r, i, id, j); if (c) { got += c; n++; from = j; suspect(s, r, JOB.sus[0]); }
  }
  const lean = L.filter((i) => alive(s, i) && getNpc(s, i, N).hunger >= 150), food = Math.min(t.g[1], lean.length); // qui a faim passe par le grenier
  if (food >= 1) { t.g[1] = r1(t.g[1] - food); for (const i of lean) setNpc(s, i, { hunger: Math.max(0, getNpc(s, i, N).hunger - Math.round((70 * food) / lean.length)) }); }
  if (!n && food < 1) return 0; r.nt = [s.day, got, n];
  setState(s, g.id, 'theft', ['t', id]); note(s, 'theft', g.id, { town: id, coins: got, food: Math.round(Math.max(0, food)), from, n }, got >= 25 ? 1 : 0.4); return got;
}
function bribe(s, r, id, L) { // une bourse pour un garde du guet : une semaine de silence
  if (r.br >= s.day || (r.sp | 0) < 20 || (r.c | 0) < JOB.bribe + L.length * 2) return false;
  for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (!e || e.town !== id || e.qt === undefined) continue; const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & FL.HOSTILE || /^(loyal|pious|proud)$/.test(traitsOf(s, i).temper.k)) continue; r.c -= JOB.bribe; r.br = s.day + JOB.days; setNpc(s, i, { copper: (n.copper | 0) + JOB.bribe }); return true; }
  return false;
}

// Un voisin du repaire, honnête et droit, a vu des ombres entrer dans la grange : un matin, il va le dire au guet.
export function tattle(s, gid, r) {
  const rm = denRoom(r); if (!rm || r.lay > s.day || h32(s, gid, s.day, 0x2b9) % JOB.tell) return -1; let who = -1, bd = JOB.near + 1;
  for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (!e || !e.house || e.town !== r.t[1] || e.grp !== undefined || i === s.playerIdx) continue; const d = Math.max(Math.abs(e.house[0] - rm.x), Math.abs(e.house[1] - rm.y)); if (d < bd && alive(s, i) && /^(loyal|pious|proud)$/.test(traitsOf(s, i).temper.k)) { bd = d; who = i; } }
  if (who >= 0) { suspect(s, r, JOB.sus[3]); note(s, 'told', gid, { town: r.t[1], by: who }); } return who;
}

// L'heure d'une faction (outlaws.stepOutlawsHour) : à trois heures ses coups, et le guet prend position s'il en sait assez ; à quatre, il descend.
export function guildHour(s, g, r, hour) {
  if (hour === 3) { if (r.mv <= s.day) { delete r.mv; moveDen(s, r, membersOf(s, g.id)); } tattle(s, g.id, r); nightJobs(s, g, r); if (raidDue(s, r)) callOut(s, r); return 0; }
  if (!raidDue(s, r)) return 0; const rm = denRoom(r), L = membersOf(s, g.id).filter((i) => free(s, i)), here = L.filter((i, k) => !k || denRoom.holds(rm, getNpc(s, i, N)) || h32(s, i, s.day, 0x2e5) % 2 === 0); return raid(s, g.id, r, here);
}
// Chaque sentence du guet contre l'un d'eux le rapproche du repaire (s.taps, posé par guild_night.installDen).
export function feedGuild(s, evs) {
  for (const e of evs) if (e.t === 'hanged' || (e.t === 'moot' && (e.pen === 'exile' || e.k === 'fled'))) { const G = guildOf(s, e.town ?? e.place), L = G ? membersOf(s, G.gid) : []; if (L.length && !L.some((j) => s.ext[j].lead === -1)) { leaveGuild.heir(s, L, G.r.lt); G.r.lt = -1; } } // pendu, banni, enfui : un autre commande dès ce soir
  for (const e of evs) if (e.t === 'sentence' && e.idx >= 0) { const r = thiefRec(s, e.idx); if (r) suspect(s, r, JOB.sus[1]); } }

// Le guet descend-il au repaire cette nuit ? Il lui faut des soupçons, des hommes, et que le héros n'y soit pas (il verrait la descente : elle attend).
export function raidDue(s, r) { const rm = denRoom(r); if (!rm || (r.sp | 0) < JOB.raid || r.lay > s.day || s.day - (r.rd ?? -99) < JOB.again || wardStrength(s, r.t[1]) < JOB.force) return false; const p = s.playerIdx >= 0 ? getNpc(s, s.playerIdx, N) : null; return !(p && roomAt(p.gridX, p.gridY) === rm); }
export const callOut = (s, r) => { const rm = denRoom(r); if (!rm) return 0; const W = wd(s); let k = 0; for (let i = 0; i < s.npcCount && k < 3; i++) { const e = s.ext[i]; if (!e || e.town !== r.t[1] || e.qt === undefined || e.go) continue; const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.HOSTILE | FL.COMBAT)) continue; W.rally[i] = { x: rm.out[0], y: rm.out[1], t: s.tick + 700 }; k++; } return k; }; // trois gardes devant la porte
// La descente : L ceux qu'on y trouve (le chef d'abord). Rend le nombre de prises.
export function raid(s, gid, r, L) {
  const id = r.t[1], T = SETTLEMENTS[id], n = Math.min(L.length, 1 + (wardStrength(s, id) >> 3)); let k = 0;
  for (const i of L.slice(0, n)) { const e = s.ext[i]; if (!free(s, i)) continue; e.fl = Math.max(e.fl | 0, 2); npcCaught(s, i, id); k++; } // pris au repaire même : la geôle, pas l'amende
  const c = r.c | 0; r.c = 0; if (c) townPay(s, id, c); r.sp = 10; r.lay = s.day + JOB.lay; r.rd = s.day; delete r.br; const was = r.dn, kn = r.kn === was ? 1 : 0; moveDen(s, r, L);
  for (const i of L.slice(n)) if (traitsOf(s, i).temper.k !== 'loyal' && h32(s, i, s.day, 0x60d) % 3 === 0) leaveGuild(s, i); // la peur en ramène quelques-uns au droit chemin
  setState(s, gid, 'lay'); raiseWard(s, id); s.events.push({ t: 'guild', k: 'bust', p: id, g: gid, n: k, coins: c, rid: was, kn, x: T.x, y: T.y, tick: s.tick }); note(s, 'bust', gid, { town: id, n: k, coins: c }); return k;
}
