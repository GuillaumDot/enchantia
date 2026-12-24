#!/usr/bin/env node
// tools/anim_clips.mjs — Mesure, montre et traduit les clips du corps (clips_*.js), à la racine du clone, sans navigateur. Avant d'accepter des
// clips réécrits (ici ou ailleurs) : les comparer à une copie intacte de main (`git worktree add /tmp/ref origin/main`, --ref /tmp/ref).
//   node tools/anim_clips.mjs --ref /tmp/ref [nom nom…]        contrôle : contrat (tous les clips : réglages, mains au contact, pas perdus,
//        corps en l'air ou dans le sol, jambe qui claque) puis qualité (les clips changés, ou les noms donnés)
//   node tools/anim_clips.mjs --mesure nom nom…                les mesures d'un clip, sans juger
//   node tools/anim_clips.mjs --pieds nom [--g '0:.12,-.1,0;.5:.12,-.1,0;.7:.12,.3,0'] [--d …]   pose les pieds : recalcule cuisses, genoux et
//        chevilles pour que chaque pied reste où il est (ou aille aux points t:x,z,cap donnés, en se levant entre deux points), écrit le clip entier
//   node tools/anim_clips.mjs --planche nom,nom sortie.svg     avant (--ref) et après, en fil de fer, 10 poses vues de la caméra du jeu
//   node tools/anim_clips.mjs --voir nom,nom sortie.glb        le corps du jeu avec ces clips, à ouvrir dans Blender (30 images/s)
//   node tools/anim_clips.mjs --lire entree.glb Action nom     une action de Blender (mêmes 17 os, exportée en .glb) devient le texte d'un clip [--tol 1.5 (degrés)] [--boucle]
import fs from 'fs'; import path from 'path';
const A = process.argv.slice(2), opt = (k) => { const i = A.indexOf(k); return i < 0 ? null : A.splice(i, 2)[1]; }, flag = (k) => { const i = A.indexOf(k); if (i >= 0) A.splice(i, 1); return i >= 0; };
const ROOT = path.resolve(opt('--root') || '.'), REF = opt('--ref'), TOL = +(opt('--tol') || 1.5) * Math.PI / 180, CG = opt('--g'), CD = opt('--d');
const THREE = await import(path.join(ROOT, 'www/vendor/three.module.min.js')), L = await import(path.join(ROOT, 'www/src/anim_lib.js')), { LIB, libPart, libInfo, restOf, PARTS } = L;
const base = async (dir, lib) => { const f = path.join(dir, 'www/src/clips_base.js'); if (fs.existsSync(f)) for (const o of Object.values(await import(f))) if (o && typeof o === 'object') Object.assign(lib, o); }; await base(ROOT, LIB); // lot 6 : pas encore branché dans anim_lib.js
const OS = ['Hips', 'Spine', 'Chest', 'Neck', 'Head', 'UpperArm_L', 'LowerArm_L', 'Hand_L', 'UpperArm_R', 'LowerArm_R', 'Hand_R', 'UpperLeg_L', 'LowerLeg_L', 'Foot_L', 'UpperLeg_R', 'LowerLeg_R', 'Foot_R'];
const CODE = { Hips: 'hp', Spine: 'sp', Chest: 'ch', Neck: 'nk', Head: 'hd', UpperArm: 'ua', LowerArm: 'fa', Hand: 'ha', UpperLeg: 'th', LowerLeg: 'sh', Foot: 'ft' }, V = () => new THREE.Vector3();
function lireGlb(f) { const b = fs.readFileSync(f), n = b.readUInt32LE(12); return [JSON.parse(b.subarray(20, 20 + n)), b.subarray(28 + n)]; }
function corps(j) { // le squelette au repos : objets three, racine, repos du moteur
  const N = j.nodes.map((x) => { const o = new THREE.Object3D(); o.name = x.name || ''; if (x.translation) o.position.fromArray(x.translation); if (x.rotation) o.quaternion.fromArray(x.rotation); if (x.scale) o.scale.fromArray(x.scale); return o; });
  j.nodes.forEach((x, i) => (x.children || []).forEach((c) => N[i].add(N[c]))); let root = N.find((o) => o.name === 'Hips'); while (root.parent) root = root.parent; root.updateMatrixWorld(true); return { N, root, rest: restOf(root) };
}
const [J, BIN] = lireGlb(path.join(ROOT, 'www/models/human_base_m.glb')), { root, rest } = corps(J), G = Object.fromEntries(OS.map((n) => [n, root.getObjectByName(n)]));
const Q0 = OS.map((n) => G[n].quaternion.clone()), P0 = G.Hips.position.clone(), RW = Object.fromEntries(OS.map((n) => [n, G[n].getWorldPosition(V())])), PIED = ['Foot_L', 'Foot_R'].map((n) => { const w = G[n].getWorldPosition(V()); return [0.17, -0.06].map((z) => G[n].worldToLocal(V().set(w.x, 0, w.z + z))); }); // pointe et talon, au sol au repos
function images(clips, d, fps = 60) { // le clip image par image : os, pointe et talon de chaque pied, mains
  OS.forEach((n, i) => G[n].quaternion.copy(Q0[i])); G.Hips.position.copy(P0); const T = clips.flatMap((c) => c.tracks.map((t) => { const [n, k] = t.name.split('.'); return [G[n], k, t.createInterpolant()]; })), n = Math.max(2, Math.round(d * fps)), R = [];
  for (let f = 0; f <= n; f++) {
    const t = d * f / n; for (const [o, k, I] of T) { const v = I.evaluate(t); if (k === 'quaternion') o.quaternion.fromArray(v).normalize(); else o.position.fromArray(v); }
    root.updateMatrixWorld(true); R.push({ t, q: OS.map((b) => G[b].quaternion.clone()), hip: G.Hips.position.y, hp: G.Hips.position.clone(), pied: PIED.map((P, i) => P.map((p) => G[i ? 'Foot_R' : 'Foot_L'].localToWorld(p.clone()))), main: ['Hand_L', 'Hand_R'].map((b) => G[b].getWorldPosition(V())), paume: ['Hand_L', 'Hand_R'].map((b) => G[b].getWorldQuaternion(new THREE.Quaternion())) });
  }
  return R;
}
const joue = (lib, nom, fps) => images(PARTS.map((p) => lib.libPart(nom, p, rest)).filter(Boolean), lib.libInfo(nom).d, fps);
const txt = (lib, nom) => { const c = lib.LIB[nom]; return c.mir ? txt(lib, c.mir) : c.k; };
function mesure(lib, nom) {
  const I = lib.libInfo(nom), R = joue(lib, nom), dt = R[1].t - R[0].t, amp = OS.map((_, i) => Math.max(...R.map((r) => r.q[i].angleTo(Q0[i])))), glisse = [0, 0], pose0 = [[null, null], [null, null]], pic = OS.map(() => [0, 0]), vit = []; let vmain = 0;
  for (let f = 1; f < R.length; f++) {
    const a = R[f - 1], b = R[f]; let s = 0; OS.forEach((_, i) => { const v = a.q[i].angleTo(b.q[i]) / dt; s += v; if (v > pic[i][0]) pic[i] = [v, b.t]; }); vit.push(s);
    for (const i of [0, 1]) { for (const k of [0, 1]) { const p = b.pied[i][k], z = pose0[i]; if (p.y > 0.02) z[k] = null; else if (!z[k]) z[k] = p; else glisse[i] = Math.max(glisse[i], Math.hypot(p.x - z[k].x, p.z - z[k].z)); } vmain = Math.max(vmain, b.main[i].distanceTo(a.main[i]) / dt); }
  }
  const T = new Set(txt(lib, nom).split(';').map((k) => +k.split('|')[0])), bouge = pic.filter(([v]) => v > 0.4).map(([, t]) => t), haut = Math.min(...R.map((r) => r.hip)) > 0.62;
  return { d: I.d, cles: T.size, sol: Math.min(...R.map((r) => Math.min(...r.pied.flat().map((p) => p.y)))) * 100, glisse: Math.max(...glisse) * 100, debout: haut, decale: bouge.length > 2 ? Math.max(...bouge) - Math.min(...bouge) : null,
    poignet: Math.max(amp[7], amp[10]), tete: Math.max(amp[3], amp[4]), bassin: Math.max(amp[0], ...R.map((r) => r.hp.distanceTo(P0) * 3)), jambes: Math.max(...amp.slice(11)), vmain, fige: vit.filter((v) => v < 0.12).length / vit.length, I, R };
}
const RAY = { Hips: 0.11, Chest: 0.12, Head: 0.06, LowerArm_L: 0.04, LowerArm_R: 0.04, Hand_L: 0.04, Hand_R: 0.04, LowerLeg_L: 0.055, LowerLeg_R: 0.055 }; // épaisseur de chair sous l'os
const bas = (r) => { OS.forEach((o, k) => G[o].quaternion.copy(r.q[k])); G.Hips.position.copy(r.hp); root.updateMatrixWorld(true); return Math.min(...Object.keys(RAY).map((o) => G[o].getWorldPosition(V()).y - RAY[o]), ...r.pied.flat().map((p) => p.y)); }; // point le plus bas du corps
const pas = (R, i) => [Math.max(...R.map((r) => Math.min(r.pied[i][0].y, r.pied[i][1].y))), Math.max(...R.map((r) => Math.hypot(r.pied[i][0].x - R[0].pied[i][0].x, r.pied[i][0].z - R[0].pied[i][0].z)))]; // [levée, avancée] d'un pied
const dit = (ok, q, m, a) => { if (!ok) dit.n++; console.log(ok ? '✓' : '✗', q, ':', m, `(attendu : ${a})`); }; dit.n = 0;
if (flag('--mesure')) { for (const n of A) { const m = mesure(L, n); console.log(n.padEnd(18), Object.entries(m).filter(([k]) => k !== 'I' && k !== 'R').map(([k, v]) => `${k} ${typeof v === 'number' ? +v.toFixed(2) : v}`).join(' · ')); } process.exit(0); }
if (flag('--voir')) { // human_base_m.glb, ses animations remplacées par les clips demandés
  const noms = A[0].split(','), j = structuredClone(J), bufs = [BIN.subarray(0, J.buffers[0].byteLength)]; let off = bufs[0].length; const put = (arr, type, mm) => { const pad = (4 - off % 4) % 4; if (pad) { bufs.push(Buffer.alloc(pad)); off += pad; } const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength); bufs.push(b); j.bufferViews.push({ buffer: 0, byteOffset: off, byteLength: b.length }); off += b.length; j.accessors.push({ bufferView: j.bufferViews.length - 1, componentType: 5126, count: arr.length / { SCALAR: 1, VEC3: 3, VEC4: 4 }[type], type, ...(mm || {}) }); return j.accessors.length - 1; };
  j.animations = noms.map((nom) => { const a = { name: nom, channels: [], samplers: [] }; for (const t of PARTS.map((p) => libPart(nom, p, rest)).filter(Boolean).flatMap((c) => c.tracks)) { const [os, k] = t.name.split('.'), q = k === 'quaternion', T = Float32Array.from(t.times), D = Float32Array.from(t.values);
    a.samplers.push({ input: put(T, 'SCALAR', { min: [T[0]], max: [T[T.length - 1]] }), output: put(D, q ? 'VEC4' : 'VEC3'), interpolation: 'LINEAR' }); a.channels.push({ sampler: a.samplers.length - 1, target: { node: j.nodes.findIndex((n) => n.name === os), path: q ? 'rotation' : 'translation' } }); } return a; });
  const tail = (4 - off % 4) % 4; if (tail) { bufs.push(Buffer.alloc(tail)); off += tail; } j.buffers = [{ byteLength: off }]; let s = Buffer.from(JSON.stringify(j)); s = Buffer.concat([s, Buffer.alloc((4 - s.length % 4) % 4, 32)]); const h = Buffer.alloc(20), h2 = Buffer.alloc(8);
  h.write('glTF', 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + s.length + off, 8); h.writeUInt32LE(s.length, 12); h.writeUInt32LE(0x4e4f534a, 16); h2.writeUInt32LE(off, 0); h2.writeUInt32LE(0x004e4942, 4); fs.writeFileSync(A[1], Buffer.concat([h, s, h2, ...bufs])); console.log('écrit', A[1], noms.length, 'animation(s)'); process.exit(0);
}
function courbe(K, t, c) { // la même courbe que anim_lib.sampler : Hermite, pente nulle aux extrêmes et aux deux bouts
  let i = 0; while (i < K.length - 2 && K[i + 1][0] <= t) i++; const m = (n) => { if (n < 1 || n > K.length - 2) return 0; const a = (K[n][1][c] - K[n - 1][1][c]) / (K[n][0] - K[n - 1][0]), b = (K[n + 1][1][c] - K[n][1][c]) / (K[n + 1][0] - K[n][0]), l = 3 * Math.min(Math.abs(a), Math.abs(b)); return a * b > 0 ? Math.max(-l, Math.min(l, (a + b) / 2)) : 0; };
  const a = K[i], b = K[i + 1], h = b[0] - a[0] || 1, u = Math.max(0, Math.min(1, (t - a[0]) / h)), u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * a[1][c] + (u3 - 2 * u2 + u) * h * m(i) + (3 * u2 - 2 * u3) * b[1][c] + (u3 - u2) * h * m(i + 1);
}
const num = (v) => { const s = (Math.round(v * 100) / 100).toString().replace(/^(-?)0\./, '$1.'); return s === '-0' ? '0' : s; };
function reduis(C, tol, loop) { // une pose par image -> le moins de clés possible : on ajoute la clé là où l'écart est le pire
  let K = [C[0], C[C.length - 1]]; const d = C[C.length - 1][0], ferme = () => (loop && K.length > 2 ? [[K[K.length - 2][0] - d, K[K.length - 2][1]], ...K, [K[1][0] + d, K[1][1]]] : K);
  for (;;) { let pire = 1, w = null; const E = ferme(); for (const [t, v] of C) for (let c = 0; c < 6; c++) { const e = Math.abs(courbe(E, t, c) - v[c]) / (c < 3 ? tol : 0.008); if (e > pire && !K.some((k) => k[0] === t)) { pire = e; w = [t, v]; } } if (!w) return loop ? K.slice(0, -1) : K; K.push(w); K.sort((x, y) => x[0] - y[0]); }
}
function angles(q, sg, prec) { const E = new THREE.Euler().setFromQuaternion(q, 'XZY'); return [E.x, E.y * sg, E.z * sg].map((x, i) => x - Math.round((x - (prec ? prec[i] : 0)) / (2 * Math.PI)) * 2 * Math.PI); }
const ecris = (T) => [...T].sort((x, y) => x[0] - y[0]).map(([t, s]) => num(t) + '|' + s.join(' ')).join(';\n    ');
const pose = (T, t, x) => (T.get(t) || T.set(t, []).get(t)).push(x), rond = (t) => Math.round(t * 100) / 100;
if (flag('--pieds')) { // cinématique inverse à deux os, genou vers l'avant du pied, semelle à plat
  const nom = A[0], I = libInfo(nom), R = joue(L, nom, 30), T = new Map(), P = G.Hips.parent, loin = [0, 0];
  for (const key of txt(L, nom).split(';')) { const [t, v] = key.split('|'); for (const x of v.trim().split(/\s+/)) if (x && !/^(th|sh|ft)/.test(x)) pose(T, +t, x); }
  for (const [n, sd] of ['L', 'R'].entries()) {
    const [H0, K0, A0] = ['UpperLeg_', 'LowerLeg_', 'Foot_'].map((b) => RW[b + sd]), v1 = K0.clone().sub(H0), v2 = A0.clone().sub(K0), arg = [CG, CD][n], X = new THREE.Vector3(1, 0, 0), C = [[], [], []], q = () => new THREE.Quaternion();
    OS.forEach((b, i) => G[b].quaternion.copy(R[0].q[i])); G.Hips.position.copy(R[0].hp); root.updateMatrixWorld(true); const w0 = G['Foot_' + sd].getWorldPosition(V());
    const pts = arg ? arg.split(';').map((k) => { const [t, v] = k.split(':'), a = v.split(',').map(Number); return [+t, a[0], a[1], (a[2] || 0) * Math.PI / 180]; }) : [[0, w0.x, w0.z, 0]];
    for (const r of R) {
      let i = 0; while (i < pts.length - 1 && pts[i + 1][0] <= r.t) i++; const a = pts[i], b = pts[i + 1] || a, u = b[0] > a[0] ? Math.max(0, Math.min(1, (r.t - a[0]) / (b[0] - a[0]))) : 0, k = u * u * (3 - 2 * u), va = Math.hypot(b[1] - a[1], b[2] - a[2]), cap = a[3] + (b[3] - a[3]) * k;
      const but = V().set(a[1] + (b[1] - a[1]) * k, A0.y + Math.min(0.09, va * 0.3) * Math.sin(Math.PI * k), a[2] + (b[2] - a[2]) * k), rh = rest.get('Hips'), Dh = q().copy(rh.inv).invert().multiply(r.q[0]).multiply(rh.post.clone().invert()), hj = P.localToWorld(r.hp.clone()).add(H0.clone().sub(RW.Hips).applyQuaternion(Dh));
      const dir = but.clone().sub(hj), max = v1.length() + v2.length() - 0.004; loin[n] = Math.max(loin[n], dir.length() - max); const lg = Math.min(max, dir.length()); dir.normalize();
      let lo = 0, hi = 2.7; for (let j = 0; j < 26; j++) { const m = (lo + hi) / 2; if (v2.clone().applyAxisAngle(X, m).add(v1).length() > lg) lo = m; else hi = m; } const Es = q().setFromAxisAngle(X, lo), w = v2.clone().applyQuaternion(Es).add(v1).normalize();
      const rep = (z, x) => { const y = x.clone().addScaledVector(z, -x.dot(z)).normalize(); return new THREE.Matrix4().makeBasis(z, y, z.clone().cross(y)); }, av = V().set(Math.sin(cap), 0, Math.cos(cap)).addScaledVector(V().set(0, 0, 1).applyQuaternion(Dh).setY(0), 0.5).normalize();
      const Dt = q().setFromRotationMatrix(rep(dir, av.clone().cross(dir)).multiply(rep(w, X).transpose())), Et = Dh.clone().invert().multiply(Dt), Ef = Dt.clone().multiply(Es).invert().multiply(q().setFromAxisAngle(V().set(0, 1, 0), cap));
      [Et, Es, Ef].forEach((e, m) => { const p = C[m][C[m].length - 1]; C[m].push([rond(r.t), [...angles(e, n ? -1 : 1, p && p[1]), 0, 0, 0]]); });
    }
    C.forEach((c, m) => { for (const [t, v] of reduis(c, TOL * 0.6, I.loop)) { const s = v.map(num); while (s.length > 1 && s[s.length - 1] === '0') s.pop(); pose(T, t, ['th', 'sh', 'ft'][m] + sd + ':' + s.join(',')); } });
  }
  if (Math.max(...loin) > 0) console.error(`bassin trop loin des pieds : il manque ${(Math.max(...loin) * 100).toFixed(1)} cm de jambe, baisser le bassin (hp, 5e nombre) ou rapprocher le pied`);
  console.log(`  ${nom}: K(\`${ecris(T)}\`)`); process.exit(0);
}
if (flag('--planche')) { // fil de fer : le même clip, avant et après, vu comme dans le jeu (plongée de 41°, trois quarts)
  const O = REF ? await import(path.join(path.resolve(REF), 'www/src/anim_lib.js')) : null, S = []; let y = 0; const CH = [['Hips', 'Spine', 'Chest', 'Neck', 'Head'], ['Chest', 'UpperArm_L', 'LowerArm_L', 'Hand_L'], ['Chest', 'UpperArm_R', 'LowerArm_R', 'Hand_R'], ['Hips', 'UpperLeg_L', 'LowerLeg_L', 'Foot_L'], ['Hips', 'UpperLeg_R', 'LowerLeg_R', 'Foot_R']], coul = ['#333', '#c33', '#36c', '#c33', '#36c'], a = 0.9, b = 0.715;
  const px = (p, x) => [x + 65 + (p.x * Math.cos(a) + p.z * Math.sin(a)) * 60, y + 125 - (p.y * Math.cos(b) - (p.z * Math.cos(a) - p.x * Math.sin(a)) * Math.sin(b)) * 60].map((v) => v.toFixed(1)).join(',');
  for (const nom of A[0].split(',')) for (const [mot, lib] of [['avant', O], ['après', { ...L }]]) { if (!lib || !lib.LIB[nom]) continue; const R = joue(lib, nom, 60), n = 10; S.push(`<text x="4" y="${y + 14}" font-size="12" font-family="sans-serif">${nom} ${mot}</text>`);
    for (let i = 0; i < n; i++) { const r = R[Math.round(i / (n - 1) * (R.length - 1))], x = i * 130; OS.forEach((o, k) => G[o].quaternion.copy(r.q[k])); G.Hips.position.copy(r.hp); root.updateMatrixWorld(true); const W = (o) => G[o].getWorldPosition(V());
      S.push(`<text x="${x + 50}" y="${y + 158}" font-size="9" font-family="sans-serif" fill="#888">${r.t.toFixed(2)} s</text>`); CH.forEach((c, k) => S.push(`<polyline fill="none" stroke="${coul[k]}" stroke-width="3" stroke-linejoin="round" points="${c.map((o) => px(W(o), x)).join(' ')}"/>`)); r.pied.forEach((p, k) => S.push(`<polyline stroke="${coul[3 + k]}" stroke-width="4" points="${p.map((v) => px(v, x)).join(' ')}"/>`)); const h = W('Head'); S.push(`<circle cx="${px(h.setY(h.y + 0.1), x).split(',')[0]}" cy="${px(h, x).split(',')[1]}" r="8" fill="#333"/>`); } y += 170; }
  fs.writeFileSync(A[1], `<svg xmlns="http://www.w3.org/2000/svg" width="1300" height="${y}"><rect width="100%" height="100%" fill="#fff"/>${S.join('')}</svg>`); console.log('écrit', A[1]); process.exit(0);
}
if (flag('--lire')) {
  const [f, action, nom] = A, [j, bin] = lireGlb(f), N = j.animations || [], a = N.find((x) => x.name === action) || (N.length === 1 ? N[0] : null), S = corps(j), T = new Map();
  const acc = (i) => { const x = j.accessors[i], v = j.bufferViews[x.bufferView], n = { SCALAR: 1, VEC3: 3, VEC4: 4 }[x.type], o = (v.byteOffset || 0) + (x.byteOffset || 0), C = { 5126: [Float32Array, 4, 1], 5122: [Int16Array, 2, 32767] }[x.componentType], B = Buffer.from(bin.subarray(o, o + x.count * n * C[1])); return Float32Array.from(new C[0](B.buffer, B.byteOffset, x.count * n), (y) => y / C[2]); };
  if (!a) { console.error(`${f} : pas d'action « ${action} ». Actions du fichier : ${N.map((x) => x.name).join(', ') || 'aucune'}`); process.exit(1); } if (a.name !== action) console.error(`pas d'action « ${action} » : la seule du fichier est lue, « ${a.name} »`);
  let d = 0; const P = new Map(); for (const c of a.channels) { const s = a.samplers[c.sampler], n = j.nodes[c.target.node].name, q = c.target.path === 'rotation'; if (!OS.includes(n) || (!q && (n !== 'Hips' || c.target.path !== 'translation'))) continue; const t = acc(s.input); d = Math.max(d, t[t.length - 1]); P.set(n + (q ? '.q' : '.p'), new (q ? THREE.QuaternionKeyframeTrack : THREE.VectorKeyframeTrack)('x', t, acc(s.output)).createInterpolant()); }
  const nf = Math.round(d * 30), q = new THREE.Quaternion();
  const boucle = flag('--boucle'); for (const os of OS) {
    const r = S.rest.get(os), I = P.get(os + '.q'), Ip = P.get(os + '.p'), sg = /_R$/.test(os) ? -1 : 1, C = []; if (!I && !Ip) continue;
    for (let f = 0; f <= nf; f++) { const t = Math.min(d, f / 30), v = [0, 0, 0, 0, 0, 0]; if (I) { q.fromArray(I.evaluate(t)).normalize().premultiply(r.inv.clone().invert()).multiply(r.post.clone().invert()); angles(q, sg, f ? C[f - 1][1] : null).forEach((x, i) => { v[i] = x; }); } if (Ip) { const p = Ip.evaluate(t); v[3] = (p[0] - r.pos.x) / S.rest.k; v[4] = (p[1] - r.pos.y) / S.rest.k; v[5] = (p[2] - r.pos.z) / S.rest.k; } C.push([rond(t), v]); }
    if (C.every(([, v]) => v.every((x) => Math.abs(x) < 0.012))) continue; const code = CODE[os.replace(/_[LR]$/, '')] + (/_[LR]$/.test(os) ? os.slice(-1) : '');
    for (const [t, v] of reduis(C, TOL, boucle)) { const s = v.map(num); while (s.length > 1 && s[s.length - 1] === '0') s.pop(); pose(T, t, code + ':' + s.join(',')); }
  }
  console.log(`  ${nom}: { d: ${+d.toFixed(2)}, k: K(\`${ecris(T)}\`) },`); process.exit(0);
}
// --- contrôle
if (!REF) { console.log('donner --ref : la copie intacte du dépôt'); process.exit(1); }
const O = await import(path.join(path.resolve(REF), 'www/src/anim_lib.js')), noms = Object.keys(O.LIB), pb = { noms: [], reglages: [], fin: [], instant: [], epaule: [], pas: [], sol: [], coup: [] }, neufs = Object.keys(LIB).filter((n) => !O.LIB[n] && !(J.animations || []).some((x) => x.name === n));
const change = noms.filter((n) => LIB[n] && txt(L, n) !== txt(O, n));
for (const n of noms) {
  if (!LIB[n]) { pb.noms.push(n); continue; } const a = { ...LIB[n], k: 0 }, b = { ...O.LIB[n], k: 0 }; if (JSON.stringify(a) !== JSON.stringify(b)) pb.reglages.push(n); if (!change.includes(n)) continue;
  const I = libInfo(n), H = O.libInfo(n); if (Object.keys(H.parts).sort().join() !== Object.keys(I.parts).sort().join()) pb.reglages.push(n + ' (morceaux)'); if (O.libInfo.legs(n) < 0.42 && libInfo.legs(n) >= 0.42) pb.reglages.push(n + ' (se jouait en marchant : jambes sous 0.42)');
  const x = joue(L, n), y = joue(O, n), ec = (r, s) => Math.max(...r.q.map((q, i) => q.angleTo(s.q[i]))), z = x.length - 1; if (!H.loop && ec(x[z], y[z]) > 0.12) pb.fin.push(`${n} ${(ec(x[z], y[z]) * 57.3).toFixed(0)}°`);
  for (const [t, e] of H.ev) { const f = Math.min(z, Math.round(t / H.d * z)); if (bas(y[f]) < -0.05) continue; /* main le montrait enterré : rien à garder */ const m = Math.max(...[0, 1].map((i) => x[f].main[i].distanceTo(y[f].main[i]))); const g = Math.max(...[0, 1].map((i) => x[f].paume[i].angleTo(y[f].paume[i]))) * 57.3; if (m > 0.08 || g > 25) pb.instant.push(`${n} à ${t} (${e}) ${(m * 100).toFixed(0)} cm ${g.toFixed(0)}°`); }
  if (I.parts.lo) { // les pieds collés au sol, le bassin relevé : deux pertes qu'aucune mesure d'un clip seul ne voit
    [0, 1].forEach((i) => { const p = pas(y, i), q = pas(x, i); if (p[0] > 0.03 && p[1] > 0.12 && q[1] < p[1] * 0.4) pb.pas.push(`${n} pied ${i ? 'droit' : 'gauche'} ${(p[1] * 100).toFixed(0)} > ${(q[1] * 100).toFixed(0)} cm`); });
    const bx = x.map(bas), by = y.map(bas), vol = bx.filter((v, i) => v > Math.max(0, by[Math.min(i, by.length - 1)]) + 0.04).length / 60, creux = Math.min(0, ...by) - Math.min(...bx); if (vol > 0.15) pb.sol.push(`${n} ${vol.toFixed(2)} s en l'air`); if (creux > 0.05) pb.sol.push(`${n} ${(creux * 100).toFixed(0)} cm dans le sol`);
    const vx = coup(x), vy = coup(y); if (vx > 26 && vx > vy * 1.3) pb.coup.push(`${n} ${vy.toFixed(0)} > ${vx.toFixed(0)} rad/s`); // un pas qui part d'un coup : le genou claque
  }
  const ua = (s) => Math.min(0, ...[...String(s).matchAll(/\bua[LR]?:(-?[\d.]+)/g)].map((v) => +v[1])); if (ua(txt(L, n)) < Math.min(-2.36, ua(txt(O, n)))) pb.epaule.push(n);
}
function coup(R) { let m = 0; for (let f = 2; f < R.length; f++) for (const i of [11, 12, 13, 14, 15, 16]) m = Math.max(m, R[f].q[i].angleTo(R[f - 2].q[i]) * 30); return m; } // cuisses, genoux et chevilles : tour le plus vif en 1/30 s
const liste = (l) => `${l.length} ${l.slice(0, 24).join(', ')}`;
dit(!pb.noms.length, 'contrat, clips disparus', liste(pb.noms), 'aucun'); dit(!neufs.length, 'contrat, clips ajoutés', liste(neufs), 'aucun'); dit(!pb.reglages.length, 'contrat, réglages (d, loop, hold, ev, stride, mir, morceaux)', liste(pb.reglages), 'ceux de main');
dit(!pb.fin.length, 'contrat, dernière pose des gestes et passages', liste(pb.fin), 'à 7° près'); dit(!pb.instant.length, 'contrat, mains à l\'instant de chaque événement', liste(pb.instant), 'à 8 cm et 25° près'); dit(!pb.epaule.length, 'contrat, épaule levée', liste(pb.epaule), 'ua au moins -2.36');
dit(!pb.pas.length, 'contrat, pas et fentes', liste(pb.pas), 'un pied qui avançait avance encore'); dit(!pb.sol.length, 'contrat, corps contre le sol', liste(pb.sol), '0,15 s en l\'air et 5 cm dans le sol de plus que main, au plus'); dit(!pb.coup.length, 'contrat, jambe qui claque', liste(pb.coup), '26 rad/s au plus, ou comme main');
const poids = fs.readdirSync(path.join(ROOT, 'www/src')).filter((f) => /^clips_/.test(f)).map((f) => [f, fs.readFileSync(path.join(ROOT, 'www/src', f), 'utf8')]), ko = poids.reduce((s, [, t]) => s + Buffer.byteLength(t), 0) / 1024;
dit(ko <= 420, 'contrat, poids des clips_*.js', `${ko.toFixed(0)} Ko`, '420 Ko au plus'); const longs = poids.filter(([, t]) => t.split('\n').length > 221).map(([f]) => f); dit(!longs.length, 'contrat, modules de plus de 220 lignes', liste(longs), 'aucun');
const MOBILE = /^(run|crouch_walk|crawl|shuffle|step_|circle_|dodge|hop_|back_off|run_stop|stagger|stumble|bob_weave|feint|vault|land_|lunge|spin_|foot_reset|climb|mantle|fall|fly|knock|topple|die|get_up|go_prone|dance)/, vus = A.length ? A : [...change, ...Object.keys(LIB).filter((n) => !O.LIB[n])]; console.log(`--- qualité : ${vus.length} clip(s)`);
for (const n of vus) {
  const m = mesure(L, n), o = O.LIB[n] ? mesure(O, n) : m, f = [], court = m.d < 0.7; if (m.sol < -2.5) f.push(`pied ${(-m.sol).toFixed(0)} cm sous le sol (2,5 au plus)`); if (m.debout && !MOBILE.test(n) && m.glisse > 3) f.push(`pied posé qui glisse de ${m.glisse.toFixed(0)} cm (3 au plus)`);
  if (m.decale !== null && m.decale < (court ? 0.05 : 0.09)) f.push(`os qui partent ensemble (écart des pics ${m.decale.toFixed(2)} s, ${court ? 0.05 : 0.09} au moins)`); if (m.cles < Math.min(5, Math.round(3 + m.d))) f.push(`${m.cles} instants clés`);
  if ((m.I.parts.al || m.I.parts.ar) && m.poignet < 0.12) f.push('poignets raides'); if (m.vmain > Math.max(16, o.vmain * 1.15)) f.push(`main à ${m.vmain.toFixed(0)} m/s`); if (m.d > 1 && m.fige > 0.25) f.push(`figé ${(m.fige * 100).toFixed(0)} % du temps (25 au plus)`);
  dit(!f.length, n, f.join(' ; ') || `${m.cles} clés, sol ${m.sol.toFixed(1)} cm, glisse ${m.glisse.toFixed(0)} cm`, 'tenu, décalé, vivant');
}
console.log(dit.n ? `--- ${dit.n} ✗` : '--- tout est ✓'); process.exit(dit.n ? 1 : 0);
