// www/src/ambition_king.js — Ce que veut le roi, et ce qu'il en fait (pur, 0 DOM/Three ; aléa : hachage). Chaque roi a son dessein, tiré
// de l'humeur de son règne (crown_rule.temperOf : juste, avare, guerrier, fastueux) et de son tempérament (hero_traits) : agrandir le
// royaume, le fermer aux étrangers, chasser les brigands, purger les forêts des loups, ne penser qu'à lui et aux siens, tenir son
// peuple par la peur, ou être aimé de lui. Les circonstances le font changer : des bandes aux portes de plusieurs bourgs font un roi
// qui chasse les brigands, une meute qui ronge les fermes une battue. Ses actes sont vrais : la troupe tue ou disperse les brigands
// (cause_acts.slay, registre des causes), la battue abat des loups, l'or du trésor (jamais sous sa réserve) va aux bourgs ou à sa
// famille, la colère des bourgs monte ou retombe (unrest.js), la dîme bouge ; chaque fait entre dans la chronique (nouvelles).
// Sauvegardé : R.am = [dessein, jour où il l'a pris, jour du dernier acte] dans s.w.rk.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { CROWN, kingOf, chronicle, crownPay } from './crown.js';
import { townOf, townPay } from './economy.js';
import { temperOf } from './crown_rule.js';
import { traitsOf } from './hero_traits.js';
import { tradeOf } from './livelihood.js';
import { familyOf } from './royals.js';
import { groupsOf, setState, note } from './causes.js';
import { slay, inView, relocate } from './cause_acts.js';
import { needsOf } from './world_quests.js';
import { planWork, openSite } from './build_world.js'; import { crownRoad } from './way_town.js';

const FL = MATH_CAPS.FLAGS, N = {};
export const KING_AIM = Object.freeze(['grow', 'closed', 'purge', 'battue', 'selfish', 'tyrant', 'beloved']);
export const KING_AIM_FR = Object.freeze({ grow: 'agrandir son royaume', closed: 'fermer le royaume aux étrangers', purge: 'chasser les brigands', battue: 'purger ses forêts des loups',
  selfish: 'ne penser qu\'à lui et aux siens', tyrant: 'tenir son peuple par la peur', beloved: 'être aimé de son peuple' });
// every : jours entre deux actes ; spare : jours de dépense que le trésor garde avant de payer un dessein ; troop : coût d'une sortie ;
// reach : cases d'un bourg gardé au camp visé ; kill : brigands ou loups abattus par sortie ; grow : cuivres investis ; mad / soothe : colère.
export const AIM = Object.freeze({ every: 4, spare: 12, troop: 24, reach: 90, kill: 2, grow: 30, planks: 6, mad: 2, soothe: 3, fear: 6, crush: 3, alms: 2, poor: 4, hang: 10 });
const BASE = [6, 4, 2, 0]; // juste -> aimé, avare -> lui et les siens, guerrier -> brigands, fastueux -> agrandir
const roll = (s, a, b, k) => (hash2D(a, s.day * 3 + b, s.seed ^ 0xa11) >>> 0) % k;

// Le dessein du roi aujourd'hui (clé de KING_AIM), '' sans roi : son humeur, son tempérament, les bandes et meutes aux portes (needsOf).
export function kingAim(s, R) {
  const k = kingOf(s); if (k < 0) return '';
  const t = traitsOf(s, k).temper.k; let a = BASE[temperOf(s, R)];
  if (['hot', 'grim', 'proud'].includes(t) && (hash2D(R.ke | 0, 0x7a, 9) >>> 0) % 3 === 0) a = 5; // un tyran
  else if (t === 'wary' || t === 'thrifty') a = a === 6 ? 6 : 1; // méfiant : les étrangers dehors
  const T = threatsBy(s);
  if (a !== 5 && a !== 4 && T.band >= 2) a = 2; else if (a !== 5 && T.pack >= 2) a = 3; // les circonstances
  return KING_AIM[a];
}
function threatsBy(s) {
  const out = { band: 0, pack: 0 }, L = needsOf(s);
  for (const d of L) if (d.k === 'band') out.band++; else if (d.k === 'pack') out.pack++;
  return out;
}

// Le groupe (bande ou meute) le plus proche d'un bourg gardé, hors de la vue du héros. kinds : natures du registre.
function target(s, kinds, held) {
  const C = s.w && s.w.cz; if (!C) return null;
  let best = null, bd = AIM.reach;
  for (const g of groupsOf(s).G.values()) {
    const r = C.g[g.id]; if (!r || !kinds.includes(r.k) || !g.n || g.near || inView(s, g.x, g.y)) continue;
    for (const id in held) { const T = SETTLEMENTS[id]; if (!T) continue; const d = Math.hypot(T.x - g.x, T.y - g.y) - T.r; if (d < bd) { bd = d; best = { g, r, town: +id }; } }
  }
  return best;
}
const weakest = (s, ids) => ids.slice().sort((a, b) => getNpc(s, a, N).level - getNpc(s, b, N).level);
const angry = (R, held, d) => { for (const id in held) { const u = R.ur[id]; if (u) u[0] = Math.max(0, Math.min(100, u[0] + d)); } };

function sortie(s, R, kinds, cause, code, held) { // la troupe (ou la battue) va au camp : deux tombent, les autres se terrent ou fuient
  const o = target(s, kinds, held); if (!o || crownPay(s, R, AIM.troop) < AIM.troop / 2) return '';
  const dead = weakest(s, o.g.ids).slice(0, Math.min(AIM.kill, o.g.n - (o.g.n > 2 ? 1 : 0))).filter((i) => slay(s, i, cause, o.g.id, false));
  if (!dead.length) return '';
  if (o.r.k === 'pack' || o.r.k === 'bear') note(s, 'kill', o.g.id, { n: dead.length, by: 'crown' }); else { setState(s, o.g.id, 'hide'); note(s, 'purge', o.g.id, { n: dead.length }); }
  chronicle(s, R, code, o.town); return code;
}

function grow(s, R, cost, held) { // agrandir : le hameau qui manque de tout, sinon le plus petit bourg gardé, reçoit de quoi bâtir (build_world.js)
  if (R.c < cost * AIM.spare) return '';
  let best = -1, bp = 1e9; const lack = SETTLEMENTS.find((T) => T.kind === 'hamlet' && planWork(s, T)); // d'abord le hameau à qui il manque un puits, du bois ou un panneau
  const road = lack ? null : crownRoad(s, Math.max(0, R.c - cost * AIM.spare / 2)); if (road) { crownPay(s, R, road.pay); chronicle(s, R, 'king_road', road.q.t); return 'grow'; } // plus un hameau sans rien : une route entre deux bourgs qui n'en ont pas
  if (lack) best = lack.id; else for (const id in held) { const t = townOf(s, +id); if (t && +id !== CROWN.seat && t.pop < bp) { bp = t.pop; best = +id; } }
  if (best < 0) return '';
  const p = crownPay(s, R, AIM.grow); townPay(s, best, p); const t = townOf(s, best); if (t && t.g[2] !== undefined) t.g[2] += AIM.planks; openSite(s, best);
  chronicle(s, R, 'grow', best); return 'grow';
}

function closed(s, R) { // fermer : les mendiants venus d'ailleurs sont reconduits hors de la capitale, vers un autre bourg
  const T = SETTLEMENTS.filter((t) => t.r > 0 && t.id !== CROWN.seat && t.kind !== 'cross'); if (!T.length) return '';
  let k = 0;
  for (let i = 0; i < s.npcCount && k < 2; i++) {
    const e = s.ext[i]; if (!e || e.town !== CROWN.seat || e.house || e.site !== undefined || tradeOf(s, i) !== 'beggar') continue;
    const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || inView(s, n.gridX, n.gridY)) continue;
    const to = T[roll(s, i, 1, T.length)], at = [Math.round(to.x), Math.round(to.y) + 1];
    e.nat ??= e.town; Object.assign(e, { town: to.id, home: at, work: at, hearth: at }); relocate(s, [i], at[0], at[1]); k++;
  }
  if (k) chronicle(s, R, 'gates', CROWN.seat);
  return k ? 'closed' : '';
}

function selfish(s, R, cost) { // lui et les siens : la famille puise dans le trésor
  if (R.c < cost * AIM.spare) return '';
  const F = [...familyOf(s, kingOf(s))].map(([i]) => i), p = crownPay(s, R, F.length * 3);
  for (const i of F) setNpc(s, i, { copper: getNpc(s, i, N).copper + Math.floor(p / Math.max(1, F.length)) });
  chronicle(s, R, 'selfish', CROWN.seat); return 'selfish';
}

function tyrant(s, R, held, hang) { // la peur : la colère se tait, mais elle couve ; un pauvre hère pendu pour l'exemple
  for (const id in held) { const u = R.ur[id]; if (u && u[0] >= 25) { u[0] -= AIM.fear; u[5] = (u[5] | 0) + AIM.crush; } }
  if (!hang) return '';
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || e.town !== CROWN.seat || tradeOf(s, i) !== 'beggar') continue;
    const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & FL.PRISON || inView(s, n.gridX, n.gridY)) continue;
    if (kingAimDay.trial && kingAimDay.trial(s, i, CROWN.seat)) { chronicle(s, R, 'aim_tyrant', CROWN.seat); return 'tyrant'; } // jugé devant tous, pour l'exemple (trial_src.js)
    if (!slay(s, i, 'law', -1, false)) continue;
    const ev = s.events[s.events.length - 1]; if (ev && ev.t === 'death' && ev.idx === i) Object.assign(ev, { why: 'gallows', town: CROWN.seat }); // comme theft_law : la potence
    chronicle(s, R, 'tyrant', CROWN.seat); return 'tyrant';
  }
  return '';
}

function beloved(s, R, cost) { // aimé : la dîme s'allège quand le trésor le permet, l'aumône aux pauvres
  if (R.c < cost * AIM.spare) return '';
  if (R.tax > 1 && R.c > cost * AIM.spare * 2) { R.tax--; chronicle(s, R, 'tax_down', CROWN.seat); }
  let k = 0;
  for (let i = 0; i < s.npcCount && k < AIM.poor; i++) { const e = s.ext[i]; if (!e || e.town !== CROWN.seat || tradeOf(s, i) !== 'beggar') continue; const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE)) continue; setNpc(s, i, { copper: n.copper + crownPay(s, R, AIM.alms) }); k++; }
  chronicle(s, R, 'largesse', CROWN.seat); return 'beloved';
}

// Un jour de royaume (kingdom.js) : le roi suit son dessein. ctx = { cost, held } (realm.js). -> ce qu'il a fait ('' : rien ce jour).
export function kingAimDay(s, R, ctx) {
  const a = kingAim(s, R); if (!a) return '';
  const k = KING_AIM.indexOf(a), held = ctx.held || {}, cost = Math.max(1, ctx.cost | 0);
  if (!R.am || R.am[0] !== k) { R.am = [k, s.day, s.day - AIM.every]; chronicle(s, R, 'aim_' + a, CROWN.seat); }
  if (a === 'selfish') angry(R, held, AIM.mad); else if (a === 'beloved') angry(R, held, -AIM.soothe); // chaque jour, les bourgs le sentent
  if (a === 'tyrant') { const r = tyrant(s, R, held, s.day - R.am[2] >= AIM.hang); if (r) R.am[2] = s.day; return r; }
  if (s.day - R.am[2] < AIM.every) return '';
  const did = a === 'purge' ? sortie(s, R, ['band', 'camp', 'hold'], 'purge', 'purge', held) : a === 'battue' ? sortie(s, R, ['pack', 'bear'], 'cull', 'cull', held)
    : a === 'grow' ? grow(s, R, cost, held) : a === 'closed' ? closed(s, R) : a === 'selfish' ? selfish(s, R, cost) : a === 'beloved' ? beloved(s, R, cost) : '';
  if (did) R.am[2] = s.day;
  return did;
}
