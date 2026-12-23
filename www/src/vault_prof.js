// www/src/vault_prof.js — Le vrai relief de l'obstacle, relevé une fois sur ses triangles (rendu seul). La simulation connaît une barrière d'1,1 m ;
// à l'écran ses poteaux montent à 1,25 m et sa lisse à 0,95 m. On étale ici les pièces pleines du décor (climb_grip.eachSolid) dans une grille
// posée le long de la route du corps : hauteur du dessus à chaque pas de 8 cm. De là viennent le bord de devant, celui de derrière, le passage le
// plus bas (entre deux poteaux), la place exacte des mains, et la hauteur que les pieds doivent garder.
import * as THREE from '../vendor/three.module.min.js';
import { eachSolid, trisOf } from './climb_grip.js';

export const PROF = Object.freeze({ step: 0.08, front: 0.9, back: 0.9, side: 1.05, low: 0.3, body: 0.2, over: 0.7, tris: 5000 }); // m : pas, marges devant, derrière, de côté ; ce qui compte comme un obstacle ; demi-largeur du corps ; au-dessus du haut supposé
const BOX = new THREE.Box3(), PT = new THREE.Vector3();

// Relevé autour de la route : O point du bord de devant (monde), (ux, uz) sens de la marche, d épaisseur, H hauteur supposées, y0 le sol. { h grille, … }
export function vaultProf(ctx, O, ux, uz, d, H, y0) {
  const st = PROF.step, ns = Math.ceil((PROF.front + d + PROF.back) / st) + 1, nc = Math.ceil((PROF.side * 2) / st) + 1, h = new Float32Array(ns * nc), nx = -uz, nz = ux; let n = 0;
  BOX.makeEmpty(); for (const s of [-PROF.front, d + PROF.back]) for (const c of [-PROF.side, PROF.side]) BOX.expandByPoint(PT.set(O.x + ux * s + nx * c, y0 + 0.12, O.z + uz * s + nz * c)); BOX.max.y = y0 + H + PROF.over;
  const put = (x, y, z) => { const dx = x - O.x, dz = z - O.z, i = Math.round((dx * ux + dz * uz + PROF.front) / st), j = Math.round((dx * nx + dz * nz + PROF.side) / st), v = y - y0; if (i >= 0 && j >= 0 && i < ns && j < nc && v < H + PROF.over && v > h[i * nc + j]) h[i * nc + j] = v; };
  eachSolid(ctx, BOX, (g, M) => trisOf(g, M, BOX, (a, b, c) => { // chaque triangle semé de points, assez serrés pour ne pas manquer une case
    const e1 = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), e2 = Math.hypot(c.x - a.x, c.y - a.y, c.z - a.z), p = Math.min(60, Math.ceil(e1 / st) + 1), q = Math.min(60, Math.ceil(e2 / st) + 1);
    for (let i = 0; i <= p; i++) for (let j = 0; j <= q; j++) { const s = i / p, t = j / q; if (s + t > 1.0001) continue; put(a.x + (b.x - a.x) * s + (c.x - a.x) * t, a.y + (b.y - a.y) * s + (c.y - a.y) * t, a.z + (b.z - a.z) * s + (c.z - a.z) * t); }
    return ++n < PROF.tris;
  }) !== -2, false);
  return { h, ns, nc, n };
}

// Hauteur du dessus autour de (s, c), sur r mètres à la ronde.
export function profTop(P, s, c, r = 0.06) {
  const st = PROF.step, a = Math.max(0, Math.round((s - r + PROF.front) / st)), b = Math.min(P.ns - 1, Math.round((s + r + PROF.front) / st)), e = Math.max(0, Math.round((c - r + PROF.side) / st)), f = Math.min(P.nc - 1, Math.round((c + r + PROF.side) / st)); let m = 0;
  for (let i = a; i <= b; i++) for (let j = e; j <= f; j++) m = Math.max(m, P.h[i * P.nc + j]); return m;
}

// Le passage : décalage de côté c (m), bord de devant a, épaisseur d, hauteur H sous le corps ; null : rien de solide sur la route.
export function profLane(P, want = 0) {
  let best = null, bv = 1e9; const st = PROF.step;
  for (const c of [0, 0.16, -0.16, 0.32, -0.32, 0.48, -0.48]) { let m = 0; for (let i = 0; i < P.ns; i++) m = Math.max(m, profTop(P, i * st - PROF.front, want + c, PROF.body)); const v = m + Math.abs(c) * 0.35; if (v < bv - 1e-3) { bv = v; best = { c: want + c, H: m }; } }
  if (!best || best.H < PROF.low) return null;
  let a = -1, b = -1; for (let i = 0; i < P.ns; i++) if (profTop(P, i * st - PROF.front, best.c, PROF.body) >= PROF.low) { if (a < 0) a = i; b = i; }
  best.a = (a + 0.5) * st - PROF.front; best.d = Math.max(0.06, (b - a - 1) * st); return best;
}

// Le dessus de l'obstacle sous (s, c) pour qui le franchit (V : vault_fx.js) : le vrai relief, sinon une boîte ; mètres au-dessus de son pied.
export function profOver(V, s, c, r) { return V.G ? profTop(V.G, s + V.off, c, r) - (V.G.dy || 0) : s >= -r && s <= V.d + r ? V.H : 0; }
