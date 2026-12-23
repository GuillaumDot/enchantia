// www/src/gfx_small_open.js — La petite faune des milieux ouverts et des hauteurs autour du héros (rendu seul) : ce que portent la lande,
// les prés et les sommets (small_life.smallAt.open) devient visible. Compagnie de perdrix qui se tapit, puis part d'un coup au ras du sol ;
// un rapace, un seul, qui plane en cercles ; marmottes dressées sur leur terrier, qui y plongent quand on approche (elles dorment
// l'hiver) ; bande de chocards qui tournoie devant les rochers ; corneilles des prés qui marchent et piochent. Rien de cela n'est un être du
// monde. Appelé chaque image par gfx_world : un InstancedMesh (gfx_small_kit.js), un appel de dessin, aucun la nuit ; rien d'alloué par
// image, aucun hasard (hash2D). Tier 0 : deux fois moins d'essais.
import { hash2D } from './state.js';
import { getCell } from './grid.js';
import { smallAt } from './small_life.js';
import { herd } from './gfx_small_kit.js';

const N = 28, C = 12, R = 14, OUT = 42; // places, colonnes, rayon des apparitions (cases), distance d'oubli (m)
const PART = 1, RAPT = 2, MARM = 3, CROW = 4, CHOU = 5, HOLE = 6, MAX = [0, 9, 1, 4, 5, 9], COOL = [0, 30, 25, 12, 15, 25], DUSK = 1265; // espèces (0 : place libre ; 6 : le terrier, dessiné avec sa marmotte) ; à DUSK, la perdrix s'envole vers son gîte
export const OPEN_GFX = { N, R, flee: { partridge: 3, marmot: 4.5, crow: 4.5 } }; // la vue tient environ 15 m devant le héros : on les voit donc avant qu'ils partent
const NO = OPEN_GFX.flee, FLEE = [0, NO.partridge, 0, NO.marmot, NO.crow, 0], TINT = [0xffffff, 0xf0e8dc, 0xe4dccc, 0xfaf2e6];
const { u01, ground, ball, drop, beak, limb, wings, tail, bare } = herd, HEAD = 3;

function kinds() { // à la vraie taille : perdrix 0,3 m, rapace 1,3 m d'envergure, marmotte 0,5 m dressée, corneille 0,47 m, chocard 0,38 m
  const leg = (hex, r, x, y, z) => [limb(hex, r, [x, y, 0], [x, 0, z], 2, y), limb(hex, r, [-x, y, 0], [-x, 0, z], 2, y)];
  const partridge = [ball(0x877258, 0, 0.13, -0.01, 0.075, 0.075, 0.13, -0.1), drop(0x9c9ea0, 0, 0.14, 0.07, 0.062, 0.062, 0.07), drop(0x6c3820, 0, 0.085, 0.035, 0.05, 0.035, 0.06), limb(0x9c9ea0, 0.026, [0, 0.16, 0.09], [0, 0.23, 0.11], HEAD, 0.14), drop(0xbc6c3a, 0, 0.24, 0.12, 0.03, 0.032, 0.036, 0, HEAD, 0.14), beak(0x8c8878, 0, 0.236, 0.15, 0.01, 0.025, 0.2, HEAD, 0.14),
    ...leg(0x8c8068, 0.006, 0.03, 0.07, 0.01), wings(0x7e5f3e, 0x64482e, 0.062, 0.155, 0.01, 0.2, 0.14, 0.7), tail(0xa04e26, 0.13, -0.12, 0.07, 0.025, 0.045, -0.01)];
  const raptor = [ball(0x5a4a3a, 0, 0, 0, 0.07, 0.066, 0.21), drop(0x74563a, 0, 0.018, 0.21, 0.044, 0.042, 0.055), beak(0x2a2622, 0, 0.012, 0.255, 0.014, 0.035, 0.5), wings(0x5c4a38, 0x1c1814, 0.055, 0.022, 0.04, 0.6, 0.31, 0.15), wings(0xc0a27a, 0x94764e, 0.055, 0.006, 0.05, 0.44, 0.17, 0.15), tail(0xa06238, 0.008, -0.17, 0.21, 0.045, 0.13)];
  const marmot = [ball(0x857460, 0, 0.21, 0, 0.098, 0.21, 0.092), ball(0xb8925e, 0, 0.19, 0.026, 0.078, 0.165, 0.078), ball(0x6a5240, 0, 0.45, 0.025, 0.06, 0.056, 0.072), drop(0xcab69a, 0, 0.436, 0.084, 0.03, 0.026, 0.03), drop(0x1a1614, 0, 0.45, 0.11, 0.011, 0.009, 0.009), tail(0x4a3828, 0.03, -0.07, 0.17, 0.028, 0.02, -0.01)];
  for (const q of [1, -1]) marmot.push(drop(0x5a4434, q * 0.044, 0.496, 0.005, 0.016, 0.018, 0.01), limb(0x7a5e40, 0.018, [q * 0.075, 0.31, 0.04], [q * 0.03, 0.25, 0.11]), drop(0x5a4634, q * 0.05, 0.018, 0.05, 0.028, 0.02, 0.052));
  const corvid = (bill, foot) => [ball(0x18191c, 0, 0.2, -0.01, 0.068, 0.068, 0.17, -0.2), limb(0x18191c, 0.042, [0, 0.21, 0.09], [0, 0.29, 0.14], HEAD, 0.19), drop(0x18191c, 0, 0.305, 0.155, 0.041, 0.041, 0.052, 0, HEAD, 0.19), beak(bill, 0, 0.3, 0.195, 0.014, 0.068, 0.12, HEAD, 0.19),
    ...leg(foot, 0.008, 0.03, 0.14, 0.015), wings(0x1c1d21, 0x0d0e10, 0.055, 0.235, 0, 0.41, 0.2, 0.6), tail(0x131416, 0.17, -0.14, 0.15, 0.03, 0.06, -0.03)];
  return [partridge, raptor, marmot, corvid(0x2c2c2e, 0x1c1c1e), corvid(0xe4b422, 0xc43c20), [drop(0x6a6050, 0, -0.04, 0, 0.36, 0.14, 0.32), drop(0x140e09, 0, 0.04, 0.19, 0.12, 0.09, 0.1)]];
}
// q, par bête : espèce état(1 au sol, 2 s'envole, 3 plane ou tournoie, 5 plonge, 6 au terrier, 7 vient se poser) x y z cap t durée a b compagnie teinte ; b, la bande de chocards : x z cap
const build = (ctx) => (ctx.smallOpen = { M: herd(ctx, 'small_life_open', kinds(), N + MAX[MARM]), q: new Float32Array(N * C), b: new Float32Array(3), cool: new Float64Array(6), t: 0, time: 0, k: 0, gid: 1, out: { partridges: 0, raptors: 0, marmots: 0, crows: 0, choughs: 0 } });
const count = (q, a) => { let c = 0; for (let i = 0; i < N; i++) if (q[i * C] === a) c++; return c; };
function add(G, sp, st, x, y, z, yaw, T, a, b, gid, tint) {
  const q = G.q; for (let i = 0; i < N; i++) if (!q[i * C]) { const o = i * C; q[o] = sp; q[o + 1] = st; q[o + 2] = x; q[o + 3] = y; q[o + 4] = z; q[o + 5] = yaw; q[o + 6] = 0; q[o + 7] = T; q[o + 8] = a; q[o + 9] = b; q[o + 10] = gid; q[o + 11] = TINT[tint & 3]; return i; }
  return -1;
}
const VIEW = 11.2, FROM = 36; // en deçà de VIEW cases (le coin de l'écran en paysage), rien n'apparaît d'un coup : on arrive en vol, de FROM mètres
const come = (ctx, G, s, p, sp, x, z, T, gid, tint) => { const U = p.gridX * 2, V = p.gridY * 2, l = Math.hypot(x - U, z - V) || 1; return add(G, sp, 7, U + (x - U) / l * FROM, ground(ctx, s, x, z) + (sp === PART ? 4 : 8), V + (z - V) / l * FROM, 0, T, x, z, gid, tint); };
const free = (s, x, z) => bare(getCell(s.grid, Math.round(x / 2), Math.round(z / 2)));

function spawn(ctx, G, s, p) { // un essai : une case du pays autour du héros, ce qu'elle porte à cette heure ; une compagnie de chaque espèce à la fois
  const k = G.k++, sd = s.seed ^ 0x09e2, a = u01(k, 1, sd) * 6.283, d = 5 + u01(k, 2, sd) * (R - 5), x = Math.round(p.gridX + Math.cos(a) * d), y = Math.round(p.gridY + Math.sin(a) * d), v = getCell(s.grid, x, y);
  if (!bare(v)) return; const w = smallAt.open(s, x, y), h = hash2D(k, 4, sd), q = G.q, X = x * 2, Z = y * 2, U = p.gridX * 2, V = p.gridY * 2, seen = (x, z) => Math.hypot(x - U, z - V) < VIEW * 2, ok = (sp, m) => G.cool[sp] <= G.time && count(q, sp) <= m;
  if (d >= 7 && s.minute < DUSK && u01(k, 3, sd) < w.partridge * 0.25 && ok(PART, 0)) { const g = G.gid++, yaw = u01(k, 5, sd) * 6.283; for (let j = 0; j < 5 + (h >>> 3) % 5; j++) { const px = X + (u01(k, 10 + j, sd) - 0.5) * 3.6, pz = Z + (u01(k, 20 + j, sd) - 0.5) * 3.6; if (!free(s, px, pz)) continue; if (seen(px, pz)) come(ctx, G, s, p, PART, px, pz, 1e9, g, h >>> j); else add(G, PART, 1, px, 0, pz, yaw + (u01(k, 30 + j, sd) - 0.5) * 1.6, 1e9, yaw, 0, g, h >>> j); } return; }
  if (d >= 5.8 && u01(k, 6, sd) < w.marmot * 0.5 && ok(MARM, 1)) { for (let j = 0; j < 1 + (h >>> 5) % 3 && count(q, MARM) < MAX[MARM]; j++) { const px = X + (j ? (u01(k, 40 + j, sd) - 0.5) * 9 : 0), pz = Z + (j ? (u01(k, 50 + j, sd) - 0.5) * 9 : 0); if (!free(s, px, pz)) continue; const land = seen(px, pz), i = add(G, MARM, land ? 6 : 1, px, 0, pz, u01(k, 60 + j, sd) * 6.283, 0, 0, 0, 0, h >>> j); if (i >= 0 && land) q[i * C + 6] = 19 + j * 2 + (i % 5) * 3; } return; }
  if (d >= 5.5 && u01(k, 7, sd) < w.crow * 0.2 && ok(CROW, 0)) { const g = G.gid++; for (let j = 0; j < 2 + (h >>> 7) % 4; j++) { const px = X + (u01(k, 70 + j, sd) - 0.5) * 6, pz = Z + (u01(k, 80 + j, sd) - 0.5) * 6; if (!free(s, px, pz)) continue; const T = 40 + (h >>> j) % 60; if (seen(px, pz)) come(ctx, G, s, p, CROW, px, pz, T, g, h >>> j); else add(G, CROW, 1, px, 0, pz, u01(k, 90 + j, sd) * 6.283, T, 0, 0, g, h >>> j); } return; }
  if (u01(k, 8, sd) < w.raptor * 0.2 && ok(RAPT, 0)) { const x0 = U + Math.cos(a) * 30, z0 = V + Math.sin(a) * 30; add(G, RAPT, 3, x0 + 8, 0, z0, 0, 60 + h % 60, x0, z0, 5.6 + ((h >>> 9) % 6) * 0.35, h >>> 5); return; }
  if (u01(k, 9, sd) < w.chough * 0.25 && ok(CHOU, 0)) { const g = G.gid++; G.b[0] = U + Math.cos(a) * 32; G.b[1] = V + Math.sin(a) * 32; G.b[2] = Math.atan2(U - G.b[0], V - G.b[1]); for (let j = 0; j < 6 + (h >>> 11) % 4; j++) add(G, CHOU, 3, G.b[0], ground(ctx, s, G.b[0], G.b[1]) + 5, G.b[1], G.b[2], 45 + (h >>> 3) % 40 + j * 0.3, 0, 0, g, h >>> j); }
}

function go(G, i, px, pz) { // perdrix et corneilles : toute la compagnie part, à un souffle d'intervalle
  const q = G.q, sp = q[i * C], g = q[i * C + 10]; G.cool[sp] = G.time + COOL[sp];
  for (let j = 0; j < N; j++) { const o = j * C; if (q[o + 10] !== g || q[o] !== sp || q[o + 1] !== 1) continue; q[o + 1] = 2; q[o + 6] = j === i ? 0 : -u01(j, G.k, 5) * (sp === PART ? 0.35 : 0.8); q[o + 7] = sp === PART ? 4.2 : 7; q[o + 8] = Math.atan2(q[o + 2] - px, q[o + 4] - pz) + (u01(j, G.k, 6) - 0.5) * (sp === PART ? 1.1 : 0.7); }
}
const turn = (from, to, m) => { const e = Math.atan2(Math.sin(to - from), Math.cos(to - from)); return from + Math.max(-m, Math.min(m, e)); };

function band(G, px, pz, dt) { // le cœur de la bande de chocards : une course souple qui repasse devant le héros sans le survoler de près
  const b = G.b, dx = px - b[0], dz = pz - b[1], d = Math.hypot(dx, dz), to = Math.atan2(dx, dz);
  b[2] = d > 16 ? turn(b[2], to, 1.3 * dt) : d < 6 ? turn(b[2], to + Math.PI, 1.8 * dt) : b[2] + Math.sin(G.time * 0.43) * 0.7 * dt; b[0] += Math.sin(b[2]) * 4.5 * dt; b[1] += Math.cos(b[2]) * 4.5 * dt;
}

function beasts(ctx, G, s, px, pz, dt, h) {
  const q = G.q, M = G.M, wet = s.weather >= 2; let bandOn = 0; herd.begin(M);
  for (let i = 0; i < N; i++) {
    const o = i * C, sp = q[o]; if (!sp) continue; if (h === 2) { q[o] = 0; continue; } // la nuit : tous branchés, gîtés, au terrier
    const st = q[o + 1], dx = q[o + 2] - px, dz = q[o + 4] - pz, d = Math.hypot(dx, dz), t = (q[o + 6] += dt); let yaw = q[o + 5], pitch = 0, roll = 0, flap = -0.2, fold = 0.07, fly = 0, sc = 1, y = q[o + 3];
    if (d > OUT + (st === 3 ? 20 : 0) || (st === 2 && t > q[o + 7])) { q[o] = 0; if (sp === PART) G.cool[PART] = Math.max(G.cool[PART], G.time + 10); continue; } // semée en route : la compagnie suivante se fait attendre un peu
    if (st === 1 && sp !== MARM && (d < FLEE[sp] * 2 || (sp === CROW && (h || t > q[o + 7])) || (sp === PART && s.minute >= DUSK))) go(G, i, px, pz);
    if (st === 2) { // en vol : la perdrix au ras du sol, ailes vrombissantes puis longue glissade ; les autres montent
      const low = sp === PART, on = t < 0 ? 0 : Math.min(1, t * (low ? 5 : 2.5)), v = (low ? 13 : sp === CROW ? 8 : 10) * on; yaw = q[o + 5] = turn(yaw, q[o + 8], 9 * dt * on); q[o + 2] += Math.sin(yaw) * v * dt; q[o + 4] += Math.cos(yaw) * v * dt;
      const g = ground(ctx, s, q[o + 2], q[o + 4]); if (low) { const top = g + Math.min(1.7, Math.max(0, t) * 3.4) * Math.min(1, Math.max(0, (q[o + 7] - t) * 1.6)); y = t < 0 ? g : y + (top - y) * Math.min(1, dt * 9); } else y = Math.max(y + (sp === CROW ? 1.8 : 0.8) * on * dt, g + Math.min(1, Math.max(0, t)));
      if (on) { fold = on; fly = on; flap = low ? (t < 1.3 || Math.sin(t * 5 + i) > 0.55 ? Math.sin(t * 60 + i) * 0.9 : -0.12) : sp === RAPT ? 0.14 : Math.sin(t * 15 + i) * 0.6 + 0.1; pitch = low && t > 0.4 ? 0 : -0.25 * on; } sc = Math.max(0.01, Math.min(1, (q[o + 7] - t) * 1.2));
    } else if (st === 7) { // la corneille vient se poser ; la perdrix arrive bas, ailes tendues, et freine à grands battements
      const low = sp === PART, l = herd.land(q, o, ground(ctx, s, q[o + 8], q[o + 9]), low ? 12 : 8.5, dt, low ? 0.12 : 0.34); y = q[o + 3]; yaw = q[o + 5]; fold = 1; fly = Math.min(1, l * 0.3); flap = low ? (l > 5 ? -0.12 : Math.sin(t * 60 + i) * 0.7) : Math.sin(t * 15 + i) * 0.6 + 0.1; pitch = l < 5 ? -0.35 : -0.05; if (l < 0.12) { q[o + 1] = 1; q[o + 6] = 0; if (low) q[o + 8] = yaw; }
    } else if (sp === RAPT) { // de grands cercles sur l'air chaud, son ombre glisse sur le pays ; il suit de haut l'homme qui lève le gibier sans jamais se poser sur lui, et s'en va avec le soir ou la pluie
      const cx = q[o + 8], cz = q[o + 9], c = Math.hypot(cx - px, cz - pz) || 1, m = c < 5 ? 1.5 : c > 11 ? -2.2 : 0; q[o + 8] += (cx - px) / c * m * dt; q[o + 9] += (cz - pz) / c * m * dt;
      const a = t * 0.72 + i, nx = q[o + 8] + Math.cos(a) * 8, nz = q[o + 9] + Math.sin(a) * 8, ty = Math.max(ground(ctx, s, q[o + 8], q[o + 9]), ground(ctx, s, px, pz)) + q[o + 10] + Math.sin(t * 0.21) * 1.5; if (t > dt * 1.5) yaw = q[o + 5] = Math.atan2(nx - q[o + 2], nz - q[o + 4]);
      q[o + 2] = nx; q[o + 4] = nz; y = t <= dt * 1.5 ? ty : y + (ty - y) * Math.min(1, dt); roll = 0.38; fold = 1; flap = Math.sin(t * 0.9) > 0.92 ? Math.sin(t * 11) * 0.4 : 0.16; sc = Math.min(1, t * 0.8); if (t > q[o + 7] || h || wet) { q[o + 1] = 2; q[o + 6] = 0; q[o + 7] = 8; q[o + 8] = yaw; G.cool[RAPT] = G.time + COOL[RAPT]; }
    } else if (sp === CHOU) { // la bande tourne sur elle-même en avançant : planés, piqués, trois battements
      bandOn = 1; const a = t * 1.05 + i * 2.4, r = 2.6 + (i % 4) * 1.25, tx = G.b[0] + Math.cos(a) * r, tz = G.b[1] + Math.sin(a) * r, ty = ground(ctx, s, G.b[0], G.b[1]) + 2.9 + (i % 5) * 0.55 + Math.sin(t * 0.8 + i * 1.3) * 0.9, ex = tx - q[o + 2], ey = ty - y, ez = tz - q[o + 4], l = Math.hypot(ex, ey, ez), m = Math.min(l, 11 * dt) / Math.max(l, 1e-3);
      q[o + 2] += ex * m; y += ey * m; q[o + 4] += ez * m; if (l > 0.02) yaw = q[o + 5] = turn(yaw, Math.atan2(ex, ez), 5 * dt); fold = 1; fly = 1; roll = -0.25; sc = 0.84 * Math.min(1, t * 1.2); flap = Math.sin(t * 1.4 + i * 1.9) > 0.35 ? Math.sin(t * 17 + i) * 0.6 + 0.1 : 0.16;
      if (t > q[o + 7] || h || wet) { q[o + 1] = 2; q[o + 6] = 0; q[o + 7] = 7; q[o + 8] = yaw; G.cool[CHOU] = G.time + COOL[CHOU]; }
    } else if (sp === MARM) { // dressée sur son terrier, elle guette, broute un peu ; l'homme approche : elle plonge, et ressort bien plus tard
      const g = ground(ctx, s, q[o + 2], q[o + 4]), a = q[o + 9]; q[o + 7] += dt; herd.put(M, HOLE - 1, q[o + 2], g, q[o + 4], a || yaw, 0, 0, Math.min(1, q[o + 7]), 0, 0, 0, q[o + 11]); if (!a) q[o + 9] = yaw || 1e-3; y = g + 0.1;
      if (st === 1) { if (d < FLEE[MARM] * 2 + (i % 3) * 0.9 || h || wet) { q[o + 1] = 5; q[o + 6] = 0; } const eat = d > 20 && (t + i * 5) % 17 > 11; if (Math.sin(t * 0.8 + i * 2) > 0.88) q[o + 5] += dt * 1.8; if (eat) { pitch = 1.2; y += 0.07; } sc = Math.min(1, 0.2 + t * 1.6); } else if (st === 5) { const u = Math.min(1, t / 0.45); pitch = u * 1.1; y -= u * 0.62; if (u >= 1) { q[o + 1] = 6; q[o + 6] = 0; } } else { if (t > 24 + (i % 5) * 3 && d > 11.2 && !h && !wet) { q[o + 1] = 1; q[o + 6] = 0; } continue; }
    } else { // perdrix et corneilles au sol : elles marchent en piochant ; l'homme en vue, la perdrix se tapit
      y = ground(ctx, s, q[o + 2], q[o + 4]); const calm = sp === CROW || d > FLEE[sp] * 3.4, step = calm && Math.sin(t * 0.9 + i * 1.7) > 0.2, nx = q[o + 2] + Math.sin(yaw) * 0.3 * dt, nz = q[o + 4] + Math.cos(yaw) * 0.3 * dt;
      if (step) { if (free(s, nx, nz)) { q[o + 2] = nx; q[o + 4] = nz; y += Math.abs(Math.sin(t * 9 + i)) * 0.012; } else q[o + 5] += dt * 2; } else if (calm) fly = Math.sin(t * 5 + i * 2) > 0.1 ? -1 : 0; if (sp === PART && calm) q[o + 5] = turn(yaw, q[o + 8], dt * 0.2); else if (Math.sin(t * 0.4 + i) > 0.9) q[o + 5] += dt; if (!calm) y -= 0.035;
    }
    q[o + 3] = y; if (d < 26 && sc > 0.2) herd.shade(M, q[o + 2], q[o + 4], sp === RAPT ? 0.85 : sp === PART ? 0.2 : sp === MARM ? 0.26 : st === 1 ? 0.28 : 0.4);
    herd.put(M, sp - 1, q[o + 2], y, q[o + 4], yaw, pitch, roll, sc, flap, fold, fly, q[o + 11]);
  }
  if (bandOn) band(G, px, pz, dt); herd.end(M);
}

// Chaque image : p = héros. Rend ce qui vit à l'écran { partridges, raptors, marmots, crows, choughs } (objet réutilisé ; tests, balade).
export function stepOpenGfx(ctx, s, p, dt) {
  if (!ctx.scene || !s.grid) return null;
  const G = ctx.smallOpen || build(ctx), h = smallAt.hour(s.minute), indoor = (getCell(s.grid, p.gridX, p.gridY) & 15) === 8, E = G.out;
  G.t += dt; G.time += dt;
  if (G.t > ((ctx.tier | 0) > 0 ? 0.33 : 0.66)) { G.t = 0; if (!indoor && h < 2) for (let j = 0; j < 3; j++) spawn(ctx, G, s, p); }
  beasts(ctx, G, s, p.gridX * 2, p.gridY * 2, dt, h);
  let m = 0; for (let i = 0; i < N; i++) if (G.q[i * C] === MARM && G.q[i * C + 1] !== 6) m++;
  E.partridges = count(G.q, PART); E.raptors = count(G.q, RAPT); E.marmots = m; E.crows = count(G.q, CROW); E.choughs = count(G.q, CHOU); return E;
}
