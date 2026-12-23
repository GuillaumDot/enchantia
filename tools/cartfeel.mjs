#!/usr/bin/env node
// tools/cartfeel.mjs — L'attelage à l'écran, mesuré sans navigateur : la simulation roule (une minute = une seconde), le cheval est mené à
// 60 images par seconde comme dans le jeu. Secousses, virages, arrêts entre deux cases, écart à la place simulée, décor frôlé.
//   node tools/cartfeel.mjs [--seed 7] [--mins 240] [--rigs 5] [--root /tmp/base] [--trace n]     --trace n : positions de l'attelage n, 10 par s
import path from 'path';
import { pathToFileURL } from 'url';
import { ROOT } from './lib/repo.mjs';
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const SRC = path.join(path.resolve(opt('--root', ROOT)), 'www', 'src'), seed = +opt('--seed', 7) >>> 0, mins = +opt('--mins', 240), rigs = +opt('--rigs', 5), imp = (m) => import(pathToFileURL(path.join(SRC, m + '.js')).href);
globalThis.ENCHANTIA_SEED = seed;
const [core, state, grid, collide, CV, loco] = await Promise.all(['sim_core', 'state', 'grid', 'collide', 'caravan', 'loco'].map(imp)), DR = await imp('cart_drive').catch(() => null);
const s = state.createWorldState(seed); collide.installCollide(s, grid.getCell); core.populateWorld(s, { name: 'Veilleur' }); core.installSim(s); s.minute = 6.5 * 60;
const V = () => ({ x: 0, y: 0, z: 0, set(a, b, c) { this.x = a; this.y = b; this.z = c; } }), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), hist = new Map(), tr = +opt('--trace', 0);
const T = { n: 0, acc: [], yaw: [], jerk: [], dist: [], stop: 0, clip: 0, roll: 0, snap: 0 };
const mesh = (c) => { const m = { position: V(), rotation: { x: 0, y: Math.atan2(c.x - c.cx, c.y - c.cy), z: 0, order: 'YXZ', set() {} }, userData: { beast: true, rig: true, shaft: null } }; m.position.x = c.x * 2; m.position.z = c.y * 2; return m; };
for (let m = 0; m < mins; m++) {
  state.setNpc(s, s.playerIdx, { hunger: 40, thirst: 40, cold: 0, fatigue: 20, hp: 100 }); for (let i = 0; i < 10; i++) core.simTick(s); s.combat = null; s.events.length = 0;
  for (const c of CV.cartsOf(s).filter((q) => q.st < 2 && q.h >= 0).slice(0, rigs)) {
    let h = hist.get(c.id); if (!h) hist.set(c.id, (h = { m: mesh(c), D: DR && DR.newDrive(c.id, c.x, c.y, Math.atan2(c.x - c.cx, c.y - c.cy)), v: null })); const sim = DR && DR.readRig(s, c), busy = c.st === 0 && !(c.stuck > 0) && !c.bog;
    for (let f = 0; f < 60; f++) {
      const dt = 1 / 60, x0 = h.x, z0 = h.z; let x, z;
      if (DR) { DR.drive(h.D, sim, dt, DR.roomOf(s, h.D)); x = h.D.x; z = h.D.z; } else { loco.stepLocomotion(h.m, c.x * 2, c.y * 2, dt, null); x = h.m.position.x; z = h.m.position.z; }
      if (x0 !== undefined) {
        const vx = (x - x0) / dt, vz = (z - z0) / dt, sp = Math.hypot(vx, vz); if (sp > 14) { T.snap++; h.v = null; h.a = null; h.x = x; h.z = z; continue; }
        if (sp > 0.05) T.roll++; T.n++; if (busy && h.on && sp < 0.25) { T.stop++; if (argv.includes('--worst') && f === 30) console.log(`arrêt : ${m} min n°${c.id} r${c.r}:${c.k}${c.d > 0 ? '>' : '<'} case ${c.x},${c.y} go ${DR && sim.go ? 1 : 0} t ${c.t | 0} by ${c.by ? 1 : 0} pas depuis ${DR ? h.D.t.toFixed(1) : '-'} s, reste ${DR ? (h.D.A[h.D.i0] - h.D.S).toFixed(1) : '-'}`); }
        if (h.v) { const ax = (vx - h.v[0]) / dt, az = (vz - h.v[1]) / dt; if (argv.includes('--worst') && Math.hypot(ax, az) > 6 && (T.w = (T.w | 0) + 1) < 40) console.log(`à-coup ${Math.hypot(ax, az).toFixed(1)} m/s² : ${m} min ${f} n°${c.id} r${c.r}:${c.k} v ${Math.hypot(...h.v).toFixed(2)} -> ${sp.toFixed(2)} écart ${Math.hypot(x - c.x * 2, z - c.y * 2).toFixed(1)}`); T.acc.push(Math.hypot(ax, az)); if (h.a) T.jerk.push(Math.hypot(ax - h.a[0], az - h.a[1]) / dt); h.a = [ax, az]; if (sp > 0.3 && Math.hypot(...h.v) > 0.3) T.yaw.push(Math.abs(wrap(Math.atan2(vx, vz) - Math.atan2(h.v[0], h.v[1]))) / dt); }
        h.v = [vx, vz]; T.dist.push(Math.hypot(x - c.x * 2, z - c.y * 2)); if (argv.includes('--worst') && f === 59 && T.dist[T.dist.length - 1] > 5.5) console.log(`loin : ${m} min n°${c.id} ${T.dist[T.dist.length - 1].toFixed(1)} m, r${c.r}:${c.k}${c.d > 0 ? '>' : '<'} case ${c.x},${c.y} pos ${(x / 2).toFixed(1)},${(z / 2).toFixed(1)} v ${sp.toFixed(1)} by ${c.by ? c.by.length / 2 : '-'} stuck ${c.stuck | 0} t ${c.t | 0} go ${DR && sim.go ? 1 : 0}`); if (DR && argv.includes('--worst')) { const d = T.dist[T.dist.length - 1], K = (h.D.step > 3 ? 'trot' : 'pas') + ' T' + Math.round(h.D.T); (T.k ||= {}); const q = (T.k[K] ||= [0, 0, 0]); q[0]++; q[1] += d; if (d > 3.5) q[2]++; } if (collide.solidAt(s, Math.round(x / 2), Math.round(z / 2))) { T.clip++; if (argv.includes('--worst') && f % 10 === 0) console.log(`décor : ${m} min ${f} n°${c.id} r${c.r}:${c.k}${c.d > 0 ? '>' : '<'} case ${c.x},${c.y} caisse ${c.cx},${c.cy} pos ${(x / 2).toFixed(1)},${(z / 2).toFixed(1)} v ${sp.toFixed(1)} by ${c.by ? c.by.length / 2 : 0} st ${c.st}`); }
      }
      h.x = x; h.z = z; if (c.id === tr && f % 6 === 0) console.log(m, f, 'case', c.x * 2, c.y * 2, 'pos', x.toFixed(2), z.toFixed(2), 'v', h.v ? Math.hypot(...h.v).toFixed(2) : '-', DR ? `lacet ${h.D.yaw.toFixed(2)} S ${h.D.S.toFixed(1)} reste ${(h.D.A[h.D.i0] - h.D.S).toFixed(1)} go ${sim.go ? 1 : 0} st ${c.st}` : '');
    }
    h.on = busy;
  }
}
const q = (L, p) => { const S = Float64Array.from(L).sort(); return S.length ? S[Math.min(S.length - 1, (S.length * p) | 0)].toFixed(2) : '-'; };
console.log(`graine ${seed}, ${hist.size} attelages, ${mins} min, ${DR ? 'conducteur' : 'case en case'} : roule ${(100 * T.roll / T.n).toFixed(0)} % · arrêté en roulant ${(100 * T.stop / T.n).toFixed(1)} % · apparitions ${T.snap} · dans le décor ${(100 * T.clip / T.n).toFixed(2)} %`);
for (const [k, l] of [['acc', 'accélération (m/s²)'], ['jerk', 'secousse (m/s³)'], ['yaw', 'virage (rad/s)'], ['dist', 'écart à la case simulée (m)']]) console.log(`  ${l.padEnd(30)} p50 ${q(T[k], 0.5)} · p95 ${q(T[k], 0.95)} · p99 ${q(T[k], 0.99)} · max ${q(T[k], 1)}`);
if (T.k) for (const k of Object.keys(T.k).sort()) console.log(k, 'images', T.k[k][0], 'écart moyen', (T.k[k][1] / T.k[k][0]).toFixed(2), '> 3,5 m', (100 * T.k[k][2] / T.k[k][0]).toFixed(1) + ' %');
