// tools/lib/clip_rig.mjs — Le squelette du jeu sous Node (sans navigateur) : tout clip du corps (clips_*.js, franchir et grimper compris, puis ceux
// livrés dans human_base_m.glb), joué image par image. rigOf(racine de l'arbre) -> { noms, info, play, set, w, b, THREE, L, ... }.
import fs from 'fs'; import path from 'path';

export const OS = ['Hips', 'Spine', 'Chest', 'Neck', 'Head', 'UpperArm_L', 'LowerArm_L', 'Hand_L', 'UpperArm_R', 'LowerArm_R', 'Hand_R', 'UpperLeg_L', 'LowerLeg_L', 'Foot_L', 'UpperLeg_R', 'LowerLeg_R', 'Foot_R'];
const SIZE = { SCALAR: 1, VEC3: 3, VEC4: 4 }, TYPE = { 5126: [Float32Array, 4, 1], 5122: [Int16Array, 2, 32767] };

export async function rigOf(root0) {
  const src = (f) => import(path.join(root0, 'www/src', f)), THREE = await import(path.join(root0, 'www/vendor/three.module.min.js')), L = await src('anim_lib.js'), AG = await src('anim_graph.js');
  for (const [f, k] of [['clips_vault.js', 'VAULTC'], ['clips_climb.js'], ['clips_climb2.js']]) { const m = await src(f).catch(() => ({})); for (const [n, o] of Object.entries(m)) if ((!k || n === k) && o && typeof o === 'object') for (const c in o) if (o[c] && o[c].k && !L.LIB[c]) L.LIB[c] = o[c]; }
  const b = fs.readFileSync(path.join(root0, 'www/models/human_base_m.glb')), n0 = b.readUInt32LE(12), J = JSON.parse(b.subarray(20, 20 + n0)), BIN = b.subarray(28 + n0);
  const N = J.nodes.map((x) => { const o = new THREE.Object3D(); o.name = x.name || ''; if (x.translation) o.position.fromArray(x.translation); if (x.rotation) o.quaternion.fromArray(x.rotation); if (x.scale) o.scale.fromArray(x.scale); return o; });
  J.nodes.forEach((x, i) => (x.children || []).forEach((c) => N[i].add(N[c]))); let root = N.find((o) => o.name === 'Hips'); while (root.parent) root = root.parent; root.updateMatrixWorld(true);
  const rest = L.restOf(root), G = Object.fromEntries(OS.map((o) => [o, root.getObjectByName(o)])), Q0 = OS.map((o) => G[o].quaternion.clone()), P0 = G.Hips.position.clone(), V = () => new THREE.Vector3();
  const W0 = Object.fromEntries(OS.map((o) => [o, G[o].getWorldPosition(V())])), acc = (i) => { const x = J.accessors[i], v = J.bufferViews[x.bufferView], [T, sz, k] = TYPE[x.componentType], n = SIZE[x.type], o = (v.byteOffset || 0) + (x.byteOffset || 0), B = Buffer.from(BIN.subarray(o, o + x.count * n * sz)); return Float32Array.from(new T(B.buffer, B.byteOffset, x.count * n), (y) => y / k); };
  const GLB = new Map(); for (const a of J.animations || []) if (!L.LIB[a.name]) { let d = 0; const tracks = a.channels.map((c) => { const s = a.samplers[c.sampler], nm = J.nodes[c.target.node].name, t = acc(s.input), v = acc(s.output); d = Math.max(d, t[t.length - 1]); return c.target.path === 'rotation' ? new THREE.QuaternionKeyframeTrack(nm + '.quaternion', t, v) : c.target.path === 'translation' ? new THREE.VectorKeyframeTrack(nm + '.position', t, v) : null; }).filter((t) => t && OS.includes(t.name.split('.')[0])); GLB.set(a.name, { d, tracks }); }
  const fin = [0, 1].map((i) => { const h = G[i ? 'Hand_R' : 'Hand_L'], e = G[i ? 'LowerArm_R' : 'LowerArm_L']; return h.getWorldPosition(V()).sub(e.getWorldPosition(V())).normalize().applyQuaternion(h.getWorldQuaternion(new THREE.Quaternion()).invert()); }); // le sens des doigts dans la main
  const sole = ['Foot_L', 'Foot_R'].map((o) => { const w = W0[o]; return [0.17, -0.06].map((z) => G[o].worldToLocal(V().set(w.x, 0, w.z + z))); }); // pointe et talon
  const info = (n) => { const I = L.libInfo(n); if (I) return { d: I.d, loop: I.loop, hold: I.hold, tr: !!(I.src && I.src.tr), parts: Object.keys(I.parts), lib: true, pose: AG.poseOf(n), ev: I.ev }; const g = GLB.get(n); return g ? { d: g.d, loop: AG.LOOPS.test(n), hold: AG.HOLDS.test(n), tr: false, parts: L.PARTS, lib: false, pose: AG.poseOf(n), ev: [] } : null; };
  const reset = () => { OS.forEach((o, i) => G[o].quaternion.copy(Q0[i])); G.Hips.position.copy(P0); }, set = (r) => { OS.forEach((o, i) => G[o].quaternion.copy(r.q[i])); G.Hips.position.copy(r.hp); root.updateMatrixWorld(true); };
  const at = (o, v = V()) => v.setFromMatrixPosition(G[o].matrixWorld);
  const play = (n, fps = 30) => { // le clip seul, tous morceaux : une pose par image { t, q (17 rotations locales), hp, p { os : place } }
    const I = info(n); if (!I) return null; reset(); const TR = I.lib ? L.PARTS.map((p) => L.libPart(n, p, rest)).filter(Boolean).flatMap((c) => c.tracks) : GLB.get(n).tracks, T = TR.map((t) => { const [o, k] = t.name.split('.'); return [G[o], k, t.createInterpolant()]; }), m = Math.max(2, Math.round(I.d * fps)), R = [];
    for (let f = 0; f <= m; f++) { const t = I.d * f / m; for (const [o, k, i] of T) { const v = i.evaluate(t); if (k === 'quaternion') o.quaternion.fromArray(v).normalize(); else o.position.fromArray(v); } root.updateMatrixWorld(true);
      const p = {}; for (const o of OS) p[o] = at(o); for (const i of [0, 1]) { const sd = i ? '_R' : '_L', h = G['Hand' + sd]; p['Fin' + sd] = fin[i].clone().multiplyScalar(0.13).add(h.worldToLocal(at('Hand' + sd))).applyMatrix4(h.matrixWorld); p['Toe' + sd] = G['Foot' + sd].localToWorld(sole[i][0].clone()); p['Heel' + sd] = G['Foot' + sd].localToWorld(sole[i][1].clone()); } R.push({ t, q: OS.map((o) => G[o].quaternion.clone()), hp: G.Hips.position.clone(), p }); }
    return R;
  };
  // Angles d'un os tels qu'on les écrit dans un clip (x, y, z du texte, côté droit remis en miroir)
  const E = new THREE.Euler(), Q = new THREE.Quaternion(), angles = (o, q) => { const r = rest.get(o), sg = /_R$/.test(o) ? -1 : 1; Q.copy(q).premultiply(Q.clone().copy(r.inv).invert()); Q.multiply(r.post.clone().invert()); E.setFromQuaternion(Q, 'XZY'); return [E.x, E.y * sg, E.z * sg]; };
  return { THREE, L, AG, OS, G, root, rest, W0, info, play, set, reset, at, angles, noms: [...Object.keys(L.LIB), ...GLB.keys()], glb: [...GLB.keys()], sole };
}
