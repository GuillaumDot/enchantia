// tools/pw/isle.mjs — L'île en ligne à deux joueurs, dans deux vraies pages : création « En ligne », rencontre, pas vus de l'autre, phrase,
// duel (invitation au bouton, coups par ui_attack.doAttack), départ, partie solo retrouvée. Un faux serveur Realtime (routeWebSocket) relie les deux pages.
//   node tools/pw/isle.mjs [out.png] [--dpr 2] [--noduel]     code de sortie 1 au premier écart
import { launch, serve, sleep, shot } from './lib.mjs';
const arg = process.argv.slice(2), out = arg.find((a) => /\.png$/.test(a)), has = (k) => arg.includes(k), dpr = has('--dpr') ? +arg[arg.indexOf('--dpr') + 1] : 1, T0 = Date.now();
const chans = new Map(); let sent = 0, bad = 0;
const ok = (c, t) => { console.log(`${c ? '✓' : '✗'} ${t} (${((Date.now() - T0) / 1000).toFixed(0)} s)`); if (!c) bad++; return c; };
function hub(ws) { // Phoenix vsn 1.0.0, juste ce que lit online_sock.js
  let tp = '', key = ''; const got = (w, m) => { try { w.send(JSON.stringify(m)); } catch (e) { /* parti */ } }, C = () => chans.get(tp) || chans.set(tp, new Map()).get(tp), all = (m, me) => { for (const w of C().keys()) if (w !== ws || me) got(w, m); };
  const gone = () => { if (tp && C().delete(ws)) all({ topic: tp, event: 'presence_diff', payload: { joins: {}, leaves: { [key]: { metas: [{}] } } } }); };
  ws.onMessage((t) => { const m = JSON.parse(t), yes = () => got(ws, { topic: m.topic, event: 'phx_reply', ref: m.ref, payload: { status: 'ok', response: {} } }); sent++;
    if (m.topic === 'phoenix') return yes();
    if (m.event === 'phx_join') { tp = m.topic; key = m.payload.config.presence.key; C().set(ws, null); yes(); const S = {}; for (const [w, p] of C()) if (p) S[p.k] = { metas: [p.x] }; got(ws, { topic: tp, event: 'presence_state', payload: S }); }
    else if (m.event === 'presence') { C().set(ws, { k: key, x: m.payload.payload }); all({ topic: tp, event: 'presence_diff', payload: { joins: { [key]: { metas: [m.payload.payload] } }, leaves: {} } }, 1); }
    else if (m.event === 'broadcast') all({ topic: tp, event: 'broadcast', payload: m.payload }); else if (m.event === 'phx_leave') gone(); });
  ws.onClose(gone);
}
const g = await launch({ dpr, secure: true }), A = g.page, B = await (await g.browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: dpr, hasTouch: true, serviceWorkers: 'block' })).newPage(), errors = g.errors;
B.on('pageerror', (e) => errors.push('B ' + String(e && e.stack || e).slice(0, 300)));
const url = 'https://g/index.html', click = (p, sel) => p.evaluate((q) => { const e = document.querySelector(q); if (!e) throw new Error('absent : ' + q); e.click(); }, sel);
const until = async (p, f, ms, a) => { try { await p.waitForFunction(f, a, { timeout: ms, polling: 250 }); return true; } catch (e) { return false; } };
const st = (p) => p.evaluate(() => { const s = __app.state, n = s.npcBuf && s.dv, at = (i) => [n.getInt32 ? 0 : 0, i]; const S = window.__S, q = (i) => { const m = S.getNpc(s, i, {}); return [m.gridX, m.gridY, m.hp]; }; return { me: q(s.playerIdx), others: s.net ? [...s.net.ids.values()].map((i) => [s.ext[i].name, ...q(i)]) : [], duel: !!(s.net && s.net.duel), off: s.net && s.net.duel ? s.net.duel.off : 0, turn: s.combat ? s.combat.slots[s.combat.turn] : -1, n: s.npcCount, min: s.minute }; });
const text = (p) => p.evaluate(() => document.body.innerText);
const hook = (p) => p.evaluate(async () => { window.__app = (await import('./src/main.js')).appState; window.__S = await import('./src/state.js'); const W = await import('./src/wake_view.js'); W.WAKEV.d = 0.05; W.WAKEV.wait = 0; });
async function enter(p, name) { // le vrai chemin : titre, création, « En ligne », « Commencer »
  await p.routeWebSocket(/\/realtime\/v1\/websocket/, hub); p.thin = [0.35, dpr]; await p.addInitScript(() => { let v = 0.35; Object.defineProperty(window, 'devicePixelRatio', { get: () => v, set: (x) => { v = x; }, configurable: true }); }); await serve(p); await p.goto(url); await p.waitForSelector('#welcome:not(.loading)', { state: 'attached', timeout: 60000 });
  await until(p, () => document.getElementById('create').onclick, 30000); await click(p, '#create'); await p.waitForSelector('#nh-net', { timeout: 90000, state: 'attached' });
  await p.fill('.nh-name', name); await click(p, '#nh-net'); await click(p, '#begin'); await until(p, () => globalThis.ENCHANTIA_NET && document.querySelector('#welcome.sub'), 60000); await hook(p); await until(p, () => window.__app.isle && window.__app.running, 60000);
}
try {
  await Promise.all([enter(A, 'Aldric'), enter(B, 'Brunhild')]);
  ok(await until(A, () => __app.state.net.ids.size === 1, 40000) && await until(B, () => __app.state.net.ids.size === 1, 20000), 'les deux joueurs se voient'); let a = await st(A), b = await st(B);
  ok(b.others[0] && b.others[0][0] === 'Aldric' && a.others[0][0] === 'Brunhild', `noms : ${a.others[0]} | ${b.others[0]}`); ok(a.n === 2 && Math.abs(a.min - b.min) <= 2, `aucun habitant, même heure (${a.min}, ${b.min})`);
  await A.evaluate(([x, y]) => { const s = __app.state; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0]]) if (!s.blocked(x + dx, y + dy, s.playerIdx)) { __S.setNpc(s, s.playerIdx, { gridX: x + dx, gridY: y + dy }); break; } }, a.others[0].slice(1)); await sleep(6000);
  a = await st(A); b = await st(B); ok(a.me[0] === b.others[0][1] && a.me[1] === b.others[0][2], `Aldric vu là où il est : ${a.me} | ${b.others[0]}`);
  const go = await A.evaluate(() => import('./src/gameplay.js').then((G) => import('./src/interact_fx.js').then((I) => { const it = G.findInteraction(__app.state); return it ? [it.label, I.actInteract(__app, it)] : null; })));
  ok(go && go[0] === 'Aborder', 'bouton du contexte : ' + JSON.stringify(go)); await sleep(1500); const pick = (p, t) => p.evaluate((t) => { const e = [...document.querySelectorAll('button')].filter((q) => q.offsetParent && q.textContent.includes(t))[0]; if (!e) return false; e.click(); return true; }, t);
  ok(await pick(A, 'Salut'), 'phrase choisie dans le menu'); ok(await until(B, () => /Salut\s!/.test(document.body.innerText), 8000), 'Brunhild lit « Salut ! »'); if (out) await shot(B, out);
  if (!has('--noduel')) {
    await sleep(1200); await A.evaluate(() => import('./src/gameplay.js').then((G) => import('./src/interact_fx.js').then((I) => I.actInteract(__app, G.findInteraction(__app.state))))); await sleep(1200); ok(await pick(A, 'duel'), 'défi lancé');
    ok(await until(B, () => document.getElementById('duel-yes'), 8000), 'invitation reçue'); await click(B, '#duel-yes'); ok(await until(A, () => __app.state.net.duel, 8000) && await until(B, () => __app.state.net.duel, 8000), 'duel ouvert des deux côtés');
    let off = 0, blows = 0; const t1 = Date.now();
    while (Date.now() - t1 < 240000) { for (const p of [A, B]) { const r = await p.evaluate(() => { const s = __app.state, F = __app.cflow, cb = s.combat; if (!cb || !s.net.duel) return null; if (cb.slots[cb.turn] !== s.playerIdx || !F || F.phase === 'start' || F.todo || F.queue || F.t > 0.05) return [s.net.duel.off]; const L = __app.hudKeys, m = document.querySelector('.th-main,.thumb-main'); return import('./src/ui_attack.js').then((U) => { const ap = cb.ap[cb.turn], j = s.net.duel.n; if (ap >= 3) U.doAttack(__app); return new Promise((q) => setTimeout(q, 700)).then(() => import('./src/combat.js')).then((K) => { if (s.combat && s.net.duel && s.net.duel.n === j && !F.todo && !F.queue) K.endTurn(s); return [s.net.duel ? s.net.duel.off : 0, 1]; }); }); }); if (r) { off = Math.max(off, r[0]); if (r[1]) blows++; } } a = await st(A); b = await st(B); if (!a.duel && !b.duel) break; if (out && blows === 3) { await shot(A, out.replace('.png', '-duel.png')); blows++; } await sleep(150); }
    ok(!a.duel && !b.duel, `duel fini en ${((Date.now() - t1) / 1000).toFixed(0)} s, ${blows} gestes`); const ta = await text(A), tb = await text(B); ok((/Tu as battu/.test(ta) && /l'emporte/.test(tb)) || (/Tu as battu/.test(tb) && /l'emporte/.test(ta)), 'un vainqueur, un vaincu, annoncés des deux côtés'); ok(off === 0, `aucun coup corrigé (${off})`); ok(a.me[2] === b.others[0][3], `relevés entiers : ${a.me[2]}`);
  }
  await click(A, '#isle-line'); await sleep(300); if (out) await shot(A, out.replace('.png', '-menu.png')); await click(A, '#isle-quit'); ok(await until(B, () => __app.state.net.ids.size === 0, 8000), 'Aldric parti, vu par Brunhild'); await A.waitForSelector('#welcome:not(.loading)', { state: 'attached', timeout: 60000 });
  ok(await until(A, () => { const r = document.getElementById('resume'); return r && r.onclick && !r.disabled; }, 60000), 'partie solo retrouvée au titre'); await hook(A); await click(A, '#resume'); await A.waitForSelector('#rest-net', { state: 'attached', timeout: 90000 }); ok(await A.evaluate(() => !__app.state.net && __app.state.npcCount > 100 && __app.state.ext[__app.state.playerIdx].name === 'Aldric'), 'reprise solo : son monde, son nom, « Jouer en ligne » proposé');
} catch (e) { ok(false, String(e).slice(0, 400)); if (out) await shot(A, out.replace('.png', '-panne.png')).catch(() => {}); }
ok(!errors.length, 'aucune erreur de page' + errors.slice(0, 4).map((e) => '\n   ' + e).join('')); console.log(`${sent} messages reçus par le faux serveur`); await g.close(); process.exit(bad ? 1 : 0);
