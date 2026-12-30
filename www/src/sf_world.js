// www/src/sf_world.js — Le Souffle, 14 : ce que les combats laissent dans les têtes (pur, 0 DOM/Three/aléa).
//   - Le héros apprend à lire à force de voir : chaque style affronté ou regardé (deux hommes qui se battent, des loups sur un cerf) reste dans
//     ext[héros].sfk = { style: souffles vus } et rend ses gestes plus clairs (clarity.more). Paliers : 'sf_learn'.
//   - Celui qui survit à un combat contre lui retient sa main : ext[i].sg (ses deux gestes favoris). Il s'y attendra la prochaine fois
//     (guess.more), et le dira ('sf_know'). Changer ses habitudes redevient une arme ; une feinte aussi.
//   worldBreath(s)   à la fin de chaque souffle (sf_core.closeBreath)   worldOpen(s)   au premier souffle d'un combat
//   favOf(e) -> [geste, geste] ou null   knownOf(s, style) -> 0..3 (palier)
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { foes, inParty } from './relations.js';
import { gainXp, D } from './disciplines.js';
import { STYLES, PACT } from './sf_moves.js';
import { clarity } from './sf_read.js';
import { styleOf, guess } from './sf_mind.js';

const FL = MATH_CAPS.FLAGS, A = {}, B = {};
export const LORE = Object.freeze({ see: 14, cap: 60, most: 18, root: 2.6, step: [5, 18, 45], perFight: 10, xp: 1, met: 5, metMax: 15, sure: 3, bias: 2.4 }); // cases d'où l'on voit ; souffles comptés, clarté au plus, pente ; paliers ; par combat regardé ; ce qu'un ancien adversaire laisse lire ; gestes avant d'être cerné ; poids dans sa tête
const heroSees = (s) => { const n = getNpc(s, s.playerIdx, A); return (n.bitFlags & FL.ALIVE) !== 0 && !(n.bitFlags & FL.ASLEEP); };
const loreOf = (s, make) => { const e = s.playerIdx >= 0 && s.ext[s.playerIdx]; return !e ? null : e.sfk || (make ? (e.sfk = {}) : null); };
export const knownOf = (s, style) => { const n = (loreOf(s) || {})[style] | 0; let k = 0; while (k < 3 && n >= LORE.step[k]) k++; return k; };
export const favOf = (e) => (e && e.sg ? [PACT[(e.sg - 1) >> 3], PACT[(e.sg - 1) & 7]] : null);

clarity.more = (s, me, t) => { // le héros reconnaît un style ; un ancien adversaire reconnaît le héros
  const e = s.ext[me === s.playerIdx ? t : me] || {}; if (me !== s.playerIdx) return t === s.playerIdx && e.sg ? LORE.met * 2 : 0;
  const L = loreOf(s), n = L ? Math.min(LORE.cap, L[styleOf(s, t)] | 0) : 0; return Math.min(LORE.most, Math.sqrt(n) * LORE.root) + Math.min(LORE.metMax, (e.nm ? e.nm[6] | 0 : 0) * LORE.met);
};
guess.more = (s, i, t, wit, out) => { // il attend vos gestes favoris
  const f = t === s.playerIdx ? favOf(s.ext[i]) : null; if (!f) return 0; let n = 0; f.forEach((k, j) => { if (out[k] !== undefined) { const w = wit * LORE.bias / (j + 1); out[k] += w; n += w; } }); return n;
};

export function worldOpen(s) { // ceux qui l'ont déjà affronté le disent d'un mot, un seul par combat
  const cb = s.combat, me = s.playerIdx; if (!cb || cb.kn || me < 0) return -1; cb.kn = 1;
  for (let k = 0; k < cb.n; k++) { const i = cb.slots[k], f = i !== me && foes(s, i, me) && favOf(s.ext[i]); if (f && !(getNpc(s, i, B).bitFlags & FL.BEAST)) { s.events.push({ t: 'sf_know', idx: i, k: f[0], tick: s.tick }); return i; } }
  return -1;
}
export function worldBreath(s) {
  const cb = s.combat, me = s.playerIdx, br = cb && cb.br; if (!br || me < 0 || !heroSees(s)) return 0; const p = Object.assign({}, getNpc(s, me, A)), own = br.A[me]; let n = 0;
  if (own && (own.did || own.st)) { const G = cb.hg || (cb.hg = {}); if (PACT.includes(own.k)) G[own.k] = (G[own.k] | 0) + 1; imprint(s, cb, G); }
  if (!own && (cb.wl | 0) >= LORE.perFight) return 0; const seen = {};
  for (const id in br.A) {
    const i = +id; if (i === me || inParty(s, i)) continue; const o = getNpc(s, i, B); if (Math.max(Math.abs(o.gridX - p.gridX), Math.abs(o.gridY - p.gridY)) > LORE.see) continue;
    const st = styleOf(s, i); if (seen[st]) continue; seen[st] = 1; const L = loreOf(s, true); if (!L) return n; const a = L[st] | 0; if (a >= LORE.cap) continue; L[st] = a + 1; n++;
    const k = LORE.step.indexOf(a + 1); if (k >= 0) s.events.push({ t: 'sf_learn', style: st, k: k + 1, by: i, watch: own ? 0 : 1, tick: s.tick });
  }
  if (!own && n) { cb.wl = (cb.wl | 0) + 1; gainXp(s, me, D.MELEE, LORE.xp); } return n; // regarder se battre forme l'œil
}
function imprint(s, cb, G) { // les survivants garderont sa main en mémoire
  const K = Object.keys(G).sort((a, b) => G[b] - G[a]), all = K.reduce((n, k) => n + G[k], 0); if (all < LORE.sure) return; const a = PACT.indexOf(K[0]), b = K[1] ? PACT.indexOf(K[1]) : a, v = a * 8 + b + 1;
  for (let k = 0; k < cb.n; k++) { const i = cb.slots[k]; if (i === s.playerIdx || !foes(s, i, s.playerIdx) || !s.ext[i]) continue; const n = getNpc(s, i, B); if (n.bitFlags & FL.ALIVE && !(n.bitFlags & FL.BEAST)) s.ext[i].sg = v; }
}
export const loreFr = (style) => (STYLES[style] || {}).fr || style;
