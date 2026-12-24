// www/src/zone_sheet.js — La fiche d'un pays et ses signes sur la carte (pur, 0 DOM) : seulement ce que le héros sait (zone_ken.js), daté et sourcé.
// Ce qu'il n'a ni vu, ni entendu, ni lu n'y est pas, et la fiche le dit (« tu n'as pas vu ses champs ») ; rien ici ne lit l'état vrai du monde.
//   zonesKnown(s) -> [{ z, pv, name, been }] les pays dont il connaît au moins le nom, dans l'ordre de l'île
//   zoneSheet(s, z, pv) -> null (terre inconnue) ou { z, pv, name, kind, been, state: { st, name, say, line } | null, throne: phrase (anneau 5), subs: [{ k, name, icon, say, seen, place }],
//     gives: [noms] | null, roams: [noms], men, foyers: [{ name, icon, st, line, x, y }], markets: [{ name, line, rows: [{ fr, price, stock }] }],
//     dangers: [phrases], bounties: [{ ti, rw, pay, line }], news: [phrases] }
//   zoneMarks(s, M, hx, hy) -> les signes de la carte : { x, y, kind: 'sub' | 'foyer', z, pv, k | st, name, icon } (M : map_scan, où poser un signe
//     dont il n'a pas encore trouvé le cœur)
import { SUB, ZONES, ZSTATE, ZSTATE_NAME } from './zone_canon.js';
import { zoneGraph, subZoneAt } from './zone_graph.js';
import { FOYER } from './zone_state.js';
import { SETTLEMENTS } from './settlement.js';
import { revealFog, updateFieldGuide } from './explore.js';
import { HOW, heroNews } from './tidings.js';
import { factLine, ago } from './tid_say.js';
import { kenOf } from './zone_ken.js';
import { landName, lairName, ringLine, SUB_FR, SUB_DO, SUB_ICON, LAIR_ICON, FOYER_FR, STATE_SAY, RES_FR } from './zone_words.js';

const GOODS = ['pain', 'grain', 'viande', 'bois', 'fer'], SRC = { seen: 'vu', walker: 'dit par un voyageur', carter: 'dit par un roulier', rider: 'apporté par un cavalier', letter: 'lu', gazette: 'lu dans la Gazette', book: 'lu dans la chronique', hero: 'vu' };
const seedOf = (s) => (s.grid ? s.grid.seed : s.seed) >>> 0, src = (h) => SRC[HOW[h]] || 'entendu', low = (t) => t[0].toLowerCase() + t.slice(1);
const kinds = (pv) => (pv ? [SUB.LOOT, SUB.MOBS] : [SUB.FARM, SUB.TROC, SUB.LOOT, SUB.MOBS]), been = (K, z, pv) => kinds(pv).some((k) => (K.u >>> zoneGraph.node(z, k, pv)) & 1);
const span = (s, d) => { const n = s.day - d; return n <= 0 ? 'depuis aujourd\'hui' : n === 1 ? 'depuis hier' : `depuis ${n} jours`; };
const zoneIn = (s, x, y) => { const c = subZoneAt.both(seedOf(s), x, y, 0); return (c & 255) + (c >> 15) * 5; }; // un bourg à cheval sur une frontière est du pays qui le tient

export function zonesKnown(s) {
  const K = kenOf(s), out = [], told = new Set(); for (const k in K.f) told.add(K.f[k][0]);
  for (const pv of [0, 1]) for (let z = 1; z <= 5; z++) { const b = been(K, z, pv); if (b || (!pv && (K.z[z - 1] || told.has(z)))) out.push({ z, pv, name: landName(s, z, pv), been: b }); }
  return out;
}

export function zoneSheet(s, z, pv = 0) {
  const K = kenOf(s), G = zoneGraph.of(s), Z = pv ? G.rings[z - 1] : G.zones[z - 1], here = been(K, z, pv); if (!Z || (!here && !zonesKnown(s).some((q) => q.z === z && q.pv === pv))) return null;
  const has = (k) => !!((K.u >>> zoneGraph.node(z, k, pv)) & 1), q = pv ? 0 : K.z[z - 1], m = K.m[pv ? z + 4 : z - 1] || [0, 0], w = pv ? 0 : K.w[z - 1], L = updateFieldGuide.lists;
  const out = { z, pv, name: landName(s, z, pv), kind: pv ? 'Île d\'en face' : ZONES[z - 1].name, been: here, state: null, subs: [], gives: null, roams: [], men: false, foyers: [], markets: [], dangers: [], bounties: [], news: [] };
  if (q) { const [st, d, h, from] = q; out.state = { st, name: ZSTATE_NAME[st], say: STATE_SAY[st], line: `${span(s, from)} (${src(h)} ${ago(s, d)})` }; }
  if (pv && z === 5 && K.c) { const [t, up, d] = K.c; out.throne = `${t === 2 ? 'Le trône de la Citadelle est à toi.' : up ? 'Un wyrm tient la Citadelle, couché sur son trésor.' : 'Le wyrm est mort : le trône de la Citadelle est vide.'} (vu ${ago(s, d)})`; }
  for (const k of kinds(pv)) { const p = Z.poles.find((o) => o.k === k), at = p && revealFog.isRevealed(s, p.x, p.y) ? p.name : ''; out.subs.push({ k, name: SUB_FR[k], icon: SUB_ICON[k], say: SUB_DO[k], seen: has(k), place: at }); }
  if (!pv && (has(SUB.FARM) || has(SUB.TROC))) out.gives = ZONES[z - 1].res.map((r) => RES_FR[r] || r);
  L.beast.forEach((k, i) => { if (m[0] >> i & 1) out.roams.push(updateFieldGuide.fr('beast', k)); }); L.fauna.forEach((k, i) => { if (m[1] >> i & 1) out.roams.push(updateFieldGuide.fr('fauna', k)); });
  out.men = !!(m[0] & kenOf.MEN); if (out.men) out.roams.push('Hommes en armes');
  for (const k in K.f) { const [fz, st, d, h, kind] = K.f[k]; if (pv || fz !== z) continue; const [x, y] = kenOf.cell(+k); out.foyers.push({ name: lairName(z, x, y, kind), icon: LAIR_ICON[kind] || '☠', st, line: `${FOYER_FR[st]} (${src(h)} ${ago(s, d)})`, x, y }); }
  const mk = (s.w && s.w.mk) || {}; if (!pv) for (const T of SETTLEMENTS) {
    if (T.zone !== z) continue; const a = mk[T.id], b = K.k[T.id], P = K.p[T.id];
    if (a) out.markets.push({ name: T.name, line: `noté ${ago(s, a[0])}`, rows: GOODS.map((fr, i) => ({ fr, price: a[i + 1], stock: b && b[0] === a[0] ? b[i + 1] : -1 })) });
    if (P) for (const [ti, rw, pay] of P[1]) out.bounties.push({ ti, rw, pay, line: `${T.name}, lu ${ago(s, P[0])}` });
  }
  if (pv) out.dangers.push(ringLine + ' Celui qu\'on y croise n\'a de loi que la sienne.');
  if (q && (q[0] === ZSTATE.HELD || q[0] === ZSTATE.CORRUPT)) out.dangers.push(out.state.say);
  for (const f of out.foyers) if (f.st !== FOYER.GONE) out.dangers.push(`${f.name} : ${f.line}.`);
  for (const k in K.b) { const g = kenOf.hole(s, k); if (g && (pv ? g.grand && z === 1 : g.z === z)) out.dangers.push(`${K.b[k][0] > 0 ? 'Un pont abîmé' : 'Un pont rompu'} (${src(K.b[k][2])} ${ago(s, K.b[k][1])}).`); }
  if (w) { if (w[0] >= 30) out.dangers.push(w[0] >= 60 ? 'L\'eau du Fleuve est souillée : on n\'en boit pas.' : 'L\'eau du Fleuve est trouble.'); if (w[1] >= 30) out.dangers.push('L\'air porte de la cendre et de la fumée.'); }
  for (const { t, d } of heroNews(s)) { if (out.news.length >= 3) break; if (t.k === 'zfact' || (t.k === 'zone' && !t.a[0]) || !(t.x || t.y) || zoneIn(s, t.x, t.y) !== z + (pv ? 5 : 0)) continue; const l = factLine(s, t, -1); if (l) out.news.push(`${l} (${ago(s, d)})`); }
  return out;
}

export function zoneMarks(s, M = null, hx = 0, hy = 0, sub = null) {
  const K = kenOf(s), G = zoneGraph.of(s), out = [];
  for (const pv of [0, 1]) for (const Z of pv ? G.rings : G.zones) for (const p of Z.poles) {
    const id = zoneGraph.node(Z.z, p.k, pv); if (!((K.u >>> id) & 1)) continue;
    const at = revealFog.isRevealed(s, p.x, p.y) ? p : M && sub ? sub(M, id, hx, hy) : null; if (!at) continue; // il y est passé sans en trouver le cœur : le signe se pose là où il en a vu le plus
    out.push({ x: at.x, y: at.y, kind: 'sub', z: Z.z, pv, k: p.k, name: at === p ? p.name : SUB_FR[p.k], icon: SUB_ICON[p.k], land: `${landName(s, Z.z, pv)}, ${low(SUB_FR[p.k])}` });
  }
  for (const k in K.f) { const [z, st, d, h, kind] = K.f[k], [x, y] = kenOf.cell(+k); out.push({ x, y, kind: 'foyer', z, pv: 0, st, name: lairName(z, x, y, kind), icon: LAIR_ICON[kind] || '☠', land: `${FOYER_FR[st]} (${src(h)} ${ago(s, d)})` }); }
  return out;
}
