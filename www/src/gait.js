// www/src/gait.js — La démarche de chacun (pur : ni rendu, ni page, ni aléa). Un corps a une masse : la sienne, celle de son armure
// et de son sac. Plus il pèse, plus il met de temps à prendre de l'élan, à s'arrêter et à tourner ; à pleine allure il décrit un
// arc au lieu de pivoter d'un coup, il ralentit avant un virage serré, et son buste continue sur sa lancée quand les jambes freinent
// (un ressort peu amorti, lu par loco.js). Les vieux et les blessés traînent ; chacun garde sa cadence propre. Lu par loco.js
// (élan, cap, buste) et human_pose.js (appui lourd à chaque pas, roulis des épaules).

export const GAIT = Object.freeze({ acc: 6.2, dec: 10, wacc: 2.7, wdec: 3.5, turn: 2.2, body: 11, kg: 72, lean: 0.022, sway: 0.016, dip: 0.018, hero: 1.55 });
const clamp = (lo, hi, v) => (v < lo ? lo : v > hi ? hi : v);

// kg : corps seul ; load : ce qu'il porte (kg, armure comprise) ; armor : 0-3 (cuir, mailles, plates) ; old, hurt : 0/1 ;
// seed : entier propre à l'être ; hero : la main du joueur répond plus vite (même poids, moins de retard).
export function gaitOf(kg, load, armor, old, hurt, seed, hero, out = {}) {
  const m = clamp(0.55, 2.2, ((kg || GAIT.kg) + (load || 0) * 1.15) / GAIT.kg), drag = 1 + (armor | 0) * 0.08 + (hurt ? 0.25 : 0), age = old ? 0.82 : 1;
  const quick = hero ? GAIT.hero : 1;
  out.m = m;
  out.acc = (GAIT.acc * age * quick) / (Math.pow(m, 0.85) * drag);
  out.dec = GAIT.dec / Math.pow(m, 0.55);
  out.wa = hero ? 0 : clamp(1.9, 3, (GAIT.wacc * age) / (Math.sqrt(m) * drag)); out.wd = clamp(2.6, 4, GAIT.wdec / Math.pow(m, 0.4)); // au pas, sans hâte : l'élan et le frein d'un passant (body_turn.js) ; 0 : le héros n'en a pas
  out.turn = (GAIT.turn * age * quick) / (Math.pow(m, 0.6) * drag);
  out.body = (GAIT.body * (hero ? 1.25 : 1)) / Math.pow(m, 0.35);
  out.lean = GAIT.lean * (0.8 + m * 0.2);
  out.settle = clamp(0.2, 1, 0.35 + m * 0.3); // 1 : le buste ballotte longtemps à l'arrêt
  out.sway = GAIT.sway * m * (hurt ? 1.6 : 1);
  out.dip = GAIT.dip * Math.min(1.8, m * drag);
  out.tempo = 0.93 + ((seed >>> 0) % 15) / 100;
  return out;
}
export const GAIT0 = Object.freeze(gaitOf(GAIT.kg, 0, 0, 0, 0, 7, false));

// Vitesse de virage permise (rad/s) à la vitesse sp (m/s) : à l'arrêt on pivote vite, en course on décrit un arc.
export function turnRate(g, sp) { return g.turn * (1 + 1.8 / (0.35 + Math.max(0, sp))); }

// Vitesse gardée dans un virage selon l'écart de cap da (rad) : rien à 40°, un tiers à angle droit, presque rien en demi-tour.
export function cornerK(da) { const c = Math.cos(Math.min(Math.PI, Math.abs(da))); return c > 0.7 ? 1 : Math.max(0.15, (c + 0.4) / 1.1); }

// Ressort du buste (penché en avant) : il suit la cible lt, dépasse un peu et revient. Retourne la nouvelle inclinaison ; mv.lv tenu ici.
export function leanStep(mv, lt, settle, dt) {
  const k = 60, c = 11 - 5 * settle, h = Math.min(dt, 0.05);
  const lv = mv.lv || 0; mv.lv = lv + ((lt - (mv.lean || 0)) * k - lv * c) * h;
  return clamp(-0.12, 0.2, (mv.lean || 0) + mv.lv * h);
}

// Appui du pas (0-1) à la phase ph (0-1, deux appuis par cycle) : bref à la pose du pied, nul en l'air.
export function stepLoad(ph) { const q = (ph * 2) % 1; return q < 0.22 ? Math.sin((q / 0.22) * Math.PI) : 0; }
