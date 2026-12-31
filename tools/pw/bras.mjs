#!/usr/bin/env node
// tools/pw/bras.mjs — Les bras suivent-ils les jambes ? Vraie partie (Chromium), image par image, sur le héros (au pas puis en course, au
// clavier) et sur les habitants qui passent, bras libres seulement (ni charge, ni combat, ni geste). Dans une marche vraie, la main gauche
// est devant quand le pied droit est devant : le signal « main gauche moins main droite » suit « pied droit moins pied gauche » sans retard.
//   node tools/pw/bras.mjs [--at 40,56] [--hour 9] [--secs 24] [--seed 7] [--root arbre] [--json releve.json] [--trace : les signaux du héros]
// Par famille : accord (corrélation sans décalage, +1 = opposé à la jambe comme il faut, 0 = un quart de pas à côté, -1 = l'amble), retard du
// bras en % du cycle (0 attendu), ampleur de chaque main et de chaque pied (cm d'avant en arrière), place moyenne de chaque main (cm devant
// le buste : une main « collée devant » se lit ici), durée du cycle, et la phase du pas (anim_flow lc.ph, 0 à 1) où chaque main et chaque pied
// est le plus en avant : la main gauche doit tomber sur le pied droit, à 0,05 près. Épaules et bassin : l'épaule gauche et la hanche droite
// avancent avec le pied droit (accord +1), de combien de cm. Rien n'est dessiné pendant le relevé. Comparer deux arbres (--root).
import fs from 'fs';
import { openGame, tp, hour, sleep, openEyes } from './lib.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const [AX, AY] = opt('--at', '40,56').split(',').map(Number), SECS = +opt('--secs', 24);

const record = async () => { // dans la page : par être, une ligne par image
  const THREE = await import('./vendor/three.module.min.js'), app = window.__app, ctx = app.ctx, R3 = await import('./src/render3d.js');
  if (R3.setQualityTier) R3.setQualityTier(ctx, 1); app.state.settings.tier = 1; if (ctx.perf) ctx.perf.cool = 1e9;
  const E = window.__br = { on: 0, last: -1, b: {}, err: '' }, N = ['Hand_L', 'Hand_R', 'Foot_L', 'Foot_R', 'Chest', 'Hips', 'UpperArm_L', 'UpperArm_R', 'UpperLeg_L', 'UpperLeg_R'], V = N.map(() => new THREE.Vector3());
  const BUSY = ['hold', 'tote', 'off', 'fight', 'lock', 'vlt', 'push', 'seat', 'lift', 'reach', 'pint'];
  const frame = () => {
    if (!E.on || ctx.frame === E.last) return; E.last = ctx.frame; const s = app.state;
    for (let i = 0; i < s.npcCount; i++) {
      const m = ctx.entityMeshes.get(s.dv.getUint32(i * 64, true)), u = m && m.userData, R = u && u.rig; if (!R || !m.visible || u.beast) continue;
      const K = R.lods && R.lods[R.cur]; if (!K) continue; let q = E.b[i];
      if (!q || q.key !== K) { const B = N.map((n) => K.root.getObjectByName(n)); if (!B.every(Boolean)) continue; q = E.b[i] = { key: K, B, L: [], hero: i === s.playerIdx, x: m.position.x, z: m.position.z, t: ctx.time }; continue; }
      const dt = ctx.time - q.t, p = m.position; if (!(dt > 0.002)) continue; const vx = (p.x - q.x) / dt, vz = (p.z - q.z) / dt, v = Math.hypot(vx, vz); q.x = p.x; q.z = p.z; q.t = ctx.time;
      const F = R.flow, lc = F && F.lc, busy = BUSY.some((k) => u[k]) || !lc || F.dead || (lc.fight || 0) > 0.05 || !!lc.post || ['al', 'ar'].some((k) => (F.A && F.A[k] > 0.05) || (F.S && F.S[k] > 0.05));
      if (dt > 0.1 || v < 0.5 || busy || q.L.length > 20000) { q.L.push(null); continue; }
      const fx = vx / v, fz = vz / v, P = q.B.map((b, k) => b.getWorldPosition(V[k])), d = (a, b) => (a.x - b.x) * fx + (a.z - b.z) * fz, sc = m.scale.y || 1;
      q.L.push([ctx.time, v, d(P[0], P[4]) / sc, d(P[1], P[4]) / sc, d(P[2], P[5]) / sc, d(P[3], P[5]) / sc, Math.atan2(fx, fz), R.phys && u.lodNear !== false ? Math.min(R.phys.w.al, R.phys.w.ar) : 0, lc.ph, d(P[6], P[7]) / 2 / sc, d(P[9], P[8]) / 2 / sc]);
    }
  };
  ctx.renderer.render = (sc, cam) => { sc.updateMatrixWorld(); if (cam) cam.updateMatrixWorld(); try { frame(); } catch (e) { E.err = String(e && e.stack || e).slice(0, 400); } };
};

// --- hors de la page : tronçons de marche droite, puis accord et retard
const mean = (a) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length), amp = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length ? (s[Math.floor(s.length * 0.95)] - s[Math.floor(s.length * 0.05)]) / 2 : 0; };
function runsOf(L) { // tronçons d'au moins 2 s, sans virage, rééchantillonnés à 60 images/s
  const out = []; let cur = [];
  const end = () => { if (cur.length > 1 && cur[cur.length - 1][0] - cur[0][0] >= 2) { const t0 = cur[0][0], n = Math.floor((cur[cur.length - 1][0] - t0) * 60), S = []; let j = 0; for (let k = 0; k < n; k++) { const t = t0 + k / 60; while (cur[j + 1][0] < t) j++; const a = cur[j], b = cur[j + 1], f = (t - a[0]) / (b[0] - a[0]); S.push(a.map((x, c) => x + (b[c] - x) * f)); } out.push(S); } cur = []; };
  for (const r of L) { if (!r) { end(); continue; } const p = cur[cur.length - 1]; if (p && (Math.abs(Math.atan2(Math.sin(r[6] - p[6]), Math.cos(r[6] - p[6]))) / (r[0] - p[0]) > 1.2 || (r[1] > 2.6) !== (cur[0][1] > 2.6))) end(); cur.push(r); }
  end(); return out;
}
function corr(a, b, lag) { let n = 0, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0; for (let i = 0; i < b.length; i++) { const j = i + lag; if (j < 0 || j >= a.length) continue; n++; sa += a[j]; sb += b[i]; saa += a[j] * a[j]; sbb += b[i] * b[i]; sab += a[j] * b[i]; } const va = saa - sa * sa / n, vb = sbb - sb * sb / n; return va > 1e-9 && vb > 1e-9 ? (sab - sa * sb / n) / Math.sqrt(va * vb) : 0; }
function read(S) { // un tronçon : bras A = (main G - main D) / 2, jambes G = (pied D - pied G) / 2
  const A = S.map((r) => (r[2] - r[3]) / 2), G = S.map((r) => (r[5] - r[4]) / 2), g0 = mean(G), up = []; for (let i = 1; i < G.length; i++) if (G[i - 1] < g0 && G[i] >= g0) up.push(i);
  if (up.length < 3) return null; const T = (up[up.length - 1] - up[0]) / (up.length - 1); let best = 0, bc = -2; for (let l = -Math.round(T / 2); l <= Math.round(T / 2); l++) { const c = corr(A, G, l); if (c > bc) { bc = c; best = l; } }
  return { n: S.length / 60, c0: corr(A, G, 0), cS: corr(S.map((r) => r[9]), G, 0), cH: corr(S.map((r) => r[10]), G, 0), aS: amp(S.map((r) => r[9])), aH: amp(S.map((r) => r[10])), lag: best / T, T: T / 60, hL: amp(S.map((r) => r[2])), hR: amp(S.map((r) => r[3])), fL: amp(S.map((r) => r[4])), fR: amp(S.map((r) => r[5])), mL: mean(S.map((r) => r[2])), mR: mean(S.map((r) => r[3])), ph: mean(S.map((r) => r[7])), v: mean(S.map((r) => r[1])), pk: [2, 4, 3, 5].map((c) => { const m0 = mean(S.map((r) => r[c])); let x = 0, y = 0; for (const r of S) { x += (r[c] - m0) * Math.cos(r[8] * 6.2832); y += (r[c] - m0) * Math.sin(r[8] * 6.2832); } return [x, y]; }) };
}
function say(fam) {
  console.log('  famille                         s   m/s  cycle s  accord  retard du bras  main G / D ±cm  pied G / D ±cm  main devant le buste G / D cm  bras physiques  épaules : accord, ±cm  bassin : accord, ±cm   phase du pas où il est le plus en avant : main G / pied G / main D / pied D');
  for (const [k, L] of Object.entries(fam).sort()) { const w = L.reduce((a, r) => a + r.n, 0), m = (f) => L.reduce((a, r) => a + r[f] * r.n, 0) / w, cm = (f) => (m(f) * 100).toFixed(1);
    console.log('  ' + [k.padEnd(29), w.toFixed(0).padStart(4), m('v').toFixed(1).padStart(5), m('T').toFixed(2).padStart(8), m('c0').toFixed(2).padStart(7), ((m('lag') * 100).toFixed(0) + ' % du cycle').padStart(15), (cm('hL') + ' / ' + cm('hR')).padStart(15), (cm('fL') + ' / ' + cm('fR')).padStart(15), (cm('mL') + ' / ' + cm('mR')).padStart(30), ((m('ph') * 100).toFixed(0) + ' %').padStart(15), (m('cS').toFixed(2) + ', ' + cm('aS')).padStart(21), (m('cH').toFixed(2) + ', ' + cm('aH')).padStart(21), '   ' + [0, 1, 2, 3].map((c) => { const x = L.reduce((q, r) => q + r.pk[c][0], 0), y = L.reduce((q, r) => q + r.pk[c][1], 0); return (((Math.atan2(y, x) / 6.2832) % 1 + 1) % 1).toFixed(2); }).join(' / ')].join(' ')); }
}

const g = await openGame({ w: 420, h: 200, dpr: 1, seed: +opt('--seed', 7), root: opt('--root') || undefined });
const keys = async (K, sec) => { await g.page.evaluate((K) => { for (const code of K) window.dispatchEvent(new KeyboardEvent('keydown', { code })); }, K); await sleep(sec * 1000); await g.page.evaluate((K) => { for (const code of K) window.dispatchEvent(new KeyboardEvent('keyup', { code })); }, K); await sleep(700); };
try {
  await g.page.evaluate(record); await tp(g.page, AX, AY); await hour(g.page, +opt('--hour', 9) - 0.3); await openEyes(g.page); await sleep(12000);
  await g.page.evaluate(() => { window.__br.b = {}; window.__br.on = 1; });
  const leg = Math.max(3, SECS / 8); for (let k = 0; k < 2; k++) { await keys(['KeyD'], leg); await keys(['KeyA'], leg); } // au pas, aller et retour
  for (let k = 0; k < 2; k++) { await keys(['KeyD', 'ShiftLeft'], leg); await keys(['KeyA', 'ShiftLeft'], leg); } // en course
  const r = await g.page.evaluate(() => { const E = window.__br; E.on = 0; return { err: E.err, b: Object.values(E.b).map((q) => ({ hero: q.hero, L: q.L })) }; }); if (r.err) console.log('✗ ' + r.err);
  const fam = {}; // bras physiques (phys_rig, de près) ou bras du clip (au loin) : les deux se lisent à part
  for (const q of r.b) for (const S of runsOf(q.L)) { const o = read(S); if (o) (fam[(q.hero ? 'héros' : 'habitants') + (o.v > 2.6 ? ' en course' : ' au pas') + (o.ph > 0.5 ? ', physique' : ', clip')] ||= []).push(o); }
  console.log(`\n${AX},${AY} à ${opt('--hour', 9)} h`); say(fam);
  if (argv.includes('--trace')) { const h = r.b.find((q) => q.hero); fs.writeFileSync('bras_trace.json', JSON.stringify(h ? h.L : [])); }
  if (opt('--json')) fs.writeFileSync(opt('--json'), JSON.stringify(fam));
} finally { if (g.errors.length) { console.log('✗ erreurs de la page :\n  ' + [...new Set(g.errors)].slice(0, 5).join('\n  ')); process.exitCode = 1; } await g.close(); }
