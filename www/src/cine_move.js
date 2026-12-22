// www/src/cine_move.js — Le mouvement d'un plan de caméra (pur) : une pose = point visé, lacet, élévation, distance (log), focale, penché,
// chacun mené par des ressorts critiques exacts. Extrait de gfx_shots.js, qui joue les plans.
export const KEYS = Object.freeze(['tx', 'ty', 'tz', 'yaw', 'el', 'ld', 'fov', 'roll']);
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const ease = (k, dt) => 1 - Math.exp(-k * dt);
export const smoother = (u) => (u >= 1 ? 1 : u <= 0 ? 0 : u * u * u * (u * (u * 6 - 15) + 10)); // 0 -> 1, vitesse et accélération nulles aux deux bouts

// Ressort critique exact : x(t) = cible + (c1 + c2·t)·e^(−ωt) ; rend l'écart de départ.
export function spring(X, V, k, to, w, dt) {
  const e = Math.exp(-w * dt), c1 = k === 'yaw' ? wrap(X[k] - to) : X[k] - to, c2 = V[k] + w * c1;
  X[k] = to + (c1 + c2 * dt) * e; V[k] = (c2 - w * (c1 + c2 * dt)) * e;
  return c1;
}

// Tour à faire autour du sujet (rad) : lacet, élévation, glissement du point visé ; facteur de raideur (1 jusqu'à 0,8 rad, moins au-delà).
export function swingOf(X, tg) {
  const sw = Math.abs(wrap(tg.yaw - X.yaw)) + Math.abs(tg.el - X.el) + Math.hypot(tg.tx - X.tx, tg.tz - X.tz) / Math.max(2, Math.exp(Math.min(X.ld, tg.ld)));
  return 1 / Math.sqrt(1 + Math.max(0, sw - 0.8));
}

// Pose nulle (toutes les clés à 0, focale à fov).
export const poseOf = (fov = 0) => { const o = {}; for (const k of KEYS) o[k] = 0; o.fov = fov; return o; };
