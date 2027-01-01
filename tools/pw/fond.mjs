#!/usr/bin/env node
// tools/pw/fond.mjs — Ce qui sort du téléphone quand le héros ne fait rien, lieu par lieu, en vraie partie : niveau du fond (le dehors,
// bus Ambiance), des boucles proches (bus loc : taverne, feu, égout), des bruits du monde (SFX) et de la sortie, en dB RMS ; quelles
// boucles jouent ; combien de bruits de bêtes et de quelles espèces, avec le nombre de ces bêtes à moins de 30 m (0 = bruit fantôme).
//   node tools/pw/fond.mjs [--secs 12] [--only 'taverne|forêt'] [--root /tmp/base] [--json f.json]
// Repère (v24.7) : en plein jour et par beau temps, le fond reste 10 dB au moins sous une voix posée à 3 m (-38 dB environ).
import fs from 'fs';
import { openGame, run, sleep } from './lib.mjs';

const argv = process.argv.slice(2), opt = (k, d = null) => { const i = argv.indexOf(k); return i < 0 ? d : argv[i + 1]; };
const secs = +opt('--secs', 12), only = new RegExp(opt('--only', '.')), root = opt('--root');
const { page, close, errors } = await openGame({ w: 422, h: 195, secure: true, ...(root ? { root } : {}) });
await page.mouse.click(210, 100); await page.evaluate(() => import('./src/audio.js').then((a) => a.unlock()));
await page.evaluate(async () => {
  const A = (await import('./src/audio_v22.js')).wireV22.state.A, code = 'class M extends AudioWorkletProcessor { constructor() { super(); this.e = 0; this.n = 0; this.port.onmessage = () => { this.port.postMessage([this.e, this.n]); this.e = this.n = 0; }; } process(I) { const a = I[0] || []; this.n += 128; for (const ch of a) for (const x of ch) this.e += x * x / a.length; return true; } } registerProcessor(\'fond\', M);';
  await A.ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
  const tap = (n) => { const m = new AudioWorkletNode(A.ctx, 'fond', { numberOfInputs: 1, numberOfOutputs: 0 }); n.connect(m); return () => new Promise((r) => { m.port.onmessage = (e) => r(e.data); m.port.postMessage(0); }); };
  const W = (window.__fond = { A, tap: { amb: tap(A.ambLp), loc: tap(A.loc), sfx: tap(A.sfx), out: tap(A.master) }, loops: new Map(), cries: {}, hold: null });
  const st = AudioBufferSourceNode.prototype.start, name = (b) => { for (const [u, q] of A.buf) if (q === b) return String(u).replace(/^.*\/audio\//, '').replace(/\.mp3$/, ''); return ''; };
  AudioBufferSourceNode.prototype.start = function (...x) { const k = this.buffer ? name(this.buffer) : ''; if (k) { if (this.loop) { W.loops.set(this, k); this.addEventListener('ended', () => W.loops.delete(this)); } else W.cries[k.replace(/_\d+$/, '')] = (W.cries[k.replace(/_\d+$/, '')] || 0) + 1; } return st.apply(this, x); };
});
const spots = await run(page, `Promise.all(['settlement', 'interiors', 'audio_env', 'grid'].map((m) => import('./src/' + m + '.js'))).then(([T, I, E, G]) => {
  const t = T.SETTLEMENTS.filter((q) => q.r > 0)[0], o = {}, far = (x, y) => T.SETTLEMENTS.every((q) => !(q.r > 0) || Math.hypot(q.x - x, q.y - y) > q.r + 20);
  let bf = -1, bp = -1, bm = -1, bw = -1; for (let y = -140; y <= 200; y += 9) for (let x = -140; x <= 160; x += 9) { if (!far(x, y) || (G.getCell(s.grid, x, y) >> 20) & 1) continue; const e = E.envAt(s.grid, x, y, {}), d = (q) => q;
    if (e.trees > bf && !e.water) { bf = e.trees; o.foret = [x, y]; } const p = 200 - e.trees * 20 - e.walls * 20 - e.water * 20 - e.rough * 40; if (p > bp) { bp = p; o.pre = [x, y]; } if (e.water > bw && e.water < 70) { bw = e.water; o.eau = [x, y]; } }
  const room = (ty) => { const r = I.ROOMS.find((q) => q.in && ty.test(q.type) && Math.hypot(q.x - t.x, q.y - t.y) < t.r); return r ? r.in : null; };
  return { bourg: [t.x, t.y], ...o, taverne: room(/tavern/), logis: room(/home|house|cottage|hut|dwelling/) || I.ROOMS.filter((q) => q.in && Math.hypot(q.x - t.x, q.y - t.y) < t.r).map((q) => q.type) }; })`);
console.log(JSON.stringify(spots));
const S = [['bourg, midi', 'bourg', 12, 0], ['bourg, nuit', 'bourg', 1, 0], ['forêt, matin', 'foret', 10, 0], ['forêt, nuit', 'foret', 1, 0], ['pré, midi', 'pre', 12, 0], ['bord de l\'eau', 'eau', 12, 0],
  ['bourg, pluie', 'bourg', 12, 2], ['pré, orage', 'pre', 12, 3], ['logis, beau temps', 'logis', 12, 0], ['logis, pluie', 'logis', 12, 2], ['taverne, soir', 'taverne', 20, 0], ['taverne, 4 h', 'taverne', 4, 0]].filter((q) => only.test(q[0]) && Array.isArray(spots[q[1]]) && typeof spots[q[1]][0] === 'number');
const dB = ([e, n]) => (e > 0 && n ? 10 * Math.log10(e / n) : -120), rows = [];
for (const [label, at, h, w] of S) {
  await page.evaluate(([x, y, h, w]) => import('./src/state.js').then((St) => { const a = window.__app, s = a.state, W = window.__fond; clearInterval(W.hold); St.setNpc(s, s.playerIdx, { gridX: x, gridY: y }); a.ctx.needsResync = true;
    const f = () => { s.minute = h * 60; s.weather = w; St.setNpc(s, s.playerIdx, { hunger: 20, thirst: 20, fatigue: 10, hp: 100 }); }; f(); W.hold = setInterval(f, 100); }), [...spots[at], h, w]);
  const wait = (t) => page.evaluate((t) => new Promise((r) => { const c = window.__fond.A.ctx, t0 = c.currentTime, id = setInterval(() => { if (c.currentTime - t0 >= t) { clearInterval(id); r(1); } }, 100); }), t);
  await sleep(6000); await wait(5); // le lieu, ses boucles et leurs fondus s'installent
  await page.evaluate(async () => { const W = window.__fond; W.cries = {}; for (const k in W.tap) await W.tap[k](); }); await wait(secs);
  const r = await page.evaluate(async () => { const W = window.__fond, o = { loops: [...new Set(W.loops.values())], cries: W.cries }; for (const k in W.tap) o[k] = await W.tap[k](); const a = window.__app, n = {}; for (const m of a.ctx.entityMeshes.values()) { const u = m.userData; if (u.beast && Math.hypot(m.position.x - W.A.lx, m.position.z - W.A.lz) < 30) n[u.kind] = (n[u.kind] || 0) + 1; } o.near = n; o.indoor = !!W.A.indoor; const [I, D, F] = await Promise.all(['interiors', 'doors', 'state'].map((m) => import('./src/' + m + '.js'))), p = F.getNpc(a.state, a.state.playerIdx, {}), q = I.roomAt(p.gridX, p.gridY); o.door = q ? (D.isOpen(a.state, q.id) ? 'dedans, porte ouverte' : 'dedans, porte fermée') : o.indoor ? 'sous un toit' : 'dehors'; return o; });
  rows.push({ label, amb: dB(r.amb), loc: dB(r.loc), sfx: dB(r.sfx), out: dB(r.out), loops: r.loops, cries: r.cries, near: r.near, indoor: r.indoor, door: r.door });
  const q = rows[rows.length - 1]; console.log(`${label.padEnd(18)} fond ${q.amb.toFixed(1).padStart(6)}  proche ${q.loc.toFixed(1).padStart(6)}  bruits ${q.sfx.toFixed(1).padStart(6)}  sortie ${q.out.toFixed(1).padStart(6)}  ${q.door} · boucles : ${q.loops.join(' ') || '—'} · bruits : ${Object.entries(q.cries).map(([k, n]) => k + '×' + n).join(' ') || '—'} · bêtes à 30 m : ${JSON.stringify(q.near)}`);
}
if (opt('--json')) fs.writeFileSync(opt('--json'), JSON.stringify(rows));
if (errors.length) console.error(errors.join('\n')); await close(); process.exit(errors.length ? 1 : 0);
