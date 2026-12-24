// www/src/wild_return.js — Une espèce sauvage ne s'éteint pas sur l'île, ni ne tombe à presque rien (pur, 0 DOM/Three ; aléa : hachage).
// Quand il ne reste que trop peu de hardes de cerfs, de compagnies de sangliers, de meutes ou d'ours (chasse, famine, hiver ; seuils
// RETURN.floor, en groupes), une petite troupe revient de loin : des hautes terres du nord pour les loups et les ours, des forêts de l'arrière-pays pour le gibier.
// Il s'établit sur un territoire libre (habitat.openDens / bestRange), hors de la vue du héros, et refait souche : rien n'apparaît par
// hasard, l'arrivée est notée au registre des causes (« come ») et la nouvelle peut courir. Les renards, lynx, chamois et goules ont
// déjà leurs arrivants (fauna_seed.faunaArrivals).
import { MATH_CAPS } from './data_world.js';
import { hash2D } from './state.js';
import { registry, note } from './causes.js';
import { openDens, bestRange, grass, densOf, HABITAT } from './habitat.js';
import { bring, inView } from './cause_acts.js';
import { wildOk } from './zone_lairs.js';

const FL = MATH_CAPS.FLAGS;
export const RETURN = Object.freeze({ every: 3, floor: Object.freeze({ stag: 8, boar: 3, wolf: 3, bear: 2 }), pair: Object.freeze({ stag: 4, boar: 3, wolf: 3, bear: 1 }),
  kind: Object.freeze({ stag: 'herd', boar: 'herd', wolf: 'pack', bear: 'bear' }), v: Object.freeze({ wolf: 0, boar: 1, bear: 2, stag: 3 }), from: Object.freeze({ wolf: 'nord', bear: 'nord', stag: 'arrière-pays', boar: 'arrière-pays' }) });

// Groupes vivants de l'espèce sp au registre (fiches k herd/pack/bear, dont l'espèce est sp).
const groupsOfSp = (I, R, sp) => [...I.G.values()].filter((g) => g.n > 0 && g.sp === sp && R[g.id] && R[g.id].k === RETURN.kind[sp]).length;

// Un territoire libre pour l'espèce : loin du héros, du bon herbage pour le gibier, du gibier à portée pour un prédateur.
function spotFor(s, I, R, sp) {
  const all = [...I.G.values()].map((g) => [g.x, g.y]), h = hash2D(sp.length, s.day, s.seed ^ 0x2e7a) >>> 0, cx = -40 + (h % 200), cy = -40 + ((h >>> 8) % 180);
  if (sp === 'wolf' || sp === 'bear') { const c = bestRange(s, I, R, sp, cx, cy, 60, sp === 'bear' ? 0 : 2); if (c && !inView(s, c.x, c.y, 8) && wildOk(s.seed, sp, c.x, c.y)) return c; }
  const packs = densOf(I, R, ['pack', 'apex']);
  return openDens(s, sp, cx, cy, HABITAT.span, all).find((c) => !inView(s, c.x, c.y, 8) && wildOk(s.seed, sp, c.x, c.y) && (sp === 'wolf' || sp === 'bear' || grass(s.seed, c.x, c.y) >= 0.4)
    && !packs.some((q) => Math.hypot(q[0] - c.x, q[1] - c.y) < HABITAT.pack * 0.6)) || null;
}

// Une fois par jour (cause_tick) : une espèce tombée sous son plancher reçoit, un jour sur RETURN.every, un couple venu de loin.
export function wildReturn(s, I, R) {
  let k = 0;
  for (const sp of ['stag', 'boar', 'wolf', 'bear']) {
    if (groupsOfSp(I, R, sp) >= RETURN.floor[sp] || (hash2D(sp.length * 17, s.day, s.seed ^ 0x7e70) >>> 0) % RETURN.every) continue;
    const c = spotFor(s, I, R, sp); if (!c) continue;
    const C = registry(s), id = C.n++, ids = [];
    R[id] = { k: RETURN.kind[sp], st: sp === 'wolf' ? 'hunt' : sp === 'bear' ? 'forage' : 'graze', d: s.day, p: [c.x, c.y] };
    for (let m = 0; m < RETURN.pair[sp]; m++) {
      const i = bring(s, c.x + (m % 2), c.y + (m >> 1), { faction: 3, bitFlags: FL.BEAST, beastVar: RETURN.v[sp], stage: 1, hunger: 90 }, { den: [c.x, c.y], home: [c.x, c.y], grp: id, lead: ids.length ? ids[0] : -1 });
      if (i >= 0) ids.push(i);
    }
    if (!ids.length) { delete R[id]; continue; }
    note(s, 'come', id, { sp, x: c.x, y: c.y, n: ids.length, from: RETURN.from[sp] }); k += ids.length;
  }
  return k;
}
