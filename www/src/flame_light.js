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
  keep: 1.5 // m : un feu qui a bougé de moins que ça entre deux images est le même (torche portée)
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
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
