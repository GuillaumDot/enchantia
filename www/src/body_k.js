// www/src/body_k.js — Le « profil du corps » que l'animation montre (pur : ni rendu, ni aléa). Calculé pour un être de temps en temps
// (gait_feed.js, toutes les 1,5 s pour les corps proches), jamais à chaque image : sa charge, sa fatigue, son ivresse, son froid, et
// l'état de chaque membre (0 sain, 0,5 éclissé, pilon ou plaie profonde, 1 cassé ou perdu sans prothèse). side : la jambe qui boite
// (-1 gauche, 1 droite, 0 aucune ou les deux). Lu par gait_mods.js (marche chargée, boiterie, fatigue), idle_vary.js, react_fx.js, gait_env.js
// (ivresse, froid) et idle_mood.js (moral bas, maladie).
import { BODY, loadOf } from './body.js';
import { prosOf } from './combat_body.js';

const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const LIMB = [[0, 2], [1, 3], [2, 4], [3, 5]]; // membre i (bras G, bras D, jambe G, jambe D) -> [bit, zone de plaie (wounds.js)]

// État du membre i : lost (injuryFlags), bone / splint (ext), plaie de la zone (ext.mk[0], 2 bits par zone).
export function limbOf(f, e, i) {
  const [b, z] = LIMB[i], lost = (f >> b) & 1;
  if (lost) { const p = prosOf(e, f, b); return p === 3 ? 0.25 : p ? 0.5 : 1; }
  const bone = e ? ((e.bone | 0) >> b) & 1 : 0, spl = e ? ((e.splint | 0) >> b) & 1 : 0;
  if (bone) return spl ? 0.5 : 1;
  const cut = e && e.mk ? ((e.mk[0] | 0) >> (z * 2)) & 3 : 0;
  return cut >= 2 ? 0.5 : 0;
}

// Profil de l'être n (fiche de getNpc) et de son ext e, réécrit dans out (un objet par corps, gardé).
export function bodyKOf(n, e, out = {}) {
  const f = n.injuryFlags | 0;
  const r = (n.carryGrams | 0) > 0 ? loadOf(n).ratio : 0; out.load = r > 0 ? clamp(r) : 0;
  out.tire = clamp(((n.fatigue | 0) - 96) / 159);
  out.drunk = clamp(((n.intox | 0) - BODY.drunk) / 80);
  out.cold = clamp(((n.cold | 0) - BODY.bad) / 100);
  out.low = (n.moral | 0) < 70 ? 1 : 0; out.ill = n.disease & 63; // moral bas (needs.moodOf), gravité d'une maladie (body.illOf)
  out.armL = limbOf(f, e, 0); out.armR = limbOf(f, e, 1); out.legL = limbOf(f, e, 2); out.legR = limbOf(f, e, 3);
  out.side = out.legL > out.legR ? -1 : out.legR > out.legL ? 1 : 0;
  out.limp = Math.max(out.legL, out.legR) * (out.side ? 1 : 0.6);
  out.peg = (f >> 2) & 1 && prosOf(e, f, 2) === 1 ? -1 : (f >> 3) & 1 && prosOf(e, f, 3) === 1 ? 1 : 0; // pilon : genou bloqué, pas en fauchage
  return out;
}
