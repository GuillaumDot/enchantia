#!/usr/bin/env node
// tools/regard.mjs — Relire le premier regard sans navigateur : pour chaque habitant d'un bourg, ce qu'il dégage (presence.js), sa peur,
// sa fierté, son courage (mettle.js), ce qu'il pense du héros au premier coup d'œil (impress.js : élan, score, raisons, réplique), son
// accueil (disposition.js), sa réponse à « Comment me trouves-tu ? », le prix qu'il fait ; puis, en marchant dans le bourg, les
// réactions de la rue (regards.js : s'incliner, toiser, cracher, reculer, répliquer ; acclaim.js : acclamer, remercier, féliciter) et ce
// que les passants se disent les uns des autres (npc_cross, k 'look').
//   node tools/regard.mjs [bourg=brumeval] [--seed 7] [--n 10] [--hours 9] [--walk 3] [--hero rags|rich|plates|bloody] [--days-dirty 0]
//   --pairs N : N regards entre habitants (qui juge qui : élan dominant et raisons) ; --only guard|… : un métier.
import { pathToFileURL } from 'url';
import { srcDir } from './lib/repo.mjs';

const imp = (m) => import(pathToFileURL(srcDir() + '/' + m + '.js').href);
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const seed = +opt('--seed', 7) >>> 0; globalThis.ENCHANTIA_SEED = seed;
const [core, state, grid, collide, town, DW, PR, IM, SAY, MT, DI, IL, NN, LO] = await Promise.all(['sim_core', 'state', 'grid', 'collide', 'settlement', 'data_world', 'presence', 'impress', 'impress_say', 'mettle', 'disposition', 'interact_look', 'npc_names', 'npc_look'].map(imp));
const s = state.createWorldState(seed); collide.installCollide(s, grid.getCell); core.populateWorld(s, { name: 'Veilleur' }); core.installSim(s);
const FL = DW.MATH_CAPS.FLAGS, me = s.playerIdx, q = (argv[0] && !argv[0].startsWith('--') ? argv[0] : 'brumeval').toLowerCase();
const T = town.SETTLEMENTS.find((t) => t.key === q || String(t.id) === q || (t.name || '').toLowerCase().includes(q));
if (!T) { console.error('bourg inconnu : ' + q + ' (voir : node tools/map.mjs find)'); process.exit(1); }
const run = (min) => { const until = s.day * 1440 + s.minute + min; const out = []; while (s.day * 1440 + s.minute < until) { core.simTick(s); out.push(...(state.drainSimEvents(s) || [])); if (s.combat) s.combat = null; } return out; };
run(60 * +opt('--hours', 9));
const hero = opt('--hero', ''), he = s.ext[me] || (s.ext[me] = {}), dd = +opt('--days-dirty', 0);
if (hero === 'rich') { state.setNpc(s, me, { copper: 2000, esteem: 160 }); he.gear = { ...(he.gear || {}), armor: 'robe_velvet', weapon: 'sword_steel' }; }
else if (hero === 'plates') { he.gear = { ...(he.gear || {}), armor: 'armor_plate', weapon: 'sword_steel' }; state.setNpc(s, me, { level: 12 }); }
else if (hero === 'bloody') { state.setNpc(s, me, { injuryFlags: 32 }); }
if (dd) he.wd = s.day - dd; else if (hero && hero !== 'rags') he.wd = s.day;
s._pz = null; s._im = null;
const role = (i) => LO.npcRole(state.getNpc(s, i), s.ext[i]), nm = (i) => (i === me ? 'le héros' : NN.personOf(s, i).first);
const only = opt('--only', ''), L = [];
for (let i = 0; i < s.npcCount; i++) { const x = state.getNpc(s, i); if (i === me || !(x.bitFlags & FL.ALIVE) || x.bitFlags & FL.BEAST || (x.ageLife & 7) < 2) continue; if ((s.ext[i] || {}).town !== T.id && Math.max(Math.abs(x.gridX - T.x), Math.abs(x.gridY - T.y)) > T.r + 6) continue; if (only && role(i) !== only) continue; L.push(i); }
const P0 = PR.presenceOf(s, me), M0 = MT.mettleOf(s, me);
console.log(`${T.name} (graine ${seed}, jour ${s.day} ${String((s.minute / 60) | 0).padStart(2, '0')} h), héros ${hero || 'de départ'} : ${SAY.presenceLines(P0, true).join(' ; ')} ; crasse ${P0.dirt.toFixed(2)} ; peur ${M0.fear} fierté ${M0.pride} cran ${M0.grit}`);
const f2 = (v) => (+v).toFixed(2);
for (const i of L.slice(0, +opt('--n', 10))) {
  const x = state.getNpc(s, i), P = PR.presenceOf(s, i), M = MT.mettleOf(s, i, P.role);
  state.setNpc(s, me, { gridX: x.gridX + 1, gridY: x.gridY });
  const I = IM.impressOf(s, i, me), d = DI.dispositionOf(s, i), tk = (await imp('hero_traits')).traitsOf(s, i).temper.k;
  console.log(`\n#${i} ${NN.personOf(s, i).full} — ${P.role}${P.trade && P.trade !== P.role ? '/' + P.trade : ''}, ${tk} · mise ${f2(P.w)} crasse ${f2(P.dirt)} ${P.tex} accord ${f2(P.acc)} · force ${f2(P.might)} charme ${f2(P.charm)} savoir ${f2(P.lore)} agilité ${f2(P.agile)} rang ${f2(P.status)}${P.arm >= 2 ? ' · arme ' + P.wname + (P.wsrc ? ' (' + P.wsrc + ')' : '') : ''}`);
  console.log(`  peur ${M.fear} fierté ${M.pride} cran ${M.grit}${M.k ? ' -> ' + M.k : ''}${MT.mettleLine(M, P.fem) ? ' : ' + MT.mettleLine(M, P.fem) : ''}`);
  console.log(`  regard : ${I.k || '—'} (score ${I.score} ; like ${I.like} resp ${I.resp} fear ${I.fear} envy ${I.envy} scorn ${I.scorn}) ${I.why.map((w) => w.join(':')).join(' ')}`);
  console.log(`  fiche  : ${SAY.regardText(I, P.fem)}`);
  console.log(`  accueil: ${d.k}${d.line ? ' « ' + d.line.replace('{n}', NN.personOf(s, i).first) + ' »' : ''}`);
  console.log(`  avis   : ${SAY.lookAnswer(s, i).text}   prix ×${IL.lookPrice(s, i)}`);
}
const pairs = +opt('--pairs', 0);
if (pairs) {
  console.log(`\nRegards entre habitants (${pairs}) :`);
  let k = 0;
  for (let a = 0; a < L.length && k < pairs; a++) for (let b = 0; b < L.length && k < pairs; b++) {
    if (a === b) continue; const I = IM.impressOf(s, L[a], L[b]); if (!I || !I.k || I[I.k] < IM.IMP.strong) continue;
    console.log(`  ${nm(L[a])} (${role(L[a])}) -> ${nm(L[b])} (${role(L[b])}) : ${I.k} ${I[I.k]} ${I.why.slice(0, 3).map((w) => w[0]).join(',')} « ${SAY.remarkOf(s, L[a], L[b], I)} »`); k++;
  }
}
const walk = +opt('--walk', 3);
if (walk) {
  console.log(`\nDans la rue (${walk} h, le héros va d'un habitant à l'autre) :`);
  const seen = new Set(), cx = [];
  for (let h = 0; h < walk * 6; h++) {
    const t = L[(h * 7) % L.length], x = state.getNpc(s, t); state.setNpc(s, me, { gridX: x.gridX + 2, gridY: x.gridY + 1 });
    for (const ev of run(10)) if (ev.t === 'cross' && ev.k === 'look') cx.push(ev);
    for (const r of (s.rgs && s.rgs.log) || []) { if (seen.has(r)) continue; seen.add(r); console.log(`  ${String((s.minute / 60) | 0).padStart(2, '0')} h ${nm(r[1])} (${role(r[1])}) ${r[3]} -> ${nm(r[2])} [${r[4]}]${r[5] ? ' « ' + r[5] + ' »' : ''}`); }
  }
  for (const ev of cx.slice(0, 12)) console.log(`  causerie : ${nm(ev.a)} -> ${nm(ev.b)} : ${ev.line}  /  ${ev.reply}`);
}
