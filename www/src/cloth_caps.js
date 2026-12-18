// www/src/cloth_caps.js — Des capsules attachées aux os (cuisses, mollets, bras, avant-bras, buste), pour que l'étoffe ne rentre plus
// dans le corps quand les os plient (pur, rendu seulement). La peau linéaire (un sommet = moyenne de ses os) écrase les plis : assis,
// le devant d'une jupe passe à mi-chemin entre la hanche et la cuisse levée, donc DANS la cuisse ; coude plié, la manche rentre dans
// le bras ; en marche, le bord de la cape dans le coude. Comme les capsules de collision des vêtements d'Unreal (Chaos Cloth) ou de
// The Division, mais sans simulation : le shader de l'étoffe (gfx_cloth.js) ressort, le long du rayon, chaque sommet d'habit entré
// dans une capsule, de ce qui manque au plus CAP_MAX (correction locale et bornée), à part le corps lui-même. Rayon = la surface du
// membre (CAP_PCT des distances, fois CAP_IN, des sommets du corps à l'os, rentré compris, au début et à la fin), mesuré une fois par tenue
// (gfx_layers.js), mais jamais plus que l'écart de ce sommet aux capsules AU REPOS (attribut _clr, capClear) : la poussée ne fait que
// rendre au pli l'écart qu'il avait, rien ne bouge au repos (pas de personnage gonflé), et la double paroi d'une pièce garde son ordre
// (chaque paroi revient à sa place). Raideur par matière : étoffe et cuir 1, mailles 0,8, plaques 0 (gfx_cloth uCapK).
// Mêmes calculs ici (capPush, pour les outils de mesure) et dans le shader (CAPS_GLSL). Le shader garde aussi tout sommet (peau, étoffe,
// métal) au-dessus du plan du sol sous le corps (ourlet d'une robe longue, cape au sol, assis par terre) : uCap[2 N], ground_guard.js.

// [os de départ, os d'arrivée, début et fin de la capsule (part du segment), groupe de sommets du corps (gfx_layers : 0 tronc,
// 2-3 bras G/D, 4-5 jambes G/D)]. Le haut de la cuisse et de l'épaule commence plus bas : l'aine et l'aisselle restent libres.
export const CAPS = Object.freeze([
  ['UpperLeg_L', 'LowerLeg_L', 0.16, 1, 4], ['UpperLeg_R', 'LowerLeg_R', 0.16, 1, 5], ['LowerLeg_L', 'Foot_L', 0, 0.9, 4], ['LowerLeg_R', 'Foot_R', 0, 0.9, 5],
  ['UpperArm_L', 'LowerArm_L', 0.22, 1, 2], ['UpperArm_R', 'LowerArm_R', 0.22, 1, 3], ['LowerArm_L', 'Hand_L', 0, 0.92, 2], ['LowerArm_R', 'Hand_R', 0, 0.92, 3],
  ['Hips', 'Chest', 0.2, 1, 0]
]);
export const CAP_N = CAPS.length, CAP_MAX = 0.05, CAP_PCT = 0.95, CAP_IN = 1.1; // poussée au plus 5 cm ; rayon : 95e centile des distances (par moitié), plus 10 % (borné par _clr)

const seg = (A, B, x, y, z) => { // part t (bornée) du point le plus proche sur A -> B et sa distance
  const bx = B[0] - A[0], by = B[1] - A[1], bz = B[2] - A[2], L2 = bx * bx + by * by + bz * bz || 1e-9;
  const t = Math.max(0, Math.min(1, ((x - A[0]) * bx + (y - A[1]) * by + (z - A[2]) * bz) / L2)), dx = x - A[0] - bx * t, dy = y - A[1] - by * t, dz = z - A[2] - bz * t;
  return [t, Math.sqrt(dx * dx + dy * dy + dz * dz)];
};

// Rayons de repos (m), deux par capsule (au début, à la fin : la cuisse s'affine vers le genou) : parts = [{ P: positions de repos du
// corps (morphs et rentré compris), G: groupe par sommet }], bones = { nom: [x, y, z] } (os au repos). Seuls comptent les sommets du
// bon groupe, plus près de cette capsule que des autres de leur groupe ; les anneaux de bout de membre (moignons, près de l'os) sont
// écartés (moins de la moitié de la médiane). Rend Float32Array(2 N) ; 0 : capsule éteinte (os absent, trop peu de sommets).
export function capRadii(parts, bones) {
  const D = CAPS.map(() => []);
  for (const p of parts) for (let i = 0; i < p.G.length; i++) {
    const x = p.P[i * 3], y = p.P[i * 3 + 1], z = p.P[i * 3 + 2]; let best = -1, bd = 9, bt = 0;
    CAPS.forEach((c, j) => { const A = bones[c[0]], B = bones[c[1]]; if (c[4] !== p.G[i] || !A || !B) return; const [t, d] = seg(A, B, x, y, z); if (d < bd) { bd = d; best = j; bt = t; } });
    if (best >= 0 && bt > CAPS[best][2] + 0.04 && bt < CAPS[best][3] - 0.04) D[best].push([bt, bd]);
  }
  const R = new Float32Array(CAP_N * 2), q = (l) => (l.length < 4 ? 0 : (l.sort((a, b) => a - b), l[Math.floor(l.length * CAP_PCT)] * CAP_IN));
  D.forEach((d, j) => {
    if (d.length < 12) return; const med = d.map((e) => e[1]).sort((a, b) => a - b)[d.length >> 1], c = CAPS[j], mid = (c[2] + c[3]) / 2, ok = d.filter((e) => e[1] > med * 0.5);
    const a = q(ok.filter((e) => e[0] <= mid).map((e) => e[1])), b = q(ok.filter((e) => e[0] > mid).map((e) => e[1]));
    R[j * 2] = a || b; R[j * 2 + 1] = b || a;
  });
  return R;
}

// Écart de repos de chaque sommet d'habit aux capsules (m, repère de repos : P = positions finales, morphs et rangement compris) : le
// plus petit, sur les capsules allumées (R), segments rognés comme en jeu. Float32Array(n) -> attribut _clr (gfx_layers.js).
export function capClear(P, bones, R) {
  const n = P.length / 3, out = new Float32Array(n).fill(9), on = [];
  CAPS.forEach((c, j) => { const A = bones[c[0]], B = bones[c[1]]; if (!A || !B || !(R[j * 2] > 0)) return; const d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
    on.push([A[0] + d[0] * c[2], A[1] + d[1] * c[2], A[2] + d[2] * c[2]], [A[0] + d[0] * c[3], A[1] + d[1] * c[3], A[2] + d[2] * c[3]]); });
  for (let i = 0; i < n; i++) for (let j = 0; j < on.length; j += 2) out[i] = Math.min(out[i], seg(on[j], on[j + 1], P[i * 3], P[i * 3 + 1], P[i * 3 + 2])[1]);
  return out;
}

// Range une capsule dans le tableau des uniformes (2 vec4 par capsule : A.xyz, rayon en A ; B.xyz, rayon en B) : en monde, rognée.
export function capPut(U, j, ax, ay, az, bx, by, bz, ra, rb) {
  const o = j * 8; U[o] = ax; U[o + 1] = ay; U[o + 2] = az; U[o + 3] = ra; U[o + 4] = bx; U[o + 5] = by; U[o + 6] = bz; U[o + 7] = rb;
}

// Poussée d'un sommet d'habit (monde) : comme CAPS_GLSL. k : raideur (0 rien, 1 étoffe) ; clr : son écart de repos en monde (_clr fois
// l'échelle du corps ; 0 : jamais poussé). out <- position corrigée.
export function capPush(U, x, y, z, k, clr, out) {
  for (let j = 0; j < CAP_N && k > 0 && clr > 0; j++) {
    const o = j * 8; if (U[o + 3] <= 0) continue;
    const ax = U[o], ay = U[o + 1], az = U[o + 2], bx = U[o + 4] - ax, by = U[o + 5] - ay, bz = U[o + 6] - az, L2 = Math.max(bx * bx + by * by + bz * bz, 1e-6);
    const t = Math.max(0, Math.min(1, ((x - ax) * bx + (y - ay) * by + (z - az) * bz) / L2)), dx = x - ax - bx * t, dy = y - ay - by * t, dz = z - az - bz * t, l = Math.sqrt(dx * dx + dy * dy + dz * dz), r = Math.min(U[o + 3] + (U[o + 7] - U[o + 3]) * t, clr);
    if (l < r && l > 1e-4) { const s = (Math.min(r - l, CAP_MAX) * k) / l; x += dx * s; y += dy * s; z += dz * s; }
  }
  out[0] = x; out[1] = y; out[2] = z; return out;
}

// Pour gfx_cloth : après la peau (transformed, repère du maillage), en monde puis retour par bindMatrixInverse. Habits seulement
// (_tuck = 0, _clr > 0 : posé par gfx_layers sur les pièces rangées ; cheveux, outils, enfants : 0), maillages à os seulement
// (USE_SKINNING : les outils tenus restent rigides) ; mailles (région 11) à 0,8. uCapS : échelle du corps (taille, âge).
export const CAPS_GLSL = {
  pars: `attribute float _clr; uniform vec4 uCap[${CAP_N * 2 + 2}]; uniform float uCapK, uCapS;\n`, // + le sol sous le corps : uCap[2 N] = (pente x, pente z, hauteur en 0, marge), posé par ground_guard.js
  vert: `#ifdef USE_SKINNING
if (_tuck < .5 && _clr > 0.) { float capK = abs(_region - 11.) < .5 ? .8 : uCapK, clr = _clr * uCapS; if (capK > 0.) { vec3 cw = (modelMatrix * vec4(transformed, 1.)).xyz, c0 = cw;
  for (int j = 0; j < ${CAP_N}; j++) { vec4 a = uCap[j * 2], b = uCap[j * 2 + 1]; if (a.w <= 0.) continue; vec3 ab = b.xyz - a.xyz; float t = clamp(dot(cw - a.xyz, ab) / max(dot(ab, ab), 1e-6), 0., 1.);
    vec3 d = cw - a.xyz - ab * t; float l = length(d), r = min(mix(a.w, b.w, t), clr); if (l < r && l > 1e-4) cw += d * (min(r - l, ${CAP_MAX.toFixed(3)}) * capK / l); }
  transformed += mat3(bindMatrixInverse) * (cw - c0); } }
vec4 gP = uCap[${CAP_N * 2}]; if (gP.w > 0.) { vec3 gw = (modelMatrix * vec4(transformed, 1.)).xyz; float gy = gP.z + gP.x * gw.x + gP.y * gw.z + gP.w; if (gw.y < gy) transformed += mat3(bindMatrixInverse) * vec3(0., gy - gw.y, 0.); }
#endif
`
};
