// www/src/haul.js — Les habitants et les objets déplacés (pur, headless, 0 aléa). Chaque objet a quelqu'un qui y tient (keeperOf : le
// marchand pour son étal, l'artisan pour ce qui borde son échoppe, le bourg pour un banc, toi pour ce qui est chez toi). Un habitant sait
// S'IL FAUT le bouger (mustMove : 1 plus à sa place, 2 il gêne une rue, une route, un seuil) et S'IL LE PEUT (canHaul : sa force contre le
// poids, heft.js). Ce qu'il soulève, il le rapporte dans ses bras (haul_tote.js) ; sinon il s'arc-boute et le ramène case par case ; il appelle un voisin, puis attend
// près de l'objet et te demande un coup de main (pousse avec lui : vos forces s'ajoutent). Sans chemin, il le range sur le bas-côté.
// Loin du héros, les bourgs rangent en quelques heures. Et ils RÉAGISSENT : bousculer sous ses yeux ce qu'un habitant a posé le fâche,
// déplacer le bien du bourg fait gronder un témoin, 3 objets dérangés le même jour (un étal compte double) = tapage puni (repute : disorder).
// Événement obj_react { kind: mine | public | mess | haul | help | heavy | blocked | move | done | thanks, idx, id, k, x, y, to }.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js'; import { getCell } from './grid.js';
import { SETTLEMENTS, TC, townCell } from './settlement.js';
import { transientOf } from './climate.js';
import { addOpinion } from './npc_bonds.js'; import { inParty } from './relations.js';
import { commit, placeAt, witnesses } from './repute.js'; import { reactOf } from './npc_react.js';
import { MOVE, objById, displaced, canRest, shift, kgOf, crew } from './movables.js';
import { HEFT, objInfo, effort, gripOf, strain, forceOf } from './heft.js'; import { armsJob, armsWork, armsDrop } from './haul_tote.js'; import { ownerOf } from './owner.js'; import { closesPass } from './pass_keep.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, NEAR = MATH_CAPS.NEAR_M / MATH_CAPS.CELL_M, D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const BUSY = FL.PLAYER | FL.COMBAT | FL.PRISON | FL.FLEE | FL.DEAD | FL.CARCASS | FL.ASLEEP | FL.BEAST;
// own : cases entre un objet et le poste / la maison de qui y tient ; see : d'où on le remarque ; reach : jusqu'où on va le chercher ; jobs :
// rangements à la fois ; pace : pas par case ; far : minutes avant qu'un bourg range sans témoin ; mess : seuil du tapage ; wait, ask, quit : patience.
export const HAUL = Object.freeze({ own: 5, see: 7, reach: 22, jobs: 2, pace: 9, far: 180, mess: 3, wait: 60, ask: 900, quit: 900, late: 50 });
const K = (x, y) => (((x & 0xffff) << 16) | (y & 0xffff)) >>> 0, DOORS = new Set();
for (const t of SETTLEMENTS) for (const l of t.lots) DOORS.add(K(l.door[0], l.door[1]));
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const lane = (x, y) => { const c = townCell(x, y); return c === TC.STREET || c === TC.ROAD || c === TC.GATE || DOORS.has(K(x, y)); };
const st = (s) => { const T = transientOf(s); return T.haul || (T.haul = { jobs: new Map(), who: new Map(), keep: new Map(), mess: {}, said: {} }); };
const poke = (s, i) => { const r = s.rt && s.rt[i]; if (r) r.act = ''; }; // npc_routine refait son plan au pas suivant
const fit = (s, i) => (getNpc(s, i, N).bitFlags & (FL.ALIVE | BUSY)) === FL.ALIVE && !reactOf(s, i);
function say(s, kind, idx, o, to = -1) { const H = st(s), key = kind + idx; if ((H.said[key] | 0) > s.tick) return; H.said[key] = s.tick + 80; s.events.push({ t: 'obj_react', kind, idx, id: o.id, k: o.k, x: o.x, y: o.y, to, tick: s.tick }); }

// Qui tient à cet objet ? { who (habitant, -1 sinon), town, kind : self (à toi) | person | town (bien commun) | none (à personne) }.
// Jugé sur les lieux, une fois par jour. keeperOf.hook(s, o) passe avant s'il nomme quelqu'un : la propriété réelle (owner.js).
export function keeperOf(s, o) {
  const H = st(s), c = H.keep.get(o.id); if (c && c.day === s.day) return c;
  const tn = placeAt(o.hx, o.hy), own = s.soc && s.soc.own, hook = !o.st && keeperOf.hook ? keeperOf.hook(s, o) : null; let out = null;
  if (hook) out = { who: hook.who, town: hook.town ?? tn, kind: hook.kind };
  else if (o.st) { const w = o.st.owner; out = w >= 0 && w !== s.playerIdx ? { who: w, town: tn, kind: 'person' } : { who: -1, town: tn, kind: w === s.playerIdx ? 'self' : 'none' }; }
  else if (own && cheb(own[0], own[1], o.hx, o.hy) <= 2) out = { who: -1, town: tn, kind: 'self' };
  else {
    let best = -1, bd = HAUL.own + 1;
    for (let i = 0; i < s.npcCount; i++) {
      const e = s.ext[i]; if (i === s.playerIdx || !e || !e.home || e.follow || e.cart !== undefined) continue; // ni roulier ni cavalier : son « chez lui » est l'attelage qui stationne
      let d = 99; for (const a of [e.work, e.home, e.house]) if (a) d = Math.min(d, cheb(a[0], a[1], o.hx, o.hy));
      if (o.k === 'market_stall' && e.job === 'merchant') d -= 2; // l'étal est au marchand qui s'y tient
      if (d >= bd) continue;
      const n = getNpc(s, i, N); if ((n.bitFlags & (FL.ALIVE | FL.DEAD | FL.BEAST)) === FL.ALIVE && (n.ageLife & 7) >= 2 && n.faction === 1) { bd = d; best = i; }
    }
    out = best >= 0 ? { who: best, town: s.ext[best].town ?? tn, kind: 'person' } : { who: -1, town: tn, kind: tn >= 0 ? 'town' : 'none' };
  }
  out.day = s.day; H.keep.set(o.id, out); return out;
}
keeperOf.hook = (s, o) => { const w = ownerOf(s, { x: o.hx, y: o.hy }); return w.kind === 'person' || w.kind === 'self' ? w : null; }; // le vrai propriétaire du lieu (owner.js) ; sinon le voisin le plus proche

// Faut-il le bouger ? 0 non (à sa place, à toi, à personne, ou rangé là faute de mieux) ; 1 il n'est pas à sa place et quelqu'un y
// tient ; 2 il gêne le passage (rue, route, porte de ville, seuil d'une maison) : le premier habitant valide s'en charge.
const shuts = (s, o) => { const r = o.rec, k = o.x * 4096 + o.y; if (r.cp !== k) { r.cp = k; r.cv = closesPass(s, o.x, o.y); } return r.cv; }; // il ferme le seul passage (pass_keep.js) ; jugé une fois par place
export function mustMove(s, o) {
  if (!o.away || !o.rec || o.rec[4] & MOVE.GONE) return 0;
  if (lane(o.x, o.y) || shuts(s, o)) return 2;
  const k = keeperOf(s, o); return k.kind === 'self' || k.kind === 'none' || o.rec[4] & MOVE.KEPT ? 0 : 1;
}
// who (un être ou une équipe) le peut-il, sur un sol ordinaire ? Bilan de heft.effort { ok, need, have, short… }.
export const canHaul = (s, who, o) => effort(s, who, kgOf(s, o), 0.55 * objInfo(o.k).roll);
// L'ordre de rangement en cours de l'habitant i (lu par npc_routine comme une réaction : { act: 'haul', x, y, cx, cy, pace }), ou null.
export function haulOf(s, i) { const T = s.wt && s.wt.haul, j = T && T.who.get(i); return j ? (j.who === i ? j.ov : j.ov2) : null; }

function free(s, H, i) { // un adulte du pays, éveillé, dehors, que rien n'occupe
  const e = s.ext[i], r = s.rt && s.rt[i]; if (!e || !r || r.in || r.act === 'sleep' || s.tick - r.seen > 20 || H.who.has(i) || e.follow || e.cart !== undefined) return false;
  const n = getNpc(s, i, N); return (n.ageLife & 7) >= 2 && n.faction === 1 && fit(s, i) && !(s.th && s.th[i] && s.th[i].st >= 2);
}
function route(s, o, side) { // chemin de l'objet, case par case, vers sa place ; side : vers le bas-côté le plus proche
  const R = 16, W = 2 * R + 1, x0 = o.x, y0 = o.y, from = new Int16Array(W * W).fill(-2), q = [], key = (x, y) => (y - y0 + R) * W + (x - x0 + R);
  let end = -1; from[key(x0, y0)] = -1; q.push(key(x0, y0));
  for (let h = 0; h < q.length && q.length < 700 && end < 0; h++) {
    const k = q[h], x = (k % W) - R + x0, y = ((k / W) | 0) - R + y0;
    for (const [dx, dy] of D4) {
      const nx = x + dx, ny = y + dy, nk = key(nx, ny); if (Math.abs(nx - x0) > R || Math.abs(ny - y0) > R || from[nk] !== -2) continue;
      const why = canRest(s, o, nx, ny); if (why && why !== 'being') continue;
      from[nk] = k; q.push(nk);
      if (side ? !lane(nx, ny) && !closesPass(s, nx, ny, (a, b) => a === x0 && b === y0) : nx === o.hx && ny === o.hy) { end = nk; break; }
    }
  }
  const out = []; for (let k = end; k >= 0 && from[k] >= 0; k = from[k]) out.unshift((k % W) - R + x0, ((k / W) | 0) - R + y0);
  return out;
}
function stand(s, j, o) { // où se mettre : derrière l'objet (à l'opposé de sa prochaine case), sinon sur un côté ; jamais sur la case d'un attelage garé (il attendrait à deux pas)
  const dx = j.path[j.pi] - o.x, dy = j.path[j.pi + 1] - o.y, rig = s.wt && s.wt.cartAt; let c = [o.x, o.y];
  for (const [ax, ay] of [[-dx, -dy], [-dy, dx], [dy, -dx], [-dx - dy, dx - dy], [dy - dx, -dx - dy]]) if (!s.blocked(o.x + ax, o.y + ay) && !(rig && rig.get((o.x + ax) * 4096 + o.y + ay))) { c = [o.x + ax, o.y + ay]; break; }
  Object.assign(j.ov, { x: c[0], y: c[1], cx: o.x, cy: o.y }); poke(s, j.who);
}
function drop(s, H, j) { H.jobs.delete(j.id); if (j.arms) armsDrop(s, j); for (const i of [j.who, j.help]) if (i >= 0) { H.who.delete(i); poke(s, i); } }

function worker(s, H, o, k, need) { // celui qui y tient s'il l'a remarqué ; pour un bien commun ou un passage coupé, le plus proche (un garde d'abord)
  if (k.kind === 'person' && free(s, H, k.who)) {
    const n = getNpc(s, k.who, N), d = cheb(n.gridX, n.gridY, o.x, o.y);
    if (d <= HAUL.reach && (o.rec[4] & MOVE.SEEN || d <= HAUL.see || cheb(n.gridX, n.gridY, o.hx, o.hy) <= HAUL.see)) return k.who;
  }
  if (need < 2 && k.kind !== 'town') return -1;
  let best = -1, bd = 1e9;
  for (let i = 0; i < s.npcCount; i++) {
    if (i === s.playerIdx || !s.ext[i]) continue;
    const n = getNpc(s, i, P); let d = cheb(n.gridX, n.gridY, o.x, o.y); if (d > HAUL.see + 3 || (n.ageLife & 7) < 3 || !free(s, H, i)) continue;
    if (((s.ext[i].cls ?? n.primaryDisc) & 7) === 0) d -= 4;
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}
function helper(s, H, j, o, ef) { // les voisins libres et assez forts pour faire l'appoint, du plus fort au moins fort : le premier qui veut bien (haulOf.asks : bar_act.js)
  const L = [];
  for (let i = 0; i < s.npcCount; i++) {
    if (i === s.playerIdx || i === j.who || i === j.no || !s.ext[i]) continue;
    const n = getNpc(s, i, P); if (cheb(n.gridX, n.gridY, o.x, o.y) > HAUL.see + 5 || !free(s, H, i)) continue;
    const f = forceOf(s, i); if (f * HEFT.team >= ef.short) L.push([f, i]);
  }
  const b = L.sort((a, c) => c[0] - a[0]).slice(0, 3).find((x) => !haulOf.asks || haulOf.asks(s, j.who, x[1], o)); if (!b) return -1;
  j.ov2 = { act: 'haul', x: o.x, y: o.y, cx: o.x, cy: o.y, pace: HAUL.pace }; H.who.set(b[1], j); poke(s, b[1]); return b[1];
}

function assign(s, H, p) { // une fois par minute de jeu : qui, près du héros, va ranger quoi
  for (const r of displaced(s)) {
    if (H.jobs.size >= HAUL.jobs) return;
    if (H.jobs.has(r[0]) || r[4] & (MOVE.HELD | MOVE.GONE) || s.tick - (r.tk | 0) < 30 || r.no === s.day || cheb(r[1], r[2], p.gridX, p.gridY) > NEAR) continue;
    const o = objById(s, r[0]), need = mustMove(s, o); if (!need) continue;
    const w = worker(s, H, o, keeperOf(s, o), need); if (w >= 0) hire(s, H, o, w, need);
  }
}
function hire(s, H, o, w, need) { // w s'y met : dans ses bras s'il le soulève (haul_tote.js), sinon case par case
  const r = o.rec, arms = armsJob(s, w, o); let path = arms ? [] : route(s, o, 0), side = 0; if (!arms && !path.length && need === 2) { path = route(s, o, 1); side = 1; }
  if (!path.length && !arms) { r.no = s.day; say(s, 'blocked', w, o); return null; }
  const j = { id: o.id, who: w, help: -1, path, pi: 0, side, arms, x: o.x, y: o.y, t: s.tick, wait: 0, ask: 0, ov: { act: 'haul', pace: HAUL.pace, x: o.x, y: o.y, cx: o.x, cy: o.y }, ov2: null };
  if (!arms) stand(s, j, o); H.jobs.set(o.id, j); H.who.set(w, j); r[4] |= MOVE.SEEN; say(s, 'haul', w, o); return j;
}
haulOf.take = (s, i, o) => { const H = st(s); return !o.rec || o.rec[4] & (MOVE.HELD | MOVE.GONE) || o.rec.no === s.day || H.jobs.has(o.id) || H.who.has(i) ? null : hire(s, H, o, i, 2); }; // i trouve l'objet en travers de son chemin et s'en occupe (bar_act.js)

function work(s, H, j) { // un pas du rangement : venir au contact, s'arc-bouter, avancer l'objet d'une case, le suivre
  const o = objById(s, j.id); if (!o || !fit(s, j.who)) return drop(s, H, j);
  const r = o.rec, n = getNpc(s, j.who, N); if (j.arms) return armsWork(s, j, o, n, () => drop(s, H, j), say, poke);
  if (!r) { if (j.ask) { addOpinion(s, j.who, 3); say(s, 'thanks', j.who, o); } return drop(s, H, j); } // remis à sa place sans lui : c'est toi
  if (o.x !== j.x || o.y !== j.y) { // quelqu'un d'autre l'a bougé : celui qui attendait de l'aide suit, les autres laissent faire
    if (!j.ask) return drop(s, H, j);
    j.x = o.x; j.y = o.y; j.path = route(s, o, 0); j.pi = 0; if (!j.path.length) return drop(s, H, j);
    stand(s, j, o); j.ask = j.t = s.tick; return;
  }
  if (cheb(n.gridX, n.gridY, o.x, o.y) > 1) { if (s.tick - j.t > HAUL.quit) drop(s, H, j); return; }
  const nx = j.path[j.pi], ny = j.path[j.pi + 1], list = [j.who];
  const m = j.help >= 0 ? getNpc(s, j.help, P) : null, hd = m ? cheb(m.gridX, m.gridY, o.x, o.y) : 0, ok = m && fit(s, j.help); if (m && hd < (j.hd ?? 99)) { j.hd = hd; j.ht = s.tick; } // le voisin appelé : s'il n'approche plus (enfermé entre deux étals, retenu ailleurs), on en appelle un autre, une fois
  if (m) { if (!ok || (hd > 2 && s.tick - j.ht > HAUL.late && j.no === undefined)) { H.who.delete(j.help); poke(s, j.help); j.no = j.help; j.help = ok ? -1 : -2; j.hd = 99; } else if (hd <= 2) list.push(j.help); else if (s.tick - j.t < 300) return; }
  const ef = effort(s, list, kgOf(s, o), gripOf(getCell(s.grid, o.x, o.y), getCell(s.grid, nx, ny), objInfo(o.k).roll));
  if (!ef.ok) { // trop lourd : un voisin, sinon il reste là et demande (crew.extra : il pousse avec le héros)
    if (j.help === -1 && (j.help = helper(s, H, j, o, ef)) >= 0) { j.t = s.tick; say(s, 'help', j.who, o, j.help); return; }
    if (!j.ask) { j.ask = s.tick; say(s, 'heavy', j.who, o); } else if (s.tick - j.ask > HAUL.ask) { r.no = s.day; drop(s, H, j); }
    return;
  }
  if (s.tick - j.t < ef.ticks * 2 + 6) return;
  const why = canRest(s, o, nx, ny);
  if (why === 'being') { // quelqu'un sur le chemin : lui-même (il se replace), un passant (il attend, puis le dit)
    if (list.some((i) => { const m = getNpc(s, i, P); return m.gridX === nx && m.gridY === ny; })) stand(s, j, o); else if (++j.wait === HAUL.wait) say(s, 'move', j.who, o);
    if (s.tick - j.t > HAUL.quit) { r.no = s.day; drop(s, H, j); } return;
  }
  if (why) { j.path = route(s, o, j.side); j.pi = 0; if (!j.path.length) { r.no = s.day; say(s, 'blocked', j.who, o); return drop(s, H, j); } stand(s, j, o); j.t = s.tick; return; }
  const px = o.x, py = o.y, wx = n.gridX, wy = n.gridY;
  shift(s, o, nx, ny, j.who); for (const i of list) strain(s, i, ef.ratio);
  j.pi += 2; j.t = s.tick; j.wait = 0; j.ask = 0; j.x = nx; j.y = ny;
  if (j.pi >= j.path.length) { if (j.side && o.rec) o.rec[4] |= MOVE.KEPT; say(s, 'done', j.who, o); return drop(s, H, j); }
  Object.assign(j.ov, { x: px, y: py, cx: nx, cy: ny }); poke(s, j.who);
  if (list.length > 1) { Object.assign(j.ov2, { x: wx, y: wy, cx: nx, cy: ny }); poke(s, j.help); }
}

function tidyFar(s, H, p) { // une fois par heure, loin du héros : le bourg range ce qu'il peut porter ; au-delà du plafond, le plus ancien rentre
  const L = displaced(s);
  for (let q = L.length - 1; q >= 0; q--) {
    const r = L[q]; if (cheb(r[1], r[2], p.gridX, p.gridY) <= NEAR || H.jobs.has(r[0]) || r[4] & (MOVE.HELD | MOVE.GONE)) continue; // porté, ou dans un sac (obj_use.js)
    const o = objById(s, r[0]), over = L.length > MOVE.cap && q === 0, k = keeperOf(s, o); let who = k.who;
    if (!over && (!mustMove(s, o) || s.tick - (r.tk | 0) < HAUL.far * 10)) continue;
    if (!over) { // les deux plus forts du lieu (celui qui y tient d'abord) y suffisent-ils ?
      const two = k.who >= 0 ? [k.who] : [], f = two.map((i) => forceOf(s, i));
      for (let i = 0; i < s.npcCount && k.town >= 0; i++) {
        const e = s.ext[i]; if (!e || e.town !== k.town || i === k.who) continue;
        const v = forceOf(s, i); if (two.length < 2) { two.push(i); f.push(v); } else if (v > f[1] && k.who < 0 && v > f[0]) { two[1] = two[0]; f[1] = f[0]; two[0] = i; f[0] = v; } else if (v > f[1]) { two[1] = i; f[1] = v; }
      }
      if (!two.length || !canHaul(s, two, o).ok) continue;
      who = two[0];
    }
    if (!canRest(s, o, o.hx, o.hy)) shift(s, o, o.hx, o.hy, who, 1);
  }
}

// Écoute des événements du cœur (s.taps) : ce que le héros ou les siens déplacent sous les yeux de quelqu'un.
export function feedHaul(s, evs) {
  for (const ev of evs) {
    if (ev.t !== 'obj_move' || ev.far || ev.home || !(ev.by === s.playerIdx || (ev.by >= 0 && inParty(s, ev.by)))) continue;
    const o = objById(s, ev.id), r = o && o.rec; if (!r) continue;
    const H = st(s), k = keeperOf(s, o); r[4] = (r[4] | MOVE.HERO) & ~MOVE.KEPT;
    if (k.kind === 'self' || k.kind === 'none') continue;
    const W = witnesses(s, ev.x, ev.y); if (!W.length) continue;
    const D = H.mess[k.town] || (H.mess[k.town] = { n: 0, ids: new Set(), done: 0 }), first = !D.ids.has(o.id);
    r[4] |= MOVE.SEEN; if (!first) continue;
    D.ids.add(o.id); D.n += o.k === 'market_stall' ? 2 : 1;
    if (k.kind === 'person' && W.includes(k.who)) { addOpinion(s, k.who, -3); say(s, 'mine', k.who, o); } else say(s, 'public', W[0], o);
    if (D.n >= HAUL.mess && !D.done) { D.done = 1; commit(s, 'disorder', ev.x, ev.y, { town: k.town, wit: W.slice(0, 3) }); say(s, 'mess', W[W.length - 1], o); }
  }
}

// À poser une fois (sim_core.installSim) : l'écoute, et l'aide de l'habitant qui attendait un coup de main (movables.crew).
export function installHaul(s) {
  if (!s.taps.includes(feedHaul)) s.taps.push(feedHaul);
  crew.extra = (s2, idx, o) => { const j = s2.wt && s2.wt.haul && s2.wt.haul.jobs.get(o.id); if (!j || !j.ask) return null; const n = getNpc(s2, j.who, N); return cheb(n.gridX, n.gridY, o.x, o.y) <= 1 ? j.who : null; };
  return s;
}
// Un pas de simulation (clk : 1 nouvelle minute, 2 nouveau jour). Retourne le nombre de rangements en cours.
export function stepHaul(s, clk) {
  if (s.playerIdx < 0) return 0;
  const H = st(s); if (clk === 2) { H.mess = {}; H.keep.clear(); H.said = {}; }
  if (s.combat || (!H.jobs.size && !displaced(s).length)) return H.jobs.size;
  const p = getNpc(s, s.playerIdx, P);
  if (clk) { assign(s, H, p); if (s.minute % 60 === 0) tidyFar(s, H, p); }
  for (const j of [...H.jobs.values()]) work(s, H, j);
  return H.jobs.size;
}
