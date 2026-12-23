// www/src/gfx_small_water.js — La petite faune du bord de l'eau autour du héros (rendu seul) : ce que porte la rive (small_life.smallAt.water)
// devient visible. Héron immobile qui guette sur la berge et s'envole lourdement ; canards qui nagent au niveau de l'eau, barbotent, et
// partent tous ensemble ; mouettes posées sur la grève ou en cercle au-dessus ; crabes qui filent de côté vers l'eau ; grenouilles du
// crépuscule qui sautent à l'eau ; feux follets de la tourbière, la nuit, qui reculent quand on avance vers eux. Rien de cela n'est un
// être du monde. Appelé chaque image par gfx_world : un InstancedMesh (gfx_small_kit.js), et la nuit seulement le nuage des feux
// follets (gfx_small_open.js ne dessine alors rien : jamais plus de deux appels de dessin à eux deux) ; rien d'alloué par image, aucun
// hasard (hash2D). Tier 0 : deux fois moins d'essais.
import * as THREE from '../vendor/three.module.min.js';
import { hash2D } from './state.js';
import { getCell } from './grid.js';
import { iceAt } from './climate.js';
import { smallAt } from './small_life.js';
import { herd } from './gfx_small_kit.js';

const N = 26, C = 12, NF = 5, R = 14, OUT = 40; // places, colonnes, feux follets, rayon des apparitions (cases), distance d'oubli (m)
const HERON = 1, DRAKE = 2, DUCK = 3, GULL = 4, FROG = 5, CRAB = 6, MAX = [0, 2, 0, 7, 8, 5, 5]; // espèces (0 : place libre) ; les canards comptent ensemble
// Fuite : à quelle distance (cases) chacun s'en va ; vol : allure (m/s), montée (m/s), battement (rad/s), ampleur, durée (s).
export const WATER_GFX = { N, NF, R, flee: { heron: 6, duck: 4.5, gull: 4.5, crab: 3, frog: 2, wisp: 5.5 } }; // la vue tient environ 15 m devant le héros : on les voit donc avant qu'ils partent
const NO = WATER_GFX.flee, FLEE = [0, NO.heron, NO.duck, NO.duck, NO.gull, NO.frog, NO.crab], FLY = [null, [5.5, 1.5, 9, 0.75, 9], [10, 2.6, 38, 0.8, 5.5], [10, 2.6, 38, 0.8, 5.5], [8, 2.2, 17, 0.55, 7]], COOL = [0, 22, 0, 14, 8, 6, 8];
const TINT = [[0xffffff, 0xf0f0ec], [0xffffff, 0xf2ece2], [0xffffff, 0xe8dccb], [0xffffff, 0xeef0f2], [0xffffff, 0xd8c890, 0xb0d8a0], [0xffffff, 0xd8a890, 0xb8c0a0]];
const { u01, ground, wet, water, afloat, ball, drop, beak, limb, wings, tail } = herd, HEAD = 3;

function kinds() { // à la vraie taille : héron 0,95 m debout, canard 0,5 m, mouette 0,4 m (envergure 0,95), grenouille 0,11 m, crabe 0,2 m pinces comprises
  const leg = (hex, r, x, y, z) => [limb(hex, r, [x, y, 0], [x, 0, z], 2, y), limb(hex, r, [-x, y, 0], [-x, 0, z], 2, y)];
  const heron = [ball(0x8f9ba8, 0, 0.57, -0.03, 0.08, 0.095, 0.2, -0.3), limb(0xdfe1e0, 0.03, [0, 0.6, 0.12], [0, 0.73, 0.2], HEAD, 0.58), limb(0xdfe1e0, 0.022, [0, 0.72, 0.2], [0, 0.91, 0.15], HEAD, 0.58), drop(0xe8e9e6, 0, 0.93, 0.18, 0.034, 0.034, 0.06, 0, HEAD, 0.58),
    beak(0xd89a30, 0, 0.93, 0.23, 0.015, 0.16, 0.06, HEAD, 0.58), limb(0x1c2026, 0.009, [0, 0.955, 0.19], [0, 0.9, 0.03], HEAD, 0.58), ...leg(0x6e6040, 0.014, 0.04, 0.5, 0.01), wings(0x8a96a4, 0x2a2e36, 0.07, 0.63, 0, 0.8, 0.34), tail(0x7e8a96, 0.52, -0.18, 0.14, 0.05, 0.07, -0.04)];
  const duck = (body, breast, head, bill, wing, ring) => [ball(body, 0, 0.06, -0.03, 0.095, 0.08, 0.2, -0.06), drop(breast, 0, 0.07, 0.1, 0.085, 0.08, 0.1), limb(head, 0.032, [0, 0.09, 0.15], [0, 0.21, 0.17], HEAD, 0.09), drop(head, 0, 0.225, 0.185, 0.042, 0.042, 0.055, 0, HEAD, 0.09),
    drop(bill, 0, 0.212, 0.255, 0.02, 0.009, 0.036, 0, HEAD, 0.09), limb(ring, 0.036, [0, 0.12, 0.157], [0, 0.138, 0.16], HEAD, 0.09), wings(wing, 0x4a443e, 0.08, 0.12, -0.02, 0.38, 0.17, 0.7), tail(0x2a2622, 0.09, -0.19, 0.09, 0.05, 0.03, 0.045)];
  const gull = [ball(0xf2f2ee, 0, 0.17, 0, 0.062, 0.058, 0.15, -0.12), limb(0xf2f2ee, 0.034, [0, 0.18, 0.09], [0, 0.24, 0.12], HEAD, 0.17), drop(0x4a3026, 0, 0.255, 0.135, 0.038, 0.038, 0.046, 0, HEAD, 0.17), beak(0xa8301e, 0, 0.25, 0.175, 0.011, 0.055, 0.1, HEAD, 0.17),
    ...leg(0xa83a24, 0.009, 0.025, 0.12, 0.01), wings(0xb6bec6, 0x1c1e22, 0.05, 0.2, 0.01, 0.43, 0.14, 1), tail(0xf0f0ec, 0.17, -0.13, 0.1, 0.03, 0.05)];
  const frog = [drop(0x5f8c3a, 0, 0.034, -0.004, 0.034, 0.026, 0.055, -0.4), drop(0x6c9a42, 0, 0.05, 0.042, 0.03, 0.019, 0.03), drop(0xd8c84a, 0.018, 0.068, 0.04, 0.01, 0.01, 0.01), drop(0xd8c84a, -0.018, 0.068, 0.04, 0.01, 0.01, 0.01),
    drop(0x4c7430, 0.038, 0.022, -0.028, 0.014, 0.019, 0.036), drop(0x4c7430, -0.038, 0.022, -0.028, 0.014, 0.019, 0.036), limb(0x4c7430, 0.006, [0.026, 0.04, 0.03], [0.04, 0, 0.045]), limb(0x4c7430, 0.006, [-0.026, 0.04, 0.03], [-0.04, 0, 0.045])];
  const crab = [drop(0x9c4a2c, 0, 0.045, 0, 0.068, 0.026, 0.05)]; for (const q of [1, -1]) { crab.push(limb(0x9c4a2c, 0.012, [q * 0.05, 0.045, 0.03], [q * 0.085, 0.05, 0.085]), drop(0xc06a40, q * 0.075, 0.05, 0.105, 0.021, 0.014, 0.032), limb(0x1c1612, 0.005, [q * 0.018, 0.06, 0.045], [q * 0.022, 0.082, 0.05]));
    for (const z of [0.018, -0.008, -0.034]) crab.push(limb(0x8a4028, 0.0065, [q * 0.055, 0.045, z], [q * 0.115, 0, z * 1.7])); }
  return [heron, duck(0xa8a298, 0x5a3524, 0x14552f, 0xd8b430, 0x857c72, 0xf0eee6), duck(0x8f7050, 0x9a7a58, 0x7d6246, 0xb87c34, 0x7a6044, 0x7d6246), gull, frog, crab];
}
const halo = () => { const n = 16, a = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) { const r = Math.max(0, 1 - Math.hypot((i % n) - 7.5, ((i / n) | 0) - 7.5) / 7.5); a.set([255, 255, 255, Math.min(1, r ** 2.2 * 0.55 + Math.max(0, r - 0.72) * 3) * 255], i * 4); } const t = new THREE.DataTexture(a, n, n); t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }; // un cœur vif dans une lueur douce

function build(ctx) {
  const M = herd(ctx, 'small_life_water', kinds(), N), fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NF * 3).fill(-999), 3)); fg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(NF * 3), 3));
  const F = new THREE.Points(fg, new THREE.PointsMaterial({ color: 0xffffff, vertexColors: true, size: 3.2, map: halo(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }));
  F.frustumCulled = false; F.name = 'small_life_wisp'; ctx.scene.add(F);
  // q, par bête : espèce état(1 au repos, 2 s'envole, 3 en cercle, 4 saut ou course, 7 vient se poser) x y z cap t durée a b compagnie teinte ; f, par feu : x z phase vie
  return (ctx.smallWater = { M, F, q: new Float32Array(N * C), f: new Float32Array(NF * 4), cool: new Float64Array(8), t: 0, time: 0, k: 0, gid: 1, warm: 0, out: { herons: 0, ducks: 0, gulls: 0, crabs: 0, frogs: 0, wisps: 0 } });
}
const count = (q, a, b = a) => { let c = 0; for (let i = 0; i < N; i++) if (q[i * C] === a || q[i * C] === b) c++; return c; };
function add(G, sp, st, x, y, z, yaw, T, a, b, gid, tint) {
  const q = G.q; for (let i = 0; i < N; i++) if (!q[i * C]) { const o = i * C; q[o] = sp; q[o + 1] = st; q[o + 2] = x; q[o + 3] = y; q[o + 4] = z; q[o + 5] = yaw; q[o + 6] = 0; q[o + 7] = T; q[o + 8] = a; q[o + 9] = b; q[o + 10] = gid; q[o + 11] = TINT[sp - 1][tint % TINT[sp - 1].length]; return i; }
  return -1;
}
const DIR = [1, 0, 0, 1, -1, 0, 0, -1, 1, 1, -1, 1, 1, -1, -1, -1]; // quatre côtés d'abord
const side = (s, x, y) => { for (let i = 0; i < 16; i += 2) { const a = x + DIR[i], b = y + DIR[i + 1], v = getCell(s.grid, a, b); if ((v & 15) === 4 && !iceAt(s, a, b, v)) return i; } return -1; }; // de quel côté est l'eau libre
const swim = (s, x, z) => { if (!wet(s, x, z)) return false; const a = Math.round(x / 2), b = Math.round(z / 2); return !iceAt(s, a, b, getCell(s.grid, a, b)); }; // de l'eau où nager : le canard ne traverse pas la glace

const VIEW = 11.2, FROM = 34; // en deçà de VIEW cases (le coin de l'écran en paysage), on arrive en vol, de FROM mètres
function come(G, s, p, sp, x, z, yaw, T, gid, tint, lvl) { // posée là si c'est hors de vue, sinon elle arrive par les airs
  const X = p.gridX * 2, Z = p.gridY * 2, l = Math.hypot(x - X, z - Z) || 1; if (l >= VIEW * 2) return add(G, sp, 1, x, lvl, z, yaw, T, 0, 0, gid, tint);
  return add(G, sp, 7, X + (x - X) / l * FROM, lvl + 8, Z + (z - Z) / l * FROM, 0, T, x, z, gid, tint);
}
function spawn(ctx, G, s, p) { // un essai : une case du pays autour du héros, ce que sa rive porte à cette heure
  const k = G.k++, sd = s.seed, a = u01(k, 1, sd) * 6.283, d = 4 + u01(k, 2, sd) * (R - 4), x = Math.round(p.gridX + Math.cos(a) * d), y = Math.round(p.gridY + Math.sin(a) * d), v = getCell(s.grid, x, y), q = G.q, ok = (sp) => G.cool[sp] <= G.time;
  const wt = wet(s, x * 2, y * 2), bare = herd.bare(v); if (!wt && !bare) return;
  const w = smallAt.water(s, x, y), r = u01(k, 3, sd), h = hash2D(k, 4, sd);
  if (w.wisp && d > 5 && u01(k, 5, sd) < w.wisp * 0.4) for (let i = 0; i < NF; i++) if (!G.f[i * 4 + 3]) { const o = i * 4; G.f[o] = x * 2; G.f[o + 1] = y * 2; G.f[o + 2] = u01(k, 6, sd) * 6.283; G.f[o + 3] = 20 + u01(k, 7, sd) * 40; break; }
  if (wt) { // une bande de canards : assez d'eau autour, pas de glace
    if (d < 5.5 || !ok(DUCK) || r > w.duck * 0.6 || count(q, DRAKE, DUCK) + 2 > MAX[DUCK] || !swim(s, x * 2, y * 2)) return; let n = 0; for (let i = 0; i < 8; i += 2) if (swim(s, (x + DIR[i]) * 2, (y + DIR[i + 1]) * 2)) n++; if (n < 3) return;
    const g = G.gid++, c = 2 + (h >>> 3) % 4; for (let j = 0; j < c && count(q, DRAKE, DUCK) < MAX[DUCK]; j++) { const px = x * 2 + (u01(k, 10 + j, sd) - 0.5) * 3, pz = y * 2 + (u01(k, 20 + j, sd) - 0.5) * 3; if (swim(s, px, pz)) come(G, s, p, j & 1 ? DUCK : DRAKE, px, pz, u01(k, 30, sd) * 6.283 + j * 0.5, 1e9, g, h >>> 5, water(s, px, pz, 0)); }
    return;
  }
  const e = side(s, x, y), dx = e < 0 ? 0 : DIR[e], dy = e < 0 ? 0 : DIR[e + 1], yaw = Math.atan2(dx, dy);
  if (e >= 0 && d >= 6.8 && ok(HERON) && r < w.heron * 0.5 && count(q, HERON) < MAX[HERON]) { const px = x * 2 + dx * 0.95, pz = y * 2 + dy * 0.95; come(G, s, p, HERON, px, pz, yaw + (u01(k, 8, sd) - 0.5), 50 + (h % 60), G.gid++, h >>> 7, ground(ctx, s, px, pz)); return; }
  if (e >= 0 && ok(FROG) && u01(k, 9, sd) < w.frog * 0.7 && count(q, FROG) < MAX[FROG]) { add(G, FROG, 1, x * 2 + dx * 0.7, 0, y * 2 + dy * 0.7, yaw + (u01(k, 8, sd) - 0.5) * 2, 3 + h % 9, dx, dy, 0, h >>> 7); return; }
  const near = smallAt.shore(s, x, y);
  if (near <= 2 && ok(CRAB) && u01(k, 14, sd) < w.crab * 0.6 && count(q, CRAB) < MAX[CRAB]) for (let j = 0; j < 1 + (h >>> 9) % 2; j++) add(G, CRAB, 1, x * 2 + (u01(k, 40 + j, sd) - 0.5) * 1.6, 0, y * 2 + (u01(k, 50 + j, sd) - 0.5) * 1.6, u01(k, 60 + j, sd) * 6.283, 4, 0, 0, 0, h >>> (7 + j));
  if (d >= 5.5 && ok(GULL) && r > 1 - w.gull * 0.5 && count(q, GULL) + 3 < MAX[GULL]) { const g = G.gid++, c = 3 + (h >>> 3) % 4, base = ground(ctx, s, x * 2, y * 2); // moitié posées sur la grève, moitié en l'air, un peu vers le large
    for (let j = 0; j < c && count(q, GULL) < MAX[GULL]; j++) { const i = come(G, s, p, GULL, x * 2 + (u01(k, 70 + j, sd) - 0.5) * 3.4, y * 2 + (u01(k, 80 + j, sd) - 0.5) * 3.4, u01(k, 90 + j, sd) * 6.283, 25 + (h >>> j) % 50, g, h >>> 7, base); if (i >= 0 && (j & 1)) { q[i * C + 1] = 3; q[i * C + 8] = x * 2 + dx * 5; q[i * C + 9] = y * 2 + dy * 5; } } }
}

function go(G, s, i, px, pz) { // la bête s'en va, et avec elle toute sa compagnie (chacune un instant après l'autre)
  const q = G.q, sp = q[i * C], g = q[i * C + 10], m = sp === DRAKE ? DUCK : sp; G.cool[m] = G.time + COOL[m];
  for (let j = 0; j < N; j++) { const o = j * C; if (q[o + 1] !== 1 || !(j === i || (g && q[o + 10] === g && sp !== CRAB && sp !== FROG))) continue;
    q[o + 6] = j === i ? 0 : -u01(j, G.k, 5) * 0.5; q[o + 1] = sp === GULL ? 3 : sp >= FROG ? 4 : 2; if (sp === GULL || sp === FROG) continue; // la mouette rejoint la ronde ; la grenouille sait où est l'eau
    const e = sp === CRAB ? side(s, Math.round(q[o + 2] / 2), Math.round(q[o + 4] / 2)) : -1; q[o + 8] = (e >= 0 ? Math.atan2(DIR[e], DIR[e + 1]) : Math.atan2(q[o + 2] - px, q[o + 4] - pz)) + (sp === HERON ? (hash2D(j, G.k, 6) & 1 ? 1.1 : -1.1) : (u01(j, G.k, 6) - 0.5) * 0.9); if (FLY[sp]) q[o + 7] = FLY[sp][4]; }
}

function beasts(ctx, G, s, px, pz, dt, h) {
  const q = G.q, M = G.M; herd.begin(M);
  for (let i = 0; i < N; i++) {
    const o = i * C, sp = q[o]; if (!sp) continue;
    const st = q[o + 1], dx = q[o + 2] - px, dz = q[o + 4] - pz, d = Math.hypot(dx, dz), far = d > OUT, t = (q[o + 6] += dt); let pitch = 0, roll = 0, sc = 1, flap = -0.18, fold = 0.07, fly = 0, yaw = q[o + 5];
    if (far || (st === 2 && t > q[o + 7])) { q[o] = 0; continue; }
    if (st === 1 && (d < FLEE[sp] * 2 || (h === 2 && sp !== DRAKE && sp !== DUCK && sp < FROG) || (sp === FROG && h === 0 && s.weather !== 2))) go(G, s, i, px, pz); // l'homme approche, ou ce n'est plus son heure
    if (st === 2 || (st === 3 && (h === 2 || t > q[o + 7] + 20))) { // en vol, loin du héros, en montant ; il rapetisse au bout de sa course
      if (st === 3) { q[o + 1] = 2; q[o + 8] = yaw; q[o + 6] = 0; q[o + 7] = FLY[sp][4]; } const f = FLY[sp], on = t < 0 ? 0 : Math.min(1, t * 2.5), a = q[o + 8];
      yaw = q[o + 5] = yaw + Math.atan2(Math.sin(a - yaw), Math.cos(a - yaw)) * Math.min(1, dt * 6) * on; q[o + 2] += Math.sin(yaw) * f[0] * on * dt; q[o + 4] += Math.cos(yaw) * f[0] * on * dt; q[o + 3] = Math.max(q[o + 3] + f[1] * on * dt, ground(ctx, s, q[o + 2], q[o + 4]) + Math.min(1.2, Math.max(0, t)));
      if (on) { fold = on; fly = on; flap = Math.sin(t * f[2] + i) * f[3] + 0.12; pitch = -0.15 * on; } sc = Math.max(0.01, Math.min(1, (f[4] - t) * 0.8));
    } else if (st === 7) { // il vient se poser : la berge pour le héron et la mouette, l'eau pour le canard
      const f = FLY[sp], y = sp === DRAKE || sp === DUCK ? water(s, q[o + 8], q[o + 9], q[o + 3]) : sp === GULL ? afloat(ctx, s, q[o + 8], q[o + 9], 0.1) : ground(ctx, s, q[o + 8], q[o + 9]), l = herd.land(q, o, y, f[0] * 1.15, dt); yaw = q[o + 5]; fold = 1; fly = Math.min(1, l * 0.3); flap = Math.sin(t * f[2] + i) * f[3] + 0.12; pitch = l < 5 ? -0.35 : -0.05;
      if (l < 0.12) { q[o + 1] = 1; q[o + 6] = 0; q[o + 3] = y; if (sp === GULL) { const e = side(s, Math.round(q[o + 2] / 2), Math.round(q[o + 4] / 2)); if (e >= 0) { q[o + 8] += DIR[e] * 6; q[o + 9] += DIR[e + 1] * 6; } } }
    } else if (sp === HERON) { // une statue ; de loin en loin, un coup de bec dans l'eau
      q[o + 3] = ground(ctx, s, q[o + 2], q[o + 4]); const b = (t + i * 3.7) % 11; fly = b > 10.4 ? -1 : b > 9.6 ? -0.25 : 0; if (t > q[o + 7]) go(G, s, i, px, pz);
    } else if (sp === DRAKE || sp === DUCK) { // à la surface : il dérive, tourne avant la rive, s'écarte de l'homme, plonge la tête
      const v = d < 12 ? 0.75 : 0.28, lx = q[o + 2] + Math.sin(yaw) * 1.3, lz = q[o + 4] + Math.cos(yaw) * 1.3; q[o + 5] += Math.sin(t * 0.37 + i * 1.9) * 0.35 * dt;
      if (swim(s, lx, lz)) { q[o + 2] += Math.sin(yaw) * v * dt; q[o + 4] += Math.cos(yaw) * v * dt; if (d < 12 || d > 20) { const a = Math.atan2(dx, dz) + (d > 20 ? Math.PI : 0); q[o + 5] += Math.atan2(Math.sin(a - yaw), Math.cos(a - yaw)) * dt * (d > 20 ? 0.3 : 1); } } else q[o + 5] += (i & 1 ? 1.6 : -1.6) * dt;
      if (!swim(s, q[o + 2], q[o + 4])) go(G, s, i, px, pz); const l = water(s, q[o + 2], q[o + 4], q[o + 3]); q[o + 3] += (l - q[o + 3]) * Math.min(1, dt * 3); roll = Math.sin(t * 1.9 + i) * 0.04; fly = Math.sin(t * 0.8 + i * 2.3) > 0.93 ? -1 : 0; if (fly) pitch = 0.35;
    } else if (sp === GULL && st === 3) { // en cercle au-dessus de la grève : elle plane, quelques battements
      const gx = q[o + 8] - px, gz = q[o + 9] - pz, gd = Math.hypot(gx, gz) || 1, gm = gd > 13 ? -0.9 * dt / gd : 0; if (gm && wet(s, q[o + 8] + gx * gm * 30, q[o + 9] + gz * gm * 30)) { q[o + 8] += gx * gm; q[o + 9] += gz * gm; } // la ronde se rapproche au fil de l'eau
      const a = t * 0.62 + i * 1.7, r = 5 + (i % 3) * 1.7, tx = q[o + 8] + Math.cos(a) * r, tz = q[o + 9] + Math.sin(a) * r, ty = Math.max(water(s, q[o + 8], q[o + 9], -99), ground(ctx, s, q[o + 8], q[o + 9])) + 2.7 + (i % 4) * 0.9 + Math.sin(t * 0.7 + i) * 0.7;
      const ex = tx - q[o + 2], ey = ty - q[o + 3], ez = tz - q[o + 4], l = Math.hypot(ex, ey, ez), m = t < 0 ? 0 : Math.min(l, 8.5 * dt) / Math.max(l, 1e-3); q[o + 2] += ex * m; q[o + 3] += ey * m; q[o + 4] += ez * m;
      if (l > 0.02) yaw = q[o + 5] = Math.atan2(ex, ez); fold = 1; fly = 1; roll = -0.3; flap = l > 2 || Math.sin(t * 1.1 + i * 2) > 0.3 ? Math.sin(t * 16 + i) * 0.5 + 0.1 : 0.14;
    } else if (sp === GULL) { // posée face au vent (ou sur l'eau, si le pas l'y mène) : deux pas, un coup d'œil
      q[o + 3] = afloat(ctx, s, q[o + 2], q[o + 4], 0.1); if (Math.sin(t * 0.5 + i) > 0.9) { q[o + 2] += Math.sin(yaw) * 0.3 * dt; q[o + 4] += Math.cos(yaw) * 0.3 * dt; } if (Math.sin(t * 0.33 + i * 2.1) > 0.96) q[o + 5] += dt * 1.4; fly = Math.sin(t * 0.9 + i * 3) > 0.94 ? -1 : 0; if (t > q[o + 7]) { q[o + 1] = 3; q[o + 6] = 0; }
    } else if (sp === FROG && st === 1) { // gorge qui bat, un petit bond de temps en temps
      const u = (t + i) % (6 + i % 4), hop = u < 0.35 && t > 1 ? 1 : 0; if (hop) { q[o + 2] += Math.sin(yaw) * 0.5 * dt; q[o + 4] += Math.cos(yaw) * 0.5 * dt; } if (wet(s, q[o + 2], q[o + 4])) go(G, s, i, px, pz);
      q[o + 3] = afloat(ctx, s, q[o + 2], q[o + 4], 0.03) + (hop ? Math.sin(u / 0.35 * Math.PI) * 0.12 : 0); sc = Math.min(1, 0.1 + t * 1.5) * (1.05 + Math.sin(t * 7) * 0.03);
    } else if (sp === FROG) { // le plongeon : 1,6 m vers l'eau en une demi-seconde
      const u = Math.min(1, t / 0.5); yaw = q[o + 5] = Math.atan2(q[o + 8], q[o + 9]); q[o + 2] += Math.sin(yaw) * 3.2 * dt; q[o + 4] += Math.cos(yaw) * 3.2 * dt; q[o + 3] = afloat(ctx, s, q[o + 2], q[o + 4], 0.03) + Math.sin(u * Math.PI) * 0.42; pitch = (u - 0.5) * 1.2; if (u >= 1) { q[o] = 0; continue; }
    } else { // crabe : il sort du sable, toujours de côté ; à l'homme, il file vers l'eau ou s'enfouit
      const run = st === 4, a = run ? q[o + 8] : yaw - 1.571, v = run ? 1.5 : Math.sin(t * 0.8 + i * 2) > 0.6 ? 0.22 : 0; q[o + 2] += Math.sin(a) * v * dt; q[o + 4] += Math.cos(a) * v * dt; if (run) yaw = q[o + 5] = a + 1.571; else if (Math.sin(t * 0.31 + i) > 0.97) q[o + 5] += dt * 2;
      if ((run && t > 3.2) || wet(s, q[o + 2], q[o + 4])) { q[o] = 0; continue; } q[o + 3] = ground(ctx, s, q[o + 2], q[o + 4]) - (run ? Math.max(0, t - 2.6) * 0.16 : Math.max(0, 0.1 - t * 0.12)); roll = v ? Math.sin(t * 34) * 0.07 : 0;
    }
    if (d < 26 && sp !== FROG && sp !== DRAKE && sp !== DUCK || st === 2) herd.shade(M, q[o + 2], q[o + 4], (sp === HERON ? (st === 2 ? 0.75 : 0.4) : sp === CRAB ? 0.14 : st === 1 ? 0.22 : 0.42) * sc);
    if (q[o]) herd.put(M, sp - 1, q[o + 2], q[o + 3], q[o + 4], yaw, pitch, roll, sc, flap, fold, fly, q[o + 11]);
  }
  herd.end(M);
}

function wisps(ctx, G, s, px, pz, dt, on) { // feux follets : ils tremblent au-dessus de la tourbe et reculent devant l'homme, jamais à portée de main
  const F = G.F, pos = F.geometry.attributes.position, col = F.geometry.attributes.color, a = pos.array, c = col.array; let n = 0;
  for (let i = 0; i < NF; i++) {
    const o = i * 4, f = G.f; if (!f[o + 3]) { a[i * 3 + 1] = -999; c[i * 3 + 1] = 0; continue; }
    const dx = f[o] - px, dz = f[o + 1] - pz, d = Math.hypot(dx, dz) || 1, t = G.time + f[o + 2] * 9, back = Math.max(0, NO.wisp * 2 - d) * 0.45; f[o + 3] -= dt; if (!on || d > OUT || f[o + 3] <= 0) { f[o + 3] = 0; a[i * 3 + 1] = -999; continue; }
    f[o] += (dx / d * back + Math.sin(t * 0.31) * 0.35) * dt; f[o + 1] += (dz / d * back + Math.cos(t * 0.27) * 0.35) * dt; n++;
    const g = Math.max(ground(ctx, s, f[o], f[o + 1]), water(s, f[o], f[o + 1], -99)), l = Math.min(c[i * 3 + 1] + dt * 0.6, Math.min(1, f[o + 3] * 0.5) * (0.62 + Math.sin(t * 2.3) * 0.2 + Math.sin(t * 7.1) * 0.12)); a[i * 3] = f[o]; a[i * 3 + 1] = g + 0.85 + Math.sin(t * 0.8) * 0.3; a[i * 3 + 2] = f[o + 1]; c[i * 3] = 0.42 * l; c[i * 3 + 1] = l; c[i * 3 + 2] = 0.86 * l;
  }
  F.visible = n > 0 || G.warm++ < 4; if (n) { pos.needsUpdate = true; col.needsUpdate = true; } return n; // les premières images : le programme se compile au chargement
}

// Chaque image : p = héros. Rend ce qui vit à l'écran { herons, ducks, gulls, crabs, frogs, wisps } (objet réutilisé ; tests, balade).
export function stepWaterGfx(ctx, s, p, dt) {
  if (!ctx.scene || !s.grid) return null;
  const G = ctx.smallWater || build(ctx), px = p.gridX * 2, pz = p.gridY * 2, h = smallAt.hour(s.minute), indoor = (getCell(s.grid, p.gridX, p.gridY) & 15) === 8, E = G.out;
  G.t += dt; G.time += dt;
  if (G.t > ((ctx.tier | 0) > 0 ? 0.33 : 0.66)) { G.t = 0; if (!indoor) for (let j = 0; j < 3; j++) spawn(ctx, G, s, p); }
  beasts(ctx, G, s, px, pz, dt, h); E.wisps = wisps(ctx, G, s, px, pz, dt, h === 2 && s.weather < 2 && !indoor);
  E.herons = count(G.q, HERON); E.ducks = count(G.q, DRAKE, DUCK); E.gulls = count(G.q, GULL); E.crabs = count(G.q, CRAB); E.frogs = count(G.q, FROG); return E;
}
