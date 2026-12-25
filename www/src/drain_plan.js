// www/src/drain_plan.js — Le plan des égouts d'un bourg et de la vieille galerie (pur ; aléa = graine). Rien n'est écrit dans la partie : la graine, la
// taille du bourg et ses bouches suffisent à tout retrouver. En coordonnées du jour (la case d'en bas est sous celle d'en haut, drain_map.js la décale).
//   drainPlan(seed, T, F)    T { id, x, y, r, kind }, F les pieds des échelles [[x, y]…] -> { at Map(clé -> genre DK), hall [x, y], nooks [[x, y]…], lamps, ax }
//     un collecteur droit (un quai, la rigole, un quai) dans le sens où les bouches s'étalent ; au milieu la citerne et ses piliers ; de chaque échelle
//     un boyau qui le rejoint ; sauf au village, un second boyau le double et se referme sur lui : on y tourne en rond, on y sème qui vous suit ; des
//     réduits au sec, sur les côtés, où l'on dort et où l'on cache
//   roadPlan(seed, a, b)     la vieille galerie de a à b : { at, line [[x, y]…], rooms [[x, y, rx, ry]…] } ; elle serpente, large de trois cases, avec une salle toutes les quarante cases
import { hash2D } from './state.js';
import { vnoise } from './land.js';

export const DK = Object.freeze({ walk: 1, run: 2, pool: 3, hall: 4, nook: 5, foot: 6, old: 7, room: 8 }); // quai ou boyau, rigole, bassin (on n'y marche pas), citerne, réduit, pied d'échelle, vieille galerie, sa salle
// mouths : bouches par bourg ; gap : entre deux bouches (part du rayon, au moins 6 cases) ; hall : demi-citerne [long, large, bassin long, bassin large] ; nooks : réduits ; ring : écart du second boyau
export const DRAIN = Object.freeze({ kinds: Object.freeze({ city: { mouths: 5, hall: [6, 4, 3, 1], nooks: 6, ring: 8 }, town: { mouths: 3, hall: [5, 3, 2, 1], nooks: 4, ring: 7 }, village: { mouths: 2, hall: [3, 2, 1, 0], nooks: 2, ring: 0 } }), gap: 0.5, room: 40, sway: 9 });
const K = (x, y) => (((x & 0xffff) << 16) | (y & 0xffff)) >>> 0, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), med = (L) => { const q = [...L].sort((a, b) => a - b), m = q.length >> 1; return q.length & 1 ? q[m] : Math.round((q[m - 1] + q[m]) / 2); };

export function drainPlan(seed, T, F) {
  const Z = DRAIN.kinds[T.kind], at = new Map(), nooks = [], lamps = [], h = (a, b) => hash2D(T.id * 131 + a, b, seed ^ 0xd7a1) >>> 0;
  const span = (i) => Math.max(...F.map((f) => f[i])) - Math.min(...F.map((f) => f[i])), ax = span(0) >= span(1) ? 0 : 1, U = F.map((f) => f[ax]), W = F.map((f) => f[1 - ax]); // u le long du collecteur, w en travers
  const XY = (u, w) => (ax ? [w, u] : [u, w]), key = (u, w) => { const q = XY(u, w); return K(q[0], q[1]); }, put = (u, w, k) => { const q = key(u, w), o = at.get(q); if (o === undefined || o === DK.walk || k >= DK.hall) at.set(q, k); }, has = (u, w) => at.has(key(u, w));
  const [hu, hw, pu, pw] = Z.hall, mid = Math.round((Math.min(...U) + Math.max(...U)) / 2); let c = clamp(med(W), T[ax ? 'x' : 'y'] - (T.r >> 1), T[ax ? 'x' : 'y'] + (T.r >> 1));
  if (W.every((w) => Math.abs(w - c) < 2)) c += (h(1, 1) & 1 ? 1 : -1) * 4; // tous sur la même ligne : le collecteur passe à côté des échelles
  let hx = mid, far = -1e9; for (let u = mid - hu - 9; u <= mid + hu + 9; u++) { const d = Math.min(3, ...F.map((f, i) => Math.max(Math.abs(U[i] - u) - hu, Math.abs(W[i] - c) - hw))) - Math.abs(u - mid) * 0.15; if (d > far) { far = d; hx = u; } } // la citerne, loin des échelles
  const lo = Math.min(...U, hx - hu - 3) - 3, hi = Math.max(...U, hx + hu + 3) + 3, jog = pw ? (h(2, 2) % 3) - 1 : 0, cw = (u) => (u > hx ? c + jog : c); // le collecteur décale d'une case après la citerne
  for (let u = lo; u <= hi; u++) for (let w = -1; w <= 1; w++) put(u, cw(u) + w, w ? DK.walk : DK.run);
  for (let u = -hu; u <= hu; u++) for (let w = -hw; w <= hw; w++) { const q = key(hx + u, c + w), run = Math.abs(u) > pu && w === cw(hx + u) - c; at.set(q, Math.abs(u) <= pu && Math.abs(w) <= pw ? DK.pool : run ? DK.run : DK.hall); }
  if (pw) for (const a of [-1, 1]) for (const b of [-1, 1]) at.delete(key(hx + a * (pu + 1), c + b * (pw + 1))); // quatre piliers
  const link = (u, w0, w1, s) => { const d = Math.sign(w1 - w0) || 1; for (let w = w0; w !== w1 + d; w += d) { put(u, w, DK.walk); put(u + s, w, DK.walk); } };
  F.forEach((f, i) => { const s = Math.sign(hx - U[i]) || 1; link(U[i], W[i], cw(U[i]), s); });
  const rs = W.filter((w) => w > c).length * 2 >= W.length ? 1 : -1, w2 = c + rs * Z.ring; if (Z.ring) { // le second boyau, du côté où il y a le plus d'échelles
    const s = rs; for (let u = lo + 1; u <= hi - 1; u++) { put(u, w2, DK.walk); put(u, w2 + s, DK.walk); } link(lo + 1, c, w2, 1); link(hi - 1, c + jog, w2, -1);
  }
  for (let n = 0; n < 80 && nooks.length < Z.nooks * 2; n++) { // un réduit de trois cases sur deux au bout d'un passage étroit, contre un quai ou au dos du second boyau
    const u = lo + 2 + h(n, 5) % Math.max(1, hi - lo - 3), back = Z.ring && n % 3 === 2, s = back ? rs : h(n, 6) & 1 ? 1 : -1, w = (back ? w2 : cw(u)) + s * 2; let ok = (back || Math.abs(u - hx) > hu + 2) && at.get(key(u, w - s)) === DK.walk; for (let a = -2; a <= 2 && ok; a++) for (let b = 0; b <= 4 && ok; b++) if (has(u + a, w + s * b)) ok = false; if (!ok) continue;
    put(u, w, DK.nook); for (let a = -1; a <= 1; a++) for (const b of [1, 2]) put(u + a, w + s * b, DK.nook); nooks.push(XY(u - 1, w + s * 2), XY(u + 1, w + s * 2));
  }
  for (const f of F) at.set(K(f[0], f[1]), DK.foot);
  if (Z.ring) { lamps.push(XY(hx - hu, c - hw), XY(hx + hu, c + hw)); if (T.kind === 'city') lamps.push(XY(lo, cw(lo) - 1), XY(hi, cw(hi) + 1)); } // le bourg entretient deux lanternes à la citerne ; au village, rien
  return { at, hall: XY(hx, c - hw + (hw > pw + 1 ? 1 : 0)), pool: [...XY(hx, c), ...XY(pu, pw).map((v) => v * 2 + 1)], nooks, lamps, ax };
}

export function roadPlan(seed, a, b) {
  const at = new Map(), line = [], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = Math.max(2, Math.ceil(L)), nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L, sd = hash2D(a[0] * 7 + b[0], a[1] * 7 + b[1], seed ^ 0x01d) & 0xffff, amp = Math.min(DRAIN.sway, L / 6);
  let x = a[0], y = a[1]; const step = (u, v) => { while (x !== u || y !== v) { x += Math.sign(u - x); y += Math.sign(v - y); line.push([x, y]); } }; line.push([x, y]);
  for (let i = 1; i <= n; i++) { const t = i / n, w = Math.sin(Math.PI * t) * amp * (vnoise(i, 0, 17, sd) - 0.5) * 2; step(Math.round(a[0] + (b[0] - a[0]) * t + nx * w), Math.round(a[1] + (b[1] - a[1]) * t + ny * w)); }
  for (const [u, v] of line) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (!at.has(K(u + i, v + j))) at.set(K(u + i, v + j), DK.old);
  const rooms = []; for (let i = DRAIN.room >> 1; i < line.length - 12; i += DRAIN.room) { const [u, v] = line[i], q = hash2D(u, v, seed ^ 0x5a1) >>> 0, rx = 3 + q % 2, ry = 3 + (q >>> 3) % 2; rooms.push([u, v, rx, ry]); for (let p = -rx; p <= rx; p++) for (let r = -ry; r <= ry; r++) if ((p * p) / (rx * rx + 1) + (r * r) / (ry * ry + 1) <= 1) at.set(K(u + p, v + r), DK.room); }
  return { at, line, rooms };
}
drainPlan.K = K;
