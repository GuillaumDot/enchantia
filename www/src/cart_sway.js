// www/src/cart_sway.js — Le poids de la caisse d'une charrette (pur, 0 DOM/Three ni aléa) : posée sur son essieu comme sur des ressorts,
// elle s'incline vers l'extérieur du virage, pique du nez au freinage, se cabre un peu au départ, et chaque pierre, ornière ou planche
// lui donne une secousse qui s'amortit. Pleine, elle répond plus lentement et moins fort ; à l'arrêt, elle se balance puis se tait.
import { hash2D } from './state.js';

export const SWAY = Object.freeze({ k: 74, damp: 0.3, roll: 0.02, pitch: 0.013, kick: [0.2, 0.1, 0.12], max: [0.09, 0.06, 0.05] }); // raideur (1/s²), amorti (part du critique), rad par m/s² de côté, d'avant ; secousse : roulis, tangage (rad/s), hauteur (m/s) ; bornes
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, m) => (v > m ? m : v < -m ? -m : v);

// Une image : S = { r, rv, p, pv, y, yv, yaw, v, l, next, n } (roulis, tangage, hauteur et leurs vitesses), v0 = vitesse le long de la
// caisse (m/s), yaw = son cap, kg = son poids, rough = rudesse du sol (0,6 pavé à 1,4 boue). Mute S.
export function sway(S, id, v0, yaw, kg, rough, dt) {
  dt = Math.min(dt, 0.2); const v = clamp(v0, 7), f = Math.min(1, dt * 8), a = (v - S.v) * 8, w = clamp(wrap(yaw - S.yaw) / dt, 3), m = 1 / (1 + Math.max(0, kg - 240) / 1100); S.yaw = yaw; S.v += (v - S.v) * f; S.l += (w * v - S.l) * f;
  S.next -= Math.abs(v) * dt;
  if (S.next <= 0) { const h = hash2D(id, S.n++, 0x5a7) >>> 0, e = rough * (0.3 + ((h >>> 8) & 255) / 364) * Math.min(1.3, Math.abs(v) / 1.7) * m; S.next = 0.4 + (h & 255) / 190; S.rv += ((h >>> 16) & 1 ? e : -e) * SWAY.kick[0]; S.pv += ((h >>> 17) & 1 ? e : -e) * SWAY.kick[1]; S.yv += e * SWAY.kick[2]; } // une pierre sous une roue
  const K = SWAY.k * (0.55 + 0.45 * m), c = 2 * SWAY.damp * Math.sqrt(K), rT = clamp(S.l * SWAY.roll, 0.05), pT = clamp(-a * SWAY.pitch, 0.035);
  for (let r = dt; r > 1e-5; r -= 0.02) { const h = Math.min(r, 0.02); S.rv += ((rT - S.r) * K - S.rv * c) * h; S.r = clamp(S.r + S.rv * h, SWAY.max[0]); S.pv += ((pT - S.p) * K * 1.3 - S.pv * c * 1.2) * h; S.p = clamp(S.p + S.pv * h, SWAY.max[1]); S.yv += (-S.y * K * 2 - S.yv * c * 1.5) * h; S.y = clamp(S.y + S.yv * h, SWAY.max[2]); }
  return S;
}
