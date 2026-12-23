#!/usr/bin/env node
// tools/pw/hudstill.mjs — Les touches de combat seules, en quelques secondes : le vrai HUD (ui_hud, ui_thumb, ui_ap, vraies feuilles de style)
// posé sur une image fixe, sans monde ni partie, pour régler une place, une taille, une couleur. Signale tout ce qui se chevauche ou sort de l'écran.
//   node tools/pw/hudstill.mjs /tmp/still [--bg capture.png] [--size 812x375] [--safe 50,21] [--dpr 2]
// Situations : contact, loin, pres (s'approcher), case (visée), doigt (sur la garde), peu (2 PA), garde (12 PA), fin (1 PA), tout (volet), autre.
// La vraie partie reste à jouer ensuite : tools/pw/hud.mjs.
import fs from 'fs';
import { launch, serve, shot, sleep, cover } from './lib.mjs';
import { ROOT } from '../lib/repo.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; }, out = argv[0];
if (!out || out.startsWith('--')) { console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 7).join('\n')); process.exit(1); }
const [w, h] = opt('--size', '812x375').split('x').map(Number), [sx, sb] = opt('--safe', '50,21').split(',').map(Number), bg = opt('--bg'), only = new RegExp(opt('--only', '.'));
const g = await launch({ w, h, dpr: +opt('--dpr', 1) }), { page } = g; await serve(page, ROOT);
await page.route('http://g/still.html', (r) => r.fulfill({ contentType: 'text/html', body: `<!doctype html>${(fs.readFileSync(ROOT + '/www/index.html', 'utf8').match(/<style>[\s\S]*?<\/style>|<link rel="stylesheet"[^>]*>/g) || []).join('')}
<style>:root{--sat:0px;--sab:${sb}px;--sal:${sx}px;--sar:${sx}px}body{margin:0;background:#3a4030 ${bg ? `url(data:image/png;base64,${fs.readFileSync(bg).toString('base64')}) center / cover` : ''}}</style><body class="diorama"><div id="hud"></div>` }));
await page.goto('http://g/still.html');
await page.evaluate(async () => {
  const H = await import('./src/ui_hud.js'), A = await import('./src/ap_plan.js'), T = await import('./src/ui_tactics.js'); window.H = H; const hud = (window.hud = H.initHud(document.getElementById('hud'), {}));
  const log = document.createElement('div'); log.className = 'cbt on'; log.innerHTML = '<div class="cbt-init"><span class="cbt-round">Tour 2</span><div class="cbt-chip me now"><b>Vous</b><i style="width:80%"></i></div><div class="cbt-chip foe"><b>Bandit</b><i style="width:60%"></i></div></div>'; hud.root.appendChild(log); const jr = document.createElement('div'); jr.className = 'cbt-log'; jr.innerHTML = '<div class="cbt-l me">Vous touchez Bandit au bras gauche : 12</div><div class="cbt-l foe">Bandit vous touche : 7</div>'; hud.portraits[0].parentNode.appendChild(jr); // sa vraie place : ui_combat.js
  const base = (strike, more = []) => [strike, { key: 'guard', grp: 'guard', label: 'Parade', ap: 2, icon: 'ui_order_guard', tip: '−20 pour vous toucher' }, { key: 'talk:bluff', grp: 'voice', best: true, near: true, label: 'Intimider', ap: 2, hit: 44, icon: 'icon_wait' }, ...more, { key: 'shove', grp: 'shove', label: 'Pousser', ap: 3, hit: 58, icon: 'ui_order_flank', tip: 'Dans le feu, l\'eau ou contre un mur : il le paie' }, { key: 'use', grp: 'use', label: 'Utiliser', ap: 2, icon: 'icon_bag', tip: 'L\'objet rapide' }];
  const S = (label, ap, hit) => ({ key: 'attack', grp: 'strike', label, ap, hit, icon: 'ui_order_attack' }), go = { key: 'go', grp: 'go', label: 'Avancer', ap: 4, css: T.combatActions.walk };
  window.show = (k) => { const P = { strike: 3, kept: 2, goal: null, aimed: false, legend: T.combatActions.legend };
    const V = { contact: [10, base(S('Frapper', 3, 72)), P], loin: [10, base(S('Aller frapper', 7)), P], pres: [4, base(S('S\'approcher', 4)), { ...P, far: true }], case: [10, [go, ...base(S('Aller frapper', 7))], { ...P, goal: { ap: 4, left: 6, all: 4, done: true } }], doigt: [7, base(S('Frapper', 3, 72)), P],
      peu: [2, base({ ...S('Frapper', 3, 72) }), P], garde: [12, base(S('Frapper', 3, 31)), P], fin: [1, base(S('Frapper', 3, 72)), { ...P, kept: 1 }], tout: [7, base(S('Frapper', 3, 72)), P], autre: [0, base(S('Frapper', 3)), P] }[k];
    document.querySelectorAll('.vx').forEach((e) => e.remove()); hud.vx = null; if (hud.apx) hud.apx.hot = null; const v = { inCombat: true, ap: V[0], actions: V[1], plan: V[2], mine: k !== 'autre', undo: k === 'case', day: 1, minute: 600, weather: '☀', party: [{ name: 'Aldric', hp: 80, maxHp: 100 }] };
    H.updateHud(hud, v); if (k === 'doigt') { hud.apx.hot = V[1][1]; H.updateHud(hud, v); } if (k === 'tout') hud.th.all.click(); };
});
let bad = 0;
for (const k of ['contact', 'loin', 'pres', 'case', 'doigt', 'peu', 'garde', 'fin', 'tout', 'autre'].filter((x) => only.test(x))) {
  await page.evaluate((k) => window.show(k), k); await sleep(750); const c = await cover(page); console.log(`${await shot(page, `${out}_${k}.png`)}   interface ${c.all} % de l'écran, ${c.mid} % du centre`);
  const hits = await page.evaluate(([w, h]) => { const L = [...document.querySelectorAll('.th-b, .th-l, .th-p, .th-c, .th-all, .th-fin, .th-fin span, .hud-undo, .apb, .cbt-log, .hud-order, .cbt-init, .hud-hero')].map((e) => [e, e.getBoundingClientRect()]).filter(([e, r]) => r.width && getComputedStyle(e).visibility !== 'hidden'), R = [];
    const n = (e) => (e.className || e.tagName) + (e.textContent ? ' « ' + e.textContent.slice(0, 18) + ' »' : '');
    for (let i = 0; i < L.length; i++) { const [a, p] = L[i]; if (p.left < 0 || p.right > w || p.top < 0 || p.bottom > h) R.push('hors écran : ' + n(a));
      for (let j = i + 1; j < L.length; j++) { const [b, q] = L[j]; if (a.contains(b) || b.contains(a) || a.parentNode === b.parentNode && /th-[lpc]/.test(a.className)) continue; const ox = Math.min(p.right, q.right) - Math.max(p.left, q.left), oy = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top); const disc = (e) => /th-b|th-all|th-fin|hud-undo/.test(e.className), far = disc(a) && disc(b) && Math.hypot((p.left + p.right - q.left - q.right) / 2, (p.top + p.bottom - q.top - q.bottom) / 2) >= (p.width + q.width) / 2; /* deux ronds : l'écart des centres */ if (ox > 2 && oy > 2 && !far) R.push(`${n(a)} × ${n(b)} : ${ox | 0} × ${oy | 0} px`); } } return R; }, [w, h]);
  if (k !== 'tout') { bad += hits.length; for (const t of hits) console.log('  ✗ ' + t); }
}
if (g.errors.length) console.log('erreurs de la page :\n  ' + g.errors.join('\n  ')); await g.close();
console.log(bad ? `${bad} chevauchement(s)` : 'rien ne se chevauche'); process.exit(g.errors.length ? 2 : 0);
