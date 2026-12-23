// www/src/mastery.js — Ce que la maîtrise change au combat (pur). Un seul point d'entrée, appelé par combat.getMasteryModifiers juste
// avant ses bornes (MATH_CAPS reste le plafond) : la discipline de l'arme tenue (Mêlée ou Tir), l'arme elle-même (facture, vécu,
// pièces de forge), le corps (morphologie), les préparations bues et la cohésion de l'escouade. Rien ici ne lance de dé.
import { MATH_CAPS } from './data_world.js'; import { getNpc } from './state.js';
import { WEAPON_MATRIX } from './data_gear.js';
import { discLevel, D } from './disciplines.js';
import { wielded, weaponBonus } from './weapon_life.js';
import { partMods } from './forge_parts.js';
import { morphOf } from './physique.js';
import { comboMods } from './squad_bonds.js';
import { arcOf } from './combat_react.js'; import { staggered } from './combat_env.js';
import { knackFx, knackDuel, rankOf, RANK_FR, KN } from './knack.js';

const FL = MATH_CAPS.FLAGS, N1 = {}, N2 = {};
// Paliers d'une discipline d'arme : ce que chaque palier franchi apporte pour de bon.
export const MASTERY = Object.freeze({ acc: 0.2, dmg: 1 / 300, crit25: 0.05, pen50: 0.05, ap75: 1, crit100: 0.1, coh: 60, cohAcc: 3, parry: 0.2, dodge: 0.2, dodgeMin: 5 });
export const isRanged = (w) => !!w && !!w.ammo; // une pique (allonge 2, sans munition) reste une arme de mêlée

// Effets encore actifs des préparations d'alchimie (ext.buf = { effet: [puissance, tick de fin] }).
export function buffOf(s, i, k) { const b = s.ext[i] && s.ext[i].buf, x = b && b[k]; return x && x[1] > s.tick ? x[0] : 0; }

export function masteryMods(s, i, weaponKey, w, r) {
  if (s.dv.getUint32(i * 64 + 32, true) & FL.BEAST) return r;
  const L = discLevel(s, i, isRanged(w) ? D.TIR : D.MELEE);
  r.acc += Math.round(L * MASTERY.acc) + knackFx(s, i, weaponKey, 'acc'); r.dmg += Math.round(w.dmg * L * MASTERY.dmg); r.crit += knackFx(s, i, weaponKey, 'crit'); // rang de l'arme tenue (knack.js)
  if (L >= 25) r.crit += MASTERY.crit25;
  if (L >= 50) r.pen += MASTERY.pen50;
  if (L >= 75) r.apRed += MASTERY.ap75;
  if (L >= 100) r.crit += MASTERY.crit100;
  const it = wielded(s, i, weaponKey);
  if (it) {
    const b = weaponBonus(it), p = partMods(weaponKey, it.p | 0);
    r.acc += b.acc + p.acc; r.dmg += b.dmg + Math.round(w.dmg * p.dmg); r.crit += b.crit + p.crit; r.pen += p.pen;
  }
  const m = morphOf(s.dv.getUint8(i * 64 + 58), s.dv.getUint8(i * 64 + 59)); // corps : le colosse cogne, l'émacié tremble
  r.dmg += isRanged(w) ? 0 : m.dmg; r.acc += m.acc; r.fatigueRed += m.wind;
  const ard = buffOf(s, i, 'ardor'), eye = buffOf(s, i, 'eye'), ven = buffOf(s, i, 'venom');
  if (ard) r.dmg += Math.round(w.dmg * ard / 100);
  if (ven) r.crit += ven / 200; // lame enduite de venin
  if (eye) r.acc += eye;
  const e = s.ext[i], hero = s.ext[s.playerIdx];
  if (hero && (i === s.playerIdx || (e && e.follow)) && (hero.coh | 0) >= MASTERY.coh) r.acc += MASTERY.cohAcc; // escouade soudée
  return r;
}

// Parade de celui qui reçoit le coup : la garde de son arme (pièces de forge) et la préparation « écorce ». Jamais plus de 20 %.
export function parryOf(s, t) {
  if (s.dv.getUint32(t * 64 + 32, true) & FL.BEAST) return 0;
  const e = s.ext[t], key = e && e.gear && e.gear.weapon, it = key ? wielded(s, t, key) : null;
  const kn = isRanged(WEAPON_MATRIX[key || 'fists']) ? 0 : knackFx(s, t, key || 'fists', 'parry'); // un doué, un génie dévie d'instinct
  return Math.min(MASTERY.parry, (it && it.p ? partMods(key, it.p).dr : 0) + buffOf(s, t, 'bark') / 100 + kn);
}

// Esquive de t contre a : qui sait se battre, une arme de mêlée en main et l'assaillant sous les yeux, se laisse moins toucher (20 au plus).
duelMods.dodge = function (s, a, t) {
  if (s.dv.getUint32(t * 64 + 32, true) & FL.BEAST) return 0;
  const e = s.ext[t], key = e && e.gear && e.gear.weapon; if (!key || key === 'fists' || isRanged(WEAPON_MATRIX[key])) return 0;
  const v = Math.round(discLevel(s, t, D.MELEE) * MASTERY.dodge); if (v < MASTERY.dodgeMin || staggered(s, t)) return 0;
  return arcOf(s, getNpc(s, a, N1), getNpc(s, t, N2), t) === 2 ? 0 : v;
};

// Après le calcul d'un coup (combat.previewAction) : attaque combinée de l'attaquant, parade du défenseur.
export function duelMods(s, a, t, res) {
  comboMods(s, a, t, res); knackDuel(s, a, t, res); // novice : coups inégaux ; génie : coups sûrs (knack.js)
  if (duelMods.lore) duelMods.lore(s, a, t, res); // la bête qu'on connaît, le brigand dont on sait les ruses (lore.js, posé par memo_tick.js)
  const dg = duelMods.dodge(s, a, t); if (dg) { res.hit = Math.max(MATH_CAPS.ACC_MIN, res.hit - dg); if (res.notes) res.notes.push(`Esquive −${dg}`); }
  const g = parryOf(s, t);
  if (g > 0) { res.min = Math.max(1, Math.floor(res.min * (1 - g))); res.max = Math.max(res.min, Math.floor(res.max * (1 - g))); if (res.notes) res.notes.push(`Parade −${Math.round(g * 100)} %`); }
  return res;
}

// Résumé lisible pour la fiche et l'Atelier : ce que la discipline apporte aujourd'hui avec cette arme.
export function masteryText(s, i, w) {
  const L = discLevel(s, i, isRanged(w) ? D.TIR : D.MELEE), out = [`Précision +${Math.round(L * MASTERY.acc)}`, `Dégâts +${Math.round(w.dmg * L * MASTERY.dmg)}`];
  if (L >= 25) out.push('Critique +5 %'); if (L >= 50) out.push('Pénétration +5 %'); if (L >= 75) out.push('Coup −1 PA'); if (L >= 100) out.push('Critique +10 %');
  const r = rankOf(s, i, w.base || 'fists'); out.push(`Aisance ${RANK_FR[r]}` + (KN.acc[r] ? ` (précision ${KN.acc[r] > 0 ? '+' : ''}${KN.acc[r]})` : '')); // rang de pratique (knack.js)
  return out;
}
