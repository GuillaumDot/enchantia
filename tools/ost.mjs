#!/usr/bin/env node
// tools/ost.mjs — La guerre des armes sous Node, monde complet : levées, marches, batailles, sièges, occupations, heure par heure. Sert à doser ost_*, battle, siege, occupy.
//   node tools/ost.mjs [graine=7] [jours=20] [--war a,b] [--clash a,b] [--eye] [--hour] [--why] [--from J]
//   --war a,b : met les bourgs a et b en guerre au premier jour (sans rien : les deux bourgs voisins les plus peuplés ; `--war none` : le monde seul) ;
//   --eye : le héros regarde (il se tient près de l'ost en marche, du camp, de la mêlée) ; --hour : une ligne par heure ; --why : chaque matin, ce que pèse chaque camp (levés, force, greniers) ; --from J : jours vécus avant la guerre
import path from 'path';
import { pathToFileURL } from 'url';
import { www } from './lib/repo.mjs';

const opt = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; }, has = (k) => process.argv.includes(k), pos = process.argv.slice(2).filter((a, i, A) => !a.startsWith('--') && !['--war', '--from'].includes(A[i - 1]));
const seed = +(pos[0] || 7) >>> 0, days = +(pos[1] || 20), from = +opt('--from', 1); globalThis.ENCHANTIA_SEED = seed;
const imp = (m) => import(pathToFileURL(path.join(www(), 'src', m + '.js')).href);
const [core, state, grid, collide, town, E, W, WD, OS, OM, OT, BA, PW, PF, chk, combat, PL, CH] = await Promise.all(['sim_core', 'state', 'grid', 'collide', 'settlement', 'economy', 'war', 'war_day', 'ost', 'ost_march', 'ost_tick', 'battle', 'power', 'power_flow', 'sim_check', 'combat', 'ost_plan', 'chief'].map(imp));
const s = state.createWorldState(seed); collide.installCollide(s, grid.getCell); core.populateWorld(s, { name: 'Veilleur' }); core.installSim(s);
const T = town.SETTLEMENTS.filter((t) => t.r > 0), nm = (id) => (town.SETTLEMENTS[id] || {}).name || id, seen = {}, hh = () => `j${s.day} ${String((s.minute / 60) | 0).padStart(2, '0')}h${String(s.minute % 60).padStart(2, '0')}`;
let last = '';
function tend() {
  const p = s.playerIdx, n = state.getNpc(s, p); if (!(n.bitFlags & 1)) return; state.setNpc(s, p, { hunger: 40, thirst: 40, cold: 0, fatigue: 20, hp: n.maxHp });
  const o = has('--eye') && OS.ostsOf(s).find((q) => q.q !== 2 && q.ph !== OS.PH.hold); if (!o) return; const c = o.bt ? [o.bt[2], o.bt[3]] : OM.centre(s, o), a = state.getNpc(s, p, {}); if (Math.hypot(a.gridX - c[0], a.gridY - c[1]) < 14) return;
  for (let r = 9; r < 20; r++) for (let k = 0; k < 8; k++) { const x = Math.round(c[0] + Math.cos(k * 0.785) * r), y = Math.round(c[1] + Math.sin(k * 0.785) * r); if (!s.blocked(x, y, p)) { state.setNpc(s, p, { gridX: x, gridY: y }); return; } }
}
function drain() { for (const e of state.drainSimEvents(s) || []) { if (e.t === 'death' && e.cause === 'war') seen.mort = (seen.mort | 0) + 1; if (e.t !== 'ost' && !(e.t === 'war' && e.k !== 'levy')) continue; const k = e.t + ':' + e.k; seen[k] = (seen[k] | 0) + 1; if (e.k === 'ram_hit') continue; const { t, k: q, tick, town: a, to, ...x } = e; console.log(`  ${hh()} ${q} ${a !== undefined ? nm(a) : ''}${to !== undefined ? ' > ' + nm(to) : ''} ${JSON.stringify(x)}`); } }
function begin() {
  const w = opt('--war', ''); if (w === 'none') return; let [a, b] = w ? w.split(',').map(Number) : [];
  if (a === undefined) { const pop = (q) => E.townOf(s, q[0]).pop + E.townOf(s, q[1]).pop; [a, b] = T.flatMap((x) => T.filter((y) => y.id > x.id && PF && PW.waysTo(x.id, y.id).length && PW.waysTo(x.id, y.id).length <= 2).map((y) => [x.id, y.id])).sort((p, q) => pop(q) - pop(p))[0]; }
  const P = PW.pwOf(s), q = [a, b, 2, s.day, W.CAS.feud, 0, 0, 0, W.ASK.coins, 40, [], []]; P.wr = [...(P.wr || []), q]; W.declare(s, q); WD.levyNow(s, a); WD.levyNow(s, b); console.log(`${hh()} guerre : ${nm(a)} (${a}) contre ${nm(b)} (${b})`);
}
function why() { for (const w of W.warsOf(s)) console.log('  ' + [w[0], w[1], ...w[10], ...w[11]].map((id) => { const L = PL.poolOf(s, id), t = E.townOf(s, id), fo = [1, 0, 2, 3].reduce((x, g) => x + t.g[g], 0), m = CH.chiefMind(s, id); return `${nm(id)} : levés ${L.length} (murs ${PL.poolOf(s, id, true).length}) force ${Math.round(PL.strengthOf(s, id))} murs x${PL.wallK(town.SETTLEMENTS[id])} vivres ${Math.round(fo)} pour ${t.pop} faim ${t.want} humeur ${m.war}/${m.aim}`; }).join(' | ')); }
const run = (n) => { const d0 = s.day; while (s.day < d0 + n) { const clk = core.simTick(s); if (!clk) continue; if (s.combat) { let g = 0; while (s.combat && g++ < 5000) combat.runAiTurn(s, s.combat.slots[s.combat.turn]); } drain(); if (s.minute % 10 === 0) tend(); if (s.minute % 60 === 0 && has('--hour')) { const l = OT.ostLine(s); if (l !== last) console.log('    ' + hh(), last = l); } if (s.minute % 360 === 0) { const c = chk.worldCheck(s); if (c) console.log('✗', hh(), c); } if (clk === 2) { const w = W.warsOf(s); if (has('--why')) why(); console.log(`${hh()} ${OT.ostLine(s)} | ${w.map((x) => `${x[0]}/${x[1]} avance ${x[5]} usure ${x[6]},${x[7]}`).join(' ; ')} | hab ${T.reduce((x, t) => x + E.townOf(s, t.id).pop, 0)} | ost ${JSON.stringify(s.w.ost || '').length} o`); } } };
run(from); begin(); run(days);
console.log('\nÉvénements :', Object.keys(seen).sort().map((k) => `${k} ${seen[k]}`).join(', ') || 'aucun', '\nContrôle :', chk.worldCheck(s) || 'sain');
