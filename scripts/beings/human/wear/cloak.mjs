// scripts/beings/human/wear/cloak.mjs — Capes : le manteau repose sur les épaules (la surface du corps à quelques centimètres), puis le
// pan tombe dans le dos entre les bras, en plis. Dessinée déjà dans la forme que cloth_fit.js donne à une cape (demi-largeur 0,215, bord
// à z = −0,15) : le jeu ne la déforme plus. Os Cape pour le pan (il balance), buste et cou pour le manteau.
import { BODY, dress, isTorso, isArm, ss, noise1, hash } from './base.mjs';
import { makeBody } from '../../sdf.mjs';
import { sheet, block, horn, V, gradAt } from './trim.mjs';

export function cloak(fur) {
  return (K) => {
    const b = BODY[K.b], G = dress(b.B, 0.03, (q) => isTorso(q) || isArm(q), { tag: 7 }); G.cone([0, 1.42, -0.012], [0, 1.6, -0.01], b.neck + 0.018, b.neck + 0.012, { k: 0.02 });
    const O = [0, 1.3, -0.02], far = (a, e) => { const d = [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)]; let r0 = 0.02, r1 = 0.5; for (let r = 0.04; r < 0.5; r += 0.008) if (G.dist(O[0] + d[0] * r, O[1] + d[1] * r, O[2] + d[2] * r) > 0) { r1 = r; break; } else r0 = r; for (let i = 0; i < 12; i++) { const r = (r0 + r1) / 2; if (G.dist(O[0] + d[0] * r, O[1] + d[1] * r, O[2] + d[2] * r) > 0) r1 = r; else r0 = r; } return V.add(O, d, (r0 + r1) / 2); };
    const memo = new Map(), F = (a, e) => { const k = a.toFixed(4) + e.toFixed(4); if (!memo.has(k)) memo.set(k, far(a, e)); return memo.get(k); };
    const V0 = 0.36, nv = K.lod ? 9 : 17, nu = K.lod ? 10 : 20, low = fur ? 0.34 : 0.3, wave = (u, w) => (0.028 + 0.014 * Math.sin(u * 9)) * w * (0.5 + 0.5 * Math.sin(u * 17.5 + 0.65 * Math.sin(u * 5)));
    const place = (u, v) => { const c = u * 2 - 1; // u : d'un bord à l'autre ; v : du cou à l'ourlet
      if (v <= V0) { const t = v / V0, e = 1.16 - 1.2 * t, wrap = 2.5 - 0.72 * t; return F(c * wrap, e); }
      const t = (v - V0) / (1 - V0), top = F(c * 1.78, -0.04), hemY = low + (fur ? 0.055 * noise1(u * 13, 4) : 0.018 * Math.abs(c) + 0.014 * Math.sin(u * 17.5)), y = top[1] + (hemY - top[1]) * t, k = ss(0.0, 0.17, t), X = c * (0.208 + 0.006 * t), Z = -0.157 - 0.028 * (1 - c * c) - 0.05 * t - wave(u, 0.35 + 0.9 * t);
      return [top[0] + (X - top[0]) * k, y, top[2] + (Z - top[2]) * k]; };
    const body = sheet(place, { nu, nv, th: fur ? 0.015 : 0.010, reg: 7, regAt: fur ? (u, v) => (v < 0.14 || v > 0.93 || Math.abs(u - 0.5) > 0.5 - 0.9 / nu ? 13 : 7) : (u, v) => (v > 1 - 0.7 / nv ? 9 : 7), ao: (u, v) => 0.56 + 0.28 * (0.5 + 0.5 * Math.sin(u * 17.5 + 0.65 * Math.sin(u * 5))) * Math.min(1, v * 2) }), inner = lining(place, nu, nv, fur ? 0.015 : 0.010);
    const T = [body, inner], p1 = place(0, 0.1), p2 = place(1, 0.1); if (fur) { const n = K.lod ? 9 : 16, P = Array.from({ length: n + 1 }, (_, i) => { const a = -2.35 + 4.7 * i / n, q = F(a, 1.0 - 0.12 * Math.cos(a)); return V.add(q, gradAt(G.dist, q), 0.01); }); T.push(horn(P, P.map((_, i) => 0.031 + 0.012 * hash(i + 3)), { n: K.lod ? 5 : 7, reg: 13 })); }
    const m = V.mix(p1, p2, 0.5), z = Math.max(p1[2], p2[2]) + 0.012; T.push(horn([p1, [m[0], m[1] - 0.012, z + 0.012], p2], [0.005, 0.005, 0.005], { n: 4, reg: 9 })); for (const p of [p1, p2]) T.push(block(V.add(p, [0, 0, 0.008]), [p[0] * 2, 0.2, 1], [0, 1, 0], [0.018, 0.018, 0.006], 6, 0.92, 0.6)); // agrafe et deux fermaux
    return { trim: T, carry: (x, y, z2) => { const c = ss(1.33, 1.16, y), n = ss(1.42, 1.5, y); return [['Cape', c], ['Chest', (1 - c) * (1 - n)], ['Neck', n * (1 - c)]].filter((q) => q[1] > 0.003); } };
  };
}
function lining(place, nu, nv, th) { // l'envers, décalé vers le corps, faces retournées
  const s = sheet(place, { nu, nv, th: 0, reg: 7 }), M = { pos: [], nor: [], idx: [], reg: [], ao: [] }, n = (nu + 1) * (nv + 1); for (let i = 0; i < Math.min(n, s.reg.length); i++) { const k = i * 3; for (let c = 0; c < 3; c++) { M.pos.push(s.pos[k + c] - s.nor[k + c] * th); M.nor.push(-s.nor[k + c]); } M.reg.push(7); M.ao.push(0.45); }
  for (let t = 0; t < s.idx.length; t += 3) { const v = [s.idx[t], s.idx[t + 1], s.idx[t + 2]]; if (v.every((q) => q < n)) M.idx.push(v[0], v[2], v[1]); } return M;
}
