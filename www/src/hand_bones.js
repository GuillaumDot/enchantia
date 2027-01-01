// www/src/hand_bones.js — Les doigts, les orteils et les épaules du corps sculpté (74 os, scripts/beings/human/sculpt/). Rien n'est joué dans le
// vide : la main se ferme sur ce qu'elle tient vraiment (arme, outil, hampe à deux mains), en crochet sur une prise, en poing pour frapper, à plat
// sous une charge, ouverte quand on parle avec les mains ; sinon elle pend, à demi fermée. Les orteils plient quand le talon se lève, la clavicule
// monte avec le bras (sous une chemise seulement : l'habit cousu à 17 os ne la suivrait pas). Aucun clip n'anime ces os : rien ne se bat pour eux.
// Un corps sans ces os (vu de loin, nourrisson) n'est pas touché.
import * as THREE from '../vendor/three.module.min.js';

// Par tenue : flexion des trois phalanges (degrés), ce que chaque doigt ajoute vers l'auriculaire, et les trois du pouce. k : vitesse (1/s) ;
// far : au-delà (m), les mains gardent leur pose ; toe : part et plafond du pli des orteils ; clav : montée de la clavicule, bras à l'horizontale
export const HAND = Object.freeze({
  rest: [10, 20, 12, 3.5, 4, 8, 6], talk: [3, 8, 5, 2.5, 0, 2, 2], flat: [8, 10, 6, 1, 0, 4, 2], hook: [28, 66, 34, 1, 8, 14, 10], grip: [38, 74, 48, 1, 22, 26, 24], fist: [74, 92, 56, 0, 30, 32, 34],
  k: 11, far: 18, toe: [0.6, 26, 8], clav: 9, life: 2.2
});
const FING = ['Index', 'Middle', 'Ring', 'Pinky', 'Thumb'], SIDE = ['_L', '_R'], D = Math.PI / 180, X = new THREE.Vector3(1, 0, 0), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _p = new THREE.Vector3();
const CLIMB = /^(climb|hang|ladder|mantle|ledge|perch)/, OPEN = /^(talk|breath_talk|greet|wave|beg|offer|explain|hand_)/;

export function handBones(root) { // os et repos de chaque côté, cherchés une fois par corps ; null : mains d'un seul bloc
  const u = root.userData; if (u.hb !== undefined) return u.hb; const H = [];
  const get = (n) => { const b = root.getObjectByName(n); return b ? { b, q: b.quaternion.clone(), a: 0 } : null; };
  for (const S of SIDE) { const f = []; for (const n of FING) for (let j = 1; j <= 3; j++) f.push(get(n + j + S)); if (f.some((o) => !o)) return (u.hb = null); H.push({ f, toe: get('Toes' + S), cl: get('Clavicle' + S), foot: root.getObjectByName('Foot' + S), arm: root.getObjectByName('UpperArm' + S), low: root.getObjectByName('LowerArm' + S) }); }
  return (u.hb = H);
}

// Le gant (hm_gloves, cousu à 17 os comme tous les habits) suit les doigts qu'il couvre : chaque sommet de sa main prend les poids des quatre points
// de peau les plus proches. Une fois par modèle ; rend { geo, bones (noms), inv } ou null (corps sans doigts).
const GLOVE = new WeakMap();
handBones.glove = (o, body) => {
  if (!body.getObjectByName('Index1_L')) return null; let R = GLOVE.get(o.geometry); if (R) return R;
  const bones = o.skeleton.bones.map((b) => b.name), inv = o.skeleton.boneInverses.slice(), skin = [], of = (L, B, n) => B[L.findIndex((q) => q === n)], g = o.geometry.clone(), P = g.attributes.position, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, n = P.count, I = new Uint16Array(n * 4), W = new Float32Array(n * 4);
  body.traverse((m) => { if (!/^Mesh_Arm[LR]$/.test(m.name) || !m.isSkinnedMesh) return; const a = m.geometry.attributes, ids = m.skeleton.bones.map((b) => b.name), H = 'Hand_' + m.name.slice(-1), fix = of(ids, m.skeleton.boneInverses, H).clone().invert().multiply(of(bones, inv, H)), back = fix.clone().invert(), K = m.skeleton.bones.map((b, j) => { if (!/^(Hand|LowerArm|Index|Middle|Ring|Pinky|Thumb)/.test(b.name)) return -1; let q = bones.indexOf(b.name); if (q < 0) { q = bones.push(b.name) - 1; inv.push(m.skeleton.boneInverses[j].clone().multiply(fix)); } return q; });
    for (let i = 0; i < a.position.count; i++) { const w = []; for (let c = 0; c < 4; c++) { const q = K[a.skinIndex.getComponent(i, c)], v = a.skinWeight.getComponent(i, c); if (q >= 0 && v > 0) w.push([q, v]); } if (w.some(([q]) => !/^LowerArm/.test(bones[q]))) { _v.fromBufferAttribute(a.position, i).applyMatrix4(back); skin.push([_v.x, _v.y, _v.z, w]); } } }); // la peau de la main, dans le repère où le gant est cousu (fiche d'homme)
  for (let i = 0; i < n; i++) {
    let hand = 0; for (let c = 0; c < 4; c++) { I[i * 4 + c] = SI.getComponent(i, c); W[i * 4 + c] = SW.getComponent(i, c); if (/^Hand/.test(bones[I[i * 4 + c]])) hand += W[i * 4 + c]; } if (hand < 0.5) continue;
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), best = []; for (const q of skin) { const d = (q[0] - x) ** 2 + (q[1] - y) ** 2 + (q[2] - z) ** 2; if (best.length < 4 || d < best[3][0]) { best.push([d, q[3]]); best.sort((a, b) => a[0] - b[0]); best.length = Math.min(best.length, 4); } }
    const S = {}; for (const [d, w] of best) for (const [q, v] of w) S[q] = (S[q] || 0) + v / (d + 1e-6); const top = Object.entries(S).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((t, q) => t + q[1], 0) || 1; for (let c = 0; c < 4; c++) { I[i * 4 + c] = top[c] ? +top[c][0] : 0; W[i * 4 + c] = top[c] ? top[c][1] / sum : 0; }
  }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(I, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4)); GLOVE.set(o.geometry, (R = { geo: g, bones, inv })); return R;
};
handBones.glove.in = (L) => (L && L.gloves && L.tk && L.tk[2] ? Math.min(1, (L.sex ? 0.005 : 0.003) / L.tk[2]) : 0); // dans un gant, la main rentre de 3 mm (femme : 5) : part du rentré de l'avant-bras
const bend = (o, deg) => { if (Math.abs(deg - o.a) < 0.05) return; o.a = deg; o.b.quaternion.copy(o.q).multiply(_q.setFromAxisAngle(X, deg * D)); };

const onHaft = (o, k) => { if (!k) return false; const a = o.matrixWorld.elements, h = k.matrixWorld.elements, x = h[12] - a[12], y = h[13] - a[13], z = h[14] - a[14], l = Math.hypot(a[4], a[5], a[6]) || 1, t = (x * a[4] + y * a[5] + z * a[6]) / l; return x * x + y * y + z * z - t * t < 0.0049; }; // à 7 cm au plus de l'axe du manche
const shown = (k) => { if (k) for (const o of k.children) if (o.visible && (o.isMesh || o.children.length)) return true; return false; };
// Ce que fait la main (0 gauche, 1 droite) du corps L de l'être u.
export function handNow(u, L, side) {
  const sock = L.sock, G = u.gripS, e = G && G.R; if (sock && shown(side ? sock.Socket_HandR : sock.Socket_HandL)) return 'grip';
  if (!side && e && e.obj && e.obj.parent && e.g && !e.g.one && !e.g.hang && !e.torch && sock && onHaft(e.obj, sock.Socket_HandL)) return 'grip'; // l'autre main sur la hampe
  const a = u.anim || ''; if (u.itS && u.itS.o) return 'flat'; if (CLIMB.test(a)) return 'hook'; if (u.fight || /^(punch|fist|box)/.test(a)) return 'fist';
  return u.talkT > 0 || OPEN.test(a) ? 'talk' : 'rest';
}

// Pose d'un coup : tenue de chaque main, part du chemin faite (k), vie (degrés) ajoutée au repos
export function poseHands(root, left, right, k = 1, t = 0) {
  const H = handBones(root); if (!H) return false;
  for (let s = 0; s < 2; s++) { const key = s ? right : left, P = HAND[key], loose = key === 'rest' || key === 'talk' ? HAND.life : 0;
    for (let i = 0; i < 15; i++) { const f = (i / 3) | 0, j = i % 3, w = f > 3 ? P[4 + j] : P[j] + P[3] * f + loose * Math.sin(t * 0.7 + f * 0.9 + s * 2.1); bend(H[s].f[i], H[s].f[i].a + (w - H[s].f[i].a) * k); } }
  return true;
}
function toes(H, mesh, k) { // talon levé : les orteils restent vers le sol
  for (const h of H) if (h.toe && h.foot) { const e = h.foot.matrixWorld.elements, y = -e[5] / Math.hypot(e[4], e[5], e[6]), p = Math.asin(Math.max(-1, Math.min(1, y))) / D - 26.6, up = h.foot.getWorldPosition(_p).y - mesh.position.y, w = up > 0.45 ? 0 : Math.max(0, Math.min(HAND.toe[1], (p - HAND.toe[2]) * HAND.toe[0])); bend(h.toe, h.toe.a + (w - h.toe.a) * k); }
}
function shoulders(H, free, k) {
  for (const h of H) if (h.cl && h.arm && h.low) { let w = 0; if (free) { h.low.getWorldPosition(_v).sub(h.arm.getWorldPosition(_p)).normalize(); w = HAND.clav * Math.max(0, Math.min(1.5, 1 + _v.y * 1.1)); } bend(h.cl, h.cl.a + (w - h.cl.a) * k); }
}

function one(u, i, mesh, d2, dt) {
  const R = u.rig, L = R && R.lods[R.cur | 0], H = L && L.root ? handBones(L.root) : null; if (!H || d2 > HAND.far * HAND.far) return 0;
  const S = u.hnS || (u.hnS = { t: i * 0.61 % 7, L: null }), k = S.L === L ? 1 - Math.exp(-HAND.k * dt) : 1, K = u.look; S.L = L; S.t += dt; // autre corps (niveau de détail, tenue) : posé net
  poseHands(L.root, handNow(u, L, 0), handNow(u, L, 1), k, S.t); toes(H, mesh, k); shoulders(H, !K || ((!K.over || K.over === 'none') && !K.armor && !K.cloak), k); return 1;
}

// Appel par image (render3d, après stepFaces) : mêmes êtres que les visages.
export function stepHands(ctx, s, p, dt) {
  const L = ctx.npcLife, near = L ? L.near : [], hm = ctx.entityMeshes.get(p.entityId); let n = 0;
  for (const e of near) { const u = e.mesh.userData; if (!u.beast && u.rig) n += one(u, e.i, e.mesh, e.d2, dt); }
  if (hm && hm.userData.rig) n += one(hm.userData, s.playerIdx | 0, hm, 0, dt); return n;
}
