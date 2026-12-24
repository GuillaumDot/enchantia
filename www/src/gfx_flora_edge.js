// www/src/gfx_flora_edge.js — Flore des lieux habités (rendu seul : rien ne bloque, rien n'est écrit dans la grille). Tiny Glade : la
// verdure habille d'elle-même ce que l'homme a bâti et ne pousse pas là où il entretient.
// - pied de mur des maisons : touffes, fleurs d'une couleur par maison, un buisson de temps en temps, jamais devant la porte ;
// - lignes de clôture : herbes et fleurs au pied des poteaux (la faux n'y passe pas), rien sur un portillon, sobres sous une haie ;
// - bords de route et de sentier : liseré d'herbe haute et de fleurs, tourné vers le chemin ;
// - pied extérieur des remparts : ronces et hautes herbes ; pied intérieur, champs, cours, places : propres ;
// - jardins (settle_garden.js) : parterres drus d'une couleur ou deux s'il est fleuri, pelouse sous les fruitiers, terre nue au potager.
// Appelé par gfx_flora.addFloraCell pour toute case praticable, hors route et hors roche. Rend true : la case est tenue par les hommes,
// aucune plante sauvage n'y vient (ni fougère, ni roseau, ni souche). Rend false : la nature continue (gfx_flora_meadow.groundFlora).
import * as THREE from '../vendor/three.module.min.js';
import { TC, cellAt } from './settle_grid.js';
import { gardenAt } from './settle_garden.js';
import { fenceAt } from './fence_line.js';
import { roomAt, roomByOut } from './interiors.js';
import { groundFlora } from './gfx_flora_meadow.js';
import { wildFlora } from './gfx_flora_wild.js';
import { meadowPatch } from './flora_patch.js';
import { FLOWER_K } from './gfx_flora_life.js';
import { GLOBAL_UNIFORMS } from './gfx_materials.js';

const _c = new THREE.Color(), P = {}, GD = { hue: 0, hue2: 1 }, N4 = [[0, -1], [1, 0], [0, 1], [-1, 0]], BUSH = ['bush1', 'bush2', 'bush3'];
const hc = (x, y, k) => { let h = (x * 374761393 + y * 668265263 + k * 2246822519) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const KEY = (x, y) => (x + 4096) * 8192 + (y + 4096);
let POSTS = null; // poteaux des clôtures par case : [dx, dy, drapeau, …] en mètres depuis le centre de la case
function posts(x, y) {
  if (!POSTS) {
    POSTS = new Map(); const seen = new Set();
    for (const [cx, cy] of fenceAt.cells()) seen.add(fenceAt(cx, cy));
    for (const r of seen) for (let i = 0; r && r.q && i < r.q.length; i += 3) { const px = r.q[i], py = r.q[i + 1], ix = Math.round(px), iy = Math.round(py), k = KEY(ix, iy); let a = POSTS.get(k); if (!a) POSTS.set(k, a = []); a.push((px - ix) * 2, (py - iy) * 2, r.q[i + 2]); }
  }
  return POSTS.get(KEY(x, y));
}
const house = (x, y) => { const r = roomAt(x, y); return r ? r.x * 31 + r.y * 17 + 1 : cellAt(x, y) === TC.LOT ? (x >> 2) * 31 + (y >> 2) * 17 + 1 : 0; }; // maison qui tient la case : sa couleur de fleurs
let WIN = false, BLOOM = 0;

// Bande au pied de quelque chose qui se dresse du côté (dx, dy) : n touffes, m fleurs de l'espèce hue, décalées vers lui.
function strip(F, ctx, x, y, gy, b, k, dx, dy, off, n, h, m, hue) {
  for (let i = 0; i < n; i++) {
    const a = hc(x, y, k + i), c = hc(x, y, k + 10 + i), o = off + (c - 0.5) * 0.35, t = (a - 0.5) * 1.8; if (WIN && c < 0.5) continue;
    groundFlora.tuft(F, ctx, x, y, gy, k + i, b, dx * o + dy * t, dy * o + dx * t, 0.6 + c * 0.45, h * (0.75 + a * 0.5));
  }
  for (let i = 0; i < m; i++) { const a = hc(x, y, k + 20 + i), c = hc(x, y, k + 25 + i), o = off + 0.06 - c * 0.4, t = (a - 0.5) * 1.7; groundFlora.flower(F, ctx, x, y, gy, k + 30 + i, 0, hue, dx * o + dy * t, dy * o + dx * t, 0.85 + a * 0.25, 0.1); }
}
const bush = (F, ctx, x, y, gy, k, ox, oz, s, g) => F.put(ctx, BUSH[(hc(x, y, k + 1) * 3) | 0], x, y, gy, k, s, s * (0.8 + hc(x, y, k + 2) * 0.4), s, ox, oz, _c.setRGB(0.84 * g, 0.94 * g, 0.78 * g));

export function edgeFlora(F, ctx, x, y, gy, b, v, st) {
  const c = cellAt(x, y), surf = v & 15, fs = ctx.grid.fs | 0; WIN = GLOBAL_UNIFORMS.uWinterFactor.value > 0.45; BLOOM = WIN ? 0 : Math.min(1.25, FLOWER_K[fs]);
  if (ctx.grid.drains && ctx.grid.drains.has(x + ',' + y)) return true; // la grille d'un égout : rien n'y pousse (sewer_fx.js)
  const fr = fenceAt(x, y), g = c ? edgeFlora.garden(x, y) : null;
  if (!c && !fr) { verge(F, ctx, x, y, gy, b, st, 0); return false; } // pays ouvert : seul le bord d'un chemin ou d'un rempart s'ajoute à la nature
  if (fr) { fenceFoot(F, ctx, x, y, gy, b, fr, g); return true; }
  if (c === TC.FARM || c >= TC.ROAD || c === TC.WALL) return true; // labour, chaussée, rempart
  if (roomByOut(x, y)) return true; // seuil : on passe
  if (g) return garden(F, ctx, x, y, gy, b, st, surf, g);
  const full = ((v >> 10) & 3) === 3; // un tonneau, un étal, un puits : quelques brins contre lui, pas de fleurs au travers
  if (full) { const a = hc(x, y, 200) * 6.283; if (c === TC.TOWN && hc(x, y, 201) < 0.7) strip(F, ctx, x, y, gy, b, 210, Math.round(Math.cos(a)), Math.round(Math.sin(a)) || 1, 0.85, 1, 0.55, 0, 0); return true; }
  const near = wallFoot(F, ctx, x, y, gy, b, c === TC.YARD ? 0.5 : 1);
  if (c === TC.YARD || c === TC.LOT) return true; // cour de terre battue
  if (st > 0 && !near) wildFlora(F, ctx, x, y, gy, b, st, (v >> 10) & 3); // lieu qui se vide : la reconquête (wild.js)
  verge(F, ctx, x, y, gy, b, st, 1);
  if (surf === 0) groundFlora.carpet(F, ctx, x, y, gy, b, st, 0, 0, 3);
  return true;
}
edgeFlora.garden = gardenAt; // remplaçable (tests)
edgeFlora.reset = () => { POSTS = null; };

// Pied de mur d'une maison voisine : k 1 pelouse, 0,5 cour (moins de fleurs, pas de buisson).
function wallFoot(F, ctx, x, y, gy, b, k) {
  let hit = 0;
  for (let i = 0; i < 4; i++) {
    const d = N4[i], q = house(x + d[0], y + d[1]); if (!q) continue; hit++;
    const u = hc(x, y, 220 + i), hue = (hc(q, 7, 3) * 5) | 0, own = hc(q, 5, 9) < 0.72 ? 1 : 0.25; // trois maisons sur quatre soignent leur pied de mur
    const m = u < 0.62 * own * k * BLOOM ? 1 + ((hc(x, y, 224 + i) * 3) | 0) : 0;
    strip(F, ctx, x, y, gy, b, 230 + i * 40, d[0], d[1], 0.72, u < 0.85 ? 1 + (hc(x, y, 228 + i) < 0.45 ? 1 : 0) : 0, 0.6, m, hc(x, y, 226 + i) < 0.2 ? (hue + 2) % 5 : hue);
    if (k === 1 && hit === 1 && u > 0.8 && !roomByOut(x + 1, y) && !roomByOut(x - 1, y) && !roomByOut(x, y + 1) && !roomByOut(x, y - 1)) bush(F, ctx, x, y, gy, 225 + i, d[0] * 0.45, d[1] * 0.45, 0.42 + hc(x, y, 227) * 0.22, 1); // buisson bas contre le mur, jamais à côté de la porte
  }
  return hit;
}

function fenceFoot(F, ctx, x, y, gy, b, fr, g) { // herbes au pied des poteaux ; un poteau de barrière (drapeau 2) reste dégagé
  const q = posts(x, y); if (!q) return; const hedge = fr.k === 'hedge', p = meadowPatch(ctx.state ? ctx.state.seed : 0, x, y, P), dry = g && g.kind === 'yard';
  for (let i = 0; i < q.length; i += 3) {
    const u = hc(x, y, 400 + i), a = u * 6.283, c = Math.cos(a), s = Math.sin(a), o = hedge ? 0.5 : 0.16; if (q[i + 2] & 2 || (WIN && u < 0.5)) continue;
    if (u < (hedge ? 0.35 : dry ? 0.5 : 0.85)) groundFlora.tuft(F, ctx, x, y, gy, 410 + i, b, q[i] + c * o, q[i + 1] + s * o, 0.55 + u * 0.4, hedge ? 0.55 : 0.8 + hc(x, y, 411 + i) * 0.45);
    if (!dry && hc(x, y, 420 + i) < (0.16 + 0.4 * p.fl) * BLOOM) groundFlora.flower(F, ctx, x, y, gy, 430 + i, 0, p.hue, q[i] + s * (o + 0.12), q[i + 1] - c * (o + 0.12), 0.95, 0.15);
  }
}

function garden(F, ctx, x, y, gy, b, st, surf, g) {
  if (g.kind === 'veg' || surf !== 0) { if (g.kind !== 'veg') wallFoot(F, ctx, x, y, gy, b, 0.5); return true; } // potager (ses rangs sont semés par garden_fill.js), passage de terre battue
  const h = hc(g.x0, g.y0, 440); GD.hue = (h * 5) | 0; GD.hue2 = (GD.hue + 1 + ((h * 97) % 3 | 0)) % 5;
  groundFlora.carpet(F, ctx, x, y, gy, b, st, 0, 0, g.kind === 'flower' ? 2 : 3, GD);
  if (g.kind === 'flower' && hc(x, y, 441) < 0.12) bush(F, ctx, x, y, gy, 442, hc(x, y, 445) - 0.5, hc(x, y, 446) - 0.5, 0.38 + hc(x, y, 447) * 0.2, 1.05);
  return true;
}

// Bord de chemin : la case touche une route, une rue ou un sentier (herbe haute et fleurs du côté du chemin) ; hors des murs, le pied
// d'un rempart se couvre de ronces. own : case de bourg (plus tenue).
function verge(F, ctx, x, y, gy, b, st, own) {
  for (let i = 0; i < 4; i++) {
    const d = N4[i], c = cellAt(x + d[0], y + d[1]); if (c < TC.WALL) continue;
    const u = hc(x, y, 300 + i);
    if (c === TC.WALL) {
      if (own && cellAt(x, y) > TC.CLEAR) continue; // au pied intérieur : le chemin de ronde reste net
      strip(F, ctx, x, y, gy, b, 310 + i * 20, d[0], d[1], 0.55, 1 + (u < 0.5 ? 1 : 0), 1.15, 0, 0);
      if (u > 0.72) bush(F, ctx, x, y, gy, 305 + i, d[0] * 0.3 + (u - 0.86), d[1] * 0.3 + (0.86 - u), 0.5 + hc(x, y, 309) * 0.35, 0.86);
      continue;
    }
    if (u > (own ? 0.55 : 0.7)) continue;
    const p = meadowPatch(ctx.state ? ctx.state.seed : 0, x, y, P);
    strip(F, ctx, x, y, gy, b, 310 + i * 20, d[0], d[1], 0.42, 1, own ? 0.7 : 1.05, hc(x, y, 304 + i) < (0.2 + 0.5 * p.fl) * BLOOM ? 1 + (p.fl > 0.4 ? 1 : 0) : 0, p.hue);
  }
}
