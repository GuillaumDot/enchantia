// www/src/brag.js — Règles pures de l'intimidation et du poids de l'arme (combat P3, lues par brag_fx.js ; 0 DOM/aléa) :
//  - intimider (au début du combat, quand on tente d'intimider, quand on enrage, quand on tient tête) : 1,6 s, le torse se gonfle
//    (Chest −0,1 rad, en 0,25 s), un pas de 35 cm vers l'autre en 0,35 s, tenu, puis rendu dans les 0,5 dernières secondes ; le regard
//    tenu sur lui (pri 2, pas d'aversion) ; l'arme en main, il la lève (raise_blade pressé à 1,5) ;
//  - l'arme qui pèse : arme lourde pour ce bras (arm_heft : h < HEFT.tired), en garde depuis 3 s, toutes les 4 à 8 s : la pointe
//    s'abaisse de 0,15 rad (0,6 s), reste 0,3 s, puis remonte d'un effort (0,5 s) pendant que l'épaule roule (0,08 rad).
import { hash2D } from './state.js';

export const BRAG = Object.freeze({
  show: Object.freeze({ T: 1.6, step: 0.35, go: 0.35, back: 0.5, puff: -0.1, ramp: 0.25, rate: 1.5 }),
  heavy: Object.freeze({ guard: 3, gap: [4, 8], drop: 0.15, sag: 0.6, hold: 0.3, lift: 0.5, roll: 0.08, fade: 0.15 })
});
const sm = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

// Une attente tirée de l'être (seed) et du rang k, entre a et b secondes.
export const bragGap = (seed, k, a, b) => a + (((hash2D(seed | 0, k | 0, 0xB4A) >>> 0) % 1000) / 1000) * (b - a);

// Intimidation au temps t : f (0..1 du pas fait), w (0..1 du torse gonflé), done.
export function showAt(t, out) {
  const P = BRAG.show, b = P.T - P.back;
  out.f = t < b ? sm(t / P.go) : 1 - sm((t - b) / P.back);
  out.w = Math.max(0, Math.min(1, t / P.ramp, (P.T - t) / P.ramp)); out.done = t >= P.T; return out;
}

// Poids de l'arme au temps t du cycle : d (0..1 de la pointe abaissée), roll (rad, l'épaule qui roule à l'effort), done.
export function weightAt(t, out) {
  const P = BRAG.heavy, a = P.sag, b = a + P.hold, c = b + P.lift, x = (t - b) / P.lift;
  out.d = t < a ? sm(t / a) : t < b ? 1 : t < c ? 1 - sm(x) : 0;
  out.roll = t > b && t < c ? P.roll * Math.sin(x * Math.PI) : 0; out.done = t >= c; return out;
}
