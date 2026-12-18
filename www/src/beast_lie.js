// www/src/beast_lie.js — Règles pures des gestes de bêtes P2 (headless : ni rendu ni état du monde ; lues par beast_rest.js et
// beast_groom.js). Se coucher et se relever en deux temps : la vache, le cheval, le cerf plient d'abord les antérieurs (0,8 s) puis
// les postérieurs (0,8 s) et se relèvent par l'arrière (0,7 + 0,7 s) ; le loup, le chien, le renard, le lynx, l'ours s'assoient
// d'abord (0,4 s) puis glissent l'avant (0,6 s) et se relèvent par l'avant. Un geste commencé va jusqu'au bout, sauf l'alerte :
// relevé d'urgence en 0,6 s. Les rendez-vous d'un geste d'attente (toilette, flair, s'ébrouer, révérence, soumission) tombent une
// fois par créneau, à une place tirée de l'être et du créneau : sans état, le même à chaque image.
import { hash2D } from './state.js';

const CAN = /^(wolf|hound|fox|lynx|bear|ghoul)$/;
export const BLIE = Object.freeze({ ung: { dn: [0.8, 0.8], up: [0.7, 0.7] }, can: { dn: [0.4, 0.6], up: [0.4, 0.4] }, urgent: 0.6, pitch: 0.28, tilt: 0.6 });
// Gestes d'attente et de rencontre (s, rad, m) : toilette, flair du vent, s'ébrouer sous la pluie, jeux des petits, soumission, domptage.
export const BP2 = Object.freeze({
  lick: { idle: 6, slot: 12, d: 1.5, yaw: 0.6, pitch: 0.45, roll: 0.1, hz: 3, a: 0.05 },
  sniff: { slot: 16, d: 1.3, pitch: -0.3, yaw: 0.9, hz: 6, a: 0.02, prey: 30, cone: 1.05, hold: 2, again: 6 },
  shake: { slot: 28, d: 0.7 },
  play: { slot: 3, bow: 0.6, near: 4, watch: 10, pitch: 0.25, knee: 0.6, hip: 0.5, look: 0.9 },
  sub: { slot: 30, hold: [2, 5], near: 3, y: 0.1, pitch: 0.2, head: 0.6, turn: 0.5, tail: 0.6 },
  tame: { back: 0.4, sniff: 0.6, dz: 0.25, hz: 6, a: 0.025 },
  fade: 6
});
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export const canid = (kind) => CAN.test(kind || '');
export const lieNew = () => ({ f: 0, r: 0, ph: 0, t: 0, a: 0, b: 0 });

// Un pas du coucher : want (veut être couché), urgent (alerte : debout tout de suite). L.f / L.r : poids couché de l'avant, de l'arrière.
export function lieStep(L, kind, want, urgent, dt) {
  if (urgent && (L.f > 0 || L.r > 0)) { const k = dt / BLIE.urgent; L.f = Math.max(0, L.f - k); L.r = Math.max(0, L.r - k); L.ph = 0; return L; }
  if (L.ph === 0) {
    if (want && (L.f < 1 || L.r < 1)) { L.ph = 1; L.t = 0; } else if (!want && (L.f > 0 || L.r > 0)) { L.ph = 2; L.t = 0; } else return L;
    const T = canid(kind) ? BLIE.can : BLIE.ung, d = L.ph === 1 ? T.dn : T.up; L.a = d[0]; L.b = d[1];
  }
  L.t += dt; const x = sm(0, 1, L.t / L.a), y = sm(0, 1, (L.t - L.a) / L.b), c = canid(kind);
  if (L.ph === 1) { if (c) { L.r = Math.max(L.r, x); L.f = Math.max(L.f, y); } else { L.f = Math.max(L.f, x); L.r = Math.max(L.r, y); } } // l'avant d'abord (sabots), l'arrière d'abord (pattes)
  else if (c) { L.f = Math.min(L.f, 1 - x); L.r = Math.min(L.r, 1 - y); } else { L.r = Math.min(L.r, 1 - x); L.f = Math.min(L.f, 1 - y); }
  if (L.t >= L.a + L.b) { const dn = L.ph === 1; L.ph = 0; L.f = L.r = dn ? 1 : 0; }
  return L;
}
// Tangage du tronc pendant la bascule (avant plus bas : +), borné.
export const lieTilt = (L) => Math.max(-BLIE.pitch, Math.min(BLIE.pitch, (L.f - L.r) * BLIE.tilt));

// Le geste d'un créneau de slot s qui dure d s : 0 hors du geste, 1 au plein (montée et descente douces). seed : l'être.
export function cueAt(seed, t, slot, d, salt = 0) {
  if (!(t >= 0)) return 0; const k = Math.floor(t / slot), off = ((hash2D(seed | 0, k, 0xB2 + salt) >>> 0) % 1000) / 1000 * Math.max(0, slot - d);
  const x = (t - k * slot - off) / d; return x <= 0 || x >= 1 ? 0 : sm(0, 0.2, x) * (1 - sm(0.8, 1, x));
}
// Durée tenue d'une soumission (2 à 5 s) pour l'être et son créneau.
export const subHold = (seed, k) => BP2.sub.hold[0] + ((hash2D(seed | 0, k, 0x5B) >>> 0) % 1000) / 1000 * (BP2.sub.hold[1] - BP2.sub.hold[0]);
// Une source (dx, dz depuis la bête) est-elle au vent (d'où souffle le vent, wx, wz : vers où il souffle) ?
export function upwind(dx, dz, wx, wz, cone = BP2.sniff.cone) {
  const d = Math.hypot(dx, dz), w = Math.hypot(wx, wz); if (d < 1e-6 || w < 1e-6) return false;
  return Math.acos(Math.max(-1, Math.min(1, -(dx * wx + dz * wz) / (d * w)))) <= cone;
}
