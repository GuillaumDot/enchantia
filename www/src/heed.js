// www/src/heed.js — Règles pures de l'attention et de la bouche des PNJ (P3 ; lues par heed_fx.js). Le regard qui balaie s'arrête sur ce
// qui bouge vite (plus de 2 m/s à moins de 10 m : les deux plus proches), le temps d'un coup d'œil, puis attend 3 à 6 s. La curiosité :
// une chose inhabituelle et sans menace à 3 à 12 m (bête apprivoisée, mort apaisé), il fait deux ou trois pas vers elle, se penche 1,5 s
// (dos en avant, tête qui compense), puis revient. La bouche : après la bouchée, 3 à 5 mastications de 0,35 s (pas d'os de mâchoire :
// un hochement de 0,015 rad), puis il déglutit (0,3 s, menton levé de 0,08) ; après la gorgée, seulement la déglutition.
import { hash2D } from './state.js';

export const HEED = Object.freeze({
  scan: Object.freeze({ r: 10, spd: 2, hold: 0.65, gap: [3, 6], every: 0.25 }),
  peek: Object.freeze({ near: 3, far: 12, dread: 120, step: 1.2, keep: 2, go: 1, lean: 1.5, back: 1, ramp: 0.3, spine: 0.15, head: -0.1, idle: 2, gap: [40, 80], per: 2 }),
  chew: Object.freeze({ n: [3, 5], beat: 0.35, nod: 0.015, sw: 0.3, swA: -0.08, sip: 0.35 })
});
const TAU = Math.PI * 2, h01 = (a, b, c) => ((hash2D(a | 0, b | 0, c) >>> 0) % 1000) / 1000;
const sm = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

// Une attente tirée de l'être (seed) et du rang k, entre a et b secondes.
export const heedGap = (seed, k, a, b) => a + h01(seed, k, 0x4ED) * (b - a);

// Les deux êtres les plus proches de (x, z) qui bougent vite : P = [x0, z0, x1, z1, …] (n êtres déjà filtrés sur la vitesse). Rend le
// nombre trouvé (0, 1 ou 2), leurs rangs dans out ; lui-même (à moins de 10 cm) est écarté.
export function scanPick(x, z, P, n, out) {
  const r2 = HEED.scan.r * HEED.scan.r; let a = -1, da = r2, b = -1, db = r2;
  for (let k = 0; k < n; k++) {
    const d = (P[k * 2] - x) ** 2 + (P[k * 2 + 1] - z) ** 2; if (d < 0.01 || d >= db) continue;
    if (d < da) { b = a; db = da; a = k; da = d; } else { b = k; db = d; }
  }
  out[0] = a; out[1] = b; return a < 0 ? 0 : b < 0 ? 1 : 2;
}

// Curiosité au temps t : f (0..1 de l'avancée), lean (0..1 du penché), done.
export function peekPhase(t, out) {
  const P = HEED.peek, a = P.go, b = a + P.lean, c = b + P.back;
  out.f = t < a ? sm(t / a) : t < b ? 1 : t < c ? 1 - sm((t - b) / P.back) : 0;
  out.lean = t > a && t < b ? Math.min(1, (t - a) / P.ramp, (b - t) / P.ramp) : 0; out.done = t >= c; return out;
}

// Combien de mastications pour la bouchée k de l'être seed (3 à 5).
export const chewN = (seed, k) => HEED.chew.n[0] + Math.floor(h01(seed, k, 0x4EE) * (HEED.chew.n[1] - HEED.chew.n[0] + 1));
// Bouche au temps t après la bouchée (n mastications) ou la gorgée (sip) : nod (rad, hochement), sw (rad, déglutition), done.
export function chewAt(t, n, sip, out) {
  const C = HEED.chew, t0 = sip ? C.sip : n * C.beat, x = (t - t0) / C.sw;
  out.nod = !sip && t < t0 ? C.nod * Math.sin((t / C.beat) * TAU) : 0;
  out.sw = x > 0 && x < 1 ? C.swA * Math.sin(x * Math.PI) : 0; out.done = x >= 1; return out;
}
