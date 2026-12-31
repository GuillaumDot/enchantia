#!/usr/bin/env node
// tools/pw/allure.mjs — Le mouvement des êtres (habitants et bêtes) dans une vraie partie (Chromium), os par os et image par image : ce qui
// fait « jouet » plutôt que vivant. Pied posé qui glisse, pied dans le sol ou en l'air, corps qui avance sans bouger les jambes, corps figé
// comme une statue, os qui saute d'un coup, bête qui pivote sans poser les pattes, départ et arrêt secs, voisins au même geste.
//   node tools/pw/allure.mjs --at '40,52;64,31' --hour '9;12' [--secs 30] [--warm 30] [--seed 7] [--root arbre] [--json releve.json] [--qui]
//   [--kind 'wolf|stag|héros|habitant'] [--trace n° (-1 : le héros) : une ligne par image pour un être, dans trace.json] [--hero : le héros marche, court, vire et
//   s'arrête au clavier pendant le relevé]
// Rien n'est dessiné pendant le relevé (pleine cadence), tier 1. Comparer deux arbres (--root d'un `git worktree add`), jamais un chiffre seul.
import fs from 'fs';
import { openGame, tp, hour, sleep, openEyes } from './lib.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const AT = opt('--at', '40,52').split(';').map((q) => q.split(',').map(Number)), HOURS = String(opt('--hour', '9')).split(';').map(Number), SECS = +opt('--secs', 30), WARM = +opt('--warm', 30), WHO = argv.includes('--qui');

// --- dans la page : cumuls par famille d'êtres (habitants, héros, chaque espèce)
const record = async ({ kinds, trace }) => {
  const THREE = await import('./vendor/three.module.min.js'), app = window.__app, ctx = app.ctx, S = await import('./src/state.js'), L = await import('./src/loco.js'), D = await import('./src/data_world.js'), R3 = await import('./src/render3d.js');
  if (R3.setQualityTier) R3.setQualityTier(ctx, 1); app.state.settings.tier = 1; if (ctx.perf) ctx.perf.cool = 1e9;
  const ALIVE = D.MATH_CAPS.FLAGS.ALIVE, E = window.__al = { on: 0, last: -1, t: -1, fam: {}, b: {}, err: '', trace: [], KN: kinds ? new RegExp('^(' + kinds + ')$') : null }, V = new THREE.Vector3(), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const HB = ['Hips', 'Spine', 'Chest', 'Neck', 'Head', 'UpperArm_L', 'LowerArm_L', 'UpperArm_R', 'LowerArm_R', 'UpperLeg_L', 'LowerLeg_L', 'UpperLeg_R', 'LowerLeg_R', 'Foot_L', 'Foot_R'];
  const blank = () => ({ n: 0, t: 0, mov: 0, slideT: 0, slide: 0, runT: 0, run: 0, sink: 0, hang: 0, footN: 0, glide: [0, 0, 0], movBy: [0, 0, 0], idle: 0, frozen: 0, pop: 0, pops: {}, piv: 0, pivSlide: 0, stop: [], start: [], yawMax: [], same: 0, pairs: 0 });
  const rigOf = (m, u) => { // os suivis et pieds : [os, décalage local du bout]
    const R = u.rig; if (!R) return null;
    if (u.beast) { const P = R.P; if (!P || !P.legs || P.legs.length < 4 || !P.legs[0].knee) return null; const B = [P.root, P.spine, P.head, P.tail, ...P.legs.flatMap((l) => [l.hip, l.knee])].filter(Boolean); return { key: P, B, N: B.map((o) => o.name), F: P.legs.map((l) => l.knee), tip: null }; }
    const K = R.lods && R.lods[R.cur]; if (!K) return null; const B = HB.map((n) => K.root.getObjectByName(n)); if (!B.every(Boolean)) return null; return { key: K, B, N: HB, F: [B[13], B[14]], tip: 0 };
  };
  const tips = (r, R, m) => { if (R.info.paw) { const g = (o) => (R.rest.get(o) || o.position); r.tip = R.P.legs.map((l, i) => { const w = R.info.paw[i], q = [g(R.P.root), g(R.P.spine), g(l.hip), g(l.knee)]; return new THREE.Vector3(w[0] - q.reduce((a, o) => a + o.x, 0), w[1] - q.reduce((a, o) => a + o.y, 0), w[2] - q.reduce((a, o) => a + o.z, 0)); }); return; } // bout de patte au repos, dans le repère du genou (canon) : le point de la patte posé au sol quand rien ne bouge
    const s = m.scale.y || 1; r.tip = R.P.legs.map((l) => { let o = l.knee, y = 0, z = 0; const rs = R.rest; while (o && o !== m) { const p = (rs && rs.get(o)) || o.position; y += p.y * 1; z += p.z; o = o.parent; if (o && o.name === 'GlbBeast') break; } return -y; });
  };
  const frame = () => {
    if (!E.on || ctx.frame === E.last) return; const dt = ctx.time - E.t; E.last = ctx.frame; E.t = ctx.time; if (!(dt > 0.002) || dt > 0.1) { for (const i in E.b) E.b[i].ok = 0; return; }
    const s = app.state, fx = ctx.cam ? ctx.cam.focusX : ctx.focus.x, fz = ctx.cam ? ctx.cam.focusZ : ctx.focus.z, near = [];
    for (let i = 0; i < s.npcCount; i++) {
      const m = ctx.entityMeshes.get(s.dv.getUint32(i * 64, true)), u = m && m.userData; if (!u || !m.visible || !u.rig) { if (E.b[i]) E.b[i].ok = 0; continue; }
      const n = S.getNpc(s, i, {}); if (!(n.bitFlags & ALIVE)) continue; const fam = u.beast ? u.kind : i === s.playerIdx ? 'héros' : 'habitant'; if (E.KN && !E.KN.test(fam)) continue;
      const q = E.b[i] || (E.b[i] = { ok: 0 }); if (!q.r || q.r.key !== (u.beast ? u.rig.P : u.rig.lods[u.rig.cur])) { q.r = rigOf(m, u); q.ok = 0; if (q.r && u.beast) tips(q.r, u.rig, m); } const r = q.r; if (!r) continue;
      const A = E.fam[fam] || (E.fam[fam] = blank()), d = Math.hypot(m.position.x - fx, m.position.z - fz), band = d < 15 ? 0 : d < 22 ? 1 : 2, p = m.position;
      if (!q.ok) { q.ok = 1; q.Q = r.B.map((b) => b.quaternion.clone()); q.w = r.B.map(() => new THREE.Vector3()); q.x = p.x; q.z = p.z; q.y = m.rotation.y; q.f = r.F.map(() => [NaN, 0, 0]); q.st = 0; q.id = 0; q.v = 0; q.k2 = 0; q.vh = []; continue; }
      const v = Math.hypot(p.x - q.x, p.z - q.z) / dt, yr = wrap(m.rotation.y - q.y) / dt; if (v > 12) { q.ok = 0; continue; } q.x = p.x; q.z = p.z; q.y = m.rotation.y; q.v += (v - q.v) * Math.min(1, dt * 12); A.t += dt; A.n++; if (band === 0) A.t0 = (A.t0 || 0) + dt;
      let mx = 0, pop = 0, who = ''; const qd = new THREE.Quaternion(), w = new THREE.Vector3();
      for (let k = 0; k < r.B.length; k++) { // vitesse de rotation de chaque os, et son saut par rapport à l'image d'avant
        qd.copy(q.Q[k]).invert().multiply(r.B[k].quaternion); if (qd.w < 0) { qd.x *= -1; qd.y *= -1; qd.z *= -1; qd.w *= -1; } const a = 2 * Math.acos(Math.min(1, qd.w)), l = Math.hypot(qd.x, qd.y, qd.z) || 1; w.set(qd.x / l * a / dt, qd.y / l * a / dt, qd.z / l * a / dt);
        mx = Math.max(mx, w.length()); const j = w.distanceTo(q.w[k]) * dt; if (j > 0.14 && j > pop) { pop = j; who = r.N[k]; } q.w[k].copy(w); q.Q[k].copy(r.B[k].quaternion);
      }
      if (q.ok++ > 2 && pop && band === 0 && q.t0 !== E.last - 1) { A.pop++; const act = u.beast ? u.rig.act + (u.mood ? '/' + u.mood : '') : (u.rig.fu || '-') + '+' + (u.rig.lo || '-'); const kk = who.replace(/[_\d].*/, '') + ' ' + act; A.pops[kk] = (A.pops[kk] || 0) + 1; } if (pop) q.t0 = E.last;
      const moving = q.v > 0.35 && !u.seat; if (moving) { A.mov += dt; A.movBy[band] += dt; q.gl = mx < 0.03 ? (q.gl || 0) + dt : 0; if (q.gl > 0.11) A.glide[band] += dt; }
      if (!moving && !u.seat && band === 0) { A.idle += dt; q.id = mx < 0.02 ? q.id + dt : 0; if (q.id > 1) A.frozen += dt; }
      if (band === 0) { // pieds : glissade du pied d'appui, enfoncement, pattes en l'air
        const up = u.lift || u.off || u.seat || (u.beast && (u.rig.lie > 0.05 || u.rig.dead > 0.05 || u.rig.sit > 0.05)) || (u.mv && (u.mv.lift > 0.05 || u.mv.bl > 0.2)); let low = 9; const hs = [];
        if (!up) { for (let k = 0; k < r.F.length; k++) {
          const f = q.f[k], D = !u.beast && r.key.phys && r.key.phys.D, g0 = m.rotation.y; // semelle d'un homme : talon, plante, pointe ; le plus bas des trois compte
          if (D) { const P = f[7] || (f[7] = [[-0.08, 0], [0.145, 0], [0.172, 0]].map(([z]) => ({ l: new THREE.Vector3(0, -D.ank, z * D.leg / 0.84).applyQuaternion(D.qf[k].clone().invert()).multiplyScalar(1 / D.sc), x: NaN, z: 0 }))); let b = null; for (const o of P) { V.copy(o.l); r.F[k].localToWorld(V); o.h = V.y - L.groundSmooth(ctx.hmap, V.x, V.z); o.v = Number.isFinite(o.x) ? Math.hypot(V.x - o.x, V.z - o.z) / dt : 0; o.a = Number.isFinite(o.x) ? ((V.x - o.x) * Math.sin(g0) + (V.z - o.z) * Math.cos(g0)) / dt : 0; o.x = V.x; o.z = V.z; if (!b || o.h < b.h) b = o; } f[0] = 1; f[4] = b.v; f[5] = b.h; f[6] = b.a; hs.push(b.h); low = Math.min(low, b.h); continue; }
          if (u.beast) { if (r.tip[k].isVector3) V.copy(r.tip[k]); else V.set(0, r.tip[k], 0); } else V.set(0, 0, 0); r.F[k].localToWorld(V); const g = L.groundSmooth(ctx.hmap, V.x, V.z), h = V.y - g; if (!u.beast) f[3] = Math.min(f[3] ?? 9, h + 1e-9), f[3] += dt * 0.02;
          const base = u.beast ? 0 : f[3], hh = h - base; hs.push(hh); low = Math.min(low, hh); const vf = Number.isFinite(f[0]) ? Math.hypot(V.x - f[0], V.z - f[1]) / dt : 0; f[6] = Number.isFinite(f[0]) ? ((V.x - f[0]) * Math.sin(m.rotation.y) + (V.z - f[1]) * Math.cos(m.rotation.y)) / dt : 0; f[0] = V.x; f[1] = V.z; f[4] = vf; f[5] = hh;
        }
        const nb = Math.min(...r.F.map((_, k) => q.f[k][5])); for (let k = 0; k < r.F.length; k++) { const f = q.f[k]; if ((u.beast || f[7]) && f[5] < -0.03) A.sink += dt / r.F.length; }
        if (low > 0.04) A.hang += dt; A.footN += dt; let sv = 9; for (const f of q.f) if (f[5] < nb + 0.03) sv = Math.min(sv, f[4]); // au moins un pied posé doit tenir
        const cr = !u.beast && !!u.sepS && Math.hypot(u.sepS.vx, u.sepS.vz) > 0.05; if ((moving || cr) && sv < 9 && low < 0.03) { const R = q.v > 2.6, ks = u.beast ? u.rig.act : (((u.rig.phys && u.rig.phys.w.lo) || 0) > 0.9 ? 'physique ' : 'clip ') + (u.rig.fu || '-') + '+' + (u.rig.lo || '-') + (u.mood ? '/' + u.mood : '') + (u.beast ? '' : ['hold', 'tote', 'off', 'fight', 'lock', 'vlt', 'push', 'spot'].filter((k) => u[k]).map((k) => ' [' + k + ']').join('') + (((u.mv && u.mv.bl) || 0) > 0.2 ? ' [bosse]' : '') + (u.rig.flow && u.rig.flow.lc.post ? ' [posture]' : '') + (cr ? (moving ? ' [croise]' : ' [poussé]') : '')), Z = A.sl || (A.sl = {}), z = Z[ks] || (Z[ks] = [0, 0]); z[0] += Math.min(sv, q.v * 1.5) * dt; z[1] += q.v * dt; if (moving) { A[R ? 'run' : 'slide'] += Math.min(sv, q.v * 1.5) * dt; A[R ? 'runT' : 'slideT'] += q.v * dt; } } if (!moving && Math.abs(yr) > 0.5) { A.piv += dt; let sm = 0, c = 0; for (const f of q.f) if (f[5] < nb + 0.02) { sm += f[4]; c++; } if (c && sm / c > 0.12) A.pivSlide += dt; } } else for (const f of q.f) { f[0] = NaN; if (f[7]) for (const o of f[7]) o.x = NaN; }
      }
      if (Math.abs(yr) > 0.3) { const o = A.yawMax; if (o.length < 4000) o.push(Math.abs(yr)); }
      q.vh.push([ctx.time, q.v]); if (q.vh.length > 90) q.vh.shift(); // départs et arrêts : temps entre 0,15 et 1 m/s
      if (q.v < 0.15) { if (q.k2 === 2) A.stop.push(ctx.time - q.t1); q.k2 = 0; q.tr = ctx.time; } else if (q.v > 1) { if (q.k2 === 0 && q.tr) A.start.push(ctx.time - q.tr); q.k2 = 2; q.t1 = ctx.time; }
      if (trace === i || (trace === -1 && i === s.playerIdx)) E.trace.push([ctx.time, p.x, p.z, m.rotation.y, q.v, u.beast ? u.rig.act : (u.rig.fu || '-') + '+' + (u.rig.lo || '-'), ...q.f.map((f) => [f[6], f[5]]).flat(), ...r.B.map((b) => b.rotation.x)]);
      if (band === 0 && !moving) near.push({ i, x: p.x, z: p.z, u, fam });
    }
    for (let a = 0; a < near.length; a++) for (let b = a + 1; b < near.length; b++) { const P = near[a], Q = near[b]; if (P.fam !== Q.fam || Math.hypot(P.x - Q.x, P.z - Q.z) > 7) continue; const A = E.fam[P.fam], c = (u) => { if (u.beast) return [u.rig.act, u.rig.actT]; let t = null; for (const e of u.rig.flow.ents) if (e.w > 0.5 && e.tier >= 1 && (!t || e.tier >= t.tier)) t = e; return t ? [t.D.name, t.t] : ['', 0]; }, x = c(P.u), y = c(Q.u); if (!x[0] || x[0] === 'idle') continue; A.pairs += dt; if (x[0] === y[0] && Math.abs(x[1] - y[1]) < 0.12) A.same += dt; }
  };
  ctx.renderer.render = (sc, cam) => { sc.updateMatrixWorld(); if (cam) cam.updateMatrixWorld(); try { frame(); } catch (e) { E.err = String(e && e.stack || e).slice(0, 400); } };
};

const pc = (a, b) => (b > 0.05 ? (100 * a / b).toFixed(1) + ' %' : '–'), med = (L) => { const a = L.slice().sort((x, y) => x - y); return a.length ? a[a.length >> 1] : 0; }, p95 = (L) => { const a = L.slice().sort((x, y) => x - y); return a.length ? a[Math.floor(a.length * 0.95)] : 0; };
function say(tag, fam) {
  console.log(`\n${tag}\n  famille     êtres·s  pied qui glisse (pas / course)  dans le sol  en l'air  avance figé (<15 / 15-22 / >22 m)   figé debout  os qui sautent/min  pivote en glissant  départ / arrêt (méd. s)  virage max°/s  même geste`);
  for (const [k, A] of Object.entries(fam).sort((a, b) => b[1].t - a[1].t)) {
    console.log('  ' + [k.padEnd(10), A.t.toFixed(0).padStart(7), (pc(A.slide, A.slideT) + ' / ' + pc(A.run, A.runT)).padStart(24), pc(A.sink, A.footN).padStart(16), pc(A.hang, A.footN).padStart(9), ('    ' + A.glide.map((g, i) => pc(g, A.movBy[i])).join(' / ')).padEnd(38), pc(A.frozen, A.idle).padStart(9), (A.pop / Math.max(0.01, (A.t0 || 0) / 60)).toFixed(1).padStart(12), pc(A.pivSlide, A.piv).padStart(20), `${med(A.start).toFixed(2)} (${A.start.length}) / ${med(A.stop).toFixed(2)} (${A.stop.length})`.padStart(24), (p95(A.yawMax) * 57.3).toFixed(0).padStart(10), pc(A.same, A.pairs).padStart(12)].join(' '));
    if (WHO && A.sl) console.log('      glisse : ' + Object.entries(A.sl).sort((a, b) => b[1][0] - a[1][0]).slice(0, +opt("--top", 6)).map(([n, z]) => `${n} ${z[0].toFixed(1)}/${z[1].toFixed(1)} m`).join(' ; '));
    if (WHO) { const L = Object.entries(A.pops).sort((a, b) => b[1] - a[1]).slice(0, 7); if (L.length) console.log('      sauts : ' + L.map((q) => q.join(' ×')).join(' ; ')); }
  }
}

const KEYS = [[['KeyW'], 3], [[], 1.6], [['KeyS'], 2.5], [['KeyA'], 2], [['KeyD'], 2], [[], 1.6], [['KeyW', 'KeyD'], 2.5], [['KeyS', 'KeyA'], 2.5], [[], 1.6]]; // le tour du héros : marche, arrêts, demi-tours, virages
const drive = async (page, sec) => { const t = Date.now(); while (Date.now() - t < sec * 1000) for (const [K, d] of KEYS) { await page.evaluate((K) => { for (const code of K) window.dispatchEvent(new KeyboardEvent('keydown', { code })); }, K); await sleep(d * 1000); await page.evaluate((K) => { for (const code of K) window.dispatchEvent(new KeyboardEvent('keyup', { code })); }, K); if (Date.now() - t > sec * 1000) break; } };
const g = await openGame({ w: 420, h: 200, dpr: 1, seed: +opt('--seed', 7), root: opt('--root') || undefined }), out = {}, clock = () => g.page.evaluate(() => window.__app.ctx.time);
const pass = async (sec) => { const t = await clock(), w = Date.now(); while ((await clock()) - t < sec && Date.now() - w < sec * 8000) await sleep(500); };
try {
  await g.page.evaluate(record, { kinds: opt('--kind') || '', trace: opt('--trace') === undefined ? undefined : +opt('--trace') });
  for (const [x, y] of AT) for (const h of HOURS) {
    await tp(g.page, x, y); await hour(g.page, h - WARM / 60); await openEyes(g.page); await pass(WARM);
    await g.page.evaluate(() => { const E = window.__al; E.fam = {}; E.b = {}; E.t = window.__app.ctx.time; E.on = 1; }); if (argv.includes('--hero')) await drive(g.page, SECS); else await pass(SECS);
    const r = await g.page.evaluate(() => { const E = window.__al; E.on = 0; return { fam: E.fam, err: E.err, trace: E.trace }; }); if (r.err) console.log('✗ ' + r.err);
    const k = `${x},${y} à ${h} h`; say(k, r.fam); out[k] = r.fam; if (r.trace.length) fs.writeFileSync('trace.json', JSON.stringify(r.trace));
  }
  if (opt('--json')) fs.writeFileSync(opt('--json'), JSON.stringify(out));
} finally { if (g.errors.length) { console.log('✗ erreurs de la page :\n  ' + [...new Set(g.errors)].slice(0, 5).join('\n  ')); process.exitCode = 1; } await g.close(); }
