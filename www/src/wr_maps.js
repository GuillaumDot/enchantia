// www/src/wr_maps.js — Les cartes du monde (pur, 0 DOM/Three/aléa). Une carte n'invente rien : elle porte les lieux que son auteur a
// vus de ses yeux (bits de r.f[0], un par lieu de MAP_IDS) et les croix de danger qu'il a notées (tanières, camps de brigands), placés
// plus ou moins juste selon sa main (r.q : 0 trait hésitant, à 30 m près au mieux… 3 trait de maître, exact). La lire reporte ses lieux
// sur la Carte au Fusain du lecteur : un lieu exact se dévoile, un lieu douteux devient une épingle « ? », une croix devient « Danger ».
// Lire les noms demande de déchiffrer ; un illettré voit le tracé, pas les mots.
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { SETTLEMENTS, ROADS } from './settlement.js';
import { placeById } from './repute.js';
import { revealFog, addMapPin } from './explore.js';
import { MAP_IDS, BEAST_FR } from './wr_tale.js';
import { docOf } from './wr_store.js';
import { drawnOn, knowName } from './atlas.js';
import { legendGroup } from './lgd_life.js';

const FL = MATH_CAPS.FLAGS, N = {};
export const MAPQ = Object.freeze({ err: [12, 7, 3, 0], dangers: 6 }); // écart (cases) selon la main ; croix au plus
export const DANGER_FR = Object.freeze({ 0: 'Loups', 1: 'Sangliers', 2: 'Ours', 3: 'Cerfs', 4: 'Wyrm', 9: 'Brigands', 10: 'Chasseurs' });
let BIT = null; const bits = () => BIT || (BIT = new Map(MAP_IDS.map((id, b) => [id, b]))); // au premier usage (imports en boucle possibles)
export const bitOf = (id) => (bits().has(id) ? 1 << bits().get(id) : 0);
export const idsOf = (mask) => MAP_IDS.filter((id, b) => (mask >>> b) & 1);

// Tanières, hardes, camps autour de (x, y) dans r cases, du plus proche au plus lointain : [{ x, y, k, n }] (k : bête 0-4, 9 brigands, 10 chasseurs).
export function densNear(s, x, y, r, max = MAPQ.dangers) {
  const G = new Map();
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || !e.den || e.grp == null || e.job === 'merc' || (e.kind && e.kind !== 'wyrm') || legendGroup(s, e.grp)) continue; // le bétail des fermes n'est pas un danger ; le gîte d'une bête légendaire, personne ne l'a vu
    const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE)) continue;
    const d = Math.max(Math.abs(e.den[0] - x), Math.abs(e.den[1] - y)); if (d > r) continue;
    const k = n.bitFlags & FL.BEAST ? (e.kind === 'wyrm' ? 4 : n.beastVar & 3) : n.bitFlags & FL.HOSTILE ? 9 : 10, g = G.get(e.grp);
    if (g) g.n++; else G.set(e.grp, { x: e.den[0], y: e.den[1], k, n: 1, d });
  }
  return [...G.values()].sort((a, b) => a.d - b.d).slice(0, max);
}
export const dangerFr = (k, n) => (k <= 4 ? `${n > 1 ? n + ' ' + (BEAST_FR[k] || BEAST_FR[0])[1] : (BEAST_FR[k] || BEAST_FR[0])[0]}` : DANGER_FR[k] || 'Danger');

// Écart d'un lieu sur une carte : déterministe par écrit et par lieu.
function off(r, id, q) {
  const e = MAPQ.err[Math.max(0, Math.min(3, q | 0))]; if (!e) return [0, 0];
  const h = hash2D(docOf.hash(r), id, 0x3a9) >>> 0, a = (h % 628) / 100, d = e * (0.5 + ((h >>> 10) % 50) / 100);
  return [Math.round(Math.cos(a) * d), Math.round(Math.sin(a) * d)];
}

// Ce que la carte montre, prêt à dessiner : lieux (position tracée et vraie), routes entre deux lieux portés, croix de danger.
export function mapView(s, r) {
  const mask = r.f[0] >>> 0, q = r.q | 0, places = [];
  for (const id of idsOf(mask)) { const p = placeById(id); if (!p) continue; const [dx, dy] = off(r, id, q); places.push({ id, x: p.x + dx, y: p.y + dy, tx: p.x, ty: p.y, name: p.name, town: id < 100, kind: p.kind }); }
  for (const w of drawnOn(s, r)) { const [dx, dy] = off(r, 2000 + w.x, q); places.push({ id: -1, w: w.x, x: w.p.x + dx, y: w.p.y + dy, tx: w.p.x, ty: w.p.y, name: w.bare, town: false, wild: w.p.k, kind: 'feat', anon: w.anon }); } // lieux sauvages relevés (atlas.js)
  const known = new Set(places.filter((p) => p.town).map((p) => SETTLEMENTS[p.id].key)), roads = [];
  for (const rd of ROADS) if (known.has(rd.a) && known.has(rd.b)) { const c = rd.cells, st = Math.max(2, (c.length >> 1) / 8 | 0) * 2, pts = []; for (let j = 0; j < c.length; j += st) pts.push(c[j], c[j + 1]); pts.push(c[c.length - 2], c[c.length - 1]); roads.push(pts); }
  const dangers = []; for (let j = 1; j + 2 < r.f.length; j += 3) { const [dx, dy] = off(r, 1000 + j, q); dangers.push({ x: r.f[j] + dx, y: r.f[j + 1] + dy, k: r.f[j + 2] }); }
  return { places, roads, dangers, q };
}

// Reporte une carte sur la Carte au Fusain du lecteur. { towns, pins } nouveaux.
export function applyMap(s, r, lit = 2) {
  const v = mapView(s, r); let towns = 0, pins = 0;
  for (const p of v.places) {
    if (p.w !== undefined && !p.anon && lit >= 1) knowName(s, p.w); // le nom qu'on lui a donné
    if (revealFog.isRevealed(s, p.tx, p.ty)) continue;
    if (v.q >= 2) { revealFog(s, p.tx, p.ty, 6); towns++; continue; }
    if (s.pins.some((q) => Math.abs(q.x - p.x) + Math.abs(q.y - p.y) < 4)) continue;
    if (addMapPin(s, p.x, p.y, 0, lit ? p.name.slice(0, 20) + ' ?' : '?').ok) pins++;
  }
  for (const d of v.dangers) {
    if (s.pins.some((q) => Math.abs(q.x - d.x) + Math.abs(q.y - d.y) < 6)) continue;
    if (addMapPin(s, d.x, d.y, d.k === 10 ? 4 : 1, lit ? DANGER_FR[d.k] || 'Danger' : '⚠').ok) pins++;
  }
  return { towns, pins };
}

// Ce que le héros sait du pays, pour dresser sa propre carte : lieux dévoilés, croix posées à la main.
export function heroMapFacts(s) {
  let mask = 0; for (const id of MAP_IDS) { const p = placeById(id); if (p && revealFog.isRevealed(s, p.x, p.y)) mask |= bitOf(id); }
  const f = [mask >>> 0]; for (const p of s.pins || []) if (p.icon === 1 && f.length < 1 + MAPQ.dangers * 3) f.push(p.x, p.y, 9);
  return f;
}
