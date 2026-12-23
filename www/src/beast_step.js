// www/src/beast_step.js — Les pattes d'une bête posées sur le sol réel (pur : ni Three, ni page, ni aléa). Jusqu'ici les pattes d'un
// quadrupède battaient l'air devant un sol qui défilait : elles patinaient, s'enfonçaient en montée, flottaient en descente. Ici chaque
// patte est un point du monde : posée, elle ne bouge plus et le corps passe au-dessus ; levée, elle vole vers l'endroit où la bête sera
// quand elle la reposera. La phase et l'allure viennent de beast_phase (pas, trot, galop) ; la foulée suit la loi d'Alexander, vraie de
// la souris à l'éléphant : elle ne dépend que de la vitesse rapportée à la taille (nombre de Froude), si bien qu'un renard trottine quand
// un cheval marche. À l'arrêt, une patte mal placée se replace, jamais deux du même côté. legSolve plie hanche et genou pour que le bout
// de la patte soit au point voulu. beastGait : l'élan, le frein et le virage selon la masse. Lu par beast_gait, beast_paws, gait_feed.
import { gaitMix } from './beast_phase.js';

export const PAWS = Object.freeze({
  alex: 2.3, pow: 0.3, min: 0.35, max: 5, // foulée (cycle complet) = alex × hanche × Froude^pow, bornée (× hanche)
  trot: [0.6, 0.95], gallop: [1.3, 1.75], flee: 1.3, // vitesse relative v / √(g × hanche) où l'allure change ; en fuite elle galope plus tôt
  trav: 0.8, limp: 0.16, // chemin d'un appui au plus (× hanche) : au-delà, la bête quitte le sol entre deux appuis ; appui écourté de la patte blessée
  lift: [0.07, 0.1, 0.15], fore: 0.5, go: 0.12, // hauteur du pas (× hanche) au pas, au trot, au galop ; part de l'appui devant la hanche ; m/s : elle marche
  err: 0.13, yaw: 0.5, rest: 0.12, T: 0.33, far: 1.7, lag: 0.3, air: 0.62, // à l'arrêt : écart toléré (× hanche), pivot (rad/s) ; pause entre deux pas, durée d'un pas (s, × √hanche) ; reposées d'un coup ; retard toléré en marche ; vol le plus long (s)
  reach: 0.992, soft: 0.02, low: 0.7, w: 40, lead: 0.015, side: 0.45, knee: 1.9, glide: 0.35, gMax: 0.13 // patte jamais tout à fait tendue ; tronc tenu bas (part de ce que demande la foulée) pour que les pattes restent un peu pliées ; écart de côté, pli au plus (rad) ; l'épaule et la hanche glissent avec la patte (part, × hanche au plus)
});
const G9 = 9.81, clamp = (x, a, b) => (x < a ? a : x > b ? b : x), s01 = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, frac = (x) => x - Math.floor(x);

// Vitesse relative (racine du nombre de Froude) et longueur d'un cycle complet (m) à v m/s pour une hanche à h m.
export const froudeOf = (v, h) => v / Math.sqrt(G9 * h);
export function strideOf(v, h) { return h * clamp(PAWS.alex * (v * v / (G9 * h)) ** PAWS.pow * (1 + 0.25 * s01(1.2, 2.2, froudeOf(v, h))), PAWS.min, PAWS.max); } // au galop l'échine s'ouvre : foulée un quart plus longue
// Poids voulus [pas, trot, galop] dans out ; gal : part de galop de l'espèce (la vache n'en fait guère).
export function gaitWant(v, h, flee, gal, out) {
  const u = froudeOf(v, h) * (flee ? PAWS.flee : 1), t = s01(PAWS.trot[0], PAWS.trot[1], u), g = s01(PAWS.gallop[0], PAWS.gallop[1], u) * gal;
  out[0] = 1 - t; out[1] = t * (1 - g); out[2] = t * g; return out;
}
// Part du cycle où la patte porte : celle de l'allure, écourtée quand la foulée dépasse ce que la patte peut balayer.
export function dutyOf(D, stride, h) { return Math.min(D, PAWS.trav * h / stride); }

const paw = () => ({ x: 0, y: 0, z: 0, sw: 0, s: 0, T: 0.2, fx: 0, fy: 0, fz: 0, tx: 0, ty: 0, tz: 0, pu: 0, d: 0.6, up: 0 });
export function pawsNew(n = 4) { return { p: Array.from({ length: n }, paw), on: false, mv: false, idle: 0, land: 0, trav: 0 }; }
const HO = [0, 0], MX = {};
// Où la patte i se pose au repos (monde), le corps à (x, z) et tourné de yaw. B.home[i] : [x, z] dans le repère du corps, à l'échelle.
export function homeOf(B, i, x, z, yaw, o) { const c = Math.cos(yaw), s = Math.sin(yaw), a = B.home[i][0], b = B.home[i][1]; o[0] = x + c * a + s * b; o[1] = z - s * a + c * b; return o; }
export function pawsSeat(G, B, ground) { for (let i = 0; i < G.p.length; i++) { const p = G.p[i]; homeOf(B, i, B.x, B.z, B.yaw, HO); p.x = HO[0]; p.z = HO[1]; p.y = ground(p.x, p.z); p.sw = 0; p.pu = 1; } G.on = true; G.idle = 0; return G; }
function lift(p, T, up) { p.sw = 1; p.s = 0; p.T = T; p.fx = p.x; p.fy = p.y; p.fz = p.z; p.up = up; }

// Une image. B : { x, z, vx, vz (m/s), yaw, yr (rad/s), h (hanche, m), ph (phase commune, qui avance), gw [pas, trot, galop], stride (m),
// limp (patte blessée, -1), k (hauteur du pas, 1), home }. ground(x, z) : hauteur du sol. Rend G ; G.land : bits des pattes posées à cette image ; G.trav : chemin d'un appui (m).
export function pawsStep(G, B, dt, ground) {
  const P = G.p, h = B.h, spd = Math.hypot(B.vx, B.vz), mv = spd > PAWS.go, cyc = clamp(B.stride / Math.max(0.05, spd), 0.24, 1.9), gs = B.gw[0] + B.gw[1] + B.gw[2] || 1, was = G.mv; G.land = 0; G.mv = mv;
  if (!G.on) return pawsSeat(G, B, ground);
  for (let i = 0; i < P.length; i++) { homeOf(B, i, B.x, B.z, B.yaw, HO); if (Math.hypot(P[i].x - HO[0], P[i].z - HO[1]) > PAWS.far * h) return pawsSeat(G, B, ground); }
  const up = h * (B.k || 1) * (B.gw[0] * PAWS.lift[0] + B.gw[1] * PAWS.lift[1] + B.gw[2] * PAWS.lift[2]) / gs; let trav = 0;
  for (let i = 0; i < P.length; i++) { // en marche : la phase dit quand chaque patte part
    const p = P[i], M = gaitMix(B.gw, i, MX), d = Math.max(0.15, dutyOf(M.duty, B.stride, h) - (B.limp === i ? PAWS.limp : 0)), q = frac(B.ph + M.off), u = q >= d ? (q - d) / (1 - d) : -1, new1 = u >= 0 && (!p.pu || (!was && u < 0.6)); p.pu = u >= 0 ? 1 : 0; p.d = d;
    trav = Math.max(trav, spd * cyc * d); if (!mv || p.sw) continue;
    if (new1) { lift(p, clamp((1 - q) * cyc, 0.07, PAWS.air), up); continue; }
    homeOf(B, i, B.x, B.z, B.yaw, HO); const e = Math.hypot(p.x - HO[0], p.z - HO[1]) / h; // restée en arrière (départ, bousculade) : elle rattrape le corps
    if (e > spd * cyc * d * (1 - PAWS.fore) / h + PAWS.lag) lift(p, clamp((1 - d) * cyc * 0.7, 0.1, 0.3), up);
  }
  G.trav = mv ? trav : 0; G.idle += dt;
  if (!mv) settle(G, B, h);
  const rk = mv ? (B.gw[1] * 0.6 + B.gw[2]) / gs : 0, ux = mv ? B.vx / spd : 0, uz = mv ? B.vz / spd : 0;
  for (let i = 0; i < P.length; i++) { // en vol : de l'endroit quitté à celui où la patte sera sous le corps ; elle quitte le sol en douceur et s'y repose franchement
    const p = P[i]; if (!p.sw) continue; p.s = Math.min(1, p.s + dt / p.T); const left = (1 - p.s) * p.T, a = mv ? spd * cyc * p.d * PAWS.fore : 0;
    homeOf(B, i, B.x + B.vx * left + ux * a, B.z + B.vz * left + uz * a, B.yaw + clamp((B.yr || 0) * (left + (mv ? 0 : 0.1)), -0.8, 0.8), HO); p.tx = HO[0]; p.tz = HO[1]; p.ty = ground(p.tx, p.tz);
    const e = s01(0, 1, p.s) + (p.s - s01(0, 1, p.s)) * 0.2 * rk, arc = Math.sin(Math.PI * p.s ** 0.85) ** (1 + (0.6 + rk) * (1 - p.s)); p.x = p.fx + (p.tx - p.fx) * e; p.z = p.fz + (p.tz - p.fz) * e; p.y = Math.max(p.fy + (p.ty - p.fy) * e, ground(p.x, p.z) + p.up * 0.3 * arc) + p.up * arc;
    if (p.s >= 1) { p.sw = 0; p.x = p.tx; p.z = p.tz; p.y = p.ty; G.land |= 1 << i; G.idle = 0; }
  }
  return G;
}
// À l'arrêt : la patte la plus mal placée se replace ; en pivotant, sa diagonale part avant qu'elle soit posée. Jamais trois en l'air.
function settle(G, B, h) {
  const P = G.p, pv = Math.abs(B.yr || 0) > PAWS.yaw; let n = 0, a = -1, k = -1, worst = pv ? 0.45 : 1; for (let i = 0; i < P.length; i++) if (P[i].sw) { n++; a = i; }
  if (n > 1 || (n === 1 && (!pv || P[a].s < 0.35)) || (!n && !pv && G.idle < PAWS.rest)) return;
  for (let i = 0; i < P.length; i++) { if (P[i].sw || (n && i !== 3 - a)) continue; homeOf(B, i, B.x, B.z, B.yaw, HO); const e = Math.hypot(P[i].x - HO[0], P[i].z - HO[1]) / (h * PAWS.err); if (e > worst) { worst = e; k = i; } }
  if (k >= 0) lift(P[k], clamp(PAWS.T * Math.sqrt(h) * (pv ? 0.72 : 1), 0.12, 0.45), h * PAWS.lift[0] * clamp(0.5 + worst * 0.2, 0.6, 1.1));
}

// Mesures d'une patte : a = hanche -> genou, p = genou -> bout de la patte (repos, repère du corps, [x, y, z]). front : le canon plie vers l'arrière (devant) ou vers l'avant (derrière).
const ang = (y, z) => Math.atan2(-z, -y);
export function legOf(a, p, front) { return { ax: a[0], ay: a[1], az: a[2], py: p[1], pz: p[2], x: a[0] + p[0], l1: Math.hypot(a[1], a[2]), l2: Math.hypot(p[1], p[2]), k0: ang(p[1], p[2]) - ang(a[1], a[2]), sg: front ? 1 : -1 }; }
// Rotations (o.h hanche en X, o.z hanche en Z, o.k genou en X ; ordre XYZ) qui mettent le bout de la patte à (vx, vy, vz) de la hanche ; trop loin : elle se tend en douceur.
export function legSolve(L, vx, vy, vz, o) {
  const m = L.l1 + L.l2, s = m * PAWS.soft, d0 = Math.sqrt(Math.max(m * m * 0.06, vx * vx + vy * vy + vz * vz - L.x * L.x)), e = d0 - (m - s), d = e > 0 ? m - s * Math.exp(-e / s) : d0;
  const k = L.sg * Math.min(PAWS.knee, Math.acos(clamp((d * d - L.l1 * L.l1 - L.l2 * L.l2) / (2 * L.l1 * L.l2), -1, 1))) - L.k0, c = Math.cos(k), w = Math.sin(k), y = L.ay + L.py * c - L.pz * w, z = L.az + L.py * w + L.pz * c;
  const zt = Math.asin(clamp((vx - L.x) / Math.max(0.05, -y), -PAWS.side, PAWS.side)), y1 = L.x * Math.sin(zt) + y * Math.cos(zt);
  o.k = k; o.z = zt; o.h = Math.atan2(Math.sin(ang(vy, vz) - ang(y1, z)), Math.cos(ang(vy, vz) - ang(y1, z))); return o;
}
// De combien (m) la hanche à (x, y, z) doit descendre pour que la patte p l'atteigne (R : longueur) ; négatif : elle a de la marge. mid : la demi-foulée, pour une patte qui va se poser.
export function reachDrop(p, x, y, z, R, mid) {
  if (!p.sw) { const d = Math.min(R * 0.92, Math.hypot(p.x - x, p.z - z)); return y - p.y - Math.sqrt(R * R - d * d); }
  const d = Math.min(R * 0.92, mid); return y - p.ty - Math.sqrt(R * R - d * d) - (1 - s01(0.45, 1, p.s)) * R * 0.35;
}

// L'élan, le frein et le virage d'une bête de kg (même fiche que gait.gaitOf : loco.js la lit) : une vache met du temps, un renard vire sur place.
export function beastGait(kg, out = {}) {
  const m = clamp((kg || 60) / 72, 0.06, 9), r = m ** 0.22;
  out.m = m; out.acc = clamp(7.5 / r, 4, 12); out.dec = clamp(9 / r, 5, 14); out.wa = clamp(2.6 / r, 1.5, 4.2); out.wd = clamp(3.2 / r, 2, 5); out.turn = clamp(1.5 / r, 0.8, 2.4); out.yaw = clamp(4.6 / r, 2.4, 6); out.body = 9; // yaw : rad/s au plus, à l'arrêt
  out.lean = 0.004; out.settle = 0.3; out.sway = 0; out.dip = 0; out.tempo = 1; out.beast = 1; return out;
}
