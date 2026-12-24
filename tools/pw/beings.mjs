#!/usr/bin/env node
// tools/pw/beings.mjs — Planche des êtres : chaque modèle d'être (bêtes, petite faune, corps humains) rendu par la vraie chaîne du jeu
// (asset_manifest.loadAsset : matières, textures ; beast_quad.rigBeastGlb : squelette), de trois quarts et de profil, avec sa taille
// réelle (m), ses triangles, et son emprise au sol (cercle du rayon de collision de body_col, quand le module existe).
//   node tools/pw/beings.mjs planche.png                          toutes les bêtes
//   node tools/pw/beings.mjs planche.png --only 'wolf|fox' --dpr 2    une partie (regex sur le nom du fichier)
//   node tools/pw/beings.mjs avant.png --root /tmp/base               même planche sur un autre arbre (worktree de main : avant/après)
//   --legends : bêtes légendaires, robe ordinaire à gauche, légendaire à droite (gfx_lgd.lgdTint), puis leurs signes au sol
//   --humans : corps humains nus (human_base_*, enfants, nourrisson) ; --top : vue de dessus à la place du profil (emprise)
//   --gait walk|trot|gallop --t 0.3 : pose d'allure (beast_gait) au lieu du repos, ou un geste (graze, drink, sit, sleep, die…) ; --cols 6 ; --bg 20242c
import fs from 'fs';
import path from 'path';
import { launch, serve, shot } from './lib.mjs';
import { ROOT } from '../lib/repo.mjs';
import { LGD_KINDS } from '../../www/src/lgd_data.js';

const argv = process.argv.slice(2), has = (k) => { const i = argv.indexOf(k); if (i < 0) return false; argv.splice(i, 1); return true; };
const opt = (k, d) => { const i = argv.indexOf(k); if (i < 0) return d; const v = argv[i + 1]; argv.splice(i, 2); return v; };
const ONLY = opt('--only', ''), DPR = +opt('--dpr', 1), COLS = +opt('--cols', 6), BASE = opt('--root') || ROOT, HUM = has('--humans'), TOP = has('--top'), LGD = has('--legends'), GAIT = opt('--gait', ''), T = +opt('--t', 0.3), BG = opt('--bg', '20242c');
const out = argv[0] || 'beings.png';
const all = fs.readdirSync(path.join(BASE, 'www/models')).filter((f) => /\.glb$/.test(f)).map((f) => f.slice(0, -4));
let keys = all.filter((k) => (HUM ? /^human_(base_[mf]|child|child_f|infant)$/.test(k) : /^(beast|ambient)_/.test(k)));
if (LGD) keys = [...LGD_KINDS.map((k) => 'beast_' + k).filter((k) => all.includes(k)), ...['paw', 'wallow', 'claw', 'feather', 'bones', 'bed', 'stones', 'kill', 'raid', 'man', 'den'].map((k) => 'sign_' + k)];
if (ONLY) keys = keys.filter((k) => new RegExp(ONLY).test(k));
const cw = 300, ch = 250, rows = Math.ceil(keys.length / COLS);
const g = await launch({ w: COLS * cw, h: rows * ch, dpr: DPR, touch: false });
await serve(g.page, BASE, (p) => (p === '/__beings.html' ? { body: `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#${BG}"><canvas id="c"></canvas></body>` } : null));
await g.page.goto('http://g/__beings.html');
const r = await g.page.evaluate(async ([keys, COLS, cw, ch, TOP, GAIT, T, BG, LGD]) => {
  const THREE = await import('./vendor/three.module.min.js'), AM = await import('./src/asset_manifest.js');
  const GK = await import('./src/gfx_kind.js').catch(() => null), BQ = await import('./src/beast_quad.js').catch(() => null), BC = await import('./src/body_col.js').catch(() => null), BD = await import('./src/body_data.js').catch(() => null);
  const rows = Math.ceil(keys.length / COLS), W = COLS * cw, H = rows * ch, cv = document.getElementById('c');
  const rd = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true }); rd.setSize(W, H); rd.setPixelRatio(window.devicePixelRatio); rd.setClearColor(parseInt(BG, 16)); rd.setScissorTest(true);
  rd.outputColorSpace = THREE.SRGBColorSpace; (await import('/src/gfx_grade.js')).installGrade(rd); rd.toneMappingExposure = 0.9; // étalonnage du jeu
  const scene = new THREE.Scene(); scene.add(new THREE.HemisphereLight(0xfff0d8, 0x4a4038, 2.0)); const sun = new THREE.DirectionalLight(0xffffff, 2.6); sun.position.set(3, 5, 4); scene.add(sun);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshBasicMaterial({ color: 0x2c323c })); ground.rotation.x = -Math.PI / 2;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.97, 1, 48), new THREE.MeshBasicMaterial({ color: 0xffb040 })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.004;
  const GL = LGD ? await import('./src/gfx_lgd.js') : null, GW = LGD ? await import('./src/gfx_wounds.js') : null, LD = LGD ? await import('./src/lgd_data.js') : null;
  const labels = [], errs = [], info = [], box = new THREE.Box3(), v = new THREE.Vector3();
  for (const k of keys) if (!/^sign_/.test(k)) await AM.loadAsset(k).catch(() => null);
  await new Promise((ok) => setTimeout(ok, 1500)); // textures embarquées décodées
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i], kind = key.replace(/^(beast|ambient)_/, ''), a = /^sign_/.test(key) ? new THREE.Group().add(new THREE.Mesh(GL.shapeOf(kind.slice(5)), new THREE.MeshLambertMaterial({ vertexColors: true }))) : await AM.loadAsset(key).catch(() => null);
    if (!a || a.userData.procedural) { errs.push('pas de modèle : ' + key); continue; }
    let root = a, tris = 0, drv = null;
    if (BQ && /^beast_/.test(key) && !/^(chicken|wyrm|eel)$/.test(kind)) { const q = BQ.rigBeastGlb(a, kind); if (q) { root = q.group; drv = q.driver; if (GK) GK.dressKind(root, kind); } else errs.push('non riggé : ' + key); }
    if (drv && GAIT) { const fake = new THREE.Group(), SPD = { idle: 0, walk: 1.1, trot: 3, gallop: 6.5 }; fake.userData = { spd: SPD[GAIT] || 0, kind, entityId: 7 }; // allure (vitesse) ou geste (graze, drink, sit, sleep, die, howl…)
      try { if (SPD[GAIT] === undefined) drv.play(fake, GAIT); for (let n = 0; n < 90; n++) drv.update((1.5 + T) / 90, fake); } catch (e) { errs.push(key + ' allure : ' + e.message); } }
    const holder = new THREE.Group(); holder.add(root); scene.add(holder); holder.updateMatrixWorld(true);
    root.traverse((o) => { if (o.isMesh) { const g = o.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3; } });
    box.makeEmpty(); root.traverse((o) => { if (o.isMesh) { const p = o.geometry.attributes.position; for (let n = 0; n < p.count; n++) { v.fromBufferAttribute(p, n); if (o.isSkinnedMesh) o.applyBoneTransform(n, v); v.applyMatrix4(o.matrixWorld); box.expandByPoint(v); } } });
    const sz = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3()), R = Math.max(sz.x, sz.y, sz.z) * 0.5 + 0.05;
    const data = BD && BD.BODY_DATA && BD.BODY_DATA[kind], rr = data ? data.r : BC && BC.BODY_COL.species && BC.BODY_COL.species[kind];
    ground.scale.setScalar(R * 1.15); ground.position.set(c.x, 0, c.z); scene.add(ground);
    if (rr) { ring.scale.setScalar(rr); ring.position.x = c.x; ring.position.z = data && data.cz ? data.cz : c.z; scene.add(ring); }
    const x = (i % COLS) * cw, y = Math.floor(i / COLS) * ch, hw = cw / 2, vh = ch - 34;
    const view = (ox, dir, up) => {
      const cam = new THREE.OrthographicCamera(-R * 1.12, R * 1.12, R * 1.12 * vh / hw, -R * 1.12 * vh / hw, 0.01, 50); cam.up.copy(up);
      cam.position.copy(c).addScaledVector(dir.normalize(), 8); cam.lookAt(c); rd.setViewport(x + ox, H - y - vh, hw, vh); rd.setScissor(x + ox, H - y - vh, hw, vh); rd.render(scene, cam);
    };
    const Y = new THREE.Vector3(0, 1, 0);
    view(0, new THREE.Vector3(1, 0.55, 1.1), Y);
    if (LGD) { if (LD.LEGENDS[kind]) GW.stepWoundFx.coat(holder, new THREE.Vector4(...LD.LEGENDS[kind].tint)); view(hw, new THREE.Vector3(1, 0.55, 1.1), Y); } else if (TOP) view(hw, new THREE.Vector3(0, 1, 0.0001), new THREE.Vector3(0, 0, 1)); else view(hw, new THREE.Vector3(1, 0.05, 0), Y);
    scene.remove(holder); scene.remove(ground); scene.remove(ring);
    info.push({ key, tris: Math.round(tris), size: [sz.x, sz.y, sz.z].map((n) => +n.toFixed(2)), r: rr || null });
    labels.push({ x, y: y + vh, t: `${key}  ${sz.z.toFixed(2)} × ${sz.x.toFixed(2)} × ${sz.y.toFixed(2)} m  ${Math.round(tris)} tris${rr ? '  r ' + rr.toFixed(2) : ''}` });
  }
  for (const l of labels) { const d = document.createElement('div'); d.textContent = l.t; d.style.cssText = `position:absolute;left:${l.x}px;top:${l.y + 6}px;width:${cw}px;text-align:center;font:11px sans-serif;color:#e8dcc0`; document.body.appendChild(d); }
  return { W, H, n: labels.length, errs, info };
}, [keys, COLS, cw, ch, TOP, GAIT, T, BG, LGD]);
await g.page.setViewportSize({ width: r.W, height: r.H });
console.log(await shot(g.page, out), r.n, 'êtres', r.errs.length ? r.errs : '', g.errors.length ? g.errors : '');
if (has('--json')) console.log(JSON.stringify(r.info));
await g.close();
