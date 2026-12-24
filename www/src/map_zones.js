// www/src/map_zones.js — Ce que la carte trace par-dessus la terre (toile, DOM) : le Fleuve, la Route Royale et les autres chemins, les ponts et leur
// état, les noms des pays, le signe de chaque sous-zone découverte et de chaque foyer connu. Seuls les tronçons vus se tracent ; un pont n'est
// rompu sur la carte que si le héros l'a vu ou appris (zone_ken.js).
//   zoneLines(g, s, M, o)   les traits, sous les lieux      o = { sx, sy, z, w, h } (case -> écran, points par case, cadre)
//   zoneLines.names(g, s, M, o, label)   les noms des pays, de loin          zoneLines.spots(s, M, hx, hy) -> signes à poser parmi les lieux
//   zoneLines.badge(g, x, y, q, sel, r)   un signe de sous-zone, de foyer ou d'ouvrage (pont, passage souterrain, sa barque : kind 'bridge')
import { drawWays } from './way_map.js';
import { ROADS } from './settlement.js';
import { SITES } from './settle_sites.js';
import { OUTER } from './settle_strait.js';
import { fleuveOf } from './fleuve.js';
import { bridgeAt, BRIDGE } from './bridge_plan.js';
import { revealFog } from './explore.js';
import { bridgeOk, FOYER } from './zone_state.js';
import { kenOf } from './zone_ken.js';
import { zonesKnown, zoneMarks } from './zone_sheet.js';
import { mapScan } from './map_scan.js';
import { mouthsOf } from './under_road.js'; import { sewerWords } from './sewer.js';
import { findBoat } from './artery_use.js';

const cap = (t) => t[0].toUpperCase() + t.slice(1), LINES = new WeakMap(); // tracé -> ses tronçons vus, refaits quand une terre neuve apparaît
function seen(s, m, pts) {
  let c = LINES.get(pts); if (c && c.m === m && c.v === m.seenVer) return c.L;
  const L = []; let on = null; for (const [x, y] of pts) { if (!revealFog.isRevealed(s, Math.round(x), Math.round(y))) { on = null; continue; } if (!on) L.push(on = []); on.push(x + 0.5, y + 0.5); }
  LINES.set(pts, { m, v: m.seenVer, L }); return L;
}
let PATHS = null; const paths = () => PATHS || (PATHS = [...[...SITES, ...OUTER.places].map((t) => t.path), ...OUTER.paths.map((r) => r.cells)].filter(Boolean).map((c) => { const p = []; for (let i = 0; i < c.length; i += 2) p.push([c[i], c[i + 1]]); return p; }));
let SPANS = null; // les ponts des routes (ni les berges, ni les gués)
const spans = () => { if (SPANS) return SPANS; const S = new Set([bridgeAt.grand.of()].filter(Boolean)); for (const r of ROADS) for (const [x, y] of r.pts) { const b = bridgeAt(Math.round(x), Math.round(y)); if (b && !b.quay && b.type > BRIDGE.STONES) S.add(b); } SPANS = [...S].map((b) => ({ b, key: bridgeOk.key(b), x: Math.round((b.line[0] + b.line[2]) / 2), y: Math.round((b.line[1] + b.line[3]) / 2) })); return SPANS; };

let DECK = null; const deck = () => { if (DECK) return DECK; const b = bridgeAt.grand.of(), L = []; if (b) { const [x0, y0, x1, y1] = b.line, n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0))); for (let i = 0; i <= n; i++) L.push([x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n]); } return (DECK = { pts: L, royal: 1 }); }; // la Route Royale se prolonge sur le Grand Pont

export function zoneLines(g, s, m, o) {
  const { sx, sy, z } = o, fine = z < 0.6 ? 0.6 : 1, line = (pts) => { for (const L of seen(s, m, pts)) { if (L.length < 4) continue; g.beginPath(); g.moveTo(sx(L[0]), sy(L[1])); for (let i = 2; i < L.length; i += 2) g.lineTo(sx(L[i]), sy(L[i + 1])); g.stroke(); } };
  g.setLineDash([]); g.lineCap = g.lineJoin = 'round';
  if (z < 0.6) { g.lineWidth = 1.4; for (const R of mapScan.coast(m.seed)) { g.beginPath(); R.forEach(([x, y], i) => (i ? g.lineTo(sx(x), sy(y)) : g.moveTo(sx(x), sy(y)))); g.closePath(); g.fillStyle = 'rgba(120,92,50,.10)'; g.fill(); g.strokeStyle = 'rgba(84,56,28,.42)'; g.stroke(); } } // de loin : deux terres, à peine esquissées
  if (z < 1.6) { g.strokeStyle = m.winter ? 'rgba(206,226,232,.9)' : 'rgba(58,108,140,.9)'; g.lineWidth = Math.max(1.6, z * 4); line(fleuveOf(m.seed).pts); } // de près, on voit l'eau elle-même
  for (const pass of [0, 1]) for (const r of [...ROADS, deck()]) { const w = Math.max((r.royal ? 2.8 : r.wide ? 2.4 : 1.8) * fine, z * (r.royal ? 1.8 : r.wide ? 1.5 : 1.1)); g.strokeStyle = pass ? (r.royal ? 'rgba(240,206,130,.98)' : 'rgba(214,180,128,.95)') : 'rgba(70,44,20,.85)'; g.lineWidth = pass ? w : w + (r.royal ? 2.8 : 2.2) * fine; line(r.pts); } // bordure sombre, chaussée claire ; la Royale plus large et dorée
  drawWays(s, g, z, line); // routes, sentiers et parvis construits (way_map.js)
  g.setLineDash([4, 3]); g.strokeStyle = 'rgba(96,62,30,.85)'; g.lineWidth = Math.max(1.2 * fine, z * 0.7); for (const p of paths()) line(p); g.setLineDash([]); // sentiers vers les lieux de regroupement
  if (z >= 0.5) { const K = kenOf(s); for (const q of spans()) { if (!revealFog.isRevealed(s, q.x, q.y) || (K.b[q.key] && K.b[q.key][0] <= 0)) continue; parapets(g, sx, sy, z, q.b.line); } }
}
function parapets(g, sx, sy, z, [x0, y0, x1, y1]) { // deux garde-fous de part et d'autre de la chaussée : un pont se lit d'un coup d'œil
  const d = Math.hypot(x1 - x0, y1 - y0) || 1, e = Math.max(3, z * 1.4), nx = -(y1 - y0) / d * e, ny = (x1 - x0) / d * e; g.strokeStyle = 'rgba(44,28,14,.95)'; g.lineWidth = Math.max(1.4, z * 0.4);
  for (const k of [-1, 1]) { g.beginPath(); g.moveTo(sx(x0 + 0.5) + nx * k, sy(y0 + 0.5) + ny * k); g.lineTo(sx(x1 + 0.5) + nx * k, sy(y1 + 0.5) + ny * k); g.stroke(); }
}

zoneLines.names = (g, s, m, o, label, hx, hy) => {
  if (o.z > 1.1) return 0; let n = 0;
  for (const q of zonesKnown(s)) { const c = mapScan.near(m, q.z, q.pv, hx, hy); if (!c || Math.sqrt(c.n) * 4 * o.z < 46) continue; label(g, q.name, o.sx(c.x), o.sy(c.y), 1); n++; } // trop peu vu à ce zoom pour porter un nom
  return n;
};

const RING = ['#6b6153', '#d08a2e', '#c23020', '#d8b445'], FILL = '#2a1d12';
zoneLines.spots = (s, m, hx, hy) => {
  const L = zoneMarks(s, m, hx, hy, mapScan.sub), K = kenOf(s);
  for (const q of spans()) { const k = K.b[q.key], known = !!k; if (!revealFog.isRevealed(s, q.x, q.y) && !known) continue; const bad = known && k[0] <= 0; L.push({ x: q.x, y: q.y, kind: 'bridge', name: cap(BRIDGE.NAME[q.b.type]), icon: bad ? '✕' : '♖', st: known ? k[0] : 100, land: bad ? 'rompu : on n\'y passe plus' : known ? 'abîmé, il tient encore' : 'on y passe', minor: !bad }); }
  if (s.w && s.w.zn) for (const q of mouthsOf(s)) if (revealFog.isRevealed(s, q.x, q.y)) L.push({ x: q.x, y: q.y, kind: 'bridge', name: sewerWords(q).map, icon: sewerWords(q).icon, st: 100, land: q.name, minor: false }); // une bouche déjà vue
  const bt = findBoat.rest(s); if (bt) L.push({ x: bt.x, y: bt.y, kind: 'bridge', name: 'Ta barque', icon: '⛵', st: 100, land: 'laissée au bord de l\'eau', minor: false });
  return L;
};
zoneLines.badge = (g, x, y, q, sel, r = 9) => {
  const c = q.kind === 'sub' ? mapScan.tint[q.z] : null;
  g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = sel ? '#f3dfa8' : c ? `rgb(${c.map((v) => v * 0.45 | 0)})` : FILL; g.fill(); g.lineWidth = sel ? 3 : r > 6 ? 2 : 1.5;
  g.strokeStyle = sel ? '#8a1c10' : c ? `rgb(${c.map((v) => Math.min(255, v * 1.25) | 0)})` : q.kind === 'foyer' ? RING[q.st] : q.st > 0 ? '#c9a45c' : '#c23020'; if (q.kind === 'foyer' && q.st === FOYER.REBUILD) g.setLineDash([3, 3]); g.stroke(); g.setLineDash([]);
  if (r <= 6 && !sel) return; g.font = `${Math.round(r * 1.3)}px serif`; g.fillStyle = sel ? '#3a2412' : q.kind === 'foyer' && q.st === FOYER.GONE ? '#8d8372' : '#f3e6c4'; g.fillText(q.icon, x, y + 1);
  if (q.kind === 'foyer' && q.st === FOYER.GONE) { g.strokeStyle = '#8d8372'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x - 7, y + 7); g.lineTo(x + 7, y - 7); g.stroke(); }
};
