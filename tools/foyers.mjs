// tools/foyers.mjs — La boucle des zones vue de haut : joue N jours d'un vrai monde sans écran et dit ce que deviennent les foyers, leur
// trésor, la pression, les primes, les troupes et les réserves des lieux éloignés (zone_loop.js et ses voisins).
//   node tools/foyers.mjs [graine 7] [jours 10] [--quiet : l'état à la fin seulement]
const [seed, days] = [+(process.argv[2] || 7), +(process.argv[3] || 10)], quiet = process.argv.includes('--quiet'); globalThis.ENCHANTIA_SEED = seed;
const R = new URL('../www/src/', import.meta.url).href, M = {}; for (const m of ['state', 'collide', 'grid', 'sim_core', 'zone_threat', 'foyer', 'foyer_loot', 'economy', 'settlement', 'causes']) M[m] = await import(R + m + '.js');
const s = M.state.createWorldState(seed); M.collide.installCollide(s, M.grid.getCell); M.sim_core.populateWorld(s, { name: 'Aldric' }); M.sim_core.installSim(s);
const Z = s.w.zn, Q = s.w.zl, ST = ['détruit', 'affaibli', 'actif', 'reconstruit'], LIEU = ['', 'repaire', 'tanière', 'hanté', 'tombes', 'marais'], seen = {}, TOWN = (t) => (M.settlement.SETTLEMENTS[t] || {}).name || t;
function show() {
  console.log(`\nJour ${s.day}, ${Math.floor(s.minute / 60)} h ; pression par zone : ${[1, 2, 3, 4, 5].map((z) => M.zone_threat.pressOf(s, z)).join(' / ')}`);
  Z.f.forEach((F, i) => { const h = M.foyer_loot.hoardOf(s, i), H = M.foyer.holderOf(s, i); console.log(`  z${F[0]} ${LIEU[F[1]].padEnd(8)} ${ST[F[2]].padEnd(11)} ${(H.r ? H.r.k + ' ' + H.n : H.n ? 'morts ' + H.n : '-').padEnd(9)} ${String(h.c).padStart(4)} c ${String(Math.round(h.f)).padStart(3)} vivres ${String(Math.round(h.units)).padStart(3)} biens  ${M.foyer.foyerName(s, i)} (${F[9]},${F[10]})`); });
  console.log('  pertes : ' + (Object.entries(Q.t).map(([t, v]) => `${TOWN(t)} ${v[0]}`).join(', ') || 'aucune')); console.log('  primes : ' + (Q.b.map((b) => `${TOWN(b[0])} ${b[3]} c`).join(', ') || 'aucune') + ` ; troupes ${Q.m.length}, porteurs ${Q.c.length}, escortes ${Object.keys(Q.e).length}, lieux occupés ${Object.keys(Q.o).join(' ') || 0}`);
  console.log('  réserves : ' + Object.entries(Q.h).map(([k, o]) => `${k} {${Object.entries(o).map(([g, n]) => `${M.economy.GOODS[g]} ${n}`).join(', ')}}`).join(' '));
}
if (!quiet) show();
for (let k = 0, d = s.day; k < days * 14400; k++) {
  M.sim_core.simTick(s);
  for (const e of s.events) { if (e.t === 'zone' && ['foyer', 'raid', 'occupied', 'bounty', 'raiders'].includes(e.k)) { if (!quiet) { const { t, tick, ...o } = e; console.log(`j${s.day} ${String(Math.floor(s.minute / 60)).padStart(2)} h  ${JSON.stringify(o)}`); } } else if (!['porter', 'escort', 'field_burnt'].includes(e.t)) continue; const n = e.t + ' ' + (e.k || '') + ' ' + (e.on ?? e.why ?? ''); seen[n] = (seen[n] | 0) + 1; }
  M.state.drainSimEvents(s); if (s.day !== d) { d = s.day; const w = M.sim_core.worldCheck(s); if (w) { console.log('DÉFAUT', w); process.exit(1); } }
}
show(); console.log('\n' + Object.entries(seen).map(([k, n]) => `${k.trim()} ${n}`).join(' ; '));
