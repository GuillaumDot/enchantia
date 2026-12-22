#!/usr/bin/env node
// tools/pw/decor.mjs — Planche des modèles du DÉCOR tels que le jeu les charge (asset_manifest.loadAsset : recette, matières), pour
// juger formes et textures, et voir ce qui bloque le pas dessiné sur le modèle (emprise de foot.js : carreaux pleins de la tranche
// où passe un corps). Une case par modèle : nom, taille (l x p x h en m), triangles, poids.
//   node tools/pw/decor.mjs planche.png [--only 'tree_|bush_'] [--cols 8] [--dpr 2] [--cell 220] [--views 35,215,top : plusieurs vues par modèle]
//   node tools/pw/decor.mjs dessus.png --top            vue de dessus : grille de cases de 2 m, emprise en rouge, boîte en jaune
//   node tools/pw/decor.mjs avant.png --root /tmp/base  même planche sur un autre arbre (worktree de main : avant/après)
//   --yaw 35 --pitch 42 (degrés) : angle de la vue 3/4 ; --list : les clés et leurs mesures en texte, sans image.
// Les êtres et ce qu'ils portent (beast_, human_, hm_, wpn_, armor_, prost_, ambient_, corpse_) ne sont pas du décor : absents.
import fs from 'fs';
import path from 'path';
import { launch, serve, shot } from './lib.mjs';
import { ROOT as HERE } from '../lib/repo.mjs';

const argv = process.argv.slice(2), has = (k) => { const i = argv.indexOf(k); if (i < 0) return false; argv.splice(i, 1); return true; };
const opt = (k, d) => { const i = argv.indexOf(k); if (i < 0) return d; const v = argv[i + 1]; argv.splice(i, 2); return v; };
const ONLY = opt('--only', ''), COLS = +opt('--cols', 8), DPR = +opt('--dpr', 1), CELL = +opt('--cell', 220), ROOT = opt('--root'), TOP = has('--top'), LIST = has('--list'), VIEWS = opt('--views', '');
const YAW = +opt('--yaw', 35), PITCH = +opt('--pitch', 42), out = argv[0] || 'decor.png', root = ROOT ? path.resolve(ROOT) : HERE;
const size = (k) => { try { return fs.statSync(path.join(root, 'www', 'models', k + '.glb')).size; } catch { return 0; } };

const g = await launch({ w: 1400, h: 900, dpr: DPR, touch: false });
await serve(g.page, root, (p) => (p === '/__decor.html' ? { body: '<!doctype html><meta charset="utf-8"><body style="margin:0;background:#1c1814;position:relative"><canvas id="c" style="display:block"></canvas></body>' } : null));
await g.page.goto('http://g/__decor.html');
const r = await g.page.evaluate(async ([ONLY, COLS, CELL, TOP0, YAW0, PITCH, LIST, VIEWS]) => {
  const THREE = await import('./vendor/three.module.min.js'), AM = await import('./src/asset_manifest.js'), GM = await import('./src/gfx_materials.js');
  const F = await import('./src/foot.js').catch(() => null), SH = await import('./src/shape.js').catch(() => null);
  const re = ONLY ? new RegExp(ONLY) : null, NOT = /^(beast|human|piece|gear|armor|prosthetic|ambient)$/;
  const keys = Object.keys(AM.ASSET_MANIFEST).filter((k) => !NOT.test(AM.ASSET_MANIFEST[k].cat) && !/^corpse_/.test(k) && (!re || re.test(k))).sort();
  const items = keys.flatMap((k) => (VIEWS && !LIST ? VIEWS.split(',') : [TOP0 ? 'top' : String(YAW0)]).map((v) => [k, v])); // plusieurs vues d'un même modèle côte à côte
  const rows = Math.ceil(items.length / COLS), cw = CELL, ch = Math.round(CELL * 1.12), lab = 30, W = COLS * cw, H = rows * ch;
  const cv = document.getElementById('c'), rd = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true });
  rd.setSize(W, H); rd.setPixelRatio(window.devicePixelRatio); rd.setClearColor(0x1c1814); rd.setScissorTest(true); rd.shadowMap.enabled = false;
  rd.toneMapping = THREE.ACESFilmicToneMapping; rd.toneMappingExposure = 1.5;
  const scene = new THREE.Scene(); scene.add(new THREE.HemisphereLight(0xcfd8e8, 0x6a5a48, 2.4));
  const sun = new THREE.DirectionalLight(0xfff2dc, 3.2); sun.position.set(-3, 6, 4); scene.add(sun);
  const U = GM.GLOBAL_UNIFORMS; if (U.uSunDir) U.uSunDir.value.copy(sun.position).normalize(); if (U.uSunCol) U.uSunCol.value.set(0xfff2dc); if (U.uDetail) U.uDetail.value = 1;
  const info = [], line = (pts, col) => new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts.map((p) => new THREE.Vector3(...p))), new THREE.LineBasicMaterial({ color: col }));
  for (let i = 0; i < items.length; i++) {
    const k = items[i][0], TOP = items[i][1] === 'top', YAW = TOP ? 0 : +items[i][1], a = await AM.loadAsset(k); if (!a) { info.push({ k, miss: 1 }); continue; }
    const proc = !!a.userData.procedural; let tri = 0; a.traverse((o) => { if (o.isMesh) { const ge = o.geometry; tri += (ge.index ? ge.index.count : ge.attributes.position.count) / 3; o.frustumCulled = false; } });
    a.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(a), sz = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
    const grp = new THREE.Group(); grp.add(a);
    const f = F && F.footOf ? F.footOf(k) : null, shp = SH && SH.shapeOf ? SH.shapeOf(k) : null;
    if (TOP) { // grille de cases de 2 m, emprise pleine (rouge), boîte de la tranche (jaune)
      const n = Math.max(1, Math.ceil(Math.max(sz.x, sz.z) / 2 / 2 + 0.5)), L = [];
      for (let q = -n; q <= n; q++) { L.push([q * 2 - 1, 0.01, -n * 2 - 1], [q * 2 - 1, 0.01, n * 2 + 1], [-n * 2 - 1, 0.01, q * 2 - 1], [n * 2 + 1, 0.01, q * 2 - 1]); }
      L.push([n * 2 + 1, 0.01, -n * 2 - 1], [n * 2 + 1, 0.01, n * 2 + 1], [-n * 2 - 1, 0.01, n * 2 + 1], [n * 2 + 1, 0.01, n * 2 + 1]);
      grp.add(line(L, 0x4a443c));
      const top = box.max.y + 0.05, tile = (x0, x1, z0, z1, col, op) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthTest: false })); m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, top, (z0 + z1) / 2); m.renderOrder = 9; grp.add(m); };
      if (shp && SH.shapeTiles) for (const t of SH.shapeTiles(k)) tile(t[0], t[1], t[2], t[3], 0xff3020, 0.5);
      else if (f) { const w = (f.x1 - f.x0) / f.cols, d = (f.z1 - f.z0) / f.rows; for (let j = 0; j < f.rows; j++) for (let q = 0; q < f.cols; q++) if (f.bits[j * f.cols + q]) tile(f.x0 + q * w, f.x0 + (q + 1) * w, f.z0 + j * d, f.z0 + (j + 1) * d, 0xff3020, 0.5); }
      if (f) grp.add(line([[f.x0, top, f.z0], [f.x1, top, f.z0], [f.x1, top, f.z0], [f.x1, top, f.z1], [f.x1, top, f.z1], [f.x0, top, f.z1], [f.x0, top, f.z1], [f.x0, top, f.z0]], 0xffd040));
    } else grp.add(line([[-1, 0.005, -1], [1, 0.005, -1], [1, 0.005, -1], [1, 0.005, 1], [1, 0.005, 1], [-1, 0.005, 1], [-1, 0.005, 1], [-1, 0.005, -1]], 0x5a5248)); // une case de 2 m
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 400), vw = cw, vh = ch - lab;
    const ya = YAW * Math.PI / 180, pi = (TOP ? 89.9 : PITCH) * Math.PI / 180, dir = new THREE.Vector3(Math.sin(ya) * Math.cos(pi), Math.sin(pi), Math.cos(ya) * Math.cos(pi));
    const R = TOP ? Math.max(sz.x, sz.z, 2.2) / 2 * 1.12 : Math.max(sz.y / 2 * Math.cos(pi) + Math.hypot(sz.x, sz.z) / 2 * Math.sin(pi), Math.hypot(sz.x, sz.z) / 2 * (vh / vw), 1.1) * 1.08;
    cam.left = -R * vw / vh; cam.right = R * vw / vh; cam.top = R; cam.bottom = -R; cam.updateProjectionMatrix();
    const tgt = TOP ? new THREE.Vector3(c.x, 0, c.z) : c; cam.position.copy(tgt).addScaledVector(TOP ? new THREE.Vector3(0, 1, 0.0001) : dir, 120); if (TOP) cam.up.set(0, 0, -1); cam.lookAt(tgt);
    const x = (i % COLS) * cw, y = Math.floor(i / COLS) * ch; scene.add(grp);
    if (!LIST) { rd.setViewport(x, H - y - vh, vw, vh); rd.setScissor(x, H - y - vh, vw, vh); rd.render(scene, cam); }
    scene.remove(grp);
    info.push({ k, view: VIEWS ? items[i][1] : '', x, y: y + vh, proc, tri: Math.round(tri), sz: [sz.x, sz.z, sz.y].map((v) => Math.round(v * 100) / 100), min: [box.min.x, box.min.y, box.min.z].map((v) => Math.round(v * 100) / 100), foot: f ? [f.x0, f.x1, f.z0, f.z1, f.top] : null });
  }
  return { W, H, cw, info };
}, [ONLY, COLS, CELL, TOP, YAW, PITCH, LIST, VIEWS]);
for (const q of r.info) q.kb = Math.round(size(q.k) / 102.4) / 10;
if (LIST) { for (const q of r.info) console.log(q.miss ? `${q.k} : introuvable` : `${q.k.padEnd(26)} ${q.sz.join(' x ').padEnd(22)} bas ${String(q.min[1]).padEnd(6)} ${String(q.tri).padStart(5)} tri ${String(q.kb).padStart(6)} Ko${q.proc ? '  REPLI PROCÉDURAL' : ''}`); }
else {
  await g.page.evaluate(([info, cw]) => { for (const q of info) { if (q.miss) continue; const d = document.createElement('div'); d.innerHTML = `<b>${q.k}</b>${q.view ? ' · vue ' + q.view : ''}${q.proc ? ' <span style="color:#f66">repli</span>' : ''}<br>${q.sz.join(' x ')} m · ${q.tri} tri · ${q.kb} Ko`; d.style.cssText = `position:absolute;left:${q.x}px;top:${q.y}px;width:${cw}px;text-align:center;font:11px/13px sans-serif;color:#e8dcc0`; document.body.appendChild(d); } }, [r.info, r.cw]);
  await g.page.setViewportSize({ width: r.W, height: r.H });
  console.log(await shot(g.page, out), r.info.length, 'modèles', r.info.filter((q) => q.proc).map((q) => q.k + ' (repli)').join(' '));
}
if (g.errors.length) console.log('erreurs de la page :\n  ' + [...new Set(g.errors)].slice(0, 12).join('\n  '));
await g.close();
