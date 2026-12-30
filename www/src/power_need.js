// www/src/power_need.js — L'effet domino d'une pénurie (pur, 0 DOM/Three/aléa). Rien n'est simulé ici : la chaîne existe déjà dans la
// matière (sans charbon la forge s'éteint, sans fer plus d'outils, sans outils le champ rend un quart de moins). Ce module la LIT, de proche
// en proche, du manque jusqu'à sa cause première : une mine fermée, un pont rompu, une bande sur la route, un camp en grève, des portes closes,
// une guerre. Un maire s'en sert pour viser la bonne cause, un habitant pour la dire, le héros pour gagner sa vie là où ça fait mal.
//   lackOf(s, id) -> [{ k, sev 1 | 2, days }] du plus grave au moins grave      chainOf(s, id, k) -> [{ id, k, why, from, by }] du manque à la cause
//   chainLine(s, id, k) -> la phrase      rootOf(s, id, k) -> le dernier maillon      power_need.block : crochets des guerres (econ_war.js, war.js)
import { SETTLEMENTS } from './settlement.js';
import { worldOf, frozen } from './climate.js';
import { townOf, GOOD_FR } from './economy.js';
import { mineState, MN, goodOf } from './mine.js';
import { MINES } from './settle_coron.js';
import { roadShut } from './cart_road.js';
import { heldBy } from './farm_haul.js';
import { banned } from './amity.js';
import { placeName } from './repute.js';
import { roadName, placeOf, placeTo } from './causes.js';
import { flowsOf } from './power_flow.js';
import { campOf, waysTo, kindOf, nameOf, mineAt } from './power.js';

const G = { grain: 0, bread: 1, meat: 2, fish: 3, wood: 5, plank: 6, ore: 7, iron: 8, tool: 9, coal: 12 };
const VITAL = [G.bread, G.wood, G.tool, G.iron, G.coal], r1 = (v) => Math.round(v * 10) / 10;
export const LACK = Object.freeze({ food: [2, 5], wood: [2, 5], depth: 6 });
const fire = (s, t) => Math.max(1, t.h || 1) * (s.season === 1 ? 1.8 : 0.3);

// Jours de réserve du bourg id en vivres (pain, grain, viande, poisson) ou en bois.
export function daysOf(s, id, k = G.bread) {
  const t = townOf(s, id); if (!t || !t.pop) return 99; const g = t.g;
  return r1(k === G.wood ? (g[5] + g[12] * 2) / fire(s, t) : k < 4 ? (g[0] * 1.6 + g[1] + g[2] + g[3]) / t.pop : k === G.tool ? g[9] / (t.pop / 40) : g[k]);
}
// Ce qui manque au bourg (ou à la mine isolée) id : vivres et bois d'abord, puis ce qui fait tourner la forge et les champs.
export function lackOf(s, id) {
  const out = [], add = (k, sev, days) => out.push({ k, sev, days });
  const m = kindOf(id) === 'camp' ? mineAt(id) : null;
  if (m) { const S = mineState(s, m); if (S[MN.food] < 8) add(G.bread, S[MN.food] < 2 ? 2 : 1, r1(S[MN.food] / 4)); if (S[MN.timber] < 3) add(G.wood, 1, 0); if (S[MN.tools] < 1) add(G.tool, 1, 0); return out; }
  if (id >= 100 && lackOf.camp) { for (const k of lackOf.camp(s, id)) add(k, 1, 0); return out; } const t = kindOf(id) === 'town' ? townOf(s, id) : null; if (!t || !t.pop) return out;
  const f = daysOf(s, id), w = daysOf(s, id, G.wood);
  if (t.want >= 1 || f < LACK.food[1]) add(G.bread, t.want >= 1 || f < LACK.food[0] ? 2 : 1, f);
  if (t.cold >= 1 || w < LACK.wood[1]) add(G.wood, t.cold >= 1 || w < LACK.wood[0] ? 2 : 1, w);
  if (t.g[9] < 1) add(G.tool, 2, 0); if (hasForge(s, id) && t.g[8] < 1 && t.g[7] < 2) add(G.iron, 1, 0);
  return out.sort((a, b) => b.sev - a.sev);
}
export const hasForge = (s, id) => { const M = (s.wt || (s.wt = {})).pwf; if (M && M.d === s.day) return !!M.t[id]; const T = {}; for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (e && e.town < 100 && e.site === undefined && (e.cls | 0) === 4 && s.dv.getUint8(i * 64 + 32) & 1) T[e.town] = 1; } s.wt.pwf = { d: s.day, t: T }; return !!T[id]; };

// Ce qui empêche le lieu a de livrer b : [cause, par qui]. null : la voie est libre.
export function blockOf(s, a, b) {
  for (const f of blockOf.more) { const r = f(s, a, b); if (r) return r; }
  if (a < 100 && b < 100 && banned(s, a, b)) return ['feud', a];
  const W = waysTo(a, b), R = (s.w && s.w.cz && s.w.cz.g) || {};
  for (const r of W) { if (roadShut(s, r)) return ['road', r]; if (roadShut.cut(s, r)) { const g = roadShut.cut.siege ? roadShut.cut.siege(s, r) : -1; return g >= 0 ? ['siege', g] : ['bridge', r]; } }
  for (const g in R) { const q = R[g]; if (q.k === 'band' && q.st === 'ambush' && q.t && q.t[0] === 'r' && W.includes(q.t[1])) return ['band', +g]; }
  return null;
}
blockOf.more = []; // embargos, blocus, guerres : f(s, a, b) -> [cause, par qui] | null

// Ce qui, sur place, empêche le lieu id d'avoir du bien k : [cause, par qui, bien suivant]. Le bien suivant remonte la chaîne au même lieu.
function local(s, id, k) {
  const c = kindOf(id) === 'camp' ? campOf(id) : null;
  if (c) { for (const f of local.more) { const r = f(s, id, k); if (r) return r; } if (heldBy(s, c.key)) return ['held', id]; const m = mineAt(id); if (m) { const S = mineState(s, m); return S[MN.shut] > s.day ? ['shut', id] : S[MN.food] < 1 ? ['hunger', id, G.bread] : S[MN.tools] < 1 ? ['tools', id, G.tool] : null; } return null; }
  const t = townOf(s, id), T = SETTLEMENTS[id]; if (!t || !t.pop) return ['empty', id]; for (const f of local.more) { const r = f(s, id, k); if (r) return r; }
  if (k === G.tool) return hasForge(s, id) && t.g[8] < 1 ? ['iron', id, G.iron] : null;
  if (k === G.iron) return !hasForge(s, id) ? null : t.g[7] < 2 ? ['ore', id, G.ore] : t.g[12] < 1 && t.g[5] < 1 ? ['coal', id, G.coal] : null;
  if (k === G.ore || k === G.coal) { const m = MINES.find((q) => q.town === id && goodOf(q) === k); if (m) return mineState(s, m)[MN.shut] > s.day ? ['shut', id] : t.g[9] < 1 ? ['tools', id, G.tool] : null; }
  if (k < 4 && (T.farms || []).length) { if (s.season === 1) return ['winter', id]; if ((worldOf(s).cl || {}).dry > 5) return ['dry', id]; if (t.g[9] < 1) return ['tools', id, G.tool]; if ((t.y ?? 1) < 0.6) return ['fields', id]; }
  if (k < 4 && T.spots && T.spots.harbor && frozen(s)) return ['ice', id];
  return null;
}
local.more = []; // grève d'un camp, outils que le patron n'envoie plus (power_camp.js), rafle (econ_war.js) : [cause, par qui, bien suivant, chez qui]
chainOf.local = local.more;

// Du manque à sa cause : on demande d'abord à qui livrait (le courant se souvient), puis à ce qui se passe sur place, et on remonte.
export function chainOf(s, id, k, seen = new Set()) {
  const out = []; let at = id, g = k;
  while (out.length < LACK.depth && !seen.has(at * 100 + g)) {
    seen.add(at * 100 + g); const F = flowsOf(s, at).filter((f) => (g < 4 ? f.k < 4 : f.k === g)); let step = null, next = null;
    for (const f of F.slice(0, 3)) { const b = blockOf(s, f.id, at); if (b) { step = { id: at, k: g, why: b[0], from: f.id, by: b[1] }; break; } } // un fournisseur ne peut plus passer
    if (!step) { const L = local(s, at, g); if (L) { step = { id: at, k: g, why: L[0], from: -1, by: L[1] }; if (L[2] !== undefined) next = [L[3] ?? at, L[2]]; } }
    if (!step || (next === null && ['winter', 'dry'].includes(step.why))) for (const f of F.slice(0, 2)) { // la voie est libre : c'est donc que lui-même n'a plus rien à vendre
      const poor = kindOf(f.id) === 'camp' ? local(s, f.id, g) : lackOf(s, f.id).some((x) => (g < 4 ? x.k < 4 : x.k === g)); if (!poor) continue;
      step = { id: at, k: g, why: 'dearth', from: f.id, by: f.id }; next = [f.id, g]; break; }
    if (!step) { const t = at < 100 ? townOf(s, at) : null; step = { id: at, k: g, why: t && t.c < 10 ? 'poor' : F.length ? 'late' : 'alone', from: F.length ? F[0].id : -1, by: at }; }
    out.push(step); if (!next) break; [at, g] = next;
  }
  return out;
}
export const rootOf = (s, id, k) => { const L = chainOf(s, id, k); return L[L.length - 1]; };

const nm = placeName, of = (id) => placeOf(placeName(id)), at = (id) => placeTo(placeName(id)), vb = (id, one, many) => (/^Les /.test(nm(id)) ? many : one), good = (k) => (k < 4 ? 'vivres' : GOOD_FR[k]);
const de = (k) => (/^[aeiouéèê]/i.test(good(k)) ? 'd\'' : 'de ') + good(k);
const us = (c, me) => (c.id === me ? 'nous' : 'leur'); // le maillon parle d'un autre lieu que celui qui se plaint
export const WHY_SAY = {
  feud: (s, c) => `${nm(c.from)} ${vb(c.from, 'n\'ouvre plus ses', 'n\'ouvrent plus leurs')} portes`, road: (s, c) => `${roadName(c.by)} est coupée`, bridge: (s, c) => `le pont est rompu sur ${roadName(c.by)}`, siege: (s, c) => `un ost barre la route devant ${nm(c.by)}`,
  band: (s, c, me) => { const p = blockOf.payer ? blockOf.payer(s, me, c.by) : -1; return `des brigands ${p === me ? 'que nous payons ' : p >= 0 ? `payés par ${nm(p)} ` : ''}tiennent la route ${of(c.from)}`; }, corner: (s, c) => `les rouliers ${of(c.by)} ont tout raflé`, held: (s, c) => `le lieu est occupé`, shut: (s, c) => `la mine ${of(c.id)} est fermée`, hunger: () => 'les mineurs ont le ventre vide',
  tools: (s, c) => (c.id >= 100 && (campOf(c.id) || {}).kind === 'fisher' ? `${at(c.id)}, on n'a plus une planche pour réparer les barques` : c.id >= 100 && c.k !== 7 && c.k !== 12 ? `${at(c.id)}, on n'a plus un outil qui tienne` : c.k === 7 || c.k === 12 ? 'on n\'a plus un pic' : 'les champs manquent d\'outils'), iron: () => 'la forge n\'a plus de fer', ore: () => 'il n\'y a plus de minerai à fondre', coal: () => 'il n\'y a plus rien à brûler sous la forge',
  winter: () => 'l\'hiver tient les champs', dry: () => 'la sécheresse brûle les champs', ice: () => 'le port est pris par la glace', fields: () => 'plus personne ne tient les champs', empty: (s, c) => `il n'y a plus âme qui vive ${at(c.id)}`,
  dearth: (s, c, me) => `${nm(c.from)}, qui ${us(c, me)} en ${vb(c.from, 'vendait', 'vendaient')}, n'en ${vb(c.from, 'a', 'ont')} plus`, poor: (s, c) => `la caisse ${of(c.id)} est vide`, late: (s, c) => `les charrettes ${of(c.from)} tardent`, alone: (s, c, me) => `personne ne ${us(c, me)} en apporte`,
  strike: (s, c) => `on s'est croisé les bras ${at(c.id)}`, embargo: (s, c, me) => `${nm(c.by)} ${vb(c.by, 'refuse', 'refusent')} de ${us(c, me)} en vendre`, block: (s, c) => `des hommes ${of(c.by)} barrent la route`, war: (s, c, me) => `${c.id === me ? 'nous sommes' : `${nm(c.id)} ${vb(c.id, 'est', 'sont')}`} en guerre avec ${nm(c.by)}` };
// « On manque de vivres : la route de Gué-du-Moulin est tenue par des brigands. » La phrase d'un habitant : trois maillons au plus.
export function chainLine(s, id, k, L = chainOf(s, id, k)) {
  if (!L.length) return ''; const one = (c) => (WHY_SAY[c.why] ? WHY_SAY[c.why](s, c, id) : ''), parts = [...L.slice(0, 2), ...(L.length > 2 ? [L[L.length - 1]] : [])].map(one).filter((x, i, A) => x && A.indexOf(x) === i);
  return `On manque ${de(k)}${id < 100 ? '' : ' ' + at(id)} : ${parts.join(', parce que ').replace(/que ([aeiouéèêî])/gi, 'qu\'$1')}.`;
}
