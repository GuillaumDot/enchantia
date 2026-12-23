#!/usr/bin/env node
// tools/pw/vie.mjs — Les corps des habitants autour du héros, mesurés image par image dans une vraie partie (Chromium) : ce qui trahit un
// automate (arrêt sec, demi-tour d'un coup, saut, glissade, dos tourné, debout sur un banc, chaises musicales, clignotement).
//   node tools/pw/vie.mjs --at 44,62 --hour 9 [--secs 40] [--warm 45] [--seed 7] [--root /tmp/base] [--json releve.json] [--raw prefixe] [--qui]
//   --at et --hour prennent plusieurs lieux : --at '44,62;41,57' --hour '9;19' (chaque heure à chaque lieu). --qui : nomme les pires cas
//   (indice, métier, instant, clip). Rien n'est dessiné pendant le relevé (pleine cadence), niveau de détail moyen (tier 1).
// Comparer deux arbres (--root d'un `git worktree add` de origin/main), jamais un chiffre seul : les gens présents changent d'une passe à
// l'autre, un écart de ×2 sur un petit nombre n'est rien. Bon signe : 0 demi-tour, 0 saut à l'assise, 0 debout sur un siège.
import fs from 'fs';
import { openGame, tp, hour, sleep, openEyes } from './lib.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const AT = opt('--at', '44,62;41,57').split(';').map((q) => q.split(',').map(Number)), HOURS = String(opt('--hour', '9')).split(';').map(Number), SECS = +opt('--secs', 40), WARM = +opt('--warm', 45), WHO = argv.includes('--qui');
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), LOW = /^(sit|chair|sleep|lie|bed|kneel|crouch)/;
const med = (L) => { const a = L.slice().sort((x, y) => x - y); return a.length ? a[a.length >> 1] : 0; }, pc = (a, b) => (b ? (100 * a / b).toFixed(1) + ' %' : '0');

// --- dans la page : une ligne par corps et par image [t, x, z, cap, vitesse, assis, clip, case x, case y, visible, pieds posés, activité, à qui il parle, le clip tient les jambes]
const record = async () => {
  const app = window.__app, ctx = app.ctx, S = await import('./src/state.js'), Li = await import('./src/livelihood.js'), NR = await import('./src/npc_routine.js'), D = await import('./src/data_world.js'), R3 = await import('./src/render3d.js');
  if (R3.setQualityTier) R3.setQualityTier(ctx, 1); app.state.settings.tier = 1; if (ctx.perf) ctx.perf.cool = 1e9;
  const ALIVE = D.MATH_CAPS.FLAGS.ALIVE, E = window.__vie = { on: 0, rec: {}, t0: 0, last: -1, err: '' };
  const frame = () => {
    if (!E.on || ctx.frame === E.last) return; E.last = ctx.frame; const s = app.state, h = ctx.entityMeshes.get(S.getNpc(s, s.playerIdx, {}).entityId);
    for (let i = 0; i < s.npcCount; i++) {
      if (i === s.playerIdx) continue; const m = ctx.entityMeshes.get(s.dv.getUint32(i * 64, true)), u = m && m.userData; if (!u || u.beast || !u.faction || !u.rig || !u.rig.flow) continue;
      const n = S.getNpc(s, i, {}); if (!(n.bitFlags & ALIVE) || Math.hypot(m.position.x - h.position.x, m.position.z - h.position.z) > 30) continue;
      const F = u.rig.flow; let top = null; for (const e of F.ents) if (e.w > 0.5 && (!top || e.tier >= top.tier)) top = e;
      const a = NR.npcActivity(s, i), q = E.rec[i] || (E.rec[i] = { trade: Li.tradeOf(s, i, n, s.ext[i] || {}), fr: [] }), legs = !!top && top.D.mask.lo && !top.nolo;
      q.fr.push([ctx.time, m.position.x, m.position.z, m.rotation.y, u.spd || 0, u.seat ? 1 : 0, top ? top.D.name.split('@')[0] : '', n.gridX, n.gridY, m.visible && !u.hide ? 1 : 0, legs || F.lc.m < 0.3 ? 1 : 0, a ? a.act + (a.arrived ? '*' : '') : '', a && a.with >= 0 ? a.with : -1, legs ? 1 : 0]);
    }
  };
  ctx.renderer.render = (sc, cam) => { sc.updateMatrixWorld(); if (cam) cam.updateMatrixWorld(); try { frame(); } catch (e) { E.err = String(e && e.stack || e).slice(0, 300); } };
};

// --- les nombres
function measure(R, dt) {
  const O = { who: {}, stop: [], start: [], turn: [], jump: [], sit: [], slide: 0, still: 0, back: 0, near: 0, turned: 0, talk: 0, up: 0, seated: 0, blink: 0, swap: 0, cross: 0 }, nm = (i) => `#${i} ${R[i].trade || '?'}`, T0 = Math.min(...Object.values(R).map((q) => q.fr[0][0])), W = (v, i, f) => [v, `${nm(i)} à ${(f[0] - T0).toFixed(1)} s (${f[6] || 'marche'})`];
  for (const i in R) {
    const F = R[i].fr; let seg = [F[0]]; const segs = [seg];
    for (let k = 1; k < F.length; k++) {
      const a = F[k - 1], b = F[k], gap = b[0] - a[0], d = Math.hypot(b[1] - a[1], b[2] - a[2]); if (a[9] !== b[9]) O.blink++;
      if (b[5]) { O.seated++; if (b[13] && b[6] && !LOW.test(b[6])) O.up++; }
      if (gap < 0.12 && b[9] && a[9]) { if (d > 0.5) O[b[5] && !a[5] ? 'sit' : 'jump'].push(W(d, i, b)); }
      if (gap > 0.2 || d > 0.2 || a[5] || b[5] || !a[9] || !b[9]) { seg = []; segs.push(seg); } seg.push(b);
    }
    for (const G of segs) if (G.length > 8) paces(G, i, O, W);
  }
  // relevés tous les 0,2 s : glissades jambes à l'arrêt, dos tourné, corps l'un dans l'autre, échanges de cases
  const at = {}; for (const i in R) for (const f of R[i].fr) { const k = Math.round((f[0] - T0) * 5), c = at[k] || (at[k] = {}); if (!c[i]) c[i] = f; }
  const K = Object.keys(at).map(Number).sort((a, b) => a - b); let P = null;
  for (const k of K) {
    const C = at[k], L = Object.entries(C).filter(([, f]) => f[9]);
    for (const [i, f] of L) {
      const p = P && P[i]; if (p && p[10] && f[10] && p[6] === f[6] && !p[5] && !f[5]) { O.still++; if (Math.hypot(f[1] - p[1], f[2] - p[2]) > 0.05) O.slide++; }
      let best = 3, e = 0; for (const [j, g] of L) { if (j === i) continue; const d = Math.hypot(g[1] - f[1], g[2] - f[2]); if (+j > +i && d < 0.45 && !f[5] && !g[5]) O.cross++; if (d < best) { best = d; e = Math.abs(wrap(Math.atan2(g[1] - f[1], g[2] - f[2]) - f[3])); } }
      if (best < 3 && f[4] < 0.15 && !f[5] && !/^sleep/.test(f[6])) { O.near++; if (e > 2.1) O.back++; }
      const w = f[12] >= 0 && /^talk/.test(f[11]) && C[f[12]]; if (w && w[9] && f[4] < 0.15 && w[4] < 0.15 && !f[5]) { O.talk++; if (Math.abs(wrap(Math.atan2(w[1] - f[1], w[2] - f[2]) - f[3])) > 1.05) { O.turned++; O.who[`#${i} ${R[i].trade} dos à #${f[12]} ${R[f[12]].trade}`] = (O.who[`#${i} ${R[i].trade} dos à #${f[12]} ${R[f[12]].trade}`] | 0) + 1; } }
      if (p && (p[7] !== f[7] || p[8] !== f[8])) for (const [j, g] of L) { const q = P[j]; if (+j > +i && q && q[7] === f[7] && q[8] === f[8] && g[7] === p[7] && g[8] === p[8]) O.swap++; }
    }
    P = C;
  }
  return { O, min: dt / 60, n: Object.keys(R).length };
}
function paces(G, i, O, W) { // un tronçon sans trou : vitesse lissée sur 0,2 s ; un arrêt ou un départ ne compte que si le corps reste posé 0,4 s
  const V = G.map((q, k) => { let a = k, b = k; while (a > 0 && q[0] - G[a - 1][0] < 0.101) a--; while (b < G.length - 1 && G[b + 1][0] - q[0] < 0.101) b++; const t = G[b][0] - G[a][0]; return t > 0 ? Math.hypot(G[b][1] - G[a][1], G[b][2] - G[a][2]) / t : 0; });
  const rest = (k, s) => { let j = k; while (G[j] && Math.abs(G[j][0] - G[k][0]) < 0.4) { if (V[j] > 0.3) return false; j += s; } return !!G[j]; };
  let free = -9;
  for (let k = 1; k < G.length; k++) {
    if (V[k - 1] > 1 && V[k] <= 1) { let j = k; while (j < G.length && V[j] > 0.15 && V[j] <= 1) j++; if (j < G.length && V[j] <= 0.15 && rest(j, 1)) O.stop.push(W(G[j][0] - G[k - 1][0], i, G[j])); }
    if (V[k - 1] <= 0.15 && V[k] > 0.15) { let j = k; while (j < G.length && V[j] < 1 && V[j] > 0.15) j++; if (j < G.length && V[j] >= 1 && rest(k - 1, -1)) O.start.push(W(G[j][0] - G[k - 1][0], i, G[j])); }
    if (G[k][0] < free) continue; let top = 0; for (let j = k + 1; j < G.length && G[j][0] - G[k][0] <= 0.3; j++) top = Math.max(top, Math.abs(wrap(G[j][3] - G[k][3]))); if (top > Math.PI / 2) { O.turn.push(W(top * 57.3, i, G[k])); free = G[k][0] + 0.6; }
  }
}
function say(tag, { O, min, n }) {
  const net = (L) => L.filter((q) => q[0] < 0.25).length, t = (L) => med(L.map((q) => q[0])).toFixed(2);
  console.log(`\n${tag} : ${n} habitants à moins de 30 m
  arrêts secs (< 0,25 s)        ${net(O.stop)} sur ${O.stop.length} (médiane ${t(O.stop)} s)
  départs secs (< 0,25 s)       ${net(O.start)} sur ${O.start.length} (médiane ${t(O.start)} s)
  demi-tours (> 90° en 0,3 s)   ${O.turn.length} (${(O.turn.length / min).toFixed(1)} par minute)
  sauts > 0,5 m en une image    ${O.jump.length}, en s'asseyant ${O.sit.length}
  glissades jambes à l'arrêt    ${pc(O.slide, O.still)}
  dos au plus proche (< 3 m)    ${pc(O.back, O.near)}
  ne regarde pas à qui il parle ${pc(O.turned, O.talk)} de ${O.talk} relevés
  debout sur un siège           ${pc(O.up, O.seated)} des images tenues par un siège
  corps l'un dans l'autre       ${O.cross} relevés
  échanges de cases             ${O.swap}
  apparitions, disparitions     ${O.blink}`);
  if (WHO && O.turned) console.log('  tournés ailleurs : ' + Object.entries(O.who).sort((a, b) => b[1] - a[1]).slice(0, 8).map((q) => q[0] + ' (' + q[1] + ')').join(' ; '));
  if (WHO) for (const [k, L] of [['arrêts', O.stop.filter((q) => q[0] < 0.25)], ['départs', O.start.filter((q) => q[0] < 0.25)], ['demi-tours', O.turn], ['sauts', O.jump], ['sauts d\'assise', O.sit]]) if (L.length) console.log(`  ${k} : ` + L.sort((a, b) => (/^s|^d.*r.*s$/.test(k) && k !== 'départs' ? b[0] - a[0] : a[0] - b[0])).slice(0, 6).map((q) => `${q[0].toFixed(2)} ${q[1]}`).join(' ; '));
}

const g = await openGame({ w: 420, h: 200, dpr: 1, seed: +opt('--seed', 7), root: opt('--root') || undefined }), out = {}, clock = () => g.page.evaluate(() => window.__app.ctx.time);
const pass = async (sec) => { const t = await clock(), w = Date.now(); while ((await clock()) - t < sec && Date.now() - w < sec * 8000) await sleep(500); };
try {
  await g.page.evaluate(record);
  for (const [x, y] of AT) for (const h of HOURS) {
    await tp(g.page, x, y); await hour(g.page, h - WARM / 60); await openEyes(g.page); await pass(WARM);
    await g.page.evaluate(() => { const E = window.__vie; E.rec = {}; E.t0 = window.__app.ctx.time; E.on = 1; }); await pass(SECS);
    const r = await g.page.evaluate(() => { const E = window.__vie; E.on = 0; return { rec: E.rec, dt: window.__app.ctx.time - E.t0, err: E.err }; }); if (r.err) console.log('✗ ' + r.err);
    const k = `${x},${y} à ${h} h`; if (opt('--raw')) fs.writeFileSync(opt('--raw') + `_${x}_${y}_${h}.json`, JSON.stringify(r.rec)); if (!Object.keys(r.rec).length) { console.log(`\n${k} : personne`); continue; } const M = measure(r.rec, r.dt); say(k, M); out[k] = M.O;
  }
  if (opt('--json')) fs.writeFileSync(opt('--json'), JSON.stringify(out));
} finally { if (g.errors.length) { console.log('✗ erreurs de la page :\n  ' + [...new Set(g.errors)].slice(0, 5).join('\n  ')); process.exitCode = 1; } await g.close(); }
