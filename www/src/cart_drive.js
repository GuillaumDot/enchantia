// www/src/cart_drive.js — Conduire l'attelage à l'écran (pur, 0 DOM/Three ni aléa). La simulation dit où en est l'attelage, case par
// case ; ici, un conducteur mène le cheval le long d'une route virtuelle, comme les véhicules des mondes ouverts : les cases passées et
// celles qui viennent font une ligne lissée, décalée dans la voie selon les habitudes du roulier ; il vise un point devant lui, d'autant
// plus loin qu'il va vite, tourne les guides sans à-coup, ralentit avant le virage et avant l'arrêt, reprend de l'élan ensuite, serre à
// droite quand on vient en face. Le cheval ne va donc plus de centre de case en centre de case, mais il reste à moins d'une case de sa
// place simulée (collisions justes). drive : une image ; driven : loco.js pose le cheval là où le conducteur l'a mené.
import { getNpc, hash2D } from './state.js';
import { MATH_CAPS } from './data_world.js';
import { lanePath } from './cart_lane.js';
import { rigKg } from './cart_load.js';
import { solidAt, occupantAt } from './collide.js';
import { ROADS } from './settlement.js';
import { mudCell } from './cart_road.js';

export const DRIVE = Object.freeze({ acc: 1.2, dec: 1.9, lat: 1.7, look: 1.5, ahead: 0.65, bend: 1.05, steer: 2.6, free: 0.95, tight: 0.22, snap: 9, back: 8, front: 7, rev: 1 });
// élan et freinage (m/s²) ; force de côté acceptée en virage ; point visé : mètres devant, plus x vitesse ; courbure la plus serrée (1/m) et sa vitesse ; écart au centre des cases, libre ou entre deux murs (m) ; au-delà, il apparaît à sa place ; cases gardées derrière, lues devant ; allure à reculons (m/s)
const FL = MATH_CAPS.FLAGS, AWAY = FL.ASLEEP | FL.COMBAT | FL.FLEE | FL.PRISON, same = (a, b) => a[0] === b[0] && a[1] === b[1];
const W5 = [1, 4, 6, 4, 1], wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// État neuf : le cheval sur la case (x, y), tourné vers yaw (0 = +z, comme loco.js).
export function newDrive(id, x, y, yaw) { return { id, x: x * 2, z: y * 2, yaw, v: 0, a: 0, al: 0, k: 0, S: 0, n: 0, t: 0, w: 0, T: 1, step: 2, past: [[x, y]], sig: '', Q: null, A: null, i0: 0, push: 0, long: 0, lat: 0, cx: 0, cz: 0, bk: 0, cut: new Map() }; }

// Habitude du roulier : où il se tient dans sa voie (m, + à droite) à la case n de son trajet ; il flâne un peu d'un bord à l'autre.
function habit(id, n) { const h = hash2D(id, 0x6a1d, 9) >>> 0, a = ((h & 255) / 255 - 0.4) * 0.5, p = (h >>> 8) & 63; return a + Math.sin(n * 0.31 + p) * 0.2 + Math.sin(n * 0.113 + p * 2.3) * 0.22; }

// Refait la ligne : R = cases passées, case présente (indice i0), cases qui viennent. room(x, y) : écart permis autour d'une case (m).
// Petite boucle (au relais, la simulation va au bout de la route, puis repasse par le carrefour pour prendre la suivante) : elle sort de la
// ligne, il tourne au carrefour. Une seule coupe par carrefour : un aller-retour sur les mêmes cases reste un aller-retour.
// Il s'y tient déjà (garé au bout, il apprend sa route en partant) : la ligne part de lui, il fait demi-tour. Le choix vaut pour toute la boucle (D.cut).
// Bout de voie (rien devant) : le dernier point reste sur sa case, il s'y gare juste.
function plan(D, ahead, room) {
  const R = [], pin = !ahead.length; let i0 = 0, floor = -1;
  const gap = (q) => Math.hypot(q[0] * 2 - D.x, q[1] * 2 - D.z), kept = (q, m, j) => { // combien de cases de la boucle il garde : jusqu'à celle où il se tient, aucune s'il n'y est pas
    const key = m + ':' + q; let v = D.cut.get(key); if (v === undefined) { let g = gap(q) - 0.3; v = 0; for (let i = j + 1; i < R.length; i++) if (gap(R[i]) < g) { g = gap(R[i]); v = i - j; } if (D.cut.size > 24) D.cut.clear(); D.cut.set(key, v); } return v;
  };
  const put = (q, m, here) => {
    for (let j = R.length - 2; j > floor && j >= R.length - 6; j--) if (same(R[j], q)) { const h = j + kept(q, m, j); R.length = Math.min(R.length, h + 1); if (i0 > h) i0 = h; for (let i = h - 1; i >= j; i--) R.push(R[i]); floor = R.length - 1; if (here) i0 = floor; return; }
    R.push(q); if (here) i0 = R.length - 1;
  };
  D.past.forEach((q, i) => put(q, D.n + i + 1 - D.past.length, i === D.past.length - 1)); ahead.forEach((q, i) => put(q, D.n + i + 1, false));
  const n = R.length, Q = new Float64Array(n * 2), A = new Float64Array(n); D.i0 = i0; D.R = R;
  let P = R; for (let m = 0; m < 2; m++) { const O = P; P = O.map((_, i) => { if (pin && i === n - 1) return O[i]; let x = 0, z = 0; for (let j = -2; j <= 2; j++) { const q = O[clamp(i + j, 0, n - 1)]; x += q[0] * W5[j + 2] / 16; z += q[1] * W5[j + 2] / 16; } return [x, z]; }); } // la marche d'escalier des cases devient une courbe
  for (let i = 0; i < n; i++) {
    const a = R[Math.max(0, i - 2)], b = R[Math.min(n - 1, i + 2)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, rx = -(b[1] - a[1]) / l, rz = (b[0] - a[0]) / l, free = room(R[i][0], R[i][1]), h = habit(D.id, D.n + i - D.i0) * Math.min(1, free) * (pin && i > n - 3 ? 0.3 : 1);
    let ox = (P[i][0] - R[i][0]) * 2 + rx * h, oz = (P[i][1] - R[i][1]) * 2 + rz * h; const o = Math.hypot(ox, oz); if (o > free) { ox *= free / o; oz *= free / o; } // entre deux murs : au milieu
    Q[i * 2] = R[i][0] * 2 + ox; Q[i * 2 + 1] = R[i][1] * 2 + oz; if (i) A[i] = A[i - 1] + Math.hypot(Q[i * 2] - Q[i * 2 - 2], Q[i * 2 + 1] - Q[i * 2 - 1]);
  }
  D.Q = Q; D.A = A;
}
// Point de la ligne à l'abscisse s : milieux des segments reliés par des arcs (courbe sans cassure). out = [x, z, tx, tz].
function at(D, s, out) {
  const { Q, A } = D, n = A.length; if (n < 2) { out[0] = Q[0]; out[1] = Q[1]; out[2] = Math.sin(D.yaw); out[3] = Math.cos(D.yaw); return out; }
  let i = 1; while (i < n - 1 && A[i] < s) i++;
  const u = clamp((s - A[i - 1]) / Math.max(1e-6, A[i] - A[i - 1]), -4, 4), p = (j, c) => Q[clamp(j, 0, n - 1) * 2 + c], a = i - 1, w = clamp(u, 0, 1);
  if (u < 0 || u > 1) { const l = Math.hypot(p(i, 0) - p(a, 0), p(i, 1) - p(a, 1)) || 1; out[2] = (p(i, 0) - p(a, 0)) / l; out[3] = (p(i, 1) - p(a, 1)) / l; out[0] = p(a, 0) + (p(i, 0) - p(a, 0)) * u; out[1] = p(a, 1) + (p(i, 1) - p(a, 1)) * u; return out; } // au-delà du bout : tout droit
  let X = 0; for (let c = 0; c < 2; c++) { // Catmull-Rom : la courbe passe par les points lissés
    const p0 = p(a - 1, c), p1 = p(a, c), p2 = p(i, c), p3 = p(i + 1, c), m = (p2 - p0) / 2, q = (p3 - p1) / 2, d = p1 - p2;
    out[c] = p1 + w * (m + w * (-3 * d - 2 * m - q + w * (2 * d + m + q))); out[c + 2] = m + w * (2 * (-3 * d - 2 * m - q) + 3 * w * (2 * d + m + q)); X += out[c + 2] ** 2;
  }
  X = Math.sqrt(X) || 1; out[2] /= X; out[3] /= X; return out;
}
const _a = [0, 0, 0, 0], _b = [0, 0, 0, 0];

// Une image. sim : { x, y (case du cheval), ahead (cases qui viennent, de la plus proche), go (il repartira au pas suivant), kg, push (m à
// droite, pour laisser passer), min (m qu'il peut dépasser) }. Rend D : x, z, yaw, v, vx, vz, long et lat (accélérations, pour la caisse).
export function drive(D, sim, dt, room = () => DRIVE.free) {
  if (!(dt > 0)) return D; dt = Math.min(dt, 0.1);
  const L = D.past[D.past.length - 1], sig = sim.ahead.map((q) => q[0] + ',' + q[1]).join(';'); D.t += dt; if (!sim.go) D.w += dt;
  if (sim.x !== L[0] || sim.y !== L[1]) { // la simulation a avancé : d'une case, ou de deux au trot
    const far = Math.max(Math.abs(sim.x - L[0]), Math.abs(sim.y - L[1])), B = D.past[D.past.length - 2]; if (far > 3) Object.assign(D, newDrive(D.id, sim.x, sim.y, sim.yaw ?? D.yaw));
    else if (B && B[0] === sim.x && B[1] === sim.y && sim.yaw !== undefined && (sim.x - L[0]) * Math.sin(sim.yaw) + (sim.y - L[1]) * Math.cos(sim.yaw) < 0.9 * Math.hypot(sim.x - L[0], sim.y - L[1])) { D.past.pop(); D.n--; D.t = D.w = 0; D.bk = 1; } // la simulation le fait reculer d'une case, tête toujours devant (ruelle, cart_turn.js ; dans un coude aussi) : il y revient à reculons ; caisse à la place du cheval, c'est un demi-tour, il tourne
    else {
      if (far > 1) { const w = sim.via && Math.max(Math.abs(sim.via[0] - L[0]), Math.abs(sim.via[1] - L[1])) <= 1 ? sim.via : [Math.round((sim.x + L[0]) / 2), Math.round((sim.y + L[1]) / 2)]; D.past.push(w); D.n++; }
      const a = D.past[D.past.length - 1]; D.past.push([sim.x, sim.y]); D.n++; D.bk = 0; D.step = Math.hypot(sim.x - a[0], sim.y - a[1]) * 2 + (far > 1 ? Math.hypot(a[0] - L[0], a[1] - L[1]) * 2 : 0); D.T = clamp(D.t - D.w, D.w > 0 ? 0.9 : 0.3, 7); D.t = D.w = 0;
      while (D.past.length > DRIVE.back) D.past.shift();
    }
    D.sig = null;
  }
  if (D.sig !== sig || !D.Q) { // où il en est sur la nouvelle ligne : jamais en deçà de ce qu'il avait déjà parcouru (virage replié : il prendrait la branche d'avant et tournerait en rond)
    const was = D.Q ? D.R[D.i0] : null, left = was ? D.A[D.i0] - D.S : 0; D.sig = sig; plan(D, sim.ahead, room);
    let lo = 0; if (was) for (let j = D.i0; j >= 0; j--) if (same(D.R[j], was)) { lo = Math.max(0, D.A[j] - left - 0.4); break; }
    let bd = 1e9, bs = lo; for (let s = lo, e = Math.min(D.A[D.A.length - 1], Math.max(lo, D.A[D.i0] + 2.5)); s <= e; s += 0.2) { at(D, s, _a); const d = (_a[0] - D.x) ** 2 + (_a[1] - D.z) ** 2; if (d <= bd) { bd = d; bs = s; } } D.S = bs;
  }
  at(D, D.S, _a); D.S = (D.A.length < 2 ? 0 : D.S) + clamp((D.x - _a[0]) * _a[2] + (D.z - _a[1]) * _a[3], D.v < 0 ? D.v * dt * 1.5 - 0.01 : -0.02, 0.5); at(D, D.S, _a); // sa projection sur la ligne, qui ne revient pas en arrière (sauf à reculons)
  let off = Math.hypot(D.x - _a[0], D.z - _a[1]); const end = D.A[D.i0];
  for (let s = D.S + 0.5, e = Math.min(D.S + 5, end + 0.9, D.A[D.A.length - 1]), o = off, hx = Math.sin(D.yaw), hz = Math.cos(D.yaw); s <= e; s += 0.5) { at(D, s, _b); const d = Math.hypot(D.x - _b[0], D.z - _b[1]); if (d < o - 0.3 || (d < o + 0.15 && hx * _b[2] + hz * _b[3] > 0.6 && hx * _a[2] + hz * _a[3] < -0.3)) { o = off = d; D.S = s; _a[0] = _b[0]; _a[1] = _b[1]; _a[2] = _b[2]; _a[3] = _b[3]; } } // virage replié (demi-tour au relais) : la branche du retour est plus près de lui que celle où il est, il coupe la pointe ; il a fait demi-tour sur un aller-retour : il est sur le retour
  const rem = end - D.S; if (off > DRIVE.snap || rem > DRIVE.snap + 4) { Object.assign(D, newDrive(D.id, sim.x, sim.y, D.yaw)); plan(D, sim.ahead, room); return Object.assign(D, { vx: 0, vz: 0 }); }
  // allure : celle de la simulation, corrigée de l'avance ou du retard ; moins vite avant un virage, avant l'arrêt
  const cruise = D.step / D.T, want = D.step * (0.55 - D.t / D.T); let v = clamp(cruise + (rem - Math.max(want, sim.go ? -(sim.min ?? 0.9) : 0)) * 0.8, 0, cruise * 1.35 + 0.35 + Math.max(0, rem - 4.5) * 0.8);
  if (!sim.go && D.t > D.T * 1.1) v = Math.max(v, 0.5); // l'arrêt : il finit sa case
  v = Math.min(v, sim.go ? Math.sqrt(6 * Math.max(0, rem + 1.2)) : Math.sqrt(2 * DRIVE.dec * 0.7 * Math.max(0, rem + 0.02))); // de quoi s'arrêter à temps : fort s'il le faut, en douceur quand il le sait
  for (let s = 0.8; s <= 3.6; s += 0.7) { at(D, D.S + s, _a); at(D, D.S + s + 0.9, _b); const k = Math.abs(wrap(Math.atan2(_b[2], _b[3]) - Math.atan2(_a[2], _a[3]))) / 0.9; if (k > 0.15) v = Math.min(v, Math.max(0.75, Math.sqrt(DRIVE.lat / k + 0.8 * s)) + Math.max(0, rem - 4.5)); } // le virage qui vient
  const tk = Math.abs(D.k); if (tk > 0.2) v = Math.min(v, Math.sqrt(DRIVE.lat * 1.3 / tk)); if (Math.abs(D.al) > 1) v = Math.min(v, 0.85); // il est en train de tourner ; sa route est derrière lui : il pivote presque sur place
  at(D, D.S, _a); const over = rem < (D.bk ? (sim.go ? -1.3 : -0.35) : sim.held || (!sim.go && !room(Math.round(D.x / 2), Math.round(D.z / 2))) ? -0.35 : -99) && _a[2] * Math.sin(D.yaw) + _a[3] * Math.cos(D.yaw) > 0; if (over) v = Math.max(-DRIVE.rev, (rem + 0.2) * 0.9); // un passant a surgi devant lui, il s'est arrêté sur l'angle d'un mur, ou la simulation le fait reculer : il recule au pas ; seulement en avance sur elle, il attend ; demi-tour en cours : il s'arrête là
  const heavy = 1 / (1 + (sim.kg || 240) / 900), v0 = D.v, a = clamp((v - v0) * 5, -DRIVE.dec * (v0 - v > 0.9 ? 1.6 : 1), DRIVE.acc * (0.5 + heavy)); // chargé, il s'élance moins vite
  D.a += (a - D.a) * Math.min(1, dt * 9); D.v = v0 + D.a * dt; if (D.v < 0 && !over && v0 >= 0) D.v = 0; if (Math.abs(D.v) < 0.03 && Math.abs(v) < 0.05) { D.v = 0; D.a = 0; }
  // guides : viser un point devant soi, tourner sans secousse ; sa route est derrière lui : il vise plus loin, là où elle va, pas la pointe du virage
  D.push += clamp((sim.push || 0) - D.push, -0.5 * dt, 0.5 * dt); D.far = (D.far || 0) + ((Math.abs(D.al) > 1 ? 2.6 : 0) - (D.far || 0)) * Math.min(1, dt * 4); const ld = DRIVE.look + DRIVE.ahead * Math.max(0, D.v) + D.far; at(D, D.S + ld, _b); const tx = _b[0] - _b[3] * D.push - D.x, tz = _b[1] + _b[2] * D.push - D.z, al = wrap(Math.atan2(tx, tz) - D.yaw), km = Math.min(D.v < 1 ? DRIVE.bend * 2 : DRIVE.bend, DRIVE.lat * 2.4 / Math.max(0.5, D.v * D.v)), kw = D.v < 0 ? 0 : clamp(Math.abs(al) > 1 ? Math.sign(al) * 9 : 2 * Math.sin(al) / Math.max(0.8, Math.hypot(tx, tz)), -km, km); // lancé, il ne peut pas braquer court ; à reculons, guides droites
  D.al = al; D.k += clamp(kw - D.k, -DRIVE.steer * dt, DRIVE.steer * dt);
  const w = D.k * D.v; D.yaw = wrap(D.yaw + w * dt); let vx = Math.sin(D.yaw) * D.v, vz = Math.cos(D.yaw) * D.v;
  at(D, D.S, _a); const lim = Math.min(0.8, room(Math.round(D.x / 2), Math.round(D.z / 2)) + 0.15), e = off > lim ? Math.min(1.5, (off - lim) * (lim < 0.8 ? 3 : 1.4)) / off : 0, q = Math.min(1, dt * 3); D.cx += ((_a[0] - D.x) * e - D.cx) * q; D.cz += ((_a[1] - D.z) * e - D.cz) * q; vx += D.cx; vz += D.cz; // trop loin de sa ligne (demi-tour serré) : il y revient en crabe, plus fort entre deux murs
  D.x += vx * dt; D.z += vz * dt; D.vx = vx; D.vz = vz; D.long = D.a; D.lat += (w * D.v - D.lat) * Math.min(1, dt * 8);
  return D;
}

// Ce que la simulation dit de l'attelage c : sa case, celles qui viennent (son détour, puis sa voie), s'il repartira au pas suivant, et
// de combien se serrer (m, + à droite) pour un attelage qui vient en face ou qu'il double ; min : de combien il peut devancer sa case (rien
// s'il suit un autre attelage de près : sa caisse est juste devant).
export function readRig(s, c) {
  const P = lanePath(s, c.r, c.d), n = P.length / 2, by = c.by || [], ahead = [], last = c.d > 0 ? n - 1 : 0, N = c.drv >= 0 ? s.dv.getUint32(c.drv * 64 + 32, true) : 0;
  for (let i = 0; i < by.length && ahead.length < DRIVE.front; i += 2) ahead.push([by[i], by[i + 1]]);
  let x = ahead.length ? ahead[ahead.length - 1][0] : c.x, y = ahead.length ? ahead[ahead.length - 1][1] : c.y;
  if (!(c.hs > 0)) for (let k = c.by ? c.kb : c.k + c.d; k >= 0 && k < n && ahead.length < DRIVE.front; k += c.d) { const u = P[k * 2], v = P[k * 2 + 1]; if (Math.max(Math.abs(u - x), Math.abs(v - y)) !== 1) break; ahead.push([u, v]); x = u; y = v; }
  let held = false, tail = false; if (ahead.length) { // la case d'après est prise (le héros planté là, un dormeur, un attelage arrêté ou de face) : il le voit et s'arrête à sa case, sans attendre que la simulation le bloque
    const [ax, ay] = ahead[0], w = s.wt && s.wt.cartAt && s.wt.cartAt.get(ax * 4096 + ay), o = w ? -1 : occupantAt(s, ax, ay, c.h); // un attelage s'y tient : c'est lui qu'on juge, pas son meneur assis sur la caisse
    held = w ? w !== c && !(w.st === 0 && w.r === c.r && w.d === c.d && !(w.stuck > 0)) : o >= 0 && o !== c.drv; tail = !!w && w !== c;
  }
  const go = c.st === 0 && !!(N & 1) && !(N & AWAY) && !(c.stuck > 0) && !(c.bog > 0) && !(c.tip > 0) && !(c.fix > 0) && c.rob === undefined && !c.cp && !c.hb && (c.k !== last || !!c.by) && ahead.length > 0 && !held && !(c.h >= 0 && s.dv.getUint32(c.h * 64 + 32, true) & FL.FLEE);
  let push = 0; const fx = c.x - c.cx, fy = c.y - c.cy, l = Math.hypot(fx, fy) || 1, L = s.w && s.w.carts;
  for (const q of L || []) if (q !== c && q.st < 2 && Math.abs(q.x - c.x) < 8 && Math.abs(q.y - c.y) < 8) {
    const dx = q.x - c.x, dy = q.y - c.y, lon = (dx * fx + dy * fy) / l, lat = (-dx * fy + dy * fx) / l; if (lon < -2.5 || lon > 6 || Math.abs(lat) > 2.4 || Math.abs(lat) < 0.4) continue;
    const k = -Math.sign(lat) * 0.5 * Math.min(1, (2.4 - Math.abs(lat)) / 1.2); if (Math.abs(k) > Math.abs(push)) push = k;
  }
  const b = (c.k - c.d) * 2; return { x: c.x, y: c.y, via: b >= 0 && b < P.length ? [P[b], P[b + 1]] : null, ahead, go, held, push, min: tail ? 0 : 0.9, kg: rigKg(c), yaw: Math.atan2(fx, fy), rough: (ROADS[c.r] && ROADS[c.r].wide ? 0.6 : 0.9) + Math.min(0.5, mudCell(s, c.x, c.y) * 0.05) }; // rough : cahots du sol
}
// Écart permis autour d'une case : libre en pleine route, presque rien si un mur, un arbre, l'eau la touche. Gardé par conducteur.
export function roomOf(s, D) {
  const M = D.room || (D.room = new Map());
  return (x, y) => {
    const now = s.grid && s.grid.recent ? s.grid.recent.n : 0; if (now !== D.rev || M.size > 96) { D.rev = now; M.clear(); } // un mur posé, un arbre tombé
    const key = x * 4096 + y; let v = M.get(key); if (v !== undefined) return v; v = solidAt(s, x, y) ? 0 : DRIVE.free;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if ((i || j) && solidAt(s, x + i, y + j)) v = Math.min(v, i && j ? 0.45 : DRIVE.tight);
    M.set(key, v); return v;
  };
}

// Une image du cheval attelé hm (son maillage) ; yaw : cap de la caisse. Le conducteur pose D.x, D.z, D.yaw ; loco.js y met le corps (u.drive).
// Rend null si le cheval n'est pas mené : dételé, sorti de sa case simulée, jeu en pause.
const _n = {};
export function lead(s, c, hm, yaw, dt) {
  const H = hm.userData, mv = H.mv, n = getNpc(s, c.h, _n); let D = H.drive; if (!(dt > 0) || !(dt < 1) || !mv) return D && D.on > 0 ? D : null;
  if (n.gridX !== c.x || n.gridY !== c.y || H.lift || H.fight || !(n.bitFlags & FL.ALIVE)) { if (D) D.on = 0; return null; } // mort en route : le corps reste où il tombe
  if (!D || D.id !== c.id || !(D.on > 0)) { D = H.drive = newDrive(c.id, c.x, c.y, yaw); D.x = hm.position.x; D.z = hm.position.z; D.v = Math.min(3, Math.hypot(mv.vx, mv.vz)); D.rd = 0; D.free = roomOf(s, D); } // il prend les guides là où est la bête
  if ((D.rd -= dt) <= 0 || D.sim.x !== c.x || D.sim.y !== c.y) { D.sim = readRig(s, c); D.rd = 0.15; }
  for (let r = dt; r > 1e-4; r -= 0.05) drive(D, D.sim, Math.min(r, 0.05), D.free); // une image longue : plusieurs pas
  D.on = 3; mv.vx = (D.x - hm.position.x) / dt; mv.vz = (D.z - hm.position.z) / dt; return D;
}
