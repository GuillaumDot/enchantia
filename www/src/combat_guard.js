// www/src/combat_guard.js — Protection passive en combat : bouclier (main gauche, jet de blocage) et casque (tête, coups critiques).
// Joueur : seulement l'équipement porté (ext.gear.off / ext.gear.head). PNJ : équipement, sinon ce que montre leur apparence (npc_look).
import { ARMOR_MATRIX, WEAPON_MATRIX } from './data_gear.js';
import { getNpc } from './state.js';
import { deriveNpcLook } from './npc_look.js';
import { bodyOf } from './combat_body.js';
import { arcOf } from './combat_react.js';
import { knackFx } from './knack.js';
import { guarding } from './combat_env.js'; import { GUARD } from './guard_up.js';

// Casques [seuil, réduction] — mêmes valeurs que le catalogue du sac (inventory.js, clés helm_*).
export const HELM_GUARD = { hood: [1, 0.02], cap: [1, 0.03], skullcap: [3, 0.05], nasal: [4, 0.08], kettle: [5, 0.1], horned: [6, 0.12] };
const N = {}, NA = {}, BO = {}, clamp = (lo, hi, v) => (v < lo ? lo : v > hi ? hi : v);

// { shield: { key, dt, dr, block } | null, helm: { key, dt, dr } | null }
export function guardOf(s, idx) {
  const e = s.ext[idx], g = (e && e.gear) || {}, n = getNpc(s, idx, N), player = idx === s.playerIdx || (n.bitFlags & 2) !== 0 || !!(e && e.peer);
  if (n.bitFlags & 256) return { shield: null, helm: null }; // bêtes : cuir/fourrure déjà dans BEAST_TRAITS
  let sk = typeof g.off === 'string' && ARMOR_MATRIX[g.off] && ARMOR_MATRIX[g.off].base === 'shield' ? g.off : null;
  let hk = typeof g.head === 'string' && g.head.startsWith('helm_') ? g.head.slice(5) : null;
  if (!player && (!sk || !hk)) { const L = deriveNpcLook(n, e); if (!sk && L.off === 'wpn_shield') sk = L.metal === 0x6a5040 ? 'shield_wood' : 'shield_iron'; if (!hk && HELM_GUARD[L.head]) hk = L.head; }
  const sh = sk && ARMOR_MATRIX[sk], hm = hk && HELM_GUARD[hk];
  return { shield: sh ? { key: sk, dt: sh.dt, dr: sh.dr, block: sh.cover || 25 } : null, helm: hm ? { key: hk, dt: hm[0], dr: hm[1] } : null };
}

// Chance de blocage (%) affichée et jouée : +10 contre les projectiles, -15 sur un critique, 0 si le bras du bouclier est perdu ou brisé
// (un crochet le porte encore), 0 pour un coup venu dans le dos.
export function blockChance(s, actorIdx, targetIdx, crit = false) {
  const gd = guardOf(s, targetIdx); if (!gd.shield) return 0;
  const t = getNpc(s, targetIdx, N); if (!bodyOf(s, targetIdx, t, BO).shield || arcOf(s, getNpc(s, actorIdx, NA), t, targetIdx) === 2) return 0;
  const e = s.ext[actorIdx], w = WEAPON_MATRIX[(e && e.gear && e.gear.weapon) || 'fists'] || WEAPON_MATRIX.fists;
  return clamp(0, guarding(s, targetIdx) ? 75 : 60, gd.shield.block + (w.ammo ? 10 : 0) - (crit ? 15 : 0) + knackFx(s, targetIdx, 'shield', 'block') + (guarding(s, targetIdx) ? GUARD.block : 0)); // rang au bouclier (knack.js), bouclier levé (Parade) : +20
}

// Appelé par combat.execAction sur chaque coup au but : retourne les dégâts après bouclier puis casque (0 = paré).
export function guardHit(s, actorIdx, targetIdx, dmg, part, crit) {
  if (targetIdx < 0 || !s.ext) return dmg;
  const gd = guardOf(s, targetIdx); let d = dmg, how = '';
  if (gd.shield && s.rng() * 100 < blockChance(s, actorIdx, targetIdx, crit)) { d = Math.floor(Math.max(0, d - gd.shield.dt * 2) * (1 - gd.shield.dr)); how = 'shield'; }
  if (gd.helm && d > 0 && (part === 1 || crit)) { // casque : coups à la tête, et moitié contre les critiques ailleurs
    const k = part === 1 ? 1 : 0.5, nd = Math.max(0, Math.floor((d - gd.helm.dt * k) * (1 - gd.helm.dr * k)));
    if (nd < d) { d = nd; how = how || 'helm'; }
  }
  if (how) s.events.push({ t: 'block', a: actorIdx, d: targetIdx, by: how, saved: dmg - d, dmg: d, tick: s.tick });
  return d;
}
