// www/src/mapper.js — Le cartographe (pur, 0 DOM/Three/aléa). Quatre bourgs marchands ont le leur : un artisan instruit qui a laissé le tour ou
// le chanvre pour la plume. Il ne court guère le pays : il écoute ceux qui en reviennent (éclaireurs, chasseurs, curieux, le héros), paie
// ce qu'ils ont vu, l'écrit dans le grand livre de l'atelier (atlas.js), et en tire trois cartes : la Grande carte du pays, la Carte des
// routes, la Carte des terres sauvages. Quand le livre a grandi, il grave une nouvelle édition ; les anciennes perdent de leur prix. Chaque
// feuille coûte papier et fusain (scribes.js), ses ventes sont son vrai gagne-pain. Il meurt : un autre reprend la plume et le livre.
// Signes : ext.mp = 1 (le métier 'mapper' de livelihood.tradeOf, ses gestes, ses taches d'encre), ext.craft = 'cartographe' s'il a un atelier.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { tradeOf } from './livelihood.js';
import { townWage } from './economy.js';
import { traitsOf } from './hero_traits.js';
import { literacy, witOf, LIT } from './letters.js';
import { placeById } from './repute.js';
import { outfitNpc } from './outfit.js'; import { npcRole } from './npc_look.js';
import { personOf } from './npc_names.js';
import { MAP_IDS, aP, tale } from './wr_tale.js';
import { bitOf, densNear, MAPQ } from './wr_maps.js';
import { wrOf, writeDoc, docOf, keyOf } from './wr_store.js';
import { spotsOf } from './wild_spots.js';
import { atlasOf, atelierIn, atelierOf, discover, learn, worthOf, drawnOn, findOf, spotSaid } from './atlas.js';

const FL = MATH_CAPS.FLAGS, N = {}, M = {};
// land : cases de son coin de pays, qu'il connaît au départ ; know : lieux-dits connus au départ ; stock : copies d'avance par sorte (pays, routes,
// sauvage) ; day : feuilles par jour ; grow, wait : découvertes et jours avant une édition ; long : au-delà, une seule suffit ; keep : cuivres qu'il garde ; seat : jours de deuil
export const CARTO = Object.freeze({ towns: Object.freeze(['brumeval', 'saules', 'rochefer', 'havre']), land: 46, know: 110, stock: Object.freeze([2, 3, 2]), paper: Object.freeze([2, 1, 1]), day: 2, grow: 4, wait: 4, long: 14, keep: 6, seat: 2, dangers: 150 });
const CLOTH = /^(tisserand|teinturier|tailleur|tanneur|cordier|cuisinier|berger)$/; // ateliers des gens du tissu et de la cuisine : pas les siens
const T = new Map(SETTLEMENTS.map((t) => [t.id, t]));
const good = (s, c) => atelierOf.held(s, c); // une seule règle pour tous : payer, vendre, dessiner (atlas.js) ; lue à l'appel, jamais à l'import (cycle)

// Bourg où les ateliers d'étoffe (textile_day.js) ont pris les bras libres : un autre métier donne le sien, s'il lui en reste un.
const SPARE = /^(logger|fisher|mason|farmer|priest|smith)$/;
// Aptitude de l'habitant i à tenir la plume dans le bourg t (0 : non). left : combien font chaque métier de rechange (seatMapper) ; sans lui, les bras libres seuls.
function fit(s, i, t, left = null) {
  const e = s.ext[i]; if (!e || e.town !== t || e.site !== undefined || e.cart !== undefined || (e.job && e.job !== 'farmer') || e.follow || e.unit !== undefined || e.jt || e.mj || e.av || i === s.playerIdx) return 0;
  const n = getNpc(s, i, M); if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.BEAST | FL.HOSTILE | FL.EMPLOYEE | FL.PRISON) || (n.ageLife & 7) < 3 || (e.age | 0) > 60) return 0;
  const k = tradeOf(s, i, n, e); if (k !== 'peasant' && k !== 'home' && !(left && SPARE.test(k))) return 0; if (left && left !== true && !(left[k] > 1)) return 0;
  const own = e.atel && e.craft && !CLOTH.test(e.craft); if (e.craft && !own) return 0;
  return 10 + (own ? 40 : 0) + literacy(s, i) * 8 + witOf(s, i) / 5 + (traitsOf(s, i).temper.k === 'curious' ? 12 : 0) - (k === 'home' ? 8 : 0);
}
// Installe un cartographe à l'atelier c. Rend son index, -1 si personne n'a l'étoffe.
export function seatMapper(s, c) {
  let best = -1, bw = 0; const seek = (left) => { for (let i = 0; i < s.npcCount; i++) { const w = fit(s, i, c.t, left); if (w > bw) { bw = w; best = i; } } };
  seek(null); if (best < 0) { const left = {}; for (let i = 0; i < s.npcCount; i++) if (fit(s, i, c.t, true)) { const k = tradeOf(s, i); left[k] = (left[k] || 0) + 1; } seek(left); }
  if (best < 0) return -1;
  const e = s.ext[best]; if (npcRole(getNpc(s, best, N), e) !== 'farmer') e.job = 'farmer'; e.mp = 1; e.lt = Math.max(e.lt | 0, LIT.xp[4]); if (e.atel) e.craft = 'cartographe';
  else if (e.home) { e.work = [...e.home]; if (e.house) e.wf = [...e.house]; } // sans atelier : il dessine chez lui
  if (s.rt) s.rt[best] = null; outfitNpc(s, best);
  c.i = best; c.e = getNpc(s, best, N).entityId; delete c.v; return best;
}

// Dangers qu'il porte sur une carte de sorte ty : camps et tanières que les siens ont vus (c.dg), sur les routes les brigands seulement.
const crosses = (c, ty) => { const out = []; for (let j = 0; j + 2 < c.dg.length; j += 3) if (ty !== 1 || c.dg[j + 2] === 9) out.push(c.dg[j], c.dg[j + 1], c.dg[j + 2]); return out.slice(-MAPQ.dangers * 3); };
// L'écrit de l'édition en cours, sorte ty (fait à la première copie).
export function editionOf(s, c, ty) {
  const r = c.ed && docOf(s, `wr_map_${c.ed[ty]}`); if (r && r.x && r.x[3] === c.no) return r;
  const j = atlasOf(s).c.indexOf(c), t = T.get(c.t); let m = 0;
  for (const id of MAP_IDS) if ((c.m >>> MAP_IDS.indexOf(id)) & 1) { const p = placeById(id); if (p && (ty === 0 || (ty === 1 ? id < 100 || p.kind === 'inn' : Math.hypot(p.x - t.x, p.y - t.y) < CARTO.dangers))) m |= bitOf(id); } // les routes : bourgs et relais ; les terres sauvages : ses alentours
  const d = writeDoc(s, 'map', c.i, [m >>> 0, ...crosses(c, ty)], { t: c.t, n: personOf(s, c.i).full, r: 'cartographe ' + aP(c.t), q: 3, x: [j, c.n, ty, c.no] }); if (!d) return null;
  (c.ed || (c.ed = [0, 0, 0]))[ty] = d.i; return d;
}
// Une nouvelle édition : le livre a grandi. Les copies qui lui restaient se corrigent (même feuille, traits ajoutés).
export function newEdition(s, c) {
  const e = s.ext[c.i], left = [0, 0, 0];
  if (c.ed && c.no) for (let ty = 0; ty < 3; ty++) { const k = `wr_map_${c.ed[ty]}`; left[ty] = e.inv[k] | 0; delete e.inv[k]; }
  c.no = (c.no | 0) + 1; c.n = c.b.length; c.d = s.day;
  for (let ty = 0; ty < 3; ty++) if (left[ty]) { const r = editionOf(s, c, ty); if (r) e.inv[keyOf(r)] = left[ty]; }
  s.events.push({ t: 'map_edition', idx: c.i, town: c.t, no: c.no, n: c.n, tick: s.tick });
  return c.no;
}
// Il dessine une copie de sorte ty : papier et fusain s'en vont. Rend la clé, '' s'il manque de quoi.
export function drawMap(s, c, ty) {
  const e = s.ext[c.i], need = CARTO.paper[ty]; if ((e.inv.paper | 0) < need || (e.inv.charcoal | 0) < 1) return '';
  const r = editionOf(s, c, ty); if (!r) return '';
  e.inv.paper -= need; e.inv.charcoal -= 1; const k = keyOf(r); e.inv[k] = (e.inv[k] | 0) + 1;
  s.events.push({ t: 'map_drawn', idx: c.i, key: k, ty, tick: s.tick }); return k;
}
export const stockOf = (s, c, ty) => (c.ed && c.i >= 0 ? s.ext[c.i].inv[`wr_map_${c.ed[ty]}`] | 0 : 0);

// Chaque jour nouveau (cartographers.stepCarto.day, dans sim_core.simDay, avant l'oubli des écrits perdus) : l'atelier a-t-il son homme, faut-il une édition, que dessiner aujourd'hui.
export function stepMappersDay(s) {
  let k = 0;
  for (const c of atlasOf(s).c) {
    if (!good(s, c)) {
      const old = c.i >= 0 && s.ext[c.i]; if (old && old.mp && getNpc(s, c.i, N).entityId === c.e) { delete old.mp; if (getNpc(s, c.i, N).bitFlags & FL.ALIVE && c.i !== s.playerIdx && !old.follow) outfitNpc(s, c.i); } // le héros et les siens gardent ce qu'ils portent
      if (c.i >= 0) { c.i = -1; c.v = s.day; }
      if (s.day - (c.v | 0) < CARTO.seat || seatMapper(s, c) < 0) continue;
      c.ed = null; s.events.push({ t: 'mapper', idx: c.i, town: c.t, tick: s.tick });
    }
    const grown = c.b.length - c.n, age = s.day - c.d; if (!c.no || (grown >= CARTO.grow && age >= CARTO.wait) || (grown > 0 && age >= CARTO.long)) newEdition(s, c);
    for (let q = 0; q < CARTO.day; q++) { // d'abord ce qui manque le plus à son étal
      const L = [1, 2, 0].filter((ty) => stockOf(s, c, ty) < CARTO.stock[ty]).sort((a, b) => stockOf(s, c, a) / CARTO.stock[a] - stockOf(s, c, b) / CARTO.stock[b]);
      if (L.length && L.some((ty) => drawMap(s, c, ty))) k++;
    }
  }
  return k;
}

// L'habitant (ou l'éclaireur) i rapporte à l'atelier c ce qu'il a vu : payé de la bourse du cartographe, puis de la caisse du bourg, qui
// veut savoir ce qui l'entoure. Rend { n, paid, owe, best } (best : la plus belle trouvaille) ou null s'il n'apprend rien.
export function report(s, i, c, L = (s.ext[i] || {}).fd || []) {
  if (c.i < 0 || !good(s, c)) return null; const news = L.filter((x) => !c.b.includes(x)); if (i !== s.playerIdx) delete s.ext[i].fd; if (!news.length) return null; // table vide (ou son homme mort ce matin) : il garde ses trouvailles pour le prochain
  let due = 0; for (const x of news) { due += worthOf(s, x); learn(s, c, x); }
  const paid = payOut(s, c, i, due), owe = i === s.playerIdx ? due - paid : 0; if (owe) c.ow = (c.ow | 0) + owe; // au héros, l'atelier doit le reste (report.owed)
  s.events.push({ t: 'map_report', idx: i, to: c.i, n: news.length, c: paid, tick: s.tick }); if (paid && i !== s.playerIdx) s.events.push({ t: 'npc_trade', idx: i, from: c.i, c: paid, tick: s.tick });
  return { n: news.length, paid, owe, best: news.find((x) => (atlasOf(s).d[x] || [])[2] === i) ?? news[0] };
}
// due cuivres de l'atelier c à i : de la bourse du cartographe (il garde CARTO.keep), puis de la caisse du bourg. Rend ce qui est versé.
function payOut(s, c, i, due) {
  const own = Math.min(due, Math.max(0, (getNpc(s, c.i, N).copper | 0) - CARTO.keep)); setNpc(s, c.i, { copper: getNpc(s, c.i, N).copper - own });
  const paid = own + townWage(s, c.t, due - own); setNpc(s, i, { copper: getNpc(s, i, N).copper + paid }); return paid;
}
// Le héros repasse : l'atelier (son homme, ou le successeur) lui verse ce qu'il lui doit encore. Rend ce qui est versé.
report.owed = (s, c) => { const due = c.ow | 0; if (!due || !good(s, c)) return 0; const paid = payOut(s, c, s.playerIdx, due); if (!(c.ow = due - paid)) delete c.ow; return paid; };

// Une fois par monde neuf, ou à la première ouverture d'une partie d'avant : les ateliers, leur homme, ce qu'il sait déjà de son coin de pays.
export function installMappers(s) {
  tale.link(drawnOn, (st, x) => { const f = findOf(st, x); return f && { name: f.name, said: spotSaid(f.p) }; });
  const A = atlasOf(s); if (A.c.length) return A.c.length;
  wrOf(s);
  for (const key of CARTO.towns) {
    const t = SETTLEMENTS.find((q) => q.key === key); if (!t || atelierIn(s, t.id)) continue;
    const c = { t: t.id, i: -1, e: 0, m: 0, b: [], dg: [], no: 0, n: 0, d: 0, ed: null }; A.c.push(c); if (seatMapper(s, c) < 0) { c.v = s.day; }
    for (const id of MAP_IDS) { const p = placeById(id); if (p && (id < 100 || Math.hypot(p.x - t.x, p.y - t.y) < CARTO.know)) c.m = (c.m | bitOf(id)) >>> 0; }
    for (const p of spotsOf(s)) if (c.i >= 0 && Math.hypot(p.x - t.x, p.y - t.y) <= CARTO.land) learn(s, c, discover(s, c.i, p.id, 1).x); // ce que tout enfant du bourg connaît
    for (const g of densNear(s, t.x, t.y, 70, 3)) c.dg.push(g.x, g.y, g.k);
    if (c.i < 0) continue;
    const e = s.ext[c.i]; e.inv = e.inv || {}; e.inv.paper = Math.max(e.inv.paper | 0, 6); e.inv.charcoal = Math.max(e.inv.charcoal | 0, 4);
    newEdition(s, c); for (const ty of [1, 2, 1, 0]) drawMap(s, c, ty); // son étal du premier jour
  }
  return A.c.length;
}
