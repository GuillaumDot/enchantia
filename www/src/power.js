// www/src/power.js — Les puissances de l'île (pur, 0 DOM/Three/aléa) : un bourg, un camp (bûcherons, pêcheurs, chasseurs, rouliers, mine
// isolée) et une bande de brigands sont trois tailles d'un même acteur. Chacun a un siège, un chef vivant, de quoi vivre et de quoi nuire.
// Un seul numéro pour tous : 0 à 99 un bourg (SETTLEMENTS), 100 à 899 un lieu (100 + indice dans SITES), 900 et plus une bande (900 + son numéro de groupe, causes.js).
// Ici : le registre, qui commande, par quelles routes on va de l'un à l'autre, et l'état sauvé s.w.pw, partagé par tout le domaine :
// { d: jour traité, f: courants de marchandises (power_flow), cm: camps (power_camp), cl: clans (clans), dc: décrets (decree),
//   e: embargos, b: blocus, h: rafles (econ_war), bd: marchés de brigands (power_band), wr: guerres (war), tr: traités et pj: parjures (treaty), ho: otages, sp: espions }.
// Une clé n'existe que si elle sert : une île en paix ne pèse presque rien.
import { SETTLEMENTS } from './settlement.js';
import { SITES } from './settle_sites.js';
import { MINES } from './settle_coron.js';
import { worldOf } from './climate.js';
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { townIds } from './amity.js';
import { mayorOf } from './mayor.js';
import { bandOf } from './band_rank.js';
import { groupsOf, recOf, whereIs } from './causes.js';
import { handsAt } from './farm_haul.js';
import { haltsOf } from './cart_halt.js';
import { NODE } from './cart_road.js';
import { placeName } from './repute.js';

export const POWER = Object.freeze({ site: 100, band: 900, cap: 3600 }); // premiers numéros des lieux et des bandes ; octets sauvés au plus
const N = {}, FL = MATH_CAPS.FLAGS, KIND = { lumber: 'lumber', fisher: 'fisher', hunt: 'hunt', nomad: 'nomad', mine: 'mine' };
export const CAMP_FR = Object.freeze({ lumber: 'bûcherons', fisher: 'pêcheurs', hunt: 'chasseurs', nomad: 'rouliers', mine: 'mineurs' });

export function pwOf(s) { const W = worldOf(s); return W.pw || (W.pw = { d: 0, f: {} }); }
export const kindOf = (id) => (id >= POWER.band ? 'band' : id >= POWER.site ? 'camp' : 'town');
export const siteOf = (id) => SITES[id - POWER.site] || null;
export const mineAt = (id) => MINES.find((m) => m.town < 0 && m.site === id) || null; // la mine isolée du lieu id

// Les camps qui travaillent, une fois par graine : [{ id, kind, x, y, site, key (farm_haul), mine }].
let CAMPS = null;
export function campsOf() {
  if (CAMPS) return CAMPS; CAMPS = [];
  SITES.forEach((t, j) => { if (!KIND[t.kind]) return; const id = POWER.site + j, m = t.kind === 'mine' ? mineAt(id) : null; if (t.kind === 'mine' && !m) return; CAMPS.push({ id, kind: t.kind, x: t.x, y: t.y, site: j, key: m ? 'm' + m.key : 's' + j, mine: m ? m.key : '' }); });
  return CAMPS;
}
export const campOf = (id) => campsOf().find((c) => c.id === id) || null;
campOf.man = (s, i) => { const e = s.ext[i]; return (e && campsOf().find((c) => (c.mine ? e.mine === c.mine : e.site !== undefined && SITES[c.site].key === e.site))) || null; }; // le camp où travaille i
// Les bandes de grand chemin en vie (ni pègre de bourg, ni repaire vide).
export function bandsOf(s) { const out = []; if (!s.w || !s.w.cz) return out; for (const g of groupsOf(s).G.values()) { const r = recOf(s, g.id); if (r && r.k === 'band' && g.n) out.push(POWER.band + g.id); } return out; }
export const powersOf = (s) => [...townIds(), ...campsOf().map((c) => c.id), ...bandsOf(s)];

// Où est la puissance id : { x, y } ; son nom ; l'être qui la commande (-1 : personne).
export function seatOf(s, id) {
  if (id < POWER.site) return SETTLEMENTS[id] || null; if (id < POWER.band) return siteOf(id);
  const g = s.w && s.w.cz ? groupsOf(s).G.get(id - POWER.band) : null; return g ? { x: Math.round(g.x), y: Math.round(g.y) } : null;
}
export function nameOf(s, id) { if (id < POWER.band) return placeName(id); const p = seatOf(s, id); return p ? 'la bande qui campe ' + whereIs(p.x, p.y).text : 'une bande dispersée'; }
export function chiefOf(s, id) {
  if (id < POWER.site) return mayorOf(s, id); if (id >= POWER.band) return bandOf(s, id - POWER.band).chief;
  const c = campOf(id); if (!c) return -1; let best = -1, bv = -1;
  for (const i of crewOf(s, id)) { const n = getNpc(s, i, N), e = s.ext[i], v = (e.mj === 'foreman' ? 1000 : 0) + n.level * 10 + (n.ageLife & 7) * 4 + n.esteem / 10; if (v > bv) { bv = v; best = i; } }
  return best; // le porion d'une mine, sinon l'homme le plus écouté du camp
}
// Ceux qui y travaillent, vivants.
export function crewOf(s, id) { const c = campOf(id); return c ? handsAt(s, { kind: c.mine ? 'mine' : 'site', mine: c.mine, site: c.mine ? -1 : c.site, x: c.x, y: c.y }).filter((i) => i < s.npcCount && getNpc(s, i, N).bitFlags & FL.ALIVE) : []; }

// Les routes à suivre du lieu a au lieu b (indices de ROADS, dans l'ordre), par le chemin qui en compte le moins. [] : aucun, ou le même bourg.
const WAYS = new Map(), keyOf = (id) => (id < POWER.site ? SETTLEMENTS[id] && SETTLEMENTS[id].key : null);
let AT = null; // lieu -> route de son embranchement
const roadAt = (id) => { if (!AT) { AT = {}; for (let r = 0; r < 64; r++) for (const h of haltsOf(r)) AT[POWER.site + h.i] = r; } return AT[id] ?? -1; };
export function waysTo(a, b) {
  if (a > b) return waysTo(b, a).slice().reverse(); const k = a * 1000 + b; if (WAYS.has(k)) return WAYS.get(k);
  let out = []; const A = keyOf(a), B = keyOf(b);
  if (A && !B) { const r = roadAt(b), E = r < 0 ? [] : Object.keys(NODE).filter((n) => NODE[n].some((e) => e[0] === r)); let best = null; for (const n of E) { const p = n === A ? [] : path(A, n); if (p && (!best || p.length < best.length)) best = p; } out = best ? [...new Set([...best, r])] : []; } else if (A && B && A !== B) out = path(A, B) || [];
  WAYS.set(k, out); return out;
}
function path(A, B) {
  const from = new Map([[A, null]]), q = [A];
  for (let h = 0; h < q.length; h++) { if (q[h] === B) { const out = []; for (let n = B; from.get(n); n = from.get(n)[0]) out.unshift(from.get(n)[1]); return out; } for (const e of NODE[q[h]] || []) if (!from.has(e[2])) { from.set(e[2], [q[h], e[0]]); q.push(e[2]); } }
  return null;
}

// Contrôle (tests, soak) : chaîne vide si l'état est sain et léger. pwCheck.more : contrôles des modules du domaine, posés par eux.
export function pwCheck(s) {
  const P = s.w && s.w.pw; if (!P) return '';
  for (const f of pwCheck.more) { const m = f(s, P); if (m) return m; }
  const size = JSON.stringify(P).length; return size > POWER.cap ? 'puissances trop lourdes : ' + size + ' octets' : '';
}
pwCheck.more = pwCheck.more || [];
