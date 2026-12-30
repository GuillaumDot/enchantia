#!/usr/bin/env node
// tools/annonces.mjs — Ce que le bandeau écrit à un flâneur : le monde complet et les vrais modules d'effets (feed*Fx) sous Node, avec un faux
// bandeau qui note chaque phrase. Il va de bourg en bourg par la route, sans quête, sans patron, sans toit : presque tout ce qui s'affiche est de trop.
// Compte les phrases, par jour et par type d'événement. Pour comparer : --root <arbre de main> (git worktree add /tmp/ancien origin/main).
//   node tools/annonces.mjs [graine=7] [jours=3] [--root arbre] [--verbose] [--home : il a sa maison au premier bourg]
import path from 'path';
import fs from 'fs';
import { pathToFileURL } from 'url';
import { ROOT } from './lib/repo.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; }, num = argv.filter((a, i) => /^\d+$/.test(a) && argv[i - 1] !== '--root').map(Number);
const seed = (num[0] ?? 7) >>> 0, days = num[1] ?? 3, src = path.join(path.resolve(opt('--root', ROOT)), 'www', 'src'), loud = argv.includes('--verbose'); globalThis.ENCHANTIA_SEED = seed;
// une page vide : tout élément accepte tout, l'horloge du bandeau suit le monde (1 minute de jeu = 1 s)
let clock = 0; const el = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'classList' ? { add() {}, remove() {}, toggle() {}, contains: () => false } : k === 'length' ? 0 : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : k in t ? t[k] : el()), set: () => true, apply: () => el() });
const imp = (m) => import(pathToFileURL(path.join(src, m + '.js')).href), core = await imp('sim_core'), [state, grid, collide, town, inn] = await Promise.all(['state', 'grid', 'collide', 'settlement', 'boss'].map(imp));
const FEED = []; for (const [m, f] of [['ui_society', 'feedSocietyFx'], ['world_fx', 'feedWorldFx'], ['bar_fx', 'feedBarFx'], ['ward_fx', 'feedWardFx'], ['night_fx', 'feedNightFx'], ['stealth_fx', 'feedStealthFx'], ['home_fx', 'feedHomeFx'], ['pick_fx', 'feedPickFx'], ['way_fx', 'feedWayFx'], ['raise_fx', 'feedWorksFx'], ['moot_fx', 'feedMootFx']]) FEED.push([m, (await imp(m))[f]]);
const night = (await imp('night_fx')).stepNightFx, crisis = /'crisis'/.test(fs.readFileSync(path.join(src, 'main.js'), 'utf8'));
globalThis.document = el(); globalThis.window = globalThis; globalThis.innerWidth = 844; globalThis.innerHeight = 390; globalThis.addEventListener = globalThis.removeEventListener = () => {}; globalThis.requestAnimationFrame = () => 0; globalThis.performance.now = () => clock;
const s = state.createWorldState(seed); collide.installCollide(s, grid.getCell); core.populateWorld(s, { name: 'Veilleur' }); core.installSim(s);
const me = s.playerIdx, N = {}, T = town.SETTLEMENTS.filter((t) => t.r > 0), H = T[0]; T.sort((a, b) => Math.hypot(a.x - H.x, a.y - H.y) - Math.hypot(b.x - H.x, b.y - H.y)); const tour = [T[0], T[1], T[0], T[2]].filter(Boolean);
if (argv.includes('--home')) (s.soc || (s.soc = { rep: {}, law: {}, cr: [], ev: [], ru: [], hot: {}, seen: {}, k: 0, ash: 0 })).own = [T[0].x, T[0].y];
const out = [], by = new Map(); let now = [], who = '';
const toast = { classList: { add() {}, remove() {}, contains: () => false }, set textContent(v) { if (v) out.push([s.day, s.minute | 0, who, v, now.map((e) => e.t + (e.k ? ':' + e.k : ''))]); }, get textContent() { return ''; }, replaceChildren() {} };
const app = { state: s, hud: { toast }, ctx: { entityMeshes: new Map(), barks: null, scene: el(), camera: el(), time: 0, tier: 1 }, creating: true };
const t0 = Date.now(), day0 = s.day, end = days * 1440; let k = 0, stay = 0, broke = new Set();
for (let m = 0; m < end; m++) {
  const n = state.getNpc(s, me, N), to = tour[k % tour.length], dx = to.x - n.gridX, dy = to.y - n.gridY; let x = n.gridX, y = n.gridY;
  const go = () => { x += Math.sign(to.x - x) * Math.min(2, Math.abs(to.x - x)); y += Math.sign(to.y - y) * Math.min(2, Math.abs(to.y - y)); };
  if (Math.abs(dx) + Math.abs(dy) > 3) { go(); for (let j = 0; j < 12 && inn.roomAt(x, y); j++) go(); } else if (++stay > 200) { stay = 0; k++; } // trois heures au bourg, puis la route
  state.setNpc(s, me, { gridX: x, gridY: y, hunger: 40, thirst: 40, cold: 30, fatigue: 20, hp: n.maxHp || 50, bitFlags: n.bitFlags & ~64 }); if (s.combat) s.combat = null; s.arrest = null;
  for (let i = 0; i < 10; i++) core.simTick(s); clock += 1000; now = state.drainSimEvents(s);
  for (const [m2, f] of FEED) { who = m2; try { f(app, now); } catch (e) { broke.add(m2 + ' : ' + e.message.slice(0, 80)); } }
  who = 'night_fx'; try { if (m % 10 === 0) night(app); } catch (e) { broke.add('nuit : ' + e.message.slice(0, 80)); }
  who = 'main'; if (crisis) for (const e of now) if (e.t === 'crisis') toast.textContent = e.crisis;
}
for (const [, , w, l] of out) { const q = by.get(w) || by.set(w, { n: 0, ex: new Map() }).get(w), f = l.replace(/[A-ZÉÈ][\wéèêàçïîôû'-]+/g, '…').replace(/\d+/g, '#'); q.n++; if (!q.ex.has(f)) q.ex.set(f, [0, l]); q.ex.get(f)[0]++; }
console.log(`graine ${seed}, ${days} jours (J${day0} à J${s.day}), ${argv.includes('--home') ? 'une maison à ' + T[0].name : 'sans attache'} : ${out.length} phrases, ${(out.length / days).toFixed(1)} par jour (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
for (const [w, q] of [...by].sort((a, b) => b[1].n - a[1].n)) { console.log(`  ${w} : ${q.n}`); for (const [c, l] of [...q.ex.values()].sort((a, b) => b[0] - a[0]).slice(0, loud ? 99 : 6)) console.log(`     ${String(c).padStart(3)} × ${l.slice(0, 150)}`); }
if (broke.size) console.log('  modules qui ont planté dans la fausse page : ' + [...broke].join(' ; '));
process.exit(0);
