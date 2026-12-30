// www/src/gfx_doors.js — Portes des maisons vues de la rue (Three) : quand une porte s'ouvre (le héros la pousse, un habitant rentre ou sort),
// le battant peint dans le modèle se détache et tourne sur ses gonds, loin de qui le pousse (door_leaf.js) ; on voit le vestibule, et
// la nuit la lueur du foyer si quelqu'un y veille. Porte close : la maison redevient l'instance du bourg, aucun appel de dessin de plus.
// Ouverte : 3 ou 4 appels (mur percé, battants, vestibule), pour les seules portes à moins de FAR cases du héros.
import * as THREE from '../vendor/three.module.min.js';
import { isOpen } from './doors.js';
import { roomById } from './interiors.js';
import { LEAF, splitLeaf, swing, hall } from './door_leaf.js';
import { GREAT } from './room_fit.js';
import { isNight } from './npc_wait.js';
import { homeNow } from './keys.js';
import { resolveSoundAsset } from './native_bridge.js';

const FAR = 26, KEEP = 32, ZERO = new THREE.Matrix4().makeScale(0, 0, 0), _t = new THREE.Matrix4(), CUT = new WeakMap(), HALL = [], LIT = [0, 0.1, 0.8];
let hallMat = null;

const flat = (at, n) => { const out = new Float32Array(at.count * n), f = ['getX', 'getY', 'getZ']; for (let i = 0; i < at.count; i++) for (let k = 0; k < n; k++) out[i * n + k] = at[f[k]](i); return out; };
function leafGeo(L, A) { // battant : mêmes attributs que le mur, autant de composantes (même programme de rendu)
  const g = new THREE.BufferGeometry(), m = L.pos.length / 3; g.setAttribute('position', new THREE.Float32BufferAttribute(L.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(L.nrm, 3));
  if (L.col) { const n = A.color.itemSize, c = new Float32Array(m * n).fill(1); for (let i = 0; i < m; i++) for (let k = 0; k < 3; k++) c[i * n + k] = L.col[i * 3 + k]; g.setAttribute('color', new THREE.BufferAttribute(c, n)); }
  for (const k in A) if (!g.attributes[k]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(m * A[k].itemSize), A[k].itemSize));
  if (A._surf) { const S = g.attributes._surf.array; for (let i = 0; i < m; i++) { S[i * 4] = 1; S[i * 4 + 1] = 32768 + L.pos[i * 3] * 512; S[i * 4 + 2] = 32768 + L.pos[i * 3 + 1] * 512; } } // atlas du décor : planches, fil debout
  return g;
}
function cutGeo(g0, at) { const g = g0.base || g0; // { D, wall, leaves } : le mur percé (mêmes points, autre index) et ses battants ; null : ce maillage n'a pas de porte. Une fois par modèle
  if (CUT.has(g)) return CUT.get(g);
  const A = g.attributes, S = A.position && A.normal && g.index ? splitLeaf(flat(A.position, 3), flat(A.normal, 3), A.color ? flat(A.color, 3) : null, g.index.array, at) : null; let out = null;
  if (S) { const wall = new THREE.BufferGeometry(); for (const k in A) wall.setAttribute(k, A[k]); wall.setIndex(new THREE.BufferAttribute(g.index.array.constructor.from(S.wall), 1)); out = { D: S.D, wall, leaves: S.leaves.map((L) => ({ sd: L.sd, g: leafGeo(L, A) })) }; }
  CUT.set(g, out); return out;
}
function hallGeo(n, D) { // vestibule sombre (0), tiède le jour (1), éclairé la nuit (2), à la taille de la baie (6 géométries en tout)
  const k = n + D.two * 3; if (HALL[k]) return HALL[k];
  const h = hall(LIT[n], D), g = HALL[k] = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(h.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(h.col, 3)); return g;
}
const one = (g, m, M) => { const im = new THREE.InstancedMesh(g, m, 1); im.setMatrixAt(0, M); im.computeBoundingSphere(); im.castShadow = im.receiveShadow = true; return im; }; // instance seule : le programme déjà compilé pour le bourg

function mount(ctx, s, r, e) {
  for (const q of e.parts) {
    const at = splitLeaf.at(GREAT[q.k]), c = q.im.geometry && cutGeo(q.im.geometry, at); if (!c) continue; // grande salle : sa porte n'est pas au milieu
    const m = at ? new THREE.Matrix4().makeTranslation(at[0], 0, at[1]).premultiply(q.m) : q.m; // le repère de la porte
    const grp = new THREE.Group(), L = c.leaves.map((l) => ({ sd: l.sd, im: one(l.g, q.im.material, m) }));
    const h = new THREE.Mesh(hallGeo(homeNow(s, r) ? (isNight(s) ? 2 : 1) : 0, c.D), hallMat || (hallMat = new THREE.MeshBasicMaterial({ vertexColors: true }))); h.matrixAutoUpdate = false; h.matrix.copy(m); h.userData.noGrip = true;
    for (const l of L) { l.im.frustumCulled = false; l.im.userData.noGrip = true; grp.add(l.im); } // ni prise ni appui : le battant bouge
    grp.add(h); ctx.scene.add(grp); if (e.wk) { e.wk.swing(true); return { e, q, m, grp, L, D: c.D, a: 0, v: 0, wk: e.wk }; } grp.add(one(c.wall, q.im.material, q.m)); // maison abîmée : ses murs sont à gfx_works.js, seul le battant est à nous
    q.off = grp; grp.visible = !e.cut; if (!e.cut) { q.im.setMatrixAt(q.i, ZERO); q.im.instanceMatrix.needsUpdate = true; } // cutLot (gfx_town) : tant que q.off, la maison coupée ou en ruine cache ce groupe, et l'instance reste masquée
    return { e, q, m, grp, L, D: c.D, a: 0, v: 0 };
  }
  return null;
}
function drop(ctx, D) { ctx.scene.remove(D.grp); for (const m of D.grp.children) if (m.isInstancedMesh) m.dispose(); }
function unmount(ctx, D) { drop(ctx, D); if (D.wk) { if (D.e.wk === D.wk) D.wk.swing(false); return; } D.q.off = null; if (!D.e.cut) { D.q.im.setMatrixAt(D.q.i, D.q.m); D.q.im.instanceMatrix.needsUpdate = true; } }
function pose(D) {
  for (const l of D.L) { const w = swing.at(D.a, D.way, D.D, l.sd); _t.makeRotationY(w.rot).setPosition(w.x, 0, w.z); _t.premultiply(D.m); l.im.setMatrixAt(0, _t); l.im.instanceMatrix.needsUpdate = true; }
}

// Par image (gfx_interior), héros en (px, py) : monte les portes qui viennent de s'ouvrir, fait tourner les battants, rend la maison au bourg.
export function stepDoorFx(ctx, s, dt, px, py) {
  const M = ctx.doorFx || (ctx.doorFx = new Map()), o = s.doors ? s.doors.o : null, L = ctx.lotInst; if (!L) return M.size;
  for (const key in o) {
    if (key[0] === 'g' || M.has(+key)) continue;
    const r = roomById(+key), e = r && r.out && Math.max(Math.abs(r.out[0] - px), Math.abs(r.out[1] - py)) < FAR && L.get(r.id), D = e && !(e.wk && e.wk.shut()) && mount(ctx, s, r, e); if (!D) continue;
    D.r = r; D.way = isOpen.way(s, r.id); if (s.tick - o[key] > 8) D.a = LEAF.open; else if (Math.max(Math.abs(r.out[0] - px), Math.abs(r.out[1] - py)) < 3) resolveSoundAsset('door_creak')();
    pose(D); M.set(r.id, D);
  }
  for (const [id, D] of M) {
    const on = isOpen(s, id), gone = L.get(id) !== D.e;
    if (gone || Math.max(Math.abs(D.r.out[0] - px), Math.abs(D.r.out[1] - py)) > KEEP) { if (gone) drop(ctx, D); else unmount(ctx, D); M.delete(id); continue; }
    if (swing(D, on, dt)) pose(D); else if (!on) { unmount(ctx, D); M.delete(id); }
  }
  return M.size;
}
stepDoorFx.free = (ctx, id) => { const M = ctx.doorFx, D = M && M.get(id); if (D) { unmount(ctx, D); M.delete(id); } }; // la maison s'abîme : gfx_works.js la dessine
stepDoorFx.leaf = (e) => { for (const q of e.parts) { const at = splitLeaf.at(GREAT[q.k]), c = q.im.geometry && cutGeo(q.im.geometry, at); if (c) return { D: c.D, m: at ? new THREE.Matrix4().makeTranslation(at[0], 0, at[1]).premultiply(q.m) : q.m }; } return null; }; // la porte du bâtiment e et son repère (gfx_slate.js)
// La porte de la pièce id est-elle assez ouverte pour qu'on voie dedans ? (la coupe attend que le battant ait tourné) ; sans battant à montrer : oui.
stepDoorFx.wide = (ctx, id) => { const D = ctx.doorFx && ctx.doorFx.get(id); return !D || D.a > LEAF.wide; };
