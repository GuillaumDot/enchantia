// www/src/gfx_plank.js — Les planches du repaire des voleurs, vues de l'égout (Three) : une porte de fortune clouée contre le mur, à la case que donne
// guild_drain.plankOf. La nuit, quand la bande est en bas, une lueur passe entre les planches : qui longe le boyau la voit avant de les connaître.
// Appelé à chaque image par gfx_interior.stepInteriorFx ; ne fait rien au jour, ni tant que le réseau des égouts n'est pas branché.
import * as THREE from '../vendor/three.module.min.js';
import { groundSmooth } from './loco.js';
import { UNDER } from './under.js';
import { hash2D } from './state.js';
import { LINK, findPlank } from './guild_drain.js';
import { denFolk } from './guild_find.js';

const SEE = 16, D4 = [[0, -1], [-1, 0], [1, 0], [0, 1]], box = new THREE.BoxGeometry(1, 1, 1), rnd = (a, b, c) => (hash2D(a, b, c) >>> 0) / 4294967296; let WOOD = null, GLOW = null, IRON = null;
// Le mur contre lequel elles tiennent, celui du fond d'abord : [dx, dy], ou null au milieu d'une salle (une trappe à plat le remplace).
const wallOf = (s, c) => { const k = LINK.drain_map.drainKind; return k ? D4.find(([a, b]) => !k(s, c[0] + a, c[1] + b)) || null : null; };

function build(ctx, s, rm, c) {
  WOOD = WOOD || new THREE.MeshStandardMaterial({ color: 0x6b4a2c, emissive: 0x1a1008, roughness: 0.95 }); IRON = IRON || new THREE.MeshStandardMaterial({ color: 0x3a3632, roughness: 0.7 }); GLOW = GLOW || new THREE.MeshBasicMaterial({ color: 0xffa648 });
  const o = new THREE.Group(), w = wallOf(s, c), X = c[0] * 2, Z = c[1] * 2, put = (m, x, y, z, a, b, d, r = 0) => { const q = new THREE.Mesh(box, m); q.position.set(x, y, z); q.scale.set(a, b, d); q.rotation.z = r; o.add(q); return q; };
  for (let i = 0; i < 5; i++) { const j = rnd(rm.id, i, 81), h = 1.62 + j * 0.22; put(WOOD, (i - 2) * 0.245, h / 2, j * 0.03, 0.2 + j * 0.025, h, 0.05, (j - 0.5) * 0.035); } // des planches de rebut, jamais de la même longueur
  put(WOOD, 0, 0.45, 0.055, 1.2, 0.13, 0.05, 0.03); put(WOOD, 0, 1.3, 0.055, 1.2, 0.13, 0.05, -0.04); for (const y of [0.45, 1.3]) for (const x of [-0.49, 0.49]) put(IRON, x, y, 0.09, 0.035, 0.035, 0.03);
  const glow = put(GLOW, 0, 0.8, -0.045, 1.12, 1.5, 0.01), y = groundSmooth(ctx.hmap, X, Z); o.name = 'planches';
  if (w) { o.position.set(X + w[0] * 0.86, y, Z + w[1] * 0.86); o.rotation.y = Math.atan2(-w[0], -w[1]); } else { o.position.set(X, y + 0.05, Z + 0.8); o.rotation.x = -Math.PI / 2; }
  ctx.scene.add(o); return { o, glow, rm, w, x: c[0], y: c[1], min: -1 };
}
export function stepPlank(app, p) {
  const ctx = app.ctx, s = app.state; let A = app.plank || null; const low = p.gridX < UNDER.EDGE && !!LINK.drain_map && !!ctx.hmap;
  if (!low && !A) return null; if (!A || !low || A.at !== p.gridX * 4096 + p.gridY) { // ne cherche que quand il change de case
    const q = low ? findPlank.near(s, p, SEE, (G, rm, c) => ({ G, rm, c })) : null; if (A && A.o && (!q || q.rm !== A.rm || q.c[0] !== A.x || q.c[1] !== A.y)) { ctx.scene.remove(A.o); A = null; } if (!low) return (app.plank = null);
    if (!A || !A.o) A = q ? Object.assign(build(ctx, s, q.rm, q.c), { gid: q.G.gid }) : {}; A.at = p.gridX * 4096 + p.gridY; app.plank = A;
  }
  if (!A.o) return null; const m = Math.floor(s.minute); if (A.min !== m) { A.min = m; A.glow.visible = denFolk(s, A.gid).length > 0; }
  A.o.visible = !A.w || (ctx.camera.position.x - A.o.position.x) * -A.w[0] + (ctx.camera.position.z - A.o.position.z) * -A.w[1] > 0; return A; // comme les murs du boyau : vu de dos, il s'efface
}
