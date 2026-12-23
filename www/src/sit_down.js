// www/src/sit_down.js — S'asseoir, se coucher, se relever en deux temps (pur : 0 Three, 0 DOM, 0 aléa). Personne ne glisse plus d'une
// case à son banc ni ne marche sur le matelas : on vient à pied jusque devant l'assise (hors de son emprise, en la contournant s'il le
// faut), on s'arrête, on lui tourne le dos, puis le corps recule dessus pendant le geste (chair_sit, bed_in, lie_down) ; au lit, on
// s'assied au bord avant de s'allonger. Se lever est le même chemin à l'envers, avant de repartir. Même règle dehors (gfx_use.js), dans
// les pièces (gfx_interior.js), pour le héros comme pour les autres ; le rendu (sit_fx.js) tient le corps par u.seat.
//   sitAsk(P, lie, o, fx, fz, rad, R, free)  la demande : P = où finit la racine { x, y, z, yaw } (y au ras de la couche si l'on se couche),
//       o = l'objet { x, z, rot, x0, x1, z0, z1 } (m, emprise dans son repère), (fx, fz) d'où l'on vient, free(x, z) : on peut s'y tenir
//   sitStep(S, want, b, dt)  une image : S = { ph: 'go', t: 0, R }, b = le corps { x, y, z, yaw, spd, gy (sol devant l'assise) }. Rend la
//       phase : go (il vient : S.sp où aller, S.face et S.yaw quand il se tourne), in, on, out (S.P : la pose tenue), '' (rendu à sa marche)
//   sitClip(act, slot)  la tenue assise du moment selon l'activité ; slot : tranche de 20 min, décalée pour chacun
// gap : m du siège à la place devant lui ; skin : jeu hors de l'emprise ; near, spd : arrivé ; lock : m d'où il quitte le chemin des cases ; turn : écart
// de cap permis ; face : s au plus pour se tourner ; wait : s au plus pour venir, plus le trajet ; far : m au-delà desquels on le pose ; hip : des fesses à la racine.
export const SIT = Object.freeze({ gap: 0.45, skin: 0.04, near: 0.14, spd: 0.2, lock: 1.9, turn: 0.35, step: 0.45, face: 1.3, wait: 2.5, far: 7, hip: 0.45, high: 0.3, edge: 0.15,
  chair: [0.9, 1.1], bed: [1.7, 0.95], lie: [1.6, 0.9] }); // [durée du geste de passage, vitesse au lever] : anim_graph.TRANS
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), lim = (v, a, b) => Math.max(a, Math.min(b, v)), sm = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

export function sitAsk(P, lie, o, fx, fz, rad = 0.3, R = {}, free = null) {
  const c = Math.cos(o.rot), s = Math.sin(o.rot), dx = P.x - o.x, dz = P.z - o.z, lx = dx * c - dz * s, lz = dx * s + dz * c;
  const edge = (a) => { // de l'assise au bord de l'emprise dans la direction a
    const wx = Math.sin(a), wz = Math.cos(a), ux = wx * c - wz * s, uz = wx * s + wz * c, tx = ux > 1e-6 ? (o.x1 - lx) / ux : ux < -1e-6 ? (o.x0 - lx) / ux : 1e9, tz = uz > 1e-6 ? (o.z1 - lz) / uz : uz < -1e-6 ? (o.z0 - lz) / uz : 1e9;
    return Math.max(0, Math.min(tx, tz));
  };
  const gap = (a) => Math.max(SIT.gap, edge(a) + rad + SIT.skin);
  let a = P.yaw;
  if (lie) { // au lit : le côté libre le plus proche, sinon le pied ; choisi une fois (R.sd)
    if (R.sd === undefined) { let best = 1e9; for (const q of [Math.PI / 2, -Math.PI / 2, 0]) { const w = P.yaw + q, g = gap(w), x = P.x + Math.sin(w) * g, z = P.z + Math.cos(w) * g, d = Math.hypot(x - fx, z - fz) + (q ? 0 : 5) + (free && !free(x, z) ? 20 : 0); if (d < best) { best = d; R.sd = q; } } }
    a = P.yaw + R.sd;
  }
  const g = gap(a), e = lie ? Math.max(0, edge(a) - SIT.edge) : 0, hi = lie && (P.hi !== undefined ? P.hi : P.y > SIT.high);
  R.lie = lie; R.hi = hi; R.x = P.x; R.y = P.y; R.z = P.z; R.yaw = P.yaw; R.fyaw = a; R.fx = P.x + Math.sin(a) * g; R.fz = P.z + Math.cos(a) * g;
  R.mx = P.x + Math.sin(a) * e; R.mz = P.z + Math.cos(a) * e; R.my = hi ? P.y - SIT.hip : P.y; // assis au bord du lit
  R.o = o; R.rad = rad; return R;
}

// Le coin par où passer si l'objet barre la route du corps vers la place devant l'assise ; null : la voie est libre.
const VIA = { x: 0, z: 0 };
function around(R, x, z) {
  const o = R.o, c = Math.cos(o.rot), s = Math.sin(o.rot), ax = (x - o.x) * c - (z - o.z) * s, az = (x - o.x) * s + (z - o.z) * c, bx = (R.fx - o.x) * c - (R.fz - o.z) * s, bz = (R.fx - o.x) * s + (R.fz - o.z) * c;
  let t0 = 0, t1 = 1; const cut = (p, d, lo, hi) => { if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) t1 = -1; return; } const u = (lo - p) / d, v = (hi - p) / d; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)); };
  cut(ax, bx - ax, o.x0 - 0.05, o.x1 + 0.05); cut(az, bz - az, o.z0 - 0.05, o.z1 + 0.05); if (t0 >= t1) return null;
  const r = R.rad + 0.08; let best = 1e9;
  for (const px of [o.x0 - r, o.x1 + r]) for (const pz of [o.z0 - r, o.z1 + r]) { const d = Math.hypot(px - ax, pz - az) + Math.hypot(px - bx, pz - bz) + (Math.hypot(px - ax, pz - az) < 0.12 ? 9 : 0); if (d < best) { best = d; VIA.x = o.x + px * c + pz * s; VIA.z = o.z - px * s + pz * c; } }
  return VIA;
}

// La pose du corps à l'avancement k du geste (0 : debout devant, A ; 1 : sur l'assise) : la même courbe pour s'asseoir et se relever.
function pose(R, A, k, P) {
  if (!R.lie) { const e = sm(k); P.x = A.x + (R.x - A.x) * e; P.y = A.y + (R.y - A.y) * e; P.z = A.z + (R.z - A.z) * e; P.yaw = A.yaw + wrap(R.yaw - A.yaw) * sm(k * 2); return P; }
  const e = sm(k / 0.3), f = sm((k - 0.32) / 0.63); // au bord, puis les jambes montent et le corps s'allonge en tournant
  P.x = A.x + (R.mx - A.x) * e + (R.x - R.mx) * f; P.z = A.z + (R.mz - A.z) * e + (R.z - R.mz) * f; P.y = A.y + (R.my - A.y) * e + (R.y - R.my) * f;
  P.yaw = A.yaw + wrap(R.fyaw - A.yaw) * e + wrap(R.yaw - R.fyaw) * f; return P;
}
const dur = (R) => SIT[!R.lie ? 'chair' : R.hi ? 'bed' : 'lie'];

export function sitStep(S, want, b, dt) {
  const R = S.R; S.ev = ''; S.t += dt; S.P = S.P || { x: b.x, y: b.y, z: b.z, yaw: b.yaw };
  if (S.ph === 'go') {
    if (!want) return (S.ph = '');
    const d = Math.hypot(R.fx - b.x, R.fz - b.z); if (S.wait === undefined) { S.wait = SIT.wait + d / 1.2; S.still = 0; S.f = 0; }
    S.still = b.spd < 0.05 ? S.still + dt : 0; if (d < SIT.lock || S.still > 0.4) S.near = true; // loin : il suit les cases de la simulation, qui contournent les murs
    if ((d < SIT.near && b.spd < SIT.spd) || (S.still > 0.6 && d < 0.6) || S.t > S.wait) S.face = true;
    if (!S.face) { S.sp = S.near ? S.sp || { x: 0, z: 0 } : null; if (S.sp) { const v = around(R, b.x, b.z); S.sp.x = v ? v.x : R.fx; S.sp.z = v ? v.z : R.fz; } return 'go'; }
    const w = wrap(R.fyaw - b.yaw); S.f += dt; S.sp = S.sp || { x: 0, z: 0 }; S.sp.x = b.x; S.sp.z = b.z; S.yaw = b.yaw + lim(w, -SIT.step, SIT.step); // arrêté, il se retourne à petits pas
    if (Math.abs(w) > SIT.turn && S.f < SIT.face) return 'go';
    S.A = { x: b.x, y: b.y, z: b.z, yaw: b.yaw }; S.k = 0; S.ph = S.ev = 'in';
  } else if (!want && S.ph !== 'out') S.ph = S.ev = 'out';
  else if (want && S.ph === 'out') S.ph = S.ev = 'in';
  const D = dur(R), h = Math.min(dt, 0.1) / D[0];
  if (S.ph === 'out') {
    if (S.k <= 0) return (S.ph = ''); // debout devant l'assise : il repart de là
    S.k = Math.max(0, S.k - h * D[1] * (S.rate || 1)); S.A.y = b.gy;
  } else if (S.ph === 'in') { S.k = Math.min(1, S.k + h); if (S.k >= 1) sitStep.on(S, b.gy); }
  pose(R, S.A, S.k, S.P); return S.ph;
}
// Déjà assis (découvert ainsi, partie reprise, trop loin pour venir à pied) : posé sans passage.
sitStep.on = (S, gy) => { S.ph = 'on'; S.k = 1; S.A = { x: S.R.fx, y: gy, z: S.R.fz, yaw: S.R.fyaw }; S.P = pose(S.R, S.A, 1, S.P || {}); return S; };

export function sitClip(act, slot) {
  const k = ((slot % 12) + 12) % 12; if (act === 'eat') return k % 3 === 2 ? 'chair_drink' : 'chair_eat';
  return (act === 'social' || act === 'drink') && k % 4 === 1 ? 'chair_drink' : 'sit_tavern';
}
