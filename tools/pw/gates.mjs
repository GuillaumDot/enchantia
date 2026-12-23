#!/usr/bin/env node
// tools/pw/gates.mjs — Franchir chaque portail de bourg dans une vraie partie (Chromium), au clavier, comme le joueur : il vise le milieu
// de la voûte, puis droit devant ; dehors -> dedans puis dedans -> dehors. Compare ce qui se joue à ce qui se voit (battants, herse).
//   node tools/pw/gates.mjs [--seed 7] [--town brumeval] [--hour 10] [--secs 12] [--root /tmp/base] [--shot dossier] [--max 8]
// ✗ = pas franchi en --secs secondes (la case ET le corps) ; « vu clos » = le modèle montre une porte fermée alors que la simulation laisse passer (ou l'inverse).
// Rien n'est dessiné pendant la marche (60 images par seconde au lieu de 4 sous swiftshader). Même passage sous Node : tools/gates.mjs.
import { openGame, tp, hour, sleep, openEyes, shot } from './lib.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const secs = +opt('--secs', 12), only = (opt('--town', '') || '').toLowerCase(), dir = opt('--shot'), max = +opt('--max', 99), hr = +opt('--hour', 10);
const g = await openGame({ w: 844, h: 390, dpr: 1, seed: +opt('--seed', 7), root: opt('--root') || undefined });
let ko = 0;
try {
  await hour(g.page, hr, 3600);
  const list = await g.page.evaluate(async (only) => {
    const I = await import('./src/interiors.js'), S = await import('./src/settlement.js'), St = await import('./src/state.js'), C = await import('./src/collide.js'), D = await import('./src/doors.js'), IM = await import('./src/input_move.js');
    const E = window.__app; window.__rd = E.ctx.renderer.render;
    window.__draw = (on) => { E.ctx.renderer.render = on ? window.__rd : () => {}; };
    window.__spot = (id, sg) => { const s = E.state, f = I.GATES.find((q) => q.id === id).f; for (const d of [5, 4, 3, 6]) for (const w of [0, 1, -1]) { const x = Math.round(f.x + f.nx * sg * d + f.tx * w), y = Math.round(f.y + f.ny * sg * d + f.ty * w); if (!s.blocked(x, y) && !I.gateAt(x, y) && !I.roomAt(x, y) && C.occupantAt(s, x, y, s.playerIdx) < 0) return [x, y]; } return null; };
    const KEYS = [['KeyW'], ['KeyW', 'KeyD'], ['KeyD'], ['KeyS', 'KeyD'], ['KeyS'], ['KeyS', 'KeyA'], ['KeyA'], ['KeyW', 'KeyA']], V = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];
    let held = []; const press = (L) => { for (const c of held) if (!L.includes(c)) window.dispatchEvent(new KeyboardEvent('keyup', { code: c })); for (const c of L) if (!held.includes(c)) window.dispatchEvent(new KeyboardEvent('keydown', { code: c })); held = L; };
    window.__stop = () => press([]);
    window.__pass = (id, sg) => { // une décision du joueur : la touche qui mène au milieu de la voûte, puis au-delà ; rend l'état
      const s = E.state, q = I.GATES.find((z) => z.id === id), f = q.f, n = St.getNpc(s, s.playerIdx, {}), c = E.ctx, rot = c.rotA !== undefined ? c.rotA : (c.rot | 0) * Math.PI / 2 + Math.PI / 4;
      const v = ((n.gridX - f.x) * f.nx + (n.gridY - f.y) * f.ny) * sg, ax = v < -0.6 ? f.x - n.gridX : f.nx * sg, ay = v < -0.6 ? f.y - n.gridY : f.ny * sg, L = Math.hypot(ax, ay) || 1;
      let b = -9, k = 0; V.forEach((w, i) => { const g8 = IM.stickToGrid(w[0], w[1], rot); if (!g8) return; const dot = (g8.dx * ax + g8.dy * ay) / L / Math.hypot(g8.dx, g8.dy); if (dot > b) { b = dot; k = i; } });
      const bd = c.entityMeshes.get(n.entityId), bv = bd ? ((bd.position.x / 2 - f.x) * f.nx + (bd.position.z / 2 - f.y) * f.ny) * sg : v; // le corps que l'on voit, pas seulement la case
      if (v > 0.9 && !I.gateAt(n.gridX, n.gridY) && bv > 0.8) { press([]); return { ok: 1, x: n.gridX, y: n.gridY }; } press(KEYS[k]);
      const G = (c.gateProps || []).find((z) => z.g && z.g.id === id), D8 = IM.stickToGrid(V[k][0], V[k][1], rot), tx = n.gridX + D8.dx, ty = n.gridY + D8.dy, m = c.entityMeshes.get(n.entityId), baked = [];
      if (G) G.d.traverse((o) => { if (o.isMesh && o.visible && /wood|iron|gate$/.test((o.material && o.material.name) + o.name)) baked.push((o.material && o.material.name) + '/' + o.name); });
      return { ok: 0, x: n.gridX, y: n.gridY, mx: m && +(m.position.x / 2).toFixed(2), my: m && +(m.position.z / 2).toFixed(2), d: [D8.dx, D8.dy], open: D.isOpen(s, 'g' + id), solid: s.blocked(tx, ty), shut: s.blocked(tx, ty, s.playerIdx), who: C.occupantAt(s, tx, ty, s.playerIdx), leaf: G && G.dr ? +G.dr.f.toFixed(2) : null, lift: G && G.pv ? +G.pv.position.y.toFixed(2) : null, baked, combat: !!s.combat, tick: s.tick, it: E.joy && E.joy.it && E.joy.it.label, aloft: n.posture };
    };
    return I.GATES.map((q) => ({ id: q.id, town: S.SETTLEMENTS[q.town].name, key: S.SETTLEMENTS[q.town].key, post: q.cells.length <= 2, x: q.f.x, y: q.f.y })).filter((q) => !only || (q.town + ' ' + q.key).toLowerCase().includes(only));
  }, only);
  for (const q of list.slice(0, max)) {
    const row = [];
    for (const sg of [-1, 1]) {
      const p = await g.page.evaluate(([id, sg]) => window.__spot(id, -sg), [q.id, sg]); if (!p) { row.push((sg < 0 ? 'entrer' : 'sortir') + ' : pas de départ'); continue; }
      await g.page.evaluate(() => window.__draw(false)); await tp(g.page, p[0], p[1]); await sleep(sg < 0 ? 6000 : 1500); await openEyes(g.page);
      const t0 = Date.now(); let r = null, seen = null;
      while (Date.now() - t0 < secs * 1000) { r = await g.page.evaluate(([id, sg]) => window.__pass(id, sg), [q.id, sg]); if (r.ok) break; if (r.leaf !== null && Math.hypot(r.x - q.x, r.y - q.y) < 1.5) seen = r; await sleep(200); }
      await g.page.evaluate(() => window.__stop());
      const t = ((Date.now() - t0) / 1000).toFixed(1), clos = seen && (seen.leaf < 0.5 || seen.lift < 1 || seen.baked.length);
      if (!r.ok) ko++;
      row.push((sg < 0 ? 'entrer' : 'sortir') + (r.ok ? ` ok ${t} s` : ' ✗ ' + JSON.stringify(r)) + (clos ? ' VU CLOS ' + JSON.stringify(seen) : ''));
      if (dir && sg < 0) { await g.page.evaluate(() => window.__draw(true)); await sleep(2500); await shot(g.page, `${dir}/g${q.id}.png`); }
    }
    console.log(`${q.town} g${q.id}${q.post ? ' (poterne)' : ''} ${q.x.toFixed(1)},${q.y.toFixed(1)} : ${row.join(' · ')}`);
  }
  const err = (g.errors || []).slice(0, 3); if (err.length) console.log('erreurs :', err);
} finally { await g.close(); }
process.exit(ko ? 1 : 0);
