// www/src/pvp_near.js — L'île PvP près du héros (pur) : les groupes des anneaux sortent des nombres (pvp_camps.js) et deviennent des êtres de la
// grille, puis y rentrent. Ils se posent à leur gîte, hors de sa vue, quand il en approche ; ils se rangent quand personne ne les voit plus, avec
// leurs blessures et leurs morts. Loin de l'île : un test de distance par minute de jeu, rien d'autre.
//   pvpNear.min(s, G, Z)     chaque minute : lire les blessés et les morts, poser, ranger, faire avancer ceux qui marchent hors de la bulle
//   pvpNear.hour(s, G, Z, h) chaque heure (et avant chaque jour) : ce que personne ne voit redevient des nombres, et vit comme le reste de l'île
//   pvpNear.scan(s, eco, near)  crochet d'eco_hunt.scan (une fois par seconde) : deux camps en vue l'un de l'autre se battent, sur la grille
//   pvpNear.wild(s, a, b)    crochet de relations.foes : bêtes, morts et monstres de l'île sont ennemis entre eux, au tour par tour aussi
// Sur la fiche d'un membre : ext.grp (pvpCamps.gid), ext.pvc (camp), ext.den et ext.home (son gîte ; celui de l'ennemi quand il marche dessus),
// ext.lead, ext.cub (jour de sa naissance). Apprivoisé, recruté ou pris par un PNJ, il quitte l'île : la fiche perd grp et pvc.
// s.pvm = [[groupe en marche, groupe visé]] : l'heure en cours seulement, jamais sauvé (repris d'une sauvegarde, on rentre au gîte à l'heure suivante).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { pvpOf } from './isles.js';
import { straitOf, STRAIT } from './strait.js';
import { bring, inView, relead } from './cause_acts.js';
import { zoneGraph } from './zone_graph.js';
import { HUNT, strike } from './eco_hunt.js';
import { isPredator } from './beast_mood.js';
import { scheduleAct } from './npc_routine.js';
import { CAMP, pvpSheet, pvpHead } from './pvp_fauna.js';
import { pvpCamps, AWAY, HEAD } from './pvp_camps.js';
import { pvpApex } from './pvp_apex.js';

const GO = Object.freeze({ reach: 72, far: 104, pad: 6, bubble: 24, pace: 3, march: 110, at: 12, odds: 3, prowl: 9, wing: 6, near: 24, see: 10, flee: 0.25, bold: 2 }); // on pose à moins de ; on range au-delà de ; marge hors de la vue ; bulle fine ; cases par minute au-delà ; portée d'une descente chez l'ennemi ; à la 12e minute, une heure sur trois ; une heure de nuit sur neuf, l'apex vient aussi, à tire-d'aile (cases par minute) ; de là, on est chez l'ennemi ; vue d'un ennemi ; PV où l'on décroche ; on s'en prend à deux fois plus fort que soi, pas plus
const FL = MATH_CAPS.FLAGS, N = {}, O = {}, H = {}, GID = 1e6, seedOf = (s) => (s.grid ? s.grid.seed : s.seed) >>> 0;
const hero = (s) => getNpc(s, s.playerIdx, H), near = (p, x, y, d) => Math.hypot(p.gridX - x, p.gridY - y) < d;
const unseen = (s, ids) => ids.every((i) => { const n = getNpc(s, i, N); return !inView(s, n.gridX, n.gridY, GO.pad); });
const anyOut = (Z) => { if (Z.p.ap[3] & AWAY) return true; for (const q of Z.p.r) for (const r of q[3]) if (r[1] & AWAY) return true; return false; };

function bands(s) { // les vivants de l'île dans la grille, par groupe ; M.dead : ses morts, encore à terre
  const M = new Map(); M.dead = [];
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || !(e.grp >= GID)) continue; if (!(getNpc(s, i, N).bitFlags & FL.ALIVE)) { if (e.grp > GID) M.dead.push(i); continue; }
    if (e.tamed || e.follow || e.mst !== undefined) { delete e.grp; delete e.pvc; continue; }
    const L = M.get(e.grp); if (!L) M.set(e.grp, [i]); else if (e.lead < 0) L.unshift(i); else L.push(i);
  }
  return M;
}
const headOf = (s, i) => { const n = getNpc(s, i, N); return n.stage | 0 ? Math.max(1, Math.min(100, Math.round(n.hp * 100 / Math.max(1, n.maxHp)))) : -Math.max(1, s.ext[i].cub ?? s.day); };
function settle(s, i, x, y) { const e = s.ext[i]; if (e.den && e.den[0] === x && e.den[1] === y) return; e.den = [x, y]; e.home = [x, y]; if (s.rt && s.rt[i]) s.rt[i] = undefined; } // son gîte change : sa routine repart de là

function put(s, ids, h, x, y, a, d, extra) { // un être de plus, ou tout le groupe rentre dans les nombres
  let i = -1; for (let t = 0; t < 5 && i < 0; t++) i = bring(s, Math.round(x + Math.cos(a + t) * (d + t * 3)), Math.round(y + Math.sin(a + t) * (d + t * 3)), { ...h, hunger: 70 }, { den: [x, y], home: [x, y], lead: ids.length ? ids[0] : -1, ...extra }); // rocher, tronc, à-pic : un peu plus loin
  if (i >= 0) { ids.push(i); return true; } for (const j of ids) pvpCamps.vacate(s, j); ids.length = 0; return false;
}
function place(s, q, P) { // le groupe q sort à son gîte, chaque tête avec ses PV
  const { z, j, r } = q, at = pvpCamps.post(P, z, j, r), S = pvpSheet(r[0]), ids = [], ex = { grp: pvpCamps.gid(z, j), pvc: S.camp, ...(S.old ? {} : { kind: S.k }) }; if (inView(s, at.x, at.y, 3)) return null;
  for (let m = HEAD; m < r.length; m++) if (!put(s, ids, pvpHead(r[0], z, r[m], m - HEAD), at.x, at.y, m * 2.4, m === HEAD ? 0 : 2 + (m & 1), r[m] < 0 ? { ...ex, cub: -r[m] } : ex)) return null;
  r[1] |= AWAY; return ids;
}
function placeApex(s, Z) {
  const a = Z.p.ap, A = pvpApex.AP, c = pvpApex.cit(s), out = a[3] & 1, x = out ? a[1] : c.x, y = out ? a[2] : c.y, ids = []; if (inView(s, x, y, 3)) return null;
  if (!put(s, ids, { faction: 3, bitFlags: FL.BEAST, beastVar: 4, stage: 2, maxHp: A.hp, hp: Math.max(1, Math.round(A.hp * a[0] / 100)), level: A.lvl }, x, y, 0, 0, { kind: 'wyrm', boss: 1, grp: GID, pvc: CAMP.MONSTER })) return null;
  if (!out) settle(s, ids[0], c.x, c.y); a[3] |= AWAY; return ids;
}
function read(s, Z, M) { // les nombres suivent la grille : PV, petits, morts. Un groupe éteint rend sa place à la vie de l'île
  for (const q of pvpCamps.rows(Z)) if (q.r[1] & AWAY) { const L = M.get(pvpCamps.gid(q.z, q.j)); q.r.length = HEAD; if (L) { if (!(s.ext[L[0]].lead < 0)) relead(s, L); for (const i of L) q.r.push(headOf(s, i)); } else { q.r[1] &= ~AWAY; q.r[2] = 0; } }
  const a = Z.p.ap, L = M.get(GID); if (!(a[3] & AWAY)) return;
  if (L) { const n = getNpc(s, L[0], N); a[0] = headOf(s, L[0]); a[1] = n.gridX; a[2] = n.gridY; return; }
  for (let i = 0; i < s.npcCount; i++) if (s.ext[i] && s.ext[i].grp === GID) { const n = getNpc(s, i, N); if (n.gridX || n.gridY) { a[1] = n.gridX; a[2] = n.gridY; } delete s.ext[i].grp; }
  pvpApex.die(s, Z, a[1], a[2]);
}
function bury(s, Z, D) { // une dépouille que personne ne voit plus rejoint les restes de l'anneau : entière, ses os et sa peau ; dévorée, ses os ; dépecée par le héros, rien
  for (const i of D) {
    const n = getNpc(s, i, N), f = n.bitFlags, e = s.ext[i]; if (inView(s, n.gridX, n.gridY, GO.pad)) continue; const q = Z.p.r[((e.grp - GID) >> 5) - 1], S = pvpSheet(e.kind || ['wolf', 'boar', 'bear'][n.beastVar & 3]);
    if (q && S && (f & FL.CARCASS || (f & FL.DEAD && (e.eaten | 0) >= 20))) { pvpCamps.drop(q, 'bones'); if (f & FL.CARCASS && S.loot[0] && S.loot[0] !== 'bones') pvpCamps.drop(q, S.loot[0]); } pvpCamps.vacate(s, i);
  }
}
function stow(s, Z, M, ok) { // rentrent dans les nombres les groupes que ok accepte et que personne ne voit
  let k = 0;
  for (const q of pvpCamps.rows(Z)) if (q.r[1] & AWAY) { const L = M.get(pvpCamps.gid(q.z, q.j)) || []; if (!unseen(s, L) || !ok(L)) continue; for (const i of L) pvpCamps.vacate(s, i); q.r[1] &= ~AWAY; k += L.length; }
  const a = Z.p.ap, L = M.get(GID); if (a[3] & AWAY && L && unseen(s, L) && ok(L)) { for (const i of L) pvpCamps.vacate(s, i); a[3] &= ~AWAY; k++; }
  return k;
}

function advance(s, M, S) { // au-delà de la bulle fine, la routine ne mène personne : ceux qui sont loin de leur but avancent ici ; la brume, elle, brouille la piste
  const p = hero(s), px = p.gridX, py = p.gridY;
  for (const [a, b] of s.pvm || []) { const A = M.get(a), B = M.get(b); if (A && B) { const n = getNpc(s, B[0], N), x = n.gridX, y = n.gridY, d = s.ext[A[0]].den; if (Math.hypot(d[0] - x, d[1] - y) > 4) for (const i of A) settle(s, i, x, y); } } // la proie bouge : on la suit
  for (const L of M.values()) for (const i of L) {
    const n = getNpc(s, i, N), e = s.ext[i], x = n.gridX, y = n.gridY, tx = e.den[0], ty = e.den[1], d = Math.hypot(tx - x, ty - y), m = S.mouths.find((q) => Math.hypot(x - q.x, y - q.y) < STRAIT.FOG);
    if (m && !(n.bitFlags & FL.COMBAT)) { if (s.th) delete s.th[i]; e.calm = s.tick + 600; strike.rout(s, i, m.x, m.y); }
    if ((Math.abs(x - px) <= GO.bubble && Math.abs(y - py) <= GO.bubble) || d < 6 || n.bitFlags & FL.COMBAT) continue;
    const a0 = Math.atan2(ty - y, tx - x), k = i & 1 ? 1 : -1, v = e.boss ? GO.wing : GO.pace; // tout droit, sinon en biais, sinon de côté : chacun contourne l'obstacle par sa main
    for (const da of [0, 0.7 * k, -0.7 * k, 1.5 * k, 2.1 * k]) { const at = bring.free(s, Math.round(x + Math.cos(a0 + da) * v), Math.round(y + Math.sin(a0 + da) * v)); if (!at || Math.hypot(tx - at[0], ty - at[1]) > (Math.abs(da) > 1 ? d + v : d - 1)) continue;
      setNpc(s, i, { gridX: at[0], gridY: at[1], bitFlags: getNpc(s, i, N).bitFlags & ~FL.ASLEEP }); zoneGraph.stamp(s, i); break; }
  }
}

function march(s, Z, P, M, who = '') { // une heure sur trois, le plus proche ennemi d'un groupe que le héros côtoie vient chez lui ; la nuit, l'apex choisit sa proie ; who : 'camp' ou 'apex' : sans tirer au sort (essais)
  const h = hash2D(s.day * 24 + ((s.minute / 60) | 0), 71, s.seed ^ 0x2b7) >>> 0, p = hero(s), R = pvpCamps.rows(Z).filter((q) => q.r[1] & AWAY).map((q) => ({ ...q, ...pvpCamps.post(P, q.z, q.j, q.r), c: pvpSheet(q.r[0]).camp, L: M.get(pvpCamps.gid(q.z, q.j)) || [] })).filter((q) => q.L.length);
  const a = Z.p.ap, T = who !== 'camp' && pvpApex.night(s.minute / 60) && a[0] >= pvpApex.AP.weak && (who || (h >>> 5) % GO.prowl === 0) ? R.filter((q) => q.z >= 3 && q.c !== CAMP.MONSTER).sort((q, r) => Math.hypot(q.x - a[1], q.y - a[2]) - Math.hypot(r.x - a[1], r.y - a[2]))[0] : null;
  if (T) { const A = M.get(GID) || (a[3] & AWAY ? [] : placeApex(s, Z)); if (A && A.length) { settle(s, A[0], T.x, T.y); a[3] |= 1; s.pvm = [[GID, pvpCamps.gid(T.z, T.j)]]; return; } }
  if (!who && h % GO.odds) return;
  const V = R.filter((q) => near(p, q.x, q.y, 40)).sort((q, r) => Math.hypot(q.x - p.gridX, q.y - p.gridY) - Math.hypot(r.x - p.gridX, r.y - p.gridY))[0]; if (!V) return;
  const f = (q) => pvpCamps.force(q.z, q.r), d = (q) => Math.hypot(q.x - V.x, q.y - V.y), awake = (q) => [0, 45].every((m) => scheduleAct(pvpSheet(q.r[0]).day, (s.minute + m) % 1440, 0, s.seed | 0) !== 'sleep');
  const E = pvpCamps.rows(Z).map((q) => ({ ...q, ...pvpCamps.post(P, q.z, q.j, q.r), c: pvpSheet(q.r[0]).camp, L: M.get(pvpCamps.gid(q.z, q.j)) || [] })).filter((q) => q.c !== V.c && d(q) < GO.march && pvpCamps.adults(q.r) && f(q) > f(V) * 0.6 && awake(q)).sort((q, r) => d(q) - d(r))[0]; if (!E) return;
  if (!E.L.length && !(E.L = place(s, E, P))) return; for (const i of E.L) settle(s, i, V.x, V.y); s.pvm = [[pvpCamps.gid(E.z, E.j), pvpCamps.gid(V.z, V.j)]]; // encore dans les nombres : il sort à son gîte et se met en route
}
function recall(s, Z, P, M) { // l'heure passée, chacun retrouve son gîte, l'apex sa cour
  for (const q of pvpCamps.rows(Z)) if (q.r[1] & AWAY) { const at = pvpCamps.post(P, q.z, q.j, q.r); for (const i of M.get(pvpCamps.gid(q.z, q.j)) || []) settle(s, i, at.x, at.y); }
  const A = M.get(GID), a = Z.p.ap, c = pvpApex.cit(s); if (A) { settle(s, A[0], c.x, c.y); if (Math.hypot(a[1] - c.x, a[2] - c.y) < c.r) pvpApex.home(s, Z); }
}

export const pvpNear = {
  GO, bands, march,
  hour(s, G, Z, h) {
    if (s.playerIdx < 0 || s.combat || !anyOut(Z)) return 0; const M = bands(s), P = pvpCamps.plan(s, G); read(s, Z, M);
    const at = (g) => { const L = M.get(g); if (!L) return null; const n = getNpc(s, L[0], N); return [n.gridX, n.gridY]; }, J = (s.pvm || []).filter(([a, b]) => { const p = at(a), q = at(b); return p && q && Math.hypot(p[0] - q[0], p[1] - q[1]) < GO.near; }); s.pvm = null;
    recall(s, Z, P, M); bury(s, Z, M.dead); const k = stow(s, Z, M, () => true), row = (g) => pvpCamps.rows(Z).find((q) => pvpCamps.gid(q.z, q.j) === g && !(q.r[1] & AWAY) && q.r.length > HEAD);
    for (const [a, b] of J) { const q = row(b), e = a === GID ? null : row(a); if (q && a === GID && !(Z.p.ap[3] & AWAY)) pvpApex.eat(s, Z, h, { ...q, ...pvpCamps.post(P, q.z, q.j, q.r) }); else if (q && e) pvpCamps.clash(s, Z, h, e, q); } // arrivés chez l'ennemi, mais personne pour le voir : la rixe se joue en nombres
    pvpCamps.tally(Z); return k;
  },
  min(s, G, Z) {
    if (s.playerIdx < 0) return 0; const p = hero(s), seed = seedOf(s), I = pvpOf(seed), here = near(p, I.cx, I.cy, I.r * 1.2 + GO.reach); if (!here && !anyOut(Z)) return 0;
    const P = pvpCamps.plan(s, G), M = bands(s), far = (x, y) => !near(p, x, y, GO.far); read(s, Z, M); if (!s.combat) bury(s, Z, M.dead);
    if (!s.combat) stow(s, Z, M, (L) => !L.length || far(...s.ext[L[0]].den)); // le gîte, ou le but de qui est en marche
    if (here) {
      for (const q of pvpCamps.rows(Z)) if (!(q.r[1] & AWAY) && q.r.length > HEAD) { const at = pvpCamps.post(P, q.z, q.j, q.r); if (near(p, at.x, at.y, GO.reach)) place(s, q, P); }
      const a = Z.p.ap; if (a[0] > 0 && !(a[3] & AWAY) && near(p, a[1], a[2], GO.reach)) placeApex(s, Z);
      if (!s.combat) { const B = bands(s); if ((s.minute | 0) % 60 === GO.at) march(s, Z, P, B); advance(s, B, straitOf(seed)); }
    }
    pvpApex.near(s, G, Z, here); pvpCamps.tally(Z); return 1;
  }
};

const might = (s, i) => { const n = getNpc(s, i, O); return n.hp * (n.level + 4); };
pvpNear.scan = (s, eco, list) => {
  const L = list.filter((i) => s.ext[i] && s.ext[i].pvc !== undefined && getNpc(s, i, N).bitFlags & FL.ALIVE); if (!L.length) return;
  const F = new Map(); for (const i of L) F.set(s.ext[i].grp, (F.get(s.ext[i].grp) || 0) + might(s, i));
  for (const i of L) {
    const n = getNpc(s, i, N), e = s.ext[i], o = eco[i]; if (o && o.st === 'eat' && !isPredator(n, e)) delete eco[i]; // un troll, un golem ne mangent pas les morts
    if (n.bitFlags & (FL.COMBAT | FL.FLEE | FL.ASLEEP) || !(n.stage | 0) || (o && (o.st === 'flee' || (o.st === 'chase' && getNpc(s, o.tg, O).bitFlags & FL.ALIVE))) || (s.th && s.th[i] && s.th[i].st >= 2)) continue;
    const x = n.gridX, y = n.gridY; let tg = -1, bd = GO.see + 1; for (const j of L) if (s.ext[j].pvc !== e.pvc) { const q = getNpc(s, j, O), d = Math.max(Math.abs(q.gridX - x), Math.abs(q.gridY - y)); if (d < bd) { bd = d; tg = j; } }
    if (tg < 0) continue; const q = getNpc(s, tg, O), qx = q.gridX, qy = q.gridY;
    if (n.hp < n.maxHp * GO.flee && !e.boss) { strike.rout(s, i, qx, qy); continue; }
    if (F.get(e.grp) * GO.bold < F.get(s.ext[tg].grp)) { if (bd <= HUNT.panic) strike.rout(s, i, qx, qy); continue; } // trop fort pour eux tous : ils décampent
    eco[i] = { st: 'chase', tg, t: s.tick + HUNT.chaseT }; if (!s.pvx || s.pvx < s.tick) { s.pvx = s.tick + 300; s.events.push({ t: 'zone', k: 'pvp_clash', z: getNpc(s, i, N).zone, a: i, b: tg, tick: s.tick }); }
  }
};
pvpNear.wild = (s, a, b) => { const p = s.ext[a] && s.ext[a].pvc, q = s.ext[b] && s.ext[b].pvc; return p !== undefined && q !== undefined && p !== q; };
