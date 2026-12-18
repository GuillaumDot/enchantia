// www/src/beast_phase.js — Allures des quadrupèdes sans cassure (pur, 0 DOM/Three/aléa). Chaque patte garde UNE phase : son décalage passe
// d'une allure à l'autre par le plus court chemin sur le cercle (pas -> trot -> galop, jamais un mélange de deux patrons opposés qui
// s'annulent) ; part d'appui, amplitude et genou suivent. Les décalages sont recalés pour que ces chemins soient courts (pas latéral,
// trot diagonal 0/3 et 1/2, galop rotatoire) ; la suspension du galop se lit sur les appuis. Bornes du rig (beast_quad, skinning
// rigide) : hanche ±0,75 rad, genou ±1,15 rad ; la suspension (aucun appui : Π (1 - st)) soulève le tronc au galop. Aussi : quand une proie relève la tête pour guetter (watchUp), lu par la simulation
// (eco_hunt : le prédateur qui approche se fige) ET par le rendu (beast_gait : elle lève le museau), au même instant.

// [AvG, AvD, ArG, ArD] : décalage, part d'appui, amplitude de hanche, genou en l'air, rebond (en hauteurs de hanche)
export const BGAIT = Object.freeze([
  { off: [0.25, 0.75, 0, 0.5], duty: 0.62, amp: 0.32, knee: 0.55, bob: 0.02 }, // pas : latéral, quatre temps
  { off: [0.25, 0.75, 0.75, 0.25], duty: 0.5, amp: 0.48, knee: 0.85, bob: 0.035 }, // trot : diagonales ensemble
  { off: [0.5, 0.6, 0.95, 0.05], duty: 0.38, amp: 0.7, knee: 1.05, bob: 0.06 } // galop rotatoire : suspension groupée vers 0,46
]);
export const BPH = Object.freeze({ hip: 0.75, knee: 1.15, lift: 0.06, edge: 0.04, up: 5, brake: 1 / 0.6, watch: [28, 52], wUp: 0.38 });
const half = (d) => d - Math.round(d); // écart sur le cercle, dans [-0,5 ; 0,5]
const DELTA = [0, 1].map((g) => BGAIT[g].off.map((o, i) => half(BGAIT[g + 1].off[i] - o)));
const lerp = (a, b, t) => a + (b - a) * t;

// Allure mêlée de la patte i pour les poids gw [pas, trot, galop] : écrit off (ramené dans [0 ; 1[), duty, amp, knee dans out (réutilisé). t = position sur la
// chaîne pas (0) -> trot (1) -> galop (2).
export function gaitMix(gw, i, out) {
  const sum = gw[0] + gw[1] + gw[2] || 1, t = (gw[1] + 2 * gw[2]) / sum, g = t < 1 ? 0 : 1, f = t - g, A = BGAIT[g], B = BGAIT[g + 1];
  const o = A.off[i] + DELTA[g][i] * f; out.off = o - Math.floor(o); out.duty = lerp(A.duty, B.duty, f); out.amp = lerp(A.amp, B.amp, f); out.knee = lerp(A.knee, B.knee, f); out.bob = lerp(A.bob, B.bob, f);
  return out;
}

// Pose d'une patte à la phase commune ph pour l'allure mêlée M : h (hanche, -1 avant .. 1 arrière, × amp), k (genou en l'air), st (appui
// adouci, 1 = au sol) ; écrit dans out.
export function legAt(ph, M, out) {
  const p = (((ph + M.off) % 1) + 1) % 1, d = M.duty, sw = p < d ? 0 : (p - d) / (1 - d);
  out.h = (p < d ? -1 + (2 * p) / d : 1 - 2 * (0.5 - 0.5 * Math.cos(sw * Math.PI))) * M.amp;
  out.k = Math.sin(sw * Math.PI) * M.knee;
  const e = BPH.edge, inS = p < d, de = inS ? Math.min(p, d - p) : Math.min(p - d, 1 - p); // distance au bord de l'appui
  out.st = 0.5 + (inS ? 0.5 : -0.5) * Math.min(1, de / e);
  return out;
}

// Fréquence de mélange : on monte d'allure vite (0,2-0,3 s), on freine plus lentement (galop -> pas en 0,6 s).
export function gaitRate(want, have, dt) { return Math.min(1, dt * (want < have ? BPH.brake : BPH.up)); }

export const clampHip = (v) => (v > BPH.hip ? BPH.hip : v < -BPH.hip ? -BPH.hip : v);
export const clampKnee = (v) => (v > BPH.knee ? BPH.knee : v < -BPH.knee ? -BPH.knee : v);

// La bête i relève-t-elle la tête pour guetter au tick donné ? Fenêtres de 2,8 à 5,2 s tirées de son indice ; elle guette la part
// wUp × watch (0,2 sanglier .. 1 cerf) de chacune, au début. Pur : la simulation et le rendu le lisent au même instant.
export function watchUp(i, tick, watch = 0.6) {
  const W = BPH.watch, h0 = (Math.imul(i + 0x51ed, 0x2c1b3c6d) >>> 0) % 1000 / 1000, L = Math.round(W[0] + h0 * (W[1] - W[0])), t = tick + Math.round(h0 * L);
  const c = Math.floor(t / L), h = (Math.imul(c * 31 + i, 0x297a2d39) >>> 0) % 1000 / 1000, on = BPH.wUp * watch * (0.7 + 0.6 * h);
  return (t - c * L) / L < on;
}
