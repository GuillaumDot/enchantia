#!/usr/bin/env node
// tools/maps.mjs — Les cartographes, mesurés : ateliers (qui le tient, livre, édition, bourse, stock), découvertes par jour et par métier,
// voyages des éclaireurs, courses (survey, maprep, mapbuy, mapstock, mapgo), cartes vendues et par qui à qui, qui en porte, poids dans la
// sauvegarde. Monde complet sous Node (sim_core), voyageur nourri. Sert à régler atlas, mapper, survey, map_trade, explorers.
//   node tools/maps.mjs [graine=7] [jours=6] [--say 20] [--spots] [--json f]      --say N : N répliques relues ; --spots : les noms donnés ; --json f : registre et écrits bruts dans f
import { pathToFileURL } from 'url';
import { srcDir } from './lib/repo.mjs';

const imp = (m) => import(pathToFileURL(srcDir() + '/' + m + '.js').href);
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; }, pos = argv.filter((a, i) => !a.startsWith('--') && argv[i - 1] !== '--say' && argv[i - 1] !== '--json');
const seed = +(pos[0] || 7) >>> 0, days = +(pos[1] || 6), say = +opt('--say', 0); globalThis.ENCHANTIA_SEED = seed;
const [core, state, grid, collide, combat, NN, LV, ST, AT, WS, WR, EX, SV, MT] = await Promise.all(['sim_core', 'state', 'grid', 'collide', 'combat', 'npc_names', 'livelihood', 'settlement', 'atlas', 'wild_spots', 'wr_store', 'explorers', 'save', 'map_trade'].map(imp));
const s = state.createWorldState(seed); collide.installCollide(s, grid.getCell); core.populateWorld(s, { name: 'Veilleur' }); core.installSim(s);
const D = [], plans = {}, ends = {}, pairs = {}, lines = [], prices = {}, d0 = s.day, bump = (o, k, n = 1) => { o[k] = (o[k] || 0) + n; }, day = () => D[s.day - d0] || (D[s.day - d0] = {});
const job = (i) => (s.ext[i] && s.ext[i].cart !== undefined ? 'carter' : LV.tradeOf(s, i) || '?'), nm = (i) => (i >= 0 ? `${NN.personOf(s, i).first} (${job(i)})` : 'personne'), title = (k) => { const r = WR.docOf(s, k); return r ? WR.docOf.fr(r) : k; };
const shops = () => AT.atlasOf(s).c.map((c) => `${ST.SETTLEMENTS[c.t].name.padEnd(16)} ${nm(c.i).padEnd(24)} livre ${String(c.b.length).padStart(3)}  édition ${c.no} (j${c.d})  dangers ${c.dg.length / 3}  bourse ${c.i >= 0 ? state.getNpc(s, c.i).copper : 0}  papier ${c.i >= 0 ? s.ext[c.i].inv.paper | 0 : 0}  étal ${c.i >= 0 ? MT.mapsOf(s, c.i).map((k) => s.ext[c.i].inv[k] + ' ' + title(k)).join(', ') : ''}`).join('\n');
console.log(`graine ${seed} : ${WS.spotsOf(s).length} lieux sauvages\nau départ\n${shops()}`);
while (s.day < d0 + days) {
  core.simTick(s);
  for (const e of state.drainSimEvents(s) || []) {
    if (e.t === 'spot' && e.k === 'found') { bump(day(), 'found'); bump(day(), 'par ' + job(e.idx)); }
    else if (e.t === 'map_report') { bump(day(), 'report'); bump(day(), 'cuivres', e.c); } else if (e.t === 'map_edition') bump(day(), 'edition'); else if (e.t === 'map_drawn') bump(day(), 'drawn');
    else if (e.t === 'npc_trade' && MT.isMap(e.item || '')) { bump(day(), 'sold'); bump(pairs, `${job(e.idx)} > ${job(e.from)} : ${title(e.item)}`); (prices[title(e.item)] || (prices[title(e.item)] = [])).push(e.c); }
    else if (e.t === 'cross' && (e.k === 'spot' || e.k === 'map')) lines.push(`j${s.day} ${String((s.minute / 60) | 0).padStart(2)}h ${nm(e.a)} : ${e.line}\n        ${nm(e.b)} : ${e.reply}`);
    else if (e.t === 'mind' && /^(survey|map)/.test(e.k)) bump(plans, e.k); else if (e.t === 'mind_end' && /^(survey|map)/.test(e.k)) bump(ends, e.k + (e.ok ? ' ok' : ' manqué ' + e.at));
    else if (e.t === 'scout_new' || e.t === 'mapper') lines.push(`j${s.day} ${e.t} ${nm(e.idx)}`);
  }
  if (s.combat) { let g = 0; while (s.combat && g++ < 5000) combat.runAiTurn(s, s.combat.slots[s.combat.turn]); }
  const p = s.playerIdx, x = state.getNpc(s, p); if (x.bitFlags & 1) state.setNpc(s, p, { hunger: 40, thirst: 40, cold: 0, fatigue: 20, hp: x.maxHp });
}
const top = (o, n = 24) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${k} ${v}`).join(' · ') || 'rien', own = {}; let held = 0;
s.ext.forEach((e, i) => { if (e && e.inv && !e.mp) for (const k of MT.mapsOf(s, i)) { held++; bump(own, `${job(i)} : ${title(k)}`); } });
console.log(`après ${days} jours\n${shops()}`); D.forEach((d, k) => console.log(`j${d0 + k}  ${top(d)}`));
console.log(`connus : ${AT.atlasOf(s).d.length} lieux ; cartes hors ateliers : ${held}\nqui en porte : ${top(own)}\nventes : ${top(pairs)}\nprix : ${Object.entries(prices).map(([k, L]) => `${k} ${Math.min(...L)} à ${Math.max(...L)} c`).join(' · ')}\nbuts : ${top(plans)}\nissues : ${top(ends)}`);
console.log('éclaireurs : ' + ((s.w && s.w.av) || []).map((A) => { const t = EX.explorerState(s, A.i); return `${nm(A.i)} ${t ? (t.st ? 'vers ' + t.say : 'chez lui') + `, ${t.trips} voyages, ${(A.g || []).length} trouvailles` : '?'}`; }).join('\n             '));
const W = s.w, z = (o) => JSON.stringify(o || 0).length; console.log(`poids : registre ${z(W.at)} o, écrits ${z(W.wr)} o (${W.wr.L.length}), éclaireurs ${z(W.av)} o, trouvailles en tête ${s.ext.reduce((n, e) => n + (e && e.fd ? z(e.fd) + 6 : 0), 0)} o chez ${s.ext.filter((e) => e && e.fd && e.fd.length).length} habitants, sauvegarde ${((await SV.saveLocalTlv(s)).bytes.length / 1024).toFixed(1)} Ko`);
if (opt('--json')) (await import('fs')).writeFileSync(opt('--json'), JSON.stringify({ at: W.at, wr: W.wr, av: W.av, inv: s.ext.map((e, i) => (e && e.inv ? Object.keys(e.inv).filter((k) => MT.isMap(k)).map((k) => [k, e.inv[k]]) : [])).filter((L) => L.length) }));
if (argv.includes('--spots')) console.log(AT.atlasOf(s).d.map((r, x) => { const f = AT.findOf(s, x); return `${f.name} — ${AT.spotSaid(f.p)}, j${r[1]}, ${nm(r[2])}`; }).join('\n'));
if (say) { const st = Math.max(1, lines.length / say); for (let i = 0; i < lines.length; i += st) console.log(lines[Math.floor(i)]); }
