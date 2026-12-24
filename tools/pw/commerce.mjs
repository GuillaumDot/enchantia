#!/usr/bin/env node
// tools/pw/commerce.mjs — La fenêtre de commerce seule, en une quinzaine de secondes : le vrai dialogue, la vraie balance et un vrai monde
// (graine 7), sans rendu 3D derrière. Touche les vrais boutons, photographie chaque situation, signale ce qui sort de l'écran, ce qui est
// trop petit pour un pouce et ce que l'affaire a créé ou perdu.
//   node tools/pw/commerce.mjs /tmp/com [--size 812x375] [--safe 50,21] [--dpr 1] [--only 'troc|perte'] [--bg capture.png]
// Situations : etal, achat, troc, conclu, manque, perte, refus, voisin, retour. La vraie partie : tools/pw/steps/commerce.json.
import fs from 'fs';
import { launch, serve, shot, sleep } from './lib.mjs';
import { ROOT } from '../lib/repo.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; }, out = argv[0];
if (!out || out.startsWith('--')) { console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 7).join('\n')); process.exit(1); }
const [w, h] = opt('--size', '812x375').split('x').map(Number), [sx, sb] = opt('--safe', '50,21').split(',').map(Number), bg = opt('--bg'), only = new RegExp(opt('--only', '.'));
const t0 = Date.now(), g = await launch({ w, h, dpr: +opt('--dpr', 1) }), { page } = g; await serve(page, ROOT);
const head = (fs.readFileSync(ROOT + '/www/index.html', 'utf8').match(/<style>[\s\S]*?<\/style>|<link rel="stylesheet"[^>]*>|<script type="importmap">[\s\S]*?<\/script>/g) || []).join('\n');
await page.route('http://g/com.html', (r) => r.fulfill({ contentType: 'text/html', body: `<!doctype html><meta charset="utf-8">${head}
<style>:root{--sat:0px;--sab:${sb}px;--sal:${sx}px;--sar:${sx}px}body{margin:0;background:${bg ? `url(data:image/png;base64,${fs.readFileSync(bg).toString('base64')}) center / cover` : 'linear-gradient(#6b5a44,#3a3026 60%,#2a241d)'}}</style><body class="diorama"><div id="hud"></div>` }));
await page.goto('http://g/com.html');
await page.evaluate(async () => {
  globalThis.ENCHANTIA_SEED = 7; const im = (m) => import('./src/' + m + '.js'), [SC, ST, GR, CO, SI, SK, SG, UD, IN, BN, GN] = await Promise.all(['sim_core', 'state', 'grid', 'collide', 'stall_site', 'stall_keep', 'stall_goods', 'ui_dialog', 'interact_npc', 'barter_need', 'ui_grain'].map(im));
  const s = ST.createWorldState(7); CO.installCollide(s, GR.getCell); SC.populateWorld(s, { name: 'Veilleur' }); SC.installSim(s); s.minute = 600; s.weather = 0; GN.weaveGrain(true);
  const app = (window.app = { state: s, hud: null }), me = s.playerIdx, E = s.ext[me], N = (i) => ST.getNpc(s, i, {}), at = (i, c) => ST.setNpc(s, i, { gridX: c[0], gridY: c[1] });
  const K = SI.stallsOf.all().map((o) => ({ id: o.id, i: SK.keeperAt(s, o.id), S: SI.stallAt(s, o.id) })).filter((x) => x.i >= 0 && x.S && x.i !== me)[0];
  const a = [...Array(s.npcCount).keys()].find((i) => BN.trader(s, i) && !IN.npcChoose.market.STOCK[IN.npcChoose.roleOf(s, i)] && s.ext[i].town === s.ext[K.i].town); if (a >= 0) Object.assign(s.ext[a], { inv: { rope: 2, cheese: 5, sickle: 2, log: 4 }, op: 40 });
  window.tick = (n = 20) => { for (let k = 0; k < n; k++) UD.stepDialog(app, 0.05); };
  window.open_ = (who, cu = 23, him = null) => { UD.closeDialog(app); s._tc = null; E.gear = { weapon: 'dagger_iron', armor: null }; E.inv = { dagger_iron: 1, pelt: 2, hide: 3, rope: 1, wheat: 6, honey: 1, ore_iron: 2, dagger_steel: 1, feather: 5, bones: 3, antler: 2, herb: 4, bread: 2 }; ST.setNpc(s, me, { copper: cu });
    const i = who === 'voisin' ? a : K.i; if (who === 'voisin') { at(me, [N(a).gridX + 1, N(a).gridY]); ST.setNpc(s, a, { hunger: 160, copper: 9 }); } else { at(me, K.S.front[0]); at(i, K.S.back); SG.waresOf(s, K.id); s.ext[i].inv.antler = 14; } if (him !== null) ST.setNpc(s, i, { copper: him });
    UD.openDialog(app, i); if (who !== 'causerie') { app.dlg.direct = who !== 'voisin'; UD.openDialog.pick(app, who === 'voisin' ? 'bt:ask' : 'trade'); } tick(); window.who = i; return [i, app.dlg.mode, N(i).copper]; };
  window.cell = (side, k, n = 1) => { for (let q = 0; q < n; q++) { const c = document.querySelector(`.trd-side.${side} [data-k="${k}"]`); if (!c) return 'pas de ' + k; c.click(); } tick(2); return ''; };
  window.keys = (side) => [...document.querySelectorAll(`.trd-side.${side} .trd-c:not(.no)`)].map((c) => c.dataset.k);
  window.total = () => { const o = { copper: N(me).copper + N(window.who).copper }; for (const j of [me, window.who]) for (const k in s.ext[j].inv) o[k] = (o[k] | 0) + s.ext[j].inv[k]; return JSON.stringify(Object.entries(o).filter((x) => x[1]).sort()); };
});
const ev = (js) => page.evaluate((c) => (0, eval)(c), js);
const S = { // ce qu'on fait avant la photo
  etal: 'open_("etal")', achat: 'open_("etal"); cell("his", keys("his")[0], 2); cell("his", keys("his")[1], 1)', troc: 'open_("etal"); cell("his", keys("his")[2], 2); cell("his", keys("his")[0], 1); cell("mine", "hide", 1); cell("mine", "herb", 2)',
  conclu: 'open_("etal"); cell("his", keys("his")[0], 2); cell("mine", "hide", 1); window.t0 = total(); document.querySelector(".trd-go").click(); tick(); total() === t0 ? "" : "PERTE : " + t0 + " / " + total()', manque: 'open_("etal", 3); keys("his").slice(0, 5).forEach((k) => cell("his", k, 3))',
  perte: 'open_("etal", 23, 8); cell("mine", "dagger_steel", 1)', refus: 'open_("etal"); const r = document.querySelector(".trd-side.mine .trd-c.no"); r ? (r.scrollIntoView(), r.click(), tick(2), "") : "rien de refusé"', voisin: 'open_("voisin"); cell("his", "cheese", 2); cell("mine", keys("mine")[0], 1)', retour: 'open_("voisin"); document.querySelector(".trd-x").click(); tick(); document.body.classList.contains("trading") || !app.dlg.src ? "la causerie devait revenir" : ""',
};
let bad = 0;
for (const k of Object.keys(S).filter((x) => only.test(x))) {
  const r = await ev(`(() => { const L = ${JSON.stringify(S[k])}.split('; '); return eval(L.join('; ')); })()`); await sleep(650);
  const Q = await page.evaluate(([W, H, sx, sb]) => { const o = [], T = document.querySelector('.trd'); if (!T || T.hidden) return o; for (const b of T.querySelectorAll('button,p,h3,h4')) { const q = b.getBoundingClientRect(), gr = b.closest('.trd-grid'); if (!q.width || gr) continue; const n = (b.textContent || b.getAttribute('aria-label') || '').slice(0, 24);
    if (q.left < sx - 1 || q.right > W - sx + 1 || q.top < 0 || q.bottom > H - sb + 1) o.push('hors écran : ' + n + ' ' + [q.left, q.top, q.right, q.bottom].map(Math.round)); if (b.tagName === 'BUTTON' && (q.width < 28 || q.height < 33)) o.push('petit : ' + n + ' ' + Math.round(q.width) + 'x' + Math.round(q.height)); if (b.tagName === 'H3' && b.scrollWidth > b.clientWidth + 1) o.push('coupé : ' + n); }
    const m = [...T.querySelector('.trd-mid').children].filter((e) => e.offsetHeight).map((e) => e.getBoundingClientRect()); for (let i = 1; i < m.length; i++) if (m[i].top < m[i - 1].bottom - 1) o.push('au milieu, ' + i + ' recouvre ' + (i - 1) + ' de ' + Math.round(m[i - 1].bottom - m[i].top) + ' px'); return o; }, [w, h, sx, sb]);
  if (typeof r === 'string' && r) Q.push(r); bad += Q.length; const say = await ev('app.dlg.src ? app.dlg.mode + " · " + app.dlg.full + " · [" + [...document.querySelectorAll(".trd-go")].map((b) => b.innerText.replace(/\\n/g, " / ")) + "]" : "fermé"');
  console.log(`${Q.length ? '✗' : '✓'} ${k} : ${say}${Q.length ? '\n    ' + Q.join('\n    ') : ''}`); await shot(page, `${out}_${k}.png`);
}
if (g.errors.length) { bad += g.errors.length; console.log('erreurs de la page :\n  ' + g.errors.slice(0, 6).join('\n  ')); }
await g.close(); console.log(`fait en ${((Date.now() - t0) / 1000).toFixed(0)} s`); process.exit(bad ? 2 : 0);
