#!/usr/bin/env node
// tools/pw/clip.mjs — Ce qui se traverse sur un humain riggé habillé et chargé (cape, robe, tablier, tabard, sacs, bretelles, armes
// portées, outils en main), en mouvement : pose chaque tenue dans plusieurs instants de clips (repos, marche, course, travail), avec
// la cape balancée comme en jeu (human_anim.capeSway) et le corps rentré sous l'étoffe (uTk de gfx_cloth), puis compte les arêtes
// d'une pièce qui percent les triangles d'une autre (test segment/triangle, grille de 4 cm) LÀ OÙ ÇA SE VOIT : le point de croisement
// doit se voir du dehors (layer_cut.seenAt : un rayon sur 25 s'échappe, depuis la hauteur des yeux ou d'au-dessus). Ce qui se croise
// sous une étoffe fermée ou dans l'épaisseur d'une manche ne compte pas, ni un membre qui sort par le bout d'une pièce (cou d'un col,
// poignet d'une manche, jambe d'une robe : layer_cut.capsOf), ni la couture au bord de ce que gfx_layers ne dessine plus (peau sous
// l'habit fermé : geometry.userData.rim). Rien n'est rendu : tout est mesuré.
//   node tools/pw/clip.mjs                          tenues par défaut, une ligne par paire qui se traverse
//   node tools/pw/clip.mjs --json out.json          résultats bruts (avant/après : --root /tmp/base)
//   node tools/pw/clip.mjs --looks looks.json       [{ "t": "titre", "over": "robe", "cloak": 1, "tool": "staff", "carry": { "bag": 2 }, … }]
//   node tools/pw/clip.mjs --only 'robe' --min 3     filtre sur le titre ; n'affiche que les paires d'au moins 3 arêtes
//   --pose 'idle|walk' instants choisis (bind = pose de liaison) ; --where où (hauteur, devant/dos, côté) ; --all compte aussi les
//   traversées cachées et les sorties par les bouts (toutes les arêtes qui percent, visibles ou non) ; --seams compte aussi les
//   coutures (bord de ce qu'un habit fermé couvre) : à passer pour comparer avec un arbre d'avant layer_cut.js (--root)
// carry = spécification de carry.carryOf (bag 1-4, roll, quiv, wk/w/at, sh/shAt, belt, long, top) montée par gfx_carry (layout).
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { launch, serve } from './lib.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); if (i < 0) return d; const v = argv[i + 1]; argv.splice(i, 2); return v; };
const ALL = argv.includes('--all') ? (argv.splice(argv.indexOf('--all'), 1), 1) : 0, SEAMS = argv.includes('--seams') ? (argv.splice(argv.indexOf('--seams'), 1), 1) : 0, WHERE = argv.includes('--where') ? (argv.splice(argv.indexOf('--where'), 1), 1) : 0, ROOT = opt('--root'), LOOKS = opt('--looks'), JSONOUT = opt('--json'), ONLY = opt('--only', ''), MIN = +opt('--min', 1), POSE = opt('--pose', '');
const SW = { wk: 'sword_iron', w: 'sword', at: 'hip', sheath: 1 }, BOW = { wk: 'bow_wood', w: 'bow', at: 'bowback', quiv: 1 }, GS = { wk: 'greatsword_iron', w: 'greatsword', at: 'back', two: 1 };
const DEF = [
  { t: 'robe + cape', over: 'robe', cloak: 0x3a3430 }, { t: 'robe + bâton', over: 'robe', tool: 'staff' }, { t: 'robe femme + cape + lanterne', sex: 1, over: 'robe', cloak: 0x3a3430, tool: 'lantern' },
  { t: 'gros, robe + cape', fat: 240, over: 'robe', cloak: 0x3a3430 }, { t: 'tablier + houe', over: 'apron', tool: 'hoe' }, { t: 'tablier + marteau', over: 'apron', tool: 'hammer', bare: 1 },
  { t: 'gros, tablier + houe', fat: 240, over: 'apron', tool: 'hoe' }, { t: 'tabard mailles + cape', armor: 2, over: 'tabard', cloak: 0x5a2020 }, { t: 'tabard plates + cape', armor: 3, over: 'tabard', cloak: 0x5a2020 },
  { t: 'tunique + cape + sac', over: 'tunic', cloak: 0x3a4a30, carry: { bag: 2 } }, { t: 'gilet + cape + ballot', over: 'vest', cloak: 0x3a4a30, carry: { bag: 3, roll: 1 } },
  { t: 'tablier + hotte', over: 'apron', carry: { bag: 4 } }, { t: 'robe + besace', over: 'robe', carry: { bag: 1 } }, { t: 'cape + arc + carquois', over: 'vest', armor: 1, cloak: 0x3a4a30, carry: BOW },
  { t: 'cape fourrure + carquois', over: 'vest', armor: 1, cloak: 0x4a3a2c, fur: 1, carry: BOW }, { t: 'espadon au dos + cape', armor: 2, over: 'tabard', cloak: 0x3a3430, carry: GS },
  { t: 'bouclier au dos + cape', armor: 1, cloak: 0x3a3430, carry: { sh: 'shield_wood', shAt: 'back' } }, { t: 'haillons + baluchon + bâton', over: 'rags', tool: 'stick', carry: { roll: 1 } },
  { t: 'épée à la hanche + robe', over: 'robe', carry: SW }, { t: 'épée à la hanche + tunique + cape', over: 'tunic', cloak: 0x3a3430, carry: SW }, { t: 'gilet + lanterne + cape', over: 'vest', tool: 'lantern', cloak: 0x3a3430 },
  { t: 'gros, tunique + sac', fat: 240, over: 'tunic', carry: { bag: 2 } }, { t: 'tabard + sac', armor: 2, over: 'tabard', carry: { bag: 2 } }, { t: 'robe + sac', over: 'robe', carry: { bag: 2 } }
];
const POSES = [['bind', 0, 0], ['idle', 0.3, 0.05], ['walk', 0.1, 0.32], ['walk', 0.6, 0.32], ['walk', 0.35, 0.55], ['work_homemaker', 0.4, 0.05], ['talk', 0.5, 0.05], ['sit_ground', 0.5, 0.35]]; // walk@0.35 cape à 0.55 : la course (même clip, plus vite)
const POSED = POSES.filter((p) => (POSE ? new RegExp(POSE).test(p[0] + '@' + p[1]) : p[0] !== 'bind')); // bind (pose de liaison) seulement sur demande
const looks = (LOOKS ? JSON.parse(fs.readFileSync(LOOKS, 'utf8')) : DEF).filter((o) => !ONLY || new RegExp(ONLY).test(o.t));
const g = await launch({ w: 200, h: 200, touch: false });
const CUT = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../../www/src/layer_cut.js'), 'utf8'); // la mesure de CE dépôt, même avec --root
await serve(g.page, ROOT, (p) => (p === '/__clip.html' ? { body: '<!doctype html><meta charset="utf-8"><body></body>' } : p === '/__cut.js' ? { type: 'text/javascript', body: CUT } : null));
await g.page.goto('http://g/__clip.html');
const res = await g.page.evaluate(async ([looks, POSES, WHERE, ALL, SEAMS]) => {
  const THREE = await import('./vendor/three.module.min.js'), H = await import('./src/human_rig.js'), NL = await import('./src/npc_look.js'), W8 = await import('./src/wear.js');
  const GLs = await import('./src/gfx_layers.js').catch(() => null); if (GLs) GLs.fitRig.sync = true; // rangement complet sur place, sans Worker : ce qu'on mesure est l'état final
  const GC = await import('./src/gfx_carry.js'), K = await import('./src/gfx_carry_kit.js'), CUT = await import('/__cut.js');
  const base = (sex) => NL.deriveNpcLook({ entityId: 11 + sex, bitFlags: 512, faction: 1, level: 3, ageLife: 3 }, { cls: 5, town: 0, sex });
  const v = new THREE.Vector3(), nrm = new THREE.Vector3(), CELL = 0.04, out = [];
  const GROUP = (n) => (/Head|Neck/.test(n) ? 1 : /Arm|Hand/.test(n) ? (/_L$/.test(n) ? 2 : 3) : /Leg|Foot/.test(n) ? (/_L$/.test(n) ? 4 : 5) : 0); // comme gfx_layers
  const axis = (root) => { // segments du squelette posé et leur groupe : l'axe du membre, pour reconnaître les bouts des pièces
    const p = {}, S = [], SG = []; for (const n of ['Hips', 'Spine', 'Chest', 'Neck', 'Head', 'UpperArm_L', 'LowerArm_L', 'Hand_L', 'UpperArm_R', 'LowerArm_R', 'Hand_R', 'UpperLeg_L', 'LowerLeg_L', 'Foot_L', 'UpperLeg_R', 'LowerLeg_R', 'Foot_R']) p[n] = root.getObjectByName(n).getWorldPosition(new THREE.Vector3());
    const seg = (g, a, b) => { S.push(a.x, a.y, a.z, b.x, b.y, b.z); SG.push(g); }, ext = (a, b, k) => b.clone().add(b.clone().sub(a).multiplyScalar(k));
    seg(0, ext(p.Spine, p.Hips, 6), p.Hips); seg(0, p.Hips, p.Spine); seg(0, p.Spine, p.Chest); seg(0, p.Chest, p.Neck); seg(1, p.Neck, p.Head); seg(1, p.Head, ext(p.Neck, p.Head, 1.5));
    ['L', 'R'].forEach((s, j) => { const ua = p['UpperArm_' + s], la = p['LowerArm_' + s], h = p['Hand_' + s]; seg(0, p.Chest.clone().lerp(p.Neck, 0.5), ua); seg(2 + j, ua, la); seg(2 + j, la, h); seg(2 + j, h, ext(la, h, 0.35)); seg(4 + j, p.Hips, p['UpperLeg_' + s]); seg(4 + j, p['UpperLeg_' + s], p['LowerLeg_' + s]); seg(4 + j, p['LowerLeg_' + s], p['Foot_' + s]); });
    return { S: new Float32Array(S), SG: new Uint8Array(SG) };
  };
  const PART = (b) => /Head|Neck/.test(b) ? 'tête' : /Hand/.test(b) ? 'main' : /Arm/.test(b) ? 'bras' : /Leg|Foot/.test(b) ? 'jambe' : 'torse';
  const triOf = (meshes, tk, split) => { // triangles en monde : Float32Array 9 par triangle ; split : { partie du corps: [] } par os dominant
    const T = [];
    for (const m of meshes) {
      if (!m.isMesh || !m.visible) continue;
      const gg = m.geometry, P = gg.attributes.position, idx = gg.index, N = gg.attributes.normal, tu = gg.attributes._tuck, zo = gg.attributes._zone, W = new Float32Array(P.count * 3), rim = !SEAMS && gg.userData && gg.userData.rim;
      for (let i = 0; i < P.count; i++) {
        if (m.isSkinnedMesh) {
          THREE.Mesh.prototype.getVertexPosition.call(m, i, v);
          if (tk && tu && tu.getX(i) > 0.5 && N) { const z = zo ? zo.getX(i) : 0, y = P.getY(i), a = z < 0.5 ? tk[0] : z < 1.5 ? 0 : z < 3.5 ? (y > 1.15 ? tk[1] : tk[2]) : y > 0.55 ? tk[3] : tk[4]; nrm.fromBufferAttribute(N, i); v.addScaledVector(nrm, -a); }
          m.applyBoneTransform(i, v);
        } else v.fromBufferAttribute(P, i);
        v.applyMatrix4(m.matrixWorld); W[i * 3] = v.x; W[i * 3 + 1] = v.y; W[i * 3 + 2] = v.z;
      }
      const n = idx ? idx.count : P.count, SI = gg.attributes.skinIndex, SWt = gg.attributes.skinWeight, bn = m.skeleton ? m.skeleton.bones.map((b) => b.name) : [];
      for (let k = 0; k < n; k += 3) {
        let to = T, gr = -1;
        if (SI) { const i = idx ? idx.getX(k) : k; let bw = -1, bb = 0; for (let c = 0; c < 4; c++) { const w = SWt.getComponent(i, c); if (w > bw) { bw = w; bb = SI.getComponent(i, c); } } gr = GROUP(bn[bb] || ''); if (split) { const pn = PART(bn[bb] || ''); to = split[pn] || (split[pn] = []); } }
        let rm = 0; for (let d = 0; d < 3; d++) { const i = idx ? idx.getX(k + d) : k + d; to.push(W[i * 3], W[i * 3 + 1], W[i * 3 + 2]); if (rim && rim[i]) rm = 1; }
        (to.gr || (to.gr = [])).push(gr); (to.rim || (to.rim = [])).push(rm);
      }
    }
    const F = new Float32Array(T); F.gr = T.gr || []; F.rim = T.rim || []; return F;
  };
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
    if (!ALL) for (let t = 0; t < A.length / 9; t++) for (let e = 0; e < 3; e++) { const k = ek(t, e), v = E.has(k) ? E.get(k) : 1; E.set(k, (v & 2) | (A.rim[t] ? 2 : 0) | (v & 1 & (A.cap ? A.cap[t] : 0))); } // 1 : arête de bout (tous ses triangles sont des bouts) ; 2 : arête de couture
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
  let clipNames = null;
  for (const o of looks) {
    const L = { ...base(o.sex | 0), head: 'none', over: 'none', back: 'none', tool: null, cloak: 0, armor: 0, gloves: 0, beard: 'none', hair: { style: 'short', color: 0x4a3020 }, sex: o.sex | 0, ...o };
    W8.wearLook(L); if (o.carry) { L.back = 'none'; L.weapon = null; L.off = null; }
    const root = await H.buildRiggedHuman(L, 0); if (!root) { out.push({ t: o.t, err: 'pas de modèle' }); continue; }
    const clips = root.userData.clips || []; clipNames = clipNames || clips.map((c) => c.name);
    const pm = root.userData.pm, cape = root.userData.cape, groups = { corps: [] };
    root.traverse((m) => { if (m.isMesh && m.geometry.attributes._tuck && m.geometry.attributes._tuck.getX(0) > 0.5) groups.corps.push(m); });
    for (const k in pm) { const l = []; for (const x of pm[k]) if (x.traverse) x.traverse((m) => { if (m.isMesh) l.push(m); }); if (l.length) groups[k.replace(/^hm_/, '')] = l; }
    let hold = 0;
    if (o.carry) {
      const c = { belt: [], long: [], ...o.carry }, pad = GC.carryLook.pad ? GC.carryLook.pad(L) : undefined, O = GC.carryLook.layout(c, 0, L.tool ? (L.tool === 'lantern' ? 'L' : 'R') : '', pad);
      hold = pad && pad.cape && O.chest.length ? 1 : 0; // comme gfx_carry.mount : la cape ne balance pas sous un sac
      const bake = (list, key) => { if (!list.length) return null; const all = []; for (const it of list) K.place(all, it[0], it[1], it[2], it[3], it[4], it[5], it[6], it[7]); return K.kitMesh(K.bakeKit(key, all)); };
      const ch = bake(O.chest, 'clipC' + JSON.stringify(c)), hp = bake(O.hips, 'clipH' + JSON.stringify(c));
      if (ch) { root.getObjectByName('Chest').add(ch); groups['porté dos'] = [ch]; } if (hp) { root.getObjectByName('Hips').add(hp); groups['porté hanches'] = [hp]; }
    }
    const mixer = new THREE.AnimationMixer(root), row = { t: o.t, pairs: {} };
    for (const [cn, ft, capeA] of POSES) {
      const c = clips.find((x) => x.name === cn); if (!c && cn !== 'bind') continue;
      mixer.stopAllAction(); if (c) { const a = mixer.clipAction(c); a.reset().play(); mixer.setTime(ft * c.duration); } else root.traverse((m) => { if (m.isSkinnedMesh && /^Mesh_Torso/.test(m.name)) m.skeleton.pose(); }); // bind : pose de liaison
      const ao = root.userData.armOut; if (ao) for (const [n, sg] of [['UpperArm_L', -1], ['UpperArm_R', 1]]) root.getObjectByName(n).quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), sg * ao)); // gros : bras écartés (human_pose.postPose)
      if (cape) { cape.rotation.x = cape.userData.rest + (hold ? Math.min(capeA, 0.08) : capeA); cape.rotation.z = 0; }
      root.updateMatrixWorld(true);
      const T = {}, G = {}, sp = {};
      for (const k of Object.keys(groups)) { if (k === 'corps') triOf(groups[k], L.tk, sp); else T[k] = triOf(groups[k], null); }
      for (const k in sp) { T['corps:' + k] = new Float32Array(sp[k]); T['corps:' + k].gr = sp[k].gr || []; T['corps:' + k].rim = sp[k].rim || []; }
      const names = Object.keys(T), SEE = ALL ? null : CUT.cutGrid(names.map((k) => T[k])), AX = axis(root); // SEE : tout ce qui est dessiné, pour savoir ce qui se voit
      for (const k of names) { G[k] = gridOf(T[k]); T[k].cap = T[k].gr.some((x) => x >= 0) ? CUT.capsOf(T[k], T[k].gr, AX.S, AX.SG) : null; }
      for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) {
        const A = names[i], B = names[j], AB = A + ' ' + B; if (/hair_|beard_/.test(AB) || (A.startsWith('corps') && B.startsWith('corps'))) continue;
        if (/corps:main/.test(AB) && /tool_|porté main|gloves/.test(AB)) continue; // la main serre le manche : pas une traversée
        const Hh = WHERE ? {} : null, n = cross(T[A], T[B], G[B], Hh, SEE) + cross(T[B], T[A], G[A], Hh, SEE); if (!n) continue;
        const k = A + ' × ' + B, p = row.pairs[k] || (row.pairs[k] = { max: 0, at: '', by: {} }); p.by[cn.slice(0, 4) + ft + (capeA > 0.5 ? 'r' : '')] = n; if (n > p.max) { p.max = n; p.at = cn + '@' + ft; p.h = Hh; }
      }
    }
    out.push(row);
  }
  return { out, clipNames };
}, [looks, POSED, WHERE, ALL, SEAMS]);
let total = 0;
for (const r of res.out) {
  if (r.err) { console.log(r.t + ' : ' + r.err); continue; }
  const ps = Object.entries(r.pairs).filter(([, p]) => p.max >= MIN).sort((a, b) => b[1].max - a[1].max), sum = ps.reduce((a, [, p]) => a + p.max, 0); total += sum;
  console.log(`${r.t} : ${sum}` + (ps.length ? '\n' + ps.map(([k, p]) => `    ${k} ${p.max} (${p.at})` + (WHERE ? ' · ' + Object.entries(p.by).map(([a, b]) => a + ':' + b).join(' ') : '') + (p.h ? '\n      ' + Object.entries(p.h).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([w, c]) => w + ' ' + c).join(' · ') : '')).join('\n') : ''));
}
console.log(`total ${total} arêtes qui traversent · clips : ${(res.clipNames || []).join(' ')}` + (g.errors.length ? '\nerreurs : ' + g.errors.join(' | ') : ''));
if (JSONOUT) fs.writeFileSync(JSONOUT, JSON.stringify(res.out, null, 1));
await g.close();
