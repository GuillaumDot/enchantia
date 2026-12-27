// www/src/online_duel.js — Le duel de l'île (pur) : un joueur en défie un autre, qui accepte ou non ; jamais de combat sans accord, jamais de
// mort : à un point de vie, on cède, et l'on se relève entier. Les règles sont celles du combat au tour par tour (combat.js). Chaque
// téléphone joue le même geste avec le même tirage (graine du duel + rang du geste) ; celui dont c'est le tour envoie le geste ET son
// résultat, qui fait foi chez l'autre : deux téléphones ne peuvent pas se contredire. Rien d'autre que des nombres bornés n'est lu du réseau.
//   duelAsk(s, id) · duelReply(s, oui) · duelMsg(s, de, x) · duelNext(s) (geste suivant de l'autre, un à la fois) · duelTick(s, ms)
//   s.net.duel = { a (qui commence), b, other, id, seed, n (rang du geste), out, inn, sent, last } ; s.net.ask = { id, q, mine, at }
//   s.net.say(event, x) envoie (online_play.js, ou un essai). Événements : { t: 'duel', k: asked|refused|start|won|lost|cut, idx }
import { MATH_CAPS } from './data_world.js';
import { createPrng, getNpc, setNpc, hash2D } from './state.js';
import { execAction, endTurn } from './combat.js';
import { onPvp } from './isles.js';

export const DUEL = Object.freeze({ NEAR: 3, FAR: 12, ASK: 20000, TURN: 45000, LOST: 70000, GROUP: 280, LINES: 24, KINDS: ['end', 'move', 'attack', 'guard', 'watch', 'shove'], LIMBS: ['', 'kick', 'knee', 'elbow', 'pommel', 'bash'] }); // cases pour défier, puis pour que l'invitation tienne ; ms : réponse, tour, silence de l'autre, entre deux envois
const C = MATH_CAPS, FL = C.FLAGS, N = {}, A = {}, B = {};
const int = (v, a, z) => (Number.isInteger(v) ? Math.max(a, Math.min(z, v)) : a);
const told = (s, k, idx) => s.events.push({ t: 'duel', k, idx, tick: s.tick }), say = (s, to, x) => s.net.say && s.net.say('duel', { to, ...x });
const gap = (s, i, j) => { const a = getNpc(s, i, A), b = getNpc(s, j, B); return Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY)); };
const spot = (s, i) => { const n = getNpc(s, i, N); return [n.gridX, n.gridY]; };

// ---- l'accord : je te défie, oui, on y va (celui qui a défié dit où chacun se tient ; l'autre commence)
export function duelAsk(s, id) {
  const T = s.net, i = T.ids.get(id); if (i === undefined || T.duel || T.ask || s.combat || gap(s, s.playerIdx, i) > DUEL.NEAR) return false;
  const q = (hash2D(s.tick, T.now() | 0, T.salt) >>> 1) || 1; T.ask = { id, q, mine: 1, at: T.now() }; say(s, id, { k: 'ask', q }); return true;
}
export function duelReply(s, yes) {
  const T = s.net, K = T.ask; if (!K || K.mine) return false; if (!yes) { T.ask = null; say(s, K.id, { k: 'no', q: K.q }); return true; }
  K.yes = 1; K.at = T.now(); say(s, K.id, { k: 'yes', q: K.q, p: spot(s, s.playerIdx) }); return true;
}
export function duelMsg(s, from, x) {
  const T = s.net, i = T.ids.get(from), K = T.ask, D = T.duel; if (i === undefined || !x || typeof x.k !== 'string') return false;
  if (x.to !== T.id) { if (x.k === 'do') watched(s, i, T.ids.get(x.to), x.l); return false; } // le duel de deux autres : on le regarde
  if (x.k === 'ask') { if (K || D || s.combat || !Number.isInteger(x.q) || gap(s, s.playerIdx, i) > DUEL.FAR) { say(s, from, { k: 'no', q: x.q }); return false; } T.ask = { id: from, q: x.q, mine: 0, at: T.now() }; told(s, 'asked', i); return true; }
  if (D && D.id === from) { if (x.k === 'do') { take(s, D, x.l); return true; } if (x.k === 'quit') { finish(s, -1); return true; } return false; }
  if (!K || K.id !== from || x.q !== K.q) return false;
  if (x.k === 'no') { T.ask = null; told(s, K.mine ? 'refused' : 'cut', i); return true; }
  const P = Array.isArray(x.p) ? x.p : [], ok = (k) => Number.isInteger(P[k]) && Number.isInteger(P[k + 1]) && onPvp(s.seed, P[k], P[k + 1]);
  if (x.k === 'yes' && K.mine && ok(0)) { const me = spot(s, s.playerIdx); if (Math.max(Math.abs(me[0] - P[0]), Math.abs(me[1] - P[1])) > DUEL.FAR) { T.ask = null; say(s, from, { k: 'no', q: K.q }); told(s, 'cut', i); return false; }
    say(s, from, { k: 'go', q: K.q, p: [...me, P[0], P[1]] }); begin(s, i, i, me, [P[0], P[1]]); return true; }
  if (x.k === 'go' && !K.mine && K.yes && ok(0) && ok(2)) { begin(s, i, s.playerIdx, [P[2], P[3]], [P[0], P[1]]); return true; }
  return false;
}

function whole(s, i, extra = {}) { const n = getNpc(s, i, N); setNpc(s, i, { hp: n.maxHp, injuryFlags: 0, fatigue: 0, posture: 0, ...extra }); const e = s.ext[i]; if (e) { e.bone = e.splint = 0; } }
function begin(s, other, first, me, him) { // la bulle à deux, sans initiative ni surprise : c'est convenu
  const T = s.net, K = T.ask, h = s.playerIdx, cap = C.BUBBLE_SLOTS; T.ask = null;
  whole(s, h, { gridX: me[0], gridY: me[1] }); whole(s, other, { gridX: him[0], gridY: him[1] }); if (T.q[other]) T.q[other].c = [];
  const cb = { slots: new Int32Array(cap).fill(-1), ap: new Uint8Array(cap), bank: new Uint8Array(cap), n: 2, turn: 0, round: 1, cx: (me[0] + him[0]) >> 1, cy: (me[1] + him[1]) >> 1, undo: null, log: [], over: false, sur: {}, rx: { face: {}, used: {}, watch: {} } };
  const two = first === h ? other : h; cb.slots[0] = first; cb.slots[1] = two; cb.ap[0] = cb.ap[1] = C.AP_TURN; cb.pre = { by: first, on: two, sur: [], first }; s.uses.clear();
  for (const i of [h, other]) { const f = getNpc(s, i, N).bitFlags; setNpc(s, i, { bitFlags: (f | FL.COMBAT | (i === other ? FL.HOSTILE : 0)) & ~(FL.ASLEEP | FL.FLEE) }); }
  T.duel = { a: first, b: two, other, id: K.id, seed: K.q, n: 0, out: [], inn: new Map(), sent: 0, last: T.now(), turn: T.now(), deep: 0, off: 0 };
  s.combat = cb; s.events.push({ t: 'combat_start', n: 2, tick: s.tick }); told(s, 'start', other);
}
function finish(s, loser) { // loser : indice de qui a cédé ; -1 : interrompu
  const T = s.net, D = T.duel, cb = s.combat; if (!D) return; flush(s, D, 1);
  for (const i of [s.playerIdx, D.other]) { whole(s, i); setNpc(s, i, { bitFlags: getNpc(s, i, N).bitFlags & ~(FL.COMBAT | FL.HOSTILE) }); }
  if (cb) cb.over = true; s.combat = null; T.duel = null; s.events.push({ t: 'combat_end', rounds: cb ? cb.round : 0, tick: s.tick }); told(s, loser < 0 ? 'cut' : loser === s.playerIdx ? 'lost' : 'won', D.other);
}
export function duelQuit(s) { const T = s.net; if (T.ask) { say(s, T.ask.id, { k: 'no', q: T.ask.q }); T.ask = null; } if (T.duel) { say(s, T.duel.id, { k: 'quit' }); finish(s, -1); } }
export function duelLeft(s, id) { const T = s.net; if (T.ask && T.ask.id === id) { const i = T.ids.get(id); T.ask = null; told(s, 'cut', i ?? -1); } if (T.duel && T.duel.id === id) finish(s, -1); } // l'autre a quitté l'île

// ---- un geste : même tirage des deux côtés, résultat envoyé par celui qui joue
const loser = (s, D) => [D.other, s.playerIdx].find((i) => getNpc(s, i, N).hp <= 1) ?? -1;
function run(s, i, act, go) {
  const D = s.net.duel, cb = s.combat; if (!D || D.deep || !cb) return go();
  const end = act.kind === 'end', rng = s.rng; s.rng = createPrng(hash2D(D.n, D.seed, 0x2d0e)); D.deep = 1; let r; try { r = go(); } finally { D.deep = 0; s.rng = rng; }
  if (!end && !r.ok) return r;
  if (!s.combat) { D.n++; if (i === s.playerIdx) D.out.push([D.n - 1, 0, 0, 0, 0, 0, ...spot(s, i), getNpc(s, i, A).hp, ...spot(s, D.other), getNpc(s, D.other, B).hp, 0, 0]); finish(s, -1); return r; } // trop loin l'un de l'autre : la bulle s'est défaite
  D.n++; if (end) D.turn = s.net.now(); if (s.combat) s.combat.undo = null; // parti sur le réseau : on ne revient pas dessus
  if (i === s.playerIdx) { const a = getNpc(s, i, A), b = getNpc(s, D.other, B); D.out.push([D.n - 1, DUEL.KINDS.indexOf(act.kind), act.part | 0, Math.max(0, DUEL.LIMBS.indexOf(act.limb || '')), act.x | 0, act.y | 0, a.gridX, a.gridY, a.hp, b.gridX, b.gridY, b.hp, s.combat ? s.combat.ap[s.combat.slots.indexOf(i)] : 0, r && r.hit ? 1 : 0]); const l = loser(s, D); if (l >= 0) finish(s, l); }
  return r;
}
execAction.net = (s, i, act, go) => (s.net.duel && !s.net.duel.deep && !DUEL.KINDS.includes(act.kind) ? { ok: false, reason: 'duel' } : run(s, i, act, go)); // ni jet, ni huile, ni parole : le duel se joue à l'arme
endTurn.net = (s, go) => { const cb = s.combat; return cb ? run(s, cb.slots[cb.turn], { kind: 'end' }, go) : null; };

function take(s, D, l) { if (!Array.isArray(l)) return; D.last = s.net.now(); for (const x of l.slice(0, DUEL.LINES)) if (Array.isArray(x) && x.length === 14 && x.every(Number.isInteger) && x[0] >= D.n && x[0] < D.n + 200) D.inn.set(x[0], x); }
export function duelNext(s) { // le geste suivant de l'autre, s'il est arrivé : son nom, ou '' (rien encore)
  const D = s.net && s.net.duel, cb = s.combat; if (!D || !cb || cb.slots[cb.turn] !== D.other) return ''; const x = D.inn.get(D.n); if (!x) return ''; D.inn.delete(D.n);
  const kind = DUEL.KINDS[int(x[1], 0, DUEL.KINDS.length - 1)], me = s.playerIdx, n0 = D.n, k = cb.slots.indexOf(D.other);
  if (kind === 'end') endTurn(s); else { const act = { kind, part: int(x[2], 0, 5) }; if (kind === 'move') { act.x = x[4]; act.y = x[5]; } else if (kind !== 'guard' && kind !== 'watch') act.targetIdx = me; if (x[3]) act.limb = DUEL.LIMBS[int(x[3], 0, 5)]; execAction(s, D.other, act); }
  if (D.n === n0) { D.n++; D.off++; } // impossible vu d'ici : seul le résultat compte
  const put = (i, gx, gy, hp) => { const n = getNpc(s, i, N), far = Math.max(Math.abs(gx - cb.cx), Math.abs(gy - cb.cy)) > 40 || !onPvp(s.seed, gx, gy), v = int(hp, 1, n.maxHp); if (!far && (n.gridX !== gx || n.gridY !== gy || n.hp !== v)) { D.off++; setNpc(s, i, { gridX: gx, gridY: gy, hp: v }); } };
  put(D.other, x[6], x[7], x[8]); put(me, x[9], x[10], x[11]); if (kind !== 'end') cb.ap[k] = int(x[12], 0, 20);
  const l = loser(s, D); if (l >= 0) finish(s, l); return kind;
}
function watched(s, a, d, l) { if (d === undefined || !Array.isArray(l)) return; for (const x of l.slice(0, DUEL.LINES)) if (Array.isArray(x) && x[1] === 2) s.events.push({ t: 'peer_blow', a, d, hit: x[13] === 1, tick: s.tick }); }
function flush(s, D, now) { const ms = s.net.now(); if (!D.out.length || (!now && ms - D.sent < DUEL.GROUP)) return; say(s, D.id, { k: 'do', l: D.out }); D.out = []; D.sent = ms; }

export function duelTick(s, ms) { // par pas de 100 ms : envois groupés, invitation oubliée, tour qui traîne, autre joueur muet
  const T = s.net, K = T.ask, D = T.duel;
  if (K && (ms - K.at > DUEL.ASK || gap(s, s.playerIdx, T.ids.get(K.id)) > DUEL.FAR)) { const i = T.ids.get(K.id); T.ask = null; if (!K.mine) say(s, K.id, { k: 'no', q: K.q }); told(s, 'cut', i); }
  if (!D || !s.combat) return; const mine = s.combat.slots[s.combat.turn] === s.playerIdx;
  if (mine && ms - D.turn > DUEL.TURN) endTurn(s); else if (!mine && ms - Math.max(D.last, D.turn) > DUEL.LOST) { say(s, D.id, { k: 'quit' }); return finish(s, -1); }
  if (T.duel) flush(s, T.duel, 0);
}
