// www/src/cart_flag.js — Un habitant arrête une charrette (pur, 0 DOM/Three ; aléa = graine), partout dans le monde, et jamais sans raison :
//   check : un garde contrôle ce qui roule vers son bourg (peur des brigands, bourg brouillé, fuyard reconnu, garde qui se sert) ;
//   ride  : un voyageur que son but emmène loin, ou un marcheur des routes, demande une place ; hurt : un blessé, qu'on l'emmène ;
//   food, drink, beg : le ventre creux ou la gorge sèche, il achète ou il mendie ; buy : il allait au marché, la charrette a ce qu'il faut.
// Il fait signe, le roulier répond (cart_flag_do.answerFlag) : il s'arrête, refuse, ou force le passage (cart_rush.js). À l'arrêt, l'autre
// vient contre la roue, ils parlent, l'affaire se conclut, chacun repart. Les brigands ont leurs propres sommations (hail_npc.js, outlaws.js).
// Une minute de jeu à la fois. État transitoire : s.wt.flag = { on: charrette -> échange, who: indices occupés, cd: charrette -> minute, dn: indice -> minute,
// ck: contrôles du jour } ; sauvé : c.eva (bourg dont le guet cherche cette charrette). Événements : { t: 'cart_flag', k, w, id, a, d, line }.
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { transientOf } from './climate.js';
import { cartsOf } from './caravan.js';
import { stepCarter } from './carter.js';
import { roadLen, PATHS } from './cart_road.js';
import { laneAt } from './cart_lane.js';
import { stepRush, startRush } from './cart_rush.js';
import { rideGain, aboard } from './cart_lift.js';
import { answerFlag, settleFlag, priceOf } from './cart_flag_do.js';
import { CALL, YES, NO, RUSH, HUFF, LATE, DO, DONE, flagLine } from './cart_flag_lines.js';
import { isWatch } from './law_npc.js';
import { filterOf } from './gate_rule.js';
import { banned } from './amity.js';
import { dozing } from './ward.js';
import { soulOf, SOUL } from './soul.js';
import { wayOf, roadOf } from './travel_with.js';
import { townNear } from './quest_data.js';
import { strike } from './eco_hunt.js';
import { stepMind } from './mind.js';
import { favor } from './mind_will.js';

const FL = MATH_CAPS.FLAGS, N = {}, NO_F = FL.PLAYER | FL.BEAST | FL.HOSTILE | FL.ASLEEP | FL.COMBAT | FL.FLEE | FL.PRISON | FL.DEAD | FL.EMPLOYEE;
// voice : cases d'où l'on se fait entendre ; walk : minutes pour venir à la roue ; talk : minutes de l'échange ; rest, no : minutes avant qu'on l'arrête encore (il s'est
// arrêté, il a refusé) ; day : heures de route ; gain, part : cases gagnées et part du chemin qui valent la course ; hungry, thirsty, broke : faim, soif, faim de mendiant ; spot : une charrette sur spot, au plus une fois par jour et par bourg
export const FLAG = Object.freeze({ voice: 4, walk: 9, talk: { check: 6, ride: 2, hurt: 2, food: 3, drink: 3, beg: 2, buy: 4 }, rest: 150, no: 60, day: [6.2, 18.8], gain: 16, part: 0.7, hungry: 130, thirsty: 150, broke: 170, hurt: 0.5, gate: 30, spot: 4, max: 40 });
const TOWNS = SETTLEMENTS.filter((t) => t.r > 0), BY = Object.fromEntries(TOWNS.map((t) => [t.id, t])), cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const st = (s) => { const T = transientOf(s); return T.flag || (T.flag = { on: new Map(), who: new Set(), cd: new Map(), dn: new Map(), ck: new Map() }); };
const roll = (s, a, b, k = 0) => hash2D(a * 31 + k * 977, b ^ (s.day * 1440 + s.minute), s.seed | 0) >>> 0;
const clear = (c) => c.st === 0 && c.drv >= 0 && !c.by && !(c.bog > 0) && !(c.tip > 0) && !(c.fix > 0) && !(c.bk > 0) && !c.jb && !c.sh && !c.cp && !c.pk && !c.hs && c.rob === undefined && c.fl === undefined;
// L'échange en cours de la charrette c (ou de l'habitant i), lu par les bulles et les tests ; null sinon.
export const flagOf = (s, id) => (s.wt && s.wt.flag && s.wt.flag.on.get(id)) || null;
flagOf.who = (s, i) => !!(s.wt && s.wt.flag && s.wt.flag.who.has(i));

function open(s, c) { // peut-on l'arrêter ici ? ni pont, ni porte, ni ruelle, ni le bout de la route (elle s'y arrête d'elle-même)
  const n = roadLen(c.r); if (!clear(c) || (c.stuck | 0) > 3) return false;
  for (let j = 0; j < 4; j++) { const k = c.k + j * c.d; if (k < 0 || k >= n || laneAt.narrow(s, c.r, k)) return false; } return true;
}
function check(s, F, c, i, e) { // le garde i a-t-il une raison d'arrêter c ? Elle vient vers son bourg, et n'en est pas
  const T = BY[e.town]; if (!T || dozing(s, i) || Math.hypot(c.cx - T.x, c.cy - T.y) > T.r + FLAG.gate) return null;
  const o = { k: 'check', town: T.id, m: '' }; if (c.eva === T.id) { o.m = 'esc'; return o; } if (c.own === T.id) return null;
  const P = PATHS[c.r], q = Math.max(0, Math.min(roadLen(c.r) - 1, c.k + 6 * c.d)), key = c.id * 1000 + T.id; if (F.ck.get(key) === s.day || Math.hypot(P[q * 2] - T.x, P[q * 2 + 1] - T.y) > Math.hypot(c.cx - T.x, c.cy - T.y)) return null;
  const l = filterOf(s, T.id), h = hash2D(c.id, T.id, s.day) >>> 0; if (banned(s, c.own, T.id)) o.m = 'ban'; else if (l >= 2 || (l === 1 && h % 3 === 0)) o.m = 'fee'; else if (soulOf(s, i) <= SOUL.cruel && h % 2) o.m = 'bribe'; else if (h % FLAG.spot) return null; // un bourg tranquille regarde quand même sous une bâche de temps en temps
  F.ck.set(key, s.day); return o;
}
function lift(s, c, i, n, e) { // une place vers son but
  const T = BY[c.to]; if (n.hp < n.maxHp * FLAG.hurt && T && cheb(n.gridX, n.gridY, T.x, T.y) > T.r + 8) return { k: 'hurt', x: T.x, y: T.y, to: T.name, gain: 0 };
  const R = roadOf(s), H = e.walk && !e.goal ? BY[e.town] : null, w = H ? { x: H.x, y: H.y, pl: H.name } : e.walk || (R && R.i === i) ? null : wayOf(s, i); if (!w) return null; // il fait route avec le héros : ils marchent
  const g = rideGain(s, c, w.x, w.y); return g.gain >= FLAG.gain && g.left <= cheb(n.gridX, n.gridY, w.x, w.y) * FLAG.part ? { k: 'ride', x: w.x, y: w.y, to: w.pl || townNear(w.x, w.y), gain: g.gain } : null;
}
function wants(s, c, i, n, e) { // ce qu'il y a sous la bâche et qui lui manque
  const m = s.mind && s.mind[i], q = m && m.S && m.S[m.si], has = (k) => c.g[k] >= 1, cash = n.copper | 0;
  if (q && q.k === 'shop' && settleFlag.can(s, c, i)) return { k: 'buy', good: -1, town: e.town };
  if (q && q.k === 'buy' && q.key === 'bread' && has(1) && cash >= priceOf(s, c, 1, e.town)) return { k: 'buy', good: 1, town: e.town };
  if (n.thirst > FLAG.thirsty && has(4) && cash >= priceOf(s, c, 4)) return { k: 'drink', good: 4 };
  const g = n.hunger > FLAG.hungry ? [1, 2, 3, 11].find(has) : undefined; if (g === undefined) return null;
  return cash >= priceOf(s, c, g) ? { k: 'food', good: g } : n.hunger > FLAG.broke ? { k: 'beg', good: g } : null;
}
// Pourquoi l'habitant i arrêterait la charrette c, ou null. Un marcheur des routes, un voyageur, un garde ; ni compagnon, ni cavalier, ni quelqu'un d'occupé.
export function whyFlag(s, c, i, n = getNpc(s, i, N)) {
  const e = s.ext[i], r = s.rt && s.rt[i], F = st(s); if (!e || !(n.bitFlags & FL.ALIVE) || n.bitFlags & NO_F || (n.ageLife & 7) < 3) return null;
  if (e.follow || e.tamed || e.go || e.ride || e.lift || e.lg || (stepMind.due && stepMind.due(s, i)) || e.dn || e.asn || e.fx || e.ko > s.tick || (e.cart !== undefined && !(e.cart === 0 && e.walk)) || (r && r.in) || (s.react && s.react[i]) || (s.th && s.th[i]) || (s.wd && s.wd.up && s.wd.up[i] !== undefined) || (s.arrest && s.arrest.by === i) || (s._tc && s._tc.get(i) && s._tc.get(i).open)) return null; // en pleine causerie avec le héros (talk_clock.js) : il ne le plante pas là ; e.lg : client de l'auberge, il finit sa nuit (inn_stay.js)
  return (isWatch(s, i, n) ? check(s, F, c, i, e) : null) || lift(s, c, i, n, e) || wants(s, c, i, n, e);
}

const say = (s, c, o, k, a, d, line, more) => s.events.push({ t: 'cart_flag', k, w: o.k, id: c.id, a, d, x: c.cx, y: c.cy, line, ...more, tick: s.tick });
const fill = (s, o, c = 0) => ({ to: o.to, at: BY[o.town] ? BY[o.town].name : '', c: c || o.c });
// i fait signe à la charrette c pour la raison o (whyFlag).
export function raiseFlag(s, c, i, o) {
  const F = st(s), h = roll(s, i, c.id, 1), L = o.k === 'check' && CALL[o.m] ? CALL[o.m] : CALL[o.k]; Object.assign(o, { i, v: c.drv, ph: 0, t: 0, born: s.day * 1440 + s.minute, c: 0 });
  F.on.set(c.id, o); F.who.add(i); F.dn.set(i, o.born + (o.k === 'check' || o.k === 'ride' ? FLAG.rest : 1440)); hold(s, o); say(s, c, o, 'call', i, c.drv, flagLine(L, h, fill(s, o))); return o;
}
function hold(s, o) { const R = s.react || (s.react = {}); R[o.i] = { act: 'hail', tg: o.v, t: s.tick + 40 }; } // sa journée attend (npc_routine), son but aussi (stepMind.hold)
function close(s, F, id, o, rest) { F.on.delete(id); F.who.delete(o.i); F.cd.set(id, s.day * 1440 + s.minute + rest); const R = s.react && s.react[o.i]; if (R && R.act === 'hail' && R.tg === o.v) delete s.react[o.i]; return 0; }

function run(s, F, id, o, now) { // une minute de l'échange
  const c = cartsOf(s).find((q) => q.id === id), i = o.i, n = getNpc(s, i, N), e = s.ext[i], R = s.react || {}, a = R[i], b = R[o.v];
  if (!c || !clear(c) || c.drv !== o.v || !(n.bitFlags & FL.ALIVE) || n.bitFlags & NO_F || !e || e.follow || now - o.born > FLAG.max || (a && (a.act !== 'hail' || a.tg !== o.v)) || b) return close(s, F, id, o, FLAG.no); // un brigand surgit, il s'endort, elle verse : chacun pour soi
  o.t++; hold(s, o); const h = roll(s, o.v, i, o.ph);
  if (o.ph === 0) {
    const A = answerFlag(s, c, o, h % 100); o.c = A.c; o.t = 0;
    if (A.a === 'yes') { o.ph = 1; say(s, c, o, 'yes', o.v, i, flagLine(o.k === 'ride' && !A.c ? YES.free : o.k === 'ride' ? YES.ride : YES[o.k], h, fill(s, o))); return 1; }
    o.ph = 4; o.a = A.a; if (A.a === 'rush') { startRush(s, c); c.eva = o.town; favor(s, i, o.v, -15); } else if (o.k === 'hurt' || o.k === 'beg') favor(s, i, o.v, o.k === 'hurt' ? -12 : -5);
    say(s, c, o, A.a, o.v, i, flagLine(A.a === 'rush' ? RUSH.drv : NO[A.why], h), { why: A.why }); return 1;
  }
  if (o.ph === 4) { say(s, c, o, 'huff', i, o.v, flagLine(o.a === 'rush' ? RUSH.by : HUFF[o.k], h)); return close(s, F, id, o, o.a === 'rush' ? FLAG.rest : FLAG.no); }
  if (o.ph === 1) {
    if (cheb(n.gridX, n.gridY, c.cx, c.cy) <= 1 || cheb(n.gridX, n.gridY, c.x, c.y) <= 1) { o.ph = 2; o.t = 0; return 1; }
    if (o.t > FLAG.walk) { say(s, c, o, 'huff', o.v, i, flagLine(LATE, h), { why: 'slow' }); return close(s, F, id, o, FLAG.no); } strike.toward(s, i, n, c.cx, c.cy); return 1; // un mur, un fossé : il n'y arrive pas
  }
  if (o.k === 'check' && (o.t === 1 || o.t === 4)) say(s, c, o, 'do', i, o.v, flagLine(o.t === 1 ? DO[o.m] || DO.check : DO.check, h + (o.t === 1 ? 0 : 1)));
  if (o.t < FLAG.talk[o.k]) return 1;
  const q = settleFlag(s, c, o); close(s, F, id, o, FLAG.rest); if (q.r !== 'none') say(s, c, o, 'done', i, o.v, flagLine(DONE[q.r], h, fill(s, o, q.c)), { r: q.r, c: q.c }); return 0;
}

// Une minute de jeu (world_tick.stepWorld), après les attelages. Retourne le nombre d'échanges en cours.
export function stepFlags(s) {
  if (s.combat) return 0; const F = st(s), now = s.day * 1440 + s.minute, hour = s.minute / 60;
  for (const [id, o] of [...F.on]) run(s, F, id, o, now);
  if (hour < FLAG.day[0] || hour >= FLAG.day[1]) return F.on.size;
  const Q = new Map(); let any = 0; // charrettes qu'on peut arrêter, rangées par dalles de 8 cases
  for (const c of cartsOf(s)) {
    if (F.on.has(c.id) || F.cd.get(c.id) > now || !open(s, c)) continue; any++;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const k = ((c.x >> 3) + dx) * 4096 + (c.y >> 3) + dy, L = Q.get(k); if (L) L.push(c); else Q.set(k, [c]); }
  }
  if (!any) return F.on.size;
  for (let i = 0, b = 0; i < s.npcCount; i++, b += 64) {
    const x = s.dv.getInt16(b + 4, true), y = s.dv.getInt16(b + 6, true), L = Q.get((x >> 3) * 4096 + (y >> 3)); if (!L || F.dn.get(i) > now) continue;
    for (const c of L) { if (cheb(x, y, c.x, c.y) > FLAG.voice || i === c.drv || i === c.h || F.on.has(c.id)) continue; const o = whyFlag(s, c, i); if (o) { raiseFlag(s, c, i, o); break; } }
  }
  return F.on.size;
}

stepCarter.flag = (s, c) => { stepRush(s, c); const o = flagOf(s, c.id); return !!o && (o.ph === 1 || o.ph === 2); }; // l'attelage attend, son roulier parle
stepMind.hold = (s, i) => (flagOf.who(s, i) || aboard(s, i)) && !!(getNpc(s, i, N).bitFlags & FL.ALIVE); // à la portière, ou à bord : son but l'attend
settleFlag.next = (m) => stepMind.next(m);
