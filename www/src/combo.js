// www/src/combo.js — Enchaînements et coups du corps entier (pur : 0 Three, 0 DOM, 0 aléa ; s.combat n'est jamais sauvegardé).
// Chaque famille d'armes (fight_style.famOf) a ses enchaînements : un-deux puis crochet et uppercut pour les poings, taille puis
// pointe puis moulinet pour la lame, écraser puis faucher pour la masse, piquer puis frapper du talon pour la hampe. Le rang du jour
// (knack.rankOf) dit combien de coups s'enchaînent : deux pour le novice, trois pour le manieur, quatre dès doué, et le dernier est le
// finisseur ; la fente, le moulinet et le pied circulaire ne viennent qu'aux doués. Un coup qui suit un coup porté sur la même cible,
// dans le même tour, trouve l'autre en retard (+précision) ; le finisseur appuie (+dégâts) ; un coup manqué casse l'enchaînement.
// On ne frappe pas qu'avec l'arme (LIMB) : pied, genou, coude, pommeau ou talon de hampe, bouclier ; ces coups ne coupent pas,
// ils sonnent et déséquilibrent (combat_body.stun : PA perdus, cible plus facile au coup suivant). Pendant un tel coup,
// combat_body.armOf rend le membre au lieu de l'arme (armOf.use, posé par withLimb) : dégâts, armure, KO, recul suivent seuls.
// Le héros les a dans la silhouette (ui_anatomy.js) ; le PNJ les tire de ses enchaînements (combo_ai.js) ; fight_fx.js joue « clip ».
import { getNpc, hash2D } from './state.js';
import { armOf, limp, stun } from './combat_body.js';
import { rankOf } from './knack.js';
import { famOf, zoneOf } from './fight_style.js';
import { guardOf } from './combat_guard.js';

export const COMBO = Object.freeze({ acc: 6, accMax: 18, fin: 1.25, cap: [2, 2, 3, 4, 4], aim: 45, elite: 3 });
const L = (base, dmg, acc, ap, zone, stagger) => Object.freeze({ base, mat: 'flesh', dmg, acc, ap, range: 1, pen: 0, sever: 0, grams: 0, ammo: null, part: 'none', limb: 1, zone, stagger });
export const LIMB = Object.freeze({ kick: L('kick', 8, 0, 3, 't', 1), knee: L('knee', 7, 5, 2, 't', 1), elbow: L('elbow', 6, 8, 2, 'h', 0), pommel: L('pommel', 8, 5, 2, 'h', 1), bash: L('bash', 8, 5, 3, 't', 1) });
export const LIMB_FR = Object.freeze({ kick: 'Pied', knee: 'Genou', elbow: 'Coude', pommel: 'Pommeau', bash: 'Bouclier' });

// Enchaînements : « clip:zone[:membre] » (zone h tête, t buste, l jambes).
const CH = {
  fists: ['jab:h cross:h hook_l:h uppercut:h', 'jab:h body_blow:t hook_r:h knee_strike:t:knee', 'punch_r:t elbow_strike:h:elbow kick:t:kick', 'jab:h kick_low:l:kick cross:h kick_round:h:kick'],
  dagger: ['stab:t stab_twin:t slash_back:h elbow_strike:h:elbow', 'slash_rise:t stab:t knee_strike:t:knee stab_twin:t', 'stab:t kick:t:kick slash_back:h lunge_thrust:t'],
  blade: ['slash_back:t chop_down:h thrust:t spin_slash:t', 'attack_sword:t slash_rise:t pommel_strike:h:pommel lunge_thrust:t', 'thrust:t slash_low:l kick:t:kick chop_down:h', 'slash_rise:t shield_bash:t:bash chop_down:h lunge_thrust:t'],
  heavy: ['attack_axe:t overhead:h kick:t:kick sweep_heavy:l', 'chop_down:h sweep_heavy:l pommel_strike:h:pommel overhead:h', 'slash_back:t shield_bash:t:bash overhead:h kick_low:l:kick'],
  pole: ['thrust:t attack_spear:h staff_butt:t:pommel thrust_low:l', 'thrust:t thrust_low:l lunge_thrust:t kick:t:kick', 'attack_spear:t shield_bash:t:bash thrust:h lunge_thrust:t'],
  staff: ['staff_swing:h staff_butt:t:pommel staff_sweep:l staff_swing:h', 'thrust:t staff_swing:h kick:t:kick staff_sweep:l'],
  ranged: ['kick:t:kick elbow_strike:h:elbow']
};
const STEPS = {}; for (const f in CH) STEPS[f] = CH[f].map((c) => c.split(' ').map((x) => x.split(':')));
const ELITE = /^(spin_slash|kick_round|lunge_thrust)$/, SUB = { spin_slash: 'slash_back', kick_round: 'kick', lunge_thrust: 'thrust' };
const ZONE = { head: 'h', torso: 't', legs: 'l' };

// Arme tenue (jamais le membre en cours : armOf.use écarté le temps de la lire).
export function weaponBase(s, i) { const U = armOf.use; armOf.use = null; const b = armOf(s, i).base; armOf.use = U; return b; }
// Membres dont i peut se servir maintenant.
export function limbOk(s, i, k) {
  const n = getNpc(s, i, {}); if (!LIMB[k] || n.bitFlags & 256 || (n.ageLife & 7) < 2) return false; // ni bête ni enfant
  if (k === 'kick' || k === 'knee') return limp(s, i) < 2; // jambe perdue ou cassée : pas de coup de pied
  if (k === 'elbow') return (n.injuryFlags & 3) !== 3;
  if (k === 'pommel') { const f = famOf(weaponBase(s, i)); return f !== 'fists' && f !== 'ranged'; }
  return !!guardOf(s, i).shield; // bash : un bouclier au bras
}
export const limbsOf = (s, i) => Object.keys(LIMB).filter((k) => limbOk(s, i, k));

// Le geste d'un coup de membre selon la zone visée.
export function limbClip(k, zone, fam) {
  if (k === 'kick') return zone === 'l' ? 'kick_low' : zone === 'h' ? 'kick_round' : 'kick';
  if (k === 'pommel') return fam === 'pole' || fam === 'staff' ? 'staff_butt' : 'pommel_strike';
  return { knee: 'knee_strike', elbow: 'elbow_strike', bash: 'shield_bash' }[k] || null;
}

// Joue fn avec le membre « act.limb » à la place de l'arme ; no : réponse si ce membre n'est pas disponible.
export function withLimb(s, i, act, fn, no) {
  const w = act && act.limb ? LIMB[act.limb] : null; if (!w) return fn();
  if (!limbOk(s, i, act.limb)) return no;
  const U = armOf.use; armOf.use = { i, w }; try { return fn(); } finally { armOf.use = U; }
}

const tick = (cb) => (!cb ? 0 : cb.br ? -1 : cb.round * 64 + cb.turn); // au Souffle (sf_core.js) l'enchaînement court d'un souffle à l'autre, tant qu'il touche
// Prochain coup de a sur t : { clip, zone, limb, n (coups déjà portés à la suite), fin, cap, rank, fam }.
export function comboNext(s, a, t, out = {}) {
  const cb = s.combat, tk = tick(cb), rec = cb && cb.cmb && cb.cmb[a], fam = famOf(weaponBase(s, a));
  const r = a >= 0 && a < s.npcCount ? rankOf(s, a) : 2, cap = COMBO.cap[r] || 2, n = rec && rec.t === t && rec.k === tk ? rec.n : 0;
  const L0 = STEPS[fam] || STEPS.fists, ch = L0[(hash2D(a * 31 + t, (cb ? (cb.br ? 0 : cb.round) : s.tick >>> 6) ^ 0x5bd1) >>> 0) % L0.length], i = n % cap;
  let [clip, zone, limb] = ch[Math.min(i, ch.length - 1)];
  if (ELITE.test(clip) && r < COMBO.elite) { clip = SUB[clip]; if (limb === 'kick') zone = 't'; }
  if (limb && !limbOk(s, a, limb)) { clip = null; limb = null; } // pas de bouclier, jambe cassée : un coup de l'arme à la place
  out.clip = clip; out.zone = zone; out.limb = limb || null; out.n = n; out.fin = n > 0 && i === cap - 1; out.cap = cap; out.rank = r; out.fam = fam;
  return out;
}

// Précision et dégâts du coup qui s'enchaîne (combat.previewAction). res.chain : rang du coup dans la série (res.combo : attaque combinée d'escouade) (1 = le premier).
const C0 = {};
export function comboMods(s, a, t, res) {
  if (armOf(s, a).range > 1) return res; // le tir ne s'enchaîne pas : chaque flèche se vise
  const c = comboNext(s, a, t, C0); res.chain = c.n + 1; if (!c.n) return res;
  const b = Math.min(COMBO.accMax, COMBO.acc * c.n); res.hit = Math.min(95, res.hit + b); res.notes.push(`Enchaînement +${b}`);
  if (c.fin) { res.min = Math.round(res.min * COMBO.fin); res.max = Math.round(res.max * COMBO.fin); res.fin = 1; res.notes.push('Coup final'); }
  return res;
}

// Après le coup (combat.execAction, juste après l'événement « hit » ou « miss ») : l'événement dit quel geste jouer, la série avance
// ou se casse, un coup de membre qui porte déséquilibre. Événement « combo » dès le 2e coup porté à la suite.
const C1 = {};
export function comboAfter(s, a, t, act, hit, dmg) {
  const c = comboNext(s, a, t, C1), e = s.events[s.events.length - 1], z = ZONE[zoneOf(act.part)], lk = act.limb || null;
  if (e && (e.t === 'hit' || e.t === 'miss') && e.a === a) {
    e.clip = lk ? limbClip(lk, z, c.fam) : !c.limb && c.clip && c.zone === z ? c.clip : null; e.cn = c.n + 1; if (c.fin) e.fin = 1; if (lk) e.limb = lk;
  }
  const cb = s.combat; if (!cb) return c;
  if (armOf(s, a).range > 1) { if (cb.cmb) cb.cmb[a] = null; return c; }
  const R = cb.cmb || (cb.cmb = {});
  R[a] = hit ? { t, n: c.fin ? 0 : c.n + 1, k: tick(cb) } : null;
  if (hit && dmg > 0 && lk && LIMB[lk].stagger) stun(s, t, 1);
  if (hit && c.n >= 1) s.events.push({ t: 'combo', a, d: t, n: c.n + 1, fin: c.fin ? 1 : 0, limb: lk, tick: s.tick });
  return c;
}
