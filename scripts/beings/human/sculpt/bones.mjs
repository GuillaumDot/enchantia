// scripts/beings/human/sculpt/bones.mjs — Le squelette complet d'un corps sculpté : les 17 os du jeu, et 57 os ajoutés DESSOUS (aucun os du
// jeu ne change de parent, de place ni de numéro : clips, habits et prises restent justes). Ils sont lus dans le fichier rendu par le sculpteur
// (pose en A, vraie taille) et ramenés bras baissés dans le repère de la fiche. Un os : Y le long de l'os, Z vers le côté où il plie (rotation
// positive autour de son X). Son poids est pris à l'os du jeu dont il descend : tant qu'il ne bouge pas, la peau est celle des 17 os.
import fs from 'node:fs';
import { readGlb, accessor, worlds } from '../../../../tools/lib/glb.mjs';
import { mul4, inv4, DEG } from '../apose.mjs';
import { readCloud } from './cloud.mjs';
const LEG = 5, GAME = /^(Hips|Spine|Chest|Neck|Head|(Upper|Lower)(Arm|Leg)_[LR]|(Hand|Foot)_[LR])$/;
// l'os du jeu dont il descend
export const gameBone = (n) => (GAME.test(n) ? n : /^(Thumb|Index|Middle|Ring|Pinky)\d/.test(n) ? 'Hand' + n.slice(-2) : /^Toes/.test(n) ? 'Foot' + n.slice(-2) : /^Clavicle/.test(n) ? 'Chest' : 'Head');
const turn = (deg, p) => { const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, p[0] - c * p[0] + s * p[1], p[1] - s * p[0] - c * p[1], 0, 1]; };
// pose en A des fichiers confiés aux sculpteurs (pieds à plat), à une hauteur près : low
export const poseA = (J) => { const R = {}; for (const [S, s] of [['_L', 1], ['_R', -1]]) { const A = turn(DEG * s, J['UpperArm' + S]), L = turn(LEG * s, J['UpperLeg' + S]); for (const b of ['UpperArm', 'LowerArm', 'Hand']) R[b + S] = A; for (const b of ['UpperLeg', 'LowerLeg']) R[b + S] = L; R['Foot' + S] = mul4(L, turn(-LEG * s, J['Foot' + S])); } return R; };

// Ce que dit le fichier rendu, dans le repère de la fiche (J : ses articulations, unit : taille du fichier sur celle de la fiche) :
// low (sol du fichier sous celui de la fiche), bones [{ n, p parent, w matrice monde bras baissés }], eye { c, r }, mouth { x coin, y ligne, z lèvre },
// face : repères du visage pour sa peinture et son shader (face.mjs)
export function restBones(file, J, unit = 1) {
  const g = readGlb(file), W = worlds(g), N = g.json.nodes, at = (n) => W[N.findIndex((q) => q.name === n)], low = J.Hips[1] - at('Hips')[13] / unit, R = poseA(J), up = new Map(), joint = new Set(g.json.skins[0].joints.map((j) => N[j].name)), bones = [], T = {};
  N.forEach((n) => (n.children || []).forEach((c) => up.set(N[c].name, n.name)));
  const add = (n) => { if (GAME.test(n) || T[n] || !joint.has(n)) return; add(up.get(n)); const m = Array.from(at(n)), h = R[gameBone(n)]; for (const k of [12, 13, 14]) m[k] = m[k] / unit + (k === 13 ? low : 0); T[n] = h ? mul4(inv4(h), m) : m; bones.push({ n, p: up.get(n), w: T[n] }); };
  for (const n of joint) add(n);
  const c = T.Eye_L.slice(12, 15), O = readCloud(file), eyes = O.Yeux.pos; let r = 0; for (let i = 0; i < eyes.length; i += 3) if (eyes[i] > 0) r = Math.max(r, Math.hypot(eyes[i] / unit - c[0], eyes[i + 1] / unit + low - c[1], eyes[i + 2] / unit - c[2]));
  const mo = { x: T.LipCorner_L[12], y: T.LipCorner_L[13], z: T.LipUp[14] }, top = (L, test) => { let b = [0, 0, -9]; for (let i = 0; i < L.length; i += 3) { const p = [L[i] / unit, L[i + 1] / unit + low, L[i + 2] / unit]; if (test(p) && p[2] > b[2]) b = p; } return b; }; // le point le plus avancé
  const skin = O.Corps.pos, nose = top(skin, (p) => Math.abs(p[0]) < mo.x * 0.3 && p[1] > mo.y + mo.x * 0.5 && p[1] < c[1]), B = O.Sourcils.pos; let by = 0; for (let i = 1; i < B.length; i += 3) by += (B[i] / unit + low) / (B.length / 3);
  return { low, bones, eye: { c, r }, mouth: mo, face: { eye: [...c, r], ex: c[0], ey: c[1], my: mo.y, mw: mo.x * 1.047, lipZ: mo.z + mo.x * 0.488, ny: nose[1], by: by + mo.x * 0.2 } };
}
const quat = (m) => { const t = m[0] + m[5] + m[10]; let q; if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(m[6] - m[9]) / s, (m[8] - m[2]) / s, (m[1] - m[4]) / s, s / 4]; } else if (m[0] > m[5] && m[0] > m[10]) { const s = Math.sqrt(1 + m[0] - m[5] - m[10]) * 2; q = [s / 4, (m[1] + m[4]) / s, (m[8] + m[2]) / s, (m[6] - m[9]) / s]; } else if (m[5] > m[10]) { const s = Math.sqrt(1 + m[5] - m[0] - m[10]) * 2; q = [(m[1] + m[4]) / s, s / 4, (m[6] + m[9]) / s, (m[8] - m[2]) / s]; } else { const s = Math.sqrt(1 + m[10] - m[0] - m[5]) * 2; q = [(m[8] + m[2]) / s, (m[6] + m[9]) / s, s / 4, (m[1] - m[4]) / s]; } const n = Math.hypot(...q); return q.map((v) => v / n); };

// Un corps servi qui reçoit les os ajoutés : nœuds sous leur porteur, liste de la peau et matrices de liaison prolongées. Écrit `out`.
// La liaison d'un os ajouté suit celle de son porteur (enfant : ses 17 os ne sont pas liés dans leur pose de repos).
// Il en garde aussi l'échelle (femme 0,944, tête d'enfant 0,848) : son nœud n'est alors qu'une rotation ; sinon paupières et lèvres s'ouvrent de travers.
export function withBones(file, out, bones, unit = 1) {
  const g = readGlb(file), J = JSON.parse(JSON.stringify(g.json)), sk = J.skins[0], ib = accessor(g, sk.inverseBindMatrices), W = worlds(g), M = {}, I = [], B = {}; J.nodes.forEach((n, i) => { M[n.name] = { i, w: W[i] }; });
  sk.joints.forEach((j, k) => { B[J.nodes[j].name] = mul4(W[j], Array.from(ib.subarray(k * 16, k * 16 + 16))); });
  for (const q of bones) { // matrice monde de l'os, puis locale sous son parent
    const h = M[gameBone(q.n)].w, s = Math.hypot(h[0], h[1], h[2]), w = q.w.map((v, k) => (k < 12 ? v * s : k < 15 ? v * unit : v)), l = mul4(inv4(M[q.p].w), w), i = J.nodes.length; J.nodes.push({ name: q.n, translation: l.slice(12, 15), rotation: quat(l) }); (J.nodes[M[q.p].i].children ||= []).push(i); M[q.n] = { i, w }; sk.joints.push(i); I.push(...mul4(inv4(w), B[gameBone(q.n)]));
  }
  const f = Buffer.from(Float32Array.from([...ib, ...I]).buffer), pad = (4 - (g.bin.length % 4)) % 4; J.bufferViews.push({ buffer: 0, byteOffset: g.bin.length + pad, byteLength: f.length });
  J.accessors.push({ bufferView: J.bufferViews.length - 1, componentType: 5126, count: sk.joints.length, type: 'MAT4' }); sk.inverseBindMatrices = J.accessors.length - 1;
  const bin = Buffer.concat([g.bin, Buffer.alloc(pad), f]), js = Buffer.from(JSON.stringify(Object.assign(J, { buffers: [{ byteLength: bin.length }] }))), jp = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 32)]), hd = Buffer.alloc(20), bh = Buffer.alloc(8);
  hd.writeUInt32LE(0x46546c67, 0); hd.writeUInt32LE(2, 4); hd.writeUInt32LE(28 + jp.length + bin.length, 8); hd.writeUInt32LE(jp.length, 12); hd.writeUInt32LE(0x4e4f534a, 16); bh.writeUInt32LE(bin.length, 0); bh.writeUInt32LE(0x004e4942, 4); fs.writeFileSync(out, Buffer.concat([hd, jp, bh, bin]));
}
