// www/src/gfx_pace.js — Ce qui freine l'image, et le bon levier (iPhone). Avant, toute lenteur faisait baisser la netteté puis la qualité, même quand
// la carte graphique n'y était pour rien : l'image finissait floue (503 points de large sur iPhone 13 mini) sans une image de plus. Trois causes, trois réponses :
// 1) écran bridé à 30 images (économie d'énergie d'iOS, activée en cours de partie) : la cible devient 30, la netteté et la qualité d'origine reviennent ;
// 2) processeur (calculs du jeu, ordres de dessin) : la netteté ne bouge pas, elle n'y changerait rien ; ctx.lean allège (ombres un peu moins souvent,
//    gestes fins jusqu'à 10 m au lieu de 15 : gfx_lighting et render3d), puis la qualité baisse d'un cran en gardant la netteté (render3d.setQualityTier) ;
// 3) carte graphique : la netteté baisse (gfx_perf.adapt) ; si elle touche le plancher sans rien gagner, elle est rendue et l'on passe au cas 2.
// Si, tout allégé, l'appareil reste sous 42 images : 30 images régulières (ctx.pace, main.frame) plutôt qu'un pas qui boite entre 16 et 33 ms.
export const PACE = Object.freeze({ load: 0.72, own: 14, share: 0.5, climb: 2, capS: 3, capMs: 22, freeN: 2, leanS: 1, gain: 1.06, flatS: 1.5, slow: 42, slowS: 6, backMs: 11, back: 20, probe: 20, most: 160, upLoad: 0.5, up: 45, upMost: 720 });

export function paceState() { return { wk: 0, wn: 0, last: 0, miss: 0, own: 0, upS: 0, T: 0, n: 0, slow: 0, fast: 0, ms: 0, load: 0, capT: 0, free: 0, cpuT: 0, f0: 0, s0: 1, lowT: 0, flat: false, okT: 0, probe: PACE.probe, slowT: 0, backT: 0, back: PACE.back, upT: 0, up: PACE.up, tier0: -1, why: '' }; }
export function countPace(q, dt, k = 1) { q.T += dt; q.n++; if (dt > (k < 1 ? 0.037 : 0.02)) { q.miss++; if (q.last * k > PACE.own) q.own++; } // image en retard : le calcul de la précédente suffisait-il à la mettre en retard ?
  if (dt < 0.027) q.fast++; else if (dt < 0.037) q.slow++; } // une image de plus : vite, ou au pas d'un écran à 30

// Une décision par demi-seconde. p : la mesure (gfx_perf), fps : débit de cette demi-seconde, low / up : seuils (sur 60), min : plancher de netteté,
// set(k) : pose la netteté ; tier(t) : pose la qualité. Rend vrai quand la netteté n'est pas le bon levier : gfx_perf ne la touche pas.
export function judgePace(ctx, p, fps, sec, low, up, min, set, tier) {
  const q = p.pc, n = q.n, T = q.T, wk = q.wk, wn = q.wn, slow = q.slow, fast = q.fast, mine = q.miss > 0 && q.own >= q.miss * PACE.share; q.miss = q.own = q.wk = q.wn = q.T = q.n = q.slow = q.fast = 0;
  if (!wn || !n) return false; // travail non mesuré (outils, tests) : la règle d'avant
  const ms = wk / wn; q.ms = q.ms ? q.ms + (ms - q.ms) * 0.3 : ms; q.load = ms * n / (T * 1000);
  if (ctx.pace) { // 30 images tenues exprès : on retente 60 quand le travail tient largement dans une image
    if (ms > PACE.backMs) q.backT = 0; else if ((q.backT += sec) >= q.back) { q.backT = 0; q.back = Math.min(PACE.most, q.back * 2); ctx.pace = 0; p.k = 1; q.slowT = 0; q.why = ''; }
    return q.load > PACE.load;
  }
  if (p.k < 1) { q.free = fast > n * 0.3 ? q.free + 1 : 0; if (q.free >= PACE.freeN) { p.k = 1; q.free = 0; q.why = ''; } } // l'écran repasse à 60 : la cible aussi
  else if (n > 8 && slow >= n * 0.9 && !fast && ms < PACE.capMs) {
    if ((q.capT += sec) >= PACE.capS) { p.k = 0.5; q.capT = q.f0 = q.lowT = q.cpuT = 0; q.flat = p.cpu = false; q.why = 'cap'; set(1); if (p.downgrades && q.tier0 > ctx.tier) tier(q.tier0); return true; }
  } else q.capT = 0;
  const f = fps / p.k;
  if (f >= low) {
    q.f0 = q.lowT = q.cpuT = q.slowT = 0; if (f >= up && !p.cpu) q.why = p.k < 1 ? 'cap' : '';
    if (f < up || q.load > PACE.load * 0.75) q.okT = 0; else if ((q.okT += sec) >= q.probe) { q.okT = 0; if (ctx.lean) q.probe = Math.min(PACE.most, q.probe * 2); ctx.lean = 0; q.flat = p.cpu = false; } // tout tient, avec de la marge : on rend ce qu'on avait allégé
    if (!(ctx.tier < ctx.want) || ctx.lean || p.scale < 1 || p.k < 1 || f < up || q.load > PACE.upLoad) q.upT = 0; else if ((q.upT += sec) >= q.up) { q.upT = 0; q.up = Math.min(PACE.upMost, q.up * 4); p.cpu = false; tier(ctx.tier + 1); } // qualité baissée d'elle-même : un cran de plus dès qu'il y a de la marge (un essai raté attend quatre fois plus)
    return false;
  }
  q.okT = 0;
  if (mine || q.load > PACE.load || q.flat) {
    q.why = q.flat ? 'draw' : 'cpu'; p.cpu = true; q.f0 = q.lowT = 0; if ((q.cpuT += sec) >= PACE.leanS) ctx.lean = 1; if (p.scale < 1 && (q.upS += sec) >= PACE.climb) { q.upS = 0; set(p.scale + 0.05); } // la carte graphique attend : la netteté perdue revient par petites marches
    if (!(ctx.tier > 0) && ctx.lean && f < PACE.slow) { if ((q.slowT += sec) >= PACE.slowS) { q.slowT = q.backT = 0; ctx.pace = 1; p.k = 0.5; } } else q.slowT = 0;
    return true;
  }
  q.cpuT = q.upS = 0; p.cpu = false; q.why = 'gpu';
  if (!q.f0) { q.f0 = f; q.s0 = p.scale; } else if (p.scale <= min + 0.01 && (q.lowT += sec) >= PACE.flatS) { q.lowT = 0; if (f < q.f0 * PACE.gain) { q.flat = true; set(q.s0); return true; } q.f0 = f; }
  return false;
}
