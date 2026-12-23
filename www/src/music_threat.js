// www/src/music_threat.js — Difficulté d'une rencontre, lue dans le vrai combat (pur, headless) : la musique ne joue qu'en combat
// et change de morceau selon le danger. Force d'un combattant = vie restante × (dégâts de son arme ou de son espèce + 3)
// × armure × niveau ; rapport = force ennemie / force du camp du héros. Cinq paliers (Escarmouche, Rixe, Bataille, Péril, Mortel),
// une ardeur 0..1 qui monte quand le héros saigne, et une hystérésis : on monte vite, on ne redescend qu'après un vrai répit.
import { getNpc } from './state.js';
import { MATH_CAPS } from './data_world.js';
import { WEAPON_MATRIX, ARMOR_MATRIX, BEAST_TRAITS } from './data_gear.js';
import { foes } from './relations.js';
import { beastKind, isBoss } from './herd.js';
import { faunaTraits } from './fauna.js';

const FL = MATH_CAPS.FLAGS, N = {}, BT = Object.values(BEAST_TRAITS);
export const TIERS = Object.freeze([
  { key: 'skirmish', fr: 'Escarmouche', up: 0.35 }, { key: 'brawl', fr: 'Rixe', up: 0.8 }, { key: 'battle', fr: 'Bataille', up: 1.5 },
  { key: 'peril', fr: 'Péril', up: 3 }, { key: 'deadly', fr: 'Mortel', up: Infinity }
]);
const TAME = { cow: 4, sheep: 2, goat: 3, pig: 3, chicken: 1, horse: 5, rat: 2, crow: 2, hound: 8, eel: 1 }; // dégâts d'une bête de ferme ou d'une petite bête

// Force d'un combattant (0 : mort, enfant). Les fuyards comptent pour peu : ils ne pèsent plus sur l'issue.
export function powerOf(s, i) {
  const n = getNpc(s, i, N), f = n.bitFlags; if (!(f & FL.ALIVE) || n.hp <= 0) return 0;
  if (!(f & FL.BEAST) && (n.ageLife & 7) < 2) return 0;
  const e = s.ext[i] || {}, g = e.gear || {}; let dmg, dt;
  if (f & FL.BEAST) {
    const k = beastKind(n, e), tr = faunaTraits(e) || BEAST_TRAITS[k] || (TAME[k] === undefined ? BT[n.beastVar % 5] : null), st = Math.min(2, n.stage | 0);
    dmg = tr ? tr.dmg[st] : TAME[k]; dt = tr ? tr.dt[st] : 0;
  } else {
    const w = WEAPON_MATRIX[g.weapon] || WEAPON_MATRIX.fists, a = ARMOR_MATRIX[g.armor], o = ARMOR_MATRIX[g.off];
    dmg = w.dmg + n.level / 5; dt = (a ? a.dt : 0) + (o ? o.dt * 0.5 : 0);
  }
  const p = n.hp * (dmg + 3) * (1 + dt / 12) * (1 + Math.min(60, n.level) / 40) * (e.boss || e.lgd ? 1.5 : 1);
  return f & FL.FLEE ? p * 0.25 : p;
}

// Rapport de forces dans la bulle de combat cb. out = { ally, foe, ratio, boss, hero (part de vie du héros), n (ennemis debout) }.
export function encounterThreat(s, cb, out = {}) {
  const me = s.playerIdx; out.ally = 0; out.foe = 0; out.boss = false; out.n = 0; out.hero = 1;
  if (me >= 0) { const p = getNpc(s, me, N); out.hero = p.maxHp > 0 ? Math.max(0, Math.min(1, p.hp / p.maxHp)) : 1; }
  if (!cb) { out.ratio = 0; return out; }
  for (let k = 0; k < cb.n; k++) {
    const i = cb.slots[k]; if (i < 0) continue;
    const pw = powerOf(s, i); if (!pw) continue;
    if (me >= 0 && i !== me && foes(s, me, i)) { out.foe += pw; out.n++; out.boss = out.boss || isBoss(s, i); } else out.ally += pw;
  }
  out.ratio = out.foe / Math.max(1, out.ally);
  return out;
}

// Palier brut d'un rapport de forces (un boss est toujours Mortel).
export function tierOf(ratio, boss = false) {
  if (boss) return 4;
  let t = 0; while (t < 4 && ratio >= TIERS[t].up) t++;
  return t;
}

// Palier suivant avec hystérésis : monter dès que le seuil est franchi de 10 %, descendre seulement sous 75 % du seuil.
export function nextTier(cur, ratio, boss = false) {
  const raw = tierOf(ratio, boss);
  if (cur < 0 || raw === cur) return raw;
  if (raw > cur) return ratio >= TIERS[raw - 1].up * 1.1 || boss ? raw : cur;
  return ratio < TIERS[cur - 1].up * 0.75 ? Math.max(raw, cur - 1) : cur; // un cran à la fois
}

// Ardeur 0..1 : couches de la musique (cuivres, chœur, roulements). Le héros blessé, la mêlée inégale et les tours qui durent la font monter.
export function heatOf(t, round = 1) {
  const r = Math.min(1, t.ratio / 2), h = 1 - t.hero;
  return Math.max(0, Math.min(1, 0.2 + 0.45 * h * h + 0.25 * r + Math.min(0.1, (round - 1) * 0.02)));
}
