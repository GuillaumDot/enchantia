#!/usr/bin/env node
// tools/pw/penche.mjs — Le héros se penche-t-il trop ? Vraie partie (Chromium), image par image : l'angle du buste (du bassin au cou)
// avec la verticale pendant que le héros marche, court, s'arrête net, repart, fait demi-tour et vire au clavier, sur plusieurs lieux
// (plat, pente). Par allure : médiane, 95e centile et pire angle ; puis chaque épisode au-delà du seuil avec son contexte (lieu, vitesse,
// état du corps physique : ressort du buste S[0], élan ph.ax, mesh.rotation.x, geste en cours) pour remonter à la cause.
//   node tools/pw/penche.mjs [--at '40,56;-52,14'] [--hour 9] [--secs 60] [--seuil 30 (degrés)] [--hitch 300 : une image bloquée de
//   300 ms toutes les 3 s, comme un à-coup du téléphone] [--seed 7] [--root arbre : comparer avant et après]
// Rien n'est dessiné pendant le relevé. Au repos le buste fait 2 à 4° ; en course 12 à 16° ; en forte montée jusqu'à 30°.
import { openGame, tp, hour, sleep, openEyes } from './lib.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const AT = opt('--at', '40,56;-52,14').split(';').map((q) => q.split(',').map(Number)), SECS = +opt('--secs', 60), LIM = +opt('--seuil', 30), HITCH = +opt('--hitch', 0);

const record = async (hitch) => { // dans la page : une ligne par image pour le héros
  const THREE = await import('./vendor/three.module.min.js'), app = window.__app, ctx = app.ctx, R3 = await import('./src/render3d.js');
  if (R3.setQualityTier) R3.setQualityTier(ctx, 1); app.state.settings.tier = 1; if (ctx.perf) ctx.perf.cool = 1e9;
  const E = window.__pe = { on: 0, last: -1, L: [], err: '', key: null, B: null, x: 0, z: 0, t: 0, next: 3 }, A = new THREE.Vector3(), C = new THREE.Vector3();
  const frame = () => {
    if (!E.on || ctx.frame === E.last) return; E.last = ctx.frame; const s = app.state;
    const m = ctx.entityMeshes.get(s.dv.getUint32(s.playerIdx * 64, true)), u = m && m.userData, R = u && u.rig, K = R && R.lods && R.lods[R.cur]; if (!K || !m.visible) return;
    if (E.key !== K) { E.key = K; E.B = ['Hips', 'Neck'].map((n) => K.root.getObjectByName(n)); E.x = m.position.x; E.z = m.position.z; E.t = ctx.time; return; }
    if (!E.B[0] || !E.B[1]) return; const dt = ctx.time - E.t, p = m.position; if (!(dt > 0.002)) return;
    const vx = (p.x - E.x) / dt, vz = (p.z - E.z) / dt, v = Math.hypot(vx, vz); E.x = p.x; E.z = p.z; E.t = ctx.time;
    E.B[0].getWorldPosition(A); E.B[1].getWorldPosition(C); C.sub(A); const h = Math.hypot(C.x, C.z), fw = v > 0.4 ? (C.x * vx + C.z * vz) / v : h;
    const ph = R.phys, lc = R.flow && R.flow.lc, deg = (a) => Math.round(a * 573) / 10;
    E.L.push([+ctx.time.toFixed(2), +p.x.toFixed(1), +p.z.toFixed(1), +v.toFixed(2), deg(Math.atan2(h, C.y)), deg(Math.atan2(fw, C.y)), +dt.toFixed(3), ph ? deg(ph.S[0]) : null, ph ? +(ph.ax || 0).toFixed(1) : null,
      deg(m.rotation.x), deg(m.rotation.z), lc ? +(lc.run || 0).toFixed(2) : 0, (R.fu || '-') + '+' + (R.lo || '-') + (u.pint ? '+geste' : '') + (u.jolt ? '+choc' : '') + (u.lodNear === false ? '+loin' : ''),
      ph && lc ? `physique jambes ${ph.w.lo.toFixed(2)} buste ${ph.w.to.toFixed(2)}, soulevé ${(+(u.mv && u.mv.lift) || 0).toFixed(2)}, mv.bl ${(+(u.mv && u.mv.bl) || 0).toFixed(2)}, hauteur ${p.y.toFixed(2)} m, couches du buste A ${(+(R.flow.A && R.flow.A.to) || 0).toFixed(2)} S ${(+(R.flow.S && R.flow.S.to) || 0).toFixed(2)}, clips ${Object.entries(lc.w || {}).filter((e) => e[1] > 0.05).map((e) => e[0] + ' ' + e[1].toFixed(2)).join(' ')}${lc.post ? ', posture ' + lc.post : ''}, gestes ${(R.flow.ents || []).map((e) => e.D.name + ' ' + (+e.w || 0).toFixed(2)).join(' ') || 'aucun'}` : '']);
    if (hitch && ctx.time > E.next) { E.next = ctx.time + 3; const t0 = performance.now(); while (performance.now() - t0 < hitch); }
  };
  ctx.renderer.render = (sc, cam) => { sc.updateMatrixWorld(); if (cam) cam.updateMatrixWorld(); try { frame(); } catch (e) { E.err = String(e && e.stack || e).slice(0, 400); } };
};

const q = (a, f) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * f))] : 0; };
const g = await openGame({ w: 420, h: 200, dpr: 1, seed: +opt('--seed', 7), root: opt('--root') || undefined });
const down = (K) => g.page.evaluate((K) => { for (const code of K) window.dispatchEvent(new KeyboardEvent('keydown', { code })); }, K), up = (K) => g.page.evaluate((K) => { for (const code of K) window.dispatchEvent(new KeyboardEvent('keyup', { code })); }, K);
const keys = async (K, sec, rest = 0.5) => { await down(K); await sleep(sec * 1000); await up(K); await sleep(rest * 1000); };
let bad = 0;
try {
  await g.page.evaluate(record, HITCH);
  for (const [x, y] of AT) {
    await tp(g.page, x, y); await hour(g.page, +opt('--hour', 9) - 0.3); await openEyes(g.page); await sleep(10000);
    await g.page.evaluate(() => { const E = window.__pe; E.L = []; E.key = null; E.on = 1; });
    const t0 = Date.now(), S = 'ShiftLeft', left = () => SECS * 1000 - (Date.now() - t0);
    while (left() > 0) { // marche, course, arrêts nets, demi-tours sans lâcher, virages, les quatre directions
      for (const d of ['KeyD', 'KeyW', 'KeyA', 'KeyS']) { if (left() <= 0) break; await keys([d], 2); await keys([d, S], 2.5, 0.2); await keys([d, S], 0.4, 0.15); await keys([d, S], 0.4, 0.6); }
      if (left() > 0) { await down(['KeyD', S]); await sleep(1500); await up(['KeyD']); await down(['KeyA']); await sleep(1500); await up(['KeyA']); await down(['KeyW']); await sleep(1200); await down(['KeyD']); await sleep(1200); await up(['KeyW', 'KeyD', S]); await sleep(800); }
    }
    const r = await g.page.evaluate(() => { const E = window.__pe; E.on = 0; return { err: E.err, L: E.L }; }); if (r.err) console.log('✗ ' + r.err);
    console.log(`\n${x},${y} : ${r.L.length} images${HITCH ? `, à-coups de ${HITCH} ms` : ''}`);
    for (const [nom, f] of [['arrêt', (l) => l[3] < 0.3], ['pas', (l) => l[3] >= 0.3 && l[3] < 2.6], ['course', (l) => l[3] >= 2.6]]) { const a = r.L.filter(f).map((l) => l[4]); console.log(`  ${nom.padEnd(7)} ${String(a.length).padStart(6)} images   médiane ${q(a, 0.5).toFixed(1)}°   95 % ${q(a, 0.95).toFixed(1)}°   pire ${q(a, 1).toFixed(1)}°`); }
    let ep = null; const eps = []; for (const l of r.L) { if (l[4] > LIM) { if (!ep) eps.push(ep = { t: l[0], top: l }); ep.end = l[0]; if (l[4] > ep.top[4]) ep.top = l; } else ep = null; }
    bad += eps.length; console.log(`  épisodes au-delà de ${LIM}° : ${eps.length}`);
    for (const e of eps.slice(0, 12)) { const l = e.top; console.log(`    t ${e.t} s, ${(e.end - e.t).toFixed(2)} s, pire ${l[4]}° (vers l'avant ${l[5]}°) en ${l[1]},${l[2]} à ${l[3]} m/s, image de ${l[6]} s ; ressort du buste ${l[7]}°, élan ${l[8]} m/s², corps incliné x ${l[9]}° z ${l[10]}°, course ${l[11]}, état ${l[12]}${l[13] ? ' ; ' + l[13] : ''}`); }
  }
} finally { if (g.errors.length) { console.log('✗ erreurs de la page :\n  ' + [...new Set(g.errors)].slice(0, 5).join('\n  ')); process.exitCode = 1; } await g.close(); }
if (bad) process.exitCode = 1;
