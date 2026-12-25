// www/src/train_life.js — Qui s'exerce, et quand (pur, 0 DOM/Three/aléa). Un but du cerveau commun (mind_goals : chooseGoal.more) et deux verbes
// (mind_verbs : runStep.more). S'exercer : les plus décidés (courage, métier des armes, peu de paresse), un jour sur deux, l'ouvrage fini,
// au poste de leur bourg. Dresser : pas de mannequin ni de cible chez eux ? ils en montent un avec deux planches du bourg, et réparent celui
// qui tombe en morceaux. Les brigands s'exercent dans leur camp (leur routine passe par driveNpc.more), les soldats à l'heure de
// l'exercice (drill.js). Loin du héros tout se résume, avec le même gain. Transitoire : s.wt.trn (postes tenus, chantiers d'un jour).
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { runStep } from './mind_verbs.js';
import { chooseGoal } from './mind_goals.js';
import { mindLine, driveNpc } from './mind.js';
import { inBubble, sparse } from './mind_go.js';
import { townTake, stockOf } from './economy.js';
import { placeModule, repairModule } from './building.js';
import { canBuildAt } from './build_world.js';
import { famOf } from './fight_style.js';
import { weaponBase } from './combo.js';
import { roomAt } from './interiors.js';
import { solidAt, occupantAt } from './collide.js';
import { TRAIN, POST_FR, kindFor, discFor, findPost, postOf, postsNear, standAt, takePost, leavePost, inPlace, trainMinute, trainHit, spentToday, lesson, holder } from './train.js';
import { discLevel, gainXp } from './disciplines.js';

const FL = MATH_CAPS.FLAGS, N = {}, H = {};
// keen : part de volonté qu'il faut ; from, to : heures ; late : heure où l'on peut quitter l'ouvrage ; far : cases du logis au poste ;
// rig : minutes pour en dresser un ; fix : minutes pour le réparer ; low : usure (part des PV) qui le demande ; planks : ce qu'il coûte au
// bourg ; spare : planches qu'on lui laisse ; most : postes dressés par les habitants sur l'île ; camp : par les brigands ; quiet : cases du héros
export const TLIFE = Object.freeze({ keen: 0.5, from: 7, to: 20.5, late: 16, far: 45, rig: 90, fix: 20, low: 0.3, planks: 2, spare: 6, most: 30, camp: 8, cap: 200, quiet: 40 });
const ARMS = /^(guard|scout|hunter)$/, FREE = /^(work|wander|social)$/;
const SAY = { train: ['Je vais me faire la main. Une heure par jour, pas plus : ça rentre lentement.', 'Je vais taper sur de la paille. Un jour, ça me sauvera la peau.', 'Je m\'exerce un peu tous les deux jours. Je ne serai pas toujours le plus faible.'],
  rig: ['Il n\'y a rien ici pour s\'exercer. Je m\'en occupe.'] };
const mark = (s, i) => (hash2D(getNpc(s, i, H).entityId | 0, 0x7ea1, s.seed) >>> 0);
export const tag = (s, i) => 'tr_' + famOf(weaponBase(s, i));

// Son envie de s'exercer, une fois pour toutes (0..1 environ) : courage, métier des armes, paresse, et sa part à lui.
export function keenOf(s, i, W) { return W.brave * 0.55 + (ARMS.test(W.role) ? 0.3 : 0) - W.sloth * 0.25 + ((mark(s, i) % 100) / 100 - 0.5) * 0.4; }
// Où il a sa place : un habitant au poste de son bourg ou à celui du héros, un brigand dans son camp.
const mine = (s, i, e) => (p) => (p.town >= 0 ? p.town === e.town : !!p.st && p.st.owner === s.playerIdx);
const outlaw = (s) => (p) => p.town >= 100 || (p.town < 0 && !!p.st && p.st.owner !== s.playerIdx);
const mustFix = (p) => !!p.st && p.st.hp < p.st.max * TLIFE.low;

function wants(s, i, act, W) {
  const h = s.minute / 60; if (!FREE.test(act) || h < TLIFE.from || h > TLIFE.to) return null;
  const e = s.ext[i], M = chooseGoal.mem(s, i); if (!e || !e.home || M.train === s.day || (act === 'work' && h < TLIFE.late && !ARMS.test(W.role))) return null;
  const n = getNpc(s, i, N); if ((n.ageLife & 7) !== 3 || ((mark(s, i) >>> 8) + s.day) & 1 || n.fatigue > 150 || n.hunger > 140 || n.hp < n.maxHp * 0.75 || n.injuryFlags & 63) return null;
  const k = keenOf(s, i, W); if (k < TLIFE.keen) return null;
  const kind = kindFor(s, i), sc = 46 + Math.min(8, (k - TLIFE.keen) * 20), o = { min: 90, mem: 'train' }, step = { k: 'train', o: tag(s, i), kind, n: 45 + (mark(s, i) >>> 4) % 16 };
  const near = sparse(s, () => findPost(s, i, kind, e.home[0], e.home[1], TLIFE.far, mine(s, i, e))); if (near) return { k: 'train', sc, S: [step], o };
  M.train = s.day; // rien de libre : il y repensera un autre jour
  const at = rigSite(s, e, kind); return at ? { k: 'rig', sc, S: [{ k: 'rig', kind, x: at[0], y: at[1], face: at[2] }, step], o: { min: 240 } } : null;
}

// --- dresser un poste ---
const postCount = (s, f) => { let k = 0; for (const st of s.structures) if ((st.kind === 'dummy' || st.kind === 'target') && !st.broken && !st.taken && f(st)) k++; return k; };
function rigSite(s, e, kind) { // où le dresser dans son bourg : [x, y, face], ou null (il y en a un, plus de planches, trop de monde dessus)
  const T = e.town >= 0 ? SETTLEMENTS[e.town] : null, B = takePost.book(s), now = s.day * 1440 + s.minute; if (!T || !(T.r > 0) || s.structures.length >= TLIFE.cap) return null;
  const R = B.rig || (B.rig = {}); if (R[e.town] > now - 480 || postsNear(s, T.x, T.y, T.r + 12, kind).some((p) => p.town === e.town)) return null;
  if (stockOf(s, e.town, 'plank') < TLIFE.planks + TLIFE.spare || postCount(s, (st) => st.town !== undefined) >= TLIFE.most) return null;
  R[e.town] = now; return sparse(s, () => spotFor(s, Math.round(T.x), Math.round(T.y), 4, Math.round(T.r) + 4, kind, canBuildAt));
}
function spotFor(s, X, Y, r0, r1, kind, ok) { // en couronne autour de (X, Y), tourné vers le milieu : on frappe et on tire vers l'extérieur
  for (let r = r0; r <= r1; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue; const x = X + dx, y = Y + dy; if (!ok(s, x, y) || roomAt(x, y)) continue;
    const f = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 3 : 1) : dy > 0 ? 2 : 0, p = { kind, x, y, fx: [0, 1, 0, -1][f], fy: [1, 0, -1, 0][f] };
    if (!solidAt(s, x + p.fx, y + p.fy) && standAt(s, -1, p)) return [x, y, f];
  }
  return null;
}
function raise(s, i, kind, x, y, face, town) {
  const k = s.events.length, r = placeModule(s, i, kind, x, y, { free: true, face }); if (!r.ok) return null;
  const st = s.structures[r.sidx - 1]; if (town >= 0) st.town = town; for (let q = k; q < s.events.length; q++) if (s.events[q].t === 'placed') s.events[q].by = i;
  s.events.push({ t: 'train_built', idx: i, kind, x, y, town: town ?? -1, tick: s.tick }); return st;
}
function rig(s, i, m, st, now, n, e, near) { // il va à l'endroit, plante le poteau, garnit de paille
  const R = runStep; m.c = [st.x, st.y]; const g = R.reach(s, i, m, st.x, st.y, 1); if (g <= 0) return g;
  if (n.gridX === st.x && n.gridY === st.y) return -1;
  if (near && R.beat(m, now)) R.gesture(s, i, 'env', 'mend', 'house', st.x, st.y);
  if (R.busy(m, now, TLIFE.rig) || occupantAt(s, st.x, st.y) >= 0) return 0; // quelqu'un se tient là : il attend qu'il se pousse
  if (!townTake(s, e.town, 'plank', TLIFE.planks)) return -1;
  if (raise(s, i, st.kind, st.x, st.y, st.face, e.town)) return 1; townTake(s, e.town, 'plank', -TLIFE.planks); return -1;
}

// --- s'exercer ---
function train(s, i, m, st, now, n, e, near) {
  if (near && s.rt && s.rt[i] && s.rt[i].act !== 'work') return 0; // de guet, à l'office, au banquet, à la taverne : sa routine le tient ailleurs, il ne garde pas la place
  const R = runStep; let p = st.id ? postOf(s, st.id) : null;
  if (!p || !m.a || (m.wait > 6 && !m.t)) { const f = sparse(s, () => findPost(s, i, st.kind, e.home[0], e.home[1], TLIFE.far, mine(s, i, e))); if (!f) return st.done ? 1 : -1; p = f.p; st.id = p.id; m.a = f.at; m.wait = 0; } // la place est prise, ou le poste est tombé : un autre
  const h = holder(s, p.id); if (h >= 0 && h !== i) { st.id = null; return st.done ? 1 : 0; } if (Math.max(Math.abs(n.gridX - p.x), Math.abs(n.gridY - p.y)) <= 12) takePost(s, i, p); m.c = [p.x, p.y]; // il ne la garde qu'en arrivant
  const g = R.reach(s, i, m, m.a[0], m.a[1], 0); if (g <= 0) { m.lt = 0; return g; }
  if (mustFix(p) && !st.fix) { // trop abîmé pour servir : une planche du bourg, et il le remet d'aplomb
    if (near && now % 3 === 0) R.gesture(s, i, 'env', 'mend', 'house', p.x, p.y); if (R.busy(m, now, TLIFE.fix)) return 0; st.fix = 1; m.t = 0;
    if (p.town >= 0 && townTake(s, p.town, 'plank', 1)) { const v = e.inv || (e.inv = {}); v.plank = (v.plank | 0) + 1; repairModule(s, i, p.st.uid); if (!v.plank) delete v.plank; }
  }
  if (!m.t) m.t = now + st.n; const dt = m.lt ? Math.max(1, Math.min(5, now - m.lt)) : 1, r = trainMinute(s, i, p, dt); m.lt = now; st.done = (st.done | 0) + dt;
  if (near && r.ok) trainHit(s, i, p);
  if (r.ok && !r.broke && st.done < st.n) return 0; if (!r.broke) leavePost(s, i, p.id); return 1;
}

// --- brigands : dans la bulle du héros leur routine les mène au poste ; au loin, trainDay compte leur heure ---
function drive(s, i, n, r, act) {
  const x = drive.prev ? drive.prev(s, i, n, r, act) : null; if (x) return x;
  if (!(n.bitFlags & FL.HOSTILE) || n.bitFlags & FL.BEAST || (act !== 'wander' && act !== 'social')) return null;
  const B = takePost.book(s), O = B.by || (B.by = {}); let o = O[i] && B.on[O[i]];
  if (!o || o.i !== i || !o.at) { // un coup d'œil toutes les vingt minutes, chacun son jour
    delete O[i]; if (s.sub || (s.minute + i * 7) % 20 || ((mark(s, i) >>> 8) + s.day) & 1 || spentToday(s, i) >= TRAIN.cap || n.fatigue > 150) return null;
    const f = findPost(s, i, kindFor(s, i), r.hx, r.hy, 14, outlaw(s)) || findPost(s, i, 'dummy', r.hx, r.hy, 14, outlaw(s)); if (!f) return null;
    o = takePost(s, i, f.p, { at: f.at, c: [f.p.x, f.p.y] }); O[i] = f.p.id;
  }
  o.t = s.day * 1440 + s.minute; return { act: 'work', tx: o.at[0], ty: o.at[1], fx: o.c[0], fy: o.c[1], verb: tag(s, i) };
}

// Chaque minute (sim_core.simTick) : ceux que leur routine tient au poste (brigands), et les coups des soldats à l'exercice (drill.js).
export function stepTrain(s, clk) {
  if (!clk) return 0; const B = s.wt && s.wt.trn; let k = 0;
  if (B) for (const id in B.on) {
    const o = B.on[id]; if (s.day * 1440 + s.minute - o.t > TRAIN.keep) { delete B.on[id]; if (B.by) delete B.by[o.i]; continue; } if (!o.at) continue;
    const p = postOf(s, id); if (!p) { delete B.on[id]; delete B.by[o.i]; continue; } if (!inPlace(s, o.i, p)) continue;
    const r = trainMinute(s, o.i, p); k++; if (r.ok) trainHit(s, o.i, p); else { leavePost(s, o.i, id); delete B.by[o.i]; }
  }
  const h = s.day * 24 + ((s.minute / 60) | 0); if (s.bkr && s.minute % 30) for (const key in s.bkr) { const P = s.bkr[key]; if (P.h === h && P.m) for (const [j, q] of P.m) if (q.post) { const n = getNpc(s, j, N); if (n.gridX === q.x && n.gridY === q.y && takePost(s, j, q.post) && inBubble(s, n)) trainHit(s, j, q.post); } }
  return k;
}

// Chaque jour (sim_core.simDay) : l'heure d'hier des brigands qu'on n'a pas vus, et un camp sauvage qui se dresse un mannequin.
export function trainDay(s) {
  const y = s.day - 1, L = [], C = new Map(); let k = 0;
  for (let i = 0; i < s.npcCount; i++) { const f = s.dv.getUint32(i * 64 + 32, true), e = s.ext[i]; if ((f & (FL.ALIVE | FL.HOSTILE | FL.BEAST)) !== (FL.ALIVE | FL.HOSTILE) || !e || !e.home) continue; L.push(i); if (e.hearth && e.grp !== undefined) { const c = C.get(e.grp); if (c) c.push(i); else C.set(e.grp, [i]); } }
  const used = {};
  for (const i of L) { // un poste sert à huit hommes par jour, un jour sur deux chacun
    if (((mark(s, i) >>> 8) + y) & 1) continue; const e = s.ext[i], p = postsNear(s, e.home[0], e.home[1], 14).filter(outlaw(s)).find((q) => q.kind === kindFor(s, i)) || postsNear(s, e.home[0], e.home[1], 14, 'dummy').filter(outlaw(s))[0]; if (!p || (used[p.id] | 0) >= 8) continue;
    const t = e.trn, a = t && t[2] === y ? t[3] : 0, d = discFor(p.kind); used[p.id] = (used[p.id] | 0) + 1; gainXp.slow(s, i, d, lesson(discLevel(s, i, d), a, TRAIN.cap)); if (p.st) p.st.hp = Math.max(1, p.st.hp - 2); k++;
  }
  if (C.size && s.structures.length < TLIFE.cap && postCount(s, (st) => st.town === undefined && st.owner !== s.playerIdx) < TLIFE.camp) { // une bande par jour, tour à tour, loin des yeux du héros
    const G = [...C.values()], g = G[s.day % G.length], e = s.ext[g[0]], [hx, hy] = e.hearth, p = getNpc(s, s.playerIdx, H);
    if (g.length >= 3 && Math.max(Math.abs(p.gridX - hx), Math.abs(p.gridY - hy)) > TLIFE.quiet && !postsNear(s, hx, hy, 14).length) { const at = sparse(s, () => spotFor(s, hx, hy, 3, 6, 'dummy', (z, x, y2) => !solidAt(z, x, y2) && !((z.cellAt(x, y2) >>> 24) || (z.cellAt(x, y2) >> 10) & 3))); if (at) raise(s, g[0], 'dummy', at[0], at[1], at[2], undefined); }
  }
  return k;
}

function line(s, i, m) { const L = SAY[m.k]; return L ? L[(mark(s, i) >>> 12) % L.length] : line.prev ? line.prev(s, i, m) : ''; }
export function installTrain(s) { // une fois par monde (sim_core.installSim), après le cerveau et la discrétion (qui reposent leurs crochets)
  if (!chooseGoal.more.includes(wants)) chooseGoal.more.push(wants);
  Object.assign(runStep.more, { train, rig }); mindLine.chain(line);
  if (driveNpc.more !== drive) { drive.prev = driveNpc.more; driveNpc.more = drive; }
  return s;
}
Object.assign(installTrain, { wants, rigSite, spotFor, raise, holder, say: (p) => POST_FR[p.kind] });
