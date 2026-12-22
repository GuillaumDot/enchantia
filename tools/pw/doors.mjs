#!/usr/bin/env node
// tools/pw/doors.mjs — Entrer dans les maisons et en ressortir dans une vraie partie (Chromium), au clavier, comme le joueur : face à la
// porte, ou d'une case à côté, le stick tenu de biais sans corriger (--side 1). Mesure le temps, la case ET le corps, ce que montre le battant
// (vu de la rue, puis dans la pièce en coupe) et s'il touche le corps du héros en tournant.
//   node tools/pw/doors.mjs [--seed 7] [--town brumeval] [--hour 10] [--secs 8] [--side 0] [--max 8] [--type inn] [--root /tmp/base]
// ✗ = pas entré (ou sorti) en --secs secondes ; « à clé » = la serrure refuse (locks.js), normal. Rien n'est dessiné pendant la marche.
import { openGame, tp, hour, sleep, openEyes } from './lib.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const secs = +opt('--secs', 8), only = (opt('--town', 'brumeval') || '').toLowerCase(), max = +opt('--max', 8), side = +opt('--side', 0), type = opt('--type', '');
const g = await openGame({ w: 844, h: 390, dpr: 1, seed: +opt('--seed', 7), root: opt('--root') || undefined });
let ko = 0;
try {
  await hour(g.page, +opt('--hour', 10), 3600);
  const list = await g.page.evaluate(async ([only, type]) => {
    const I = await import('./src/interiors.js'), S = await import('./src/settlement.js'), St = await import('./src/state.js'), L = await import('./src/locks.js'), D = await import('./src/doors.js'), IM = await import('./src/input_move.js');
    const E = window.__app; E.ctx.renderer.render = () => {};
    const KEYS = [['KeyW'], ['KeyW', 'KeyD'], ['KeyD'], ['KeyS', 'KeyD'], ['KeyS'], ['KeyS', 'KeyA'], ['KeyA'], ['KeyW', 'KeyA']], V = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];
    let held = []; const press = (P) => { for (const c of held) if (!P.includes(c)) window.dispatchEvent(new KeyboardEvent('keyup', { code: c })); for (const c of P) if (!held.includes(c)) window.dispatchEvent(new KeyboardEvent('keydown', { code: c })); held = P; };
    window.__stop = () => press([]);
    const see = () => { const M = E.ctx.doorFx; if (M) for (const [id, D] of M) if (D.grp.visible && D.a > (window.__rue[id] || 0)) window.__rue[id] = D.a; requestAnimationFrame(see); }; window.__rue = {}; see(); // à chaque image : jusqu'où le battant a tourné avant que la maison s'ouvre en coupe
    window.__lock = (id) => L.doorLock(E.state, I.roomById(id));
    window.__free = (x, y) => !E.state.blocked(x, y);
    window.__go = (id, sg, side, from) => { // sg -1 : entrer, 1 : sortir ; une décision du joueur (la touche la plus proche de son but), état rendu
      const s = E.state, r = I.roomById(id), n = St.getNpc(s, s.playerIdx, {}), c = E.ctx, rot = c.rotA !== undefined ? c.rotA : (c.rot | 0) * Math.PI / 2 + Math.PI / 4;
      const inn = I.roomAt(n.gridX, n.gridY) === r, m = c.entityMeshes.get(n.entityId), bx = m ? m.position.x / 2 : n.gridX, by = m ? m.position.z / 2 : n.gridY;
      const dep = (bx - r.out[0]) * r.d[0] + (by - r.out[1]) * r.d[1]; // du corps au seuil, vers le dehors (cases)
      const ok = sg < 0 ? inn && dep < -0.7 : !inn && dep > -0.35;
      const st = { ok: ok ? 1 : 0, x: n.gridX, y: n.gridY, bx: +bx.toFixed(2), by: +by.toFixed(2), open: D.isOpen(s, id), leaf: E.rooms && E.rooms.A && E.rooms.A.door ? +(E.rooms.A.door.rotation.y - E.rooms.A.door0).toFixed(2) : null };
      st.out = +(window.__rue[id] || 0).toFixed(2); st.lock = L.doorLock(s, r);
      if (ok) { press([]); return st; }
      const far = sg < 0 && !side && (n.gridX !== r.out[0] || n.gridY !== r.out[1]) && !inn, hold = side && sg < 0 && !inn, ax = hold ? r.out[0] - from[0] - r.d[0] : far ? r.out[0] - n.gridX : r.d[0] * sg, ay = hold ? r.out[1] - from[1] - r.d[1] : far ? r.out[1] - n.gridY : r.d[1] * sg, l = Math.hypot(ax, ay) || 1; // d'abord le seuil, puis la porte
      let b = -9, k = 0; V.forEach((w, i) => { const q = IM.stickToGrid(w[0], w[1], rot), dot = (q.dx * ax + q.dy * ay) / l / Math.hypot(q.dx, q.dy); if (dot > b + 1e-6) { b = dot; k = i; } });
      press(KEYS[k]); return st;
    };
    return I.ROOMS.filter((r) => r.in && r.d).map((r) => { const t = S.SETTLEMENTS[r.town]; return { id: r.id, type: r.type, town: t ? t.name + ' ' + t.key : '', out: r.out, in: r.in, d: r.d }; }).filter((r) => (!only || r.town.toLowerCase().includes(only)) && (!type || r.type === type));
  }, [only, type]);
  const seen = {}; let n = 0;
  for (const r of list) {
    if (n >= max) break; if (!type && (seen[r.type] = (seen[r.type] | 0) + 1) > 2) continue; // deux portes par type : on voit tous les modèles
    const lk = await g.page.evaluate((id) => window.__lock(id), r.id), px = -r.d[1], py = r.d[0], row = [];
    if (lk) { console.log(`${r.type} ${r.id} ${r.out} : à clé (${lk})`); continue; }
    const near = side ? [[px * side, py * side], [-px * side, -py * side]] : [[r.d[0], r.d[1]], [px, py], [-px, -py]]; let p = null; // devant ; dans une ruelle d'une case, par le côté
    for (const [a, b] of near) if (!p && (await g.page.evaluate((q) => window.__free(q[0], q[1]), [r.out[0] + a, r.out[1] + b]))) p = [r.out[0] + a, r.out[1] + b];
    if (!p) { console.log(`${r.type} ${r.id} ${r.out} : aucun départ libre`); continue; }
    n++;
    await tp(g.page, p[0], p[1]); await sleep(n === 1 ? 6000 : 1200); await openEyes(g.page);
    for (const sg of [-1, 1]) {
      await g.page.evaluate(() => { window.__rue = {}; }); const t0 = Date.now(); let q = null, top = 0, open = 0, rue = 0;
      while (Date.now() - t0 < secs * 1000) { q = await g.page.evaluate(([id, sg, sd, p]) => window.__go(id, sg, sd, p), [r.id, sg, side, p]); if (q.open && !open) open = Date.now() - t0; if (q.leaf !== null && Math.abs(q.leaf) > Math.abs(top)) top = q.leaf; if (Math.abs(q.out) > Math.abs(rue)) rue = q.out; if (q.ok) break; await sleep(100); }
      await g.page.evaluate(() => window.__stop()); const shut = !q.ok && q.lock; if (!q.ok && !shut) ko++;
      row.push(`${sg < 0 ? 'entrer' : 'sortir'} ${q.ok ? 'ok ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s' : (shut ? 'fermée à clé entre-temps ' : '✗ ' + JSON.stringify(q))} (ouverte à ${(open / 1000).toFixed(1)} s, battant : rue ${rue.toFixed(2)}, pièce ${top.toFixed(2)})`);
      if (sg < 0) await sleep(1500);
    }
    console.log(`${r.type} ${r.id} ${r.out} : ${row.join(' · ')}`);
  }
  const err = (g.errors || []).slice(0, 3); if (err.length) console.log('erreurs :', err);
} finally { await g.close(); }
process.exit(ko ? 1 : 0);
