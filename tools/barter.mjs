#!/usr/bin/env node
// tools/barter.mjs — Les échanges entre habitants, mesurés : ventes, trocs, dons, prêts, prêts rendus, refus, tuyaux, par jour et par
// objet ; ce qu'on rapporte chez soi, ce que deviennent les courses (swap, peddle, repay, fair), qui a encore un prêt sur les bras.
// Monde complet sous Node (sim_core), voyageur nourri. Sert à régler barter_*.js : assez pour qu'on en voie, pas au point d'inonder.
//   node tools/barter.mjs [graine=7] [jours=4] [--say 30]        --say N : N échanges et tuyaux relus, tirés au fil des jours
//   node tools/barter.mjs 7 2 --only lend,back,tip --say 40      les répliques d'un genre (sell, swap, gift, lend, back, no, dear, late, tip)
import { pathToFileURL } from 'url';
import { srcDir } from './lib/repo.mjs';

const imp = (m) => import(pathToFileURL(srcDir() + '/' + m + '.js').href);
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; }, pos = argv.filter((a, i) => !a.startsWith('--') && !(argv[i - 1] || '').startsWith('--'));
const seed = +(pos[0] || 7) >>> 0, days = +(pos[1] || 4), say = +opt('--say', 0), only = opt('--only', '').split(',').filter(Boolean); globalThis.ENCHANTIA_SEED = seed;
const [core, state, grid, collide, combat, NN, LV] = await Promise.all(['sim_core', 'state', 'grid', 'collide', 'combat', 'npc_names', 'livelihood'].map(imp));
const s = state.createWorldState(seed); collide.installCollide(s, grid.getCell); core.populateWorld(s, { name: 'Veilleur' }); core.installSim(s);
const KIND = new Set(['sell', 'swap', 'gift', 'lend', 'back', 'no', 'dear', 'late', 'tip']), D = [], items = {}, plans = {}, ends = {}, tips = {}, lines = [], who = new Set(), pairs = {}, d0 = s.day;
const nm = (i) => `${NN.personOf(s, i).first} (${LV.tradeOf(s, i) || '?'})`, bump = (o, k, n = 1) => { o[k] = (o[k] || 0) + n; };
const day = () => D[s.day - d0] || (D[s.day - d0] = {});
while (s.day < d0 + days) {
  core.simTick(s);
  for (const e of state.drainSimEvents(s) || []) {
    if (e.t === 'cross') { const g = KIND.has(e.k) ? e.k : 'chat'; bump(day(), g); if (g !== 'chat' && (!only.length || only.includes(g))) lines.push(`j${s.day} ${String((s.minute / 60) | 0).padStart(2, '0')}h ${g.padEnd(5)} ${nm(e.a)} : « ${e.line} »  ${nm(e.b)} : « ${e.reply} »`); }
    else if (e.t === 'npc_trade') { bump(day(), e.item ? 'trade' : 'pay'); if (e.item) { bump(items, 'vente ' + e.item, e.n); who.add(e.idx); who.add(e.from); bump(pairs, `${LV.tradeOf(s, e.idx)}>${LV.tradeOf(s, e.from)}`); } }
    else if (e.t === 'gift' && e.why) { bump(items, e.why + ' ' + e.item, e.n); who.add(e.idx); who.add(e.from); } else if (e.t === 'barter') { bump(items, `troc ${e.give}/${e.take}`); who.add(e.a); who.add(e.b); }
    else if (e.t === 'tip') bump(tips, e.k); else if (e.t === 'debt') bump(day(), 'debt');
    else if (e.t === 'mind' && /^(swap|peddle|repay|fair|sell|market)$/.test(e.k)) bump(plans, e.k); else if (e.t === 'mind_end' && /^(swap|peddle|repay|fair)$/.test(e.k)) bump(ends, e.k + (e.ok ? ' ok' : ' raté:' + e.at));
  }
  if (s.combat) { let g = 0; while (s.combat && g++ < 5000) combat.runAiTurn(s, s.combat.slots[s.combat.turn]); }
  const p = s.playerIdx, x = state.getNpc(s, p); if (x.bitFlags & 1) state.setNpc(s, p, { hunger: 40, thirst: 40, cold: 0, fatigue: 20, hp: x.maxHp });
}
const cols = ['sell', 'swap', 'gift', 'lend', 'back', 'no', 'dear', 'late', 'tip', 'chat', 'trade', 'pay', 'debt'], top = (o, n = 24) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${k} ${v}`).join(', ');
console.log(`graine ${seed}, ${days} jours\njour  ${cols.map((c) => c.padStart(6)).join('')}`);
D.forEach((d, k) => console.log(String(d0 + k).padStart(4) + '  ' + cols.map((c) => String(d[c] || 0).padStart(6)).join('')));
let loans = 0, old = 0; s.ext.forEach((e) => { for (const r of (e && e.ln) || []) { loans++; if (r[5]) old++; } });
console.log(`gens qui ont échangé : ${who.size} ; prêts en cours : ${loans} (${old} en retard)\nobjets : ${top(items, 40)}\nqui vend à qui : ${top(pairs)}\ntuyaux : ${top(tips)}\nbuts : ${top(plans)} | fins : ${top(ends)}`);
if (say) { const st = Math.max(1, lines.length / say); for (let i = 0; i < lines.length; i += st) console.log(lines[Math.floor(i)]); }
