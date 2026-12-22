// scripts/beings/build.mjs — D'une fiche d'espèce (species/*.mjs) au modèle : chair fondue (sdf) -> peau (nets) -> allègement (qem) ->
// retour sur la surface exacte et normales du champ -> pièces nettes (parts) -> dépliage (uv) -> texture peinte et ombrée (bake) ->
// poids de peau d'après la chair de chaque os -> mesures du corps -> .glb (glb.mjs). Rend aussi le maillage pour l'aperçu (soft.mjs).
//
// Fiche d'espèce (export default) :
//   key 'beast_wolf' (nom du .glb), kind 'wolf'
//   h      pas de la grille de la chair (m) : ~ longueur / 250 ; tris : triangles de la chair après allègement (pièces nettes en plus)
//   body   réglages par défaut des volumes { k (fondu, m), bone, part, tag }
//   flesh(B)  la chair : B.ball(c, r | [rx, ry, rz], o), B.cone(a, b, ra, rb, o), B.chain(pts, rayons, o), B.set(o), B.both((s) => …)
//             o : { bone (os qui porte le volume), part (nappe de texture : body, head, legF, legH, tail…), tag (étiquette de peinture),
//                   k (fondu avec les voisins), s [sx, sy, sz] (aplatit), rot [rx, ry, rz], cut: true (creuse au lieu d'ajouter) }
//   parts(X)  pièces nettes : X.tube(chemin, rayons | [large, épais], { seg, side, bone, bone2, tag, mat }), X.orb(c, r, { … }), X.both
//   bones  quadBones({ spine, neck, tail, front: { hip, knee }, hind: { hip, knee } }) pour un quadrupède ; absent : modèle sans os
//   seg(x, y, z)  attribut _SEG de 0 (tête) à 1 (bout de queue) pour l'onde des bêtes sans os (wyrm, anguille)
//   detail(x, y, z)  > 1 là où il faut plus de triangles (tête, pieds)
//   mat    matière de la chair, mats { nom: { rough, emissive } } ; le NOM pilote le rendu du jeu (gfx_surface.js) : fur, hide, wool,
//          skin, scales, feathers… ; pièces : eye_amber, nose_dark, claw_dark, hoof_dark, horn_bone, antler_bone, tusk_ivory, teeth_bone, beak_horn…
//   paint(c, K)  couleur sRGB [r, g, b] (0..1) du point c { x, y, z, nx, ny, nz, part, tag } ; K : hex, mix, sstep, noise, fbm, spots, hash3
//   tex 512, ao / aoK (ombre de contact cuite), sigma (largeur du fondu des poids de peau, m), quality (WebP)
// Repère : 1 u = 1 m, Y en haut, pieds à Y = 0, museau vers +Z, gauche = +X, milieu du tronc à l'aplomb de l'origine.
import { makeBody, sample, primDist } from './sdf.mjs';
import { surfaceNets, mainPiece } from './nets.mjs';
import { decimate } from './qem.mjs';
import { makeParts } from './parts.mjs';
import { unwrap } from './uv.mjs';
import { bake } from './bake.mjs';
import * as K from './bake.mjs';
import { writeGlb, encodeTexture } from './glb.mjs';

// Squelette d'un quadrupède, dans l'ordre et sous les noms que lit beast_quad.js. front / hind : { hip, knee } côté gauche (+X).
export function quadBones({ spine, neck, tail, front, hind }) {
  const m = (p) => [-p[0], p[1], p[2]], L = [['Root', -1, [0, 0, 0]], ['Spine', 0, spine]];
  [[front, 1], [front, -1], [hind, 1], [hind, -1]].forEach(([l, s], i) => { L.push(['Hip' + i, 1, s > 0 ? l.hip : m(l.hip)]); L.push(['Knee' + i, L.length - 1, s > 0 ? l.knee : m(l.knee)]); });
  L.push(['Neck', 1, neck], ['Tail', 1, tail]);
  return L.map(([name, parent, pos]) => ({ name, parent, pos }));
}

// Ce que le pilote des allures lit du corps (beast_gait, beast_acts, fight_fx) : hauteur de hanche, demi-largeur aux pieds, bout du museau dans le repère du cou.
function quadInfo(U, bones, joints, weights) {
  const n = U.pos.length / 3, hip = (bones[bones.idx.Hip0].pos[1] + bones[bones.idx.Hip2].pos[1]) / 2, nk = bones[bones.idx.Neck].pos, kn = [0, 1, 2, 3].map((i) => bones.idx['Knee' + i]); let hw = 0, mz = -1e9, my = 0;
  for (let i = 0; i < n; i++) { const j = joints[i * 4], w = weights[i * 4]; if (w < 0.5) continue; if (kn.includes(j) && U.pos[i * 3 + 1] < hip * 0.25) hw = Math.max(hw, Math.abs(U.pos[i * 3])); if (j === bones.idx.Neck && U.pos[i * 3 + 2] > mz) { mz = U.pos[i * 3 + 2]; my = U.pos[i * 3 + 1]; } }
  const r3 = (v) => Math.round(v * 1000) / 1000;
  return { hipH: r3(hip), halfW: r3(hw + 0.03), muz: [r3(my - 0.02 - nk[1]), r3(mz - nk[2])] };
}

function nearest(B, x, y, z) { let best = null, bd = 1e9; for (const q of B.P) { if (q.cut) continue; const d = primDist(q, x, y, z); if (d < bd) { bd = d; best = q; } } return best; }

function skinOf(B, bones, x, y, z, sigma, acc) { // poids par os : la chair la plus proche de chaque os décide
  acc.fill(0);
  for (const q of B.P) { if (q.cut) continue; const i = bones.idx[q.bone]; if (i === undefined) throw new Error('os inconnu : ' + q.bone); const e = Math.exp(-Math.max(0, primDist(q, x, y, z)) / sigma); if (e > acc[i]) acc[i] = e; }
  const top = [...acc.keys()].sort((a, b) => acc[b] - acc[a]).slice(0, 4), s = top.reduce((t, i) => t + acc[i], 0) || 1;
  return top.map((i) => [i, acc[i] / s]);
}

export function buildBeing(def, { out = null, log = () => {} } = {}) {
  const B = makeBody(def.body || {}), X = makeParts(), t0 = Date.now(); def.flesh(B); if (def.parts) def.parts(X);
  const bones = def.bones ? Object.assign(def.bones.slice(), { idx: Object.fromEntries(def.bones.map((b, i) => [b.name, i])) }) : null;
  const F = sample(B, def.h || 0.008), hi = mainPiece(surfaceNets(F)), lo = decimate(hi, def.tris || 3000, { weight: def.detail || null });
  const nv = lo.pos.length / 3, nor = new Float64Array(nv * 3), g = [0, 0, 0], partNames = [], partIdx = {}, vPart = new Int32Array(nv);
  const partOf = (name) => (partIdx[name] === undefined ? (partNames.push(name), (partIdx[name] = partNames.length - 1)) : partIdx[name]);
  for (let i = 0; i < nv; i++) { // retour sur la surface exacte ; normale = pente du champ
    for (let it = 0; it < 3; it++) { const d = B.dist(lo.pos[i * 3], lo.pos[i * 3 + 1], lo.pos[i * 3 + 2]); B.grad(lo.pos[i * 3], lo.pos[i * 3 + 1], lo.pos[i * 3 + 2], 1e-3, g); lo.pos[i * 3] -= g[0] * d; lo.pos[i * 3 + 1] -= g[1] * d; lo.pos[i * 3 + 2] -= g[2] * d; }
    B.grad(lo.pos[i * 3], lo.pos[i * 3 + 1], lo.pos[i * 3 + 2], 1e-3, g); nor.set(g, i * 3);
    vPart[i] = partOf(nearest(B, lo.pos[i * 3], lo.pos[i * 3 + 1], lo.pos[i * 3 + 2]).part);
  }
  // corps + pièces nettes dans un seul maillage ; src : -1 - n° de pièce pour les sommets des pièces
  const pos = Array.from(lo.pos), no = Array.from(nor), tri = Array.from(lo.tri), triPart = [], triMat = [], vSrc = Array.from({ length: nv }, (_, i) => i), bodyMat = def.mat || 'fur';
  for (let t = 0; t < lo.tri.length; t += 3) { const a = vPart[lo.tri[t]], b = vPart[lo.tri[t + 1]], c = vPart[lo.tri[t + 2]]; triPart.push(b === c ? b : a); triMat.push(bodyMat); }
  X.L.forEach((p, k) => { const base = pos.length / 3, pi = partOf('#' + k + ':' + p.tag); for (let i = 0; i < p.pos.length; i++) { pos.push(p.pos[i]); no.push(p.nor[i]); } for (let i = 0; i < p.pos.length / 3; i++) vSrc.push(-1 - k); for (let t = 0; t < p.tri.length; t += 3) { tri.push(base + p.tri[t], base + p.tri[t + 1], base + p.tri[t + 2]); triPart.push(pi); triMat.push(p.mat || bodyMat); } });
  const M = { pos: Float64Array.from(pos), nor: Float64Array.from(no), tri: Uint32Array.from(tri) };
  const U = unwrap(M, Int32Array.from(triPart), { size: def.tex || 512, pad: 3 });
  const tagOf = partNames.map((n) => (n[0] === '#' ? n.slice(n.indexOf(':') + 1) : null)); // pièce nette : son étiquette ; chair : le volume le plus proche, au texel
  const paint = (c) => { const i = c.part; c.part = partNames[i]; c.tag = tagOf[i] || nearest(B, c.x, c.y, c.z).tag; const r = def.paint(c, K); c.part = i; return r; }; // c resservi d'un texel à l'autre : le n° de nappe est rendu
  const tex = bake(U, paint, { B, ao: def.ao ?? 0.05, aoK: def.aoK ?? 0.55, pad: 3 });
  // poids de peau
  const n2 = U.pos.length / 3, joints = new Uint8Array(n2 * 4), weights = new Float32Array(n2 * 4), acc = bones ? new Float64Array(bones.length) : null, cache = new Map();
  if (bones) for (let i = 0; i < n2; i++) {
    const s = vSrc[U.src[i]]; let w;
    if (s >= 0) { w = cache.get(s); if (!w) cache.set(s, (w = skinOf(B, bones, U.pos[i * 3], U.pos[i * 3 + 1], U.pos[i * 3 + 2], def.sigma || 0.02, acc))); }
    else { const p = X.L[-1 - s], a = bones.idx[p.bone]; if (a === undefined) throw new Error('os inconnu : ' + p.bone);
      if (p.bone2 && p.along) { const A = p.along[0], D = [p.along[1][0] - A[0], p.along[1][1] - A[1], p.along[1][2] - A[2]], l2 = D[0] ** 2 + D[1] ** 2 + D[2] ** 2 || 1, t = Math.max(0, Math.min(1, ((U.pos[i * 3] - A[0]) * D[0] + (U.pos[i * 3 + 1] - A[1]) * D[1] + (U.pos[i * 3 + 2] - A[2]) * D[2]) / l2)); w = [[a, 1 - t], [bones.idx[p.bone2], t]]; } else w = [[a, 1]]; }
    w.forEach(([b, v], j) => { joints[i * 4 + j] = b; weights[i * 4 + j] = v; });
  }
  // une primitive par matière
  const mats = [...new Set(triMat)], prims = mats.map((name) => {
    const map = new Map(), P = { mat: { name, ...((def.mats || {})[name] || {}) }, pos: [], nor: [], uv: [], joints: [], weights: [], tri: [], attrs: def.seg ? { _SEG: [] } : null };
    for (let t = 0; t < U.tri.length / 3; t++) { if (triMat[t] !== name) continue; for (let j = 0; j < 3; j++) { const v = U.tri[t * 3 + j]; let i = map.get(v);
      if (i === undefined) { i = map.size; map.set(v, i); P.pos.push(U.pos[v * 3], U.pos[v * 3 + 1], U.pos[v * 3 + 2]); P.nor.push(U.nor[v * 3], U.nor[v * 3 + 1], U.nor[v * 3 + 2]); P.uv.push(U.uv[v * 2], U.uv[v * 2 + 1]); if (def.seg) P.attrs._SEG.push(Math.max(0, Math.min(1, def.seg(U.pos[v * 3], U.pos[v * 3 + 1], U.pos[v * 3 + 2])))); for (let k = 0; k < 4; k++) { P.joints.push(joints[v * 4 + k]); P.weights.push(weights[v * 4 + k]); } }
      P.tri.push(i); } }
    return P; });
  const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (let i = 0; i < n2; i++) for (let j = 0; j < 3; j++) { mn[j] = Math.min(mn[j], U.pos[i * 3 + j]); mx[j] = Math.max(mx[j], U.pos[i * 3 + j]); }
  const stats = { key: def.key, tris: U.tri.length / 3, verts: n2, charts: U.charts, texelsPerM: Math.round(U.texelsPerM), fill: +tex.fill.toFixed(2), size: [0, 1, 2].map((j) => +(mx[j] - mn[j]).toFixed(3)), min: mn.map((v) => +v.toFixed(3)), max: mx.map((v) => +v.toFixed(3)), hi: hi.tri.length / 3, lost: hi.lost };
  const extras = { ...(bones && bones.idx.Hip0 !== undefined ? { quad: quadInfo(U, bones, joints, weights) } : {}), ...(def.extras ? def.extras({ B, U, stats, bones }) : {}) };
  if (out) { const enc = encodeTexture(tex, def.quality || 86); stats.bytes = writeGlb(out, { name: def.key, bones, prims, texture: enc, extras }); stats.texBytes = enc.bytes.length; stats.mime = enc.mime; }
  stats.ms = Date.now() - t0; log(stats);
  return { mesh: { pos: U.pos, nor: U.nor, uv: U.uv, tri: U.tri, tex }, stats, tex, B, U, extras, bones, skin: { joints, weights } };
}
