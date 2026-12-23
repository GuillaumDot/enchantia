// www/src/body_turn.js — La rotation, l'élan et les petits pas de qui n'est pas pressé (pur : 0 DOM/Three/aléa, cœur headless).
// Un habitant ou une recrue hors combat, hors fuite : le corps tourne à vitesse bornée, part et finit amorti (plus de demi-tour en
// 0,3 s) ; il marche là où son corps regarde, donc sans pas de travers ; il prend son élan et freine en douceur, mais ne freine qu'à la
// vraie arrivée, jamais à chaque case ; pour moins d'un pas il recule ou se décale en gardant son cap. Lu par loco.stepLocomotion.
// Une bête aussi, selon sa masse (beast_step.beastGait). Le héros, la fuite, la grimpe et qui pousse un objet répondent vite (calmOf : 0) mais sans à-coup : l'épaule part, passe, s'arrête (TURN.live) ;
// au combat, plus vif encore (TURN.duel).
import { turnRate } from './gait.js';

export const TURN = Object.freeze({
  max: 4.4, run: 5.2, acc: 26, k: 8, // rad/s au plus (en courant), élan (rad/s²), raideur de la fin (1/s)
  live: 8.5, duel: 13, snap: 90, // rad/s au plus de qui répond vite, au combat ; élan (rad/s²)
  step: 0.9, bk: 0.95, rest: 0.35, // m : en deçà, pas de côté ou à reculons ; m/s de ce pas ; m/s : il est à l'arrêt
  cat: 0.86, fast: 3.1, late: 5, slack: 0.03, near: 0.25, push: 0.8, // part du trajet faite quand la case suivante arrive ; m par pas de simulation au plus ; frein si elle ne vient pas (m/s²) ; s de battement ; m : tout près, il file droit ; m/s contre ce qui l'arrête
  end: 0.25, jog: 0.8, left: 0.35, wait: 0.8, hold: 1.8 // m/s : fin du frein ; s par case : en dessous il court ; rad : tourné ; s d'attente au plus avant le geste ; s : le cap demandé tient
});
const HASTE = /^(flee|fear|chase|engage)$/;

// 0 : réponse vive ; 1 : il court (rotation bornée seulement) ; 2 : il marche ou se tient là (élan et frein doux aussi). Le cheval entre ses brancards (u.shaft) : 0, l'attelage tient son cap.
export function calmOf(u, mv) {
  const G = u.gait; if (!G || !(G.wa > 0) || (u.beast && !G.beast) || (u.shaft && u.shaft[1] > 0) || u.fight || u.faceLock || u.stg || u.push > 0 || (u.spot && u.tote && !(u.itS && u.itS.tote === u.tote)) || HASTE.test(u.mood || '')) return 0;
  return (u.pace || mv.iv || 1.2) < TURN.jog ? 1 : 2;
}

// Secondes par case : la cadence mesurée, bornée par celle de son activité (u.pace) : un pas de côté entre deux cases la faussait.
export function beatOf(u, mv) { const p = u.pace, t = mv.iv || p || 1.2; return p ? Math.max(0.75 * p, Math.min(1.6 * p, t)) : Math.max(0.25, t); }

// Vitesse de croisière (m/s) vers une case à dist m, la simulation en donnant une toutes les iv s : le corps garde un peu de retard, donc jamais d'arrêt entre deux.
export function cruise(dist, t) { return Math.max(0.8, Math.min(TURN.fast / t, (dist / t) * TURN.cat)); }

// Vitesse voulue (m/s) à dist m du but : going, il est en route (une case suivra dans t s) : il ne freine que si elle tarde.
export function paceTo(G, mv, dist, going, t) {
  if (going) return mv.lt < t + TURN.slack ? 99 : Math.sqrt(2 * TURN.late * dist);
  return Math.min(mv.bk ? TURN.bk : 99, Math.sqrt(2 * G.wd * dist + TURN.end * TURN.end) - TURN.end); // end : il s'éteint au lieu de caler
}

// Angle tourné pendant dt (rad) vers un écart dy : vitesse bornée, départ et fin amortis ; mv.tw : la vitesse de rotation tenue. calm 0 : vif ; fight : au combat.
export function turnStep(G, mv, dy, sp, dt, calm, fight) {
  const top = calm ? Math.min(G.yaw || (calm === 1 ? TURN.run : TURN.max), turnRate(G, sp)) : fight ? TURN.duel : TURN.live;
  const w = Math.max(-top, Math.min(top, dy * (calm ? TURN.k : G.body))), a = (calm ? TURN.acc : TURN.snap) * dt, w0 = mv.tw || 0;
  mv.tw = Math.abs(w) < Math.abs(w0) && w * w0 >= 0 ? w : w0 + Math.max(-a, Math.min(a, w - w0));
  const t = mv.tw * dt; return Math.abs(t) > Math.abs(dy) && t * dy > 0 ? dy : t;
}
