// scripts/beings/human/wear/groom.mjs — Coiffeur : des racines semées dans la zone des cheveux, chacune pousse pas à pas (peignage, pesanteur, boucle)
// sans entrer dans la tête ni les épaules, et devient une carte : un ruban mince que le shader découpe cheveu par cheveu (gfx_hair.js, HAIRCARD).
//   grow(F, S, seed) -> maillage { pos, nor, idx, reg, ao, uv }     F(x, y, z) : distance à la peau
//   S : { roots: [n, (i, r) -> point ou null], flow(p, t, q) -> direction (q : racine), len(q, r), clear(t, q, r) hauteur au-dessus de la peau, w(q, r) demi-largeur,
//         seg tronçons, grav, stiff (garde son cap), hug (0..1 : rappel vers la peau), curl: [rayon, pas], end(p) -> vrai : s'arrête, tent bombé, dark, solid (sans découpe), fine 1 (racines étagées : poil court) ou 2 (clairsemé), free (sort de la tête), norm(p, t, q) (face de la carte), root (jour à la racine), veto(p) (carte jetée si elle passe là) }
// La carte porte uv = (numéro + place en travers 0..1, place en long 0..1) ; le numéro dit la sorte : + 1000 poil court, + 2000 clairsemé, + 3000 plein (lien, tresse).
import { ss } from './base.mjs';
import { mesh, V } from './trim.mjs';

const PI = Math.PI;
export const rnd = (i) => { let h = Math.imul(i + 1, 0x9e3779b1); h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export const gradOf = (F, p, h = 0.006) => V.norm([F(p[0] + h, p[1], p[2]) - F(p[0] - h, p[1], p[2]), F(p[0], p[1] + h, p[2]) - F(p[0], p[1] - h, p[2]), F(p[0], p[1], p[2] + h) - F(p[0], p[1], p[2] - h)]);
const flat = (d, n) => V.add(d, n, -V.dot(d, n));
// racines : points de la peau vus du centre c, régulièrement (spirale), gardés si ok(x, y, z) ; n : combien au total
export function roots(F, c, n, ok, seed = 1) {
  const L = [], tries = (N, keep) => { for (let i = 0; i < N; i++) { const y = 1 - 2 * (i + 0.5) / N, a = i * 2.399963 + rnd(seed * 31 + i) * 0.5, s = Math.sqrt(1 - y * y), d = V.norm([Math.sin(a) * s, y + (rnd(seed * 57 + i) - 0.5) * 2.4 / Math.sqrt(N), Math.cos(a) * s]); let u = 0.17; for (let k = 0; k < 40; k++) { const f = F(c[0] + d[0] * u, c[1] + d[1] * u, c[2] + d[2] * u); if (f < 4e-4) break; u -= Math.max(3e-4, f * 0.7); if (u < 0.02) break; } const p = V.add(c, d, u); if (u > 0.02 && ok(...p)) keep(p); } };
  let m = 0; tries(4000, () => m++); if (!m) return L; tries(Math.round(4000 * n / m), (p) => L.push(p)); return L;
}
// le travers du ruban : il suit celui d'avant (sur l'épaule, la mèche file presque droit vers le dehors : le travers basculait et le ruban se croisait)
const across = (c, a, q) => { if (!q) return V.norm(c); const k = V.dot(c, q) < 0 ? -1 : 1, v = V.add(V.add([0, 0, 0], c, k), q, 0.35), d = V.dot(v, a); return V.norm(V.add(v, a, -d)); };
export function grow(F, S, seed = 1) {
  const M = mesh(), uv = [], seg = S.seg || 4; let id = 0; M.at = []; // at : milieu de la mèche à cette hauteur, dont le sommet prend les os (cut.mjs)
  S.roots.forEach((q, i) => {
    const r = (k) => rnd(seed * 7919 + i * 31 + k), L = S.len(q, r); if (!(L > 0.002)) return; const sub = 3, ds = L / seg / sub, pts = [q], nrm = [gradOf(F, q)]; let p = q, n = nrm[0], d = V.norm(S.free ? S.flow(q, 0, q, r) : flat(S.flow(q, 0, q, r), n)), stop = 0;
    for (let j = 1; j <= seg * sub; j++) {
      const t = j / (seg * sub), f = V.norm(S.flow(p, t, q, r)), k = S.stiff ?? 0.6; d = V.norm(V.add(V.add(V.add([0, 0, 0], d, k), f, 1 - k), [0, -1, 0], (S.grav || 0) * t));
      let w = V.add(p, d, ds); const c = S.clear(t, q, r); for (let e = 0; e < 3; e++) { const g = F(...w), h = c - g; n = gradOf(F, w); if (h > 0) w = V.add(w, n, h); else if (S.hug && h < 0) w = V.add(w, n, Math.max(h, -0.006) * (S.hug.call ? S.hug(p) : S.hug)); else break; }
      d = V.norm(V.sub(w, p)); p = w; if (j % sub === 0) { pts.push(p); nrm.push(n); } if (S.end && S.end(p, q)) { stop = 1; if (j % sub) { pts.push(p); nrm.push(n); } break; }
    }
    for (let e = 0; e < 8; e++) { let bent = 0; for (let j = 1; j < pts.length - 1; j++) { const a = V.norm(V.sub(pts[j], pts[j - 1])), b = V.norm(V.sub(pts[j + 1], pts[j])); if (V.dot(a, b) > 0.72) continue; bent = 1; let w = V.add(V.add([0, 0, 0], pts[j], 0.4), V.add(pts[j - 1], pts[j + 1]), 0.3); const g = F(...w); nrm[j] = gradOf(F, w); if (g < 0.003) w = V.add(w, nrm[j], 0.003 - g); pts[j] = w; } if (!bent) break; } // un coude (mèche arrivée sur l'épaule) se détend
    const N = pts.length - 1; if (N < 1 || (S.veto && pts.some((v) => S.veto(v)))) return; if (S.curl) { const [R, pitch] = S.curl, ph = r(21) * 6.28, dir = r(22) < 0.5 ? 1 : -1, raw = pts.map((v) => v); let s = 0; for (let j = 1; j <= N; j++) { const a = V.norm(V.sub(raw[j], raw[j - 1])), b = V.norm(V.cross(nrm[j], a)); s += Math.hypot(...V.sub(raw[j], raw[j - 1])); const th = ph + dir * s / (pitch * (0.8 + 0.4 * r(23))) * 2 * PI, R1 = R * ss(0, 0.3, j / N) * (0.7 + 0.6 * r(24)); pts[j] = V.add(V.add(raw[j], nrm[j], R1 * (1 + Math.cos(th))), b, R1 * 1.3 * Math.sin(th)); } }
    const W = S.w(q, r), tent = S.tent ?? (W > 0.005 ? 0.25 : 0), rows = [], my = id++, kn = { s: null }, sh = (S.dark ?? 1) * (0.86 + 0.22 * r(25));
    for (let j = 0; j <= N; j++) {
      const t = j / N, a = V.norm(V.sub(pts[Math.min(N, j + 1)], pts[Math.max(0, j - 1)])), g = S.norm ? S.norm(pts[j], t, q) : nrm[j], side = kn.s = across(V.cross(g, a), a, kn.s), up = V.norm(V.cross(a, side)), k = W * (S.taper ? S.taper(t) : 1 - 0.35 * ss(0.5, 1, t)) * (S.lead ? ss(-0.15, 0.3, t) : 1), ao = Math.min(0.9, sh * ((S.root ?? 0.6) + (0.86 - (S.root ?? 0.6)) * ss(0, 0.45, t)));
      const put = (s, e, tilt) => { const u = S.solid ? 0.5 + 0.22 * s : 0.5 + 0.49 * s; uv.push(my + u + (S.solid ? 3000 : 1000 * (S.fine || 0)), 0.02 + (S.solid ? 0.05 : 0.97) * t); M.at.push(pts[j]); return M.v(V.add(V.add(pts[j], side, s * k), up, e), V.norm(V.add(V.add(g, up, 0.6), side, tilt)), 4, ao); };
      rows.push(tent ? [put(-1, -k * tent, -0.55), put(0, k * tent * 0.5, 0), put(1, -k * tent, 0.55)] : [put(-1, 0, -0.3), put(1, 0, 0.3)]);
    }
    for (let j = 0; j < N; j++) for (let c = 0; c + 1 < rows[0].length; c++) M.quad(rows[j][c], rows[j][c + 1], rows[j + 1][c + 1], rows[j + 1][c]);
  });
  M.uv = uv; return M;
}
// plusieurs rangs en un seul maillage, numéros de carte distincts
export function weave(...L) { const O = mesh(), uv = []; let id = 0; O.at = []; for (const m of L.flat(3).filter(Boolean)) { const b = O.reg.length; let hi = 0; O.pos.push(...m.pos); O.nor.push(...m.nor); O.reg.push(...m.reg); O.at.push(...m.at); O.ao.push(...m.ao); for (const i of m.idx) O.idx.push(i + b); for (let i = 0; i < m.uv.length; i += 2) { hi = Math.max(hi, Math.ceil(m.uv[i] % 1000)); uv.push(m.uv[i] + id, m.uv[i + 1]); } id += hi; } O.uv = uv; return O; }
// tresse à trois brins le long d'une ligne path(t) -> { p, n } ; r rayon, pitch pas, k(t) épaisseur
export function plait(path, L, { r = 0.0085, pitch = 0.036, k = () => 1, rows = 6, sides = 4 }) {
  const M = Object.assign(mesh(), { at: [] }), uv = [], N = Math.round(L / pitch * rows), at = (j) => M.at.push(fr[j].p), fr = Array.from({ length: N + 1 }, (_, j) => path(j / N)), ax = fr.map((f, j) => V.norm(V.sub(fr[Math.min(N, j + 1)].p, fr[Math.max(0, j - 1)].p)));
  for (let b = 0; b < 3; b++) {
    const mid = (j) => { const th = 2 * PI * (j / rows + b * 2 / 3) / 2 * 1, z = k(j / N), a = V.norm(V.cross(fr[j].n, ax[j])); return V.add(V.add(fr[j].p, a, r * 1.15 * z * Math.sin(th)), fr[j].n, r * 0.55 * z * Math.sin(2 * th)); }, C = fr.map((_, j) => mid(j)), R = [];
    for (let j = 0; j <= N; j++) { const a = V.norm(V.sub(C[Math.min(N, j + 1)], C[Math.max(0, j - 1)])), s = V.norm(V.cross(fr[j].n, a)), u = V.norm(V.cross(a, s)), z = r * k(j / N), row = []; for (let e = 0; e <= sides; e++) { const q = e / sides * 2 * PI, o = V.add(V.add([0, 0, 0], s, Math.cos(q)), u, Math.sin(q)); at(j); uv.push(3000 + b + 0.3 + 0.4 * e / sides, 0.03 + 0.12 * (j % 2)); row.push(M.v(V.add(C[j], o, z), o, 4, 0.58 + 0.26 * Math.max(0, V.dot(o, fr[j].n)))); } R.push(row); }
    for (let j = 0; j < N; j++) for (let e = 0; e < sides; e++) M.quad(R[j][e], R[j][e + 1], R[j + 1][e + 1], R[j + 1][e]);
  }
  M.uv = uv; return M;
}
