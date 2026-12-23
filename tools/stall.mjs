#!/usr/bin/env node
// tools/stall.mjs — Les étals comme stands de vente, mesurés sur un monde complet sous Node : heures tenues, qui les tient, clients
// servis au comptoir, ce qui se vend, ce qui reste sur l'étal, et combien d'affaires se font encore loin d'un comptoir.
//   node tools/stall.mjs [graine=7] [jours=3] [--at 40,52]   --at : le héros se tient là (les gens marchent vraiment) ; sinon chez lui
//   node tools/stall.mjs 7 1 --log 40                        les 40 premières affaires au comptoir, avec l'heure et le contenu
import { pathToFileURL } from 'url';
import { srcDir } from './lib/repo.mjs';

const imp = (m) => import(pathToFileURL(srcDir() + '/' + m + '.js').href);
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; }, pos = argv.filter((a, i) => !a.startsWith('--') && !(argv[i - 1] || '').startsWith('--'));
const seed = +(pos[0] || 7) >>> 0, days = +(pos[1] || 3), log = +opt('--log', 0), at = opt('--at', ''); globalThis.ENCHANTIA_SEED = seed;
const [core, state, grid, collide, combat, NN, LV, SS, SK, SG] = await Promise.all(['sim_core', 'state', 'grid', 'collide', 'combat', 'npc_names', 'livelihood', 'stall_site', 'stall_keep', 'stall_goods'].map(imp));
const s = state.createWorldState(seed); collide.installCollide(s, grid.getCell); core.populateWorld(s, { name: 'Veilleur' }); core.installSim(s);
if (at) { const [x, y] = at.split(',').map(Number); state.setNpc(s, s.playerIdx, { gridX: x, gridY: y }); }
const nm = (i) => (i === s.playerIdx ? 'héros' : `${NN.personOf(s, i).first} (${LV.tradeOf(s, i) || '?'})`), bump = (o, k, n = 1) => { o[k] = (o[k] || 0) + n; }, hm = () => `j${s.day} ${String((s.minute / 60) | 0).padStart(2, '0')}h${String(s.minute % 60 | 0).padStart(2, '0')}`;
const all = SS.stallsOf.all(), R = new Map(all.map((o) => [o.id, { back: 0, come: 0, kept: 0, empty: 0, n: 0, who: {}, sort: 0 }])), items = {}, plans = {}, ends = {}, hours = Array(24).fill(0), L = []; let counter = 0, off = 0, open = 0, last = -1, d0 = s.day, wait = 0;
while (s.day < d0 + days) {
  core.simTick(s);
  for (const e of state.drainSimEvents(s) || []) {
    const [a, b, k, n] = e.t === 'npc_trade' && e.item ? [e.idx, e.from, e.item, e.n] : e.t === 'market_buy' ? [e.seller, e.idx, 'vivres', e.parts] : e.t === 'barter' ? [e.a, e.b, `${e.give}/${e.take}`, 1] : [-1];
    if (a >= 0) {
      let S = null, j = a; for (const i of [a, b]) { const q = SK.stallOf(s, i); if (q && SK.tending(s, i, q) === 2) { S = q; j = i; break; } }
      if (S) { counter++; const r = R.get(S.id); r.n++; bump(items, k, n); hours[(s.minute / 60) | 0]++; if (SK.across(s, a, b)) wait++; if (L.length < log) { const X = SG.waresOf(s, S.id); L.push(`${hm()} étal ${S.id} ${nm(j)} · ${nm(j === a ? b : a)} : ${k} × ${n} ; reste ${X ? X.L.map((q) => q.join(' ')).join(', ') : '-'}`); } } else off++;
    }
    if (e.t === 'mind' && /^(stand|stall|fair|market|sell)$/.test(e.k)) bump(plans, e.k); else if (e.t === 'mind_end' && /^(stand|stall|market)$/.test(e.k)) bump(ends, e.k + (e.ok ? ' ok' : ' ' + e.at));
  }
  if (s.minute !== last && s.minute >= 480 && s.minute < 1080) { open++; for (const o of all) { const r = R.get(o.id), i = SK.keeperAt(s, o.id); if (i < 0) continue; r.kept++; bump(r.who, nm(i)); const t = SK.tending(s, i); if (t === 2) { r.back++; const X = SG.waresOf(s, o.id); r.sort += X ? X.L.length : 0; if (!X || !X.L.length) r.empty++; } else if (t) r.come++; } }
  last = s.minute;
  if (s.combat) { let g = 0; while (s.combat && g++ < 5000) combat.runAiTurn(s, s.combat.slots[s.combat.turn]); }
  const p = s.playerIdx, x = state.getNpc(s, p); if (x.bitFlags & 1) state.setNpc(s, p, { hunger: 40, thirst: 40, cold: 0, fatigue: 20, hp: x.maxHp });
}
const pc = (a, b) => String(Math.round(100 * a / Math.max(1, b))).padStart(3) + ' %', top = (o, n = 12) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${k} ${v}`).join(', ') || '-';
console.log(`graine ${seed}, ${days} jours, de 8 h à 18 h\nétal     bourg  servi  vient  nu   sortes  affaires  qui (minutes)`);
for (const o of all) { const r = R.get(o.id); console.log(`${String(o.id).padEnd(8)} ${String(o.t).padEnd(5)} ${pc(r.back, open)}  ${pc(r.come, open)} ${pc(r.empty, r.back)}  ${(r.sort / Math.max(1, r.back)).toFixed(1).padStart(4)}  ${String(r.n).padStart(6)}    ${top(r.who, 3)}`); }
console.log(`affaires au comptoir : ${counter} (${wait} face à face de part et d'autre) ; ailleurs : ${off}\nvendu au comptoir : ${top(items, 20)}\npar heure : ${hours.map((v, h) => (v ? h + 'h ' + v : '')).filter(Boolean).join(', ')}\nbuts : ${top(plans)}\nfins : ${top(ends)}`);
if (L.length) console.log(L.join('\n'));
