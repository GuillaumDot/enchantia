// tools/pw/clip_core.js — La mesure de tools/pw/clip.mjs, côté page (servie sous /__clipcore.js) : ce qui se traverse LÀ OÙ ÇA SE
// VOIT sur un humain riggé posé, et ce qui l'accompagne (main loin de sa poignée, objet porté qui flotte, étoffe étirée, écart entre
// LOD). Rien n'est rendu : positions des sommets comme la carte graphique les pose (peau, rentré du corps uTk, poussée des capsules).
//   const C = makeCore(THREE, CUT, { ALL, SEAMS, HAIR, push }); (HAIR : cheveux et barbe comptés aussi) const r = C.measure(groups, tk, root, WHERE);
// groups : { corps: [maillages du corps], <pièce>: [maillages], 'porté dos': [...], … } ; root : l'os racine (axe du squelette).
// push(m, i, v) : poussée de rendu par sommet (cloth_caps.js), appliquée après la peau ; null : aucune.
export function makeCore(THREE, CUT, { ALL = 0, SEAMS = 0, HAIR = 0, push = null } = {}) {
  const v = new THREE.Vector3(), nrm = new THREE.Vector3(), CELL = 0.04;
  const HOST = (b) => { let o = b; const fine = (q) => /^(Hips|Spine|Chest|Neck|Head|Cape|(Upper|Lower)(Arm|Leg)_[LR]|(Hand|Foot)_[LR])$/.test(q.name); while (!fine(o) && o.parent && o.parent.isBone) o = o.parent; return (fine(o) ? o : b).name; }; // doigt -> main, paupière -> tête (gfx_marks.zoneOfBone.host)
  const GROUP = (n) => (/Head|Neck/.test(n) ? 1 : /Arm|Hand/.test(n) ? (/_L$/.test(n) ? 2 : 3) : /Leg|Foot/.test(n) ? (/_L$/.test(n) ? 4 : 5) : 0); // comme gfx_layers
  const PART = (b) => (/Head|Neck/.test(b) ? 'tête' : /Hand/.test(b) ? 'main' : /Arm/.test(b) ? 'bras' : /Leg|Foot/.test(b) ? 'jambe' : 'torse');
  const axis = (root) => { // segments du squelette posé et leur groupe : l'axe du membre, pour reconnaître les bouts des pièces
    const p = {}, S = [], SG = []; for (const n of ['Hips', 'Spine', 'Chest', 'Neck', 'Head', 'UpperArm_L', 'LowerArm_L', 'Hand_L', 'UpperArm_R', 'LowerArm_R', 'Hand_R', 'UpperLeg_L', 'LowerLeg_L', 'Foot_L', 'UpperLeg_R', 'LowerLeg_R', 'Foot_R']) p[n] = root.getObjectByName(n).getWorldPosition(new THREE.Vector3());
    const seg = (g, a, b) => { S.push(a.x, a.y, a.z, b.x, b.y, b.z); SG.push(g); }, ext = (a, b, k) => b.clone().add(b.clone().sub(a).multiplyScalar(k));
    seg(0, ext(p.Spine, p.Hips, 6), p.Hips); seg(0, p.Hips, p.Spine); seg(0, p.Spine, p.Chest); seg(0, p.Chest, p.Neck); seg(1, p.Neck, p.Head); seg(1, p.Head, ext(p.Neck, p.Head, 1.5));
    ['L', 'R'].forEach((s, j) => { const ua = p['UpperArm_' + s], la = p['LowerArm_' + s], h = p['Hand_' + s]; seg(0, p.Chest.clone().lerp(p.Neck, 0.5), ua); seg(2 + j, ua, la); seg(2 + j, la, h); seg(2 + j, h, ext(la, h, 0.35)); seg(4 + j, p.Hips, p['UpperLeg_' + s]); seg(4 + j, p['UpperLeg_' + s], p['LowerLeg_' + s]); seg(4 + j, p['LowerLeg_' + s], p['Foot_' + s]); });
    return { S: new Float32Array(S), SG: new Uint8Array(SG) };
  };
  const world = (m, tk) => { // positions monde des sommets, comme le shader : rentré (uTk), peau, poussée de rendu
    const gg = m.geometry, P = gg.attributes.position, N = gg.attributes.normal, tu = gg.attributes._tuck, zo = gg.attributes._zone, W = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) {
      if (m.isSkinnedMesh) {
        THREE.Mesh.prototype.getVertexPosition.call(m, i, v);
        if (tk && tu && tu.getX(i) > 0.5 && N) { const z = zo ? zo.getX(i) : 0, y = P.getY(i), a = z < 0.5 ? tk[0] : z < 1.5 ? 0 : z < 3.5 ? (y > 1.15 ? tk[1] : tk[2]) : y > 0.55 ? tk[3] : tk[4]; nrm.fromBufferAttribute(N, i); v.addScaledVector(nrm, -a); }
        m.applyBoneTransform(i, v); v.applyMatrix4(m.matrixWorld); if (push) push(m, i, v);
      } else v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld);
      W[i * 3] = v.x; W[i * 3 + 1] = v.y; W[i * 3 + 2] = v.z;
    }
    return W;
  };
  const triOf = (meshes, tk, split) => { // triangles en monde : Float32Array 9 par triangle ; split : { partie du corps: [] } par os dominant
    const T = [];
    for (const m of meshes) {
      if (!m.isMesh || !m.visible || !visibleUp(m)) continue;
      const gg = m.geometry, P = gg.attributes.position, idx = gg.index, rim = !SEAMS && gg.userData && gg.userData.rim, W = world(m, tk);
      const n = idx ? idx.count : P.count, SI = gg.attributes.skinIndex, SWt = gg.attributes.skinWeight, bn = m.skeleton ? m.skeleton.bones.map(HOST) : [];
      for (let k = 0; k < n; k += 3) {
        let to = T, gr = -1;
        if (SI) { const i = idx ? idx.getX(k) : k; let bw = -1, bb = 0; for (let c = 0; c < 4; c++) { const w = SWt.getComponent(i, c); if (w > bw) { bw = w; bb = SI.getComponent(i, c); } } gr = GROUP(bn[bb] || ''); if (split) { const pn = PART(bn[bb] || ''); to = split[pn] || (split[pn] = []); } }
        let rm = 0; for (let d = 0; d < 3; d++) { const i = idx ? idx.getX(k + d) : k + d; to.push(W[i * 3], W[i * 3 + 1], W[i * 3 + 2]); if (rim && rim[i]) rm = 1; }
        (to.gr || (to.gr = [])).push(gr); (to.rim || (to.rim = [])).push(rm);
      }
    }
    const F = new Float32Array(T); F.gr = T.gr || []; F.rim = T.rim || []; return F;
  };
  const visibleUp = (m) => { for (let o = m; o; o = o.parent) if (!o.visible) return false; return true; };
  const gridOf = (T) => { const G = new Map(); for (let t = 0; t < T.length / 9; t++) { let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9; for (let k = 0; k < 3; k++) { const x = T[t * 9 + k * 3], y = T[t * 9 + k * 3 + 1], z = T[t * 9 + k * 3 + 2]; x0 = Math.min(x0, x); y0 = Math.min(y0, y); z0 = Math.min(z0, z); x1 = Math.max(x1, x); y1 = Math.max(y1, y); z1 = Math.max(z1, z); }
    for (let a = Math.floor(x0 / CELL); a <= Math.floor(x1 / CELL); a++) for (let b = Math.floor(y0 / CELL); b <= Math.floor(y1 / CELL); b++) for (let c = Math.floor(z0 / CELL); c <= Math.floor(z1 / CELL); c++) { const key = a + ',' + b + ',' + c; let l = G.get(key); if (!l) G.set(key, (l = [])); l.push(t); } } return G; };
  const segTri = (p, q, T, t) => { // Möller–Trumbore, segment p->q : paramètre du croisement (0-1) ou -1
    const o = t * 9, ax = T[o], ay = T[o + 1], az = T[o + 2], e1x = T[o + 3] - ax, e1y = T[o + 4] - ay, e1z = T[o + 5] - az, e2x = T[o + 6] - ax, e2y = T[o + 7] - ay, e2z = T[o + 8] - az;
    const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-12) return -1; const inv = 1 / det, sx = p[0] - ax, sy = p[1] - ay, sz = p[2] - az, u = (sx * px + sy * py + sz * pz) * inv; if (u < 0 || u > 1) return -1;
    const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, w = (dx * qx + dy * qy + dz * qz) * inv; if (w < 0 || u + w > 1) return -1;
    const s = (e2x * qx + e2y * qy + e2z * qz) * inv; return s > 0.002 && s < 0.998 ? s : -1;
  };
  const cross = (A, B, GB, H, SEE) => { // arêtes de A qui percent B là où ça se voit ; H : histogramme des points (hauteur, devant/derrière, côté)
    let n = 0; const seen = new Set(), E = new Map(), ek = (t, e) => { const o1 = t * 9 + e * 3, o2 = t * 9 + ((e + 1) % 3) * 3; return [[A[o1], A[o1 + 1], A[o1 + 2]], [A[o2], A[o2 + 1], A[o2 + 2]]].map((x) => x.map((y) => y.toFixed(4)).join()).sort().join('|'); };
    if (!ALL) for (let t = 0; t < A.length / 9; t++) for (let e = 0; e < 3; e++) { const k = ek(t, e), w = E.has(k) ? E.get(k) : 1; E.set(k, (w & 2) | (A.rim[t] ? 2 : 0) | (w & 1 & (A.cap ? A.cap[t] : 0))); } // 1 : arête de bout ; 2 : arête de couture
    for (let t = 0; t < A.length / 9; t++) for (let e = 0; e < 3; e++) {
      const o1 = t * 9 + e * 3, o2 = t * 9 + ((e + 1) % 3) * 3, p = [A[o1], A[o1 + 1], A[o1 + 2]], q = [A[o2], A[o2 + 1], A[o2 + 2]], key = ek(t, e);
      if (seen.has(key)) continue; seen.add(key); if (E.get(key)) continue;
      const x0 = Math.floor(Math.min(p[0], q[0]) / CELL), x1 = Math.floor(Math.max(p[0], q[0]) / CELL), y0 = Math.floor(Math.min(p[1], q[1]) / CELL), y1 = Math.floor(Math.max(p[1], q[1]) / CELL), z0 = Math.floor(Math.min(p[2], q[2]) / CELL), z1 = Math.floor(Math.max(p[2], q[2]) / CELL);
      let hit = false; const tried = new Set();
      for (let a = x0; a <= x1 && !hit; a++) for (let b = y0; b <= y1 && !hit; b++) for (let c = z0; c <= z1 && !hit; c++) { const l = GB.get(a + ',' + b + ',' + c); if (l) for (const tb of l) { if (tried.has(tb)) continue; tried.add(tb); if (!ALL && ((B.cap && B.cap[tb]) || B.rim[tb])) continue; const s = segTri(p, q, B, tb); if (s >= 0 && (ALL || CUT.seenAt(SEE, p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s, p[2] + (q[2] - p[2]) * s))) { hit = true; break; } } }
      if (hit) { n++; if (H) { const y = (p[1] + q[1]) / 2, z = (p[2] + q[2]) / 2, x = (p[0] + q[0]) / 2, k = (Math.round(y * 10) / 10).toFixed(1) + (z > 0 ? ' dev' : ' dos') + (Math.abs(x) > 0.17 ? ' côté' : ''); H[k] = (H[k] || 0) + 1; } }
    }
    return n;
  };
  // Une pose : { 'A × B': { n, h } } (h : où, si WHERE) ; groups comme plus haut ; la main qui serre un manche n'est pas une traversée.
  const measure = (groups, tk, root, WHERE) => {
    root.updateMatrixWorld(true);
    const T = {}, G = {}, sp = {}, out = {};
    for (const k of Object.keys(groups)) { if (k === 'corps') triOf(groups[k], tk, sp); else T[k] = triOf(groups[k], null); }
    for (const k in sp) { T['corps:' + k] = new Float32Array(sp[k]); T['corps:' + k].gr = sp[k].gr || []; T['corps:' + k].rim = sp[k].rim || []; }
    for (const k of Object.keys(T)) if (!T[k].length) delete T[k];
    const names = Object.keys(T), SEE = ALL ? null : CUT.cutGrid(names.map((k) => T[k])), AX = axis(root);
    for (const k of names) { G[k] = gridOf(T[k]); T[k].cap = T[k].gr.some((x) => x >= 0) ? CUT.capsOf(T[k], T[k].gr, AX.S, AX.SG) : null; }
    for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) {
      const A = names[i], B = names[j], AB = A + ' ' + B; if ((!HAIR && /hair_|beard_/.test(AB)) || (A.startsWith('corps') && B.startsWith('corps'))) continue;
      if (/corps:main/.test(AB) && /tool_|porté main|gloves/.test(AB)) continue; // la main serre le manche : pas une traversée
      const H = WHERE ? {} : null, n = cross(T[A], T[B], G[B], H, SEE) + cross(T[B], T[A], G[A], H, SEE); if (n) out[A + ' × ' + B] = { n, h: H };
    }
    return out;
  };
  // Objet porté qui flotte : distance (m) de son sommet le plus proche à l'habit ou au corps (grille de sommets, 4 cm).
  const gapTo = (meshes, others, tk) => {
    const G = new Map(), key = (x, y, z) => Math.floor(x / CELL) + ',' + Math.floor(y / CELL) + ',' + Math.floor(z / CELL);
    for (const m of others) { if (!m.isMesh || !visibleUp(m)) continue; const W = world(m, tk); for (let i = 0; i < W.length; i += 3) { const k = key(W[i], W[i + 1], W[i + 2]); let l = G.get(k); if (!l) G.set(k, (l = [])); l.push(W[i], W[i + 1], W[i + 2]); } }
    let best = 9;
    for (const m of meshes) { if (!m.isMesh || !visibleUp(m)) continue; const W = world(m, null);
      for (let i = 0; i < W.length; i += 3) { const a = Math.floor(W[i] / CELL), b = Math.floor(W[i + 1] / CELL), c = Math.floor(W[i + 2] / CELL);
        for (let x = a - 1; x <= a + 1; x++) for (let y = b - 1; y <= b + 1; y++) for (let z = c - 1; z <= c + 1; z++) { const l = G.get(x + ',' + y + ',' + z); if (l) for (let j = 0; j < l.length; j += 3) best = Math.min(best, Math.hypot(l[j] - W[i], l[j + 1] - W[i + 1], l[j + 2] - W[i + 2])); } } }
    return best;
  };
  // Étoffe étirée : plus grand rapport longueur posée / longueur de repos d'une arête (pièces skinnées seulement).
  const stretch = (meshes, tk) => {
    let worst = 1; const a0 = new THREE.Vector3(), b0 = new THREE.Vector3();
    for (const m of meshes) { if (!m.isSkinnedMesh || !visibleUp(m)) continue; const gg = m.geometry, idx = gg.index, P = gg.attributes.position; if (!idx) continue;
      const W = world(m, tk), s = m.matrixWorld.getMaxScaleOnAxis() || 1;
      for (let k = 0; k < idx.count; k += 3) for (let e = 0; e < 3; e++) { const a = idx.getX(k + e), b = idx.getX(k + (e + 1) % 3), l0 = a0.fromBufferAttribute(P, a).distanceTo(b0.fromBufferAttribute(P, b)) * s; if (l0 < 0.01) continue;
        worst = Math.max(worst, Math.hypot(W[a * 3] - W[b * 3], W[a * 3 + 1] - W[b * 3 + 1], W[a * 3 + 2] - W[b * 3 + 2]) / l0); } }
    return worst;
  };
  return { axis, triOf, measure, gapTo, stretch, world };
}

// Poussée des capsules telle que le shader la fait (gfx_cloth : raideur du matériau, métal 0, étoffe 1, mailles (région 11) 0,8 ;
// _clr à l'échelle du corps) : push(m, i, v) pour makeCore. push.rest = 1 : les écarts s'additionnent (push.lift, push.n : gonflement).
export function makePush(CK) {
  const KS = new WeakMap(), o3 = [0, 0, 0], mat = (m) => (Array.isArray(m.material) ? m.material[0] : m.material);
  const kOf = (m) => {
    let k = KS.get(m); if (k) return k; const gg = m.geometry, n = gg.attributes.position.count, mats = Array.isArray(m.material) ? m.material : [m.material], rg = gg.attributes._region; k = new Float32Array(n);
    const kk = (mi) => { const mt = mats[mi] || mats[0]; return mt && mt.userData.capK ? mt.userData.capK.value : 0; };
    if (gg.groups.length && gg.index) for (const gr of gg.groups) for (let j = gr.start; j < gr.start + gr.count; j++) k[gg.index.getX(j)] = kk(gr.materialIndex); else k.fill(kk(0));
    if (rg) for (let i = 0; i < n; i++) if (Math.abs(rg.getX(i) - 11) < 0.5) k[i] = 0.8;
    KS.set(m, k); return k;
  };
  const push = (m, i, v) => {
    const tu = m.geometry.attributes._tuck, cl = m.geometry.attributes._clr, mt = mat(m), U = mt && mt.userData.cap && mt.userData.cap.value; if (!U || !cl || (tu && tu.getX(i) > 0.5)) return;
    const k = kOf(m)[i]; if (!k) return; CK.capPush(U, v.x, v.y, v.z, k, cl.getX(i) * mt.userData.capS.value, o3);
    const d = Math.hypot(o3[0] - v.x, o3[1] - v.y, o3[2] - v.z); if (d > 1e-5 && push.rest) { push.lift += d; push.n++; } v.set(o3[0], o3[1], o3[2]);
  };
  push.rest = 0; push.lift = 0; push.n = 0; return push;
}
