#!/usr/bin/env node
// tools/talk.mjs — Relire les dialogues sans navigateur : pour chaque habitant d'un bourg, l'accueil puis la réponse à chaque question
// de causerie (« Qui es-tu ? », « Qu'est-ce qui t'occupe ? », « Parle-moi du pays », nouvelles, gagne-pain, guet…), avec le verdict de
// sa réserve (reserve.js : dit / élude / ment / refuse) ; puis ce que les habitants se disent entre eux quand ils se croisent.
// Sert à repérer une réponse qui ne colle pas à la question, une contradiction, un secret qui fuit.
//   node tools/talk.mjs [bourg=brumeval] [--seed 7] [--n 12] [--hours 9] [--q who,why,past,news,doing,r_life,w_ask] [--op 0] [--days 0]
//   --hours : heures de jeu simulées avant (routines en place) ; --days : jours entiers ; --op : opinion de chacun sur le héros ;
//   --only bandit|guard|… : un métier ; --pairs N : N échanges entre habitants (npc_cross) à afficher ;
//   --views : les avis de chacun (sujet:valeur/raison, views ;
//   --spats N : prises de bec d'un jour sur toute l'île (npc_spat.js) et ce qu'il répond à « Que penses-tu de… ? » ; --kinds : décompte des échanges par genre.js), décompte par issue et N scènes.
import { pathToFileURL } from 'url';
import { srcDir } from './lib/repo.mjs';

const imp = (m) => import(pathToFileURL(srcDir() + '/' + m + '.js').href);
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const seed = +opt('--seed', 7) >>> 0; globalThis.ENCHANTIA_SEED = seed;
const [core, state, grid, collide, town, DW, IN, RS, LO, NN, KK] = await Promise.all(['sim_core', 'state', 'grid', 'collide', 'settlement', 'data_world', 'interact_npc', 'reserve', 'npc_look', 'npc_names', 'kin_know'].map(imp));
const s = state.createWorldState(seed); collide.installCollide(s, grid.getCell); core.populateWorld(s, { name: 'Veilleur' }); core.installSim(s);
const FL = DW.MATH_CAPS.FLAGS, q = (argv[0] && !argv[0].startsWith('--') ? argv[0] : 'brumeval').toLowerCase();
const T = town.SETTLEMENTS.find((t) => t.key === q || String(t.id) === q || (t.name || '').toLowerCase().includes(q));
if (!T) { console.error('bourg inconnu : ' + q + ' (voir : node tools/map.mjs find)'); process.exit(1); }
const until = s.day * 1440 + s.minute + 60 * +opt('--hours', 9) + 1440 * +opt('--days', 0);
while (s.day * 1440 + s.minute < until) { core.simTick(s); state.drainSimEvents(s); if (s.combat) s.combat = null; }
const Qs = opt('--q', 'who,why,past,news,doing,r_life,w_ask').split(','), n = +opt('--n', 12), only = opt('--only', ''), op = opt('--op', null), me = s.playerIdx;
const role = (i) => LO.npcRole(state.getNpc(s, i), s.ext[i]);
const L = [];
for (let i = 0; i < s.npcCount; i++) { const x = state.getNpc(s, i); if (i === me || !(x.bitFlags & FL.ALIVE) || x.bitFlags & FL.BEAST || (x.ageLife & 7) < 2) continue; if ((s.ext[i] || {}).town !== T.id && Math.max(Math.abs(x.gridX - T.x), Math.abs(x.gridY - T.y)) > T.r + 6) continue; if (only && role(i) !== only) continue; L.push(i); }
console.log(`${T.name} (graine ${seed}, jour ${s.day} ${String((s.minute / 60) | 0).padStart(2, '0')} h) : ${L.length} habitants, ${Math.min(n, L.length)} relus`);
for (const i of L.slice(0, n)) {
  const x = state.getNpc(s, i), e = s.ext[i] || (s.ext[i] = {}); if (op !== null) e.op = +op;
  state.setNpc(s, me, { gridX: x.gridX + 1, gridY: x.gridY }); // on se tient à côté, comme le dialogue
  const met = KK.meet(s, i), g = IN.npcChoose.greet(s, i), p = NN.personOf(s, i), V = RS.veilOf(s, i), tag = Object.entries(V).filter(([, v]) => v.v !== 'tell').map(([t, v]) => `${t}:${v.v}/${v.k}`).join(' ');
  console.log(`\n#${i} ${p.full} — ${role(i)}, ${RS.secretsOf(s, i).guile > 1 ? 'rusé ' : ''}${(await imp('hero_traits')).traitsOf(s, i).temper.k}${met ? ' [' + met + ']' : ''}${tag ? '  réserve ' + tag : ''}`);
  console.log(`  accueil : ${g}`);
  const keys = new Set(IN.npcChoices(s, i, 'root').map((c) => c.k));
  for (const k of Qs) if (keys.has(k)) { const r = IN.npcChoose(s, i, k) || {}; console.log(`  ${k.padEnd(6)}: ${r.text || '(rien)'}`); }
  if (argv.includes('--views')) {
    const VW = await imp('views'), vs = VW.viewsOf(s, i).map((v) => `${VW.VIEW[v.t]}:${v.v}/${v.why}`).join(' '), hv = VW.heroView(s, i);
    console.log(`  avis    : ${vs} | héros:${hv.v}/${hv.why}${e.vw ? '  appris ' + JSON.stringify(e.vw) : ''}`);
    for (const c of IN.npcChoices(s, i, 'views').filter((c) => c.k !== 'back')) console.log(`  ${c.k.padEnd(6)}: ${(IN.npcChoose(s, i, c.k) || {}).text || '(rien)'}`);
    const h = IN.npcChoose(s, i, 'home'); if (h && h.text) console.log(`  home  : ${h.text}`);
  }
  const extra = IN.npcChoices(s, i, 'root').filter((c) => /^rs_/.test(c.k)).map((c) => c.label); if (extra.length) console.log(`  choix   : ${extra.join(' | ')}`);
}
const pairs = +opt('--pairs', 0);
if (pairs) {
  const CX = await imp('npc_cross'), out = [];
  for (let k = 0; k < 2880 && out.length < pairs; k++) { core.simTick(s); for (const ev of state.drainSimEvents(s) || []) if (ev.t === 'cross' && out.length < pairs) out.push(ev); }
  console.log(`\nÉchanges entre habitants (npc_cross) : ${out.length}`);
  if (argv.includes('--kinds')) { const K = {}; for (const ev of out) K[ev.k] = (K[ev.k] | 0) + 1; console.log('  genres : ' + JSON.stringify(K)); }
  for (const ev of out) console.log(`  j${ev.day} ${ev.k.padEnd(6)} ${NN.personOf(s, ev.a).first} -> ${NN.personOf(s, ev.b).first} : ${ev.line}${ev.reply ? '  /  ' + ev.reply : ''}`);
  void CX;
}
const spats = +opt('--spats', 0);
if (spats) { // prises de bec (npc_spat.js) sur toute l'île pendant un jour : combien, de quelle issue, entre qui
  const C = {}, out = []; let k = 0;
  for (const until2 = s.day * 1440 + s.minute + 1440; s.day * 1440 + s.minute < until2; k++) { core.simTick(s); for (const ev of state.drainSimEvents(s) || []) if (ev.t === 'spat') { C[ev.k] = (C[ev.k] || 0) + 1; if (out.length < spats * 4) out.push(ev); } if (s.combat) s.combat = null; }
  console.log(`\nPrises de bec en un jour : ${Object.entries(C).map(([a, b]) => a + ' ' + b).join(', ') || 'aucune'}`);
  for (const ev of out) console.log(`  ${String((ev.tick / 600 | 0) % 24).padStart(2, '0')} h ${ev.k.padEnd(6)} ${role(ev.a)} ${NN.personOf(s, ev.a).first} -> ${ev.b === me ? 'le héros' : role(ev.b) + ' ' + NN.personOf(s, ev.b).first} : ${ev.line}`);
}
