#!/usr/bin/env node
// tools/pw/inv.mjs — L'inventaire et les compétences seuls, en une vingtaine de secondes : les vraies fenêtres, un vrai monde (graine 7),
// sans le rendu du jeu derrière. Photographie chaque situation, signale ce qui sort de l'écran et ce qui est trop petit pour un pouce.
//   node tools/pw/inv.mjs /tmp/inv [--size 844x390] [--safe 47,21] [--dpr 1] [--only 'sac|vide'] [--list]
// Situations : vide, poches, sac, plein, arme, fiche, bouclier, dague, deborde (gestes vérifiés), comp… La vraie partie : tools/pw/steps/inventaire.json.
import fs from 'fs';
import { launch, serve, shot, sleep } from './lib.mjs';
import { ROOT } from '../lib/repo.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; }, out = argv[0];
if (!out || out.startsWith('--')) { console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 6).join('\n')); process.exit(1); }
const [w, h] = opt('--size', '844x390').split('x').map(Number), [sx, sb] = opt('--safe', '47,21').split(',').map(Number), only = new RegExp(opt('--only', '.'));
const t0 = Date.now(), g = await launch({ w, h, dpr: +opt('--dpr', 1) }), { page } = g; await serve(page, ROOT);
const head = (fs.readFileSync(ROOT + '/www/index.html', 'utf8').match(/<style>[\s\S]*?<\/style>|<link rel="stylesheet"[^>]*>|<script type="importmap">[\s\S]*?<\/script>/g) || []).join('\n');
await page.route('http://g/inv.html', (r) => r.fulfill({ contentType: 'text/html', body: `<!doctype html><meta charset="utf-8">${head}<style>:root{--sat:0px;--sab:${sb}px;--sal:${sx}px;--sar:${sx}px}body{margin:0;background:linear-gradient(#6b5a44,#3a3026 60%,#2a241d)}</style><body></body>` }));
await page.goto('http://g/inv.html');
await page.evaluate(async () => {
  globalThis.ENCHANTIA_SEED = 7; const im = (m) => import('./src/' + m + '.js'), [SC, ST, GR, CO, UM, DI, KN, GS] = await Promise.all(['sim_core', 'state', 'grid', 'collide', 'ui_menus', 'disciplines', 'knack', 'gear_sets'].map(im));
  const s = ST.createWorldState(7); CO.installCollide(s, GR.getCell); SC.populateWorld(s, { name: 'Veilleur' }); SC.installSim(s); s.minute = 600;
  const app = (window.app = { state: s, hud: null }), me = s.playerIdx, E = s.ext[me]; window.DI = DI; window.KN = KN; window.ST = ST;
  window.hero = (o) => { for (const k of ['sets', 'seta', 'gp', 'bg', 'bt', 'vt', 'belt', 'nosac']) delete E[k]; E.kit = 2; Object.assign(E, { gear: { weapon: 'fists', armor: null }, inv: {}, ...o }); s.items = s.items.filter((x) => x.owner !== me); ST.setNpc(s, me, { copper: o.cu ?? 43 }); };
  window.skill = (L, pts) => { E.dx = L.map((l) => DI.xpFor(l) + 4 * l); E.dg = L[2] > 24 ? 1 << 8 : 0; E.points = pts; E.perks = ['hardy']; delete E.dw; };
  window.show = (n) => { UM.openWindow(app, null); UM.openWindow(app, n); };
  window.tap = (sel) => { const b = document.querySelector(sel); if (!b) return 'pas de ' + sel; const q = b.getBoundingClientRect(), o = { bubbles: true, pointerId: 1, clientX: q.x + q.width / 2, clientY: q.y + q.height / 2 }; b.dispatchEvent(new PointerEvent('pointerdown', o)); b.dispatchEvent(new PointerEvent('pointerup', o)); b.click(); return ''; };
  window.btn = (txt) => { const b = [...document.querySelectorAll('.win-body button')].find((q) => q.innerText.trim() === txt); if (!b) return 'pas de bouton ' + txt; b.click(); return 0; };
  window.armes = () => { const { L } = GS.setsOf.all(s, me); return [E.gear.weapon, E.gear.off || '-', ...L.map((x) => (x[0] || '') + '+' + (x[1] || ''))].join(' '); }; window.want = (ok, m) => ok ? 0 : m + ' : ' + armes();
  window.rich = { weapon: 'sword_iron', armor: 'gambeson_wood', off: 'shield_wood', head: 'helm_nasal', bag: 'pack' };
  window.full = { sword_iron: 1, gambeson_wood: 1, shield_wood: 1, helm_nasal: 1, pack: 1, bow_wood: 1, axe_steel: 1, arrow: 24, mail_iron: 1, dagger_bronze: 1, hatchet: 1, pickaxe: 1, bandage: 3, bread: 4, ale: 1, waterskin_3: 1, log: 8, ore_iron: 5, hide: 3, potion_mandrake_water: 2, honey: 1, torch: 2, key_4: 1, rope: 1 };
});
const S = { // ce qu'on fait avant la photo
  vide: ['inv', 'hero({ nosac: 1, cu: 0 })'], poches: ['inv', 'hero({ nosac: 1, gear: { weapon: "dagger_bronze", armor: null }, inv: { dagger_bronze: 1, bread: 2, bandage: 1, waterskin_1: 1, hide: 1 }, cu: 0 })', 'tap(\'[data-drag="hide"]\')'],
  sac: ['inv', 'hero({ gear: { ...rich }, inv: { ...full }, belt: ["bandage", "waterskin_4"] })', 'tap(\'[data-drag="mail_iron"]\')'],
  plein: ['inv', 'hero({ nosac: 1, bg: 1, gear: { ...rich, bag: "satchel" }, inv: { ...full, pack: 0, satchel: 1, mail_iron: 0 } })'],
  arme: ['inv', 'hero({ gear: { ...rich }, inv: { ...full } })', 'tap(\'[data-set="1"]\')'], fiche: ['inv', 'hero({ gear: { ...rich }, inv: { ...full } })', 'tap(\'[data-drag="axe_steel"]\')', 'tap(".dv-pic")'],
  // gestes : le bouclier à la ceinture ne chasse pas l'arc, la deuxième dague ne vide pas la main, le bonnet se voit, ce qui déborde se touche
  bouclier: ['inv', 'hero({ gear: { ...rich }, inv: { ...full } })', 'tap(\'[data-drag="shield_wood"]\')', 'btn("À la ceinture")', 'want(/bow_wood\\+( |$)/.test(armes()) && / - /.test(armes()), "arc chassé")'],
  dague: ['inv', 'hero({ gear: { weapon: "dagger_bronze", armor: null, bag: "pack" }, inv: { pack: 1, dagger_bronze: 2 } })', 'tap(\'.dv-grid [data-drag="dagger_bronze"]\')', 'btn("À la ceinture")', 'want(/^dagger/.test(armes()), "main vidée")'],
  deborde: ['inv', 'hero({ nosac: 1, bg: 1, bt: 1, gear: { ...rich, bag: "satchel" }, inv: { ...full, pack: 0, satchel: 1 } })', 'tap(".dv-f.over")', 'document.querySelector(".dv-pic") ? 0 : "ce qui déborde ne se touche pas"'],
  comp: ['disc', 'hero({}); skill([14, 5, 24, 3, 11, 9, 1], 1)'], maitre: ['disc', 'hero({}); skill([24, 5, 49, 3, 11, 9, 1], 0)'], exploit: ['disc', 'hero({}); skill([24, 5, 49, 3, 11, 9, 1], 0)', 'tap(\'.cp-row[data-d="2"]\')'],
  main: ['disc', 'hero({}); skill([14, 5, 24, 3, 11, 9, 1], 1)', 'tap(".cp-more")', 'document.querySelector(".cp-right").scrollTop = 400, 0'], corps: ['disc', 'hero({}); skill([14, 5, 24, 3, 11, 9, 1], 1)', 'tap(\'.cp-row[data-d="7"]\')']
};
let bad = 0;
for (const k of Object.keys(S).filter((x) => only.test(x))) {
  const [win, ...L] = S[k], Q = [], ev = (js) => page.evaluate((c) => (0, eval)(c), js); await ev(L[0] + '; 0'); await ev(`show("${win}"); 0`); await sleep(win === 'inv' ? 900 : 300);
  for (const c of L.slice(1)) { const r = await ev(c); if (typeof r === 'string' && r) Q.push(r); await sleep(360); }
  Q.push(...await page.evaluate(([W, H, sx, sb]) => { const o = [], T = document.querySelector('.win-body'); if (!T) return ['fenêtre fermée'];
    for (const b of T.querySelectorAll('button,p,b,small')) { const q = b.getBoundingClientRect(), n = (b.getAttribute('aria-label') || b.innerText || b.className).slice(0, 30).replace(/\n/g, ' '); if (!q.width || b.closest('.scroll,.dv-full,.cp-right,.dv-flat')) continue;
      if (q.left < sx - 1 || q.right > W - sx + 1 || q.bottom > H + 1) o.push('hors écran : ' + n + ' ' + [q.left, q.top, q.right, q.bottom].map(Math.round)); if (b.tagName === 'BUTTON' && !b.disabled && (q.width < 28 || q.height < 28)) o.push('petit : ' + n + ' ' + Math.round(q.width) + '×' + Math.round(q.height)); }
    return o; }, [w, h, sx, sb]));
  bad += Q.length; console.log(`${Q.length ? '✗' : '✓'} ${k}${Q.length ? '\n    ' + Q.slice(0, 12).join('\n    ') : ''}`); await shot(page, `${out}_${k}.png`);
}
if (g.errors.length) { bad += g.errors.length; console.log('erreurs de la page :\n  ' + g.errors.slice(0, 6).join('\n  ')); }
await g.close(); console.log(`fait en ${((Date.now() - t0) / 1000).toFixed(0)} s`); process.exit(bad ? 2 : 0);
