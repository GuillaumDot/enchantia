// www/src/cine_beats.js — Temps forts du combat en plusieurs plans (pur) : à l'entrée en combat, un zoom sur l'adversaire puis un dézoom
// sur toute la mêlée ; quand quelqu'un parle (intimider, narguer, raisonner, se rendre, s'emporter, tourner le dos), un gros plan sur
// qui parle le temps de sa réplique, puis le plan de la réaction (par-dessus son épaule, sur celui qu'il vise ; s'il riposte, sa riposte).
// L'action passe avant : un lot qui porte un coup, une annonce d'attaque ou une chute n'a pas de temps fort parlé (cine_shots.fightCue).
// gfx_shots.js joue la file de plans ; restraint_fx.js montre la riposte. Rien ne change l'état du monde.
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { fightCue } from './cine_shots.js';
import { sayOf } from './combat_talk.js';
import { foes } from './relations.js';

const FL = MATH_CAPS.FLAGS, N = {}, O = {};
// durées (s) : zoom d'entrée, dézoom, réplique (base + par lettre, plafond), réaction, attente de la riposte après la réplique
export const BEAT = Object.freeze({ OPEN: 1.15, WIDE: 1.9, SAY: 1.25, PER_CH: 0.028, SAY_MAX: 2.8, REACT: 1.1, LATE: 0.9 });
const HOT = { mock: 1, bluff: 1, enrage: 1, nomercy: 1 }, ANSWER = { mock: 1, bluff: 1, reason: 1 };
const beast = (s, i) => !!(getNpc(s, i, N).bitFlags & FL.BEAST);
const sayFor = (line) => Math.min(BEAT.SAY_MAX, BEAT.SAY + (line ? line.length : 12) * BEAT.PER_CH);

// Riposte de celui qu'on a voulu intimider, narguer ou raisonner sans effet : une réplique qui lui revient ('' sinon : bête, héros, succès).
export function retortOf(s, e) {
  if (!e || e.t !== 'talk' || e.ok || !ANSWER[e.k] || e.d < 0 || e.d === s.playerIdx || e.d >= s.npcCount || beast(s, e.d)) return '';
  return sayOf('retort', hash2D(e.d + 7, e.tick | 0, s.seed | 0));
}

// Qui parle à qui dans ce lot : { b: qui parle, a: à qui, line, k, hot, back: riposte } ; null si personne ne parle.
export function talkCue(s, ev) {
  const own = (e) => s.combat || [e.a, e.d, e.idx, e.to].includes(s.playerIdx); // hors du combat, deux habitants qui s'empoignent ne prennent pas la caméra
  for (const e of ev) {
    if (!own(e)) continue;
    if (e.t === 'talk' && e.a >= 0 && e.d >= 0 && e.a !== e.d && (e.line || e.k === 'bluff')) return { b: e.a, a: e.d, line: e.line || '', k: e.k, hot: !!HOT[e.k], back: retortOf(s, e) };
    if ((e.t === 'enrage' || e.t === 'spurn' || e.t === 'nomercy') && e.idx >= 0 && e.d >= 0 && e.idx !== e.d) return { b: e.idx, a: e.d, line: e.line || '…', k: e.t, hot: !!HOT[e.t], back: '' };
    if (e.t === 'yield' && e.idx >= 0 && e.to >= 0 && e.idx !== e.to) return { b: e.idx, a: e.to, line: '…', k: 'yield', hot: false, back: '' };
  }
  return null;
}

// L'adversaire le plus proche (zoom) et les deux combattants les plus éloignés (dézoom) ; le héros d'abord s'il se bat.
function pairs(s, cb, me) {
  const L = []; for (let k = 0; k < cb.n; k++) if (cb.slots[k] >= 0) L.push(cb.slots[k]);
  if (L.length < 2) return null;
  const at = (i) => getNpc(s, i, O), d2 = (i, j) => { const p = at(i), x = p.gridX, y = p.gridY, q = at(j); return (x - q.gridX) ** 2 + (y - q.gridY) ** 2; };
  const a = L.includes(me) ? me : L[0]; let b = -1, near = 1e9, fa = L[0], fb = L[1], far = -1;
  for (const j of L) if (j !== a) { const d = d2(a, j) + (foes(s, a, j) ? 0 : 1e6); if (d < near) { near = d; b = j; } } // l'adversaire le plus proche, un allié faute de mieux
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const d = d2(L[i], L[j]); if (d > far && d <= 64) { far = d; fa = L[i]; fb = L[j]; } } // 16 m au plus : le plan tient les deux
  return { a, b, fa, fb };
}

// File de plans d'un lot d'événements (mode 0 aucun, 1 sobre, 2 complet) ; null si rien, ou si une action prend le plan.
// Un plan : { k (cine_shots.shotPose), alt (plans de repli si la vue est bouchée), a, b, life (s), imp (importance 0..3), punch (s avant le tressaillement de focale, -1 aucun) }.
export function beatOf(ev, s, mode) {
  if (!(mode > 0) || !ev || !ev.length || !s) return null;
  if (fightCue(ev, 2, s.playerIdx)) return null; // l'action d'abord, quel que soit le réglage
  const cb = s.combat;
  if (mode > 1 && cb && ev.some((e) => e.t === 'combat_start')) {
    const p = pairs(s, cb, s.playerIdx); if (!p) return null;
    return [{ k: 'champ', alt: ['impact', 'epaule'], a: p.a, b: p.b, life: BEAT.OPEN, imp: 1.6, punch: 0.1, hold: 1 }, { k: 'large', a: p.fa, b: p.fb, life: BEAT.WIDE, imp: 1, punch: -1, hold: 1 }]; // zoom au téléobjectif sur l'adversaire, par-dessus l'épaule, puis dézoom ; hold : une simple annonce d'attaque ne coupe pas l'ouverture, un coup oui
  }
  const t = talkCue(s, ev); if (!t) return null;
  const say = { k: 'proche', alt: ['impact', 'contre'], a: t.a, b: t.b, life: sayFor(t.line), imp: t.hot ? 1.3 : 0.9, punch: t.hot ? 0.12 : -1 };
  const react = { k: 'epaule', alt: ['profil', 'impact'], a: t.b, b: t.a, life: BEAT.REACT + (t.back ? sayFor(t.back) - BEAT.LATE * 0.5 : 0), imp: t.back ? 1.1 : 0.8, punch: t.back ? 0.2 : -1 };
  return [say, react];
}
beatOf.late = (s, e) => (retortOf(s, e) ? sayFor(e.line) : 0); // délai de la riposte : elle vient quand le plan passe sur elle
