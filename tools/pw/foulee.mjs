#!/usr/bin/env node
// tools/pw/foulee.mjs — Pellicule d'une foulée, de profil, dans une vraie partie (Chromium) : un être qui marche, trotte ou court pour de
// bon, huit images sur un cycle, la caméra à côté de lui. Une ligne par arbre (--root : comparer avant et après, même lieu, même heure).
//   node tools/pw/foulee.mjs sortie.png --kind 'habitant|héros|sheep|wolf…' [--at 40,52] [--hour 9] [--v 0.6,2.4 (m/s)] [--root a,b]
//   [--n 8] [--dpr 2] [--secs 90 (attente au plus)] [--flee : fait fuir l'être choisi]
// L'horloge de la page avance de 1/60 s par image : le rendu, lent ici, ne hache pas le mouvement.
import fs from 'fs';
import path from 'path';
import { openGame, tp, hour, sleep, openEyes } from './lib.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; }, FILE = argv[0];
const KIND = opt('--kind', 'habitant'), [X, Y] = opt('--at', '40,52').split(',').map(Number), H = +opt('--hour', 9), VR = opt('--v', '0.6,2.4').split(',').map(Number), N = +opt('--n', 8), DPR = +opt('--dpr', 1), SECS = +opt('--secs', 90), ROOTS = (opt('--root') || '').split(',');
if (!FILE || FILE.startsWith('--')) { console.log('node tools/pw/foulee.mjs sortie.png --kind habitant (options : en-tête du fichier)'); process.exit(2); }

const film = async ({ kind, vr, n, flee }) => {
  const T = await import('./vendor/three.module.min.js'), S = await import('./src/state.js'), G = await import('./src/render3d.js'), app = window.__app, ctx = app.ctx, r = ctx.renderer, d0 = r.render.bind(r), re = new RegExp('^(' + kind + ')$'), Q = window.__F = { url: '', note: '', k: 0, id: -1, tries: {} };
  let now = performance.now(); performance.now = () => now; const raf = window.requestAnimationFrame.bind(window); let last = -1; window.requestAnimationFrame = (f) => raf((t) => { if (t !== last) { last = t; now += 1000 / 60; } f(now); });
  if (G.setQualityTier) G.setQualityTier(ctx, 2); if (ctx.perf) ctx.perf.cool = 1e9;
  const cam = new T.PerspectiveCamera(26, r.domElement.width / r.domElement.height, 0.1, 400), rc = new T.Raycaster(), seen = new Map(), W = Math.round(r.domElement.height * 0.86), out = document.createElement('canvas'); out.width = W * n; out.height = r.domElement.height; const g2 = out.getContext('2d');
  const free = (a, b, skip) => { const v = b.clone().sub(a); rc.far = v.length(); rc.near = 0; rc.set(a, v.normalize()); rc.camera = cam; let L = []; try { L = rc.intersectObjects(ctx.scene.children, true); } catch (e) { return true; } return !L.some((h) => { let o = h.object, vis = true; for (; o; o = o.parent) { if (o === skip) return false; if (!o.visible) vis = false; } return vis && h.object.material && !h.object.isSprite; }); };
  const phase = (u) => (u.beast ? u.rig.ph : u.rig.flow.lc.ph) || 0, tall = (m, u) => (u.beast ? (u.rig.info ? u.rig.info.hipH * 1.7 * m.scale.x : 1) : 1.75 * m.scale.x);
  const place = (m, u, side) => { const h = tall(m, u), a = m.rotation.y + side * Math.PI / 2, d = Math.max(1.4, h * (u.beast ? 3.6 : 2.6)); return [new T.Vector3(m.position.x + Math.sin(a) * d, m.position.y + h * 0.62, m.position.z + Math.cos(a) * d), new T.Vector3(m.position.x, m.position.y + h * 0.5, m.position.z)]; };
  const snap = (sc, m, u) => { const [p, c] = place(m, u, Q.side), gc = ctx.camera, sv = [gc.position.clone(), gc.quaternion.clone(), gc.fov], hook = r.render; cam.position.copy(p); cam.lookAt(c); gc.position.copy(p); gc.quaternion.copy(cam.quaternion); gc.fov = cam.fov; gc.updateProjectionMatrix(); gc.updateMatrixWorld(); r.render = d0; r.shadowMap.needsUpdate = true;
    try { if (ctx.post) ctx.post.render(() => d0(sc, gc)); else { r.setRenderTarget(null); d0(sc, gc); } g2.drawImage(r.domElement, (r.domElement.width - W) / 2, 0, W, out.height, Q.k * W, 0, W, out.height); } finally { r.render = hook; gc.position.copy(sv[0]); gc.quaternion.copy(sv[1]); gc.fov = sv[2]; gc.updateProjectionMatrix(); gc.updateMatrixWorld(); } };
  r.render = (sc, c0) => { sc.updateMatrixWorld(); if (c0) c0.updateMatrixWorld(); if (Q.url || ctx.frame === Q.f) return; Q.f = ctx.frame; const s = app.state;
    if (Q.id < 0) { for (let i = 0; i < s.npcCount; i++) { const m = ctx.entityMeshes.get(i + 1), u = m && m.userData; if (!u || !m.visible || u.hide || !u.rig || u.seat || u.lodNear === false) continue; const fam = i === s.playerIdx ? 'héros' : u.beast ? (typeof u.beast === 'string' ? u.beast : u.kind || (s.ext[i] && s.ext[i].kind) || 'bête') : 'habitant'; if (!re.test(fam)) continue;
      const q = seen.get(i) || { ok: 0, x: m.position.x, z: m.position.z, y: m.rotation.y }; seen.set(i, q); const v = Math.hypot(m.position.x - q.x, m.position.z - q.z) * 60, w = Math.abs(Math.atan2(Math.sin(m.rotation.y - q.y), Math.cos(m.rotation.y - q.y))) * 60; q.x = m.position.x; q.z = m.position.z; q.y = m.rotation.y; q.ok = v > vr[0] && v < vr[1] && w < 0.6 ? q.ok + 1 : 0; Q.tries[fam] = Math.max(Q.tries[fam] || 0, v);
      if (flee && !Q.scared && u.beast) { Q.scared = 1; } if (q.ok < 30) continue; for (const sd of [1, -1]) { const [p, c] = place(m, u, sd); if (free(c, p, m)) { Q.id = i; Q.side = sd; Q.p0 = phase(u); Q.acc = 0; Q.k = 0; Q.v = 0; Q.vn = 0; Q.fam = fam; break; } } if (Q.id >= 0) break; } }
    if (Q.id < 0) return; const m = ctx.entityMeshes.get(Q.id + 1), u = m && m.userData; if (!u || !m.visible || !u.rig) { Q.id = -1; return; } const p = phase(u); Q.acc += (p - Q.p0 + 1) % 1; Q.p0 = p; Q.v += u.spd || 0; Q.vn++; Q.still = u.spd < vr[0] * 0.6 ? (Q.still || 0) + 1 : 0; if (Q.still > 6) { Q.id = -1; seen.clear(); return; }
    if (Q.acc >= Q.k / n) { snap(sc, m, u); if (++Q.k >= n) { Q.note = `${Q.fam} #${Q.id} ${(Q.v / Q.vn).toFixed(2)} m/s`; Q.url = out.toDataURL('image/png'); } } };
};
const KEY = (page, on) => page.evaluate((on) => window.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code: 'KeyW' })), on);
const rows = [];
for (const root of ROOTS) {
  const g = await openGame({ w: 844, h: 390, dpr: DPR, root: root || undefined });
  try {
    await tp(g.page, X, Y); await hour(g.page, H - 0.3); await openEyes(g.page); await sleep(4000); await g.page.evaluate(film, { kind: KIND, vr: VR, n: N, flee: argv.includes('--flee') }); if (/héros/.test(KIND)) await KEY(g.page, true);
    const t = Date.now(); let R = {}; while (Date.now() - t < SECS * 1000) { await sleep(700); R = await g.page.evaluate(() => { const Q = window.__F; return { url: Q.url, note: Q.note, k: Q.k, tries: Q.tries }; }); if (R.url) break; }
    if (R.url) { rows.push(R.url); console.log(`${root || 'ici'} : ${R.note}`); } else { console.log(`✗ ${root || 'ici'} : aucune foulée filmée (${R.k || 0} images ; vitesses vues : ${JSON.stringify(R.tries)})`); process.exitCode = 1; }
  } finally { if (g.errors.length) console.log('✗ erreurs de la page : ' + [...new Set(g.errors)].slice(0, 3).join(' | ')); await g.close(); }
}
fs.mkdirSync(path.dirname(path.resolve(FILE)), { recursive: true });
rows.forEach((u, i) => { const f = rows.length > 1 ? FILE.replace(/\.png$/, `_${i + 1}.png`) : FILE; fs.writeFileSync(f, Buffer.from(u.split(',')[1], 'base64')); console.log(f); });
