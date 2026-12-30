// www/src/room_walk.js — Les habitants vivent dans leur pièce (pur) : ils passent la porte (elle s'ouvre devant eux et se referme seule
// derrière, doors.stepDoors), vont de case libre en case libre jusqu'au meuble voulu (lit pour dormir, siège pour manger, âtre, coffre,
// rangement…), s'en servent un moment, puis passent à un autre ; pour sortir, ils reviennent à la porte. Avant ce module, ils
// apparaissaient sur leur lit. Chez autrui, ou sans clé, on toque d'abord et l'on attend qu'on ouvre (knock.js).
// Étages et caves : le but est une vraie case et son niveau (rw.k) ; celui qui n'y est pas va d'abord à l'escalier. Il marche même sur un niveau que
// le héros ne voit pas : sa case écrite y est repliée (gx, fold.js).
// État transitoire s.rt[i].rw = { rid, to: [x, y], k (niveau), use, go (en marche), t (arrivée), out (il sort) } : rien dans la sauvegarde.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { roomAt, roomById, furnAt } from './interiors.js';
import { setDoor } from './doors.js';
import { occupied } from './npc_path.js';
import { makeWay } from './crowd.js';
import { BODY_COL } from './body_col.js';
import { realX } from './fold.js';

const FL = MATH_CAPS.FLAGS, N = {}, Z = {}, NU = {};
// pace : pas de simulation par case (1,2 s : l'allure de la rue) ; stay : pas à un meuble avant d'en changer (90 s) ; wait : pas devant la porte après avoir toqué ;
// up : pas pour se relever du lit, du siège, avant de partir (sit_down.js : le corps n'a pas à rattraper sa case).
export const WALK = Object.freeze({ pace: 12, stay: 900, wait: 24, up: Object.freeze({ bed: 18, seat: 9 }) });
const WANTS = { sleep: ['bed'], eat: ['seat', 'hearth', 'bar'], shelter: ['hearth', 'seat', 'store', 'chest'], social: ['seat', 'hearth', 'bar'], drink: ['seat', 'bar'] };
const BUSY = ['hearth', 'store', 'chest', 'seat', 'alch', 'forge', 'altar', 'bar']; // entre deux repas, on s'affaire
const STILL = /^(sleep|eat)$/; // couché ou attablé : on ne change pas de meuble
// Geste de celui qui se sert du meuble (npc_life.activityClip) : couché, assis, à la marmite, au rangement, au coffre, à l'enclume…
export const USE_CLIP = Object.freeze({ bed: 'sleep_curled', seat: 'sit_tavern', hearth: 'stir', store: 'work_homemaker', chest: 'loot_chest', forge: 'forge_hammer', alch: 'write_desk', altar: 'pray', bar: 'wipe_mug',
  tap: 'pour_ale', trunk: 'count_coins', read: 'read', preach: 'bless', plead: 'talk', tell: 'talk' }); // places de service des grandes salles (hall_life.js)
const NB = [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]];
const K = (x, y) => (x & 0xffff) * 65536 + (y & 0xffff), PUB = /^(tavern|tavern_port|inn|temple|chapel|castle)$/;

const gx = roomAt.x, lvOf = (rm, x) => (rm.levels ? roomAt.lv(rm, x) : 0); // la case x du niveau k telle qu'on l'écrit ; le niveau d'une case écrite
const cage = (rm, x, y) => !!rm.stair && y === rm.stair.y && realX(x) === rm.stair.x, walk = (rm, x, y) => roomAt(x, y) === rm && !furnAt(x, y) && !cage(rm, x, y); // (case écrite) on y passe : sol libre, pas de la porte ; la cage d'escalier, elle, se prend de sa case de devant (rm.stair.f)
const floor = (rm, x, y, k) => walk(rm, gx(rm, x, k), y) && !(!k && x === rm.in[0] && y === rm.in[1]); // on s'y tient : pas sur le pas de la porte

function taken(s, rm, x, y, i, k = 0) { // quelqu'un s'y tient, ou y va
  if (occupied(s, gx(rm, x, k), y, i) || (k === (rm.lv | 0) && pickSpot.busy && pickSpot.busy(s, x, y))) return true;
  const rt = s.rt || [];
  for (let j = 0; j < rt.length; j++) { const w = j !== i && rt[j] && rt[j].rw; if (w && w.rid === rm.id && w.to[0] === x && w.to[1] === y && (w.k | 0) === k) return true; }
  return false;
}

// Case d'où l'on se sert du meuble : dessus (lit, siège), sinon la case libre devant lui, puis à côté.
function spotOf(s, i, rm, it, k) {
  if (it.use === 'bed' || it.use === 'seat') return taken(s, rm, it.cx, it.cy, i, k) ? null : [it.cx, it.cy];
  const fx = Math.round(Math.sin(it.rot)), fy = Math.round(Math.cos(it.rot));
  for (const [dx, dy] of [[fx, fy], ...NB.slice(0, 4)]) { const x = it.cx + dx, y = it.cy + dy; if ((dx || dy) && floor(rm, x, y, k) && !furnAt.cut(gx(rm, it.cx, k), it.cy, gx(rm, x, k), y) && !taken(s, rm, x, y, i, k)) return [x, y]; }
  return null;
}

// Meuble et case visés pour l'activité act (ordre de WANTS, chacun commence par un meuble à lui), avec leur niveau k ; sinon une case libre. Le
// rez-de-chaussée d'abord ; chez soi, celui qui s'affaire monte ou descend une fois sur trois ; dans un lieu public, une fois sur cinq (la cave, la crypte, l'étage),
// et qui ne trouve plus de siège en bas va s'asseoir en haut : les étages et les caves sont à tout le monde, pas seulement au héros.
export function pickSpot(s, i, rm, act, not = '') {
  const own = act === 'sleep' && pickSpot.own ? pickSpot.own(s, i, rm) : null; // son lit à lui, ou par terre si les lits du foyer sont tous à d'autres (bed_life.ownBed)
  if (own && own.length && !taken(s, rm, own[0], own[1], i, own[2] | 0)) return { to: [own[0], own[1]], use: own[3] ? '' : 'bed', x: own[0], y: own[1], k: own[2] | 0 };
  const want = own && !own.length ? [] : WANTS[act] || BUSY, F = !rm.floors || rm.type === 'prison' ? [] : rm.floors, t = Math.floor(s.tick / 700), up = F.length && want === BUSY && (t + i * 7) % (PUB.test(rm.type) ? 5 : 3) === 0 ? F[(t + i) % F.length].k : 0;
  for (const k of up ? [up, 0] : [0, ...F.map((f) => f.k)]) {
    const items = (rm.levels ? roomAt.level(rm, k) : rm).items.filter((q) => q.use && q.use !== 'table'), o = i % Math.max(1, items.length);
    for (const use of want) for (let j = 0; j < items.length; j++) {
      const it = items[(j + o) % items.length]; if (it.use !== use || (not && it.use === not && want.length > 1)) continue;
      const to = spotOf(s, i, rm, it, k); if (to) return { to, use, x: it.cx, y: it.cy, k };
    }
  }
  for (const c of (rm.levels ? roomAt.level(rm, 0) : rm).free || []) if (floor(rm, c[0], c[1], 0) && !taken(s, rm, c[0], c[1], i)) return idleAt(s, i, rm, act, c[0], c[1]);
  return idleAt(s, i, rm, act, rm.in[0], rm.in[1]);
}
// Debout sans meuble : tourné vers l'âtre, sinon vers le plus proche de ceux de la pièce, sinon vers son milieu ; couché, peu importe.
function idleAt(s, i, rm, act, x, y) {
  const h = (rm.levels ? roomAt.level(rm, 0) : rm).items.find((q) => q.use === 'hearth'), rt = s.rt || []; let t = h && act !== 'sleep' ? [h.cx, h.cy] : null, bd = 99;
  if (!t && act !== 'sleep') { for (let j = 0; j < rt.length; j++) { const w = j !== i && rt[j] && rt[j].rw; if (!w || w.rid !== rm.id || w.k) continue; const d = Math.hypot(w.to[0] - x, w.to[1] - y); if (d > 0 && d < bd) { bd = d; t = w.to; } } if (!t) t = [rm.x, rm.y]; }
  return { to: [x, y], use: '', x: t ? t[0] : x, y: t ? t[1] : y, k: 0 };
}
// Un dormeur couché par terre barre une petite pièce : on l'enjambe. nx : prochaine case ; rend la première où poser le pied, null s'il dort sur le but.
function stepOver(s, rm, nx, to, i) {
  const down = ([x, y]) => { const d = s.dv; for (let j = 0, b = 0; j < s.npcCount; j++, b += 64) if (j !== i && d.getInt16(b + 4, true) === x && d.getInt16(b + 6, true) === y && d.getUint32(b + 32, true) & FL.ASLEEP) return true; return false; };
  while (nx && down(nx)) nx = nextStep(rm, nx[0], nx[1], to[0], to[1]);
  return nx;
}
pickSpot.taken = taken; pickSpot.own = pickSpot.busy = null; // posés par bed_life.js : (s, i, rm) -> son lit [x, y, niveau], [] (par terre) ou null ; (s, x, y) -> quelqu'un y est allongé

// Prochaine case de (x, y) vers (tx, ty) dans la pièce : parcours en largeur depuis le but, sur le sol libre (8-voisinage, sans couper un coin de meuble, sauf le dernier pas).
export function nextStep(rm, x, y, tx, ty) {
  if (x === tx && y === ty) return null;
  const pass = (a, b) => (a === tx && b === ty) || walk(rm, a, b);
  const seen = new Set([K(tx, ty)]), q = [[tx, ty]];
  for (let h = 0; h < q.length; h++) {
    const [a, b] = q[h];
    for (const [dx, dy] of NB) {
      const u = a + dx, v = b + dy, k = K(u, v), at = u === x && v === y; if (seen.has(k) || (!at && !pass(u, v)) || furnAt.cut(a, b, u, v)) continue;
      if (dx && dy && !(a === tx && b === ty) && !(at && furnAt(x, y)) && (!pass(a + dx, b) || !pass(a, b + dy))) continue; // en biais vers le meuble visé, ou en le quittant : on s'y glisse (room_plan garantit un accès en 8-voisinage)
      if (at) return [a, b];
      seen.add(k); q.push([u, v]);
    }
  }
  return null;
}

const rise = (s, i) => { const n = getNpc(s, i, NU), f = furnAt(n.gridX, n.gridY); return s.tick + ((f && WALK.up[f.use]) || 0); }; // il se relève d'abord
function aim(s, i, r, rm, act, not) { const p = pickSpot(s, i, rm, act, not); r.rw = { rid: rm.id, to: p.to, k: p.k, use: p.use, ix: p.x, iy: p.y, go: 1, t: 0, act, up: rise(s, i) }; return r.rw; }
// Où poser le pied maintenant pour aller à w : sa case si l'on est au bon niveau, sinon le devant de l'escalier (case écrite).
const legOf = (rm, lv, w) => (lv === (w.k | 0) ? [gx(rm, w.to[0], lv), w.to[1]] : [gx(rm, rm.stair.f[0], lv), rm.stair.f[1]]);
// Devant l'escalier : passer au niveau k, devant lui ou juste à côté si quelqu'un y est. false : on attend son tour.
function takeStair(s, i, rm, k) {
  const X = gx(rm, rm.stair.f[0], k), Y = rm.stair.f[1], at = !occupied(s, X, Y, i) ? [X, Y] : NB.slice(0, 4).map(([a, b]) => [X + a, Y + b]).find(([a, b]) => walk(rm, a, b) && !furnAt.cut(X, Y, a, b) && !occupied(s, a, b, i));
  if (at) setNpc(s, i, { gridX: at[0], gridY: at[1] }); return !!at;
}
// Quelqu'un reste planté devant l'escalier (le héros, une charge) : à deux cases, après quelques essais, on se faufile.
const squeeze = (s, i, rm, n, w, k) => (w.bk | 0) > 5 && Math.max(Math.abs(gx(rm, rm.stair.f[0], lvOf(rm, n.gridX)) - n.gridX), Math.abs(rm.stair.f[1] - n.gridY)) <= 2 && takeStair(s, i, rm, k);

// Crochet npc_routine.goInside (rentrer) : franchir la porte, puis viser un meuble. false : il attend dehors (on n'a pas encore ouvert).
// guest : chez autrui ou sans clé (knock.js décide) ; le premier appel toque, les suivants attendent la réponse.
export function roomEnter(s, i, n, r, rm, act, guest) {
  if (!rm || !rm.in) return false;
  if (roomAt(n.gridX, n.gridY) === rm) { if (!r.rw || r.rw.act !== act) aim(s, i, r, rm, act); r.in = 1; r.sa = act; return true; } // déjà dedans : autre activité, autre meuble
  if (Math.max(Math.abs(n.gridX - rm.out[0]), Math.abs(n.gridY - rm.out[1])) > 1) return false;
  if (guest) {
    const w = r.kw; if (!w || w.rid !== rm.id || s.tick - w.t > 600) { r.kw = { rid: rm.id, t: s.tick, ans: guest(s, i, rm) }; return false; } // il toque
    if (r.kw.ans !== 'in' || s.tick - w.t < WALK.wait) return false; // on vient ouvrir (ou personne : il patiente, puis repart)
  }
  const X = gx(rm, rm.in[0], 0), at = occupied(s, X, rm.in[1], i) ? X === rm.in[0] && makeWay.beyond(s, i, n.gridX, n.gridY, X, rm.in[1], BODY_COL.doorWidth) : [X, rm.in[1]]; if (!at) return false; // quelqu'un dans l'entrée : on passe à côté si l'on tient de front, sinon on attend
  setDoor(s, rm.id, true, rm.in[0], rm.in[1]); setNpc(s, i, { gridX: at[0], gridY: at[1] }); r.in = 1; r.sa = act; r.kw = null;
  aim(s, i, r, rm, act);
  return true;
}

// Lieu public (taverne) : on entre sans toquer et l'on marche jusqu'à une place ; r.in = 2 : habits.js et tavern_meal.js le mènent
// (roomStay pour aller du siège au comptoir, roomLeave.out pour ressortir par la porte), la routine ne s'en mêle pas.
roomEnter.visit = (s, i, n, r, rm, act) => { if (!roomEnter(s, i, n, r, rm, act)) return false; r.in = 2; return true; };

// Chaque pas, PNJ rentré (r.in === 1) : une case toutes les WALK.pace, puis il se sert du meuble ; il en change s'il s'attarde.
export function roomStay(s, i, n, r, act) {
  const rm = roomAt(n.gridX, n.gridY); if (!rm || !rm.in) return false;
  const w = r.rw && r.rw.rid === rm.id ? r.rw : aim(s, i, r, rm, act);
  if (w.out || (w.go && s.tick < w.up)) return true;
  if ((s.tick + i * 3) % WALK.pace) return true;
  if (!w.go && !STILL.test(act) && s.tick - w.t > WALK.stay + (i % 7) * 60) { aim(s, i, r, rm, act === 'social' || act === 'shelter' ? '' : act, w.use); return true; } // on s'affaire ailleurs
  if (!w.go) return true;
  const lv = lvOf(rm, n.gridX), to = legOf(rm, lv, w), nx = nextStep(rm, n.gridX, n.gridY, to[0], to[1]); let go = nx && stepOver(s, rm, nx, to, i);
  if (!nx) { if (n.gridX !== to[0] || n.gridY !== to[1]) aim(s, i, r, rm, act, w.use); else if (lv !== (w.k | 0)) takeStair(s, i, rm, w.k | 0); else { w.go = 0; w.t = s.tick; } return true; } // arrivé, ou plus de chemin : autre meuble
  if (!go) return true; // on dort sur le but : il attend
  if (!occupied(s, go[0], go[1], i)) w.bk = 0;
  else if ((w.bk = (w.bk | 0) + 1) < 3 || go !== nx || !(go = makeWay.beyond(s, i, n.gridX, n.gridY, nx[0], nx[1]))) { if (lv !== (w.k | 0) && squeeze(s, i, rm, n, w, w.k | 0)) w.bk = 0; return true; } // quelqu'un passe : on le laisse ; il reste planté là : on passe à côté
  setNpc(s, i, { gridX: go[0], gridY: go[1] });
  if (go[0] === to[0] && go[1] === to[1] && lv === (w.k | 0)) { w.go = 0; w.t = s.tick; } // l'escalier se prend au pas suivant
  return true;
}

// Salle pleine à la fermeture : celui qui sort et celui qui entre se bloquent l'un l'autre ; ils se croisent (chacun prend la case de l'autre).
function crossing(s, i, n, go) {
  const rt = s.rt || [], x = n.gridX, y = n.gridY; for (let j = 0; j < rt.length; j++) {
    const w = j !== i && j !== s.playerIdx && rt[j] && rt[j].in && rt[j].rw; if (!w || !w.go || w.out) continue; const o = getNpc(s, j, Z); if (o.gridX !== go[0] || o.gridY !== go[1]) continue;
    setNpc(s, j, { gridX: x, gridY: y }); setNpc(s, i, { gridX: go[0], gridY: go[1] }); return true;
  }
  return false;
}

// Crochet npc_routine.goInside (ressortir) : revenir à la porte, l'ouvrir, sortir sur le seuil (hx, hy). true : il est dehors.
export function roomLeave(s, i, n, r, hx, hy) {
  const rm = roomAt(n.gridX, n.gridY);
  if (!rm || !rm.in) return null; // plus dans une pièce (vieille partie) : npc_routine le pose sur le seuil
  const w = r.rw && r.rw.rid === rm.id ? r.rw : aim(s, i, r, rm, r.act);
  if (!w.out) { w.out = 1; w.go = 1; w.to = [rm.in[0], rm.in[1]]; w.k = 0; w.use = ''; w.up = rise(s, i); }
  if (s.tick < w.up) return false;
  const lv = lvOf(rm, n.gridX), to = legOf(rm, lv, w);
  if ((s.tick + i * 3) % WALK.pace) return false;
  const nx = nextStep(rm, n.gridX, n.gridY, to[0], to[1]), go = nx && stepOver(s, rm, nx, to, i), here = (n.gridX === to[0] && n.gridY === to[1]) || (nx && !go);
  if (lv && here) { takeStair(s, i, rm, 0); return false; }
  if (here) { // sur le pas de la porte, ou juste devant quand on y dort
    const ox = hx === undefined ? rm.out[0] : hx, oy = hy === undefined ? rm.out[1] : hy;
    const at = occupied(s, ox, oy, i) ? to[0] === rm.in[0] && makeWay.beyond(s, i, n.gridX, n.gridY, ox, oy, BODY_COL.doorWidth) : [ox, oy]; if (!at) return false; // le seuil est pris : on passe à côté si l'on tient de front
    setDoor(s, rm.id, true, rm.in[0], rm.in[1], -1); setNpc(s, i, { gridX: at[0], gridY: at[1] }); r.in = 0; r.rw = null; return true;
  }
  if (go && !occupied(s, go[0], go[1], i)) { setNpc(s, i, { gridX: go[0], gridY: go[1] }); w.bk = 0; }
  else if (go && (w.bk = (w.bk | 0) + 1) > 2) { if (crossing(s, i, n, go) || (lv && squeeze(s, i, rm, n, w, 0))) w.bk = 0; }
  else if (!nx) setNpc(s, i, { gridX: to[0], gridY: to[1] }); // muré par un meuble déplacé : on le pose sur le pas de la porte
  return false;
}
roomLeave.out = (s, i, n, r, q) => { // ressortir d'un lieu public sur la case q ; true : il est dehors
  if (roomLeave(s, i, n, r, q[0], q[1]) === null && !occupied(s, q[0], q[1], i)) { setNpc(s, i, { gridX: q[0], gridY: q[1] }); r.in = 0; r.rw = null; }
  return !r.in;
};

// Lecture côté rendu : meuble dont le PNJ i se sert (arrivé), { use, x, y, clip }, sinon null (il marche, ou n'est pas dans une pièce).
export function roomWalkUse(s, i) {
  const r = s.rt && s.rt[i], w = r && r.in && r.rw; if (!w || w.go || w.out) return null;
  const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || n.gridY !== w.to[1]) return null; const rm = roomById(w.rid); if (!rm || n.gridX !== gx(rm, w.to[0], w.k | 0)) return null;
  return { use: w.use, x: w.ix, y: w.iy, clip: USE_CLIP[w.use] || null };
}
// Un bruit l'a tiré du lit à un autre niveau : il va voir au rez-de-chaussée, puis se recouche (npc_routine : w.look, r.wk).
roomStay.look = (s, i) => {
  const n = getNpc(s, i, N), r = s.rt && s.rt[i], rm = r && r.in && roomAt(n.gridX, n.gridY); if (!rm || !rm.stair || !lvOf(rm, n.gridX)) return false;
  const at = roomAt.level(rm, 0).free.filter((c) => floor(rm, c[0], c[1], 0) && !taken(s, rm, c[0], c[1], i)).sort((a, b) => Math.hypot(a[0] - rm.stair.x, a[1] - rm.stair.y) - Math.hypot(b[0] - rm.stair.x, b[1] - rm.stair.y))[0]; if (!at) return false;
  r.rw = { rid: rm.id, to: [at[0], at[1]], k: 0, use: '', ix: at[0], iy: at[1], go: 1, t: 0, act: 'sleep', look: 1, up: rise(s, i) }; return true;
};
roomWalkUse.moving = (r) => !!(r && r.in && r.rw && (r.rw.go || r.rw.out)); // encore en marche dans la pièce (le sommeil attend le lit)
roomWalkUse.room = (r) => (r && r.rw ? roomById(r.rw.rid) : null);
