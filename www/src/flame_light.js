// www/src/flame_light.js — Lumière des flammes (pur, sans aléa). Ce qui fait qu'une torche, un feu de camp, une lanterne
// éclairent comme dans le vrai : une teinte de flamme (chaude, pas orange vif), une portée qui meurt en douceur (carré de la distance,
// plus de bord net), un vacillement sans rythme qu'on puisse compter, et des lampes qui ne sautent pas d'un feu à l'autre quand le
// héros marche (gfx_lighting n'a que 3 à 5 lampes pour tous les feux d'un bourg : chacune garde son feu, s'éteint et se rallume en fondu).
// Tout réglage de lumière de flamme se fait ICI ; gfx_lighting (lampes), gfx_fire (halo), gfx_atmos (étincelles) lisent FLAME.
export const FLAME = Object.freeze({
  fire: 0xffb26a, hand: 0xffba78, // feux et torches posées ; flamme tenue en main (plus claire : on la voit de près)
  decay: 2, reach: 40, // loi physique ; la portée ne sert plus qu'à finir à zéro très loin, sans bord visible
  far: 30, fade: 22, // m du héros : au-delà de fade le feu baisse, à far il n'a plus de lampe
  rise: 1, // m au-dessus du pied de la flamme : la lampe éclaire le sol autour, pas seulement les murs
  lit: [23, 21], held: [10, 36], dim: [13, 29], // candelas = a + b × nuit : feu, torche en main, œil qui s'habitue (lueur froide, haute et large)
  up: 3, down: 4, // fondus (1/s) : une lampe qui change de feu s'éteint puis se rallume, jamais d'un coup
  keep: 1.5, // m : un feu qui a bougé de moins que ça entre deux images est le même (torche portée)
  soft: 8, softR: 14, // lumière légère : sources éclairées à la fois, et m où elle finit (à 14 m il n'en reste presque rien)
  // fenêtres qui veillent (win_light.js) : lit = part des façades éteintes ; force = f[0] + f[1] × m² de vitre, f[2] au plus ; back : m derrière la vitre (le sol
  // s'éclaire, le mur presque pas) ; sill : m au-dessus de l'appui ; top : plus haut, l'étage n'éclaire pas la rue ; gap : m entre deux carreaux d'une même fenêtre ;
  // weak, yield : une source sous weak compte comme yield fois plus loin (en distance²) : elle cède sa place à la lanterne et finit plus près
  win: Object.freeze({ lit: 0.4, f: Object.freeze([0.2, 0.25, 0.36]), back: 0.3, sill: 0.5, top: 3.2, gap: 0.6, weak: 0.38, yield: 3 })
});
export const SLOT = 6; // par lampe : x y z, fondu 0..1, cible 0|1, poids de distance 0..1

// Vacillement : trois battements sans période commune, portés par un souffle lent, et de rares creux (un coup de vent). Autour de 1,
// jamais périodique à l'œil, jamais deux flammes ensemble (seed). amp = 0,14 : une flamme nue ; 0,06 : une lanterne sous verre.
export function flicker(t, seed = 0, amp = 0.14) {
  const b = 0.5 * Math.sin(t * 7.3 + seed) + 0.3 * Math.sin(t * 12.7 + seed * 2.3) + 0.2 * Math.sin(t * 23.1 + seed * 4.1);
  const g = Math.max(0, Math.sin(t * 0.83 + seed * 3.7)) ** 6;
  return 1 + amp * (b * (0.65 + 0.35 * Math.sin(t * 1.7 + seed * 1.3)) - 1.4 * g * (0.5 + 0.5 * Math.sin(t * 5.9 + seed)));
}

const _sel = new Int16Array(8), _d = new Float64Array(8);
// Quelle lampe pour quel feu. S = Float32Array(n × SLOT), gardé d'une image à l'autre ; fires = x y z par feu (fc feux) ; (fx, fz) = le héros.
// Les n feux les plus proches (à moins de FLAME.far) ont une lampe ; une lampe garde son feu tant qu'il est de ceux-là, sinon elle
// s'éteint en fondu, là où elle est, puis prend un feu qui attend. Rend le nombre de lampes allumées.
export function pickFlames(S, n, fires, fc, fx, fz, dt) {
  const F = FLAME, far2 = F.far * F.far, fade2 = F.fade * F.fade; let ns = 0, lit = 0;
  for (let j = 0; j < fc; j++) { // les n plus proches, triés (insertion : n vaut 3 à 5)
    const dx = fires[j * 3] - fx, dz = fires[j * 3 + 2] - fz, d = dx * dx + dz * dz; if (d > far2) continue;
    if (ns === n) { if (d >= _d[n - 1]) continue; } else ns++;
    let k = ns - 1;
    while (k > 0 && _d[k - 1] > d) { _d[k] = _d[k - 1]; _sel[k] = _sel[k - 1]; k--; }
    _d[k] = d; _sel[k] = j;
  }
  let taken = 0;
  for (let i = 0; i < n; i++) { // qui garde son feu
    const o = i * SLOT; S[o + 4] = 0; if (S[o + 3] <= 0) continue;
    for (let k = 0; k < ns; k++) {
      if (taken & (1 << k)) continue; const j = _sel[k] * 3, dx = fires[j] - S[o], dy = fires[j + 1] - S[o + 1], dz = fires[j + 2] - S[o + 2];
      if (dx * dx + dy * dy + dz * dz < F.keep * F.keep) { taken |= 1 << k; S[o] = fires[j]; S[o + 1] = fires[j + 1]; S[o + 2] = fires[j + 2]; S[o + 4] = 1; S[o + 5] = 1 - smooth(fade2, far2, _d[k]); break; }
    }
  }
  for (let k = 0; k < ns; k++) { // les feux qui attendent prennent une lampe éteinte
    if (taken & (1 << k)) continue;
    for (let i = 0; i < n; i++) { const o = i * SLOT; if (S[o + 3] > 0 || S[o + 4]) continue; const j = _sel[k] * 3; S[o] = fires[j]; S[o + 1] = fires[j + 1]; S[o + 2] = fires[j + 2]; S[o + 4] = 1; S[o + 5] = 1 - smooth(fade2, far2, _d[k]); break; }
  }
  for (let i = 0; i < n; i++) { const o = i * SLOT; S[o + 3] = S[o + 4] ? Math.min(1, Math.max(S[o + 3], 1e-4) + dt * F.up) : Math.max(0, S[o + 3] - dt * F.down); if (S[o + 3] > 0) lit++; }
  return lit;
}
const _gd = new Float64Array(10), _gi = new Int16Array(10);
// Lumière légère : TOUT ce qui éclaire fait de la lumière, même sans lampe du moteur (3 à 5 pour tout un bourg). out = Float32Array(max × 4)
// [x y z force] des max sources les plus proches : les lueurs calmes (lanternes, chandeliers : glows = x y z force, × dusk, éteintes le jour)
// et les feux, pour la part que leur lampe ne donne pas (1 - fondu² : le relais d'une lampe à l'autre ne se voit pas). Une source baisse
// avant de sortir du lot (la suivante en distance, ou FLAME.far) : rien ne s'allume ni ne s'éteint d'un coup. Rend leur nombre.
export function pickGlows(out, max, glows, gc, fires, fc, S, n, fx, fz, dusk = 1) {
  const far2 = FLAME.far * FLAME.far, keep2 = FLAME.keep * FLAME.keep; let c = 0; _gn = 0;
  if (dusk > 0.01) for (let j = 0; j < gc; j++) { const w = glows[j * 4 + 3]; gput(glows[j * 4] - fx, glows[j * 4 + 2] - fz, j, w * dusk, max, far2, w < FLAME.win.weak ? FLAME.win.yield : 1); }
  for (let j = 0; j < fc; j++) { // un feu : ce que sa lampe ne donne pas (elle monte, elle baisse, ou il n'en a pas)
    let f = 1; for (let i = 0; i < n; i++) { const o = i * SLOT, dx = S[o] - fires[j * 3], dy = S[o + 1] - fires[j * 3 + 1], dz = S[o + 2] - fires[j * 3 + 2]; if (S[o + 3] > 0 && dx * dx + dy * dy + dz * dz < keep2) { f = 1 - S[o + 3] * S[o + 3]; break; } }
    if (f > 0.004) gput(fires[j * 3] - fx, fires[j * 3 + 2] - fz, 256 + j, f, max, far2);
  }
  const edge = _gn > max ? _gd[max] : far2;
  for (let k = 0; k < _gn && k < max; k++) {
    const id = _gi[k], fire = id >= 256, j = fire ? (id - 256) * 3 : id * 4, A = fire ? fires : glows, f = _gf[k] * (1 - smooth(edge * 0.5, edge, _gd[k])); if (f < 0.004) continue;
    out[c * 4] = A[j]; out[c * 4 + 1] = A[j + 1]; out[c * 4 + 2] = A[j + 2]; out[c * 4 + 3] = f; c++;
  }
  return c;
}
let _gn = 0; const _gf = new Float64Array(10);
function gput(dx, dz, id, f, max, far2, w = 1) { // garde les max + 1 plus proches, triées (la dernière donne le bord du lot)
  const d = (dx * dx + dz * dz) * w; if (d > far2) return; if (_gn > max) { if (d >= _gd[max]) return; } else _gn++;
  let k = _gn - 1; while (k > 0 && _gd[k - 1] > d) { _gd[k] = _gd[k - 1]; _gi[k] = _gi[k - 1]; _gf[k] = _gf[k - 1]; k--; } _gd[k] = d; _gi[k] = id; _gf[k] = f;
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// Une façade veille ou non : le même tirage que le shader des vitres (gfx_decor_tex.glow), au bit près : rien que des entiers, pas de sinus
// (un sinus ne se refait pas hors de la carte graphique). ox, oz : pied de la pièce qui porte la vitre ; nx, nz : normale monde de la façade.
// Rend d_h dans ]0, 1[ : veille si d_h >= FLAME.win.lit (6 façades sur 10), et d_h donne aussi sa teinte et sa force à la vitre.
const imod = (x, y) => ((x % y) + y) % y;
pickGlows.facade = (ox, oz, nx, nz) => { const k = imod(Math.floor(Math.fround(ox) * 2) * 37 + Math.floor(Math.fround(oz) * 2) * 61 + Math.floor(nx * 1.4 + 0.5) * 17 + Math.floor(nz * 1.4 + 0.5) * 29, 101); return (imod(k * k * 11 + k * 29 + 3, 97) + 0.5) / 97; };
pickGlows.facade.glsl = 'float d_m = floor(mod(dot(floor(vDo * 2.), vec2(37., 61.)) + dot(floor(vWN.xz * 1.4 + .5), vec2(17., 29.)) + .5, 101.)), d_h = (floor(mod(d_m * d_m * 11. + d_m * 29. + 3.5, 97.)) + .5) / 97.;';
