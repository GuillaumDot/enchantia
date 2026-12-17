// www/src/hit_read.js — Encaisser (pur) : les règles que hit_body, stagger_fx et fight_tire mettent en os.
//  - réaction par zone : un ressort amorti par zone touchée (tête, bras, jambe ; le torse est le sursaut d'anim_touch), ζ = 0,6,
//    ω = 18 ; amplitude (tête 0,4, bras 0,4, genou 0,5 pour un coup franc) selon la force du coup (combat_blow, 0-3) et la masse portée du corps (heft.loadedKg) ; armure lourde × 0,6,
//    casque × 0,5 sur la tête, même zone frappée dans les 3 s × 1,25 ; une taille réagit vif, un coup écrasant lourd et 0,05 s plus tard ;
//  - titubation : 1 à 3 vrais pas (un de plus fatigué), chacun 0,6 fois le précédent ;
//  - se relever : blessé (membre atteint ou PV < 35 %), urgent (ennemi au contact ou héros en combat, PV > 50 %), lent sinon
//    (ou fatigue > 190) ;
//  - fatigue de l'échange (u.tire 0-1) : coût de chaque coup, parade, esquive, coup reçu, pas ; récupération 0,08/s hors action.
export const HIT = Object.freeze({ w: 18, z: 0.6, amp: { head: 0.4, arm: 0.4, leg: 0.5 }, plate: 0.6, helm: 0.5, rep: 1.25, hold: 3, kg: 72, max: 0.7,
  step: 0.5, shrink: 0.6, stepT: 0.32, recoil: 0.3, rebound: 0.15, open: 0.15, light: 1.6, slump: 0.16, drop: 0.3, dropT: 0.07 });
export const TIRE = Object.freeze({ blow: 0.06, heavy: 0.1, parry: 0.04, dodge: 0.05, hit: 0.05, move: 0.01, base: 0.3, rec: 0.08, plate: 1.3, fit: 0.7, wound: 1.2, wipe: 0.85, every: 7 });
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

// Ressort amorti 1D (ζ < 1) : s = [x, v] (ou deux cases d'un tableau à partir de i) ; avance de dt par la solution exacte (juste
// et stable à toute cadence d'image). Rend x.
export function spring(s, w, z, dt, i = 0) {
  const a = z * w, wd = w * Math.sqrt(Math.max(1e-4, 1 - z * z)), x = s[i], v = s[i + 1], h = Math.min(Math.max(dt, 0), 0.25);
  const e = Math.exp(-a * h), c = Math.cos(wd * h), n = Math.sin(wd * h), b = (v + a * x) / wd;
  s[i] = e * (x * c + b * n); s[i + 1] = e * (v * c - (a * b + wd * x) * n);
  return s[i];
}
// Vitesse à donner au ressort (ω, ζ) au repos pour que son premier pic vaille 1 rad.
export function kick(w, z) {
  const wd = w * Math.sqrt(Math.max(1e-4, 1 - z * z)), t = Math.atan2(wd, z * w) / wd;
  return 1 / (Math.exp(-z * w * t) * Math.sin(wd * t) / wd);
}

// Amplitude (rad) de la réaction d'une zone (head, arm, leg). f : force (combat_blow 0-3) ; kind : cut, thrust, blunt ;
// o : { ar armure lourde, helm casque, kg masse portée, rep même zone frappée < 3 s }.
export function hitAmp(zone, f, kind, o = {}) {
  const b = HIT.amp[zone]; if (!b) return 0;
  let a = b * clamp(0.5 + 0.5 * (f || 0), 0.5, 1.4) * Math.sqrt(HIT.kg / clamp(o.kg || HIT.kg, 30, 200));
  if (kind === 'blunt') a *= 1.15; if (o.ar) a *= HIT.plate; if (zone === 'head' && o.helm) a *= HIT.helm; if (o.rep) a *= HIT.rep;
  return Math.min(HIT.max, a);
}
// Raideur et retard selon l'arme : une taille claque, une masse écrase et arrive après, une pointe est entre les deux.
export const hitW = (kind) => (kind === 'cut' ? [HIT.w * 1.15, 0] : kind === 'blunt' ? [HIT.w * 0.85, 0.05] : [HIT.w, 0]);
// Zone de la réaction d'une partie visée (combat.js : 1 tête, 2-3 bras, 4-5 jambes, 0 torse) et côté (1 gauche, -1 droit).
export const zoneOf = (part) => [null, 'head', 'arm', 'arm', 'leg', 'leg'][part | 0] || null;
export const sideOf = (part) => ((part | 0) === 2 || (part | 0) === 4 ? 1 : (part | 0) === 3 || (part | 0) === 5 ? -1 : 0);

// Titubation : nombre de pas (k : 0 léger, 1 lourd, 2 renversant ; tire 0-1) et longueur de chacun (m).
export function stepsOf(k, tire = 0) { return Math.min(3, 1 + clamp(k | 0, 0, 2)) + (tire > 0.6 ? 1 : 0); }
export function stepLen(i, k = 1) { return HIT.step * (0.8 + 0.2 * clamp(k | 0, 0, 2)) * Math.pow(HIT.shrink, i); }
// Distance parcourue (m) au temps t d'une titubation de n pas (chaque pas dure HIT.stepT, départ vif, arrivée posée).
export function stepAt(t, n, k = 1) {
  let d = 0; const T = HIT.stepT;
  for (let i = 0; i < n; i++) { const u = clamp((t - i * T) / T, 0, 1); d += stepLen(i, k) * (u * (2 - u)); if (u < 1) break; }
  return d;
}

// Se relever : 'hurt' (get_up_hurt), 'fast' (get_up_fast), '' (get_up). limb : membre atteint ; fat : fatigue 0-255 ;
// urgent : ennemi au contact, ou le héros en plein combat.
export function upOf(hp, maxHp, limb, fat, urgent) {
  const m = Math.max(1, maxHp | 0);
  if (limb || hp < 0.35 * m) return 'hurt';
  if (fat > 190) return '';
  return urgent && hp > 0.5 * m ? 'fast' : '';
}

// Fatigue : coût d'une action (blow, heavy, parry, dodge, hit, move) ; heft 0-1 : arme lourde pour ce bras.
export const tireCost = (key, heft = 0) => (TIRE[key] || 0) * (key === 'blow' ? 1 + 0.5 * clamp(heft, 0, 1) : 1);
// Multiplicateur du corps : armure lourde, grande endurance (ecology.getPhysique > 120), plaie au torse.
export const tireMul = (plate, endurance, wound) => (plate ? TIRE.plate : 1) * (endurance > 120 ? TIRE.fit : 1) * (wound ? TIRE.wound : 1);
// Plancher venu de la fatigue du corps (0-255).
export const tireBase = (fat) => clamp((fat || 0) / 255, 0, 1) * TIRE.base;
// Souffle selon la fatigue : [fréquence (Hz), amplitude (rad)].
export const breathOf = (tire) => [0.45 + 0.45 * clamp(tire, 0, 1), 0.02 + 0.04 * clamp(tire, 0, 1)];
