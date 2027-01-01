// scripts/beings/human/skin.mjs — Ce qui fait vivre la peau : poids des os (le tronc par hauteur, chaque membre le long de son axe, la
// jointure fondue sur quelques centimètres) et corpulences (déplacements repris du corps servi, au plus près, lissés). Une pièce d'habit
// prend les mêmes fonctions au même endroit : elle ne peut pas suivre autrement que le corps qu'elle couvre.
import { primDist } from '../sdf.mjs';
import { MORPHS, meshOf } from './hglb.mjs';
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const TRUNK = ['Hips', 'Spine', 'Chest', 'Neck', 'Head'], LIMB = { ArmL: ['UpperArm_L', 'LowerArm_L', 'Hand_L'], ArmR: ['UpperArm_R', 'LowerArm_R', 'Hand_R'], LegL: ['UpperLeg_L', 'LowerLeg_L', 'Foot_L'], LegR: ['UpperLeg_R', 'LowerLeg_R', 'Foot_R'] };
export const LIMBS = Object.keys(LIMB);

// B : chair ; J : articulations ; m : échelle (1 adulte, 0,58 enfant) ; apart : bras écartés du flanc (apose.mjs), l'aisselle se fond alors
// partout où bras et flanc se valent, sans limite de distance à l'épaule. Rend (x, y, z, { arms, legs }) -> [[os, poids], …]
export function makeWeights(B, J, m = 1, apart = false) {
  const by = {}; for (const q of B.P) if (!q.cut) (by[q.part] || (by[q.part] = [])).push(q);
  const dist = (part, x, y, z) => { let d = 1e9; for (const q of by[part] || []) d = Math.min(d, primDist(q, x, y, z)); return d; };
  const W = { Spine: 0.05, Chest: 0.06, Neck: 0.028, Head: 0.03 };
  const trunk = (y, out, k) => { // du bassin à la tête : chaque étage passe au suivant autour de son articulation
    let up = 1; for (let i = TRUNK.length - 1; i > 0; i--) { const b = TRUNK[i], t = ss(J[b][1] - W[b] * m, J[b][1] + W[b] * m, y), w = up * t; if (w > 0) out.push([b, w * k]); up -= w; if (up <= 1e-4) return; } out.push(['Hips', up * k]);
  };
  const chain = (L, x, y, z, out, k) => { const [a, b, c] = LIMB[L], A = J[a], P = J[b], Q = J[c], arm = L[0] === 'A';
    const along = (o, e, w) => { const dx = e[0] - o[0], dy = e[1] - o[1], dz = e[2] - o[2], l = Math.hypot(dx, dy, dz); return ss(-w, w, ((x - e[0]) * dx + (y - e[1]) * dy + (z - e[2]) * dz) / l); };
    const t1 = along(A, P, (arm ? 0.038 : 0.05) * m), t2 = along(P, Q, (arm ? 0.022 : 0.03) * m) * t1; out.push([a, (1 - t1) * k], [b, (t1 - t2) * k], [c, t2 * k]); };
  return (x, y, z, o = {}) => {
    const out = [], skirt = o.legs === false ? Math.min(...LIMBS.filter((L) => L[0] !== 'A').map((L) => dist(L, x, y, z))) : 1e9; // une jupe est au tronc même loin du bassin : sinon son bas suivait la main
    const dT = Math.min(dist('Torso', x, y, z), dist('Head', x, y, z), skirt), dL = LIMBS.map((L) => ((L[0] === 'A' ? o.arms : o.legs) === false ? 1e9 : dist(L, x, y, z))), dm = Math.min(...dL); let rest = 1;
    for (const L of LIMBS) {
      const arm = L[0] === 'A', d = dL[LIMBS.indexOf(L)]; if (d > 1e8) continue;
      const A = J[LIMB[L][0]], e = dT - d, b = (arm ? 0.034 : 0.045) * m, far = Math.hypot(x - A[0], (y - A[1]) * (arm ? 1 : 0.8), z - A[2]) / m, near = arm && apart ? 1 : 1 - ss(arm ? 0.11 : 0.15, arm ? 0.17 : 0.23, far);
      let w = near * ss(-b, b, e) + (1 - near) * (e > 0 && d === dm ? 1 : 0); if (arm && x * A[0] < 0) w = 0; if (!arm && x * A[0] < 0) w *= Math.max(0, 1 + (x * Math.sign(A[0])) / (0.03 * m)); // jamais le membre d'en face
      w = Math.min(rest, w); if (w > 1e-3) { chain(L, x, y, z, out, w); rest -= w; }
    }
    if (rest > 1e-3) trunk(y, out, rest); return out;
  };
}

// Quatre os les plus lourds, octets de somme 255.
export function pack(list, names, jnt, wgt) {
  const w = new Map(); for (const [b, k] of list) w.set(b, (w.get(b) || 0) + k); const a = [...w].filter((x) => x[1] > 0.004).sort((p, q) => q[1] - p[1]).slice(0, 4), s = a.reduce((k, x) => k + x[1], 0) || 1; let left = 255;
  for (let c = 0; c < 4; c++) { const e = a[c], v = e ? (c === a.length - 1 ? left : Math.round(e[1] / s * 255)) : 0; jnt.push(e ? names.indexOf(e[0]) : 0); wgt.push(v); left -= v; if (e && names.indexOf(e[0]) < 0) throw new Error('os inconnu ' + e[0]); }
}

// Corpulences : (x, y, z, k part de chaque membre) -> 8 déplacements. src : fichier servi lu (readGlb) ; pal : repère du fichier / repère de travail.
export function makeMorphs(g, scale = 1, sig = 0.022) {
  const M = {}; for (const k of [...LIMBS, 'Torso', 'Head']) M[k] = meshOf(g, 'Mesh_' + k);
  const live = MORPHS.map((_, i) => ![1, 2, 6].includes(i)); // Stocky, Tall et Shoulders ne sont jamais appliqués (human_rig.js) : laissés vides
  const at = (k, x, y, z) => { const m = M[k], r = MORPHS.map(() => [0, 0, 0]); let best = 1e9; const n = m.pos.length / 3, D = new Float64Array(n);
    for (let i = 0; i < n; i++) { const d = Math.hypot(m.pos[i * 3] / scale - x, m.pos[i * 3 + 1] / scale - y, m.pos[i * 3 + 2] / scale - z); D[i] = d; if (d < best) best = d; }
    let s = 0; for (let i = 0; i < n; i++) { const e = D[i] - best; if (e > sig * 2.5) continue; const w = Math.exp(-(e * e) / (sig * sig) * 2); s += w; for (let t = 0; t < 8; t++) if (live[t] && m.morph[t]) for (let c = 0; c < 3; c++) r[t][c] += w * m.morph[t][i * 3 + c]; }
    for (const v of r) for (let c = 0; c < 3; c++) v[c] /= s; return r; };
  const g3 = (dx, dy, dz, sx, sy, sz) => Math.exp(-((dx / sx) ** 2 + (dy / sy) ** 2 + (dz / sz) ** 2));
  return (x, y, z, share) => { // share : [['ArmL', 0.3], ['Torso', 0.7]]
    const r = MORPHS.map(() => [0, 0, 0]); for (const [k, w] of share) { const a = at(k, x, y, z); for (let t = 0; t < 8; t++) for (let c = 0; c < 3; c++) r[t][c] += a[t][c] * w; }
    const hw = share.reduce((s, [k, w]) => (k === 'Head' ? s + w : s), 0);
    const ax = Math.abs(x), sx = Math.sign(x);
    if (hw > 0.01 && y > 1.53) { // Old (7) tête : joues creuses, nez et oreilles plus marqués (lot 1.1)
      const k = hw * scale;
      const cheek = g3(ax - 0.048, y - 1.628, z - 0.052, 0.022, 0.024, 0.026);
      const nose = g3(ax, y - 1.648, z - 0.11, 0.016, 0.022, 0.024);
      const ear = g3(ax - 0.084, y - 1.672, z + 0.006, 0.016, 0.032, 0.024);
      r[7][0] += (-0.0042 * cheek + 0.0024 * ear) * sx * k;
      r[7][1] += (-0.0022 * nose - 0.0025 * ear) * k;
      r[7][2] += (-0.0038 * cheek + 0.0034 * nose) * k;
    }
    if (y > 0.15 && y < 1.55) { // Corpulences actives sur le corps adulte (et habits via makeMorphs)
      const tw = share.reduce((s, [k, w]) => (k === 'Torso' ? s + w : s), 0);
      const lw = share.reduce((s, [k, w]) => (k.startsWith('Leg') ? s + w : s), 0);
      const aw = share.reduce((s, [k, w]) => (k.startsWith('Arm') ? s + w : s), 0);
      // Fat (3) : pas un cylindre -> on calme le haut du torse et on fait tomber un vrai ventre en avant et vers le bas + cuisses pleines
      const upperChest = tw * ss(1.2, 1.44, y);
      if (upperChest > 0.01) { r[3][0] *= (1 - 0.45 * upperChest); r[3][2] *= (1 - 0.45 * upperChest); }
      const bellyFront = (tw + lw * 0.25) * g3(ax, y - 1.045, Math.max(0, 0.08 - z), 0.16, 0.13, 0.11) * ss(-0.02, 0.05, z);
      if (bellyFront > 0.005) {
        r[3][0] += 0.016 * sx * bellyFront * scale;
        r[3][1] -= 0.028 * bellyFront * scale; // tombe vers le bas
        r[3][2] += 0.052 * bellyFront * scale; // avance nettement devant la ceinture
      }
      const thighFat = lw * ss(0.55, 0.86, y) * (1 - ss(0.89, 0.97, y));
      if (thighFat > 0.01) { r[3][0] += 0.014 * sx * thighFat * scale; r[3][2] += 0.012 * Math.sign(z) * thighFat * scale; }
      // Belly (5) : bedaine tombante plus marquée aussi
      if (bellyFront > 0.005) { r[5][1] -= 0.022 * bellyFront * scale; r[5][2] += 0.036 * bellyFront * scale; }
      // Athletic (4) : épaules/deltoïdes et mollets plus marqués
      const delt = (aw + tw * 0.4) * ss(1.32, 1.44, y) * (1 - ss(1.46, 1.52, y));
      if (delt > 0.01) { r[4][0] += 0.012 * sx * delt * scale; }
      const calfAth = lw * ss(0.28, 0.43, y) * (1 - ss(0.45, 0.52, y)) * ss(0.0, -0.02, z);
      if (calfAth > 0.01) { r[4][2] -= 0.009 * calfAth * scale; }
      // Old (7) : amaigrissement du torse et des membres en plus de la voûte héritée
      const thinOld = (tw * ss(0.95, 1.38, y) + lw * ss(0.3, 0.85, y) + aw * ss(0.95, 1.4, y)) * 0.009 * scale;
      if (thinOld > 1e-5) { r[7][0] -= sx * thinOld * (ax > 0.02 ? 1 : 0); }
    }
    return r;
  };
}
export const shareOf = (list, y, headY) => { const r = {}; for (const [b, w] of list) { const L = LIMBS.find((k) => LIMB[k].includes(b)) || (b === 'Head' || (b === 'Neck' && y > headY) ? 'Head' : 'Torso'); r[L] = (r[L] || 0) + w; } return Object.entries(r); };
