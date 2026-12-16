// www/src/arm_heft.js — Le poids de ce qu'on tient, et ce que fait le coup selon l'endroit de l'objet qui touche (pur : 0 Three, 0 DOM,
// 0 aléa ; rien n'est sauvegardé). arm_parts.js dit de quoi l'objet est fait ; ici on dit ce que ça change pour celui qui le tient.
//  - Maniement (handleOf) : ce que l'objet coûte à mouvoir (H = kg × bras de levier) contre la force du bras (heft.forceOf). Chaque arme
//    est réglée pour sa matière d'origine dans un bras ordinaire (HEFT.force) : là, rien ne change. Plus lourde pour ce bras-là (bras
//    faible, bronze), elle part moins juste, essouffle, et quand c'est trop coûte un PA de plus ; une arme d'une main trop lourde se
//    prend à deux mains si l'autre est libre (visible : gfx_grip). Plus légère (bras fort, astracier), elle se place mieux. Le bois est
//    vif : il revient plus vite, le coup qui en suit un autre coûte un PA de moins (tant qu'il n'est pas lourd pour ce bras) ; mais il
//    frappe moins fort (data_gear), ne tranche pas, et l'armure l'arrête mieux.
//    Une dague ne pèse à personne, une masse d'armes pèse à presque tous : l'effet grandit avec le poids de l'arme (amp).
//  - Le coup (heftMods, appelé par combat_blow.blowMods à chaque aperçu) : le geste de l'enchaînement dit quelle zone touche (taille =
//    fil, estoc = pointe, pommeau, talon, umbo du bouclier) ; la zone dit le genre du coup contre l'armure (une épée qui pique passe
//    mieux la maille qu'une épée qui taille) et sa part des dégâts ; le pommeau et le bouclier frappent selon leur poids et leur matière.
// Lu par combat_blow (armure, fatigue, recul, entaille, assommer), combat_body (trancher), ui_combat (aperçu), gfx_grip et fight_fx.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { forceOf } from './heft.js';
import { armOf as armInfo } from './arms.js';
import { armOf } from './combat_body.js';
import { guardOf } from './combat_guard.js';
import { comboNext } from './combo.js';
import { zoneOf as bodyZone } from './fight_style.js';
import { partsOf, matterOf, strikeOf, MATTER } from './arm_parts.js';

const C = MATH_CAPS, FL = C.FLAGS, N = {}, M0 = {}, H0 = {}, C0 = {}, S0 = {}, ZN = { head: 'h', torso: 't', legs: 'l' };
// force : bras ordinaire ; band : en deçà, rien ne se sent ; acc : points de précision par cran ; slow : trop lourd (PA +1, deux mains) ;
// tired : essouffle ; two : ce que rend la seconde main ; rate : vitesse du geste par cran ; ref : H d'une arme moyenne (amp = 1).
export const HEFT = Object.freeze({ force: 55, band: 0.3, acc: 5, accMax: 8, slow: -0.8, tired: -0.4, two: 0.5, rate: 0.1, ref: 0.9, lag: 0.05, lagMax: 0.14, droop: 0.22 });
const clamp = (lo, hi, v) => (v < lo ? lo : v > hi ? hi : v);
export const HEFT_FR = Object.freeze({ slow: 'trop lourd pour ce bras', heavy: 'lourd en main', quick: 'vif en main', light: 'léger en main' });

// L'autre main est-elle libre (ni bouclier, ni bras perdu) ?
function freeOff(s, i, n) { return !(n.injuryFlags & 3) && !guardOf(s, i).shield; }

// Maniement de l'objet `key` (clé, ou anatomie partsOf) par i : { kg, H, h (crans : < 0 lourd pour lui, > 0 léger), acc, ap (PA en plus),
// tired, rate (vitesse du geste), quick (bois vif : PA en moins sur le coup enchaîné), two (pris à deux mains), tau (s : retard de l'objet sur la main), droop (rad : la pointe tombe), word }.
export function handleOf(s, i, key, out = {}) {
  const P = typeof key === 'string' ? partsOf(key) : key, n = s && i >= 0 && i < s.npcCount ? getNpc(s, i, N) : null;
  out.kg = P ? P.kg : 0; out.H = P ? P.H : 0; out.h = 0; out.acc = 0; out.ap = 0; out.tired = 0; out.rate = 1; out.quick = 0; out.two = 0; out.tau = 0; out.droop = 0; out.word = '';
  if (!P || !n || P.shot || !(P.kg > 0) || n.bitFlags & FL.BEAST) return out;
  const R = partsOf(P.base + '_iron') || P, F = Math.max(10, forceOf(s, i)), amp = clamp(0.35, 1.6, R.H / HEFT.ref), a = armInfo(P.key);
  let h = clamp(-2, 2, -Math.log2((P.H / Math.max(0.05, R.H)) * (HEFT.force / F)) * amp);
  if (h <= HEFT.slow && a && a.kind === 'weapon' && !a.two && freeOff(s, i, n)) { out.two = 1; h += HEFT.two; } // la seconde main vient aider
  if (Math.abs(h) < HEFT.band) h = 0;
  out.h = Math.round(h * 100) / 100; out.acc = clamp(-HEFT.accMax, HEFT.accMax, Math.round(h * HEFT.acc));
  out.quick = a && a.kind === 'weapon' && matterOf(P.key, M0).quick && h > HEFT.tired ? 1 : 0;
  out.ap = h <= HEFT.slow ? 1 : 0; out.tired = h < -1 ? 2 : h < HEFT.tired ? 1 : 0;
  out.rate = clamp(0.72, 1.25, 1 + h * HEFT.rate + out.quick * 0.08);
  const q = (P.H / HEFT.ref) * (HEFT.force / F), tau = Math.min(HEFT.lagMax, HEFT.lag * q); out.tau = tau < 0.02 ? 0 : tau; out.droop = clamp(0, 0.35, -h * HEFT.droop);
  out.word = h <= HEFT.slow ? HEFT_FR.slow : h < HEFT.tired ? HEFT_FR.heavy : out.quick ? HEFT_FR.quick : h >= 0.4 ? HEFT_FR.light : '';
  return out;
}
// Maniement de ce que i tient maintenant (arme équipée) ; l'objet tenu sans être une arme (torche, outil) : handleOf(s, i, partsOf.tool(k)).
handleOf.held = (s, i, out = {}) => handleOf(s, i, partsOf.key(heldOf(s, i)), out);

// L'arme tenue par a (jamais le membre en cours : armOf.use écarté le temps de la lire).
function heldOf(s, a) { const U = armOf.use; armOf.use = null; const w = armOf(s, a); armOf.use = U; return w; }
const sq = (x) => Math.sqrt(Math.max(0, x));

// Aperçu d'un coup de a sur t à l'endroit `part` avec l'arme effective w (arme, membre ou crocs) : zone qui touche, genre, part des
// dégâts, maniement. Modifie res (min, max, hit) et pose res.zone, zoneFr, mat, heft, heftFr, apHeft, dull. Rend le coup
// ({ kind, dull, … } de arm_parts.strikeOf) ou null quand la règle d'avant suffit (pied, genou, coude, crocs).
export function heftMods(s, a, t, w, res, part = 0) {
  res.zone = ''; res.zoneFr = ''; res.mat = ''; res.heft = 0; res.heftFr = ''; res.apHeft = 0; res.dull = 0;
  if (!w || w.nat || w.base === 'hook' || w.range > 1) { strikeOf.note(a, t, s.tick, w ? w.base : '', null); return null; }
  let key = '', clip = null, k = 1, hd = null;
  if (w.limb) {
    if (w.base === 'pommel') { key = partsOf.key(heldOf(s, a)); clip = 'pommel_strike'; }
    else if (w.base === 'bash') { const g = guardOf(s, a).shield; key = g ? g.key : ''; clip = 'shield_bash'; }
    const P = partsOf(key); if (!P) { strikeOf.note(a, t, s.tick, w.base, null); return null; }
    const st = strikeOf(key, clip, S0), ref = w.base === 'bash' ? 2.4 : 1.4, zk = w.base === 'bash' ? st.k : Math.min(1.2, st.k / 0.35);
    k = clamp(0.6, 1.5, sq(P.kg / ref) * (0.7 + 0.3 * st.hard) * zk); st.kind = 'blunt'; st.dull = 0; // le poids et la matière de ce qui cogne
    res.min = Math.max(1, Math.round(res.min * k)); res.max = Math.max(res.min, Math.round(res.max * k));
    res.zone = st.z; res.zoneFr = st.fr; res.mat = st.mat; strikeOf.note(a, t, s.tick, w.base, st, 0); return st;
  }
  key = partsOf.key(w); const P = partsOf(key); if (!P) { strikeOf.note(a, t, s.tick, w.base, null); return null; }
  const c = comboNext(s, a, t, C0); if (!c.limb && c.clip && c.zone === ZN[bodyZone(part)]) clip = c.clip; // le geste qui sera joué (combo.comboAfter)
  const st = strikeOf(key, clip, S0); k = st.k; hd = handleOf(s, a, P, H0);
  if (k !== 1) { res.min = Math.max(1, Math.round(res.min * k)); res.max = Math.max(res.min, Math.round(res.max * k)); }
  if (hd.acc) res.hit = clamp(C.ACC_MIN, C.ACC_MAX, res.hit + hd.acc);
  res.zone = st.z; res.zoneFr = st.fr; res.mat = st.mat; res.heft = hd.h; res.heftFr = hd.word; res.apHeft = hd.ap - (hd.quick && c.n > 0 ? 1 : 0); res.dull = st.dull;
  strikeOf.note(a, t, s.tick, w.base, st, hd.tired); return st;
}

// Une ligne pour l'aperçu (ui_combat) : « Pointe · fer · lourd en main » ; '' si rien à dire.
export function heftLine(res) {
  if (!res || !res.zone) return '';
  const m = MATTER[res.mat], L = [res.zoneFr + (res.dull ? (res.kind === 'thrust' ? ' (perce mal)' : ' (ne tranche pas)') : '')]; if (m && res.mat !== 'flesh') L.push(m.fr); if (res.heftFr) L.push(res.heftFr);
  return L.join(' · ');
}
