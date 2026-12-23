// www/src/gfx_rest.js — Reprise : de quel côté regarder les dormeurs pour que rien, ni buisson ni mur, ne les cache. Dans la nature, vu
// du côté habituel et de si près, un dormeur sur deux disparaissait derrière un buisson ou un jeune arbre (il n'en restait que la
// silhouette). On lance quelques rayons de son corps vers la caméra, dans le vrai décor (climb_grip.eachSolid, feuillages compris) :
// d'abord en tournant autour de lui, puis en montant ; le premier côté tout à fait dégagé est le bon, sinon le moins caché.
//   restView(ctx, at, yaw, o)   au chargement, une fois ; at = case du héros, yaw = cap d'où l'on part, o = { pitch, room, pals } (pals :
//                               cases des siens) -> { yaw, pitch, seen (0 à 1 : part visible du héros), n (côtés essayés) } ou null.
import * as THREE from '../vendor/three.module.min.js';
import { eachSolid } from './climb_grip.js';
import { groundSmooth } from './loco.js';

export const SWAY = 0.07; // rad : la vue respire autour du cap choisi (intro.js) ; il doit rester dégagé d'un bout à l'autre
const CELL = 2, TURNS = 24, RISE = [0, 0.25, 0.5], REACH = 8, LOW = 0.3; // caps essayés ; inclinaisons en plus (rad) ; m autour de lui où un obstacle compte ; m : le corps est couché
const BODY = [[0, 0], [0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]];
const RC = new THREE.Raycaster(), BOX = new THREE.Box3(), MAT = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), PROXY = new THREE.Mesh(undefined, MAT), a = new THREE.Vector3(), b = new THREE.Vector3(), hits = [];
const hides = (m) => { m = Array.isArray(m) ? m[0] : m; return !!m && m.visible !== false && !(m.transparent && m.opacity < 0.5); }; // une feuille découpée cache aussi

function around(ctx, x, y, z) { // ce qui se dresse autour de lui : [géométrie, matrice]
  const L = []; BOX.min.set(x - REACH, y, z - REACH); BOX.max.set(x + REACH, y + REACH, z + REACH);
  eachSolid(ctx, BOX, (g, M) => { L.push([g, M.clone()]); }, true, hides); return L;
}
function clear(L, d) { // rien entre a (le corps) et b (la caméra)
  RC.ray.direction.subVectors(b, a).normalize(); RC.ray.origin.copy(a); RC.near = 0.2; RC.far = d;
  for (const [g, M] of L) { PROXY.geometry = g; PROXY.matrixWorld = M; hits.length = 0; PROXY.raycast(RC, hits); if (hits.length) return false; }
  return true;
}

export function restView(ctx, at, yaw, o = {}) {
  if (!ctx || !ctx.scene || !ctx.hmap) return null;
  const x = at[0] * CELL, z = at[1] * CELL, y = groundSmooth(ctx.hmap, x, z), d = ctx.camDist || 14, room = o.room || 0, L = around(ctx, x, y + 0.05, z), pals = (o.pals || []).map((p) => [p[0] * CELL, p[1] * CELL]).filter((p) => Math.hypot(p[0] - x, p[1] - z) < REACH);
  const need = 3 * BODY.length, eye = (q, el) => { const h = Math.cos(el) * d; b.set(x + Math.cos(q) * room + Math.sin(q) * h, y + Math.sin(el) * d, z - Math.sin(q) * room + Math.cos(q) * h); }; // la vue le tient à room m du centre (intro.frameAt)
  let best = null, bs = -1, n = 0;
  for (const up of RISE) for (let k = 0; k < TURNS; k++) {
    const q = yaw + ((k + 1) >> 1) * (k & 1 ? 1 : -1) * 2 * Math.PI / TURNS, el = (o.pitch || 0.5) + up; let hero = 0, sc = 0; n++;
    for (const w of [-SWAY, SWAY, 0]) { eye(q + w, el); for (const [dx, dz] of BODY) { a.set(x + dx, y + LOW, z + dz); if (clear(L, d)) hero++; } }
    sc = hero * 2; if (hero === need) for (const p of pals) { a.set(p[0], y + LOW, p[1]); if (clear(L, d)) sc++; }
    if (sc > bs) { bs = sc; best = { yaw: q, pitch: el, seen: hero / need }; if (sc === need * 2 + pals.length) return { ...best, n }; }
  }
  return best && { ...best, n };
}
