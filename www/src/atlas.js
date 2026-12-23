// www/src/atlas.js — Ce que l'île sait d'elle-même (pur, 0 DOM/Three/aléa). Un lieu sauvage (wild_spots.js) n'est connu que si quelqu'un l'a vu :
// le premier qui le trouve le nomme, et la découverte s'inscrit ici. Elle ne vaut rien tant qu'elle reste dans sa tête : il la porte à un
// atelier de cartographe (mapper.js), qui la paie et l'écrit dans son grand livre ; ce que Brumeval sait, Rochefer l'ignore encore. Le livre
// appartient à l'atelier : le successeur en hérite. Le héros découvre comme les autres, de ses yeux, et vend ses trouvailles.
// Sauvegardé : s.w.at = { d: [[lieu, jour, qui, nom, 1 si le héros l'a baptisé]] découvertes, c: ateliers [{ t bourg, i, e cartographe, m lieux-dits connus (bits),
// b [rang des découvertes, dans l'ordre où il les a apprises], dg [x, y, sorte] dangers, no édition, n lieux de l'édition, d son jour }],
// h: vues par le héros, k: noms qu'il connaît } ; ext.fd = [découvertes que l'habitant n'a encore vendues à personne].
import { getNpc, hash2D } from './state.js';
import { MATH_CAPS } from './data_world.js';
import { worldOf } from './climate.js';
import { SETTLEMENTS } from './settlement.js';
import { personOf } from './npc_names.js';
import { densNear } from './wr_maps.js';
import { whereFr } from './wr_tale.js';
import { spotsOf, spotById, spotNear, spotName } from './wild_spots.js';

const N = {}, H = {}, IX = new WeakMap(), [ID, DAY, WHO, CODE, DONE] = [0, 1, 2, 3, 4], ROMAN = ['II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
// see : cases du bord où le héros voit un lieu ; den : cases où une tanière donne son nom ; far : jusqu'où l'on porte une trouvaille ; bag : trouvailles gardées en tête
export const ATLAS = Object.freeze({ see: 2, den: 8, far: 210, bag: 8, fresh: 4, known: 2 });
export function atlasOf(s) { const W = worldOf(s); return W.at || (W.at = { d: [], c: [], h: [], k: [] }); }
const table = (A) => { let T = IX.get(A.d); if (!T || T.n !== A.d.length) IX.set(A.d, T = { n: A.d.length, m: new Map(A.d.map((r, x) => [r[ID], x])) }); return T.m; };

// Rang de la découverte du lieu id, -1 si nul ne l'a vu.
export const foundIx = (s, id) => table(atlasOf(s)).get(id) ?? -1;
// La découverte x : { x, p (lieu), name, who, day, bare (sans article) } ou null.
export function findOf(s, x) {
  const r = atlasOf(s).d[x], p = r && spotById(s, r[ID]); if (!p) return null;
  const name = spotName(p, r[CODE]); return { x, p, name, bare: spotName.bare(name), who: r[WHO], day: r[DAY] };
}
export const firstOf = (s, i) => (i === s.playerIdx ? String((s.ext[i] || {}).name || 'l\'Errant').split(' ')[0] : personOf(s, i).first);
// Comment on parle d'un lieu avant qu'il ait un nom : « des ruines, à 300 m au nord de Brumeval ».
export const spotSaid = (p) => `${spotName.un(p)}, ${whereFr(p.x, p.y)}`;

// Le nom que lui donne qui le trouve : la bête qui y gîte, son propre prénom (une fois sur trois), ou ce qui le frappe. Jamais deux fois le même.
function naming(s, i, p) {
  if (p.name) return 0;
  const used = new Set(); for (const r of atlasOf(s).d) { const q = spotById(s, r[ID]); if (q && q.k === p.k) used.add(spotName(q, r[CODE])); }
  const free = (c) => !used.has(spotName(p, c)), h = hash2D(i, p.id, s.seed) >>> 0, me = firstOf(s, i), den = p.k === 8 ? densNear(s, p.x, p.y, p.r + ATLAS.den, 1)[0] : null;
  if (den && free(100 + den.k)) return 100 + den.k;
  if (h % 3 === 0 && me && free(me)) return me;
  const L = spotName.tails(p.k); for (let j = 0; j < L; j++) if (free((h + j) % L)) return (h + j) % L;
  if (me && free(me)) return me;
  for (let j = 0; ; j++) { const c = `${me || 'Personne'} ${ROMAN[j] || j + 2}`; if (free(c)) return c; } // plus de noms que de lieux : « le Bosquet de Renaud II »
}
// i a vu le lieu id de ses yeux. Rend { x, fresh } (fresh : le premier au monde) ; quiet : ne le crie pas (monde neuf).
export function discover(s, i, id, quiet = 0) {
  const A = atlasOf(s), p = spotById(s, id); if (!p) return null;
  let x = foundIx(s, id); const fresh = x < 0;
  if (fresh) { A.d.push([id, quiet ? 0 : s.day, i, naming(s, i, p)]); x = A.d.length - 1; if (!quiet) s.events.push({ t: 'spot', k: 'found', idx: i, id, name: findOf(s, x).name, x: p.x, y: p.y, tick: s.tick }); }
  if (i === s.playerIdx) { if (!A.h.includes(x)) A.h.push(x); if (fresh || p.name) knowName(s, x); }
  else if (!quiet) { const e = s.ext[i], L = e.fd || (e.fd = []); if (!L.includes(x)) L.push(x); if (L.length > ATLAS.bag) L.shift(); }
  return { x, fresh };
}
// Le héros apprend le nom d'un lieu (lu sur une carte, dit par un cartographe). Vrai si c'est du neuf.
export function knowName(s, x) { const K = atlasOf(s).k; if (K.includes(x) || !atlasOf(s).d[x]) return false; K.push(x); return true; }
// Son nom change : le héros l'a trouvé, il choisit (map_talk.js).
export function rename(s, x, code) { const r = atlasOf(s).d[x]; if (r) { r[CODE] = code; r[DONE] = 1; } return r ? findOf(s, x).name : ''; }
rename.done = (s, x) => !!(atlasOf(s).d[x] || [])[DONE]; // baptisé : on ne le renomme plus, ni ici ni dans un autre atelier

// --- les ateliers ---
export const atelierIn = (s, town) => atlasOf(s).c.find((c) => c.t === town) || null;
// La table est-elle tenue ? Son homme vit, exerce encore dans ce bourg, et n'est ni le héros (héritier) ni à sa suite : elle se vide à l'instant, pas demain.
function held(s, c) {
  const e = s.ext[c.i], n = e && c.i >= 0 && c.i < s.npcCount ? getNpc(s, c.i, H) : null;
  return !!n && n.entityId === c.e && !!(n.bitFlags & MATH_CAPS.FLAGS.ALIVE) && !!e.mp && e.town === c.t && !/^(beggar|carter|mayor|king)$/.test(e.job || '') && e.unit === undefined && c.i !== s.playerIdx && !e.follow;
}
export const atelierOf = (s, i) => atlasOf(s).c.find((c) => c.i === i && held(s, c)) || null; // celui que tient l'habitant i
atelierOf.held = held;
const TOWN = new Map(SETTLEMENTS.map((t) => [t.id, t]));
// L'atelier tenu le plus proche de (x, y), à r cases au plus.
export function atelierNear(s, x, y, r = ATLAS.far) {
  let best = null, bd = r;
  for (const c of atlasOf(s).c) { const t = TOWN.get(c.t), d = t && held(s, c) ? Math.hypot(t.x - x, t.y - y) : 1e9; if (d <= bd) { bd = d; best = c; } }
  return best;
}
// Ce qui manque au livre de l'atelier c, autour de (x, y) dans r cases : lieux du plus proche au plus lointain.
export function blanksOf(s, c, x, y, r = 1e9) {
  const has = new Set(c ? c.b.map((k) => atlasOf(s).d[k][ID]) : []), d = (p) => Math.hypot(p.x - x, p.y - y);
  return spotsOf(s).filter((p) => !has.has(p.id) && d(p) <= r).sort((a, b) => d(a) - d(b));
}
export const worthOf = (s, x) => (atlasOf(s).c.some((c) => c.b.includes(x)) ? ATLAS.known : ATLAS.fresh); // un lieu que nul atelier n'a vaut le double
export function learn(s, c, x) { if (!c || !atlasOf(s).d[x] || c.b.includes(x)) return false; c.b.push(x); return true; }
// Les découvertes que montre un écrit : la liste de son auteur (r.g), ou le livre de l'atelier au jour de l'édition (r.x = [atelier, lieux, sorte, édition]).
export function drawnOn(s, r) {
  const A = s.w && s.w.at; if (!A) return [];
  const L = r.g || (r.x && r.x[2] !== 1 && A.c[r.x[0]] ? A.c[r.x[0]].b.slice(0, r.x[1]) : []);
  const own = r.r === 'de sa main', un = (f) => { const n = spotName.un(f.p); return { ...f, name: n, bare: n[0].toUpperCase() + n.slice(1), anon: 1 }; }; // anon : wr_tale le range après les noms
  return L.map((x) => findOf(s, x)).filter(Boolean).map((f) => (own && !f.p.name && !A.k.includes(f.x) ? un(f) : f)); // de la main du héros, ou de celui dont il hérite : pas un nom que nul ne leur a dit
}

// Une minute : ce que le héros voit en passant. Rend la découverte neuve, sinon null.
export function heroSees(s) {
  if (s.playerIdx < 0) return null;
  const n = getNpc(s, s.playerIdx, N), A = atlasOf(s), p = spotNear(s, n.gridX, n.gridY, ATLAS.see, (q) => { const x = foundIx(s, q.id); return x < 0 || !A.h.includes(x); }); if (!p) return null;
  const f = discover(s, s.playerIdx, p.id); return f && f.fresh ? findOf(s, f.x) : null;
}
// Carte au Fusain (map_data.knownPlaces.more) : une curiosité dont le héros connaît le nom le porte.
export function namePlaces(s, out) {
  const A = s.w && s.w.at; if (!A || !A.k.length) return out;
  const M = new Map(); for (const x of A.k) { const f = findOf(s, x); if (f && !f.p.name) M.set(f.p.x * 4096 + f.p.y, f); }
  for (const o of out) if (o.kind === 'feat') { const f = M.get(o.x * 4096 + o.y); if (f) { o.name = f.bare; o.full = f.name; } }
  return out;
}
