// www/src/hall_life.js — La vie des grandes salles (pur, 0 DOM/Three/aléa) : chacun y a sa place et ses heures. L'aubergiste tient son comptoir du
// matin au dernier client, le cuisinier sa marmite ; le prêtre officie à dix heures devant ceux du bourg qui viennent ce jour-là, puis prie, lit,
// compte le tronc ; un conteur prend le coin de l'âtre à la veillée ; le roi donne audience sur son trône, les siens à ses côtés, un sujet du
// bourg devant lui (le plus pauvre repart avec une aumône du trésor), et le soir la cour et ses invités soupent aux longues tables.
// Même chemin que le repas à la taverne (tavern_meal.js) : l'acte 'serve' mène au seuil, entre, marche jusqu'à la place, ressort. Un but
// personnel (mind.js), une alerte, le guet passent avant. Rien n'est sauvegardé : tout se relit du jour, de l'heure et du métier.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { ROOMS, roomAt, furnAt, roomByOut } from './interiors.js';
import { roomEnter, roomStay, roomLeave, pickSpot } from './room_walk.js';
import { occupied } from './npc_path.js';
import { stepNpcRoutines } from './npc_routine.js';
import { tradeOf } from './livelihood.js';
import { traitsOf } from './hero_traits.js';
import { CROWN, crownPay, freeAt } from './crown.js';
import { waypoint } from './mind_go.js';

const FL = MATH_CAPS.FLAGS, N = {}, INN = /^(tavern|tavern_port|inn)$/, HOLY = /^(temple|chapel)$/, COURT = /^(consort|prince|dowager)$/, AWAKE = /^(work|social|eat|wander|wake|shelter|drink)$/, CEREMONY = /^(office|mass|court|plead|feast|tell)$/, VOICE = /^(office|court|plead|tell)$/, NEAR = MATH_CAPS.NEAR_M / MATH_CAPS.CELL_M, Z = {};
// Heures [début, fin] ; mass : un habitant sur combien vient à l'office ; guests : invités du souper ; alms / poor : aumône du roi, à qui a moins ; early : on part pour l'office ; voice : minutes entre deux paroles dites tout haut ; rush : la salle est pleine, l'aubergiste ne quitte pas son comptoir ;
// peace : ce que l'office apporte au moral.
export const HALL_DAY = Object.freeze({ bar: [[6.5, 23]], cook: [[7.5, 14.5], [15.5, 21.5]], priest: [[7, 12], [13, 18.5]], office: [10, 11], mass: 6, court: [[10, 12], [15, 17]], feast: [18.2, 20.3], guests: 4, tell: [19.7, 22], alms: 3, poor: 10, peace: 4, early: 0.5, voice: 9, rush: [[11.5, 13.8], [18, 23]] });
const within = (h, L) => L.some(([a, b]) => h >= a && h < b), h32 = (a, b, s) => hash2D(a | 0, b | 0, (s.seed | 0) ^ 0x4a11) >>> 0;

// Les places d'une salle : { bar, tap, hearth, altar, read, trunk, king, side, plead, tables, pews }, chacune [x, y, meuble x, meuble y, usage].
const PLACES = new Map();
export function placesOf(rm) {
  if (PLACES.has(rm.id)) return PLACES.get(rm.id);
  const P = { bar: [], tap: [], hearth: [], altar: [], read: [], trunk: [], king: [], side: [], plead: [], tables: [], pews: [] }, open = (x, y) => roomAt(x, y) === rm && !furnAt(x, y) && !(x === rm.in[0] && y === rm.in[1]);
  const by = (it, use, L, back) => { const dx = Math.round(Math.sin(it.rot)), dy = Math.round(Math.cos(it.rot)); for (const k of back ? [-1, 1] : [1]) if (open(it.cx + dx * k, it.cy + dy * k)) { L.push([it.cx + dx * k, it.cy + dy * k, it.cx, it.cy, use]); return; } };
  for (const it of rm.items) {
    if (it.use === 'bar') by(it, 'bar', P.bar, true); else if (it.k === 'int_kegs') by(it, 'tap', P.tap); else if (it.use === 'hearth') by(it, 'hearth', P.hearth);
    else if (it.use === 'altar') by(it, 'altar', P.altar); else if (it.k === 'int_lectern') by(it, 'read', P.read); else if (it.use === 'chest') by(it, 'trunk', P.trunk);
    else if (it.use === 'seat') (it.k === 'throne_z5' ? (it.sc > 1 ? P.king : P.side) : HOLY.test(rm.type) ? P.pews : P.tables).push([it.cx, it.cy, it.cx, it.cy, 'seat']);
  }
  const T = rm.items.find((q) => q.k === 'throne_z5' && q.sc > 1); if (T) for (const d of [3, 2]) { const x = T.cx + Math.round(Math.sin(T.rot)) * d, y = T.cy + Math.round(Math.cos(T.rot)) * d; if (!P.plead.length && open(x, y)) P.plead.push([x, y, T.cx, T.cy, 'plead']); }
  PLACES.set(rm.id, P); return P;
}

// Ce que le jour décide pour chaque bourg : salles, officiant, conteur, invités et suppliants. Relu une fois par jour de jeu.
function dayOf(s) {
  const D = s._hl; if (D && D.day === s.day && D.n === s.npcCount) return D;
  const O = { day: s.day, n: s.npcCount, role: new Map(), T: new Map(), done: D ? D.done : new Set(), mass: new Map() }; s._hl = O;
  for (const r of ROOMS) if (r.in && (INN.test(r.type) || HOLY.test(r.type) || r.type === 'castle')) { const t = O.T.get(r.town) || O.T.set(r.town, { priest: -1, tell: -1, th: -1, guests: [], plead: [] }).get(r.town), k = INN.test(r.type) ? 'inn' : HOLY.test(r.type) ? 'holy' : 'castle'; if (!t[k] || r.type === 'temple') t[k] = r; }
  const ask = [];
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i], t = e && e.town !== undefined && O.T.get(e.town); if (!t || i === s.playerIdx || e.follow || e.cart !== undefined) continue;
    const n = getNpc(s, i, N); if (n.bitFlags & (FL.BEAST | FL.HOSTILE | FL.PLAYER) || !(n.bitFlags & FL.ALIVE) || (n.ageLife & 7) < 3) continue;
    const tr = tradeOf(s, i, n, e), own = e.house && roomAt(e.house[0], e.house[1]), at = e.work && roomByOut(e.work[0], e.work[1]), id = n.entityId, copper = n.copper | 0; let v = null;
    if (e.job === 'king' && t.castle) v = { k: 'king', rm: t.castle }; else if (COURT.test(e.job || '') && t.castle) v = { k: 'court', rm: t.castle, j: (t.nc = (t.nc | 0) + 1) - 1 };
    else if ((tr === 'innkeeper' || e.host || (tr === 'site' && e.job === 'merchant')) && // au relais de la route, le marchand du lieu tient la salle, un des siens la marmite
       ((own && INN.test(own.type)) || (at && INN.test(at.type)))) v = { k: 'bar', rm: own && INN.test(own.type) ? own : at };
    else if (e.craft === 'cuisinier' && at && INN.test(at.type)) v = { k: 'cook', rm: at }; else if (tr === 'site' && own && INN.test(own.type) && !t.ck && /^[56]$/.test(e.cls)) { t.ck = 1; v = { k: 'cook', rm: own }; }
    else if (tr === 'priest' && t.holy && (t.priest < 0 || own === t.holy)) { if (t.priest >= 0) O.role.delete(t.priest); t.priest = i; v = { k: 'priest', rm: t.holy }; }
    if (v) { O.role.set(i, v); continue; }
    if (!e.house || e.go || /^(soldier|watch|scout)$/.test(tr)) continue;
    const a = h32(id, s.day, s), T = traitsOf(s, i).temper.k;
    if (t.inn && /^(jovial|dreamy|curious|proud)$/.test(T) && a % 997 > t.th) { t.th = a % 997; t.tell = i; }
    if (t.holy && (a >>> 10) % HALL_DAY.mass < (T === 'pious' ? 4 : 1)) O.mass.set(i, 0);
    if (t.castle) { if (tr === 'mayor' || copper >= 15) t.guests.push([tr === 'mayor' ? -1 : a >>> 8, i]); ask.push([copper < HALL_DAY.poor ? 0 : 1, a >>> 4, i, t]); }
  }
  for (const t of O.T.values()) if (t.guests.length) t.guests = t.guests.sort((p, q) => p[0] - q[0]).slice(0, HALL_DAY.guests).map((q) => q[1]);
  ask.sort((p, q) => p[0] - q[0] || p[1] - q[1]); for (const q of ask) if (q[3].plead.length < 4) q[3].plead.push(q[2]); // quatre audiences par jour, les plus pauvres d'abord
  return O;
}

const taken = (s, i, rm, q) => { if (occupied(s, q[0], q[1], i) || (pickSpot.busy && pickSpot.busy(s, q[0], q[1]))) return true; const R = s.rt || []; for (let j = 0; j < R.length; j++) { const w = j !== i && R[j] && R[j].in && R[j].rw; if (w && w.rid === rm.id && w.to[0] === q[0] && w.to[1] === q[1]) return true; } return false; };
// Où i sert-il à cette minute ? { k, rm, L (places possibles, par préférence) } ou null.
export function serveAt(s, i, m = s.minute) {
  const e = s.ext[i], h = m / 60; if (!e || e.town === undefined || e.follow || e.go) return null;
  const D = dayOf(s), v = D.role.get(i), t = D.T.get(e.town), H = HALL_DAY, g = (rm, k, ...L) => { const Q = L.flat(1).filter(Boolean); return Q.length ? { k, rm, L: Q } : null; }; if (!t) return null;
  if (v) {
    const P = placesOf(v.rm);
    if (v.k === 'bar') return within(h, H.bar) ? g(v.rm, 'bar', m % 45 >= 37 && P.tap.length ? P.tap : P.bar, P.hearth) : null;
    if (v.k === 'cook') return within(h, H.cook) ? g(v.rm, 'cook', P.hearth, P.tap) : null;
    if (v.k === 'priest') {
      if (!within(h, H.priest)) return null;
      if (h >= H.office[0] && h < H.office[1]) { const a = P.altar[0], q = h < H.office[0] + 0.4 && P.read[0] ? P.read[0] : a && [a[0], a[1], 2 * a[0] - a[2], 2 * a[1] - a[3], 'preach']; return g(v.rm, 'office', [q]); }
      const S = [P.altar, P.read, P.trunk, P.altar].filter((q) => q.length); return S.length ? g(v.rm, 'priest', S[((m / 40) | 0) % S.length]) : null;
    }
    if (within(h, H.court)) return g(v.rm, 'court', v.k === 'king' ? P.king : P.side[v.j] ? [P.side[v.j]] : []);
    return h >= H.feast[0] && h < H.feast[1] ? g(v.rm, 'feast', P.tables) : null;
  }
  if (h >= H.office[0] - H.early && h < H.office[1] && D.mass.has(i) && t.holy) return g(t.holy, 'mass', placesOf(t.holy).pews);
  if (t.castle && h >= H.feast[0] && h < H.feast[1] && t.guests.includes(i)) return g(t.castle, 'feast', placesOf(t.castle).tables);
  if (t.castle && within(h, H.court) && D.T.get(CROWN.seat) === t) { const k = (h < 12 ? 0 : 2) + ((h - (h < 12 ? 10 : 15)) | 0); if (t.plead[k] === i && h % 1 < 0.92) return g(t.castle, 'plead', placesOf(t.castle).plead); }
  if (i === t.tell && h >= H.tell[0] && h < H.tell[1]) { const q = placesOf(t.inn).hearth[0]; return q ? g(t.inn, 'tell', [[q[0], q[1], 2 * q[0] - q[2], 2 * q[1] - q[3], 'tell']]) : null; }
  return null;
}

// Crochet npc_routine.habit (par-dessus la chope et le repas) : à ses heures de service, l'acte est 'serve'.
function hallAct(s, i, n, act) {
  const a = hallAct.prev ? hallAct.prev(s, i, n, act) : act; if (!AWAKE.test(a) && !(a === 'sleep' && s.minute >= 1290)) return a;
  const v = serveAt(s, i), r = s.rt && s.rt[i]; if (r) r.cer = v && (CEREMONY.test(v.k) || (v.k === 'bar' && within(s.minute / 60, HALL_DAY.rush))) ? 1 : 0; // une cérémonie passe avant une course (mind.driveNpc)
  return v && (a !== 'drink' || v.k !== 'mass') ? 'serve' : a;
}
function goTo(s, i, r, v) { // vise sa place (la première libre) ; garde la sienne tant qu'elle convient
  const w = r.rw, same = w && w.rid === v.rm.id && w.act === 'serve' && !w.out && v.L.some((q) => q[0] === w.to[0] && q[1] === w.to[1] && q[4] === w.use); if (same) return;
  const q = v.L.find((p) => !taken(s, i, v.rm, p)); if (!q) { if (!w || w.out) r.rw = null; return; }
  r.rw = { rid: v.rm.id, to: [q[0], q[1]], use: q[4], ix: q[2], iy: q[3], go: 1, t: 0, act: 'serve' };
}
// Crochet npc_routine.tavern : entrer, tenir sa place, ressortir ; sinon le repas et les chopes.
function hallStep(s, i, n, r, act) {
  const P = hallStep.prev, v = act === 'serve' ? serveAt(s, i) : null, here = r.in ? roomAt(n.gridX, n.gridY) : null;
  if (v && here === v.rm) { r.in = 2; r.sv = v.k; r.tvo = v.rm.out; r.dine = 0; goTo(s, i, r, v); if (n.bitFlags & FL.ASLEEP) setNpc(s, i, { bitFlags: n.bitFlags & ~FL.ASLEEP }); roomStay(s, i, n, r, 'eat'); if (r.rw && !r.rw.go) fruit(s, i, n, r, v); return true; } // 'eat' : il reste à sa place
  if (r.in === 2 && r.sv) {
    const e = s.ext[i]; if (act === 'drink') { r.sv = null; return P ? P(s, i, n, r, act) : false; }
    if (here && e.house && roomAt(e.house[0], e.house[1]) === here && /^(sleep|eat|shelter)$/.test(act)) { r.in = 1; r.sv = null; r.rw = null; r.sa = ''; return false; } // il loge ici : pas besoin de ressortir
    if (roomLeave.out(s, i, n, r, r.tvo || (here && here.out) || [r.hx, r.hy])) { r.sv = null; r.tvo = null; }
    return r.in === 2;
  }
  if (v && !r.in) {
    const o = v.rm.out, far = Math.max(Math.abs(n.gridX - o[0]), Math.abs(n.gridY - o[1])) > 10; // de loin, d'étape en étape par les rues
    if (far && (!r.hw || r.hwk !== v.rm.id || (n.gridX === r.hw[0] && n.gridY === r.hw[1]))) { r.hw = waypoint(s, n, o[0], o[1]); r.hwk = v.rm.id; }
    const q = far && r.hw ? r.hw : o; if (r.tx !== q[0] || r.ty !== q[1]) { r.tx = q[0]; r.ty = q[1]; r.fx = v.rm.in[0]; r.fy = v.rm.in[1]; r.face = 1; r.path = null; }
    if (!roomEnter.visit(s, i, n, r, v.rm, act)) return false; // en chemin, ou la porte est prise
    r.sv = v.k; r.tvo = v.rm.out; r.rw = null; goTo(s, i, r, v); s.events.push({ t: 'hall', idx: i, k: v.k, rid: v.rm.id, tick: s.tick }); return true;
  }
  return v || !P ? false : P(s, i, n, r, act);
}
hallStep.plan = (s, i, r) => {
  const v = r.act === 'serve' ? serveAt(s, i) : null; if (v) { r.tx = v.rm.out[0]; r.ty = v.rm.out[1]; r.fx = v.rm.in[0]; r.fy = v.rm.in[1]; r.face = 1; return true; }
  return hallStep.prev && hallStep.prev.plan ? hallStep.prev.plan(s, i, r) : false;
};

// Ce que la salle apporte : l'office apaise ceux qui y sont restés ; le roi fait l'aumône au plus pauvre, prise sur son trésor.
function fruit(s, i, n, r, v) {
  const h = s.minute / 60, D = s._hl;
  if ((v.k === 'mass' || v.k === 'office') && h > HALL_DAY.office[1] - 0.1 && r.msd !== s.day) {
    r.msd = s.day; setNpc(s, i, { moral: Math.min(255, (n.moral | 0) + HALL_DAY.peace) });
    const p = s.playerIdx; if (v.k === 'office' && p >= 0) { const q = getNpc(s, p, {}); if (roomAt(q.gridX, q.gridY) === v.rm) { setNpc(s, p, { moral: Math.min(255, (q.moral | 0) + HALL_DAY.peace * 2) }); s.events.push({ t: 'hall', idx: i, k: 'peace', rid: v.rm.id, tick: s.tick }); } }
  } else if (v.k === 'plead' && h % 1 > 0.8) {
    const key = s.day * 24 + (h | 0); if (D.done.has(key)) return; D.done.add(key); if (D.done.size > 16) D.done.delete(D.done.values().next().value);
    const R = s.w && s.w.rk, c = R && R.k >= 0 && (n.copper | 0) < HALL_DAY.poor ? crownPay(s, R, HALL_DAY.alms) : 0; if (c) setNpc(s, i, { copper: (n.copper | 0) + c, moral: Math.min(255, (n.moral | 0) + 6) });
    s.events.push({ t: 'hall', idx: i, k: c ? 'alms' : 'heard', rid: v.rm.id, tick: s.tick });
  }
}

// Chaque minute, près du héros : qui a son service dans une salle que le héros ne voit pas y est déjà (personne ne l'a vu marcher) ; s'il arrive
// de trop loin pour être simulé, il est déjà en chemin, au bord de ce que le héros peut voir. Ceux qu'on voit marchent d'eux-mêmes.
export function stepHalls(s) {
  const p = s.playerIdx; if (p < 0 || s.combat || !s.rt) return 0; const me = getNpc(s, p, Z), D = dayOf(s), cheb = (x, y) => Math.max(Math.abs(x - me.gridX), Math.abs(y - me.gridY)), hx = me.gridX, hy = me.gridY; let k = 0, L = null;
  for (const t of D.T.values()) for (const rm of [t.inn, t.holy, t.castle]) if (rm && cheb(rm.x, rm.y) < NEAR) L = L || new Set([...D.role.keys(), ...D.mass.keys(), ...t.guests, ...t.plead, t.tell]);
  if (!L) return 0; const inside = roomAt(hx, hy);
  if (inside && inside.hall && s.minute % HALL_DAY.voice === 0) for (const i of L) { // on l'entend : l'office, la sentence, la requête, l'histoire
    const r = s.rt[i], w = r && r.in && r.rw; if (w && !w.go && w.rid === inside.id && VOICE.test(r.sv) && (r.sv !== 'court' || D.role.get(i).k === 'king')) s.events.push({ t: 'hall', idx: i, k: r.sv, say: 1, rid: w.rid, tick: s.tick });
  }
  for (const i of L) {
    const v = i >= 0 && serveAt(s, i); if (!v || cheb(v.rm.x, v.rm.y) >= NEAR || (s.mind && s.mind[i] && !CEREMONY.test(v.k))) continue;
    const n = getNpc(s, i, N), at = roomAt(n.gridX, n.gridY), r = s.rt[i], o = v.rm.out, away = cheb(n.gridX, n.gridY) > NEAR; if (at === v.rm || !(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.COMBAT | FL.PRISON | FL.FLEE) || (!away && !(at && at !== inside))) continue;
    if (inside !== v.rm && cheb(o[0], o[1]) > 5) { const q = v.L.find((c) => !taken(s, i, v.rm, c)); if (!q) continue; setNpc(s, i, { gridX: q[0], gridY: q[1], bitFlags: n.bitFlags & ~FL.ASLEEP }); if (r) { r.in = 2; r.sv = v.k; r.tvo = o; r.rw = { rid: v.rm.id, to: [q[0], q[1]], use: q[4], ix: q[2], iy: q[3], go: 0, t: s.tick, act: 'serve' }; } k++; continue; }
    if (!away) { if (r && !r.in && at) { r.in = 2; r.tvo = at.out; } continue; } // laissé dans une autre salle pendant que le héros était loin : il en ressort par la porte
    const dx = n.gridX - o[0], dy = n.gridY - o[1], d = Math.max(Math.abs(dx), Math.abs(dy), 1), f = Math.min(1, (NEAR - 6) / d), c = freeAt(s, Math.round(o[0] + dx * f), Math.round(o[1] + dy * f));
    if (cheb(c[0], c[1]) > 12 && !(s.blocked && s.blocked(c[0], c[1])) && !roomAt(c[0], c[1])) { setNpc(s, i, { gridX: c[0], gridY: c[1], bitFlags: n.bitFlags & ~FL.ASLEEP }); if (r) { r.in = 0; r.rw = null; r.path = null; } k++; }
  }
  return k;
}

// À poser une fois (chores.installChores), après installDine : sans effet la deuxième fois.
export function installHalls(s) {
  const R = stepNpcRoutines;
  if (R.habit !== hallAct) { hallAct.prev = R.habit || null; R.habit = hallAct; }
  if (R.tavern !== hallStep) { hallStep.prev = R.tavern || null; R.tavern = hallStep; }
  return s;
}
