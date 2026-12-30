// www/src/gfx_mercs.js — Le camp d'une compagnie de mercenaires, tel qu'il est planté (rendu ; règle : merc.js, ici on ne fait que lire). Un feu au
// milieu ; autour, une bâche tendue par homme (campSpot.bed), ourlée aux couleurs de la compagnie, sa couche dessous ; l'enseigne plantée du
// côté du bourg ; entre les bâches, le râtelier, les sacs tant qu'il y a des vivres, un coffre quand la bourse est pleine. Le camp levé, il n'en
// reste rien. Bâches et enseigne : un seul maillage par camp, refait quand l'effectif change.
//   syncMercs(ctx, B, s, p, H)   deux fois par seconde (gfx_build.stepBuild ; H.want pose ou retire)
import * as THREE from '../vendor/three.module.min.js';
import { patchDarkDioramaMaterial } from './gfx_materials.js';
import { groundSmooth } from './loco.js';
import { SETTLEMENTS } from './settlement.js';
import { recOf } from './causes.js';
import { nearTown } from './zone_ledger.js';
import { BANDS, mercAt, crewOf, campSpot } from './merc.js';

const FAR = 46, WOOD = [0.2, 0.14, 0.09], CANVAS = new THREE.Color(0x8c8064), col = new THREE.Color(); let MAT = null;
const rgb = (hex, k = 1) => { col.setHex(hex); return [col.r * k, col.g * k, col.b * k]; };
// Un maillage qui se remplit triangle par triangle : f(u, v) -> [x, y, z] sur une grille nu x nv, c(u, v) -> teinte.
const pen = () => ({ p: [], c: [] });
function sheet(G, f, c, nu, nv) {
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const u0 = i / nu, u1 = (i + 1) / nu, v0 = j / nv, v1 = (j + 1) / nv, a = f(u0, v0), b = f(u1, v0), d = f(u0, v1), e = f(u1, v1), k = c((u0 + u1) / 2, (v0 + v1) / 2);
    for (const q of [a, d, b, b, d, e]) { G.p.push(...q); G.c.push(...k); }
  }
}
function pole(G, a, b, r, c) { // une perche carrée de a à b
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), u = Math.abs(d.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), v = new THREE.Vector3().crossVectors(d, u).normalize(), w = new THREE.Vector3().crossVectors(d, v), K = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  for (let k = 0; k < 4; k++) { const [m, n] = [K[k], K[(k + 1) % 4]], at = (e, q) => [e[0] + (v.x * q[0] + w.x * q[1]) * r, e[1] + (v.y * q[0] + w.y * q[1]) * r, e[2] + (v.z * q[0] + w.z * q[1]) * r]; for (const q of [at(a, m), at(a, n), at(b, m), at(b, m), at(a, n), at(b, n)]) { G.p.push(...q); G.c.push(...c); } }
}
// Bâche en appentis au-dessus de la couche (x, z), ouverte vers le feu (direction dx, dz) : haute devant, au ras du sol derrière, creusée au milieu.
function tarp(G, h0, x, z, dx, dz, band) { // chaque point suit le sol sous lui
  const cloth = CANVAS.clone().lerp(col.setHex(band[1]), 0.42), body = [cloth.r, cloth.g, cloth.b], hem = rgb(band[1]), sx = -dz, sz = dx, W = 1.15, at = (a, f, h) => { const X = x + sx * a + dx * f, Z = z + sz * a + dz * f; return [X, groundSmooth(h0, X, Z) + h, Z]; };
  sheet(G, (u, v) => { const a = (u * 2 - 1) * W, sag = Math.sin(u * Math.PI) * 0.12 * (1 - v * 0.6) + Math.sin(v * Math.PI) * 0.1; return at(a, 0.95 - v * 2.05, 1.5 - v * 1.42 - sag); }, (u, v) => (v < 0.17 ? hem : body), 6, 6);
  for (const e of [-W, W]) pole(G, at(e, 0.95, -0.1), at(e, 0.95, 1.56), 0.035, WOOD);
  for (const e of [-W, W]) pole(G, at(e, 0.95, 1.5), at(e * 1.15, 1.75, 0), 0.012, [0.3, 0.26, 0.18]); // les cordes tendues
}
function ensign(G, x, y, z, rot, band) { // la perche, la traverse, le drap fendu : le champ et le galon de la compagnie
  const f = rgb(band[1], 1.15), g = rgb(band[2]), cx = Math.cos(rot), cz = Math.sin(rot), at = (a, h, o = 0) => [x + cx * a - cz * o, y + h, z + cz * a + cx * o];
  pole(G, at(0, -0.2), at(0, 3.5), 0.045, WOOD); pole(G, at(-0.55, 3.2, 0.07), at(0.55, 3.2, 0.07), 0.028, WOOD);
  sheet(G, (u, v) => { const tail = v > 0.99 ? Math.abs(u * 2 - 1) * 0.3 : 0; return at((u - 0.5) * 0.96, 3.18 - v * 1.45 - tail, 0.1 + Math.sin(v * 3.4 + u * 2.6) * 0.05); }, (u, v) => (u < 0.13 || u > 0.87 || Math.abs(u - 0.5) + Math.abs(v - 0.42) * 1.3 < 0.2 ? g : f), 12, 14);
}
function build(ctx, C, beds) {
  const G = pen(), b = BANDS[C.nm] || BANDS[0], T = SETTLEMENTS[nearTown(C.x, C.y)], r0 = Math.atan2(T.y - C.y, T.x - C.x), k = Math.round((r0 - Math.PI / 8) / (Math.PI / 4)), a = Math.PI / 8 + k * Math.PI / 4, ex = C.x + Math.cos(a) * 3.4, ey = C.y + Math.sin(a) * 3.4; // entre deux bâches, du côté du bourg
  for (const [x, y] of beds) { const d = Math.hypot(C.x - x, C.y - y) || 1; tarp(G, ctx.hmap, x * 2, y * 2, (C.x - x) / d, (C.y - y) / d, b); }
  ensign(G, ex * 2, groundSmooth(ctx.hmap, ex * 2, ey * 2), ey * 2, a + Math.PI / 2, b);
  return meshOf(G, 'merc_camp');
}
function meshOf(G, name) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(G.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(G.c, 3)); g.computeVertexNormals();
  MAT = MAT || patchDarkDioramaMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0, side: THREE.DoubleSide }));
  const o = new THREE.Mesh(g, MAT); o.castShadow = o.receiveShadow = true; o.name = name; return o;
}

export function syncMercs(ctx, B, s, p, H) {
  if (!ctx.hmap.win) return 0; // le relief n'est pas encore lu (partie reprise) : une demi-seconde plus tard
  const M = mercAt(s), K = ctx.mercs || (ctx.mercs = new Map()); let n = 0; const live = new Set();
  if (M && p.gridX >= -1024) for (const gid in M.g) {
    const C = M.g[gid]; if (C.w || Math.abs(C.x - p.gridX) > FAR || Math.abs(C.y - p.gridY) > FAR) continue; const L = crewOf(s, gid), men = L.length, beds = [...new Map(L.map((i) => campSpot.of(s.ext[i])).filter(Boolean).map((b) => [String(b), b])).values()], sig = [C.nm, C.x, C.y, beds].join(); live.add(gid); n++;
    let o = K.get(gid); if (o && o.userData.sig !== sig) { ctx.scene.remove(o); o.geometry.dispose(); o = null; } if (!o) { o = build(ctx, C, beds); o.userData.sig = sig; ctx.scene.add(o); K.set(gid, o); }
    const id = 'mc' + gid, r = recOf(s, gid) || {}, put = (k, key, a, d, rot, sc) => { const x = C.x + Math.cos(a) * d, y = C.y + Math.sin(a) * d; return H.want(ctx, B, id + k, key, x * 2, groundSmooth(ctx.hmap, x * 2, y * 2), y * 2, rot, sc); };
    const f = put('f', 'campfire_01', 0, 0, 0.6); if (f && ctx.fireFx && !ctx.fireFx.sp.some((q) => q.a === f)) ctx.fireFx.sp.push({ a: f, an: [0, 0.3, 0, 1] });
    beds.forEach(([x, y], m) => { const a = Math.atan2(C.y - y, C.x - x); H.want(ctx, B, id + 'b' + m, 'hm_bedroll', x * 2 - Math.cos(a) * 0.15, groundSmooth(ctx.hmap, x * 2, y * 2) + 0.03, y * 2 - Math.sin(a) * 0.15, -a, 1); });
    const e = Math.PI / 8; put('w', 'int_weapon_rack', e * 5, 4.1, -e * 5 - Math.PI / 2); if (r.f >= 3) put('s', 'int_sacks', e * 11, 4, 0.8); if (r.f >= 14) put('k', 'prop_crate_02', e * 11 + 0.28, 4.3, 0.3); if (r.c >= men * 30) put('c', 'int_chest', e * 13, 3.9, -e * 13 - Math.PI / 2);
  }
  for (const [gid, o] of K) if (!live.has(gid)) { ctx.scene.remove(o); o.geometry.dispose(); K.delete(gid); } return n;
}
syncMercs.kit = { pen, sheet, pole, tarp, ensign, mesh: meshOf }; // pour les camps des osts (gfx_ost.js)
