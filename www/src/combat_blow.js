// www/src/combat_blow.js — Ce que fait vraiment un coup (pur : ni rendu, ni page). Chaque arme frappe d'une façon : elle tranche
// (épée, hache, espadon), elle perce (dague, lance, flèche) ou elle écrase (masse, bâton, poing, pierre). L'armure ne répond pas
// pareil : la maille arrête le tranchant mais pas la masse, la plate dévie la lame et la pointe, le gambeson amortit le choc, la
// chair nue s'ouvre sous le fil. Le poids qu'on porte se paie à chaque geste (précision, souffle, un pas de plus) et rend plus facile
// à toucher. La force d'un coup (masse de l'arme, bras qui la tient, part des PV emportée, contre la masse de celui qui le reçoit)
// fait reculer d'une case, jette à terre ; un coup contondant à la tête assomme, moins sous un bon casque, plus avec un bâton. Le
// tranchant sur un torse sans maille ouvre une entaille qui saigne ; une lame enduite verse son venin ou son somnifère (afflict.js).
// Branché par combat.js : blowMods dans previewAction, afterBlow après chaque coup au but. Événement 'blow' {a, d, f, kind, part,
// ko, back, fell, coat, z, mat, ar} lu par l'animation (impact, recul, chute). La zone de l'objet qui touche, sa matière et son poids dans
// ce bras-là viennent d'arm_heft.js : le fil taille, la pointe perce, le bois meurtrit, le métal dur porte plus loin son choc.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { ARMOR_MATRIX } from './data_gear.js';
import { bodyKg, forceOf } from './heft.js';
import { loadOf } from './body.js';
import { armOf, stun, BODY } from './combat_body.js'; import { getMasteryModifiers } from './combat.js';
import { guardOf } from './combat_guard.js';
import { shoveInto } from './combat_env.js';
import { buffOf } from './mastery.js';
import { knockOut, coatHit, dose } from './afflict.js';
import { armOf as armInfo } from './arms.js';
import { heftMods } from './arm_heft.js';
import { strikeOf } from './arm_parts.js';
import { venomOf } from './fauna.js'; // morsure venimeuse du rat géant, du basilic

const C = MATH_CAPS, FL = C.FLAGS, A = {}, D = {};
export const BLOW = Object.freeze({ heavyAcc: 6, ko: 0.1, koK: 3.6, staff: 0.22, push: 2.2, fall: 2.7, gash: 0.12, tired: 1, tiredLoad: 2 });
const KIND = { sword: 'cut', axe: 'cut', greatsword: 'cut', bite: 'cut', hook: 'cut', dagger: 'thrust', spear: 'thrust', bow: 'thrust', crossbow: 'thrust' }, BY = { cut: 'cut', pierce: 'thrust' };
// Ce qui passe de chaque genre de coup selon l'armure portée (après son seuil et sa réduction) ; sans armure : la chair.
const VS = { none: { cut: 1.15, thrust: 1.05, blunt: 0.95 }, gambeson: { cut: 0.9, thrust: 1, blunt: 0.8 }, leather: { cut: 0.85, thrust: 0.95, blunt: 1 },
  mail: { cut: 0.6, thrust: 0.9, blunt: 1.05 }, plate: { cut: 0.45, thrust: 0.7, blunt: 1.15 } };
// Part du choc qui traverse le casque (assommer).
const HELM_KO = { hood: 0.95, cap: 0.85, skullcap: 0.6, nasal: 0.5, kettle: 0.4, horned: 0.35 };
const clamp = (lo, hi, v) => (v < lo ? lo : v > hi ? hi : v);

export const kindOf = (base) => KIND[base] || BY[(armInfo(base) || A).cut] || 'blunt'; // les armes d'arms.js : fauchon et sabre taillent, pique et trident percent
export function armorOf(s, t) { // genre d'armure de corps porté par t : none, gambeson, leather, mail, plate (bêtes : none, leur cuir est ailleurs)
  const e = s.ext[t], a = ARMOR_MATRIX[e && e.gear && e.gear.armor]; return a && VS[a.base] ? a.base : 'none';
}
export const armorVs = (s, t, kind) => VS[armorOf(s, t)][kind];
export function heavyOf(s, i) { return getNpc(s, i, A).bitFlags & FL.BEAST ? 0 : loadOf(getNpc(s, i, A)).lvl; } // 0 libre … 3 cloué (body.js)

// Force du coup, 0 à 3 : 1 fait chanceler, 2,2 fait reculer d'une case, 2,7 peut jeter à terre.
export function blowForce(s, a, t, dmg, w = armOf(s, a)) {
  const d = getNpc(s, t, D), arm = Math.min(2, forceOf(s, a) / 35), mass = 0.5 + Math.min(4000, w.grams || 300) / 2000, k = dmg / Math.max(1, d.maxHp);
  const kg = Math.max(25, bodyKg(d, s.ext[t]) + (d.carryGrams | 0) / 2500);
  return clamp(0, 3, Math.round(arm * mass * (0.5 + k * 3) * (75 / kg) * 10) / 10);
}

// Aperçu (combat.previewAction) : l'armure contre le genre du coup, le poids des deux corps sur la précision.
export function blowMods(s, a, t, w, res, part = 0) {
  const st = heftMods(s, a, t, w, res, part), kind = st ? st.kind : kindOf(w.base), V = VS[armorOf(s, t)], la = heavyOf(s, a), lt = heavyOf(s, t);
  const vs = st && st.dull ? Math.min(V.cut, V.blunt, V[kind]) : V[kind]; // une lame de bois n'a ni le fil ni la masse : l'armure lui oppose le pire
  if (vs !== 1) { res.min = Math.max(1, Math.round(res.min * vs)); res.max = Math.max(res.min, Math.round(res.max * vs)); }
  if (la || lt) res.hit = clamp(C.ACC_MIN, C.ACC_MAX, res.hit - la * BLOW.heavyAcc + lt * (BLOW.heavyAcc >> 1));
  res.kind = kind; res.vs = vs; res.heavy = la;
  return res;
}

// Chance d'assommer (0-1) d'un coup contondant à la tête qui emporte la part k des PV.
export function koChance(s, a, t, k, w = armOf(s, a), kind = kindOf(w.base), hard = 1) {
  if (kind !== 'blunt') return 0;
  const g = guardOf(s, t), d = getNpc(s, t, D), big = d.bitFlags & FL.BEAST ? Math.min(1, 90 / Math.max(30, bodyKg(d, s.ext[t]))) : 1;
  return clamp(0, 0.95, ((k - BLOW.ko) * BLOW.koK + (w.base === 'staff' ? BLOW.staff : 0)) * (g.helm ? HELM_KO[g.helm.key] ?? 0.5 : 1) * big * Math.min(1.25, hard));
}

// Après un coup au but (dégâts retirés, blessures posées) : souffle, enduit, entaille, assommé, recul, chute.
export function afterBlow(s, a, t, part, dmg, crit, lethal) {
  if (!(dmg > 0)) return null;
  const w = armOf(s, a), L = strikeOf.last(a, t, s.tick, w.base), kind = L ? L.kind : kindOf(w.base), hard = L ? L.hard : 1, edge = L ? Math.max(0.5, L.edge) : 1, at = getNpc(s, a, A);
  const wind = getMasteryModifiers(s, a, 'fists').fatigueRed, tire = (BLOW.tired + heavyOf(s, a) * BLOW.tiredLoad + (L ? L.tired : 0)) * (1 - wind), whole = Math.floor(tire + 1e-6);
  setNpc(s, a, { fatigue: Math.min(255, at.fatigue + whole + (wind && s.rng() < tire - whole ? 1 : 0)) }); // l'armure et le sac pèsent à chaque coup, l'arme trop lourde aussi
  const f = clamp(0, 3, Math.round(blowForce(s, a, t, dmg, w) * clamp(0.6, 1.25, hard) * 10) / 10), ev = { t: 'blow', a, d: t, f, kind, part, tick: s.tick }; if (L) { ev.z = L.z; ev.mat = L.mat; if (/^(mail|plate)$/.test(armorOf(s, t))) ev.ar = 1; }
  if (lethal) { s.events.push(ev); return ev; }
  const d = getNpc(s, t, D), k = dmg / Math.max(1, d.maxHp), beast = !!(d.bitFlags & FL.BEAST);
  if (kind !== 'blunt') { const c = coatHit(s, a, t), ven = c ? 0 : buffOf(s, a, 'venom') || venomOf(s.ext[a]) << 2; if (c) ev.coat = c; else if (ven) { dose(s, t, 'poison', ven >> 2, a); ev.coat = 'poison'; } } // ce que porte la lame passe dans la plaie
  if (kind === 'cut' && part === 0 && !(d.injuryFlags & 32) && k >= BLOW.gash / edge && !/^(mail|plate)$/.test(armorOf(s, t))) { // le fil ouvre la chair
    setNpc(s, t, { injuryFlags: d.injuryFlags | 32 }); if (s.combat) (s.combat.downBy || (s.combat.downBy = {}))[t] = a; s.events.push({ t: 'gash', idx: t, tick: s.tick }); ev.gash = 1;
  }
  if (part === 1 && s.rng() < koChance(s, a, t, k, w, kind, hard)) ev.ko = knockOut(s, t, a, 0);
  if (!ev.ko && f >= BLOW.push && !beast) {
    const to = shoveInto(s, getNpc(s, a, A), getNpc(s, t, D), t);
    if (to.into === 'drop') { shoveInto.tumble(s, t, to.x, to.y, a); ev.back = 1; } else if (!to.into) { setNpc(s, t, { gridX: to.x, gridY: to.y }); ev.back = 1; } else { stun(s, t, 1); if (to.into === 'wall' && shoveInto.crash) shoveInto.crash(s, a, t, to.x, to.y); } // contre un mur : il s'y cogne
  }
  if (!ev.ko && f >= BLOW.fall && (part === 0 || part >= 4) && s.rng() < f - BLOW.fall + 0.3) { stun(s, t, BODY.fallAp); s.events.push({ t: 'fall', idx: t, tick: s.tick }); ev.fell = 1; }
  if (afterBlow.more) afterBlow.more(s, a, t, ev); // le coup d'une bête légendaire (lgd_fight.js)
  s.events.push(ev);
  return ev;
}
afterBlow.more = null;
