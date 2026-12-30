#!/usr/bin/env node
// tools/pw/stairs.mjs — Monter et descendre à pied dans une vraie partie (Chromium), au clavier ou par le bouton, comme le joueur : le héros part d'une case
// de la pièce, va devant l'escalier, pousse contre lui (à gauche pour descendre quand il va dans les deux sens), se promène à l'étage, redescend. À chaque image : où est le corps par rapport aux murs du
// bâtiment et au plancher montré. how folk : c'est un habitant qui monte, redescend, va à la cave et revient, le héros le regarde du rez-de-chaussée. Les images sont avancées à la main (--fps), donc vite et toujours pareil ; rien n'est dessiné.
//   node tools/pw/stairs.mjs [--seed 7] [--type 'house|inn'] [--max 12] [--fps 30] [--id 9] [--how push,act,lache,piece,monkey,folk] [--root /tmp/base] [--trace] [--part 0/3] [--starts 1] [--k 1]
// ✗ mur : le centre du corps à moins de 0,2 m d'un mur de la maison ou dehors · ✗ sol : ni sur le plancher montré ni sur la volée ·
// ✗ dessous : dans l'escalier, plus de 0,35 m sous l'étage montré (on ne le voit plus)
// ✗ saut : plus de 0,35 m de hauteur ou 0,6 m de côté en une image · ✗ pas monté / pas descendu : le niveau n'a pas changé.
import { openGame, hour, sleep, openEyes } from './lib.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; }, has = (k) => argv.includes(k);
const fps = +opt('--fps', 30), type = opt('--type', ''), max = +opt('--max', 12), id = opt('--id'), hows = opt('--how', 'push').split(','), trace = has('--trace');
const init = () => { const GP = WebGL2RenderingContext.prototype; for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const f = GP[k]; GP[k] = function (...a) { if (window.__draw) return f.apply(this, a); }; } // rien n'est dessiné : la partie s'ouvre et tourne bien plus vite
  const raf = window.requestAnimationFrame.bind(window); let Q = [], t = 0; window.__man = 0; window.requestAnimationFrame = (cb) => { if (!window.__man) return raf((x) => { t = x; cb(x); }); Q.push(cb); return 1; };
  window.__tick = (ms) => { t += ms; const q = Q; Q = []; for (const f of q) f(t); }; };
const pic = opt('--shot'); // --shot a.png [--at 0.5] : ce que voit le joueur à l'arrivée, ou à mi-volée ; premier bâtiment et premier niveau seulement
const T0 = Date.now(), g = await openGame({ w: pic ? 844 : 420, h: pic ? 390 : 200, dpr: pic ? 2 : 1, seed: +opt('--seed', 7), root: opt('--root') || undefined, init });
let ko = 0;
try {
  if (has('--times')) console.log('ouverte en', Date.now() - T0, 'ms'); await hour(g.page, 11, 3600);
  const list = await g.page.evaluate(async ([type, id, fps, trace]) => {
    const CS = await import('./src/climb.js'), I = await import('./src/interiors.js'), St = await import('./src/state.js'), LV = await import('./src/levels.js'), IM = await import('./src/input_move.js'), GL = await import('./src/gfx_level.js'), { stairWalk: SW } = await import('./src/stair_walk.js');
    const E = window.__app; const R0 = E.ctx.renderer, r0 = R0.render; R0.render = function (sc, ...a) { if (window.__draw) return r0.call(this, sc, ...a); if (sc && sc.updateMatrixWorld) sc.updateMatrixWorld(); }; window.__man = 1; const N = {}, ms = 1000 / fps;
    const KEYS = [['KeyW'], ['KeyW', 'KeyD'], ['KeyD'], ['KeyS', 'KeyD'], ['KeyS'], ['KeyS', 'KeyA'], ['KeyA'], ['KeyW', 'KeyA']], V = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];
    let held = []; const press = (P) => { for (const c of held) if (!P.includes(c)) window.dispatchEvent(new KeyboardEvent('keyup', { code: c })); for (const c of P) if (!held.includes(c)) window.dispatchEvent(new KeyboardEvent('keydown', { code: c })); held = P; };
    const toward = (ax, ay) => { const c = E.ctx, rot = c.rotA !== undefined ? c.rotA : (c.rot | 0) * Math.PI / 2 + Math.PI / 4, l = Math.hypot(ax, ay) || 1; let b = -9, k = 0; V.forEach((w, i) => { const q = IM.stickToGrid(w[0], w[1], rot), d = (q.dx * ax + q.dy * ay) / l / Math.hypot(q.dx, q.dy); if (d > b + 1e-6) { b = d; k = i; } }); press(KEYS[k]); };
    const say = console.error; console.error = (...q) => { const w = /NaN/.test(q[0]) ? new Error().stack.split('\n').slice(2, 9).map((l) => (l.match(/at (\S+) \(.*\/([\w.]+\.js):(\d+)/) || []).slice(1).join(' ')).filter(Boolean).join(' < ') : ''; say(...(/^NaN/.test(q[0]) ? [q[0], w] : [w, ...q])); }; // qui a fait un nombre invalide
    const stick = (a) => { const J = E.joy, r = E.ctx.rotA, k = Math.cos(r), q = Math.sin(r); J.x = a ? a[0] * k - a[1] * q : 0; J.y = a ? a[0] * q + a[1] * k : 0; }; // le pouce, direction libre (monde), à fond de marche
    const me = () => St.getNpc(E.state, E.state.playerIdx, N), mesh = () => E.ctx.entityMeshes.get(me().entityId);
    const route = (r, n, F) => { const k = (x, y) => x + ',' + y, from = new Map([[k(F[0], F[1]), F]]), q = [F]; while (q.length) { const [x, y] = q.shift(); if (x === n.gridX && y === n.gridY) return from.get(k(x, y)); for (const [a, b] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) { const u = x + a, v = y + b; if (from.has(k(u, v)) || I.roomAt(u, v) !== r || I.furnAt.solid(u, v) || I.furnAt.cut(x, y, u, v)) continue; from.set(k(u, v), [x, y]); q.push([u, v]); } } return F; }; // le pas suivant vers F, en contournant les meubles
    let R = null, last = null, bad = {}, log = [], tag = '';
    const note = (k, v) => { const b = bad[k] || (bad[k] = { n: 0, v: 0, at: '' }); b.n++; if (Math.abs(v) > Math.abs(b.v)) { b.v = +v.toFixed(2); b.at = tag; } };
    const look = () => {
      const m = mesh(), n = me(); if (!m || !R) return; const p = m.position, B = GL.levelBox(R, 0), u = m.userData, on = I.roomAt(n.gridX, n.gridY) === R;
      const wall = Math.min(p.x - B.x0, B.x1 - p.x, p.z - B.z0, B.z1 - p.z) - 0.01, A = E.rooms && E.rooms.A, y0 = A && A.r === R ? A.y0 : null;
      const ax = R.out[0] - R.in[0], ay = R.out[1] - R.in[1], door = R.lv === 0 && Math.abs((p.x - R.in[0] * 2) * ay - (p.z - R.in[1] * 2) * ax) < 0.9 && (p.x - R.in[0] * 2) * ax + (p.z - R.in[1] * 2) * ay > -0.2; // il passe la porte
      if (!window.__hn) { const H = E.ctx.hmap, k = H.findIndex((v) => v !== v); if (k >= 0) { window.__hn = 1; console.error('NaN sol ' + JSON.stringify([k & 63, k >> 6, n.gridX, n.gridY, H.filter((v) => v !== v).length, Array.from(H.win), tag, E.ctx.gmap.filter((v) => v !== v).length, H.reduce((L, v, i) => (v !== v && L.length < 24 ? [...L, (i & 63) + ',' + (i >> 6)] : L), []).join(' '), E.state.day, Math.round(E.state.minute)])); } }
      if (!Number.isFinite(p.x + p.y + p.z + (y0 ?? 0))) note('nan', 1 + (log.length && !bad.nan ? console.error('NaN corps ' + JSON.stringify([p.toArray(), y0, tag, n.gridX, n.gridY, R.lv, u.vlt && { P: u.vlt.P, i: u.vlt.i, d: u.vlt.d, h: u.vlt.h, hi: u.vlt.hi, W: Object.keys(u.vlt.W), hm: !!u.vlt.hm }])) || 0 : 0));
      if (on && !door && wall < 0.2) note('mur', 0.2 - wall); if (on && y0 !== null && !u.vlt && Math.abs(p.y - y0) > 0.45 && !CS.aloft(E.state, E.state.playerIdx)) note('sol', p.y - y0); if (on && y0 !== null && u.vlt && R.lv > 0 && p.y - y0 < -0.35) note('dessous', p.y - y0);
      if (last && last.lv === R.lv) { if (Math.abs(p.y - last.y) > 0.35) note('saut', p.y - last.y); } if (last && Math.hypot(p.x - last.x, p.z - last.z) > 0.6) note('saut', Math.hypot(p.x - last.x, p.z - last.z));
      last = { x: p.x, y: p.y, z: p.z, lv: R.lv }; log.push([tag, n.gridX - R.stair.x, n.gridY - R.stair.y, R.lv, +(p.x - R.stair.x * 2).toFixed(2), +(p.z - R.stair.y * 2).toFixed(2), +(p.y - (y0 ?? 0)).toFixed(2), +wall.toFixed(2), u.vlt ? 1 : 0, E.joy.act && !E.joy.act.hidden ? E.joy.actL.textContent : '']);
    };
    const trap = () => { const m = mesh(), p = m && m.position; if (!p || p.__trap) return; p.__trap = 1; for (const k of ['x', 'y', 'z']) { let v = p[k]; Object.defineProperty(p, k, { get: () => v, set: (q) => { if (q !== q && v === v) console.error('NaN corps.' + k + ' ' + JSON.stringify([tag, v, R && R.lv])); v = q; }, configurable: true, enumerable: true }); } }; // qui rend le corps invalide (invisible)
    const snap = () => { const m = mesh(), n = me(); if (!m) return; const u = m.userData; m.position.set(n.gridX * 2, R || E.rooms && E.rooms.A ? E.rooms.A && E.rooms.A.y0 || 0 : 0, n.gridY * 2); if (u.mv) Object.assign(u.mv, { vx: 0, vz: 0, cx: 0, cz: 0, qx: 0, qz: 0, lift: 0, bl: 0 }); u.clr = u.sepS = null; };
    const tick = (n) => { for (let i = 0; i < n; i++) { trap(); window.__tick(ms); look(); } };
    window.__sit = (id) => { const s = E.state, r = I.roomById(id); press([]); R = null; const o = s.settings && s.settings.lvl; if (o) LV.setLevel(s, I.roomById(o[0]), 0); const c = r.out || r.in; St.setNpc(s, s.playerIdx, { gridX: c[0], gridY: c[1] }); E.ctx.needsResync = true; E.move = null; s.combat = null; tick(4); };
    window.__put = (id, x, y) => { const s = E.state, r = I.roomById(id), n = me(); n; for (let i = 0; i < s.npcCount; i++) { const q = St.getNpc(s, i, {}); if (i !== s.playerIdx && I.roomAt(q.gridX, q.gridY) === r) St.setNpc(s, i, { gridX: r.out[0], gridY: r.out[1] }); } St.setNpc(s, s.playerIdx, { gridX: x, gridY: y, fatigue: 0 }); E.ctx.needsResync = true; tick(2); snap(); tick(2); };
    // Une décision du joueur toutes les 0,1 s : vers la case de l'escalier, puis contre la volée ; how act : le bouton dès qu'il le propose.
    window.__climb = (id, want, how, secs, from) => {
      const s = E.state, r = I.roomById(id), c = r.stair; R = r; press([]); stick(null);
      for (let i = 0; i < 300 && (i < 8 || mesh().userData.vlt); i++) { SW.go(E); window.__tick(ms); } // arrêté sur une marche : il finit
      if (r.lv !== from) { LV.setLevel.climb(s, r, from); window.__tick(ms); window.__tick(ms); snap(); window.__tick(ms); } last = null; bad = {}; log = []; tag = want > r.lv ? 'monte' : 'descend'; const lv0 = r.lv, st = Math.round(0.1 * fps) || 1; let t = 0, got = -1;
      const f = r.levels.get(r.lv).face, F = c.f || [c.x, c.y], side = [-f[1], f[0]], lev = (k) => k === 0 || r.floors.some((q) => q.k === k), both = lev(r.lv - 1) && lev(r.lv + 1), goal = want > r.lv || !both ? [-f[0] * 0.8, -f[1] * 0.8] : [side[0] * 0.34 - f[0] * 0.72, side[1] * 0.34 - f[1] * 0.72]; // c.f : la case de devant (avant : on montait depuis la case même)
      while (t < secs) {
        const n = me(), at = n.gridX === F[0] && n.gridY === F[1];
        if (r.lv === want && got < 0) got = t; if (r.lv === want && !mesh().userData.vlt && t > got + 0.5) break;
        stick(null); if (how === 'act') {
          press([]); const J = E.joy, M = [...document.querySelectorAll('button')].filter((b) => (want > lv0 ? /^\d?Monter/ : /^\d?Descendre/).test(b.textContent.trim()) && b !== J.act && b.offsetParent); // le menu s'ouvre après sa phrase
          if (r.lv === lv0 && !mesh().userData.vlt) { if (M.length) M[0].click(); else if (!(E.dlg && E.dlg.src) && J.it && J.it.kind === 'room' && /^st/.test(J.it.sub) && J.act && !J.act.hidden) J.act.click(); else if (at) { const m = mesh().userData.mv; if (m) m.yaw = Math.atan2(-f[0], -f[1]); } else if (!at && !(E.dlg && E.dlg.src)) { const q = route(r, n, F); toward(q[0] - n.gridX, q[1] - n.gridY); } }
        }
        else if (r.lv === want && how === 'lache') press([]); else if (r.lv === want && how === 'piece') { if (t < got + 3) toward(f[0], f[1]); else press([]); } else if (!at && !mesh().userData.vlt) { const q = route(r, n, F); toward(q[0] - n.gridX, q[1] - n.gridY); } else { press([]); stick(goal); }
        tick(st); t += st / fps; const w = mesh().userData.vlt; if (window.__stop && w && w.h > window.__stop) return { ok: true, bad, log, at: [0, 0], t };
      }
      press([]); stick(null); tag += ', arrêté'; tick(Math.round(1.2 * fps)); const n = me(); return { ok: r.lv === want, t: +got.toFixed(1), bad, at: [n.gridX - c.x, n.gridY - c.y], log };
    };
    // Se promène : huit directions, 1,2 s chacune, revenu à chaque fois près de l'escalier.
    window.__roam = (id) => { const r = I.roomById(id); R = r; last = null; bad = {}; log = []; tag = 'se promène niveau ' + r.lv; for (const k of KEYS) { press(k); tick(Math.round(1.2 * fps)); press([]); tick(Math.round(0.5 * fps)); } return { bad, log, lv: r.lv }; };
    // Au hasard, comme un joueur qui cherche : une direction tenue 0,2 à 1,4 s, vers l'escalier une fois sur deux, parfois lâchée, parfois le bouton.
    window.__monkey = (id, secs, seed) => {
      const r = I.roomById(id), c = r.stair, keep = []; R = r; last = null; bad = {}; log = []; let a = seed * 7919 + 13; const rnd = () => ((a = Math.imul(a ^ (a >>> 15), 0x2c1b3c6d) + 0x9e3779b9 | 0) >>> 0) / 4294967296; let ups = 0, lv = r.lv, stuck = 0, lost = 0;
      for (let t = 0; t < secs;) {
        const n = me(), d = 0.2 + rnd() * 1.2, z = rnd(), inn = I.roomAt(n.gridX, n.gridY) === r; tag = 'au hasard à ' + t.toFixed(0) + ' s, niveau ' + r.lv;
        if (!inn) { toward(r.in[0] - n.gridX, r.in[1] - n.gridY); if (++lost > 25) break; } else if (z < 0.08) press([]); else if (z < 0.2) { press([]); const J = E.joy; if (J.act && !J.act.hidden && /Monter|Descendre|Escalier/.test(J.actL.textContent)) { J.act.click(); tick(2); const M = [...document.querySelectorAll('button')].filter((b) => /^\d?(Monter|Descendre) :/.test(b.textContent.trim())); if (M.length) M[Math.floor(rnd() * M.length)].click(); } } else if (z < 0.55 && (n.gridX !== c.x || n.gridY !== c.y)) { const F = c.f || [c.x, c.y], q = n.gridX === F[0] && n.gridY === F[1] ? [c.x, c.y] : route(r, n, F); toward(q[0] - n.gridX, q[1] - n.gridY); } else press(KEYS[Math.floor(rnd() * 8)]);
        const k0 = Object.values(bad).reduce((q, b) => q + b.n, 0); tick(Math.round(d * fps)); t += d; if (Object.values(bad).reduce((q, b) => q + b.n, 0) > k0 && keep.length < 1) keep.push(...log.slice(-Math.round((d + 2) * fps))); if (r.lv !== lv) { ups++; lv = r.lv; }
      }
      press([]); tick(Math.round(1.5 * fps)); return { ups, bad, log: keep, lv: r.lv, lost };
    };
    // Un habitant change de niveau comme la simulation le fait (sa case se replie) : son corps doit faire le chemin, sans saut ni mur, puis disparaître ou être rendu.
    window.__folk = async (id) => {
      const FO = await import('./src/fold.js'), s = E.state, r = I.roomById(id), F = r.stair.f, P = me(), B = GL.levelBox(r, 0); R = null; bad = {}; let i = -1, best = 1e9; const q = {}, FL = (await import('./src/data_world.js')).MATH_CAPS.FLAGS;
      for (let k = 0; k < s.npcCount; k++) { if (k === s.playerIdx) continue; St.getNpc(s, k, q); const d = Math.abs(q.gridX - P.gridX) + Math.abs(q.gridY - P.gridY); if (q.bitFlags & FL.ALIVE && q.bitFlags & FL.CIVIL && !(q.bitFlags & (FL.BEAST | FL.COMBAT)) && d < best) { best = d; i = k; } }
      const out = []; let lv = 0; const y0 = E.rooms.A.y0, eid = St.getNpc(s, i, {}).entityId, hold = () => St.setNpc(s, i, { gridX: lv ? FO.foldX(F[0], lv) : F[0], gridY: F[1], bitFlags: St.getNpc(s, i, {}).bitFlags & ~FL.COMBAT }), run = (n) => { let vlt = 0, other = 0, far = 0, hi = -9, lo = 9, wall = 9, o = null; for (; n > 0; n--) { hold(); window.__tick(ms); const m = E.ctx.entityMeshes.get(eid); if (!m) continue; const p = m.position, v = m.userData.vlt; if (v && !v.W) other++; if (v && v.W) { if (!m.visible) other += 1000; vlt++; hi = Math.max(hi, p.y - y0); lo = Math.min(lo, p.y - y0); if (m.visible) wall = Math.min(wall, p.x - B.x0, B.x1 - p.x, p.z - B.z0, B.z1 - p.z); if (o) far = Math.max(far, Math.hypot(p.x - o.x, p.y - o.y, p.z - o.z)); o = { x: p.x, y: p.y, z: p.z }; } else o = null; } const m = E.ctx.entityMeshes.get(eid); return { vlt, other, hi, lo, far, wall, seen: !!(m && m.visible && Math.abs(m.position.x - F[0] * 2) < 1.2) }; };
      const st0 = SW.step; SW.step = (...a) => { hold(); return st0(...a); }; // la simulation l'emmènerait ailleurs : tenu en place juste avant le dessin
      run(2 * fps); E.ctx.needsResync = true; run(fps); for (const k of r.floors.map((f) => f.k).filter((k) => Math.abs(k) === 1)) for (const to of [k, 0]) { const was = lv || run(3 * fps).seen; lv = to; if (!was) { out.push('pas vu au départ'); run(fps); continue; } const w = run(8 * fps); out.push([to ? 'part vers ' + to : 'revient de ' + k, w.other >= 1000 ? '✗ clignote' : '', w.vlt ? '' : '✗ pas de marche', w.other % 1000 ? '(un obstacle enjambé en plus)' : '', w.far > 0.25 ? '✗ saut ' + w.far.toFixed(2) : '', w.wall < 0.2 ? '✗ mur ' + w.wall.toFixed(2) : '', w.seen === !to ? '' : '✗ ' + (to ? 'encore là' : 'invisible'), `(${w.vlt} im., ${w.lo.toFixed(1)} à ${w.hi.toFixed(1)} m)`].filter(Boolean).join(' ')); }
      SW.step = st0; return out;
    };
    return I.ROOMS.filter((r) => r.stair && r.floors && r.floors.length && r.in && (!type || new RegExp(type).test(r.type)) && (id == null || r.id === +id)).map((r) => {
      const D = []; for (const [a, b] of [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { const x = r.stair.x + a, y = r.stair.y + b; if (I.roomAt(x, y) === r && !I.furnAt(x, y)) D.push([x, y]); }
      return { id: r.id, type: r.type, w: r.w, dp: r.dp, ks: r.floors.map((f) => f.k), D, n: [r.stair.x - r.x, r.stair.y - r.y] };
    });
  }, [type, id, fps, trace]);
  const [si, sn] = opt('--part', '0/1').split('/').map(Number), seen = {}; let n = 0, all = 0; const sum = {};
  const say = (o) => Object.entries(o.bad).map(([k, b]) => { sum[k] = (sum[k] | 0) + 1; return `✗ ${k} ${b.v} m (${b.n} im., ${b.at})`; });
  if (+opt('--at', 0)) await g.page.evaluate((v) => { window.__stop = v; }, +opt('--at', 0));
  for (const r of list) for (const how of hows) {
    if (all >= max) break; if (id == null && !type && (seen[how + r.type] = (seen[how + r.type] | 0) + 1) > 2) continue; if (all++ % sn !== si) continue; n++;
    await g.page.evaluate((id) => window.__sit(id), r.id); await sleep(n === 1 ? 2500 : 300); await openEyes(g.page); const out = [];
    if (how === 'folk') { await g.page.evaluate((a) => window.__put(...a), [r.id, ...r.D[r.D.length - 1]]); await sleep(60); const q = []; for (let k = +opt('--tries', 1); k > 0; k--) { await g.page.evaluate((a) => window.__put(...a), [r.id, ...r.D[r.D.length - 1]]); q.push(...await g.page.evaluate((id) => window.__folk(id), r.id)); } if (q.some((l) => /✗/.test(l))) ko++; console.log(`folk · ${r.type} ${r.id} : ${q.join(' | ')}`); continue; }
    if (how === 'monkey') { for (let k = 1; k <= +opt('--tries', 3); k++) { await g.page.evaluate((id) => window.__sit(id), r.id); await g.page.evaluate((a) => window.__put(...a), [r.id, ...r.D[k % r.D.length]]); await sleep(60); const q = await g.page.evaluate((a) => window.__monkey(...a), [r.id, +opt('--secs', 60), k]), e = say(q); if (e.length) { ko++; out.push(`    essai ${k} (${q.ups} changements de niveau) : ` + e.join(' ')); if (trace) for (const l of q.log) console.log(l.join('\t')); } else out.ups = (out.ups | 0) + q.ups; } } else for (const c of r.D.slice(0, +opt('--starts', 9))) {
      const bits = []; for (const k of r.ks) {
        await g.page.evaluate((id) => window.__sit(id), r.id); await g.page.evaluate((a) => window.__put(...a), [r.id, ...c]); await sleep(60);
        if (Math.abs(k) > 1 || (opt('--k') && +opt('--k') !== k)) continue; for (const want of [k, 0]) { const t0 = Date.now(), q = await g.page.evaluate((a) => window.__climb(...a), [r.id, want, how, 7, want === k ? 0 : k]); if (pic) { await g.page.evaluate((z) => { window.__draw = 1; if (z) window.__app.ctx.zoom = z; }, +opt('--zoom', 0)); for (let i = 0; i < 6; i++) { await g.page.evaluate(() => window.__tick(33)); await sleep(700); } await g.page.screenshot({ path: pic, timeout: 150000 }); console.log('capture', pic, q.ok ? '' : 'pas arrivé'); await g.close(); process.exit(0); } if (has('--times')) console.log(k, want, q.log.length, 'images', Date.now() - t0, 'ms'); const e = say(q); if (!q.ok) { e.unshift(`✗ pas ${want > 0 || (k < 0 && !want) ? 'monté' : 'descendu'}`); sum.niveau = (sum.niveau | 0) + 1; } if (e.length) { ko++; bits.push(`${k} → ${want} ${e.join(' ')}`); } if (trace) for (const l of q.log) console.log(l.join('\t'));
          if (want === k && q.ok) { const w = await g.page.evaluate((id) => window.__roam(id), r.id), f = say(w); if (f.length) { ko++; bits.push(`niveau ${k} : ${f.join(' ')}`); } if (trace && f.length) for (const l of w.log) console.log(l.join('\t')); } await sleep(30); }
      }
      if (bits.length) out.push(`    départ ${c[0] - 0},${c[1]} : ` + bits.join(' | '));
    }
    console.log(`${how} · ${r.type} ${r.id} · ${r.w}x${r.dp} · niveaux ${r.ks} : ${out.length ? '\n' + out.join('\n') : 'ok'}`);
  }
  console.log(`${n} bâtiments · défauts : ${JSON.stringify(sum)}`); if (g.errors.length) console.log('erreurs :', g.errors.slice(0, trace ? 400 : 4).map((e) => e.slice(0, 2400)));
} finally { await g.close(); }
process.exit(ko ? 1 : 0);
