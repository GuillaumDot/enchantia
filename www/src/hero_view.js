// www/src/hero_view.js — Ce que le héros a sous les yeux (pur : 0 DOM/Three/aléa). Façon Project Zomboid, en plus doux : il voit devant lui et sur
// les côtés, pas dans son dos, ni derrière un mur ou une crête ; tout près, il sent une présence même derrière lui. Un être vu reste un moment à
// l'esprit (hold) : tourner la tête ou passer un angle de mur n'efface personne d'un coup. Qui l'a pris en chasse et qu'il a vu, il ne l'oublie pas.
// D'en haut (rempart, toit, falaise), on voit par-dessus les murs. Le décor, lui, reste toujours affiché, et la simulation ne sait rien de tout
// ceci : c'est le rendu qui demande (view_fx.js). L'être qui se CACHE suit, lui, la règle de la discrétion (stealth.heroSees).
import { getCell } from './grid.js';
import { roomAt, furnAt } from './interiors.js';

// cone, keep : cosinus de l'angle de vue (100° de chaque côté ; 115° pour qui est déjà vu) ; near : présence sentie dans le dos (m) ; touch : tout contre
// lui, même un mur ne le cache pas ; hold : secondes gardées à l'esprit ; hunt : on garde à l'œil son poursuivant jusque-là (m) ; eye : hauteur des
// yeux ; wall : hauteur d'un mur qui cache ; rise : marge d'une crête ; far : au-delà, c'est un autre repère (mine, cave) : rien à juger (m)
export const VIEW = Object.freeze({ cone: -0.17, keep: -0.42, near: 6, touch: 2.4, hold: 0.8, hunt: 24, eye: 1.5, wall: 3, rise: 0.5, far: 200 });

// Rien entre la case (ax, ay), œil à la hauteur ah (m), et la case (bx, by), tête à la hauteur bh ? H(x, y) : hauteur du sol d'une case.
export function sightClear(s, ax, ay, ah, bx, by, bh, H) {
  if (!s || !s.grid) return true;
  const dx = bx - ax, dy = by - ay, n = Math.max(Math.abs(dx), Math.abs(dy)); if (n <= 1) return true;
  const r = roomAt(ax, ay); if (r && r === roomAt(bx, by)) return !furnAt.cut.line(ax, ay, bx, by); // dans la même maison : seules les cloisons cachent (au sol, toute la maison compte pour un mur)
  for (let k = 1; k < n; k++) {
    const t = k / n, x = Math.round(ax + dx * t), y = Math.round(ay + dy * t), v = getCell(s.grid, x, y), g = H(x, y), ray = ah + (bh - ah) * t;
    if (((v >> 10) & 3) === 3 && (v >> 20) & 1 ? ray < g + VIEW.wall : ray < g - VIEW.rise) return false; // mur, maison, rocher ; ou crête
  }
  return true;
}

// L'être à (dx, dz) mètres du héros est-il dans son champ ? fx, fz : où il regarde (unitaire) ; was : il le voyait déjà ; hunt : il le pourchasse.
export function inField(dx, dz, fx, fz, was = false, hunt = false) {
  const d = Math.hypot(dx, dz); if (d <= VIEW.near || (was && hunt && d <= VIEW.hunt)) return true;
  return dx * fx + dz * fz >= d * (was ? VIEW.keep : VIEW.cone);
}
