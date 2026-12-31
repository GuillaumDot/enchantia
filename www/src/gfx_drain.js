// www/src/gfx_drain.js — L'égout à l'écran (Three) : sous un bourg, des murs de brique qui se referment en voûte, des dalles, la rigole et la citerne où
// l'eau coule et monte (gfx_drain_water.js) ; entre les bourgs, la vieille galerie taillée dans la terre. Dessiné par carrés de douze cases autour du héros, un par image (tous d'un coup quand
// il arrive) : un égout de cité ne coûte que ce qu'on en voit. Comme à la mine (gfx_mine.js), les parois ne se dessinent que du côté du passage : celles qui
// sont entre le héros et la caméra s'effacent, le reste est noir. La lumière des lanternes et le jour des bouches courent de case en case. Échelles, puits
// de jour, couchages, caisses : gfx_drain_kit.js.
import * as THREE from '../vendor/three.module.min.js';
import { getNpc, hash2D } from './state.js';
import { vnoise } from './land.js';
import { groundSmooth } from './loco.js';
import { daylight } from './light.js';
import { surfX, underX } from './under.js';
import { DK, drainPlan } from './drain_plan.js';
import { LOW, LAYER, drainUnit, mouthShut } from './drain_map.js';
import { drainKit, brick, slab, uDay } from './gfx_drain_kit.js';
import { stepMineGfx } from './gfx_mine.js';
import { drainWaterMesh, stepDrainWaterGfx } from './gfx_drain_water.js';
import { glowOf } from './drain_biome.js';
import { drainDeco, stepDrainDeco } from './gfx_drain_deco.js';
import { stepDrainLife } from './gfx_drain_life.js';

const P = {}, C = 12, NEAR = 26, FAR = 36, HW = 2.95, K = drainPlan.K, D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]], rnd = (a, b, c) => (hash2D(a, b, c) >>> 0) / 4294967296;
const ROWS = [[0, 0], [0.5, 0], [1.5, 0.02], [2.3, 0.1], [HW, 0.36]], SHADE = [0.72, 1, 0.92, 0.55, 0.1], ROCK = [0.4, 0.34, 0.28]; // hauteur, avancée de la voûte (m) ; ombre
const jit = (x, z, y, k) => [(vnoise(x + y * 1.7, z, 1.3, 0x61) - 0.5) * k, (vnoise(x, z + y * 1.7, 1.3, 0x62) - 0.5) * k];

// Lumière de chaque case, [lanterne, jour] : elle part des lanternes et des pieds d'échelle et baisse de pas en pas.
function lit(s, D) {
  const L = new Map(), run = (q, i, fall) => { while (q.length) { const nx = []; for (const [x, y, v] of q) { const k = K(x, y); if (!D.at.has(k)) continue; const c = L.get(k) || [0, 0, 0]; if (c[i] >= v) continue; c[i] = v; L.set(k, c); if (v > fall) for (const [dx, dy] of D4) nx.push([x + dx, y + dy, v - fall]); } q = nx; } }, U = D.L.filter((q) => q.u).map((q) => q.u);
  run(U.flatMap((u) => u.plan.lamps.map((l) => [l[0], l[1], 1])), 0, 0.14); run([...U.flatMap((u) => u.mouths), ...D.road.L].filter((m) => !mouthShut(s, m)).map((m) => [m.x, m.y, 1]), 1, 0.2); run(glowOf(D, s.seed).map(([x, y]) => [x, y, 0.6]), 2, 0.2); return L; // 2 : la lueur des champignons (drain_biome.js)
}
const buf = () => ({ pos: [], col: [], sun: [], uv: [] });
function mesh(b, mat) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3)); g.setAttribute('aSun', new THREE.Float32BufferAttribute(b.sun, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2)); g.computeVertexNormals(); g.computeBoundingSphere();
  const o = new THREE.Mesh(g, mat); o.receiveShadow = false; o.userData.own = true; return o;
}
function shell(ctx, s, D, L, cx, cy) { // le carré (cx, cy) : { o, cells } ou null s'il n'y a rien dessous
  const cells = []; for (let y = cy * C; y < cy * C + C; y++) for (let x = cx * C; x < cx * C + C; x++) { const k = D.at.get(K(x, y)); if (k) cells.push([x, y, k]); } if (!cells.length) return null;
  const ox = underX(cx * C + C / 2, LAYER) * 2, oz = (cy * C + C / 2) * 2, o = new THREE.Group(), W = buf(), F = buf(), E = buf(), h = ctx.hmap; o.position.set(ox, 0, oz); o.name = 'drain';
  const glow = (x, z) => { let a = 0, d = 0, e = 0, n = 0; for (const [i, j] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]]) { const k = K(surfX(Math.round(x / 2 + i)), Math.round(z / 2 + j)), c = L.get(k); if (c) { a += c[0]; d += c[1]; e += c[2]; } if (D.at.has(k)) n++; } return n ? [a / n, d / n, e / n] : [0, 0, 0]; };
  const put = (b, x, y, z, v, tint, u, w) => { const [a, d, e] = glow(x, z), g = 0.5 + rnd(Math.round(x * 3), Math.round(z * 3 + y * 7), 5) * 0.16; b.pos.push(x - ox, y, z - oz); b.uv.push(u, w); for (let i = 0; i < 3; i++) { const q = tint[i] * v; b.col.push(q * (g + a * [1.5, 1.1, 0.66][i] + e * [0.2, 0.95, 0.75][i])); b.sun.push(q * d * [0.95, 1.1, 1.25][i]); } };
  const fy = (x, z) => groundSmooth(h, x, z) - 0.015, brim = (x, z) => [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]].some(([i, j]) => { const k = D.at.get(K(surfX(Math.round(x / 2 + i)), Math.round(z / 2 + j))); return k && k < DK.old; }), foot = (x, z) => (brim(x, z) ? [0, 0] : jit(x, z, 0, 0.5)); // foot : le pied d'une paroi de terre ; il ne bouge pas au bord des dalles, sinon le sol s'y ouvre
  for (const [sx, y, k] of cells) {
    const x = underX(sx, LAYER), X = x * 2, Z = y * 2, old = k >= DK.old, b = old ? E : F, wet = k === DK.run || k === DK.pool, n = old ? 2 : 3, st = 2 / n, tint = old ? ROCK.map((v) => v * v * 1.05) : wet ? [0.42, 0.5, 0.36] : [0.74, 0.72, 0.66];
    const V = (i, j) => { const a = X - 1 + i * st, c = Z - 1 + j * st, q = old ? foot(a, c) : [0, 0]; return [a + q[0], fy(a + q[0], c + q[1]), c + q[1]]; };
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const a = V(i, j), c = V(i, j + 1), d = V(i + 1, j + 1), e = V(i + 1, j); for (const v of [a, c, d, a, d, e]) put(b, v[0], v[1], v[2], 0.9, tint, v[0] / (old ? 3 : 2), v[2] / (old ? 3 : 2)); }
    for (const [dx, dy] of D4) {
      const nk = D.at.get(K(sx + dx, y + dy)); if (nk) continue; const tx = -dy, tz = dx, ex = X + dx, ez = Z + dy, G = [], w = old ? E : W, seg = 2, open = (a, c) => D.at.has(K(a, c)), end = [-1, 1].map((e) => (old ? 0 : !open(sx + tx * e, y + tz * e) ? -1 : open(sx + tx * e + dx, y + tz * e + dy) ? 1 : 0)); // end : au coin, la voûte suit aussi celle du mur voisin (sinon une fente noire monte à l'angle)
      for (let i = 0; i <= seg; i++) { const bx = ex + tx * (i - 1), bz = ez + tz * (i - 1); G.push(ROWS.map(([yy, lean], r) => { const q = !old ? [0, 0] : r ? jit(bx, bz, yy, 0.5) : foot(bx, bz), l = old ? 0 : lean, m = i === 1 ? 0 : end[i / 2] * (i - 1) * l, gy = old && !r ? fy(bx + q[0], bz + q[1]) : fy(bx, bz); return [bx + q[0] - dx * l + tx * m, r === 4 && old ? gy + yy + (vnoise(bx, bz, 1.7, 0x77) - 0.5) * 0.7 : gy + yy - (r || old ? 0 : 0.05), bz + q[1] - dy * l + tz * m, r]; })); }
      const at = (v, i) => { const r = v[3], moss = old ? 1 : r === 0 ? 0.55 : 1, t = old ? tint : [0.86 * moss, 0.82 * (r ? 1 : 0.78), 0.76 * moss * (r ? 1 : 0.9)]; put(w, v[0], v[1], v[2], SHADE[r], t, ((dx ? Z : X) + i) / 2, (ROWS[r][0] + ROWS[r][1]) / 2); };
      for (let i = 0; i < seg; i++) for (let r = 0; r < 4; r++) { const a = G[i][r], c = G[i + 1][r], d = G[i + 1][r + 1], e = G[i][r + 1], u = i - 1, u1 = i; at(a, u); at(d, u1); at(e, u); at(a, u); at(c, u1); at(d, u1); }
    }
  }
  if (F.pos.length) o.add(mesh(F, slab())); if (W.pos.length) o.add(mesh(W, brick())); if (E.pos.length) o.add(mesh(E, stepMineGfx.rock()));
  const wat = drainWaterMesh(s, cells, ox, oz); if (wat) o.add(wat.m); // l'eau : gfx_drain_water.js
  return { o, ox, oz, cells, wat };
}
const signOf = (s, D, cx, cy) => { let h = 0; for (let y = cy * C; y < cy * C + C; y++) for (let x = cx * C; x < cx * C + C; x++) { const k = D.at.get(K(x, y)); if (k) h = (Math.imul(h, 31) + k * 7 + ((x * 13 + y) & 63)) | 0; const m = D.neck.get(K(x, y)); if (m !== undefined && mouthShut(s, { m })) h ^= 0x5a5 << m; } for (const m of D.road.L) if (mouthShut(s, m) && m.x > cx * C - 7 && m.x < cx * C + C + 6 && m.y > cy * C - 7 && m.y < cy * C + C + 6) h ^= 0x3c3 << m.m; return h; }; // une bouche fermée, à portée de son jour
function drop(ctx, G) { if (!G) return; G.dead = true; if (!G.o) return; ctx.scene.remove(G.o); G.o.traverse((c) => { if (c.isMesh && c.userData.own) c.geometry.dispose(); if (c.isInstancedMesh) c.dispose(); }); if (ctx.fireFx) ctx.fireFx.sp = ctx.fireFx.sp.filter((q) => !G.fires.has(q)); }

// À chaque image (gfx_mine.stepMineGfx, quand le héros est sous LOW ou vient d'en sortir). Rend true tant qu'il est dessous.
export function stepDrainGfx(app, dt) {
  const ctx = app.ctx, s = app.state, p = getNpc(s, s.playerIdx, P); let A = app.drainG || null;
  if (p.gridX >= LOW) { if (A) { for (const G of A.m.values()) drop(ctx, G); app.drainG = null; stepDrainLife(ctx, s, null, p, dt); } return false; }
  const D = drainUnit.reg(s), x = surfX(p.gridX), y = p.gridY, shut = D.road.L.map((m) => (mouthShut(s, m) ? 1 : 0)).join(''), first = !A; if (!A) A = app.drainG = { m: new Map(), L: null, rev: -1, shut: '', t: 0 };
  if (A.rev !== D.rev || A.shut !== shut) { A.rev = D.rev; A.shut = shut; A.L = lit(s, D); for (const G of A.m.values()) if (G.sign !== signOf(s, D, G.cx, G.cy)) G.sign = null; }
  const X = Math.floor(x / C), Y = Math.floor(y / C), R = Math.ceil(NEAR / C), Q = []; for (let j = Y - R; j <= Y + R; j++) for (let i = X - R; i <= X + R; i++) { const d = Math.hypot((i + 0.5) * C - x, (j + 0.5) * C - y), G = A.m.get(i * 4096 + j); if (d < NEAR + C / 2 && (!G || G.sign === null)) Q.push([d, i, j, G]); }
  Q.sort((a, b) => a[0] - b[0]); for (const [, i, j, old] of first ? Q : Q.slice(0, 1)) {
    const q = shell(ctx, s, D, A.L, i, j), G = { cx: i, cy: j, sign: signOf(s, D, i, j), o: q && q.o, wat: q && q.wat, fires: new Set(), day: [], falls: [] }; if (q) { drainKit(ctx, s, D, G, q); drainDeco(ctx, s, D, G, q, A.L); ctx.scene.add(q.o); } drop(ctx, old); A.m.set(i * 4096 + j, G);
  }
  A.todo = first ? 0 : Math.max(0, Q.length - 1); // carrés encore à bâtir (gfx_veil.js attend 0)
  for (const [k, G] of A.m) if (Math.hypot((G.cx + 0.5) * C - x, (G.cy + 0.5) * C - y) > FAR + C) { drop(ctx, G); A.m.delete(k); }
  A.t += dt; const d = daylight(s); uDay.value = d; stepDrainWaterGfx(s, A, p, dt); stepDrainDeco(s, A); A.life = stepDrainLife(ctx, s, D, p, dt); for (const G of A.m.values()) for (const m of G.day) m.opacity = 0.02 + 0.2 * d;
  ctx.below = { x0: (p.gridX - FAR) * 2, x1: (p.gridX + FAR) * 2, z0: (y - FAR) * 2, z1: (y + FAR) * 2 }; return true;
}
