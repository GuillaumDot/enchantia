#!/usr/bin/env node
// tools/pw/visage.mjs — Planche des visages : chaque expression de face_mood.FACE sur l'homme, la femme et l'enfant, de près, dans la
// vraie chaîne de rendu (human_rig, gfx_cloth, gfx_face, étalonnage du jeu). Pour régler un trait, juger si une émotion se lit, comparer.
//   node tools/pw/visage.mjs planche.png                         toutes les expressions, homme / femme / enfant
//   node tools/pw/visage.mjs planche.png --only 'joy|anger|fear' --who m,f --dpr 2
//   node tools/pw/visage.mjs loin.png --dist 4 --cell 90         de loin (lisible à quelques mètres ?) ; --dist : recul de la caméra (m)
//   --front : de face (sinon trois quarts) · --skin 0xc68a5a · --hair 0x3a2a1a · --blink 1 (paupières closes) · --say 0.6 (bouche qui parle)
//   --gaze -1..1 (regard de côté) · --root <arbre> (avant/après) · --cols 8
import fs from 'fs';
import { launch, serve, shot } from './lib.mjs';

const argv = process.argv.slice(2), has = (k) => { const i = argv.indexOf(k); if (i < 0) return false; argv.splice(i, 1); return true; };
const opt = (k, d) => { const i = argv.indexOf(k); if (i < 0) return d; const v = argv[i + 1]; argv.splice(i, 2); return v; };
const ONLY = opt('--only', ''), WHO = opt('--who', 'm,f,c').split(','), DPR = +opt('--dpr', 1), DIST = +opt('--dist', 0.62), CELL = +opt('--cell', 150), COLS = +opt('--cols', 9), FRONT = has('--front'), ROOT = opt('--root');
const SKIN = opt('--skin'), HAIR = opt('--hair'), BLINK = +opt('--blink', 0), SAY = +opt('--say', 0), GAZE = +opt('--gaze', 0), out = argv[0] || 'visages.png';
const g = await launch({ w: COLS * CELL, h: 400, dpr: DPR, touch: false });
await serve(g.page, ROOT, (p) => (p === '/__face.html' ? { body: '<!doctype html><meta charset="utf-8"><body style="margin:0;background:#2a2622"><canvas id="c"></canvas></body>' } : null));
await g.page.goto('http://g/__face.html');
const r = await g.page.evaluate(async ([ONLY, WHO, COLS, CELL, DIST, FRONT, SKIN, HAIR, BLINK, SAY, GAZE]) => {
  const THREE = await import('./vendor/three.module.min.js'), H = await import('./src/human_rig.js'), NL = await import('./src/npc_look.js');
  const FM = await import('./src/face_mood.js').catch(() => null), GF = await import('./src/gfx_face.js').catch(() => null); // arbre d'avant : visage peint, sans expression
  const keys = FM ? Object.keys(FM.FACE).filter((k) => !ONLY || new RegExp('^(' + ONLY + ')$').test(k)) : ['calm'], cells = [];
  for (const w of WHO) for (const k of keys) cells.push({ w, k });
  const ch = CELL + 16, rows = Math.ceil(cells.length / COLS), W = COLS * CELL, Hh = rows * ch, cv = document.getElementById('c');
  const rd = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true }); rd.setSize(W, Hh); rd.setPixelRatio(window.devicePixelRatio); rd.setClearColor(0x2a2622); rd.setScissorTest(true);
  rd.outputColorSpace = THREE.SRGBColorSpace; (await import('/src/gfx_grade.js')).installGrade(rd); rd.toneMappingExposure = 0.9;
  const scene = new THREE.Scene(); scene.add(new THREE.HemisphereLight(0xfff0d8, 0x3a3028, 2.2)); const sun = new THREE.DirectionalLight(0xffffff, 2.4); sun.position.set(2, 4, 5); scene.add(sun);
  const base = (sex) => NL.deriveNpcLook({ entityId: 11 + sex, bitFlags: 512, faction: 1, level: 3, ageLife: 3 }, { cls: 5, town: 0, sex });
  await H.buildRiggedHuman(base(0), 0); await H.buildRiggedHuman({ ...base(1), sex: 1 }, 0); await new Promise((ok) => setTimeout(ok, 3000)); // visages peints chargés avant la planche
  const labels = [], errs = [], bodies = {};
  for (let q = 0; q < cells.length; q++) {
    const { w, k } = cells[q], sex = w === 'f' ? 1 : 0, kid = w === 'c' || w === 'cf';
    if (!bodies[w]) {
      const L = { ...base(sex), head: 'none', over: 'none', back: 'none', tool: null, cloak: 0, armor: 0, gloves: 0, beard: 'none', sex, hair: { style: sex ? 'long' : 'short', color: HAIR ? +HAIR : sex ? 0x6a3a1c : 0x3a2a1a }, skin: SKIN ? +SKIN : sex ? 0xd9a17c : 0xc68a5a };
      if (kid) { L.age = 1; L.sex = w === 'cf' ? 1 : 0; }
      const root = await H.buildRiggedHuman(L, 0); if (!root) { errs.push('pas de modèle : ' + w); continue; }
      const clips = root.userData.clips || [], c = clips.find((x) => x.name === 'idle'), mixer = new THREE.AnimationMixer(root); if (c) { mixer.clipAction(c).play(); mixer.setTime(0); }
      root.rotation.y = FRONT ? 0 : -0.42; root.updateMatrixWorld(true);
      const hd = root.getObjectByName('Head'), p = new THREE.Vector3(); if (hd) hd.getWorldPosition(p); bodies[w] = { root, y: p.y + (kid ? 0.075 : 0.085) };
    }
    const B = bodies[w], fx = B.root.userData.mats[0].userData.fx;
    if (fx && GF && FM) { const e = FM.FACE[k].slice(); e[2] *= 1 - BLINK; e[4] = Math.max(e[4], SAY); GF.setFx(fx.value, e, GAZE, 0); }
    const cam = new THREE.PerspectiveCamera(26, 1, 0.05, 50); cam.position.set(0, B.y + 0.02 * DIST, DIST); cam.lookAt(0, B.y, 0);
    const x = (q % COLS) * CELL, y = Math.floor(q / COLS) * ch; scene.add(B.root); scene.updateMatrixWorld(true);
    rd.setViewport(x, Hh - y - CELL, CELL, CELL); rd.setScissor(x, Hh - y - CELL, CELL, CELL); rd.render(scene, cam); scene.remove(B.root);
    labels.push({ x, y: y + CELL, t: k + ' · ' + w });
  }
  for (const l of labels) { const d = document.createElement('div'); d.textContent = l.t; d.style.cssText = `position:absolute;left:${l.x}px;top:${l.y}px;width:${CELL}px;text-align:center;font:11px sans-serif;color:#e8dcc0`; document.body.appendChild(d); }
  return { W, Hh, n: labels.length, errs };
}, [ONLY, WHO, COLS, CELL, DIST, FRONT, SKIN, HAIR, BLINK, SAY, GAZE]);
await g.page.setViewportSize({ width: r.W, height: r.Hh });
console.log(await shot(g.page, out), r.n, 'visages', r.errs.length ? r.errs : '', g.errors.length ? g.errors : '');
await g.close();
process.exit(r.errs.length || g.errors.length ? 1 : 0);
