// www/src/cam_feel.js — Le poids de la caméra (pur : ni moteur 3D ni page) : ce qu'un cadreur subit et trahit. Un coup la pousse dans le
// sens du choc puis elle revient (ressort amorti), et elle tremble d'un bruit continu, jamais d'un sinus, dont la force s'éteint avec
// l'ébranlement ; une chute la tasse ; en virage elle penche à peine, à la course et au galop la focale s'ouvre ; blessé à mort ou ivre,
// l'horizon tangue. Main humaine (handheld) pendant les plans. Tout est en angles : même force à l'écran de près comme de loin.
// Réglage « Secousses » coupé : tout reste à zéro. gfx_camera.js nourrit et applique ; gfx_shots.js s'en sert dans les plans.

export const FEEL = Object.freeze({
  GAIN: 1.55, DECAY: 1.75, POW: 1.5, HZ: 8.5, ATT: 45, // ébranlement par unité de secousse, extinction (1/s), courbe, fréquence (Hz), montée (1/s)
  YAW: 0.019, EL: 0.016, ROLL: 0.026, // amplitude pleine (rad)
  PUSH: 9, PUSH_W: 19, PUSH_Z: 0.42, DROP: 1.1, // recul dans le sens du coup : élan (m/s par unité), raideur, amorti ; chute : élan par mètre
  LEAN: 0.0032, LEAN_MAX: 0.014, LEAN_W: 2.6, // penché en virage : rad par m/s² de côté
  RUN_FOV: 2, RIDE_FOV: 3, FOV_W: 2.1, // focale ouverte à la course, au galop (°)
  SWAY: 0.021, SWAY_HZ: 0.23, SWAY_W: 1.1, // tangage (rad) : ivre, blessé à mort
  HAND: 0.0042 // main humaine d'un plan (rad)
});
const sm = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x)), clamp = (v, m) => (v < -m ? -m : v > m ? m : v);
const h1 = (i, k) => { let h = Math.imul(i ^ Math.imul(k + 11, 0x9e3779b1), 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1; };

// Bruit continu -1..1 (raccord du 5e degré : vitesse et accélération continues) ; k = voie indépendante.
export function noise1(t, k = 0) {
  const i = Math.floor(t), f = t - i, u = f * f * f * (f * (f * 6 - 15) + 10), a = h1(i, k);
  return a + (h1(i + 1, k) - a) * u;
}

export const feelState = () => ({ t: 0, tr: 0, amp: 0, seen: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, lean: 0, leanV: 0, fov: 0, fovV: 0, sw: 0, swV: 0, hx: 0, hz: 0, yaw: 0, el: 0, roll: 0 });

// Un choc de force k (0..1) le long de (dx, dz) ; drop : chute de tant de mètres, la caméra se tasse.
export function kickFeel(F, k, dx = 0, dz = 0, drop = 0) {
  F.tr = Math.min(1, Math.max(F.tr, F.tr * 0.5 + k * FEEL.GAIN));
  F.vx += dx * k * FEEL.PUSH; F.vz += dz * k * FEEL.PUSH; F.vy -= Math.min(4, drop) * FEEL.DROP;
  const v = Math.hypot(F.vx, F.vy, F.vz), m = 7; if (v > m) { F.vx *= m / v; F.vy *= m / v; F.vz *= m / v; } // plusieurs coups d'un trait ne la jettent pas au loin
}

function crit(F, k, to, w, dt) { // ressort critique exact (vitesse F[k + 'V'])
  const v = k + 'V', e = Math.exp(-w * dt), c1 = F[k] - to, c2 = F[v] + w * c1;
  F[k] = to + (c1 + c2 * dt) * e; F[v] = (c2 - w * (c1 + c2 * dt)) * e;
  if (Math.abs(F[k] - to) < 1e-6 && Math.abs(F[v]) < 1e-6) { F[k] = to; F[v] = 0; }
}
function bounce(F, k, dt) { // ressort amorti exact vers 0 : part d'un coup, revient, dépasse un peu, se pose
  const v = 'v' + k, w = FEEL.PUSH_W, a = FEEL.PUSH_Z * w, d = w * Math.sqrt(1 - FEEL.PUSH_Z * FEEL.PUSH_Z), e = Math.exp(-a * dt), c = Math.cos(d * dt), s = Math.sin(d * dt), x = F[k], b = (F[v] + a * x) / d;
  F[k] = e * (x * c + b * s); F[v] = e * (F[v] * c - (a * F[v] + w * w * x) / d * s);
  if (Math.abs(F[k]) < 1e-5 && Math.abs(F[v]) < 1e-4) F[k] = F[v] = 0;
}

// Un pas. I = { shake (déclencheur 0..1, monte d'un coup), dx, dz (sens du choc), vx, vz (vitesse filtrée du héros, m/s), rx, rz (droite de l'écran),
// hurt (0..1 : au bord de la mort), drunk (0..1), fight, on }. Sort dans F : yaw, el, roll (rad), x, y, z (m), fov (° en plus).
export function stepFeel(F, I, dt) {
  if (!(dt > 0)) return F;
  if (!I.on) { if (F.on !== false) Object.assign(F, feelState(), { on: false, hx: I.vx, hz: I.vz }); return F; }
  F.on = true; F.t += dt;
  if (I.shake > F.seen + 0.01) kickFeel(F, I.shake, I.dx, I.dz);
  F.seen = I.shake;
  F.tr = Math.max(0, F.tr - FEEL.DECAY * dt); F.amp += (Math.pow(F.tr, FEEL.POW) - F.amp) * (1 - Math.exp(-FEEL.ATT * dt)); if (F.amp < 1e-5) F.amp = 0;
  bounce(F, 'x', dt); bounce(F, 'y', dt); bounce(F, 'z', dt);
  const sp = Math.hypot(I.vx, I.vz), lat = ((I.vx - F.hx) * I.rx + (I.vz - F.hz) * I.rz) / dt; F.hx = I.vx; F.hz = I.vz;
  crit(F, 'lean', I.fight ? 0 : clamp(-lat * FEEL.LEAN * sm((sp - 1.5) / 2), FEEL.LEAN_MAX), FEEL.LEAN_W, dt); // il tourne en courant : le cadre penche avec lui
  crit(F, 'fov', I.fight ? 0 : FEEL.RUN_FOV * sm((sp - 2.6) / 1.4) + FEEL.RIDE_FOV * sm((sp - 5) / 3), FEEL.FOV_W, dt);
  crit(F, 'sw', Math.min(1, Math.max(I.drunk || 0, (I.hurt || 0) * 0.45)), FEEL.SWAY_W, dt);
  const n = F.t * FEEL.HZ, w = F.t * FEEL.SWAY_HZ, A = F.amp, S = F.sw * FEEL.SWAY;
  F.yaw = A ? A * FEEL.YAW * noise1(n, 1) : 0; F.el = A ? A * FEEL.EL * noise1(n, 2) : 0; F.roll = F.lean + (A ? A * FEEL.ROLL * noise1(n, 3) : 0);
  if (S > 1e-6) { F.yaw += S * 0.55 * noise1(w, 4); F.el += S * 0.4 * noise1(w * 1.3, 5); F.roll += S * 1.4 * noise1(w * 0.8, 6); } // l'horizon tangue
  return F;
}

// Main humaine d'un plan : dérive lente et petit tremblé, k = force (0 trépied, 1 épaule).
export function handheld(t, k, out = {}) {
  const a = k * FEEL.HAND;
  out.yaw = a * (noise1(t * 0.42, 21) + 0.3 * noise1(t * 1.7, 22)); out.el = a * 0.8 * (noise1(t * 0.37, 23) + 0.3 * noise1(t * 1.9, 24)); out.roll = a * 0.9 * noise1(t * 0.31, 25);
  return out;
}
