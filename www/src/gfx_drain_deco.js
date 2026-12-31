// www/src/gfx_drain_deco.js — Le décor vivant de l'égout à l'écran (Three), pour gfx_drain.js : ce que drain_biome.js tire de la graine (mousse, champignons
// luisants, tuyaux, grilles, toiles, racines, détritus, flaques, bouts de chandelle, nids, concrétions) et les lieux de drain_finds.js (la grille de
// sortie et ses épaves, le mur refait du passeur, la besace du mort, les offrandes de l'autel). Tout est fait de boîtes teintées, en deux lots par
// carré : ce qui tient à un mur s'efface avec lui (comme les piliers), le reste est au sol. La teinte suit la lumière de la case ; ce qui luit ne la suit pas.
//   drainDeco(ctx, s, D, G, q, L) : ajoute au carré G (q : { ox, oz, cells }, L : lumière par case)      stepDrainDeco(s, A) : montre ou cache les trouvailles
import * as THREE from '../vendor/three.module.min.js';
import { hash2D } from './state.js';
import { groundSmooth } from './loco.js';
import { underX } from './under.js';
import { drainPlan } from './drain_plan.js';
import { LAYER } from './drain_map.js';
import { DECO, decoAt, nearAt } from './drain_biome.js';
import { spotsOf, hasFind } from './drain_finds.js';

const K = drainPlan.K, BOX = new THREE.BoxGeometry(1, 1, 1), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color(), MAT = {}, T = [], D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const rnd = (a, b, c) => (hash2D(a, b, c) >>> 0) / 4294967296, N = 12;
const MOSS = [[0.05, 0.1, 0.035], [0.08, 0.13, 0.04]], GLOW = [0.2, 1.05, 0.85], PALE = [0.5, 0.7, 0.6], CLAY = [0.42, 0.24, 0.16], DARK = [0.02, 0.02, 0.02], SLIME = [0.12, 0.2, 0.08], WET = [0.3, 0.4, 0.34], IRON = [0.16, 0.13, 0.11], STONE = [0.4, 0.38, 0.34];
const WEB = [0.5, 0.5, 0.52], ROOT = [0.22, 0.15, 0.09], JUNK = [[0.24, 0.2, 0.16], [0.45, 0.4, 0.34], [0.62, 0.6, 0.5], [0.22, 0.32, 0.1], [0.3, 0.2, 0.12]], POOL = [0.07, 0.11, 0.1], TALLOW = [0.7, 0.64, 0.48], STRAW = [[0.2, 0.165, 0.08], [0.15, 0.125, 0.07]], EARTH = [0.3, 0.25, 0.2];
const NEWB = [0.5, 0.36, 0.28], GOLD = [1.5, 1.05, 0.35], CRYS = [0.8, 1.4, 1.9], HIDE = [0.3, 0.2, 0.12];

function mat(wall) { // la teinte de chaque boîte éclaire un peu d'elle-même : une valeur au-dessus de 1 luit dans le noir
  const k = wall ? 'w' : 'f'; if (MAT[k]) return MAT[k]; const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    if (wall) sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nmat4 wallM = modelMatrix * instanceMatrix; if (dot((wallM * vec4(0.0, 0.0, 1.0, 0.0)).xyz, cameraPosition - wallM[3].xyz) < 0.0) transformed *= 0.0;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.4;');
  };
  m.customProgramCacheKey = () => 'drain_deco_' + k; return (MAT[k] = m);
}
const add = (L, x, y, z, yaw, w, h, d, c, f = 1, rz = 0, rx = 0) => L.push(x, y, z, yaw, w, h, d, c[0] * f, c[1] * f, c[2] * f, rz, rx);
function flush(G, L, wall, ox, oz) {
  const n = L.length / N; if (!n) return null; const im = new THREE.InstancedMesh(BOX, mat(wall), n);
  for (let i = 0, o = 0; i < n; i++, o += N) { im.setMatrixAt(i, M.compose(V.set(L[o] - ox, L[o + 1], L[o + 2] - oz), Q.setFromEuler(E.set(L[o + 11], L[o + 3], L[o + 10], 'YXZ')), S.set(L[o + 4], L[o + 5], L[o + 6]))); im.setColorAt(i, C.setRGB(L[o + 7], L[o + 8], L[o + 9])); }
  im.frustumCulled = false; im.castShadow = false; im.receiveShadow = false; G.o.add(im); return im;
}
// Les deux pinceaux d'une case : W pose contre le mur (dx, dy) (t le long du mur, h hauteur, out avancée), F pose au sol.
const brush = (wl, fl, X, Z, g, dx, dy, lf) => { const yaw = Math.atan2(-dx, -dy), tx = Math.cos(yaw), tz = -Math.sin(yaw);
  return { yaw, tx, tz, W: (t, h, out, w, hh, dd, c, f = lf, rz = 0) => add(wl, X + dx * (0.97 - out) + tx * t, g + h, Z + dy * (0.97 - out) + tz * t, yaw, w, hh, dd, c, f, rz), F: (ax, az, h, yw, w, hh, dd, c, f = lf) => add(fl, X + ax, g + h, Z + az, yw, w, hh, dd, c, f) }; };

function cell(s, D, wl, fl, sx, y, X, Z, g, lf, skip) {
  T.length = 0; decoAt(D.at, sx, y, s.seed, nearAt(D, sx, y), T);
  for (const d of T) {
    const kind = d[0], dx = d[3], dy = d[4], r = (i) => rnd(sx * 13 + i, y * 7 + kind, 0x9d), { yaw, tx, tz, W, F } = brush(wl, fl, X, Z, g, dx, dy, lf); if ((dx || dy) && skip === dx * 3 + dy) continue;
    if (kind === DECO.moss) { for (let i = 0; i < 4; i++) W((r(i) - 0.5) * 1.5, 0.1 + r(i + 4) * 0.9, 0, 0.3 + r(i + 8) * 0.5, 0.12 + r(i + 12) * 0.35, 0.05, MOSS[i & 1], lf, (r(i + 16) - 0.5) * 0.7); F(dx * 0.74 + tx * (r(9) - 0.5), dy * 0.74 + tz * (r(9) - 0.5), 0.02, yaw, 0.7, 0.03, 0.34, MOSS[0]); }
    else if (kind === DECO.shroom) { const n = 4 + Math.floor(d[5] * 3); for (let i = 0; i < n; i++) { const t = (r(i) - 0.5) * 1.3; if (i & 1) W(t, 0.3 + r(i + 5) * 0.9, 0.07, 0.17, 0.04, 0.14, GLOW, 1); else { const o = 0.7 - r(i + 9) * 0.25, ax = dx * o + tx * t, az = dy * o + tz * t; F(ax, az, 0.05, yaw, 0.035, 0.1, 0.035, PALE); F(ax, az, 0.115, yaw, 0.12, 0.045, 0.12, GLOW, 1); } } }
    else if (kind === DECO.pipe) { W(0, 1.2, 0.16, 0.34, 0.34, 0.36, CLAY); W(0, 1.2, 0.35, 0.2, 0.2, 0.02, DARK, 1); W(0, 0.55, 0, 0.2, 1.1, 0.03, SLIME); W(0.02, 0.6, 0.02, 0.05, 1.05, 0.03, WET); }
    else if (kind === DECO.grate) { W(0, 0.62, 0, 0.72, 0.62, 0.04, DARK, 1); for (let i = 0; i < 4; i++) W(-0.24 + i * 0.16, 0.62, 0.04, 0.04, 0.62, 0.05, IRON); W(0, 0.95, 0.03, 0.8, 0.07, 0.08, STONE); W(0, 0.29, 0.03, 0.8, 0.07, 0.08, STONE); }
    else if (kind === DECO.web) { const ey = d[7], wy = Math.atan2(-dx, -ey); add(wl, X + dx * 0.62, g + 1.75, Z + ey * 0.62, wy, 0.85, 0.5, 0.008, WEB, lf, 0, -0.5); add(wl, X + dx * 0.72, g + 2.02, Z + ey * 0.72, wy, 0.95, 0.014, 0.014, WEB, lf); add(wl, X + dx * 0.66, g + 1.5, Z + ey * 0.66, wy, 0.014, 0.6, 0.014, WEB, lf, 0.5); }
    else if (kind === DECO.root) { for (let i = 0; i < 4; i++) { const len = (i < 3 ? 0.5 : 0.3) + r(i + 3) * 0.9; W((r(i) - 0.5) * 1.4, 2.3 - len / 2, 0.14, i < 3 ? 0.05 + r(i + 6) * 0.04 : 0.025, len, 0.05, ROOT, lf, (r(i + 9) - 0.5) * 0.5); } }
    else if (kind === DECO.litter) for (let i = 0; i < 7; i++) F((r(i) - 0.5) * 1.3, (r(i + 7) - 0.5) * 1.3, 0.03 + r(i + 14) * 0.03, r(i + 21) * 6.28, 0.1 + r(i + 28) * 0.3, 0.04 + r(i + 14) * 0.07, 0.08 + r(i + 35) * 0.2, JUNK[i % 5]);
    else if (kind === DECO.puddle) { F((r(0) - 0.5) * 0.5, (r(1) - 0.5) * 0.5, 0.012, r(2) * 3, 1, 0.014, 0.7, POOL); F((r(3) - 0.5) * 0.9, (r(4) - 0.5) * 0.9, 0.013, r(5) * 3, 0.5, 0.014, 0.42, POOL); }
    else if (kind === DECO.candle) { const ax = r(0) > 0.5 ? 0.62 : -0.62, az = r(1) > 0.5 ? 0.62 : -0.62; for (let i = 0; i < 2; i++) { const hh = 0.06 + r(i + 3) * 0.1; F(ax + i * 0.1, az, hh / 2, 0, 0.05, hh, 0.05, TALLOW); } F(ax + 0.05, az, 0.008, 0, 0.22, 0.012, 0.16, TALLOW, lf * 0.8); }
    else if (kind === DECO.nest) { for (let i = 0; i < 6; i++) { const t = (r(i) - 0.5) * 0.9, o = 0.72 - r(i + 6) * 0.3; F(dx * o + tx * t, dy * o + tz * t, 0.05 + (i % 3) * 0.06, r(i + 12) * 3, 0.35 + r(i + 18) * 0.3, 0.1, 0.28, STRAW[i & 1]); } F(dx * 0.4 + tx * 0.3, dy * 0.4 + tz * 0.3, 0.03, r(24) * 3, 0.2, 0.04, 0.05, JUNK[2]); F(dx * 0.5 - tx * 0.35, dy * 0.5 - tz * 0.35, 0.03, r(25) * 3, 0.16, 0.04, 0.05, JUNK[2]); }
    else if (kind === DECO.drip) { for (let i = 0; i < 3; i++) { const hh = 0.15 + r(i) * 0.3, ax = (r(i + 3) - 0.5) * 0.9, az = (r(i + 6) - 0.5) * 0.9; F(ax, az, hh / 2, r(i) * 3, 0.17, hh, 0.17, EARTH); F(ax, az, hh + 0.05, r(i) * 3, 0.08, 0.12, 0.08, EARTH); } F(0, 0, 0.01, 0, 0.9, 0.012, 0.9, POOL); }
  }
}

// Un lieu de trouvaille : ce qui reste toujours (wl, fl), ce qui se voit tant qu'il y a à prendre (on), et après (off).
function spot(D, f, X, Z, g, yOf, wl, fl, on, off) {
  const r = (i) => rnd(f.x * 5 + i, f.y, 0x9e), b = brush(on.w, on.f, X, Z, g, f.dx, f.dy, 1.1), o = brush(off.w, off.f, X, Z, g, f.dx, f.dy, 1);
  if (f.k === 'wash') { // la grille au bout de la rigole ; contre elle, sur le quai, ce que l'eau a laissé
    const rx = f.x + f.dx, ry = f.y + f.dy, e = D4.find(([a, c]) => (a !== f.dx || c !== f.dy) && (a !== -f.dx || c !== -f.dy) && !D.at.has(K(rx + a, ry + c))); if (e) { const RX = X + f.dx * 2, RZ = Z + f.dy * 2, G = brush(wl, fl, RX, RZ, yOf(RX, RZ), e[0], e[1], 1); for (let i = 0; i < 5; i++) G.W(-0.72 + i * 0.36, 0.7, 0.05, 0.05, 1.4, 0.05, IRON); G.W(0, 1.4, 0.05, 1.9, 0.08, 0.08, IRON); }
    for (let i = 0; i < 5; i++) b.F(f.dx * 0.55 + (r(i) - 0.5) * 0.7, f.dy * 0.55 + (r(i + 5) - 0.5) * 0.7, 0.04 + i * 0.02, r(i + 10) * 3, 0.5 + r(i + 15) * 0.4, 0.05, 0.1, JUNK[i & 1 ? 4 : 0]); b.F(f.dx * 0.4, f.dy * 0.4, 0.16, 0.6, 0.3, 0.07, 0.22, JUNK[1]); b.F(f.dx * 0.3 + 0.2, f.dy * 0.3 + 0.15, 0.2, 0.3, 0.05, 0.02, 0.05, GOLD, 1);
  } else if (f.k === 'cache') { // des briques plus neuves que le mur ; descellées, un trou noir et le tas à ses pieds
    b.W(0, 0.62, 0, 0.96, 1.14, 0.05, NEWB); for (let i = 0; i < 4; i++) b.W(0, 0.2 + i * 0.28, 0.03, 0.96, 0.025, 0.02, STONE);
    o.W(0, 0.62, 0, 0.9, 1.06, 0.03, DARK, 1); for (let i = 0; i < 7; i++) o.F(f.dx * (0.75 - r(i) * 0.5) + o.tx * (r(i + 7) - 0.5), f.dy * (0.75 - r(i) * 0.5) + o.tz * (r(i + 7) - 0.5), 0.05, r(i + 14) * 3, 0.24, 0.09, 0.12, NEWB);
  } else if (f.k === 'bones') { b.F(0.45, 0.3, 0.09, r(0) * 3, 0.32, 0.18, 0.24, HIDE); b.F(0.4, 0.05, 0.03, r(1) * 3, 0.16, 0.03, 0.05, TALLOW); }
  else if (f.k === 'altar') for (let i = 0; i < 4; i++) { const ax = i & 1 ? 0.8 : -0.8, az = i & 2 ? 0.8 : -0.8; add(fl, X + ax, g + 0.05, Z + az, 0, 0.05, 0.1, 0.05, TALLOW); if (i < 2) b.F(ax * 0.8, az * 0.8, 0.06, r(i) * 3, 0.08, 0.12, 0.08, CRYS, 1); }
}

export function drainDeco(ctx, s, D, G, q, L) {
  const { ox, oz, cells } = q, h = ctx.hmap, yOf = (x, z) => groundSmooth(h, x, z), wl = [], fl = [], In = new Set(cells.map((c) => K(c[0], c[1]))), skip = new Map(), F = []; G.finds = [];
  for (const U of [null, ...D.L.filter((o) => o.u).map((o) => o.u)]) for (const f of spotsOf(s, U)) if (In.has(K(f.x, f.y))) { F.push(f); if (f.k === 'cache') skip.set(K(f.x, f.y), f.dx * 3 + f.dy); }
  for (const [sx, y] of cells) { const X = underX(sx, LAYER) * 2, Z = y * 2, c = L.get(K(sx, y)), lf = 0.45 + Math.min(1, c ? c[0] * 1.2 + c[1] * 0.6 + (c[2] || 0) * 0.5 : 0) * 0.6; cell(s, D, wl, fl, sx, y, X, Z, yOf(X, Z), lf, skip.get(K(sx, y))); }
  for (const f of F) { const X = underX(f.x, LAYER) * 2, Z = f.y * 2, on = { w: [], f: [] }, off = { w: [], f: [] }; spot(D, f, X, Z, yOf(X, Z), yOf, wl, fl, on, off); G.finds.push({ f, on: [flush(G, on.w, true, ox, oz), flush(G, on.f, false, ox, oz)].filter(Boolean), off: [flush(G, off.w, true, ox, oz), flush(G, off.f, false, ox, oz)].filter(Boolean) }); }
  flush(G, wl, true, ox, oz); flush(G, fl, false, ox, oz);
}

export function stepDrainDeco(s, A) { for (const G of A.m.values()) for (const t of G.finds || []) { const on = hasFind(s, t.f); for (const m of t.on) m.visible = on; for (const m of t.off) m.visible = !on; } }
