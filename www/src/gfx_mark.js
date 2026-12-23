// www/src/gfx_mark.js — Le marqueur au sol de ce que vise le bouton du contexte : un filet lumineux qui entoure l'emprise du modèle (mark_at.js),
// posé sur la pente point par point, avec une lueur autour. Il s'ouvre d'un coup sur la nouvelle cible, sans glisser depuis l'ancienne ;
// un être qui marche le garde sous ses pieds. Deux maillages, aucun autre dessin.
import * as THREE from '../vendor/three.module.min.js';
import { groundSmooth } from './loco.js';
import { markAt } from './mark_at.js';

const N = 6, PTS = 4 * (N + 4), LIFT = 0.06, STEP = 0.45, A = [], B = []; // points du contour ; hauteur au-dessus du sol ; écart de sol au-delà duquel il reste à plat (pont, rempart, plancher)
const LINE = [0.1, 0.19], GLOW = [0.19, 0.55]; // filet et lueur : de ce bord à celui-là, en mètres autour du modèle

function band(ctx, op, fade) { // une bande fermée ; fade : elle s'éteint vers le dehors (mélange additif : noir = rien)
  const g = new THREE.BufferGeometry(), ix = [], c = new Float32Array(PTS * 6);
  for (let i = 0; i < PTS; i++) { const j = (i + 1) % PTS; ix.push(i * 2, j * 2, i * 2 + 1, i * 2 + 1, j * 2, j * 2 + 1); c.fill(1, i * 6, i * 6 + 3); c.fill(fade ? 0 : 1, i * 6 + 3, i * 6 + 6); }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PTS * 6), 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setIndex(ix);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xf0c060, vertexColors: true, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  m.frustumCulled = false; m.renderOrder = 6; m.visible = false; m.layers.set(5); ctx.scene.add(m); return m;
}
export function createMark(ctx) { return { ring: band(ctx, 0.8, false), halo: band(ctx, 0.3, true), key: '', k: 0, sig: '' }; }

function lay(m, M, y, hm, [r0, r1]) { // pose la bande autour de M, chaque point à la hauteur du sol qu'il couvre
  const p = m.geometry.attributes.position, a = markAt.path(M, r0, N, A), b = markAt.path(M, r1, N, B); let k = 0;
  const put = (x, z) => { const g = hm && !M.flat ? groundSmooth(hm, M.x + x, M.z + z) : NaN, d = Number.isFinite(g) ? g - y : 0; p.array[k++] = x; p.array[k++] = (Math.abs(d) > STEP ? 0 : d) + LIFT; p.array[k++] = z; };
  for (let i = 0; i < PTS; i++) { put(a[i * 2], a[i * 2 + 1]); put(b[i * 2], b[i * 2 + 1]); }
  p.needsUpdate = true; m.position.set(M.x, y, M.z);
}
// Par image. on : une cible ; key : laquelle ; M : son emprise ; y : le sol sous elle ; t : l'horloge du battement.
export function stepMark(ctx, K, on, key, M, y, col, dt, t) {
  K.ring.visible = K.halo.visible = on; if (!on) { K.key = ''; return; }
  if (key !== K.key) { K.key = key; K.k = 0; K.sig = ''; } // nouvelle cible : il s'ouvre là, il ne traverse pas la place
  K.k = Math.min(1, K.k + dt / 0.18);
  const sig = `${M.x.toFixed(2)} ${M.z.toFixed(2)} ${y.toFixed(2)} ${M.hx.toFixed(2)} ${M.hz.toFixed(2)} ${M.rot.toFixed(2)}`;
  if (sig !== K.sig) { K.sig = sig; lay(K.ring, M, y, ctx.hmap, LINE); lay(K.halo, M, y, ctx.hmap, GLOW); }
  const e = 1 - (1 - K.k) * (1 - K.k), beat = Math.sin(t * 5), r = Math.max(M.hx, M.hz) + 0.2, sc = 1 + (1 - e) * 0.3 / r + beat * 0.02 / r; // il se resserre sur la chose, puis respire de 2 cm
  for (const m of [K.ring, K.halo]) { m.scale.set(sc, 1, sc); m.material.color.setHex(col); }
  K.ring.material.opacity = 0.8 * e; K.halo.material.opacity = (0.3 + beat * 0.08) * e;
}
