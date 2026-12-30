// www/src/gfx_mine.js — Le fond de la mine à l'écran (Three). Le sol et la roche des galeries ne font qu'un maillage par étage, refait quand on creuse.
// Les parois ne se dessinent que du côté de la galerie : celles qui sont entre le héros et la caméra s'effacent d'elles-mêmes, comme une coupe, et
// tout ce qui n'est pas creusé reste noir. La lumière des lanternes court de case en case dans les galeries (jamais à travers un pilier) ; à la
// bouche, il entre un peu de jour. Une vieille mine n'a pas de lanterne : sans torche, on y voit à peine. Le mobilier : gfx_mine_kit.js.
import * as THREE from '../vendor/three.module.min.js';
import { getNpc, hash2D } from './state.js';
import { vnoise } from './land.js';
import { groundSmooth } from './loco.js';
import { daylight } from './light.js';
import { mineAt, ugOf } from './mine_map.js';
import { propsOf, decode } from './mine_props.js';
import { depthOf, underX } from './under.js';
import { planCell } from './mine_plan.js';
import { mineKit } from './gfx_mine_kit.js';
import { stepMouths } from './gfx_mine_mouth.js';
import { stepTwin } from './gfx_twin.js';

const P = {}, HW = 2.9, ROWS = [0, 0.7, 1.5, 2.3, 1], D4 = ugOf.dirs, K = ugOf.K, rnd = (a, b, c) => (hash2D(a, b, c) >>> 0) / 4294967296;
const ROCK = { iron: [0.4, 0.33, 0.28], copper: [0.34, 0.36, 0.32], coal: [0.27, 0.27, 0.29], silver: [0.36, 0.37, 0.4], gold: [0.42, 0.37, 0.29], starsteel: [0.28, 0.31, 0.4], coke: [0.25, 0.25, 0.27], sulfur: [0.44, 0.41, 0.26], flint: [0.36, 0.35, 0.33], crystal: [0.36, 0.42, 0.45], orichalc: [0.44, 0.34, 0.28] };
// Le relief de la roche en (x, z), m : le même pour le sol et la paroi, qui se rejoignent donc sans jour.
const off = (x, z, y) => [(vnoise(x + y * 1.7, z, 1.3, 0x51) - 0.5) * 0.62, (vnoise(x, z + y * 1.7, 1.3, 0x52) - 0.5) * 0.62];

// Lumière de chaque case creusée : [lanternes, jour], qui baisse de pas en pas.
function lit(U, k, pr) {
  const L = new Map(), run = (seeds, i, fall) => { let q = seeds; while (q.length) { const nx = []; for (const [x, y, v] of q) { const key = K(x, y); if (!U.at.has(key)) continue; const c = L.get(key) || [0, 0]; if (c[i] >= v) continue; c[i] = v; L.set(key, c); if (v > fall) for (const [dx, dy] of D4) nx.push([x + dx, y + dy, v - fall]); } q = nx; } };
  run(pr.frames.filter((f) => f[5] && depthOf(f[0]) === k).map((f) => [Math.round(f[0]), Math.round(f[1]), 1]), 0, 0.17);
  if (k === 1) run([0, 1].map((b) => { const c = planCell(U.m, 0, b); return [underX(c[0], 1), c[1], 1]; }), 1, 0.19);
  return L;
}

function shell(ctx, U, k, pr, cx, cz) { // sol et parois de l'étage k ; cx, cz : origine du groupe (m)
  const pos = [], col = [], sun = [], uv = [], L = lit(U, k, pr), base = ROCK[U.ore] || ROCK.iron, h = ctx.hmap, gate = new Set(k === 1 ? [0, 1].map((b) => { const c = planCell(U.m, 0, b); return K(underX(c[0], 1), c[1]); }) : []), wild = U.wild ? 0.55 : 0.62;
  const glow = (x, z) => { let a = 0, d = 0, n = 0; for (const [ox, oz] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]]) { const c = L.get(K(Math.round(x / 2 + ox), Math.round(z / 2 + oz))); if (c) { a += c[0]; d += c[1]; } if (c || U.at.has(K(Math.round(x / 2 + ox), Math.round(z / 2 + oz)))) n++; } return n ? [a / n, d / n] : [0, 0]; };
  const put = (x, y, z, v, tone) => { const [a, d] = glow(x, z), g = wild + rnd(Math.round(x * 3), Math.round(z * 3 + y * 7), 5) * 0.22; pos.push(x - cx, y, z - cz); uv.push((x + z) / 3, (y + z) / 3); for (let i = 0; i < 3; i++) { const q = base[i] * base[i] * tone * v; col.push(q * (g + a * [1.35, 1.02, 0.62][i])); sun.push(q * d * [0.75, 0.9, 1.1][i]); } };
  const vert = (x, z, y) => { const o = off(x, z, y); return [x + o[0], z + o[1]]; }, fy = (x, z) => groundSmooth(h, x, z) - 0.015;
  for (const key of U.at.keys()) {
    const [x, y] = decode(key); if (depthOf(x) !== k) continue; const X = x * 2, Z = y * 2, F = (i, j) => { const a = X - 1 + i, b = Z - 1 + j, q = vert(a, b, 0); return [q[0], fy(q[0], q[1]), q[1]]; };
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const a = F(i, j), b = F(i, j + 1), c = F(i + 1, j + 1), d = F(i + 1, j); for (const v of (i + j) & 1 ? [a, b, d, b, c, d] : [a, b, c, a, c, d]) put(v[0], v[1], v[2], 1, 0.82); }
    for (const [dx, dy] of D4) {
      if (U.at.has(K(x + dx, y + dy))) continue; if (gate.has(key) && dx === -U.m.in[0] && dy === -U.m.in[1]) continue; // au jour : pas de roche
      const tx = -dy, tz = dx, ex = X + dx, ez = Z + dy, G = []; // le long de la paroi
      for (let i = 0; i <= 2; i++) { const bx = ex + tx * (i - 1), bz = ez + tz * (i - 1), g = []; for (let r = 0; r < 5; r++) { const top = r === 4, yy = top ? HW + (vnoise(bx, bz, 1.7, 0x77) - 0.5) * 0.9 : ROWS[r], q = vert(bx, bz, r ? yy : 0), lean = r ? yy * 0.05 : 0; g.push([q[0] + dx * lean, r ? fy(bx, bz) + yy : fy(q[0], q[1]) - 0.02, q[1] + dy * lean]); } G.push(g); }
      for (let i = 0; i < 2; i++) for (let r = 0; r < 4; r++) { const a = G[i][r], b = G[i + 1][r], c = G[i + 1][r + 1], d = G[i][r + 1], sh = [1, 0.95, 0.8, 0.5, 0.12], w = (v, q) => put(v[0], v[1], v[2], sh[q], 1); w(a, r); w(c, r + 1); w(d, r + 1); w(a, r); w(b, r); w(c, r + 1); }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aSun', new THREE.Float32BufferAttribute(sun, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); g.computeBoundingSphere();
  const o = new THREE.Mesh(g, mat()); o.receiveShadow = false; o.userData.own = true; return o; // own : la géométrie part avec la galerie (drop)
}
let MAT = null; const uDay = { value: 1 }; // jour du dehors, 0 à 1 : ce qui entre par la bouche suit l'heure
function mat() { // roche : couleur par sommet, grain peint une fois ; la couleur éclaire un peu d'elle-même (lumière des lanternes déjà dans les sommets)
  if (MAT) return MAT; const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 900; i++) { const v = (hash2D(i, 3, 9) >>> 0) % 90; g.globalAlpha = 0.16; g.fillStyle = `rgb(${v + 120},${v + 120},${v + 120})`; g.fillRect((hash2D(i, 1, 9) >>> 0) % 128, (hash2D(i, 2, 9) >>> 0) % 128, 2 + (v % 5), 1 + (v % 4)); }
  g.globalAlpha = 0.35; g.strokeStyle = '#555'; for (let i = 0; i < 14; i++) { g.beginPath(); let x = (hash2D(i, 5, 9) >>> 0) % 128, y = (hash2D(i, 6, 9) >>> 0) % 128; g.moveTo(x, y); for (let j = 0; j < 4; j++) { x += ((hash2D(i, 7 + j, 9) >>> 0) % 21) - 10; y += ((hash2D(i, 17 + j, 9) >>> 0) % 21) - 10; g.lineTo(x, y); } g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  MAT = new THREE.MeshStandardMaterial({ map: t, vertexColors: true, roughness: 0.95, metalness: 0, flatShading: true });
  MAT.onBeforeCompile = (sh) => { sh.uniforms.uDay = uDay; sh.vertexShader = 'attribute vec3 aSun; uniform float uDay;\n' + sh.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb += aSun * uDay;'); sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.42;'); }; return MAT;
}

function drop(ctx, G) { if (!G) return; ctx.scene.remove(G.o); G.o.traverse((c) => { if (c.isMesh && c.userData.own) c.geometry.dispose(); if (c.isInstancedMesh) c.dispose(); }); if (ctx.fireFx) ctx.fireFx.sp = ctx.fireFx.sp.filter((q) => !G.fires.has(q)); G.dead = true; }

// La mine dont la bouche est à deux pas du héros, au jour : sa galerie se prépare sans se montrer, on y entre sans attendre.
let AK = NaN, AU = null; const ahead = (s, p) => { const k = p.gridX * 4096 + p.gridY; if (k !== AK) { AK = k; AU = ugOf(s).list.find((U) => Math.max(Math.abs(U.m.cave[0] - p.gridX), Math.abs(U.m.cave[1] - p.gridY)) <= 7) || null; } return AU; };

// À chaque image (input_move.js, après stepInteriorFx) : la galerie où se tient le héros, refaite quand elle change. Rend la mine montrée, ou null.
export function stepMineGfx(app, dt) {
  const ctx = app.ctx, s = app.state; if (!ctx || !s || s.playerIdx < 0 || !ctx.hmap || typeof document === 'undefined') return null; const p = getNpc(s, s.playerIdx, P), dep = depthOf(p.gridX), V = dep ? mineAt(s, p.gridX, p.gridY) : null, U = V || (dep || app.drainG ? null : ahead(s, p)), k = V ? dep : 1; let G = app.mineG || null;
  if (!V && ctx.twin) { ctx.twin = null; ctx.below = null; }
  if (!U) { if (G) { drop(ctx, G); app.mineG = null; } if (stepMineGfx.deep && (p.gridX < -1024 || app.drainG) && stepMineGfx.deep(app, dt)) { uDay.value = daylight(s); return null; } stepMouths(ctx, s, p.gridX, p.gridY); return null; } // plus bas : l'égout (gfx_drain.js)
  if (!G || G.U !== U || G.k !== k || G.rev !== U.rev || G.n !== U.n) {
    const cc = planCell(U.m, 12, 0), cx = underX(cc[0], k) * 2, cz = cc[1] * 2, o = new THREE.Group(), pr = propsOf(U); o.position.set(cx, 0, cz); o.name = 'mine';
    const N = { U, k, rev: U.rev, n: U.n, o, fires: new Set(), t: 0, day: null }; o.add(shell(ctx, U, k, pr, cx, cz)); mineKit(ctx, N, pr, cx, cz); ctx.scene.add(o); drop(ctx, G); G = app.mineG = N;
  }
  G.o.visible = !!V; if (!V) { stepMouths(ctx, s, p.gridX, p.gridY); return null; }
  const T = stepTwin(ctx, s, p, U, k, dt); stepMouths(ctx, s, T.p.gridX, p.gridY); if (G.dayM) G.dayM.visible = !T.on; // le vrai jour à la bouche, tant qu'on la voit
  G.t += dt; ctx.below = { x0: underX(U.x0, k) * 2 - 3, x1: underX(U.x1, k) * 2 + 3, z0: U.y0 * 2 - 3, z1: U.y1 * 2 + 3 };
  if (G.day) { const d = daylight(s); uDay.value = d * (T.on ? T.d * 0.7 : 1); // tant que le soleil lui-même entre (gfx_twin.js), la roche n'en rajoute pas
    G.day.color.setRGB(0.05 + 0.85 * d, 0.07 + 0.88 * d, 0.12 + 0.86 * d); }
  return U;
}
stepMineGfx.rock = mat; stepMineGfx.deep = null; // la matière de la roche ; ce qui se dessine sous les mines (gfx_drain.stepDrainGfx, posé par drain_fx.js)
