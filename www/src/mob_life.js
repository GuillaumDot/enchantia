// www/src/mob_life.js — Règles pures des mobs P2 (headless : ni rendu ni état du monde gardé ; lues par eco_hunt.js, mob_life_fx.js et
// mob_folk_fx.js). Retraite : la bête qui décroche recule 1 s face à son ennemi, tête basse, puis tourne le dos et trotte en boitant,
// un regard en arrière toutes les 2 s. Rôde de nuit (21 h - 5 h, en maraude loin de sa proie) : arrêts pour flairer (1 à 2 s toutes les
// 6 s) et pas en zigzag, jamais en ligne droite. Curée : arracher 1 à 1,5 s (prise, tirée en arrière, secousses à 3 Hz), mâcher tête
// haute, regarder autour ; un autre approche à 3 m : pattes avant sur la carcasse. Fantôme : flotte (0,3 Hz, ±5 cm), gestes lents
// (×0,6), la pose de sa mort revient 0,4 s toutes les 10 à 20 s.
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';

const FL = MATH_CAPS.FLAGS, A = {}, B = {};
export const MOB2 = Object.freeze({
  rout: { back: 1, T: 6, look: 2, ld: 0.6, yaw: 1.1, head: 0.3, low: 0.08 },
  prowl: { near: 12, every: 60, stop: [10, 20], weave: 2, turn: 40 }, // en pas de simulation (100 ms) et en cases
  feed: { cyc: 3, tear: [1, 1.5], hz: 3, shake: 0.2, pull: 0.1, lean: 0.15, up: 0.1, look: 4, ld: 0.9, yaw: 0.8, guard: 3, knee: 0.6, paw: 0.35 },
  ghost: { hz: 0.3, amp: 0.05, base: 0.08, rate: 0.6, gap: [10, 20], gd: 0.4 }
});
const h01 = (a, b, c) => ((hash2D(a | 0, b | 0, c) >>> 0) % 1000) / 1000;
const sm = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

export const nightOf = (minute) => { if (!Number.isFinite(minute)) return false; const h = (minute / 60) % 24; return h >= 21 || h < 5; };

// Rôde : la bête i s'arrête-t-elle pour flairer à ce pas de simulation ? (un arrêt de 1 à 2 s par tranche de 6 s)
export function prowlStop(tick, i) {
  const P = MOB2.prowl, k = Math.floor(tick / P.every), len = P.stop[0] + Math.floor(h01(i, k, 0x91) * (P.stop[1] - P.stop[0] + 1));
  const off = Math.floor(h01(i, k, 0x92) * (P.every - len)), x = tick - k * P.every - off; return x >= 0 && x < len;
}
// Rôde : la case visée, décalée de côté (± weave cases, le côté change toutes les 4 s) : un pas en biais, jamais droit sur la proie.
export function prowlAim(n, q, tick, i, out) {
  const P = MOB2.prowl, dx = q.gridX - n.gridX, dy = q.gridY - n.gridY, L = Math.hypot(dx, dy) || 1, sd = h01(i, Math.floor(tick / P.turn), 0x93) < 0.5 ? -1 : 1;
  out.x = q.gridX + Math.round(-dy / L * P.weave * sd); out.y = q.gridY + Math.round(dx / L * P.weave * sd); return out;
}

// Curée au temps t (s) de la bête seed : tear (0..1, enveloppe de l'arrachage), x (avancée dans l'arrachage), chew (0..1, tête haute),
// look (0..1, regard autour pendant qu'elle mâche). Cycle de 3 s : arracher 1 à 1,5 s, puis mâcher.
export function feedAt(seed, t, out) {
  const F = MOB2.feed, k = Math.floor(t / F.cyc), d = F.tear[0] + h01(seed, k, 0x94) * (F.tear[1] - F.tear[0]), u = t - k * F.cyc;
  out.x = u < d ? u / d : 1; out.tear = u < d ? sm(out.x / 0.15) * sm((1 - out.x) / 0.15) : 0;
  out.chew = u < d ? 0 : sm((u - d) / 0.25) * sm((F.cyc - u) / 0.25);
  const lk = Math.floor(t / F.look), lo = h01(seed, lk, 0x95) * (F.look - F.ld), y = (t - lk * F.look - lo) / F.ld;
  out.look = y > 0 && y < 1 && out.chew > 0 ? Math.sin(y * Math.PI) * out.chew : 0; out.sd = h01(seed, lk, 0x96) < 0.5 ? -1 : 1;
  return out;
}

// Fantôme : écart (s) avant le n-ième retour de la pose de sa mort ; flottement vertical (m) au temps t.
export const glitchGap = (seed, n) => MOB2.ghost.gap[0] + h01(seed, n, 0x97) * (MOB2.ghost.gap[1] - MOB2.ghost.gap[0]);
export const floatAt = (seed, t) => MOB2.ghost.base + MOB2.ghost.amp * Math.sin(t * Math.PI * 2 * MOB2.ghost.hz + h01(seed, 0, 0x98) * 6.28);

// Celui que fuit la bête idx qui décroche : l'ennemi en combat le plus proche (pas de sa meute), sinon le héros. -1 : personne.
export function routFoe(s, idx) {
  const n = getNpc(s, idx, A), e = s.ext && s.ext[idx], cb = s.combat; let best = -1, bd = 1e9;
  if (cb) for (let k = 0; k < cb.n; k++) {
    const t = cb.slots[k], g = t >= 0 && s.ext && s.ext[t]; if (t < 0 || t === idx || (e && g && e.grp !== undefined && g.grp === e.grp)) continue;
    const q = getNpc(s, t, B); if (!(q.bitFlags & FL.ALIVE)) continue; const d = Math.max(Math.abs(q.gridX - n.gridX), Math.abs(q.gridY - n.gridY)); if (d < bd) { bd = d; best = t; }
  }
  return best >= 0 ? best : s.playerIdx >= 0 && s.playerIdx !== idx ? s.playerIdx : -1;
}
