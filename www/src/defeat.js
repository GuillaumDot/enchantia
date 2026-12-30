// www/src/defeat.js — Perdre n'est pas la fin : ce que les vainqueurs font du héros resté à terre (pur, 0 DOM/Three ; s.rng seulement).
// Le combat fini, son sort se décide d'après qui l'a couché (surrender.mercyOf, justice, faim d'une bête) et ce qu'il a joué au sol
// (sf_ground.js : faire le mort, implorer, ramper). Deux secondes plus tard le noir tombe ; il rouvre les yeux ailleurs, ou au même endroit.
//   'left' laissé là · 'robbed' dépouillé (celui qui l'a fait porte son arme : on peut la lui reprendre) · 'taken' prisonnier d'un camp
//   'sold' vendu, deux jours de labeur, une autre ville · 'tended' ramassé et soigné par quelqu'un · 'jailed' la garde · 'mauled' une bête · 'dead'
//   settleDefeat(s, cb)  crochet de combat.endTurn     stepDefeat(s, clk)  sim_core.simTick, et openRest (partie quittée à terre)
// ext[héros].fate = [sort, vainqueur, tick] en attendant le noir ; ext[héros].cap = [groupe, x, y, jour de fin, rappels] prisonnier.
// Événements : 'defeat' {idx, by, fate}, 'body' {k: 'woke', why, mins, robbed, by, place}, 'captive' {k: 'caught' | 'free' | 'sold', by}.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { endTurn, enterCombat } from './combat.js';
import { fall } from './combat_body.js';
import { sideOf, inParty, provoke, SIDE, REL } from './relations.js';
import { mercyOf } from './surrender.js';
import { duesOf, jailPlayer } from './justice.js';
import { groupsOf } from './causes.js';
import { homeOf } from './zone_ledger.js';
import { putHoard } from './foyer_loot.js';
import { placeNear } from './tidings.js';
import { SETTLEMENTS } from './settlement.js';
import { roomAt, roomSpots } from './interiors.js';
import { passTime } from './rest.js';
import { safeSpot, openRest } from './rest_open.js';
import { addOpinion, opinionOf } from './npc_bonds.js';
import { remember } from './memo.js';
import { traitsOf } from './hero_traits.js';
import { victors, kindOfFoe } from './sf_ground.js';

const FL = MATH_CAPS.FLAGS, A = {}, B = {}, SOFT = { gentle: 1, pious: 1, loyal: 1, jovial: 1, dreamy: 1, curious: 1 }, SELL = { greedy: 1, sly: 1, thrifty: 1 };
export const FATE = Object.freeze({ wait: 22, help: 60, camp: 140, beg: 22, hungry: 150, hp: { left: 0.14, robbed: 0.16, tended: 0.45, taken: 0.3, sold: 0.5, mauled: 0.1, jailed: 0.35 }, mins: { left: 210, robbed: 160, tended: 560, taken: 300, sold: 2900, mauled: 240, jailed: 60 }, days: 2, leash: 3, far: 16, eye: 8, ami: 240 }); // ticks avant le noir ; cases où l'on trouve de l'aide, un camp ; ce que vaut une supplique ; faim d'une bête qui mange ; PV rendus, minutes passées ; jours de captivité ; laisse, évasion réussie, œil d'un geôlier
const ext = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
const cheb = (a, x, y) => Math.max(Math.abs(a.gridX - x), Math.abs(a.gridY - y));
const isGuard = (s, i, n) => ((((s.ext[i] || {}).cls) ?? n.primaryDisc) & 7) === 0 && n.faction === 1 && (n.ageLife & 7) >= 3;

// Quelqu'un du pays le trouvera-t-il ? Le plus proche, le plus doux d'abord : [indice] ou -1.
export function helperOf(s, x, y, not = -1) {
  let best = -1, bd = 1e9; for (let i = 0; i < s.npcCount; i++) { const n = getNpc(s, i, B), f = n.bitFlags; if (i === s.playerIdx || i === not || !(f & FL.ALIVE) || f & (FL.BEAST | FL.HOSTILE | FL.PRISON) || n.faction !== 1 || (n.ageLife & 7) < 3) continue; const d = cheb(n, x, y); if (d > FATE.help) continue;
    const c = d - (inParty(s, i) ? 60 : 0) - (((s.ext[i] || {}).cls & 7) === 3 ? 25 : 0) - (SOFT[traitsOf(s, i).temper.k] ? 12 : 0) - opinionOf(s, i) / 3; if (c < bd && opinionOf(s, i) > -40) { bd = c; best = i; } } return best;
}
const campOf = (s, by) => { const g = s.ext[by] && s.ext[by].grp; if (g === undefined) return null; const G = groupsOf(s, true).G.get(g), f = homeOf(s, g); return G ? { g, i: f, x: f >= 0 ? s.w.zn.f[f][0] : G.x, y: f >= 0 ? s.w.zn.f[f][1] : G.y, n: G.n } : null; };

// Le sort du héros : { k, by }. H : ce qu'il a joué au sol.
export function fateOf(s, cb) {
  const me = s.playerIdx, p = Object.assign({}, getNpc(s, me, A)), H = cb.hf || {}, V = victors(s, cb), last = cb.downBy && cb.downBy[me], by = V.some((v) => v[0] === last) ? last : V.length ? V[0][0] : -1, r = s.rng(), aid = () => helperOf(s, p.gridX, p.gridY, by) >= 0;
  const alone = (k) => ({ k: k === 'left' && r < 0.45 && aid() ? 'tended' : k, by }); if (by < 0) return alone(aid() ? (r < 0.7 ? 'tended' : 'left') : 'left'); if (H.crawl && V[0][1] >= 5) return alone('left'); // il s'est traîné hors de leur vue
  const n = getNpc(s, by, B), e = s.ext[by] || {}, kind = kindOfFoe(s, by); if (kind !== 'man') { if (H.feign > 0) return alone('left'); const eats = kind === 'ghoul' || (kind === 'wolf' && (n.hunger | 0) > FATE.hungry); return eats && r < (kind === 'ghoul' ? 0.6 : 0.3) ? { k: 'dead', by } : { k: 'mauled', by }; }
  const side = sideOf(s, by, n), T = placeNear(p.gridX, p.gridY, 60), tn = e.town ?? (T >= 0 ? T : undefined); if (side === SIDE.TOWN) { const d = tn !== undefined ? duesOf(s, tn) : null; return isGuard(s, by, n) && d && d.lvl > 0 ? { k: 'jailed', by, tn, days: Math.max(1, d.lvl) } : alone('left'); }
  const M = mercyOf(s, by, me), oath = /^(sworn|blood|contract)$/.test(M.why); if (H.feign > 0) return alone(oath ? 'left' : 'robbed'); if (M.r === 'refuse' && oath && !(H.beg && M.why !== 'contract' && r < FATE.beg / 100)) return { k: 'dead', by };
  if (M.r === 'spare' || (M.r === 'hunt' && r < 0.5) || (H.beg && r < FATE.beg / 100)) return alone('left'); const C = campOf(s, by), tk = traitsOf(s, by).temper.k;
  if (M.r === 'refuse' && C && C.n > 1 && cheb(p, C.x, C.y) <= FATE.camp) return SELL[tk] && r < 0.6 ? { k: 'sold', by } : { k: 'taken', by }; if (SELL[tk] && r < 0.18) return { k: 'sold', by }; return { k: 'robbed', by };
}

export function settleDefeat(s, cb) {
  const me = s.playerIdx; if (me < 0 || !cb || !cb.down || !(cb.down[me] > 0) || !cb.br || fall.mate(s, cb, me, true)) return ''; // les siens tiennent le terrain : ils le relèvent (bodyTurn)
  delete cb.down[me]; const f = fateOf(s, cb), e = ext(s, me); s.events.push({ t: 'defeat', idx: me, by: f.by, fate: f.k, tick: s.tick });
  if (f.k === 'dead') { s.events.push({ t: 'death', idx: me, by: f.by, late: true, tick: s.tick }); return 'dead'; }
  e.fate = [f.k, f.by, s.tick + FATE.wait, f.tn ?? -1, f.days | 0]; for (let k = 0; k < cb.n; k++) { const i = cb.slots[k]; if (i !== me && !inParty(s, i)) ext(s, i).calm = s.tick + REL.routT; } return f.k; // ils ont ce qu'ils voulaient
}
endTurn.fate = settleDefeat; openRest.fallen = (s, clk, now) => stepDefeat(s, clk, now);

// Ce qu'on lui prend : la bourse, un repas, l'arme si on la veut. Tout passe à `to` (ou au trésor du camp C) : rien ne disparaît.
export function strip(s, to, C = null, all = false) {
  const me = s.playerIdx, e = ext(s, me), n = getNpc(s, me, A), c = Math.floor((n.copper | 0) * (all ? 1 : 0.8)), t = to >= 0 ? ext(s, to) : null, L = {}, w = e.gear && e.gear.weapon; if (c > 0) setNpc(s, me, { copper: (n.copper | 0) - c });
  const take = (k, q = 1) => { L[k] = (L[k] | 0) + q; if (e.inv[k] > 0) { e.inv[k] -= q; if (e.inv[k] <= 0) delete e.inv[k]; } };
  if (w && w !== 'fists') { const it = s.items && s.items.find((x) => x.owner === me && x.key === w); if (it && to >= 0) it.owner = to; else take(w); e.gear.weapon = 'fists'; } for (const k of ['bread', 'meat', 'jerky', 'cheese']) if (e.inv[k] > 0) { take(k, all ? e.inv[k] : 1); break; }
  if (C && C.i >= 0 && s.w && s.w.zn) putHoard(s, C.i, { c, it: L }); else if (t) { t.inv = t.inv || {}; for (const k in L) t.inv[k] = (t.inv[k] | 0) + L[k]; if (c > 0) setNpc(s, to, { copper: Math.min(65535, (getNpc(s, to, B).copper | 0) + c) }); }
  if (c > 0 || Object.keys(L).length) s.events.push({ t: 'robbed', idx: me, by: to, c, f: '', g: 0, how: 'defeat', w: w !== 'fists' ? w : '', tick: s.tick }); return { c, w: w && w !== 'fists' ? w : '' };
}
function put(s, x, y) { const me = s.playerIdx; let at = null; for (let r = 0; r < 14 && !at; r++) for (let dy = -r; dy <= r && !at; dy++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r && !(s.blocked && s.blocked(x + dx, y + dy, me))) { at = [x + dx, y + dy]; break; } if (at) setNpc(s, me, { gridX: at[0], gridY: at[1] }); const q = safeSpot(s, me); if (q) setNpc(s, me, { gridX: q[0], gridY: q[1] }); }

function wakeAs(s, f) {
  const me = s.playerIdx, e = ext(s, me), [k, by] = f, n = Object.assign({}, getNpc(s, me, A)); let mins = FATE.mins[k], took = { c: 0, w: '' }, who = by, place = -1; delete e.fate; if (s.host && s.host.ids.size) mins = Math.min(mins, FATE.ami); // un ami sur l'île ne dort pas : pas deux jours d'un bloc
  setNpc(s, me, { hp: Math.max(1, Math.round(n.maxHp * FATE.hp[k])), bitFlags: ((n.bitFlags & ~(FL.DEAD | FL.FLEE | FL.COMBAT | FL.CARCASS)) | FL.ALIVE) >>> 0, actionAnim: 0, injuryFlags: n.injuryFlags & ~32, fatigue: Math.min(200, (n.fatigue | 0) + 40) }); // le sang s'est arrêté tout seul, ou une main l'a arrêté
  const C = k === 'taken' ? campOf(s, by) : null; if (k === 'robbed') took = strip(s, by); else if (k === 'sold') took = strip(s, by, null, true); else if (k === 'taken') took = strip(s, by, C, true);
  if (k === 'mauled') for (const q of ['meat', 'jerky', 'fish']) if (e.inv[q] > 0) { delete e.inv[q]; break; } // elle a eu à manger
  if (k === 'tended') { who = helperOf(s, n.gridX, n.gridY, by); const h = who >= 0 && s.ext[who]; if (h) { const rm = h.house && roomAt(h.house[0], h.house[1]), bed = rm && roomSpots(rm, 'bed')[0]; if (bed) setNpc(s, me, { gridX: bed[0], gridY: bed[1] }); else { const c = h.house || h.home; if (c) put(s, c[0], c[1]); } addOpinion(s, who, 12); s.events.push({ t: 'care', a: who, d: me, k: 'mate', tick: s.tick }); remember(s, 'save', who, me, {}); } }
  if (C) { put(s, C.x, C.y); e.cap = [C.g, getNpc(s, me, A).gridX, A.gridY, s.day + FATE.days, 0]; } else if (k === 'sold') place = sell(s, n);
  if (k === 'jailed') { const j = jailPlayer(s, f[3], f[4]); if (!j.jail) mins = 30; } const r = { mins: 0 }; for (let left = mins; left > 0 && getNpc(s, me, A).bitFlags & FL.ALIVE; left -= 480) { const q = passTime(s, Math.min(480, left), { asleep: [me] }); r.mins += q.mins; if (mins > 480 || C) setNpc(s, me, { hunger: Math.min(110, getNpc(s, me, A).hunger | 0), thirst: Math.min(90, A.thirst | 0), cold: Math.min(80, A.cold | 0) }); if (!q.mins) break; } if (k === 'tended') setNpc(s, me, { hunger: Math.min(60, getNpc(s, me, A).hunger | 0), thirst: Math.min(40, A.thirst | 0) }); if (!(getNpc(s, me, A).bitFlags & FL.ALIVE)) return k;
  setNpc(s, me, { bitFlags: A.bitFlags & ~FL.ASLEEP }); if (k !== 'jailed' && k !== 'tended') { const q = safeSpot(s, me); if (q) setNpc(s, me, { gridX: q[0], gridY: q[1] }); } s.graceT = s.tick + 40;
  s.events.push({ t: 'body', idx: me, k: 'woke', why: k, robbed: took.c, w: took.w, by: who, place, mins: r.mins, tick: s.tick }); return k;
}
function sell(s, n) { // vendu loin d'ici : on le lâche aux portes d'un autre bourg
  const here = placeNear(n.gridX, n.gridY, 60), L = SETTLEMENTS.filter((t) => t.kind !== 'cross' && t.id !== here).sort((a, b) => Math.hypot(a.x - n.gridX, a.y - n.gridY) - Math.hypot(b.x - n.gridX, b.y - n.gridY)), t = L[Math.min(L.length - 1, (hash2D(s.day, n.gridX) >>> 0) % 2)]; if (!t) return -1;
  put(s, t.x + (t.r | 0) + 2, t.y); const me = s.playerIdx; setNpc(s, me, { copper: 2 }); return SETTLEMENTS.indexOf(t);
}

// Prisonnier : il peut marcher un peu ; qui s'éloigne sous l'œil d'un geôlier est ramené, puis combattu. Assez loin, ou les jours passés, il est libre.
function captive(s, e) {
  const [g, x, y, end, seen] = e.cap, me = s.playerIdx, p = Object.assign({}, getNpc(s, me, A)), d = cheb(p, x, y); let eye = -1, any = 0, one = -1; // qui veille ; combien ; l'un d'eux
  for (let i = 0; i < s.npcCount; i++) { if (!s.ext[i] || s.ext[i].grp !== g || i === me) continue; const n = getNpc(s, i, B); if (!(n.bitFlags & FL.ALIVE)) continue; if (cheb(n, x, y) < 24) { any++; one = i; } if (!(n.bitFlags & FL.ASLEEP)) { if (d <= FATE.leash) s.ext[i].calm = Math.max(s.ext[i].calm | 0, s.tick + 40); if (cheb(n, p.gridX, p.gridY) <= FATE.eye - (p.posture % 3) * 2) eye = i; } }
  if (!any || d >= FATE.far) { delete e.cap; s.events.push({ t: 'captive', k: 'free', idx: me, by: g, tick: s.tick }); return; }
  if (s.day >= end && d <= FATE.leash) { delete e.cap; const by = eye >= 0 ? eye : one; e.fate = ['sold', by, s.tick, -1, 0]; s.events.push({ t: 'captive', k: 'sold', idx: me, by, tick: s.tick }); return; }
  if (d <= FATE.leash || eye < 0 || s.combat) return; e.cap[4] = seen + 1; s.events.push({ t: 'captive', k: 'caught', idx: me, by: eye, n: seen + 1, tick: s.tick });
  if (seen < 1) { setNpc(s, me, { hp: Math.max(1, p.hp - 6) }); put(s, x, y); } else { delete e.cap; for (const i of groupsOf(s, true).G.get(g).ids) { const q = ext(s, i); q.calm = 0; } provoke(s, eye, true); enterCombat(s, eye); } // la seconde fois, ils n'ont plus de patience
}
export function stepDefeat(s, clk = 0, now = false) {
  const e = s.playerIdx >= 0 && s.ext[s.playerIdx]; if (!e) return ''; if (e.fate && !s.combat && (now || s.tick >= e.fate[2])) return wakeAs(s, e.fate); if (e.cap && clk && !e.fate) captive(s, e); return '';
}
