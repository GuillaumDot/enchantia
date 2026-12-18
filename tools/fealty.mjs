#!/usr/bin/env node
// tools/fealty.mjs — La fidélité dans un vrai monde (sim_core sous Node, voyageur nourri comme scripts/soak.mjs). À chaque relevé : qui
// sert qui (par lien : héros, maître, patron, chef, meute, officier, maire, roi, parent) et où en est chacun (dévoué, fidèle, hésitant,
// prêt à partir), les paliers franchis et les actes depuis le relevé précédent (départs, trahisons, désertions, coups d'État, défenses,
// vengeances), et quelques phrases entendues. --recruits N : le héros engage N habitants au départ (fidélité envers lui).
// Les recrues sont nourries comme le héros (il porte de quoi manger) ; --hungry les laisse à la gamelle vide (body.js : elles partent).
//   node tools/fealty.mjs [graine=7] [jours=20] [--every 5] [--recruits 3] [--hungry] [--lines] [--who 'chief|officer']
import { pathToFileURL } from 'url';
import { srcDir } from './lib/repo.mjs';

const imp = (m) => import(pathToFileURL(srcDir() + '/' + m + '.js').href);
const pos = process.argv.slice(2).filter((a, i, A) => !a.startsWith('--') && !(A[i - 1] || '').match(/^--(every|recruits|who)$/));
const opt = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const seed = +(pos[0] || 7) >>> 0, days = +(pos[1] || 20), every = +opt('--every', 5), hires = +opt('--recruits', 0), lines = process.argv.includes('--lines'), hungry = process.argv.includes('--hungry'), who = new RegExp(opt('--who', '.'));
globalThis.ENCHANTIA_SEED = seed; // la graine fixe les bourgs : posée avant de charger le jeu
const [core, state, grid, collide, town, F, FLN, combat] = await Promise.all(['sim_core', 'state', 'grid', 'collide', 'settlement', 'fealty', 'fealty_lines', 'combat'].map(imp));
const s = state.createWorldState(seed); collide.installCollide(s, grid.getCell); core.populateWorld(s, { name: 'Veilleur' }); core.installSim(s);
const TOWNS = town.SETTLEMENTS.filter((t) => t.r > 0), me = s.playerIdx;

function tend(hour) { // le voyageur de scripts/soak.mjs : nourri, il change de bourg toutes les deux heures ; ses recrues le suivent
  const n = state.getNpc(s, me); if (!(n.bitFlags & 1)) return;
  state.setNpc(s, me, { hunger: 40, thirst: 40, cold: 0, fatigue: 20, hp: n.maxHp });
  if (hour % 2 || !TOWNS.length) return;
  const t = TOWNS[((s.day * 12 + (hour >> 1)) >>> 0) % TOWNS.length];
  for (let r = t.r + 3; r < t.r + 30; r++) for (let k = 0; k < 8; k++) { const x = Math.round(t.x + Math.cos(k * 0.785) * r), y = Math.round(t.y + Math.sin(k * 0.785) * r); if (!s.blocked(x, y, me)) { state.setNpc(s, me, { gridX: x, gridY: y }); for (const i in s.ext) if (s.ext[i] && s.ext[i].follow) state.setNpc(s, +i, { gridX: x + 1, gridY: y, ...(hungry ? {} : { hunger: 40, thirst: 40 }) }); return; } }
}
if (hires) { // les plus proches adultes du bourg de départ
  const p = state.getNpc(s, me), L = [];
  for (let i = 0; i < s.npcCount; i++) { const n = state.getNpc(s, i); if (i === me || !(n.bitFlags & 1) || n.bitFlags & (256 | 4096) || (n.ageLife & 7) < 3 || F.liegeOf(s, i) && F.liegeOf(s, i).k === 'officer') continue; L.push([Math.hypot(n.gridX - p.gridX, n.gridY - p.gridY), i]); }
  L.sort((a, b) => a[0] - b[0]); s._fyc = null; for (const [, i] of L.slice(0, hires)) { const e = s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 }); e.follow = 1; e.hired = s.day; state.setNpc(s, i, { faction: 0, bitFlags: state.getNpc(s, i).bitFlags & ~512, loyalty: 150 }); }
}

const acts = {}, steps = {}, heard = [];
function listen(ev) {
  for (const e of ev) {
    if (e.t === 'fealty') { const k = `${e.bond}:${e.was}>${e.k}`; steps[k] = (steps[k] | 0) + 1; if (lines && heard.length < 400) { const t = FLN.stepLine(s, e); if (t) heard.push(`[${e.bond} ${e.why || '-'}] ${t}`); } }
    else if (e.t === 'fealty_act') acts[e.k] = (acts[e.k] | 0) + 1;
    else if (e.t === 'desert') acts.desert_all = (acts.desert_all | 0) + 1;
    else if (e.t === 'body' && e.k === 'mate_left') acts.starved = (acts.starved | 0) + 1; // body.js : la recrue affamée s'en va
    else if (e.t === 'mate_quit') acts.homesick = (acts.homesick | 0) + 1; // mate_past.js : le métier d'avant la rappelle
    else if (e.t === 'mate_say' && lines && heard.length < 400 && /^(Je m'en|Tu as tué|Ne touche|C'est moi|Sans solde|Je quitte)/.test(e.text)) heard.push(`[acte] ${e.text}`);
  }
}
function report() {
  const B = {};
  for (let i = 0; i < s.npcCount; i++) {
    const L = F.liegeOf(s, i); if (!L) continue; const v = F.fealtyOf(s, i), c = B[L.k] || (B[L.k] = { n: 0, sum: 0, devoted: 0, faithful: 0, wavering: 0, leaving: 0 });
    c.n++; c.sum += v; c[F.standOf(v)]++;
  }
  console.log(`\njour ${s.day} : ${Object.values(B).reduce((a, c) => a + c.n, 0)} êtres servent quelqu'un`);
  for (const [k, c] of Object.entries(B).filter(([k]) => who.test(k)).sort((a, b) => b[1].n - a[1].n)) console.log(`  ${k.padEnd(8)} ${String(c.n).padStart(4)}  moy ${Math.round(c.sum / c.n)}  dévoués ${c.devoted} · fidèles ${c.faithful} · hésitants ${c.wavering} · prêts à partir ${c.leaving}`);
  const st = Object.entries(steps).filter(([k]) => who.test(k.split(':')[0])).sort((a, b) => b[1] - a[1]).slice(0, 10);
  if (st.length) console.log('  paliers : ' + st.map(([k, n]) => `${k} ${n}`).join(' · '));
  if (Object.keys(acts).length) console.log('  actes : ' + Object.entries(acts).map(([k, n]) => `${k} ${n}`).join(' · '));
  for (const k in steps) delete steps[k]; for (const k in acts) delete acts[k];
  if (lines && heard.length) { for (const t of [...new Set(heard)].slice(0, 12)) console.log('    « ' + t + ' »'); heard.length = 0; }
}

const d0 = s.day, t0 = Date.now(); report();
while (s.day < d0 + days) {
  const clk = core.simTick(s); listen(state.drainSimEvents(s));
  if (s.combat) { let g = 0; while (s.combat && g++ < 5000) combat.runAiTurn(s, s.combat.slots[s.combat.turn]); listen(state.drainSimEvents(s)); }
  if (clk && s.minute % 60 === 0) tend((s.minute / 60) | 0);
  if (clk === 2 && (s.day - d0) % every === 0) report();
}
if ((s.day - d0) % every) report();
console.log(`\n${days} jours en ${((Date.now() - t0) / 1000).toFixed(0)} s`);
