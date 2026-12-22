#!/usr/bin/env node
// tools/pw/scale.mjs — Le héros grimpe pour de vrai sur ce qui l'entoure (Chromium, bouton Action : grip_act), et l'on mesure s'il touche
// ce qu'il grimpe : en montée, distance de son corps à la paroi (m) ; en haut, écart entre ses pieds et la surface sous eux (m, + en l'air,
// - enfoncé) et s'il est pris dans la matière à la hanche. Un exemple par modèle présent dans le rayon (le plus proche, un côté par case).
//   node tools/pw/scale.mjs                                  Brumeval (graine 7), rayon 14 cases
//   node tools/pw/scale.mjs --at 40,52 --at -52,14 --r 20 --only 'tree|wall' [--max 12] [--shots dossier] [--json f.json]
// ✗ : ne monte pas, plus de 0,25 m entre les pieds et l'appui, ou corps à plus de 0,8 m de la paroi en montée.
import fs from 'fs';
import path from 'path';
import { openGame, tp, sleep, shot, openEyes, hour } from './lib.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; }, all = (k) => argv.flatMap((a, i) => (a === k ? [argv[i + 1]] : []));
const places = all('--at').map((q) => q.split(',').map(Number)); if (!places.length) places.push([40, 52]);
const R = +opt('--r', 14), MAX = +opt('--max', 14), ONLY = opt('--only', '.'), SHOTS = opt('--shots'), out = [];
const g = await openGame({ seed: +opt('--seed', 7), root: opt('--root') || undefined }), ev = (fn, a) => g.page.evaluate(fn, a);
const until = async (fn, a, s) => { const t = Date.now(); while (Date.now() - t < s * 1000) { if (await ev(fn, a)) return true; await sleep(120); } return false; };
try {
  await ev(() => { const r = window.__app.ctx.renderer, d = r.render.bind(r); window.__draw = false; r.render = (sc, cam) => { if (window.__draw) d(sc, cam); else if (sc && sc.updateMatrixWorld) { sc.updateMatrixWorld(); if (cam) cam.updateMatrixWorld(); } }; }); // sans dessin (swiftshader : 1 à 3 images/s), les pas d'image vont à plein régime ; on ne dessine que les captures
  const snap = async (f) => { await ev(() => { window.__draw = true; }); await sleep(900); await shot(g.page, f); await ev(() => { window.__draw = false; }); };
  for (const [px, py] of places) {
    await tp(g.page, px, py); await hour(g.page, 12, 600); await sleep(+opt('--wait', 9) * 1000); await openEyes(g.page);
    const L = await ev(async ({ px, py, R, ONLY, MAX }) => {
      const S = await import('./src/climb_site.js'), s = window.__app.state, seen = new Map(), re = new RegExp(ONLY);
      for (let y = py - R; y <= py + R; y++) for (let x = px - R; x <= px + R; x++) for (const [dx, dy] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
        const fx = x + dx, fy = y + dy; if (s.blocked(fx, fy) || (s.cellAt(fx, fy) & 15) === 4) continue; const o = S.siteAt(s, x, y, fx, fy); if (!o || o.sheer || !re.test(o.m + ' ' + o.k)) continue;
        const key = o.m + (o.k === 'wall' || o.k === 'pal' || o.k === 'tower' ? (o.lv ? ' dehors' : ' dedans') : ''), d = Math.hypot(x - px, y - py), q = seen.get(key); if (!q || d < q.d) seen.set(key, { key, d, x, y, fx, fy, k: o.k, top: o.top, stand: o.stand, hold: o.hold, open: !s.blocked(x, y) });
      }
      return [...seen.values()].sort((a, b) => a.d - b.d).slice(0, MAX);
    }, { px, py, R, ONLY, MAX });
    for (const q of L) {
      await ev(async (q) => { // au pied, frais et adroit : seul le geste est jugé
        const app = window.__app, s = app.state, St = await import('./src/state.js'), D = await import('./src/disciplines.js'), h = s.playerIdx, C = await import('./src/climb.js'); if (C.aloft(s, h)) C.letGo(s, h);
        const n = St.getNpc(s, h, {}); St.setNpc(s, h, { gridX: q.fx, gridY: q.fy, fatigue: 0, hp: n.maxHp, carryGrams: 0, injuryFlags: 0, bitFlags: n.bitFlags & ~(1 << 30) }); (s.ext[h] || (s.ext[h] = {})).clm = D.xpFor(90); app.ctx.needsResync = true;
      }, q); await sleep(700);
      const go = await ev(async (q) => {
        const G = await import('./src/grip_act.js'), s = window.__app.state, C = await import('./src/climb.js'), f = [q.x - q.fx, q.y - q.fy], b = s.bump; s.bump = null; let it = G.findGrip(s, f), via = 'bouton'; s.bump = b;
        if (!it || it.verb !== 'climb') { via = (it && it.verb) || 'rien'; if (!C.startClimb(s, s.playerIdx, q.x, q.y)) return null; } else if (!G.useGrip(s, it, f).ok) return null;
        const c = C.aloft(s, s.playerIdx); if (!c) return null; c.st = c.max = 90; c.cap = 0; c.over = null; if (q.top > 3) c.v = Math.max(c.v, q.top / 3); return via;
      }, q);
      const r = { ...q, via: go || 'refusé' }; out.push(r); if (!go) { console.log(`✗ ${q.key.padEnd(26)} ${q.x},${q.y} : refusé`); continue; }
      await until(async (h) => { const C = await import('./src/climb.js'), s = window.__app.state, c = C.aloft(s, s.playerIdx); return !c || c.ph === 'top' || c.h > h; }, q.top * 0.5, 12);
      const probe = () => ev(async (q) => {
        const T = await import('./vendor/three.module.min.js'), Gr = await import('./src/climb_grip.js'), C = await import('./src/climb.js'), app = window.__app, s = app.state, m = app.ctx.entityMeshes.get(s.playerIdx + 1), c = C.aloft(s, s.playerIdx); if (!m || !c) return null;
        const p = m.position, box = new T.Box3(new T.Vector3(p.x - 2, p.y - 2, p.z - 2), new T.Vector3(p.x + 2, p.y + 2.5, p.z + 2)), M = Gr.gripMesh(app.ctx, box, 20000), o = new T.Vector3(), d = new T.Vector3();
        const dn = Gr.castGrip(M, o.set(p.x, p.y + 0.9, p.z), d.set(0, -1, 0), 4), feet = dn ? p.y - dn.p.y : null; let wall = 9; const w = Math.atan2(c.x - c.x0, c.y - c.y0);
        for (const up of [0.1, 0.4, 0.9, 1.3]) if (c.h + up < c.top - 0.05) for (const a of [-0.5, 0, 0.5]) { const h = Gr.castGrip(M, o.set(p.x, p.y + up, p.z), d.set(Math.sin(w + a), 0, Math.cos(w + a)), 2.5); if (h) wall = Math.min(wall, h.p.distanceTo(o)); }
        let inside = 0; for (let a = 0; a < 8; a++) { const h = Gr.castGrip(M, o.set(p.x, p.y + 0.95, p.z), d.set(Math.sin(a * 0.785), 0, Math.cos(a * 0.785)), 0.16); if (h) inside++; }
        return { ph: c.ph, h: c.h, feet: feet === null ? null : Math.round(feet * 100) / 100, wall: Math.round(wall * 100) / 100, inside };
      }, q);
      r.mid = await probe(); if (SHOTS) await snap(path.join(SHOTS, `${q.key.replace(/\W+/g, '_')}_1.png`));
      r.up = await until(async () => { const C = await import('./src/climb.js'), s = window.__app.state, c = C.aloft(s, s.playerIdx); return c && c.ph === 'top'; }, 0, 14); await sleep(900);
      r.top2 = r.up ? await probe() : null; if (SHOTS && r.up) await snap(path.join(SHOTS, `${q.key.replace(/\W+/g, '_')}_2.png`));
      const t = r.top2, f = t && t.feet, bad = !r.up || (q.hold && (f === null || Math.abs(f) > 0.25 || t.inside > 2)) || (r.mid && r.mid.ph === 'up' && r.mid.h < q.top - 0.3 && r.mid.wall > 0.8); r.bad = bad;
      console.log(`${bad ? '✗' : '✓'} ${q.key.padEnd(26)} ${q.x},${q.y} ${q.open ? 'libre ' : 'fermée'} haut ${q.top} m (${via(go)}) ; montée : paroi à ${r.mid && r.mid.wall < 9 ? r.mid.wall : '?'} m ; en haut : ${!r.up ? 'jamais arrivé' : q.hold ? `pieds ${f === null ? 'sur rien' : f} m, pris ${t.inside}/8` : 'pendu au faîte'}`);
      await ev(async () => { const C = await import('./src/climb.js'), s = window.__app.state; if (C.aloft(s, s.playerIdx)) { C.climbDown(s, s.playerIdx); const c = C.aloft(s, s.playerIdx); if (c) { c.h = Math.min(c.h, 0.3); } } }); await sleep(250);
    }
  }
} finally { if (g.errors.length) console.log('erreurs de la page :\n  ' + [...new Set(g.errors)].slice(0, 6).join('\n  ')); await g.close(); }
function via(k) { return k === 'bouton' ? 'bouton Action' : `sans le bouton, qui propose « ${k} »`; }
console.log(`${out.filter((r) => !r.bad && r.via !== 'refusé').length} / ${out.length} grimpés sans défaut`); if (opt('--json')) fs.writeFileSync(opt('--json'), JSON.stringify(out));
