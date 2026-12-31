// www/src/pass_by.js — Se croiser comme des gens, pas comme des pions (CORE pur, 0 aléa/alloc). body_sep.js écarte les corps ; ici, ce que
// cet écart veut dire pour celui qui le vit, image par image, autour du héros :
//   - il a vu venir l'autre : ses épaules tournent pour passer de profil, l'épaule du côté de l'autre en retrait (u.pbS.q, rad, suivi par
//     un ressort critique ; posé sur les reins et la poitrine par anim_touch.js). Deux gens arrêtés côte à côte ne bougent pas ;
//   - leurs épaules se touchent en se croisant : un contact, une fois par croisement (le buste encaisse, l'étoffe frotte : pass_fx.js) ;
//   - celui qui marche bute sur quelqu'un qui ne bouge pas : il tend la main vers son épaule avant de le toucher, et l'écarte.
// Rien n'est lu par la simulation : la gêne, les mots et les bourrades restent à jostle.js (cases), ceci est le corps qu'on voit.
//   stepPassBy(meshes, n, dt, caps, out) → nombre de contacts ; out reçoit [a, b, côté de b vu de a, côté de a vu de b, force 0..1,
//   genre] par paquets de PASS.rec : genre 0 = épaules qui se touchent, 1 = a tend la main vers l'épaule de b (b est arrêté devant lui).
//   Côté : +1 à gauche (la main 'L'), -1 à droite. caps : les capsules de body_sep.js (stepBodySep.caps), dans le même ordre.
import { axisGap } from './body_col.js';

// see : écart (m) où les épaules commencent à tourner ; turn : rotation au plus (rad) ; w : raideur du ressort (1/s) ; touch : écart d'un
// contact ; rest : secondes entre deux contacts d'un même corps ; vmin : vitesse d'un corps qui marche ; hand : écart où la main part ;
// slow : en dessous, l'autre est « arrêté » ; cone : il est devant (part de l'écart portée par l'axe de marche) ; look : secondes vues d'avance ; bent : écart (m) qui dit qu'il a dû se ranger.
export const PASS = Object.freeze({ see: 0.6, turn: 0.55, w: 9, touch: 0.08, rest: 1.4, vmin: 0.35, hand: 0.42, slow: 0.3, cone: 0.55, look: 0.4, bent: 0.1, rec: 6 });
const G = [0, 0, 0], clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const STILL = /^(sit|sleep|lie|prone|die|down|ko|kneel|swim|ride|mount|climb|fly|carry_wounded|carried|rise|faint)/;
const out0 = [], bent = (u) => !!u.sepS && Math.abs(u.sepS.qx) + Math.abs(u.sepS.qz) > PASS.bent;

// Le côté où se tient l'autre (dx, dz : vers lui) pour un corps tourné selon (sin, cos) ; droit devant : chacun serre à sa droite, l'autre passe à gauche.
const sideOf = (c, dx, dz) => { const sd = dx * c.cos - dz * c.sin; return sd < -0.05 ? -1 : 1; };

export function stepPassBy(meshes, n, dt, caps, out = out0) {
  if (!(dt > 0) || n < 1 || !caps) return 0; const T = Math.min(dt, 0.05), w = PASS.w; let hits = 0;
  for (let i = 0; i < n; i++) { const u = meshes[i].userData, o = u.pbS || (u.pbS = { q: 0, v: 0, g: 0, t: 9, h: 9, by: -1 }); o.g = 0; o.k = 0; o.t += T; o.h += T; }
  for (let i = 0; i < n; i++) {
    const A = meshes[i], ua = A.userData, ca = caps[i], oa = ua.pbS, la = ua.beast || STILL.test(ua.anim || '');
    for (let j = i + 1; j < n; j++) {
      const B = meshes[j], ub = B.userData, cb = caps[j], dx = B.position.x - A.position.x, dz = B.position.z - A.position.z, far = ca.r + cb.r + PASS.see + ca.hf + cb.hf + ca.hb + cb.hb;
      if (Math.abs(dx) > far || Math.abs(dz) > far || (ca.v < PASS.vmin && cb.v < PASS.vmin)) continue;
      if (Math.abs((A.position.y || 0) - (B.position.y || 0)) > 0.8) continue; // l'un sur le perron, l'autre en bas
      const ob = ub.pbS, lb = ub.beast || STILL.test(ub.anim || ''), d = Math.hypot(dx, dz) || 1, rvx = cb.sin * cb.v - ca.sin * ca.v, rvz = cb.cos * cb.v - ca.cos * ca.v, rel = Math.hypot(rvx, rvz); let gap, soon;
      if (ua.beast || ub.beast) { axisGap(A.position.x, A.position.z, ca, B.position.x, B.position.z, cb, G); gap = soon = G[2] - ca.r - cb.r; } // une bête est longue : sa capsule
      else { gap = d - ca.r - cb.r; soon = Math.min(gap, Math.hypot(dx + rvx * PASS.look, dz + rvz * PASS.look) - ca.r - cb.r); } // soon : l'écart dans un instant, il le voit venir
      if (soon >= PASS.see) continue; const close = clamp(1 - soon / PASS.see, 0, 1);
      const fa = (dx * ca.sin + dz * ca.cos) / d, fb = -(dx * cb.sin + dz * cb.cos) / d, sa = sideOf(ca, dx, dz), sb = sideOf(cb, -dx, -dz); // fa : part de b devant a
      const ka = close * clamp(1 + (fa + 0.25) / 0.35, 0, 1), kb = close * clamp(1 + (fb + 0.25) / 0.35, 0, 1); // l'autre est passé derrière : les épaules reviennent
      if (!la && ka > oa.k) { oa.k = ka; oa.g = sa * PASS.turn * ka * (ca.m ? 1 : 0.5); oa.by = j; }
      if (!lb && kb > ob.k) { ob.k = kb; ob.g = sb * PASS.turn * kb * (cb.m ? 1 : 0.5); ob.by = i; }
      if (la || lb) continue; // une bête, un dormeur : on les contourne, on ne s'y frotte pas
      const f = clamp(rel / 2.8, 0.15, 1);
      const pa = ca.v >= PASS.vmin && cb.v < PASS.slow && fa > PASS.cone && bent(ua), pb = cb.v >= PASS.vmin && ca.v < PASS.slow && fb > PASS.cone && bent(ub); // qui bute sur qui : il a dû s'écarter pour passer
      if (gap < PASS.hand && (pa || pb) && (pa ? oa : ob).h > PASS.rest) { (pa ? oa : ob).h = 0; if (pa) out.push(i, j, sa, sb, f, 1); else out.push(j, i, sb, sa, f, 1); }
      if (gap < PASS.touch && rel > PASS.vmin && oa.t > PASS.rest && ob.t > PASS.rest) { oa.t = ob.t = 0; out.push(i, j, sa, sb, f, 0); hits++; }
    }
  }
  for (let i = 0; i < n; i++) { const o = meshes[i].userData.pbS; o.v += (w * w * (o.g - o.q) - 2 * w * o.v) * T; o.q += o.v * T; if (Math.abs(o.q) < 1e-4 && !o.g) o.q = o.v = 0; }
  return hits;
}
