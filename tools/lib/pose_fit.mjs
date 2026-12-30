// tools/lib/pose_fit.mjs — Reposer les bras d'un corps couché (sous Node) : cherche les angles épaule, coude, poignet qui laissent le bras tenu
// par le sol ou par le corps, sans entrer dedans ni forcer une articulation. fitter(rig) -> { load, fit, text, inBody… } ; en ligne de commande : tools/pose.mjs.
const LIM = { UpperArm: [[-2.32, 1], [-1.6, 1.6], [-0.5, 1.7]], LowerArm: [[-2.45, 0], [-1.3, 1.3], [0, 0]], Hand: [[-1, 0.9], [0, 0], [-0.45, 0.45]] };
const R = { arm: 0.045, fore: 0.036, hand: 0.028 }, sq = (x) => x * x, over = (x) => (x > 0 ? x * x : 0);

export function fitter(rig) {
  const { THREE, G, rest, W0, at } = rig, E = new THREE.Euler(), V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
  const RQ = Object.fromEntries(Object.keys(G).map((o) => { rig.reset(); rig.root.updateMatrixWorld(true); return [o, G[o].getWorldQuaternion(Q())]; }));
  const quat = (o, a) => { const r = rest.get(o), s = /_R$/.test(o) ? -1 : 1; return Q().setFromEuler(E.set(a[0], a[1] * s, a[2] * s, 'XZY')).premultiply(r.inv).multiply(r.post); };
  const put = (o, a) => G[o].quaternion.copy(quat(o, a));
  // le tronc est plat (17 cm de demi-largeur, 11 d'épaisseur), la tête ronde, les cuisses rondes : profondeur d'un point dedans (m)
  const TR = [['Hips', 'Spine', 0.165, 0.115], ['Spine', 'Chest', 0.155, 0.11], ['Chest', 'Neck', 0.165, 0.115]], tmp = V(), a = V(), b = V();
  const inBody = (p, r, skip) => { let m = 0;
    if (!skip) for (const [x, y, w, d] of TR) { at(x, a); at(y, b); const ab = b.clone().sub(a), t = Math.max(0, Math.min(1, tmp.copy(p).sub(a).dot(ab) / ab.lengthSq())), c = a.clone().addScaledVector(ab, t);
      const q = G[x].getWorldQuaternion(Q()).multiply(RQ[x].clone().invert()).invert(), l = p.clone().sub(c).applyQuaternion(q), k = Math.hypot(l.x / (w + r), l.z / (d + r)); if (Math.abs(l.y) < 0.09 + r && k < 1) m = Math.max(m, (1 - k) * (d + r)); }
    const hq = G.Head.getWorldQuaternion(Q()).multiply(RQ.Head.clone().invert()), hc = at('Head', a).add(tmp.set(0, 0.1, 0.015).applyQuaternion(hq)), dh = hc.distanceTo(p); m = Math.max(m, 0.105 + r - dh);
    for (const s of ['_L', '_R']) for (const [x, y, w] of [['UpperLeg' + s, 'LowerLeg' + s, 0.075], ['LowerLeg' + s, 'Foot' + s, 0.05]]) { at(x, a); at(y, b); const ab = b.clone().sub(a), t = Math.max(0, Math.min(1, tmp.copy(p).sub(a).dot(ab) / ab.lengthSq())); m = Math.max(m, w + r - a.clone().addScaledVector(ab, t).distanceTo(p)); }
    return m; };
  const load = (clip, t) => { const F = rig.play(clip); let k = 0; F.forEach((f, i) => { if (Math.abs(f.t - t) < Math.abs(F[k].t - t)) k = i; }); rig.set(F[k]); return F[k]; };
  const pts = (s) => { rig.root.updateMatrixWorld(true); const S = at('UpperArm_' + s), C = at('LowerArm_' + s), H = at('Hand_' + s), q = G['Hand_' + s].getWorldQuaternion(Q()).multiply(RQ['Hand_' + s].clone().invert()), F = H.clone().add(V().set(0, -0.13, 0).applyQuaternion(q)); return { S, C, H, F, palm: V().set(s === 'L' ? -1 : 1, 0, 0).applyQuaternion(q) }; };
  // coût d'un bras : aim = { C, H, F : [x, y, z] voulus }, sinon il pèse (le plus bas possible) ; from = angles de départ, near = attachement à ces angles
  const cost = (s, v, o) => { const A = [v.slice(0, 3), [v[3], v[4], 0], [v[5], 0, v[6]]], N = ['UpperArm', 'LowerArm', 'Hand']; N.forEach((n, i) => put(n + '_' + s, A[i])); const p = pts(s); let c = 0;
    N.forEach((n, i) => A[i].forEach((x, k) => { const [l, h] = LIM[n][k]; c += 40 * (over(x - h) + over(l - x)); }));
    const g = o.sol || 0, m = (x, y) => x.clone().add(y).multiplyScalar(0.5), L = [[p.C, R.arm, 1, 1], [m(p.S, p.C), R.arm, 0.2, 1], [m(p.C, p.H), R.fore, 0.6, 0], [p.H, R.fore, 1, 0], [m(p.H, p.F), R.hand, 0.5, 0], [p.F, 0.015, 1, 0]];
    for (const [q, r, w, near] of L) { const h = q.y - g - r; c += 900 * over(-h) + (o.aim ? 0 : w * 3 * Math.max(0, h)); c += 700 * over(inBody(q, r * 0.7, near && q !== p.C)); }
    if (o.aim) for (const k of ['C', 'H', 'F']) if (o.aim[k]) o.aim[k].forEach((x, i) => { if (x != null) c += (k === 'C' ? 6 : 12) * sq(p[k].getComponent(i) - x); });
    if (o.palm) c += 0.06 * sq(p.palm.distanceTo(tmp.set(...o.palm)));
    c += (o.near == null ? 0.02 : o.near) * v.reduce((z, x, i) => z + sq(x - o.from[i]), 0) + 0.012 * sq(v[1]) + 0.012 * sq(v[4]) + 0.03 * (sq(v[5]) + sq(v[6])); return c; };
  const search = (s, o) => { let best = null; const seeds = [o.from, ...(o.seeds || []), ...(o.near > 0.05 ? [] : [[0, 1.2, 0], [0, -1.2, 0], [0.4, 0.6, 0.3], [0.4, -0.6, 0.3], [-0.4, 0.9, 0.2], [-0.4, -0.9, 0.2]].map((d) => o.from.map((x, i) => x + (d[i] || 0))))];
    for (const v0 of seeds) { const n = 7; let S = [v0.slice()]; for (let i = 0; i < n; i++) { const v = v0.slice(); v[i] += i < 4 ? 0.3 : 0.2; S.push(v); } S = S.map((v) => [cost(s, v, o), v]);
      for (let it = 0; it < 700; it++) { S.sort((x, y) => x[0] - y[0]); if (S[n][0] - S[0][0] < 1e-7) break; const c = S[0][1].map((_, i) => { let z = 0; for (let k = 0; k < n; k++) z += S[k][1][i]; return z / n; }), W = S[n][1], P = (k) => { const v = c.map((x, i) => x + k * (x - W[i])); return [cost(s, v, o), v]; };
        const r = P(1); if (r[0] < S[0][0]) { const e = P(2); S[n] = e[0] < r[0] ? e : r; } else if (r[0] < S[n - 1][0]) S[n] = r; else { const k = P(r[0] < S[n][0] ? 0.5 : -0.5); if (k[0] < Math.min(r[0], S[n][0])) S[n] = k; else for (let j = 1; j <= n; j++) { const v = S[j][1].map((x, i) => S[0][1][i] + 0.5 * (x - S[0][1][i])); S[j] = [cost(s, v, o), v]; } } }
      S.sort((x, y) => x[0] - y[0]); if (!best || S[0][0] < best[0]) best = S[0]; }
    cost(s, best[1], o); return best; };
  const now = (s) => { const a = rig.angles('UpperArm_' + s, G['UpperArm_' + s].quaternion), f = rig.angles('LowerArm_' + s, G['LowerArm_' + s].quaternion), h = rig.angles('Hand_' + s, G['Hand_' + s].quaternion); return [...a, f[0], f[1], h[0], h[2]]; };
  const fit = (s, o = {}) => { const from = o.from || now(s), [c, v] = search(s, { ...o, from }); return { v, c, ...pts(s) }; };
  const n2 = (x) => { const t = (Math.round(x * 100) / 100).toFixed(2).replace(/\.?0+$/, '').replace(/^(-?)0\./, '$1.'); return t === '-0' || t === '' ? '0' : t; };
  const text = (s, v) => `ua${s}:${n2(v[0])},${n2(v[1])},${n2(v[2])} fa${s}:${n2(v[3])}${Math.abs(v[4]) < 0.005 ? '' : ',' + n2(v[4])} ha${s}:${n2(v[5])},0,${n2(v[6])}`;
  return { load, fit, text, now, pts, put, inBody, quat };
}
