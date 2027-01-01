// scripts/beings/human/sculpt/bones.mjs — Le squelette complet d'un corps sculpté : les 17 os du jeu, et 57 os ajoutés DESSOUS (aucun os du
// jeu ne change de parent, de place ni de numéro : clips, habits et prises restent justes). Repère du jeu, bras baissés : Y en haut, face à
// +Z, gauche = +X. Os ajouté : { n nom, p parent, h articulation, t bout, z côté vers lequel il plie (rotation positive autour de son X) }.
// Son poids est pris à l'os du jeu dont il descend : tant qu'il ne bouge pas, la peau est celle des 17 os.
import fs from 'node:fs';
import { readGlb, accessor, worlds } from '../../../../tools/lib/glb.mjs';
import { mul4, inv4 } from '../apose.mjs';
const sub = (a, b) => a.map((v, i) => v - b[i]), len = (v) => Math.hypot(...v), add = (p, d, k = 1) => p.map((v, i) => v + d[i] * k);
const G = [0.294, 0.81, 0.005], X = (x, y, z) => [G[0] + x, G[1] + y, G[2] + z];
export const EYE = { c: [0.0326, 1.6827, 0.0762], r: 0.0125, lid: 0.0024 }, TMJ = [0, 1.66, 0.004], GAPE = 14; // bouche maillée ouverte de 14°, puis refermée
// doigts : base, longueurs des phalanges, flexion de repos (degrés), écart, rayons
const F = { Index: [X(0.015, 0.004, 0.0315), [0.044, 0.026, 0.02], [4, 15, 26], 0.09, [0.0088, 0.0082, 0.0074, 0.0064]], Middle: [X(0.016, 0.007, 0.0105), [0.048, 0.03, 0.021], [4, 16, 28], 0.02, [0.009, 0.0084, 0.0076, 0.0066]],
  Ring: [X(0.015, 0.002, -0.0102), [0.044, 0.028, 0.021], [5, 18, 31], -0.06, [0.0086, 0.008, 0.0072, 0.0062]], Pinky: [X(0.012, -0.006, -0.0292), [0.034, 0.021, 0.018], [7, 21, 35], -0.15, [0.0076, 0.007, 0.0062, 0.0054]] };
const thumb = [X(0.004, 0.052, 0.025), X(-0.007, 0.019, 0.049), X(-0.015, -0.01, 0.0595), X(-0.02, -0.031, 0.0625)];
export const FINGERS = { Thumb: { p: thumb, r: [0.0135, 0.0108, 0.0098, 0.0076] } };
for (const k in F) { const [b, L, C, sp, r] = F[k], p = [b]; L.forEach((l, i) => { const a = C[i] * Math.PI / 180, d = [-Math.sin(a), -Math.cos(a), sp], n = len(d); p.push(add(p[i], d, l / n)); }); FINGERS[k] = { p, r }; }
const L = [], mid = (n, p, h, t, z) => L.push({ n, p, h, t, z }), two = (n, p, h, t, z) => { for (const [S, s] of [['L', 1], ['R', -1]]) { const m = (v) => [v[0] * s, v[1], v[2]]; L.push({ n: n + '_' + S, p: /^(Head|Chest|Jaw)$/.test(p) ? p : p + '_' + S, h: m(h), t: m(t), z: m(z) }); } };
two('Clavicle', 'Chest', [0.02, 1.455, 0.028], [0.165, 1.462, 0.002], [0, 1, 0]);
for (const k in FINGERS) { const q = FINGERS[k].p; for (let i = 0; i < 3; i++) two(k + (i + 1), i ? k + i : 'Hand', q[i], q[i + 1], k === 'Thumb' ? [-0.75, 0, -0.66] : [-1, 0, 0]); }
two('Toes', 'Foot', [0.102, 0.024, 0.088], [0.104, 0.02, 0.158], [0, 1, 0]);
mid('Jaw', 'Head', TMJ, [0, 1.572, 0.08], [0, -1, 0]); const E = EYE.c, e = (a, k) => [E[0], E[1] + Math.sin(a * Math.PI / 180) * EYE.r * k, E[2] + Math.cos(a * Math.PI / 180) * EYE.r * k];
two('Eye', 'Head', E, e(0, 2.2), [0, 1, 0]); two('EyelidUp', 'Head', E, e(25, 1.5), [0, -1, 0]); two('EyelidLow', 'Head', E, e(-22, 1.5), [0, 1, 0]);
two('BrowIn', 'Head', [0.0125, 1.7045, 0.085], [0.028, 1.708, 0.091], [0, 1, 0]); two('BrowOut', 'Head', [0.03, 1.708, 0.089], [0.05, 1.7025, 0.072], [0, 1, 0]);
two('Cheek', 'Head', [0.041, 1.654, 0.05], [0.047, 1.654, 0.074], [0, 1, 0]); mid('LipUp', 'Head', [0, 1.612, 0.088], [0, 1.612, 0.104], [0, 1, 0]); mid('LipLow', 'Jaw', [0, 1.5985, 0.086], [0, 1.5985, 0.102], [0, 1, 0]); two('LipCorner', 'Head', [0.0215, 1.6055, 0.07], [0.0225, 1.6055, 0.087], [0, 1, 0]);
mid('HairFront', 'Head', [0, 1.79, 0.055], [0, 1.755, 0.105], [0, 0, 1]); two('HairSide', 'Head', [0.088, 1.73, -0.012], [0.1, 1.61, -0.012], [1, 0, 0]);
mid('HairBack1', 'Head', [0, 1.68, -0.105], [0, 1.58, -0.115], [0, 0, -1]); mid('HairBack2', 'HairBack1', [0, 1.58, -0.115], [0, 1.48, -0.125], [0, 0, -1]); mid('HairBack3', 'HairBack2', [0, 1.48, -0.125], [0, 1.39, -0.13], [0, 0, -1]);
export const EXTRA = L;
const up = new Map(L.map((q) => [q.n, q.p])); export const gameBone = (n) => { while (up.has(n)) n = up.get(n); return n; }; // l'os du jeu dont il descend
const axes = (q) => { // repère d'un os : Y le long de l'os, Z vers le côté où il plie
  const n = (v) => { const l = len(v); return v.map((x) => x / l); }, y = n(sub(q.t, q.h)), d = y.reduce((s, v, i) => s + v * q.z[i], 0), z = n(q.z.map((v, i) => v - y[i] * d)), x = [y[1] * z[2] - y[2] * z[1], y[2] * z[0] - y[0] * z[2], y[0] * z[1] - y[1] * z[0]];
  return [...x, 0, ...y, 0, ...z, 0, ...q.h, 1];
};
const quat = (m) => { const t = m[0] + m[5] + m[10]; let q; if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(m[6] - m[9]) / s, (m[8] - m[2]) / s, (m[1] - m[4]) / s, s / 4]; } else if (m[0] > m[5] && m[0] > m[10]) { const s = Math.sqrt(1 + m[0] - m[5] - m[10]) * 2; q = [s / 4, (m[1] + m[4]) / s, (m[8] + m[2]) / s, (m[6] - m[9]) / s]; } else if (m[5] > m[10]) { const s = Math.sqrt(1 + m[5] - m[0] - m[10]) * 2; q = [(m[1] + m[4]) / s, s / 4, (m[6] + m[9]) / s, (m[8] - m[2]) / s]; } else { const s = Math.sqrt(1 + m[10] - m[0] - m[5]) * 2; q = [(m[8] + m[2]) / s, (m[6] + m[9]) / s, s / 4, (m[1] - m[4]) / s]; } return q; };

// Un corps servi qui reçoit les os ajoutés : nœuds sous leur porteur, liste de la peau et matrices de liaison prolongées. Écrit `out`.
export function withBones(file, out, extra = EXTRA) {
  const g = readGlb(file), J = JSON.parse(JSON.stringify(g.json)), sk = J.skins[0], ib = accessor(g, sk.inverseBindMatrices), W = worlds(g), M = {}, I = []; J.nodes.forEach((n, i) => { M[n.name] = { i, w: W[i] }; });
  for (const q of extra) { // matrice monde de l'os, puis locale sous son parent
    const w = axes(q), l = mul4(inv4(M[q.p].w), w), i = J.nodes.length; J.nodes.push({ name: q.n, translation: l.slice(12, 15), rotation: quat(l) }); (J.nodes[M[q.p].i].children ||= []).push(i); M[q.n] = { i, w }; sk.joints.push(i); I.push(...inv4(w));
  }
  const f = Buffer.from(Float32Array.from([...ib, ...I]).buffer), pad = (4 - (g.bin.length % 4)) % 4; J.bufferViews.push({ buffer: 0, byteOffset: g.bin.length + pad, byteLength: f.length });
  J.accessors.push({ bufferView: J.bufferViews.length - 1, componentType: 5126, count: sk.joints.length, type: 'MAT4' }); sk.inverseBindMatrices = J.accessors.length - 1;
  const bin = Buffer.concat([g.bin, Buffer.alloc(pad), f]), js = Buffer.from(JSON.stringify(Object.assign(J, { buffers: [{ byteLength: bin.length }] }))), jp = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 32)]), hd = Buffer.alloc(20), bh = Buffer.alloc(8);
  hd.writeUInt32LE(0x46546c67, 0); hd.writeUInt32LE(2, 4); hd.writeUInt32LE(28 + jp.length + bin.length, 8); hd.writeUInt32LE(jp.length, 12); hd.writeUInt32LE(0x4e4f534a, 16); bh.writeUInt32LE(bin.length, 0); bh.writeUInt32LE(0x004e4942, 4); fs.writeFileSync(out, Buffer.concat([hd, jp, bh, bin]));
}
