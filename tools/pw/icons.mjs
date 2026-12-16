#!/usr/bin/env node
// tools/pw/icons.mjs — Planche des icônes peintes (ui_icons.js) avec leur nom français (inventory.itemInfo), pour juger un dessin.
//   node tools/pw/icons.mjs planche.png                         toutes les armes, armures, boucliers et coiffes
//   node tools/pw/icons.mjs planche.png --only 'falchion|helm_'   clés retenues (regex sur la clé)
//   node tools/pw/icons.mjs planche.png --mat steel --cols 8 --size 72 --dpr 2
// Une clé par matière n'est montrée qu'une fois (la première trouvée), teinte = --mat si elle existe pour cette forme.
import { launch, serve, shot } from './lib.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); if (i < 0) return d; const v = argv[i + 1]; argv.splice(i, 2); return v; };
const ONLY = opt('--only', ''), MAT = opt('--mat', 'iron'), COLS = +opt('--cols', 8), SIZE = +opt('--size', 64), DPR = +opt('--dpr', 2), out = argv[0] || 'icones.png';
const g = await launch({ w: COLS * (SIZE + 56), h: 400, dpr: DPR, touch: false });
await serve(g.page, undefined, (p) => (p === '/__icons.html' ? { body: '<!doctype html><meta charset="utf-8"><body style="margin:0;background:#2a2018"></body>' } : null));
await g.page.goto('http://g/__icons.html');
const h = await g.page.evaluate(async ([ONLY, MAT, COLS, SIZE]) => {
  const I = await import('./src/ui_icons.js'), V = await import('./src/inventory.js'), G = await import('./src/data_gear.js'), A = await import('./src/arms.js');
  const seen = new Set(), keys = [], re = ONLY ? new RegExp(ONLY) : null;
  const add = (k) => { const info = V.itemInfo(k), id = info.icon + ''; if (seen.has(id) || (re && !re.test(k))) return; seen.add(id); keys.push(k); };
  const prefer = (M) => { const by = {}; for (const k in M) { const b = M[k].form || M[k].base; if (!by[b] || M[k].mat === MAT) by[b] = k; } return Object.values(by); };
  prefer(G.WEAPON_MATRIX).forEach(add); prefer(G.ARMOR_MATRIX).forEach(add); Object.keys(A.HELMS).map((k) => 'helm_' + k).forEach(add);
  const root = document.createElement('div'); root.style.cssText = `display:grid;grid-template-columns:repeat(${COLS},${SIZE + 56}px);gap:6px;padding:10px;font:12px sans-serif;color:#e8dcc0`;
  for (const k of keys) {
    const info = V.itemInfo(k), c = document.createElement('div'); c.style.cssText = 'display:flex;flex-direction:column;align-items:center;text-align:center';
    c.innerHTML = `<div style="font-size:${SIZE}px;line-height:1;background:#3a2c20;border-radius:8px;padding:4px">${I.iconSvg(info.icon, info.mat)}</div><div>${info.label}</div>`;
    if (!I.iconArt(info.icon)) c.style.outline = '2px solid red'; // pas de dessin : caisse
    root.appendChild(c);
  }
  document.body.appendChild(root); return root.getBoundingClientRect().height + 20;
}, [ONLY, MAT, COLS, SIZE]);
await g.page.setViewportSize({ width: COLS * (SIZE + 62) + 20, height: Math.ceil(h) });
console.log(await shot(g.page, out), g.errors.length ? g.errors : '');
await g.close();
