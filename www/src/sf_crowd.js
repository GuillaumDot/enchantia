// www/src/sf_crowd.js — Le Souffle, 21 : ceux qui regardent (pur, 0 DOM/Three ; s.rng seulement). Un combat n'est jamais seul au monde :
// selon son caractère, son métier et ce qui le lie aux deux camps, chacun fuit, se fige, fait cercle, parie, sépare, prend parti, court
// chercher la garde ou profite de la foule pour vider une poche. Les bêtes détalent, les chevaux se cabrent. Le public pèse sur l'élan.
//   cb.wc = { r souffle vu, L: [[être, rôle, x, y, camp, fait]], b: [[a, b, mise]], … }   rien dans la sauvegarde hors du combat
//   rôles : ring cercle · flee fuite · numb figé · part sépare · side prend parti · call court à la garde · come garde qui accourt · pick coupe-bourse · bolt bête
//   stepFightCrowd(s)  sim_core.simTick, chaque pas     callHelp(s, i)  le héros appelle à l'aide     Événements : sf_crowd, sf_bet, sf_part, sf_rear
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { endTurn } from './combat.js';
import { foes, inParty, sideOf, draft, SIDE, stillFighting } from './relations.js';
import { traitsOf } from './hero_traits.js';
import { opinionOf } from './npc_bonds.js';
import { witnesses } from './repute.js';
import { judge } from './judge.js';
import { bladeOf } from './wield.js';
import { npcRole } from './npc_look.js';
import { isWatch, watchNear } from './law_npc.js';
import { thiefRec } from './guild.js';
import { emitSound } from './npc_sense.js';
import { raiseAlarm } from './ward_watch.js';
import { placeNear } from './tidings.js';
import { bornAt } from './tid_born.js';
import { stepSquad } from './squad.js';
import { strike } from './eco_hunt.js';
import { faunaOf } from './fauna.js';
import { yieldTo } from './restraint.js';
import { start } from './amity_fray.js';
import { addElan } from './sf_mods.js';
import { commit } from './sf_core.js';
import { say, LINE } from './sf_crowd_say.js'; import { fearOf, scare } from './fright.js'; import { gather } from './throng.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, Q = {};
// cases : d'où l'on accourt voir, cercle, course ; têtes au plus ; pas entre deux enjambées (cercle, course) ; bruit ; mises ; chance de séparer, d'un garde ; badauds qu'il faut pour peser ; après
export const CROWD = Object.freeze({ see: 15, most: 16, in: 4, out: 6, run: 15, pace: 3, rush: 2, noise: 13, loud: 24, bet: [2, 10], part: 0.22, law: 0.75, push: 3, stay: 140, guard: 45, near: 5, friend: 25, foe: -25 });
const SOFT = /^(gentle|wary|dreamy|pious)$/, BOLD = /^(bold|hot|loyal|hardy|proud)$/, GAME = /^(greedy|jovial|hot|curious|bold|sly|thrifty)$/, STOCK = /^(cow|pig|sheep|goat|hen|chicken|ox|donkey|mule|horse)$/;
const cheb = (a, x, y) => Math.max(Math.abs(a.gridX - x), Math.abs(a.gridY - y)), h = (s, i, k) => (hash2D(i * 17 + k, s.combat ? s.combat.cx * 31 + s.combat.cy : s.tick, (s.seed ^ 0x5fc) >>> 0) >>> 0) % 1000 / 1000;
const temper = (s, i) => traitsOf(s, i).temper.k, live = (s, i) => (getNpc(s, i, P).bitFlags & (FL.ALIVE | FL.ASLEEP)) === FL.ALIVE;

export const LINK = { fright: { fearOf, scare }, throng: { gather } }; // la peur de chacun (fright.js), l'attroupement après (throng.js)

// Ceux qui se battent encore, leur milieu, le plus fort de l'autre camp.
function brawl(s, cb) {
  const o = { x: 0, y: 0, n: 0, foe: -1, kind: 'town', them: 0, at: [] }; let top = -1; for (let k = 0; k < cb.n; k++) {
    const i = cb.slots[k], n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || stillFighting.quit(cb, i)) continue; o.x += n.gridX; o.y += n.gridY; o.n++; o.at.push([n.gridX, n.gridY]);
    if (foes(s, s.playerIdx, i)) { o.them++; if (n.level > top) { top = n.level; o.foe = i; o.kind = n.bitFlags & FL.BEAST ? 'beast' : sideOf(s, i, n) === SIDE.OUTLAW ? 'out' : 'town'; } }
  } if (o.n) { o.x = Math.round(o.x / o.n); o.y = Math.round(o.y / o.n); } else { o.x = cb.cx; o.y = cb.cy; } return o;
}
// Ce que fait le témoin w. B : la mêlée.
export function roleOf(s, w, B, wc) {
  const n = Object.assign({}, getNpc(s, w, N)), e = s.ext[w] || {}, T = temper(s, w), role = npcRole(n, e), op = opinionOf(s, w), wild = B.kind !== 'town'; if ((n.ageLife & 7) < 3) return h(s, w, 1) < 0.3 ? 'numb' : 'flee';
  if (isWatch(s, w, n)) return 'come'; if (LINK.fright && LINK.fright.fearOf(s, w) > 60) return 'flee'; if (thiefRec(s, w) && !wc.pk) { wc.pk = 1; return 'pick'; } const J = B.foe >= 0 ? judge(s, w, B.foe) : null, grit = J ? J.grit : 1, armed = !!bladeOf(s, w);
  if (wild && armed && BOLD.test(T) && grit >= 0.95 && op > CROWD.foe && (wc.sd | 0) < (B.them > 1 ? 2 : 1)) { wc.sd = (wc.sd | 0) + 1; return 'side'; }
  if (role === 'priest' && !wild) return 'part'; if (wild && !wc.cl && !SOFT.test(T) && h(s, w, 2) < 0.6) { wc.cl = 1; return 'call'; }
  const scare = B.kind === 'beast' ? 0.3 : wild ? 0.2 : 0.08; if (grit < scare || (SOFT.test(T) && h(s, w, 4) < (wild ? 0.85 : 0.4))) return h(s, w, 3) < 0.18 ? 'numb' : 'flee'; if (!wild && /^(gentle|pious|loyal)$/.test(T) && !wc.pt) { wc.pt = 1; return 'part'; } if (!wild && !wc.cl && /^(loyal|hardy|wary|stoic)$/.test(T)) { wc.cl = 1; return 'call'; } return 'ring';
}
const favour = (s, w, B) => { const op = opinionOf(s, w); return B.kind !== 'town' ? 1 : op >= CROWD.friend / 2 ? 1 : op <= CROWD.foe / 2 ? -1 : (s.ext[w] || {}).town === (s.ext[B.foe] || {}).town ? (h(s, w, 5) < 0.6 ? -1 : 0) : h(s, w, 5) < 0.4 ? 1 : 0; };
// Une place du cercle, du côté d'où il vient ; pas deux sur la même case, jamais au ras des lames.
function seat(s, w, B, L) {
  const n = getNpc(s, w, N), a0 = Math.atan2(n.gridY - B.y, n.gridX - B.x), busy = new Set(L.map((q) => q[2] + ',' + q[3])); for (let k = 0; k < 22; k++) {
    const a = a0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.28, r = CROWD.in + (w + k) % (CROWD.out - CROWD.in + 1), x = Math.round(B.x + Math.cos(a) * r), y = Math.round(B.y + Math.sin(a) * r); if (busy.has(x + ',' + y) || (s.blocked && s.blocked(x, y)) || B.at.some(([fx, fy]) => Math.max(Math.abs(fx - x), Math.abs(fy - y)) < 3)) continue; return [x, y];
  } return [n.gridX, n.gridY];
}
const away = (s, i, B, r = CROWD.run) => { const n = getNpc(s, i, N), dx = n.gridX - B.x, dy = n.gridY - B.y, d = Math.hypot(dx, dy) || 1, a = d < 1.5 ? h(s, i, 6) * 6.28 : Math.atan2(dy, dx); return [Math.round(B.x + Math.cos(a) * r), Math.round(B.y + Math.sin(a) * r)]; };

const guardFor = (s, i) => { const g = watchNear(s, i, -1, CROWD.guard); return g >= 0 && getNpc(s, g, Q).bitFlags & FL.COMBAT ? -1 : g; }; // pas celui qui se bat déjà

function open(s, cb) {
  const B = brawl(s, cb), wc = cb.wc = { r: -1, L: [], b: [], hp: 0, kind: B.kind, foe: B.foe, n0: B.them, mv: 0 }, me = s.playerIdx, inIt = new Set(); for (let k = 0; k < cb.n; k++) inIt.add(cb.slots[k]); if (B.foe < 0) return wc;
  const W = witnesses(s, B.x, B.y, -1, CROWD.see).filter((i) => !inIt.has(i) && !(s.ext[i] || {}).bd && !(s.ext[i] || {}).peer).sort((a, b) => cheb(getNpc(s, a, N), B.x, B.y) - cheb(getNpc(s, b, Q), B.x, B.y)).slice(0, CROWD.most);
  for (const w of W) { const r = roleOf(s, w, B, wc), g = r === 'flee' ? away(s, w, B) : r === 'ring' || r === 'pick' || r === 'part' ? seat(s, w, B, wc.L) : [getNpc(s, w, N).gridX, N.gridY]; wc.L.push([w, r, g[0], g[1], favour(s, w, B), 0]); }
  const G = wc.L.filter((q) => q[1] === 'ring' && GAME.test(temper(s, q[0])) && (getNpc(s, q[0], N).copper | 0) >= CROWD.bet[0] * 2); for (let k = 0; k + 1 < G.length && wc.b.length < 2; k += 2) { // deux parieurs : l'un mise sur vous, l'autre contre
    const [a, b] = G[k][4] >= G[k + 1][4] ? [G[k][0], G[k + 1][0]] : [G[k + 1][0], G[k][0]], c = Math.max(CROWD.bet[0], Math.min(CROWD.bet[1], getNpc(s, a, N).copper >> 1, getNpc(s, b, Q).copper >> 1)); wc.b.push([a, b, c]);
  }
  for (let i = 0; i < s.npcCount; i++) { // les bêtes
    if (i === me || inIt.has(i)) continue; const n = getNpc(s, i, N); if (!(n.bitFlags & FL.BEAST) || !(n.bitFlags & FL.ALIVE) || cheb(n, B.x, B.y) > CROWD.see) continue; const e = s.ext[i] || {}, tame = STOCK.test(e.kind || '') || e.tamed || e.follow, prey = STOCK.test(e.kind || '') || n.beastVar === 3 || (faunaOf(e) && /^(stag|roe|chamois|tarpan|aurochs|fox|hare)$/.test(e.kind));
    if (!prey && !tame) continue; if (e.of >= 0 || e.rider >= 0 || e.follow || e.pen || (tame && e.kind === 'horse')) { if (e.kind === 'horse') s.events.push({ t: 'sf_rear', idx: i, tick: s.tick }); continue; } strike.rout(s, i, B.x, B.y); const g = away(s, i, B, CROWD.see + 4); wc.L.push([i, 'bolt', g[0], g[1], 0, 0]);
  } return wc;
}

// Un souffle vient de finir : le bruit porte, on crie, on parie, on sépare, on vole ; le public prend parti.
function breath(s, cb, wc) {
  const B = brawl(s, cb), me = s.playerIdx; wc.r = cb.round; if (B.foe < 0 && !wc.L.length) return; emitSound(s, B.x, B.y, CROWD.noise, 'fight', me); const p = getNpc(s, me, P), f = wc.foe >= 0 ? getNpc(s, wc.foe, Q) : null, hp = [p.hp / Math.max(1, p.maxHp), f ? f.hp / Math.max(1, f.maxHp) : 1], was = wc.hp || hp, hit = was[1] - hp[1], hurt = was[0] - hp[0]; wc.hp = hp;
  const ring = wc.L.filter((q) => q[1] === 'ring' && live(s, q[0])); let v = 0, said = 0; for (const q of ring) v += q[4];
  if (cb.round === 1 || wc.o === undefined) { wc.o = 1; for (const [a, b, c] of wc.b) { say(s, a, b, 'bet', LINE.bet(c, 0)); say(s, b, a, 'bet', LINE.bet(c, 1)); s.events.push({ t: 'sf_bet', k: 'on', a, b, c, tick: s.tick }); } for (const q of wc.L) if (q[1] === 'numb') { say(s, q[0], me, 'gasp', ''); } else if (q[1] === 'flee' && !said) { said = 1; say(s, q[0], me, 'cower', LINE.pick('flee', h(s, q[0], 7), wc.kind)); } }
  else for (const q of ring) { if (said > 1) break; if (h(s, q[0], cb.round + 9) < 0.45) continue; const k = hit > 0.18 ? (q[4] < 0 ? 'ouch' : 'cheer') : hurt > 0.18 ? (q[4] < 0 ? 'cheer' : 'ouch') : q[4] > 0 ? 'go' : q[4] < 0 ? 'boo' : 'look'; say(s, q[0], me, k === 'boo' ? 'mock' : k === 'ouch' || k === 'look' ? 'gasp' : 'cheer', LINE.pick(k, h(s, q[0], cb.round), wc.kind)); said++; }
  if (Math.abs(v) >= CROWD.push && cb.round % 2 === 0) { const up = v > 0 ? 1 : -1; addElan(s, me, up, 'la foule'); if (f && !(f.bitFlags & FL.BEAST)) addElan(s, wc.foe, -up, 'la foule'); s.events.push({ t: 'sf_crowd', k: up, n: ring.length, first: !wc.up, tick: s.tick }); wc.up = up; }
  for (const q of wc.L) {
    if (!live(s, q[0]) || getNpc(s, q[0], N).bitFlags & FL.COMBAT) continue; const near = B.at.some(([x, y]) => cheb(getNpc(s, q[0], N), x, y) <= 2);
    if (q[1] === 'ring' && near) { [q[2], q[3]] = seat(s, q[0], B, wc.L); say(s, q[0], me, 'cower', ''); } // les lames viennent vers lui : il recule
    if (q[1] === 'part' && !cb.dead) cease(s, cb, q[0], CROWD.part); if (q[1] === 'pick' && !q[5] && cb.round >= 2) filch(s, cb, wc, q);
    if (q[1] === 'numb' && near) { q[1] = 'flee'; [q[2], q[3]] = away(s, q[0], B); }
  }
}
// « Assez ! » Qui a l'autorité, ou le cœur, les fait baisser les bras ; plus volontiers si vous avez vous-même retenu votre lame.
export function cease(s, cb, w, p) {
  const a = cb.br && cb.br.A[s.playerIdx], still = !a || !/^(quick|strike|heavy|final|shoot|cast|shove)$/.test(a.k); say(s, w, s.playerIdx, 'calm', LINE.pick(p > 0.5 ? 'law' : 'part', h(s, w, cb.round), 'town')); let k = 0;
  for (let j = 0; j < cb.n; j++) { const f = cb.slots[j], n = getNpc(s, f, Q); if (!foes(s, s.playerIdx, f) || foes.enemy(s, s.playerIdx, f) || !(n.bitFlags & FL.ALIVE) || n.bitFlags & FL.BEAST || sideOf(s, f, n) === SIDE.OUTLAW || stillFighting.quit(cb, f)) continue; if (s.rng() < p * (still ? 1.3 : 0.5) * (/^(hot|grim|proud)$/.test(temper(s, f)) ? 0.5 : 1)) { yieldTo.leave(s, f); k++; s.events.push({ t: 'sf_part', idx: w, d: f, tick: s.tick }); } } return k;
}
function filch(s, cb, wc, q) { // tous regardent ailleurs
  const n = Object.assign({}, getNpc(s, q[0], N)); let v = -1, bc = 3; for (const o of wc.L) { if (o === q || o[1] !== 'ring') continue; const m = getNpc(s, o[0], Q); if (cheb(m, n.gridX, n.gridY) <= CROWD.near && (m.copper | 0) > bc) { bc = m.copper | 0; v = o[0]; } } if (v < 0) return;
  const c = Math.min(8, Math.ceil(bc * 0.25)); setNpc(s, v, { copper: bc - c }); setNpc(s, q[0], { copper: (n.copper | 0) + c }); q[5] = 1; q[1] = 'flee'; [q[2], q[3]] = away(s, q[0], { x: cb.cx, y: cb.cy }); s.events.push({ t: 'robbed', idx: v, by: q[0], c, f: '', g: 0, how: 'crowd', tick: s.tick });
}
// Le héros appelle à l'aide : le bruit court loin, les plus braves du cercle entrent, la garde accourt.
export function callHelp(s, i) {
  const cb = s.combat, wc = cb.wc || open(s, cb), n = Object.assign({}, getNpc(s, i, P)); cb.hc = cb.round + 4; // on ne crie pas à chaque souffle
  emitSound(s, n.gridX, n.gridY, CROWD.loud, 'shout', i); let k = 0; for (const q of wc.L) { if (q[1] !== 'ring' && q[1] !== 'numb') continue; const T = temper(s, q[0]), op = opinionOf(s, q[0]); if (wc.kind !== 'town' && (op >= CROWD.friend || BOLD.test(T)) && op > CROWD.foe && k < 2 && (bladeOf(s, q[0]) || op >= CROWD.friend)) { q[1] = 'side'; k++; } }
  const g = guardFor(s, i); if (g >= 0 && !wc.L.some((q) => q[0] === g)) wc.L.push([g, 'come', n.gridX, n.gridY, 0, 0]); for (const q of wc.L) if (q[1] === 'come') k++; s.events.push({ t: 'sf_help', idx: i, n: k, tick: s.tick }); return { ok: true, n: k };
}

// Un sort, dans une bagarre de rue : le cercle se défait. Restent le curieux, le hardi et l'érudit ; la Nuit vide la place, et la garde accourt.
export function crowdAwe(s, i, dark) {
  const cb = s.combat, wc = cb && cb.wc; if (!wc) return 0; const B = brawl(s, cb); let c = 0; for (const q of wc.L) { if (!/^(ring|part|pick)$/.test(q[1])) continue; const T = temper(s, q[0]), keep = npcRole(getNpc(s, q[0], N), s.ext[q[0]] || {}) === 'scholar' || /^(curious|bold|stoic)$/.test(T); if (keep && !(dark && T === 'stoic')) { say(s, q[0], i, 'gasp', LINE.pick('magic', h(s, q[0], 11), 'town')); continue; } if (!dark && h(s, q[0], 12) < 0.35) { q[4] = -1; continue; } q[1] = h(s, q[0], 13) < 0.15 ? 'numb' : 'flee'; [q[2], q[3]] = away(s, q[0], B); c++; if (c < 3) say(s, q[0], i, 'cower', LINE.pick('witch', h(s, q[0], 14), 'town')); }
  if (dark && LINK.fright) LINK.fright.scare(s, cb.cx, cb.cy, { r: CROWD.see, v: 45, by: i, why: 'magic' }); if (dark || c > 3) { const g = guardFor(s, i); if (g >= 0 && !wc.L.some((q) => q[0] === g)) wc.L.push([g, 'come', cb.cx, cb.cy, 0, 0]); } return c;
}

// Un pas de chacun vers sa place ; ce qu'il fait en arrivant.
function move(s, cb, wc) {
  for (const q of wc.L) {
    const [i, r] = q; if (r === 'numb' || (s.tick + i) % (r === 'ring' || r === 'part' || r === 'pick' ? CROWD.pace : CROWD.rush)) continue; const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.ASLEEP | FL.COMBAT)) continue;
    if (r === 'call' && !q[5]) { q[5] = 1; const g = guardFor(s, i); say(s, i, wc.foe, 'call', LINE.pick('call', h(s, i, 4), wc.kind)); if (g < 0) { q[1] = 'flee'; [q[2], q[3]] = away(s, i, { x: cb.cx, y: cb.cy }); emitSound(s, n.gridX, n.gridY, CROWD.loud, 'shout', i); continue; } q[6] = g; }
    if (r === 'call') { const g = getNpc(s, q[6], Q); if (cheb(g, n.gridX, n.gridY) > 2) { stepSquad.walk(s, i, g.gridX, g.gridY); continue; } q[1] = 'ring'; [q[2], q[3]] = seat(s, i, brawl(s, cb), wc.L); if (!wc.L.some((o) => o[0] === q[6])) wc.L.push([q[6], 'come', cb.cx, cb.cy, 0, 0]); const tn = placeNear(n.gridX, n.gridY, 40); if (wc.kind === 'out' && tn >= 0 && wc.foe >= 0) raiseAlarm(s, tn, q[6], wc.foe, 'bandit'); continue; }
    if (r === 'come' || r === 'side') { const B = brawl(s, cb); if (cheb(getNpc(s, i, N), B.x, B.y) > CROWD.in) { stepSquad.walk(s, i, B.x, B.y); continue; } if (wc.kind === 'town') { if (q[5] !== cb.round) { q[5] = cb.round; cease(s, cb, i, CROWD.law); } } else if (draft(s, i) >= 0) s.events.push({ t: 'squad_join', idx: i, foe: false, tick: s.tick }); continue; }
    if (n.gridX === q[2] && n.gridY === q[3]) continue; const d0 = cheb(n, q[2], q[3]); stepSquad.walk(s, i, q[2], q[3]); const m = getNpc(s, i, N), d1 = cheb(m, q[2], q[3]); if (d1 >= d0 && r !== 'pick' && ++q[5] > 3) { q[2] = m.gridX; q[3] = m.gridY; q[5] = 0; } // il n'y arrivera pas : il reste là
  }
}
export function stepFightCrowd(s) {
  const cb = s.combat; if (!cb || !cb.br || s.playerIdx < 0 || cb.over) return 0; const wc = cb.wc || open(s, cb); if (wc.r !== cb.round) breath(s, cb, wc); if (s.combat !== cb) return 0; move(s, cb, wc); return wc.L.length;
}

// Le combat finit : les paris se règlent, on félicite ou on plaint, on reste un moment ; ce soir, on racontera.
export function closeCrowd(s, cb) {
  const wc = cb.wc; if (!wc) return 0; const me = s.playerIdx, p = Object.assign({}, getNpc(s, me, P)), up = p.hp > 0 && !(cb.aw && cb.aw[me]) && !(cb.down && cb.down[me]) && !(cb.out && cb.out.has(me)); let foe = 0, dead = 0; for (let k = 0; k < cb.n; k++) { const i = cb.slots[k]; if (i === me || inParty(s, i)) continue; const n = getNpc(s, i, Q); if (n.bitFlags & FL.DEAD) dead++; else if (n.bitFlags & FL.ALIVE && !stillFighting.quit(cb, i) && foes(s, me, i)) foe++; }
  const won = up && !foe, R = s.react || (s.react = {}); let said = 0, seen = 0; for (const q of wc.L) {
    const i = q[0], n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.BEAST | FL.ASLEEP)) continue; if (q[1] === 'flee' || q[1] === 'numb') { if (!R[i]) R[i] = { act: 'shelter', t: s.tick + 300 }; continue; } if ((R[i] && !(won && R[i].act === 'shelter')) || q[1] === 'come') continue;
    seen++; R[i] = { act: 'gawk', x: n.gridX, y: n.gridY, cx: cb.cx, cy: cb.cy, t: s.tick + CROWD.stay + Math.floor(h(s, i, 8) * 100) }; if (said < 2 && q[1] === 'ring') { said++; const k = dead && wc.kind === 'town' ? 'awe' : won ? (q[4] < 0 ? 'sour' : 'won') : 'lost'; say(s, i, me, k === 'won' ? 'praise' : k === 'awe' ? 'gasp' : 'pity', LINE.pick(k, h(s, i, 11), wc.kind)); }
  }
  for (const [a, b, c] of wc.b) { if (!live(s, a) || !live(s, b)) continue; const [w, l] = won ? [a, b] : [b, a], m = Math.min(c, getNpc(s, l, Q).copper | 0); if (!m) continue; setNpc(s, l, { copper: Q.copper - m }); setNpc(s, w, { copper: (getNpc(s, w, N).copper | 0) + m }); s.events.push({ t: 'sf_bet', k: 'pay', a: w, b: l, c: m, tick: s.tick }); say(s, w, l, 'bet', LINE.bet(m, 2)); }
  if (seen >= 2 && wc.n0) bornAt(s, 'sfight', cb.cx, cb.cy, { lv: 1, a: [wc.kind === 'beast' ? 0 : wc.kind === 'out' ? 1 : 2, Math.max(1, wc.n0), won ? 1 : cb.aw && cb.aw[me] ? 2 : 0, dead] }); if (LINK.throng && dead && seen >= 2) LINK.throng.gather(s, cb.cx, cb.cy, { why: 'body', by: me, n: seen }); return seen;
}
// Une rixe entre habitants (amity_fray.start) : les mêmes badauds, hors de tout combat du héros ; la routine les reprend quand c'est fini.
export function crowdFray(s, f) {
  const B = { x: f.x, y: f.y, at: [[f.x, f.y]], kind: 'town', foe: f.b }, L = [], R = s.react || (s.react = {}); let k = 0; for (const w of witnesses(s, f.x, f.y, f.a, 12)) {
    if (w === f.b || R[w] || (s.ext[w] || {}).peer || L.length >= 8 || (getNpc(s, w, N).ageLife & 7) < 3 || isWatch(s, w, N)) continue; if (SOFT.test(temper(s, w))) { R[w] = { act: 'shelter', t: s.tick + 200 }; continue; } const c = seat(s, w, B, L); L.push([w, 'ring', c[0], c[1]]); R[w] = { act: 'gawk', x: c[0], y: c[1], cx: f.x, cy: f.y, t: s.tick + 260 }; if (k++ < 2) say(s, w, k % 2 ? f.a : f.b, k % 2 ? 'cheer' : 'gasp', LINE.pick(k % 2 ? 'go' : 'look', h(s, w, 12), 'town'));
  } return L.length;
}
const fate0 = endTurn.fate; endTurn.fate = (s, cb) => { const r = fate0 ? fate0(s, cb) : ''; closeCrowd(s, cb); return r; };
start.seen = crowdFray; commit.plays.help = { r: 0, f: (s, i) => callHelp(s, i) };
