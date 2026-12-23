// www/src/vault.js — Franchir sans s'arrêter (pur, headless) : la même loi pour le héros et pour tous les autres. Devant ce qui barre la
// route (vault_site.js), le corps choisit son geste d'après la hauteur, l'épaisseur, son élan et son état : poser le pied dessus, sauter la
// haie, passer d'une main (saut de barrière), des deux mains jambes entre les bras, glisser sur la hanche, enjamber au pas, se hisser et
// basculer, ou s'asseoir à cheval quand on est vieux, blessé, chargé. L'être est aussitôt sur la case d'en face (comme à chaque pas) et reste
// occupé le temps du geste (s.up.vt) ; l'événement « vault » dit tout à l'image (vault_fx.js). Rien n'est sauvegardé.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { BODY as LAW, loadOf } from './body.js';
import { up, aloft, climbLevel, breathOf, breathNow, trainClimb } from './climb.js';
import { crossAt, CROSS } from './vault_site.js';
import { toteOf } from './tote.js';

const FL = MATH_CAPS.FLAGS, N = {}, r1 = (v) => Math.round(v * 10) / 10;
// Par geste : [part de la vitesse gardée au-dessus, secondes de plus qu'en terrain libre, mains posées, souffle dépensé (m de paroi facile)]
export const VAULTS = Object.freeze({ step: [1, 0, 0, 0.1], hurdle: [0.97, 0, 0, 0.5], speed: [0.92, 0.05, 1, 0.7], kong: [0.9, 0.05, 2, 1], slide: [0.88, 0.1, 1, 0.6],
  safety: [0.75, 0.35, 1, 0.5], over: [0.6, 1.1, 2, 1.8], strad: [0.45, 1.5, 2, 1] });
export const VLT = Object.freeze({ run: 4, walk: 1.8, step: 0.6, hurdle: 0.85, deep: 0.75, flat: 0.5, roll: 1.9, soft: 1.3, old: 56, load: 0.75, tired: 215, detour: 5, hurry: 1 }); // m/s, m, âge, charge, fatigue, cases de détour

// L'état du corps qui compte ici : { lvl grimpe, arms, legs (0 à 2), load, kid, old, tired, drunk, weak }.
export function vaultBody(s, i, n = getNpc(s, i, N)) {
  const e = s.ext[i], bad = (n.injuryFlags | 0) | ((e && e.bone) | 0), ok = (k) => ((bad >> k) & 1 ? 0 : 1), L = loadOf(n), st = n.ageLife & 7;
  const b = { lvl: climbLevel(s, i, n), arms: ok(0) + ok(1), legs: ok(2) + ok(3), load: L.lvl >= 2 ? 2 : L.ratio, kid: st < 3 ? 1 : 0, old: e && e.age >= VLT.old ? 1 : 0, tired: n.fatigue > VLT.tired ? 1 : 0, drunk: n.intox > LAW.drunk ? 1 : 0, weak: 0 };
  b.weak = b.old || b.arms < 2 || b.legs < 2 || b.load > VLT.load || b.tired || b.drunk ? 1 : 0; return b;
}

// Le geste pour l'obstacle o (vault_site.crossAt), ce corps b, au pas ou en courant (run), sans bruit (quiet). roll : un tirage (0-99) pour varier. null : pas pour lui.
export function vaultPick(o, b, run, quiet = false, roll = 0) {
  if (o.h <= VLT.step) return o.d > 1.4 && !run ? null : { m: 'step', land: 'run' };
  if (!b.legs || !b.arms || b.load >= 2) return null;
  if (o.h > CROSS.waist) return b.weak || b.kid || o.d > 1.2 ? null : { m: 'over', land: o.fall >= VLT.roll && run && b.lvl >= 12 ? 'roll' : 'soft' };
  if (b.weak || (b.kid && o.h > 0.95)) return { m: 'strad', land: b.drunk ? 'stum' : 'soft' };
  const end = !run ? 'soft' : o.fall >= VLT.roll ? (b.lvl >= 12 ? 'roll' : 'stum') : 'run';
  if (!run || quiet) return o.d > 1.5 ? null : { m: 'safety', land: o.fall >= VLT.soft ? 'soft' : 'run' };
  if (o.slick && o.d >= VLT.flat && o.w >= 1 && (o.d > 1.2 || roll < 45)) return { m: 'slide', land: end };
  if (o.d >= VLT.deep) return { m: b.kid || (b.lvl < 6 && o.h > 1.1) ? 'safety' : 'kong', land: end };
  if (o.h <= VLT.hurdle && roll < 70) return { m: 'hurdle', land: end };
  return { m: b.lvl >= 25 && roll < 30 && !b.kid ? 'kong' : 'speed', land: end };
}

// i est-il encore au-dessus d'un obstacle ?
export function vaulting(s, i) { const V = s.up && s.up.vt, t = V ? V[i] : 0; if (!t) return false; if (t <= s.tick) { delete V[i]; return false; } return true; }

// Ce que ferait i en allant vers (ax, ay) : la fiche de l'obstacle, plus { mv: geste, land, T secondes, quiet, cost }. null : rien à franchir, ou pas en état.
export function vaultPlan(s, i, ax, ay, run, n = getNpc(s, i, N)) {
  const f = n.bitFlags; if (!(f & FL.ALIVE) || f & (FL.BEAST | FL.COMBAT | FL.ASLEEP | FL.PRISON) || !(n.ageLife & 7) || n.posture % 3 === 2 || aloft(s, i) || vaulting(s, i)) return null;
  if (toteOf(s, i)) return null; // les bras chargés : on contourne
  const o = crossAt(s, i, n.gridX, n.gridY, ax, ay); if (!o) return null;
  const b = vaultBody(s, i, n), quiet = n.posture % 3 === 1, q = vaultPick(o, b, run && !quiet, quiet, (hash2D(i * 31 + s.tick, o.x * 7 + o.y, 0x7A17) >>> 0) % 100); if (!q) return null;
  const M = VAULTS[q.m], cost = r1(M[3] * (0.6 + o.h * 0.5)); if (o.h > VLT.step && (!breathOf(s, i, n) || breathNow(s, i).st < cost)) return null; // plus de souffle, ou des bras qui ne portent pas
  const v = run && !quiet ? VLT.run : quiet ? 1.2 : VLT.walk;
  return Object.assign(o, { mv: q.m, land: q.land, run: run && !quiet ? 1 : 0, quiet: quiet ? 1 : 0, cost, T: r1(o.len / v + M[1] * (quiet ? 1.5 : 1)) });
}

// Il s'y lance : aussitôt sur la case d'en face, occupé le temps du geste. Retourne la fiche.
export function vaultGo(s, i, p) {
  const U = up(s), max = breathOf(s, i), st = breathNow(s, i).st;
  setNpc(s, i, { gridX: p.tx, gridY: p.ty }); (U.vt || (U.vt = {}))[i] = s.tick + Math.max(4, Math.round(p.T * 10) - (p.run ? 5 : 8)); // le dernier pas compte dans sa cadence
  if (p.h > VLT.step) { if (max > 0) U.wind[i] = [Math.max(0, r1(st - p.cost)), s.tick]; trainClimb(s, i, p.h); }
  const e = { t: 'vault', idx: i, from: [p.x0, p.y0], to: [p.tx, p.ty], x: p.x, y: p.y, m: p.mv, k: p.k, md: p.m, h: p.h, d: p.d, a: p.a, b: p.b, side: p.side || 0, fall: p.fall, land: p.land, run: p.run, quiet: p.quiet, T: p.T, tick: s.tick };
  s.events.push(e); const q = U.vq || (U.vq = []); q.push(e); if (q.length > 24) q.shift(); return p; // vq : pour l'image (vault_fx.js), jamais plus de 24
}

// Un pas d'un habitant vers (dx, dy) est barré : par-dessus, si c'est sensé. extra : cases de détour qu'il économise (99 : pas de chemin). true : il est passé.
export function vaultOn(s, i, n, dx, dy, run, extra = 99) {
  if (i === s.playerIdx || extra <= (run ? VLT.hurry : VLT.detour)) return false;
  const p = vaultPlan(s, i, dx, dy, run, n); if (!p || (!run && p.mv === 'over' && extra < 12)) return false; // au calme on ne se hisse pas par-dessus un mur pour gagner dix pas
  return !!vaultGo(s, i, p);
}
