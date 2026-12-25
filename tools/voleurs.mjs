// tools/voleurs.mjs — Les factions de voleurs jour par jour (guild*.js) : richesse de chaque lieu, taille voulue et réelle, coups, prises, descentes du
// guet, bourse commune, repaire. Le héros est mis à l'écart ; dit à la fin si l'argent du bourg s'est évaporé et ce que les voleurs ont coûté.
//   node tools/voleurs.mjs [jours=20] [--seed 7] [--town brumeval] [--all]     --all : une ligne par jour et par lieu, sinon un bilan tous les 5 jours
const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf('--' + k); return i < 0 ? d : A[i + 1]; }, days = +(A[0] && !A[0].startsWith('--') ? A[0] : 20), seed = +opt('seed', 7), only = opt('town', ''), all = A.includes('--all');
globalThis.ENCHANTIA_SEED = seed;
const S = '../www/src/', I = (m) => import(S + m + '.js'), [state, core, collide, grid, G, GJ, GD, ST, E, combat] = await Promise.all(['state', 'sim_core', 'collide', 'grid', 'guild', 'guild_job', 'guild_den', 'settlement', 'economy', 'combat'].map(I));
const s = state.createWorldState(seed); collide.installCollide(s, grid.getCell); core.populateWorld(s, { name: 'Veilleur' }); core.installSim(s); state.setNpc(s, s.playerIdx, { gridX: 900, gridY: 900 });
const T = ST.SETTLEMENTS.filter((t) => GD.DEN.towns.test(t.kind) && (!only || t.key === only || t.name.toLowerCase().includes(only))), C = {}, tot = { theft: 0, coins: 0, food: 0, join: 0, quit: 0, bust: 0, heist: 0, caught: 0 };
const line = () => T.map((t) => { const g = G.guildOf(s, t.id), W = G.wealthOf(s, t.id, g ? g.r.w : undefined), q = E.townOf(s, t.id), n = g ? G.membersOf(s, g.gid).length : 0, rm = g && GD.denRoom(g.r), c = C[t.id] || {};
  return `  ${t.name.padEnd(16)} ${t.kind.padEnd(8)} ${String(W.pop).padStart(3)} hab. ${String(W.per).padStart(3)} c/hab. (${G.GUILD.name[W.g].padEnd(7)}) voulue ${G.guildSize(W.pop, W.g, q.want >= 2)} réelle ${n} · caisse ${Math.round(q.c)} · bourse ${g ? g.r.c | 0 : '-'} · soupçons ${g ? g.r.sp | 0 : '-'}${g && g.r.br >= s.day ? ' (garde acheté)' : ''}${g && g.r.lay ? ' (se terre)' : ''} · ${rm ? rm.type : 'sans repaire'} · coups ${c.theft | 0}, prises ${c.caught | 0}, descentes ${c.bust | 0}`; }).join('\n');
console.log('jour ' + s.day + '\n' + line()); const d0 = s.day; let last = s.day;
while (s.day < d0 + days) {
  core.simTick(s); if (s.combat) combat.runAiTurn(s);
  for (const e of state.drainSimEvents(s)) {
    if (e.t === 'cause' && e.kind === 'gang' && tot[e.k] !== undefined) { tot[e.k]++; if (e.coins && e.k === 'theft') tot.coins += e.coins; if (e.food) tot.food += e.food; const c = C[e.town] || (C[e.town] = {}); c[e.k] = (c[e.k] | 0) + 1; if (all && e.k !== 'theft') console.log(`   j${s.day} ${e.k} à ${ST.SETTLEMENTS[e.town].name} ${e.coins || ''}`); }
    if (e.t === 'guild' && e.k !== 'bust') { tot[e.k]++; const c = C[e.p] || (C[e.p] = {}); c[e.k] = (c[e.k] | 0) + 1; if (all) console.log(`   j${s.day} ${e.k} à ${ST.SETTLEMENTS[e.p].name} ${e.coins || (e.step ? 'pas ' + e.step : '')}`); }
  }
  if (s.day !== last) { last = s.day; if (all || (s.day - d0) % 5 === 0) console.log('jour ' + s.day + '\n' + line()); }
}
console.log('total : ' + Object.entries(tot).map(([k, v]) => k + ' ' + v).join(', '));
