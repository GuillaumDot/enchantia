// www/src/gfx_small_wood.js — La petite faune des bois autour du héros (rendu seul) : ce que porte le pays (small_life.smallAt.wood)
// devient visible. Écureuils qui fouillent au pied des troncs, puis filent en spirale vers la cime quand on approche ; passereaux qui
// volent d'un arbre à l'autre en ondulant ; gélinotte qui part d'un fourré sous les pas du héros ; papillons des prés fleuris ; lucioles
// des nuits d'été dans l'herbe humide ; chauves-souris du crépuscule. Rien de cela n'est un être du monde. Les troncs sont ceux que pose
// gfx_flora (même décalage par case). Appelé chaque image par gfx_world : 3 InstancedMesh et un nuage de points (4 appels de dessin),
// rien d'alloué dans la boucle, aucun hasard (hash2D). Tier 0 : deux fois moins d'essais.
import * as THREE from '../vendor/three.module.min.js';
import { hash2D } from './state.js';
import { getCell } from './grid.js';
import { groundSmooth } from './loco.js';
import { smallAt } from './small_life.js';
import { floraSeason } from './pasture.js';

const NS = 6, NW = 16, NM = 10, NF = 40, R = 16, WW = 12, MW = 6; // places : écureuils, ailes (passereaux, gélinottes, chauves-souris ; WW au plus hors gélinottes), papillons (MW au plus), lucioles
export const WOOD_GFX = { NS, NW, NM, NF, R, flee: 7, flush: 3.5 };
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), Z = new THREE.Matrix4().makeScale(0, 0, 0), _c = new THREE.Color();
const u01 = (a, b, c) => hash2D(a, b, c) / 4294967296, T = [0, 0], T2 = [0, 0];
const SONG = [0x8a6a58, 0x5a7090, 0x1c1a18, 0x8a5434, 0x6e7a4a], MOTH = [0xf2efe4, 0xe8d24a, 0xdc7a24, 0x5a78d0, 0x7a5232]; // pinson, mésange, merle, rouge-gorge, verdier ; piéride, citron, aurore, azuré, tircis
const hc = (x, y, k) => { let h = (x * 374761393 + y * 668265263 + k * 2246822519) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }; // gfx_flora.hc
const trunk = (x, y, o) => { o[0] = x * 2 + (hc(x, y, 12) - 0.5) * 1.1; o[1] = y * 2 + (hc(x, y, 13) - 0.5) * 1.1; return o; }; // pied de l'arbre de la case (gfx_flora : jx, jz)
const isTree = (v) => ((v >> 10) & 3) === 2 && (v & 15) !== 4 && !(v >>> 24 && (v >> 20) & 3); // arbre dessiné (ni rempart, ni structure)
const ground = (ctx, x, z) => { const v = ctx.hmap ? groundSmooth(ctx.hmap, x, z) : 0; return v === v ? v : 0; };

function merge(parts) { // géométries non indexées mises bout à bout (comme gfx_small)
  let n = 0; const all = parts.map(([g, m]) => { const q = g.toNonIndexed(); q.applyMatrix4(m); n += q.attributes.position.count; return q; });
  const pos = new Float32Array(n * 3); let o = 0; for (const q of all) { pos.set(q.attributes.position.array, o); o += q.attributes.position.array.length; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
}
const at = (x, y, z, sx, sy, sz, rx = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, 0)), new THREE.Vector3(sx, sy, sz));
const halo = () => { const n = 16, a = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) { const r = Math.max(0, 1 - Math.hypot((i % n) - 7.5, ((i / n) | 0) - 7.5) / 7.5); a.set([255, 255, 255, r ** 1.6 * 255], i * 4); } const t = new THREE.DataTexture(a, n, n); t.needsUpdate = true; return t; }; // lueur ronde et douce
const tris = (a) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(a), 3)); g.computeVertexNormals(); return g; };

function build(ctx) {
  const ball = new THREE.SphereGeometry(1, 7, 5), box = new THREE.BoxGeometry(1, 1, 1);
  const sq = merge([[ball, at(0, 0.07, 0, 0.05, 0.055, 0.1)], [ball, at(0, 0.1, 0.09, 0.038, 0.038, 0.045)], [ball, at(0, 0.15, -0.11, 0.045, 0.11, 0.05, 0.35)],
    [box, at(0.018, 0.145, 0.09, 0.01, 0.03, 0.012)], [box, at(-0.018, 0.145, 0.09, 0.01, 0.03, 0.012)]]); // corps, tête, queue en panache, oreilles
  const wing = tris([0, 0, 0.1, 0, 0, -0.07, -0.26, 0.1, -0.03, 0, 0, -0.07, 0, 0, 0.1, 0.26, 0.1, -0.03, 0, 0.025, 0.15, 0, -0.035, 0, 0, 0.025, -0.12]); // ailes + corps (gfx_small)
  const moth = tris([0, 0, 0.03, -0.07, 0.03, 0.05, -0.06, 0.03, -0.04, 0, 0, 0.03, -0.06, 0.03, -0.04, 0, 0, -0.03,
    0, 0, 0.03, 0.07, 0.03, 0.05, 0.06, 0.03, -0.04, 0, 0, 0.03, 0.06, 0.03, -0.04, 0, 0, -0.03]); // deux ailes en losange, le bout monte et descend avec l'échelle y
  const S = new THREE.InstancedMesh(sq, new THREE.MeshLambertMaterial({ color: 0x9a4f22 }), NS);
  const W = new THREE.InstancedMesh(wing, new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }), NW);
  const M = new THREE.InstancedMesh(moth, new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }), NM);
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NF * 3).fill(-999), 3));
  const F = new THREE.Points(fg, new THREE.PointsMaterial({ color: 0xd8ff6a, size: 1.1, map: halo(), sizeAttenuation: true, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  for (const o of [S, W, M, F]) { o.frustumCulled = false; o.castShadow = false; o.name = 'small_wood'; ctx.scene.add(o); }
  for (let i = 0; i < NS; i++) S.setMatrixAt(i, Z); for (let i = 0; i < NW; i++) { W.setMatrixAt(i, Z); W.setColorAt(i, _c.setHex(SONG[0])); } for (let i = 0; i < NM; i++) { M.setMatrixAt(i, Z); M.setColorAt(i, _c.setHex(MOTH[0])); }
  // écureuil : x z cap état(0 libre, 1 au sol, 2 court au tronc, 3 grimpe, 4 accroché) minuterie phase tx tz hauteur angle ;
  // ailes : x y z cap état(0, 1 passereau, 2 gélinotte, 3 chauve-souris) t durée x0 z0 x1 z1 y0 y1 ; papillon : cx cz t vie ; luciole : x z phase
  return (ctx.wood = { S, W, M, F, s: new Float32Array(NS * 10), w: new Float32Array(NW * 13), m: new Float32Array(NM * 5), f: new Float32Array(NF * 3), t: 0, k: 0, f0: 0, lx: 1e9, ly: 1e9 });
}
const free = (a, w, n, st = 3) => { for (let i = 0; i < n; i++) if (!a[i * w + st]) return i; return -1; }; // st : rang de l'état (4 pour les ailes)
const count = (a, w, n, st = 3) => { let c = 0; for (let i = 0; i < n; i++) if (a[i * w + st]) c++; return c; };

function spawn(ctx, G, s, p, day, dusk, night, fs, wet) { // quelques essais par tiers de seconde, chacun sur une case du pays autour du héros
  const k = G.k++, sd = s.seed, a = u01(k, 1, sd) * 6.283, d = 3 + u01(k, 2, sd) * (R - 3), x = Math.round(p.gridX + Math.cos(a) * d), y = Math.round(p.gridY + Math.sin(a) * d);
  const v = getCell(s.grid, x, y), r = u01(k, 3, sd), wd = smallAt.wood(s, x, y);
  if (isTree(v)) {
    const si = day && d >= 5 && r < wd.squirrel * 0.4 ? free(G.s, 10, NS) : -1;
    if (si >= 0) { trunk(x, y, T); const an = u01(k, 4, sd) * 6.283, up = u01(k, 5, sd) < 0.4; // accroché au tronc, ou au sol à côté
      G.s.set([T[0] + Math.cos(an) * (up ? 0.28 : 1.3), T[1] + Math.sin(an) * (up ? 0.28 : 1.3), an, up ? 4 : 1, 2 + u01(k, 6, sd) * 5, 0, T[0], T[1], up ? 1 + u01(k, 7, sd) * 1.8 : 0, an], si * 10); return; }
    if (day && u01(k, 14, sd) < wd.song * 0.9 && count(G.w, 13, NW, 4) < WW) { // un passereau quitte cette cime pour un arbre voisin, parfois de l'autre côté du chemin
      for (let t = 0; t < 4; t++) { const j = t ? 4 : 7, bx = x + ((hash2D(k, 10 + t, sd) % (j * 2 + 1)) - j), by = y + ((hash2D(k, 20 + t, sd) % (j * 2 + 1)) - j); if ((bx === x && by === y) || !isTree(getCell(s.grid, bx, by))) continue;
        const i = free(G.w, 13, NW, 4); if (i < 0) return; trunk(x, y, T); trunk(bx, by, T2); const y0 = ground(ctx, T[0], T[1]) + 3 + hc(x, y, 18) * 2, y1 = ground(ctx, T2[0], T2[1]) + 2.6 + hc(bx, by, 18) * 2;
        G.w.set([T[0], y0, T[1], 0, 1, 0, Math.max(0.7, Math.hypot(T2[0] - T[0], T2[1] - T[1]) / 5), T[0], T[1], T2[0], T2[1], y0, y1], i * 13); G.W.setColorAt(i, _c.setHex(SONG[hash2D(k, 9, sd) % SONG.length])); return; }
    }
    return;
  }
  const open = (v & 15) === 0 && ((v >> 10) & 3) < 2;
  if (open && day && fs < 3 && s.weather < 2 && r < wd.moth * 0.5 && count(G.m, 5, NM) < MW) { const i = free(G.m, 5, NM); if (i >= 0) { G.m.set([x * 2, y * 2, 0, 1, 15 + u01(k, 11, sd) * 20], i * 5); G.M.setColorAt(i, _c.setHex(MOTH[hash2D(k, 12, sd) % MOTH.length])); } return; }
  if ((dusk || night) && fs < 3 && r < wd.bat * 0.25 && count(G.w, 13, NW, 4) < WW) { // une chauve-souris chasse en boucles au-dessus de la lisière
    let n = 0; for (let i = 0; i < NW; i++) if (G.w[i * 13 + 4] === 3) n++; const i = free(G.w, 13, NW, 4); if (n >= 3 || i < 0) return;
    G.w.set([x * 2, 0, y * 2, 0, 3, 0, 20 + u01(k, 13, sd) * 25, x * 2, y * 2, 0, 0, 0, 0], i * 13); G.W.setColorAt(i, _c.setHex(0x1a1614)); return;
  }
  if (open && night && wet && s.weather < 2 && d <= 10) for (let j = 0; j < 4; j++) { const i = (hash2D(k, 30 + j, sd) % NF), o = i * 3; if (!G.f[o + 2] && u01(k, 40 + j, sd) < wd.glow) G.f.set([x * 2 + (u01(k, 50 + j, sd) - 0.5) * 3, y * 2 + (u01(k, 60 + j, sd) - 0.5) * 3, 1 + u01(k, 70 + j, sd) * 9], o); }
}

function flush(ctx, G, s, p) { // le héros marche dans le sous-bois : une gélinotte part du fourré à ses pieds
  if (Math.abs(p.gridX - G.lx) + Math.abs(p.gridY - G.ly) < 2) return; G.lx = p.gridX; G.ly = p.gridY;
  const k = G.k++, a = u01(k, 1, 0x6e11) * 6.283, d = 2 + u01(k, 2, 0x6e11) * (WOOD_GFX.flush - 2), x = Math.round(p.gridX + Math.cos(a) * d), y = Math.round(p.gridY + Math.sin(a) * d), v = getCell(s.grid, x, y);
  if (((v >> 10) & 3) !== 1 || u01(k, 3, s.seed) > smallAt.wood(s, x, y).grouse * 0.12) return; // fourré, fougères, ronces
  const i = free(G.w, 13, NW, 4); if (i < 0) return; const ox = x * 2, oz = y * 2, yaw = Math.atan2(ox - p.gridX * 2, oz - p.gridY * 2) + (u01(k, 4, s.seed) - 0.5) * 0.8, g0 = ground(ctx, ox, oz);
  G.w.set([ox, g0 + 0.2, oz, yaw, 2, 0, 3.6, ox, oz, ox + Math.sin(yaw) * 34, oz + Math.cos(yaw) * 34, g0 + 0.2, g0 + 1.5], i * 13); G.W.setColorAt(i, _c.setHex(0x6a5038));
}

function squirrels(ctx, G, px, pz, dt, winter) {
  G.S.material.color.setHex(winter ? 0x7e5a44 : 0x9a4f22);
  for (let i = 0; i < NS; i++) {
    const o = i * 10, q = G.s, st = q[o + 3]; if (!st) continue;
    const d = Math.hypot(q[o] - px, q[o + 1] - pz); q[o + 4] -= dt; q[o + 5] += dt;
    if (d > R * 4) { q[o + 3] = 0; G.S.setMatrixAt(i, Z); continue; }
    let lift = 0, pitch = 0, yaw = q[o + 2];
    if (st === 1) { // au sol : il fouille, se dresse, fait un bond ; l'homme approche ou le temps passe : il file au tronc
      if (d < WOOD_GFX.flee * 2 || q[o + 4] < 0) { q[o + 3] = 2; q[o + 9] = Math.atan2(q[o + 1] - q[o + 7], q[o] - q[o + 6]); }
      const hop = Math.sin(q[o + 5] * 2.2); if (hop > 0.85) { q[o] += Math.sin(yaw) * 0.9 * dt; q[o + 1] += Math.cos(yaw) * 0.9 * dt; lift = (hop - 0.85) * 0.6; } else if (hop < -0.5) pitch = -0.7; // dressé, il ronge
      if (Math.sin(q[o + 5] * 0.7 + i) > 0.97) q[o + 2] += dt * 3;
    } else if (st === 2) { // course vers le pied du tronc, du côté où il se trouve
      const tx = q[o + 6] + Math.cos(q[o + 9]) * 0.28, tz = q[o + 7] + Math.sin(q[o + 9]) * 0.28, dx = tx - q[o], dz = tz - q[o + 1], l = Math.hypot(dx, dz);
      if (l < 0.12) { q[o + 3] = 3; q[o + 8] = 0; } else { const st2 = Math.min(l, 4.5 * dt); q[o] += dx / l * st2; q[o + 1] += dz / l * st2; yaw = q[o + 2] = Math.atan2(dx, dz); lift = Math.abs(Math.sin(q[o + 5] * 14)) * 0.08; }
    } else if (st === 3) { // il monte en spirale et disparaît dans la ramure
      q[o + 9] += dt * 2.4; q[o + 8] += dt * 1.5; q[o] = q[o + 6] + Math.cos(q[o + 9]) * 0.28; q[o + 1] = q[o + 7] + Math.sin(q[o + 9]) * 0.28;
      yaw = Math.atan2(q[o + 6] - q[o], q[o + 7] - q[o + 1]) + 0.5; pitch = -1.45; lift = q[o + 8];
      if (q[o + 8] > 4.8) { q[o + 3] = 0; G.S.setMatrixAt(i, Z); continue; }
    } else { // accroché tête en bas, il guette ; l'homme approche : il remonte
      if (d < WOOD_GFX.flee * 2.6 || q[o + 4] < -6) q[o + 3] = 3;
      q[o] = q[o + 6] + Math.cos(q[o + 9]) * 0.28; q[o + 1] = q[o + 7] + Math.sin(q[o + 9]) * 0.28; yaw = Math.atan2(q[o] - q[o + 6], q[o + 1] - q[o + 7]); pitch = 1.45; lift = q[o + 8];
    }
    _e.set(pitch, yaw, Math.sin(q[o + 5] * 5 + i) > 0.9 && st === 4 ? 0.3 : 0, 'YXZ'); _q.setFromEuler(_e); _p.set(q[o], ground(ctx, q[o + 6], q[o + 7]) * (st >= 3 ? 1 : 0) + (st >= 3 ? 0 : ground(ctx, q[o], q[o + 1])) + lift, q[o + 1]); _s.setScalar(1);
    G.S.setMatrixAt(i, _m.compose(_p, _q, _s));
  }
  G.S.instanceMatrix.needsUpdate = true;
}

function wings(ctx, G, px, pz, dt, time) {
  for (let i = 0; i < NW; i++) {
    const o = i * 13, w = G.w, st = w[o + 4]; if (!st) continue;
    w[o + 5] += dt; const t = w[o + 5], T0 = w[o + 6]; let flap = 0.2, fold = 1, sc = 1;
    if (st === 1) { // passereau : vol ondulé d'une cime à l'autre, il se pose dans le feuillage (disparaît)
      const u = t / T0; if (u >= 1) { w[o + 4] = 0; G.W.setMatrixAt(i, Z); continue; }
      w[o] = w[o + 7] + (w[o + 9] - w[o + 7]) * u; w[o + 2] = w[o + 8] + (w[o + 10] - w[o + 8]) * u; w[o + 3] = Math.atan2(w[o + 9] - w[o + 7], w[o + 10] - w[o + 8]);
      w[o + 1] = w[o + 11] + (w[o + 12] - w[o + 11]) * u + Math.sin(u * Math.PI) * 0.7 + Math.sin(t * 11) * 0.12; flap = Math.sin(t * 11) > 0 ? Math.sin(time * 42 + i) * 1.4 : 0.1; fold = flap === 0.1 ? 0.45 : 1; sc = 0.8;
    } else if (st === 2) { // gélinotte : envol brusque, ailes battantes, puis un long vol plané loin du héros
      const u = Math.min(1, t / T0); if (t > T0) { w[o + 4] = 0; G.W.setMatrixAt(i, Z); continue; }
      w[o] = w[o + 7] + (w[o + 9] - w[o + 7]) * (u * u * 0.4 + u * 0.6); w[o + 2] = w[o + 8] + (w[o + 10] - w[o + 8]) * (u * u * 0.4 + u * 0.6);
      w[o + 1] = w[o + 11] + Math.min(1, t * 2.2) * (w[o + 12] - w[o + 11] + 1.2) - Math.max(0, t - 1) * 0.5; flap = t < 0.9 ? Math.sin(time * 48 + i) * 1.6 : Math.sin(t * 3) > 0.8 ? Math.sin(time * 40) * 1.2 : 0.15; sc = 2.2;
    } else { // chauve-souris : boucles serrées et crochets au-dessus de la lisière, à la tombée de la nuit
      if (t > T0 || Math.hypot(w[o + 7] - px, w[o + 8] - pz) > R * 4) { w[o + 4] = 0; G.W.setMatrixAt(i, Z); continue; }
      const a = t * 2.6 + Math.sin(t * 3.1) * 0.9 + i, r = 4 + Math.sin(t * 1.7 + i) * 2, nx = w[o + 7] + Math.cos(a) * r, nz = w[o + 8] + Math.sin(a) * r;
      w[o + 3] = Math.atan2(nx - w[o], nz - w[o + 2]); w[o] = nx; w[o + 2] = nz; w[o + 1] = ground(ctx, w[o + 7], w[o + 8]) + 4 + Math.sin(t * 2.3 + i) * 1.4; flap = Math.sin(time * 30 + i) * 1.3; sc = 1.15;
    }
    _e.set(0, w[o + 3], 0, 'YXZ'); _q.setFromEuler(_e); _p.set(w[o], w[o + 1], w[o + 2]); _s.set(fold * sc, flap * sc, sc);
    G.W.setMatrixAt(i, _m.compose(_p, _q, _s));
  }
  G.W.instanceMatrix.needsUpdate = true; if (G.W.instanceColor) G.W.instanceColor.needsUpdate = true;
}

function moths(ctx, G, px, pz, dt, time) { // papillons : vol zigzagant au ras des fleurs, autour de leur coin de pré
  for (let i = 0; i < NM; i++) {
    const o = i * 5, m = G.m; if (!m[o + 3]) continue;
    m[o + 2] += dt; const t = m[o + 2] + i * 7, cx = m[o], cz = m[o + 1];
    if (m[o + 2] > m[o + 4] || Math.hypot(cx - px, cz - pz) > R * 3) { m[o + 3] = 0; G.M.setMatrixAt(i, Z); continue; }
    const near = Math.hypot(cx - px, cz - pz) < 3 ? 2.2 : 1, x = cx + Math.sin(t * 1.3 * near + i) * 1.3 + Math.sin(t * 3.7) * 0.25, z = cz + Math.cos(t * 0.9 * near + i * 2) * 1.1;
    const yaw = Math.atan2(Math.cos(t * 1.3 * near + i) * 1.3, -Math.sin(t * 0.9 * near + i * 2) * 1.1);
    _e.set(0, yaw, 0, 'YXZ'); _q.setFromEuler(_e); _p.set(x, ground(ctx, x, z) + 0.55 + Math.sin(t * 2.1 + i) * 0.35 + Math.abs(Math.sin(time * 9 + i)) * 0.08, z); _s.set(1, Math.sin(time * 26 + i * 3) * 2.2, 1);
    G.M.setMatrixAt(i, _m.compose(_p, _q, _s));
  }
  G.M.instanceMatrix.needsUpdate = true; if (G.M.instanceColor) G.M.instanceColor.needsUpdate = true;
}

function glows(ctx, G, px, pz, dt, time, on) { // lucioles : de brefs éclats qui dérivent dans l'herbe
  const pos = G.F.geometry.attributes.position, a = pos.array; G.F.visible = on; if (!on) return;
  for (let i = 0; i < NF; i++) {
    const o = i * 3, f = G.f; if (!f[o + 2]) { a[i * 3 + 1] = -999; continue; }
    if (Math.hypot(f[o] - px, f[o + 1] - pz) > R * 2.5) { f[o + 2] = 0; a[i * 3 + 1] = -999; continue; }
    f[o] += Math.sin(time * 0.3 + f[o + 2]) * dt * 0.25; f[o + 1] += Math.cos(time * 0.25 + f[o + 2] * 1.7) * dt * 0.25;
    const lit = Math.sin(time * (1.4 + (i % 5) * 0.2) + f[o + 2]) > 0.6;
    a[i * 3] = f[o]; a[i * 3 + 2] = f[o + 1]; a[i * 3 + 1] = lit ? ground(ctx, f[o], f[o + 1]) + 0.4 + Math.sin(time * 0.7 + f[o + 2]) * 0.3 : -999;
  }
  pos.needsUpdate = true;
}

// Chaque image : p = héros. Rend ce qui vit à l'écran { squirrels, songbirds, grouse, bats, moths, glows } (tests, balade).
export function stepWoodGfx(ctx, s, p, dt) {
  if (!ctx.scene || !s.grid) return null;
  const G = ctx.wood || build(ctx), m = s.minute, fs = floraSeason(s), px = p.gridX * 2, pz = p.gridY * 2, here = getCell(s.grid, p.gridX, p.gridY), indoor = (here & 15) === 8;
  const day = m >= 330 && m < 1200, dusk = (m >= 1110 && m < 1320) || (m >= 270 && m < 345), night = m >= 1260 || m < 270, wet = fs === 1 || (fs === 0 && s.day % 20 >= 14); // lucioles : l'été, et la fin du printemps
  G.t += dt; G.f0 += dt;
  if (G.t > ((ctx.tier | 0) > 0 ? 0.33 : 0.66)) { G.t = 0; if (!indoor) { for (let j = 0; j < 3; j++) spawn(ctx, G, s, p, day, dusk, night, fs, wet); if (day) flush(ctx, G, s, p); } }
  squirrels(ctx, G, px, pz, dt, fs === 3); wings(ctx, G, px, pz, dt, G.f0); moths(ctx, G, px, pz, dt, G.f0); glows(ctx, G, px, pz, dt, G.f0, night && !indoor);
  let sb = 0, gr = 0, bt = 0; for (let i = 0; i < NW; i++) { const k = G.w[i * 13 + 4]; if (k === 1) sb++; else if (k === 2) gr++; else if (k === 3) bt++; }
  let gl = 0; for (let i = 0; i < NF; i++) if (G.f[i * 3 + 2]) gl++;
  return { squirrels: count(G.s, 10, NS), songbirds: sb, grouse: gr, bats: bt, moths: count(G.m, 5, NM), glows: night ? gl : 0 };
}
