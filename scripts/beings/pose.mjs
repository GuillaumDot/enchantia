// scripts/beings/pose.mjs — Pose un être articulé sans moteur 3D, pour l'aperçu (soft.mjs) : mêmes os et mêmes angles que le pilote
// du jeu (beast_gait.js écrit des angles d'Euler XYZ absolus sur des os sans rotation de repos). Hanche > 0 : la patte part en
// arrière ; genou > 0 : le bas de la patte se replie vers l'arrière (antérieur), < 0 vers l'avant (jarret) ; Neck.x > 0 : museau au sol.
export const POSES = {
  rest: {},
  walk: { Hip0: [-0.3, 0, 0], Knee0: [0.1, 0, 0], Hip1: [0.3, 0, 0], Knee1: [0.5, 0, 0], Hip2: [0.3, 0, 0], Knee2: [-0.1, 0, 0], Hip3: [-0.25, 0, 0], Knee3: [-0.45, 0, 0], Neck: [0.08, 0, 0], Tail: [0.1, 0.15, 0] },
  trot: { Hip0: [-0.48, 0, 0], Knee0: [0.2, 0, 0], Hip1: [0.4, 0, 0], Knee1: [0.85, 0, 0], Hip2: [0.45, 0, 0], Knee2: [-0.15, 0, 0], Hip3: [-0.4, 0, 0], Knee3: [-0.68, 0, 0], Tail: [-0.2, 0, 0] },
  gallop: { Spine: [-0.08, 0, 0], Hip0: [-0.7, 0, 0], Knee0: [0.3, 0, 0], Hip1: [-0.55, 0, 0], Knee1: [0.6, 0, 0], Hip2: [0.7, 0, 0], Knee2: [-0.3, 0, 0], Hip3: [0.6, 0, 0], Knee3: [-0.84, 0, 0], Neck: [-0.15, 0, 0], Tail: [-0.5, 0, 0] },
  tuck: { Hip0: [0.6, 0, 0], Knee0: [1.15, 0, 0], Hip1: [0.5, 0, 0], Knee1: [1.05, 0, 0], Hip2: [-0.7, 0, 0], Knee2: [-0.92, 0, 0], Hip3: [-0.6, 0, 0], Knee3: [-0.9, 0, 0] },
  graze: { Neck: [0.95, 0, 0], Hip0: [-0.12, 0, 0], Hip1: [0.1, 0, 0] },
  look: { Neck: [-0.25, 0.7, 0], Tail: [0, -0.5, 0] },
  rear: { Spine: [-0.75, 0, 0], Hip0: [-0.6, 0, 0], Knee0: [1.0, 0, 0], Hip1: [-0.4, 0, 0], Knee1: [0.8, 0, 0], Hip2: [0.75, 0, 0], Hip3: [0.75, 0, 0], Neck: [0.3, 0, 0] }
};

const mul = (a, b) => { const o = new Float64Array(12); for (let r = 0; r < 3; r++) { for (let c = 0; c < 3; c++) o[r * 4 + c] = a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c]; o[r * 4 + 3] = a[r * 4] * b[3] + a[r * 4 + 1] * b[7] + a[r * 4 + 2] * b[11] + a[r * 4 + 3]; } return o; };
function local(t, e) { // translation t puis rotation d'Euler XYZ (comme three : R = Rx · Ry · Rz), matrice 3×4 en lignes
  const [x, y, z] = e || [0, 0, 0], a = Math.cos(x), b = Math.sin(x), c = Math.cos(y), d = Math.sin(y), f = Math.cos(z), g = Math.sin(z);
  return Float64Array.from([c * f, -c * g, d, t[0], a * g + b * f * d, a * f - b * g * d, -b * c, t[1], b * g - a * f * d, b * f + a * g * d, a * c, t[2]]);
}

// R : résultat de buildBeing (mesh, bones, skin) ; rot : { Os: [rx, ry, rz] } ou nom d'une pose. Rend un maillage posé pour sheet().
export function posed(R, rot) {
  if (typeof rot === 'string') rot = POSES[rot] || {};
  const { bones, skin, mesh } = R; if (!bones) return mesh;
  const W = [], S = [];
  bones.forEach((b, i) => { const par = b.parent >= 0 ? bones[b.parent].pos : [0, 0, 0], L = local([b.pos[0] - par[0], b.pos[1] - par[1], b.pos[2] - par[2]], rot[b.name]); W[i] = b.parent >= 0 ? mul(W[b.parent], L) : L; S[i] = mul(W[i], local([-b.pos[0], -b.pos[1], -b.pos[2]], null)); });
  const n = mesh.pos.length / 3, pos = new Float64Array(n * 3), nor = new Float64Array(n * 3);
  for (let i = 0; i < n; i++) { const x = mesh.pos[i * 3], y = mesh.pos[i * 3 + 1], z = mesh.pos[i * 3 + 2], a = mesh.nor[i * 3], b = mesh.nor[i * 3 + 1], c = mesh.nor[i * 3 + 2];
    for (let j = 0; j < 4; j++) { const w = skin.weights[i * 4 + j]; if (!w) continue; const m = S[skin.joints[i * 4 + j]];
      for (let r = 0; r < 3; r++) { pos[i * 3 + r] += w * (m[r * 4] * x + m[r * 4 + 1] * y + m[r * 4 + 2] * z + m[r * 4 + 3]); nor[i * 3 + r] += w * (m[r * 4] * a + m[r * 4 + 1] * b + m[r * 4 + 2] * c); } } }
  return { ...mesh, pos, nor };
}
