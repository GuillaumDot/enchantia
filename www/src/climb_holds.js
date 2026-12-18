// www/src/climb_holds.js — Les prises de la paroi et l'ordre des membres (pur, 0 aléa, 0 rendu). Chaque paroi a ses prises fixées dans le
// monde, selon sa matière : joints de pierre serrés d'un rempart, planches d'une palissade, fourches et nœuds d'un tronc, arêtes d'un
// rocher, rangs de tuiles d'un toit. Une main posée reste sur SA prise pendant que le corps monte (le geste d'Assassin's Creed et de Dying
// Light) ; quand elle tombe trop bas sous l'épaule, elle lâche et va chercher la prise au-dessus, puis le pied opposé suit (en diagonale).
// Repère de la paroi : x latéral (m, + = à droite du grimpeur), y hauteur au-dessus du pied de la paroi. climb_ik.js en fait des points du
// monde (lancer de rayon sur le vrai modèle 3D) et y pose mains et pieds ; climb_fx.climbPose donne au corps le rythme des tractions.
import { hash2D } from './state.js';

// [pas entre deux prises (m), écart latéral (m), ce que la main enfonce dans la prise (m), matière : son et geste]
export const HOLD = Object.freeze({
  tree: [0.52, 0.17, 0.05, 'bark'], dead: [0.5, 0.17, 0.04, 'bark'], pal: [0.46, 0.22, 0.02, 'wood'], built: [0.4, 0.24, 0.02, 'wood'], prop: [0.3, 0.22, 0.02, 'wood'],
  wall: [0.34, 0.26, 0.03, 'stone'], tower: [0.34, 0.26, 0.03, 'stone'], ruin: [0.38, 0.28, 0.05, 'stone'], stone: [0.42, 0.24, 0.03, 'stone'],
  rock: [0.4, 0.3, 0.04, 'stone'], cliff: [0.4, 0.32, 0.04, 'stone'], roof: [0.3, 0.28, 0.01, 'tile']
});
const DEF = HOLD.wall;
// Membres : 0 main gauche, 1 main droite, 2 pied gauche, 3 pied droit. Côté (x) et fenêtre de confort autour de la hanche (m) :
// [idéal, plus bas toléré, plus haut toléré]. Une main sous « plus bas » lâche et remonte ; un pied au-dessus de « plus haut » descend.
export const LIMB = Object.freeze({ side: [-1, 1, -1, 1], win: [[0.95, 0.55, 1.4], [0.95, 0.55, 1.4], [-0.5, -0.86, -0.15], [-0.5, -0.86, -0.15]], move: [0.24, 0.24, 0.26, 0.26], arc: [0.12, 0.12, 0.08, 0.08], prep: 0.12 }); // prep : le temps de porter le poids sur les trois autres avant de lâcher (s)
const NEXT = [3, 2, 1, 0]; // main gauche puis pied droit, main droite puis pied gauche : la diagonale qui tient le corps

export const holdOf = (k) => HOLD[k] || DEF;
// La prise i (rang de hauteur) du côté side sur la paroi de graine seed : { x, y } dans le repère de la paroi.
export function holdAt(k, seed, i, side, foot, out = {}) {
  const [step, spread] = holdOf(k), h = hash2D(i, side + (foot ? 7 : 3), seed) >>> 0, u = (h & 0xffff) / 65536, v = (h >>> 16) / 65536;
  out.y = (i + 0.5 + (u - 0.5) * 0.4) * step; out.x = side * spread * (foot ? 0.75 : 1) * (0.75 + v * 0.5); out.i = i; return out;
}
// Le rang de la prise la plus proche de la hauteur y.
export const rankAt = (k, y) => Math.max(0, Math.round(y / holdOf(k)[0] - 0.5));

const _H = {};
// État des quatre membres d'un grimpeur, posé sur les prises autour de la hanche hy (m au-dessus du pied de la paroi).
export function limbsAt(k, seed, hy) {
  const L = { k, seed, m: [], last: 1 };
  for (let j = 0; j < 4; j++) { const p = holdAt(k, seed, rankAt(k, hy + LIMB.win[j][0]), LIMB.side[j], j > 1); L.m.push({ x: p.x, y: p.y, i: p.i, fx: p.x, fy: p.y, tx: p.x, ty: p.y, ti: p.i, z: 0, t: 1, d: 1 }); }
  return L;
}

// Une image : la hanche est à hy (montée si up, descente sinon), top = hauteur du faîte. Une main et un pied au plus bougent ensemble (la
// diagonale) : le membre quitte sa prise et suit un arc (z : écart de la paroi) jusqu'à la suivante, d'autant plus vite qu'il est en retard.
// Avant de partir, il reste prep secondes sur sa prise (t < 0) : le corps porte son poids sur les trois autres (climb_cog.js). a.go : un
// départ neuf (climb_grip.js le lit puis l'efface). Retourne le masque des membres qui viennent de saisir leur prise (bit j) : le son.
function fly(L, dt) { // les membres en route avancent sur leur arc ; rend le masque de ceux qui saisissent leur prise
  let grabbed = 0;
  for (let j = 0; j < 4; j++) {
    const a = L.m[j]; if (a.t >= 1) continue;
    a.t = Math.min(1, a.t + dt / a.d); const e = Math.max(0, a.t), k = e * e * (3 - 2 * e);
    a.x = a.fx + (a.tx - a.fx) * k; a.y = a.fy + (a.ty - a.fy) * k; a.z = Math.sin(Math.PI * e) * LIMB.arc[j];
    if (a.t >= 1) { a.x = a.tx; a.y = a.ty; a.i = a.ti; a.z = 0; L.last = j; grabbed |= 1 << j; }
  }
  return grabbed;
}
export function stepLimbs(L, hy, top, dt, up = true, prep = LIMB.prep) {
  const v = L.hy === undefined || dt <= 0 ? 0 : (hy - L.hy) / dt; L.hy = hy; L.hv = (L.hv || 0) + (v - (L.hv || 0)) * Math.min(1, dt * 6);
  const lead = Math.max(0, up ? L.hv : -L.hv) * prep * 1.5, grabbed = fly(L, dt); // le temps de préparation se prend d'avance : le membre part plus tôt, pas plus loin
  for (let g = 0; g < 4; g += 2) { // mains (0, 1) puis pieds (2, 3)
    if (L.m[g].t < 1 || L.m[g + 1].t < 1) continue;
    let pick = -1, worst = 0;
    for (let j = g; j < g + 2; j++) { const r = L.m[j].y - hy, w = LIMB.win[j], miss = (up ? w[1] - r : r - w[2]) + lead; if (miss > worst) { worst = miss; pick = j; } }
    const n = NEXT[L.last]; if (n >= g && n < g + 2 && pick >= 0 && worst < 0.25) { const rn = L.m[n].y - hy, wn = LIMB.win[n]; if (up ? rn < wn[1] + 0.15 : rn > wn[2] - 0.15) pick = n; } // la diagonale d'abord
    if (pick < 0) continue;
    const a = L.m[pick], foot = pick > 1;
    let i = rankAt(L.k, Math.min(hy + LIMB.win[pick][0], top - (foot ? 0.3 : 0.04)));
    if (up ? i <= a.i : i >= a.i) i = a.i + (up ? 1 : -1);
    const p = holdAt(L.k, L.seed, Math.max(0, i), LIMB.side[pick], foot, _H); // objet de travail réutilisé : lu aussitôt
    if (up && (foot ? p.y > top - 0.25 : a.y >= top - 0.05)) continue; // au faîte : la main reste sur l'arête, le pied ne monte pas plus haut que la paroi
    if (!foot && p.y > top - 0.04) p.y = top - 0.04; // la main sur l'arête du faîte
    p.x += L.hx || 0; // décalé le long de la face après une traversée : les prises de cette colonne
    a.fx = a.x; a.fy = a.y; a.tx = p.x; a.ty = p.y; a.ti = p.i; a.d = LIMB.move[pick] / (1 + 2 * Math.max(0, worst - 0.2)); a.t = worst > 0.3 ? 0 : -prep / a.d; a.go = 1; // en retard : plus vif, sans temps de préparation
  }
  return grabbed;
}
// Le rythme des tractions : la hanche marque un temps sur chaque prise puis se hisse (même vitesse moyenne que la simulation).
export function pullRhythm(k, h) { const st = holdOf(k)[0], f = h / st - Math.floor(h / st), e = Math.max(0, (f - 0.35) / 0.65); return (Math.floor(h / st) + e * e * (3 - 2 * e)) * st; }

// Traverser : la hanche glisse le long de la face (hx, m, + à droite), dans le sens dir. Un membre à la fois, dans l'ordre main menante, pied
// suiveur, main suiveuse, pied menant (jamais deux du même côté ensemble) ; chacun part quand il traîne de SWAY.go derrière sa place et se
// pose un demi-pas devant, sur la prise de sa rangée la plus proche (colonnes de SWAY.col m, fixées dans le monde par la graine).
export const SWAY = Object.freeze({ go: 0.24, lead: 0.3, col: 0.3, x: [0.26, 0.26, 0.2, 0.2] });
const ORDER = { 1: [1, 2, 0, 3], '-1': [0, 3, 1, 2] };
export function sideLimbs(L, hx, hy, dt, dir, prep = LIMB.prep) {
  L.hy = hy; L.hv = 0; L.hx = hx; const grabbed = fly(L, dt);
  for (let j = 0; j < 4; j++) if (L.m[j].t < 1) return grabbed; // un seul membre en l'air
  const q = ORDER[dir > 0 ? 1 : -1], j = q[(L.sq = (L.sq | 0) % 4)], a = L.m[j], home = hx + LIMB.side[j] * SWAY.x[j];
  if (dir * (home - a.x) < SWAY.go) return grabbed;
  const c = Math.round((home + dir * SWAY.lead) / SWAY.col), h = hash2D(a.i * 97 + c, j > 1 ? 13 : 5, L.seed) >>> 0, step = holdOf(L.k)[0];
  a.fx = a.x; a.fy = a.y; a.tx = (c + ((h & 255) / 256 - 0.5) * 0.3) * SWAY.col; a.ty = (a.i + 0.5 + (((h >>> 8) & 255) / 256 - 0.5) * 0.4) * step; a.ti = a.i;
  a.d = LIMB.move[j]; a.t = -prep / a.d; a.go = 1; L.sq++;
  return grabbed;
}
