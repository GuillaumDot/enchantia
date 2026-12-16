#!/usr/bin/env node
// tools/pw/arms.mjs — Planche 3D des armes et boucliers tels que gfx_arms.armMesh les rend (debout, prise à l'origine), pour juger
// les formes et vérifier la convention (+Y pointe, +Z tranchant ou face). Une case par forme, nom dessous.
//   node tools/pw/arms.mjs planche.png [--only 'halberd|pike'] [--mat iron] [--cols 9] [--dpr 2] [--side]   (--side : vue de profil, X)
import { launch, serve, shot } from './lib.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); if (i < 0) return d; const v = argv[i + 1]; argv.splice(i, typeof d === 'boolean' ? 1 : 2); return typeof d === 'boolean' ? true : v; };
const ONLY = opt('--only', ''), MAT = opt('--mat', 'iron'), COLS = +opt('--cols', 9), DPR = +opt('--dpr', 1), SIDE = opt('--side', false), out = argv[0] || 'armes.png';
const g = await launch({ w: 1400, h: 900, dpr: DPR, touch: false });
await serve(g.page, undefined, (p) => (p === '/__arms.html' ? { body: '<!doctype html><meta charset="utf-8"><body style="margin:0;background:#1c1612"><canvas id="c"></canvas></body>' } : null));
await g.page.goto('http://g/__arms.html');
const r = await g.page.evaluate(async ([ONLY, MAT, COLS, SIDE]) => {
  const THREE = await import('./vendor/three.module.min.js'), A = await import('./src/gfx_arms.js'), G = await import('./src/data_gear.js'), V = await import('./src/inventory.js');
  const by = {}, re = ONLY ? new RegExp(ONLY) : null;
  for (const M of [G.WEAPON_MATRIX, G.ARMOR_MATRIX]) for (const k in M) { const b = M[k].form || M[k].base; if (b === 'fists' || (M === G.ARMOR_MATRIX && M[k].base !== 'shield')) continue; if (!by[b] || M[k].mat === MAT) by[b] = k; }
  const keys = Object.values(by).filter((k) => !re || re.test(k)), rows = Math.ceil(keys.length / COLS), cw = 150, ch = 260;
  const W = COLS * cw, Hh = rows * ch, cv = document.getElementById('c'), rd = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
  rd.setSize(W, Hh); rd.setPixelRatio(window.devicePixelRatio); rd.setClearColor(0x1c1612); rd.setScissorTest(true);
  const scene = new THREE.Scene(); scene.add(new THREE.HemisphereLight(0xfff0d8, 0x3a3028, 2.2)); const sun = new THREE.DirectionalLight(0xffffff, 2.6); sun.position.set(2, 3, 4); scene.add(sun);
  const labels = [];
  keys.forEach((k, i) => {
    const m = A.armMesh(k); if (!m) return; const box = new THREE.Box3().setFromObject(m), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 50), half = Math.max(size.y / 2 * 1.1, size.x * 0.75 * 1.1, size.z * 0.75 * 1.1, 0.2) * 1.05;
    cam.left = -half * cw / ch; cam.right = half * cw / ch; cam.top = half; cam.bottom = -half; cam.updateProjectionMatrix();
    if (SIDE) cam.position.set(c.x + 5, c.y, c.z); else cam.position.set(c.x + 1.2, c.y + 0.6, c.z + 5); cam.lookAt(c);
    const x = (i % COLS) * cw, y = Math.floor(i / COLS) * ch; scene.add(m);
    rd.setViewport(x, Hh - y - ch + 30, cw, ch - 30); rd.setScissor(x, Hh - y - ch + 30, cw, ch - 30); rd.render(scene, cam); scene.remove(m);
    labels.push({ x, y: y + ch - 26, t: V.itemInfo(k).label });
  });
  for (const l of labels) { const d = document.createElement('div'); d.textContent = l.t; d.style.cssText = `position:absolute;left:${l.x}px;top:${l.y}px;width:150px;text-align:center;font:12px sans-serif;color:#e8dcc0`; document.body.appendChild(d); }
  return { W, Hh, n: keys.length };
}, [ONLY, MAT, COLS, SIDE]);
await g.page.setViewportSize({ width: r.W, height: r.Hh });
console.log(await shot(g.page, out), r.n, 'formes', g.errors.length ? g.errors : '');
await g.close();
