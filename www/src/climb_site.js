// www/src/climb_site.js — Ce qui se grimpe (pur, headless, sans aléa) : la forme du modèle posé sur la case, et rien d'autre. thing_at.js dit
// quel modèle on voit là et comment il y est posé ; shape.js ce que ses triangles permettent, mesuré sur le .glb : hauteur où l'on
// s'arrête (perchoir, ou parapet d'un rempart), plus grand écart entre deux prises du côté d'où l'on vient (la difficulté), appui en
// haut ou non. Toute case qui porte une chose se grimpe, fermée ou non (on passe à côté d'un tronc, on y monte aussi). S'ajoute ce que
// la chose porte (cap, kg : la branche, le chaume, la ruine cèdent sous trop de poids). Un écart « dur » demande du métier (lv : niveau de
// Grimpe), et davantage dans la pierre taillée ; au-delà de 2 m sans prise (sheer), seul ce qui vole passe.
// Deux lectures viennent des fils voisins : groundAt (relief : hauteur du sol d'une case) et massOf (heft.loadedKg, poids d'un être chargé).
import { MATH_CAPS } from './data_world.js';
import { loadedKg, objInfo } from './heft.js';
import { getCell } from './grid.js';
import { shapeOf } from './shape.js';
import { thingAt } from './thing_at.js';

const CM = MATH_CAPS.CELL_M;
export const CLIMB = Object.freeze({
  low: 1.4, ledge: 2.2, cliffMax: 14, // m : on enjambe ; on s'y hisse d'un mouvement ; falaise
  base: 2, perEnd: 30, perLvl: 0.22, // souffle (mètres de paroi facile) : socle + endurance du corps / 30 + 0,22 par niveau de Grimpe
  walk: 1.6, speed: 0.7, speedLvl: 0.005, down: 1.8, downCost: 0.4, hoist: 1.8, // m/s à pied vers la chose, en montée (+ par niveau) ; descente plus vive et moins chère
  rest: 250, restTop: 500, hang: 0.3, // pas de simu pour refaire son souffle au sol / perché ; coût par seconde accroché sans appui
  rain: 1.35, ice: 1.5, tired: 96, xp: 4, fatigue: 2, effort: 4, // pluie, gel ; fatigue qui entame le souffle ; XP par mètre ; m par point de fatigue / d'effort
  fall: 4.2, safe: 1.2, pow: 1.35, jump: 1.5, leg: 3.5, arm: 5, // dégâts de chute = fall x (h - safe)^pow ; saut : on se suspend d'abord ; fractures
  warn: 0.6, margin: 1.25 // la branche craque à 60 % du point de rupture ; un PNJ ne grimpe que s'il a 25 % de souffle en trop
});
export const SITE_FR = Object.freeze({ tree: 'l\'arbre', dead: 'l\'arbre mort', pal: 'la palissade', wall: 'le rempart', tower: 'la tour', roof: 'le toit', rock: 'le rocher',
  stone: 'la pierre levée', ruin: 'le mur en ruine', prop: 'l\'obstacle', built: 'le mur', cliff: 'la falaise' });
// Charge que porte la chose (kg) : chaume et planches d'un toit ; branche, au carré de la taille de l'arbre ; vieux mur ; corde à linge.
const ROOF = { shack: 110, cottage: 120, farm: 120, stable: 120 }, BOUGH = [[/dead/, 50], [/oak|willow/, 290], [/birch|twisted/, 150], [/./, 95]], SOLO = /^(tree|dead|prop|rock|stone|ruin|built|tower)$/;
export const SKILL = Object.freeze([0, 0, 0, 20, 45, 999]); // niveau de Grimpe demandé par degré de difficulté (shape.grade)
export const cellKey = (x, y) => (((x & 0xffff) << 16) | (y & 0xffff)) >>> 0;
const K = cellKey;
const cell = (s, x, y) => (s.cellAt ? s.cellAt(x, y) : getCell(s.grid, x, y));
const r1 = (v) => Math.round(v * 10) / 10, lim = (v, m) => Math.max(-m, Math.min(m, v));

// Hauteur du sol d'une case, en mètres : s.heightAt(x, y) si le relief naturel est branché (relief.heightAt, fil voisin), sinon les
// terrasses de la grille (0,9 m par cran). Sans relief branché, aucune falaise : les terrasses se montent à pied.
export function groundAt(s, x, y) { if (s.heightAt) return s.heightAt(x, y); const v = cell(s, x, y); return (v & 15) === 4 ? 0 : 0.1 + ((v >> 12) & 3) * 0.9; }

// Poids d'un être chargé, en kg : une seule balance pour tous, celle de heft.js (corps, graisse, muscle, charge ; bête : son espèce).
export function massOf(s, i) { return loadedKg(s, i); }

// Mollesse du sol où l'on tombe (facteur sur les dégâts) : neige, labour, boue amortissent ; roche et pavé cassent.
export function landing(s, x, y) {
  const v = cell(s, x, y), surf = v & 15;
  return surf === 7 || surf === 5 || ((v >> 7) & 7) >= 5 || (s.season === 1 && surf === 0) ? 0.8 : surf === 3 || surf === 6 || surf === 9 || surf === 2 ? 1.15 : 1;
}

// La prise qu'offre la chose de la case (x, y), vue de la case (x0, y0) (sans elle : du meilleur côté) : { k sorte, m modèle, fr, h hauteur,
// top où l'on s'arrête, stand où l'on se tient (plus bas que le parapet), gap, grip difficulté, lv métier demandé, hold, cap (kg), sheer,
// town, room, px, pz (m, du centre de la case au perchoir), cx, cz (à l'axe de la chose), r (sa demi-largeur, m) }. null : rien, ou ce qu'on enjambe sans y penser.
export function siteAt(s, x, y, x0, y0) {
  const t = thingAt(s, x, y, x0, y0), f = t && shapeOf(t.k); if (!f) return null;
  const n = x0 === undefined || (x0 === x && y0 === y) || f.mat === 'bark' ? f.gaps.indexOf(Math.min(...f.gaps)) : shapeOf.side(t.rot, x - x0, y - y0), h = f.top * t.sy, c = Math.cos(t.rot), q = Math.sin(t.rot), dx = (x - t.x) * CM, dz = (y - t.y) * CM, e = t.sort === 'roof' ? shapeOf.eave(f, (dx * c - dz * q) / t.sx, (dx * q + dz * c) / t.sz) : null, stand = (e ? e[1] : f.perch) * t.sy, top = Math.max(stand || h, f.rims ? f.rims[n] * t.sy : 0);
  if (top < 0.4) return null;
  const bark = f.mat === 'bark', gap = Math.min(f.gaps[n] * t.sy, top <= 1.5 ? 0.6 : top <= 2.2 ? 1 : 9); let g = shapeOf.grade(gap); // à portée de bras, on se hisse d'un coup
  if (f.mat === 'stone' && (g === 3 || (g === 2 && t.sort === 'wall'))) g = 4; // les joints d'une pierre taillée ne sont pas des planches, et ceux d'un rempart sont faits pour ne pas se laisser grimper
  const o = { k: t.sort, m: t.k, fr: t.sort === 'prop' ? objInfo(t.k).le || SITE_FR.prop : SITE_FR[t.sort], h: r1(h), top: r1(top), stand: stand || top, gap, grip: Math.max(0.8, Math.min(3, r1((0.8 + 1.25 * Math.max(0, gap - 0.3)) * (bark ? 0.8 : 1)))),
    lv: SKILL[g], hold: stand > 0 ? 1 : 0, cap: 0, sheer: g === 5, town: t.town, room: t.room | 0, px: 0, pz: 0, cx: 0, cz: 0, r: 0 };
  if (t.sort === 'tree' || t.sort === 'dead') { o.cap = Math.round(BOUGH.find((q) => q[0].test(t.k))[1] * t.sx * t.sx); const w = s.up && s.up.snap[K(x, y)]; if (w) { o.top = Math.min(o.top, w); o.stand = Math.min(o.stand, w); o.cap = Math.round(o.cap * 0.6); } } // branche déjà cassée : on monte moins haut
  else if (t.sort === 'roof') o.cap = ROOF[t.type] || 0; else if (t.sort === 'ruin') o.cap = 130; else if (t.k === 'laundry_line') o.cap = 60;
  const p = e || (t.sort === 'roof' ? null : f.socks.perch) || [0, 0, 0]; if (t.sort === 'roof' && !e) return o; let lx = p[0] * t.sx, lz = p[2] * t.sz;
  if (SOLO.test(t.sort)) { o.cx = lim(-dx, 1); o.cz = lim(-dz, 1); o.r = r1(f.r * t.sx); } else if (t.sort !== 'roof') lx = lim(dx * c - dz * q, 1.04 * t.sx - 0.2); // pan : on monte droit devant soi, jusqu'au chemin de ronde ; toit : l'appui de cette case-là
  o.px = lim(lx * c + lz * q - dx, 1.4); o.pz = lim(-lx * q + lz * c - dz, 1.4); return o;
}

// Paroi que l'on affronte en allant de (x0, y0) vers la case voisine (x, y) : ce que porte la case, ou la falaise entre deux cases libres.
export function faceAt(s, x0, y0, x, y) {
  const o = siteAt(s, x, y, x0, y0); if (o) return o;
  if (!s.heightAt || (cell(s, x, y) & 15) === 4 || (cell(s, x, y) >> 20) & 1) return null;
  const d = groundAt(s, x, y) - groundAt(s, x0, y0), a = r1(Math.abs(d));
  if (Math.abs(d) < CLIMB.ledge) return null;
  return { k: 'cliff', m: '', fr: SITE_FR.cliff, h: a, top: a, stand: a, gap: 0.8, grip: 1.4, lv: 0, hold: 1, cap: 0, sheer: a > CLIMB.cliffMax, town: -1, room: 0, px: 0, pz: 0, cx: 0, cz: 0, dir: Math.sign(d) };
}
siteAt.solo = (o) => SOLO.test(o.k); // une chose seule (tronc, tonneau, roche), qu'on aborde aussi sur sa propre case
