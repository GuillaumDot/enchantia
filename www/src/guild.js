// www/src/guild.js — La faction des voleurs d'un bourg (pur : 0 DOM/Three ; aléa = graine). Chaque ville, chaque bourg, chaque village a la sienne,
// et elle a la taille de ce qu'il y a à prendre : la richesse du lieu, c'est la caisse du bourg et la bourse de ses gens, par habitant. Un lieu
// ruiné ne nourrit qu'un voleur solitaire ; un lieu prospère en nourrit une dizaine, un homme de plus ou de moins par jour à mesure que l'argent
// vient ou s'en va. Personne n'y est par hasard : ce sont des habitants du lieu, avec leur métier, leur foyer et leurs repas, que leur bourse,
// leur caractère ou leur âme y poussent (pilfer.temptOf) ; la disette en jette un de plus dans leurs bras. Le plus habile commande.
// Fiche (s.w.cz.g[gid], k 'gang') : t ['t', bourg], dn repaire (guild_den.js), c bourse commune, sp soupçons du guet 0..100, br garde acheté
// jusqu'au jour, lay se terrent jusqu'au jour, bh jour du dernier gros coup, kn repaire connu du héros. Coups et descentes : guild_job.js.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { townOf, townPay } from './economy.js';
import { registry, recOf, setState, note } from './causes.js';
import { relead } from './cause_acts.js';
import { tradeOf } from './livelihood.js';
import { temptOf } from './pilfer.js';
import { discLevel, D } from './disciplines.js';
import { heroKin } from './zone_ledger.js';
import { DEN, pickDen } from './guild_den.js';

const FL = MATH_CAPS.FLAGS, N = {}, HONEST = /^(watch|soldier|court|mayor|king|priest|merchant|innkeeper|child)$/, CROWN = /^(king|mayor|consort|prince|dowager)$/;
// rich : cuivres par habitant (caisse + bourses) qui séparent ruiné, modeste, aisé, riche ; part : voleurs pour cent habitants à chaque rang ; slack : marge avant de changer
// de rang (pas de va-et-vient) ; lure : tentation qu'il faut pour en être, moins `gold` par rang de richesse ; born : un jour sur tant, un lieu sans voleurs en voit naître ;
// calm : soupçons oubliés par jour ; keep : bourse commune gardée par tête, le quart du reste se dépense au bourg
export const GUILD = Object.freeze({ rich: Object.freeze([25, 45, 70]), part: Object.freeze([4, 9, 14, 20]), max: 10, slack: 3, lure: 26, gold: 4, born: 6, calm: 3, keep: 12, name: Object.freeze(['ruiné', 'modeste', 'aisé', 'riche']) });

// La richesse du bourg id : { per (cuivres par habitant), pop, g (rang 0..3) }. was : le rang d'hier, qu'on ne quitte qu'une marge passée.
export function wealthOf(s, id, was) {
  const t = townOf(s, id); let pop = 0, c = Math.max(0, (t && t.c) || 0);
  for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (!e || e.town !== id || i === s.playerIdx) continue; const n = getNpc(s, i, N); if ((n.bitFlags & (FL.ALIVE | FL.BEAST | FL.HOSTILE)) !== FL.ALIVE) continue; pop++; c += n.copper | 0; }
  const per = pop ? c / pop : 0; let g = GUILD.rich.filter((v) => per >= v).length;
  if (was !== undefined && g !== was) { const edge = GUILD.rich[g > was ? was : was - 1]; if (Math.abs(per - edge) < GUILD.slack) g = was; }
  return { per: Math.round(per), pop, g };
}
// Combien de voleurs un lieu de pop habitants et de rang g nourrit-il ? Un seul au moins, dès qu'on y vit à plusieurs ; hungry : la disette en pousse un de plus.
export const guildSize = (pop, g, hungry = 0) => (pop < 4 ? 0 : Math.min(GUILD.max, Math.max(1, Math.round((pop * GUILD.part[g]) / 100)) + (hungry ? 1 : 0)));

export const thiefRec = (s, i) => { const e = s.ext[i], r = e && e.grp !== undefined ? recOf(s, e.grp) : null; return r && r.k === 'gang' ? r : null; }; // la fiche de sa bande si i est un voleur, sinon null
export function guildOf(s, id) { const R = s.w && s.w.cz && s.w.cz.g; for (const g in R || {}) if (R[g].k === 'gang' && R[g].t && R[g].t[1] === id) return { gid: +g, r: R[g] }; return null; } // la faction du bourg id
export function membersOf(s, gid) { // ses membres vivants, le chef en tête
  const L = []; for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (e && e.grp === gid && getNpc(s, i, N).bitFlags & FL.ALIVE) { if (e.lead === -1) L.unshift(i); else L.push(i); } } return L;
}

// Ceux du bourg que la bande peut gagner, le plus tenté d'abord : [[attrait, i]]. Ni guet, ni cour, ni prêtre, ni marchand, ni les proches du héros.
export function poolOf(s, id, g = 1) {
  const L = [];
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || e.town !== id || e.site !== undefined || e.grp !== undefined || e.follow || e.unit !== undefined || e.qt !== undefined || e.cart !== undefined || e.go || e.jl !== undefined || (e.cls | 0) === 0 || i === s.playerIdx || CROWN.test(e.job || '')) continue;
    const n = getNpc(s, i, N); if ((n.bitFlags & (FL.ALIVE | FL.CIVIL | FL.PLAYER | FL.PRISON)) !== (FL.ALIVE | FL.CIVIL) || (n.ageLife & 7) < 3 || HONEST.test(tradeOf(s, i, n, e)) || heroKin(s, i)) continue;
    const v = temptOf(s, i) + g * GUILD.gold; if (v >= GUILD.lure - 12) L.push([v + Math.min(10, discLevel(s, i, D.TRAQUE) / 5) + ((hash2D(i, id, s.seed ^ 0x6d1) >>> 0) % 100) / 100, i]);
  }
  return L.sort((a, b) => b[0] - a[0]);
}
function enrol(s, gid, i, lead) { Object.assign(s.ext[i], { grp: gid, lead }); }
export function leaveGuild(s, i) { const e = s.ext[i], g = e && e.grp; if (g === undefined) return; delete e.grp; delete e.lead; const L = membersOf(s, g); if (L.length && !L.some((j) => s.ext[j].lead === -1)) relead(s, L); } // il range ses crochets ; s'il commandait, un autre prend sa place

leaveGuild.heir = (s, L, lt) => { if (L.includes(lt)) for (const j of L) s.ext[j].lead = j === lt ? -1 : lt; else relead(s, L); }; // le chef n'est plus là : son lieutenant d'abord
// La faction du bourg T se forme : n voleurs tirés du vivier, le plus tenté commande, un repaire. Rend son numéro ou -1.
export function foundGuild(s, T, n, g) {
  const C = registry(s), L = poolOf(s, T.id, g).map((q) => q[1]).slice(0, n); if (!L.length) return -1;
  const den = pickDen(s, T.id, L), boss = den && den.host >= 0 ? den.host : L[0], id = C.n++; // celui qui loge au-dessus du repaire en est le maître
  C.g[id] = { k: 'gang', st: 'idle', d: s.day, t: ['t', T.id], o: [g > 1 ? 'purse' : 'hunger', T.id], f: 0, c: 0, p: [T.x, T.y], w: g, ...(den ? { dn: den.rm.id } : {}) };
  for (const i of L) enrol(s, id, i, i === boss ? -1 : boss);
  return id;
}
// Une seule fois (causes.installCauses) : chaque lieu a la faction que sa richesse nourrit.
export function seedGuilds(s) {
  for (const T of SETTLEMENTS) if (DEN.towns.test(T.kind) && !guildOf(s, T.id)) { const W = wealthOf(s, T.id); foundGuild(s, T, guildSize(W.pop, W.g), W.g); }
}

function household(s, gid, r, L) { // la bourse commune : une pièce à chacun, le quart du superflu en ripailles au bourg (l'argent y reste)
  const id = r.t[1], ease = L.length * GUILD.keep; if ((r.c | 0) > ease) { const sp = (r.c - ease) >> 2; if (sp > 0) { r.c -= sp; townPay(s, id, sp); } }
  for (const i of L) if ((r.c | 0) >= L.length) { const n = getNpc(s, i, N); if (n.copper < 12) { setNpc(s, i, { copper: n.copper + 1 }); r.c--; } }
}
// Un jour de jeu, pour chaque lieu : la richesse a changé, la faction suit ; elle oublie, elle dépense, elle se reforme après un coup dur.
export function stepGuildDay(s) {
  const R = registry(s).g; let k = 0;
  for (const T of SETTLEMENTS) {
    if (!DEN.towns.test(T.kind)) continue; const G = guildOf(s, T.id), t = townOf(s, T.id), h = hash2D(T.id, s.day, s.seed ^ 0x9d3) >>> 0; if (!t) continue;
    if (!G) { if (h % GUILD.born === 0) { const W = wealthOf(s, T.id); if (guildSize(W.pop, W.g) && foundGuild(s, T, 1, W.g) >= 0) k++; } continue; }
    const { gid, r } = G, me = s.ext[s.playerIdx]; if (me && me.grp === gid) { leaveGuild(s, s.playerIdx); if (s.w && !s.w.hb) s.w.hb = [gid, s.day, s.day]; } // le héros a repris la vie de l'un d'eux : il est de la bande (guild_hero.js)
    for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (e && e.grp === gid && (e.town !== T.id || e.follow || e.unit !== undefined || e.qt !== undefined || CROWN.test(e.job || ''))) leaveGuild(s, i); } // parti ailleurs, enrôlé : il n'en est plus
    const L = membersOf(s, gid); if (!L.length) { townPay(s, T.id, r.c | 0); delete R[gid]; continue; } // plus personne : on retrouve la bourse, elle retourne au bourg
    if (!L.some((j) => s.ext[j].lead === -1)) relead(s, L);
    const W = wealthOf(s, T.id, r.w), want = guildSize(W.pop, W.g, t.want >= 2); r.w = W.g; r.sp = Math.max(0, (r.sp | 0) - GUILD.calm - (r.br >= s.day ? GUILD.calm : 0)); if (!r.sp) delete r.sp; if (r.br < s.day) delete r.br;
    if (r.lay <= s.day) { delete r.lay; if (r.st === 'lay') setState(s, gid, 'idle'); }
    if (!r.dn) { const q = pickDen(s, T.id, L); if (q) r.dn = q.rm.id; } // partie d'avant les repaires
    if (!r.lay && L.length < want) { const q = poolOf(s, T.id, W.g)[0]; if (q) { enrol(s, gid, q[1], L[0]); note(s, 'join', gid, { town: T.id, by: q[1] }); k++; } }
    else if (L.length > want + 1) { const i = L.slice(1).sort((a, b) => temptOf(s, a) - temptOf(s, b))[0]; leaveGuild(s, i); note(s, 'quit', gid, { town: T.id, by: i }); k++; } // plus de quoi partager : le moins convaincu retourne à une vie honnête
    for (const i of L) { const e = s.ext[i]; if (e.fl > 0 && (hash2D(i, s.day, s.seed ^ 0x51f) >>> 0) % 14 === 0 && !--e.fl) delete e.fl; } // le guet oublie les visages, à la longue
    household(s, gid, r, L);
  }
  return k;
}
