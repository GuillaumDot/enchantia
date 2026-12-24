#!/usr/bin/env node
// tools/talk.mjs — Relire les dialogues sans navigateur : pour chaque habitant d'un bourg, l'accueil puis la réponse à chaque question
// de causerie (« Qui es-tu ? », « Qu'est-ce qui t'occupe ? », « Parle-moi du pays », nouvelles, gagne-pain, guet…), avec le verdict de
// sa réserve (reserve.js : dit / élude / ment / refuse) ; puis ce que les habitants se disent entre eux quand ils se croisent.
// Sert à repérer une réponse qui ne colle pas à la question, une contradiction, un secret qui fuit.
//   node tools/talk.mjs [bourg=brumeval] [--seed 7] [--n 12] [--hours 9] [--q who,why,past,news,doing,r_life,w_ask] [--op 0] [--days 0]
//   --hours : heures de jeu simulées avant (routines en place) ; --days : jours entiers ; --op : opinion de chacun sur le héros ;
//   --only bandit|guard|… : un métier ; --pairs N : N échanges entre habitants (npc_cross) à afficher ;
//   --views : les avis de chacun (sujet:valeur/raison, views.js) et ce qu'il répond à « Que penses-tu de… ? » ; --kinds : décompte des échanges par genre.
//   --talk : une conversation suivie avec chacun : le héros répond à l'accueil, pose --q, puis les questions qui s'ouvrent (talk_thread.js).
//   --tell : le héros sait six nouvelles (dites ici, venues d'ailleurs, sur ses proches, neuves) et les raconte à chacun (tid_known.js).
//   --spats N : prises de bec d'un jour sur toute l'île (npc_spat.js), décompte par issue et N scènes.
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
  if (argv.includes('--talk')) { // une vraie conversation : le héros répond à sa question, puis chaque réponse ouvre les questions qui la suivent
    const list = () => IN.npcChoices(s, i, 'root'), go = (c, pad) => { const r = IN.npcChoose(s, i, c.k) || {}; if (c.k === 'who') KK.noteTalk(s, i, 'who'); console.log(`${pad}> ${c.label}\n${pad}  ${r.text || '(rien)'}${r.mode && r.mode !== 'root' ? '  [' + r.mode + ']' : ''}`); };
    const re = list().filter((c) => c.k.startsWith('re:')); if (re.length) { console.log(`      (${re.map((c) => c.label).join(' | ')})`); go(re[(i + s.day) % re.length], '    '); }
    for (const k of Qs) { const c = list().find((x) => x.k === k); if (!c) continue; go(c, '    '); for (let z = 0; z < 8; z++) { const f = list().filter((x) => /^(fo|re):/.test(x.k)); if (!f.length) break; go(f[(i + z) % f.length], '      '); } }
    continue;
  }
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
if (argv.includes('--tell')) { // la même nouvelle dite à chacun : il la savait, ou pas, et le dit à sa façon
  const TD = await imp('tidings'), KN = await imp('tid_known'), TS = await imp('tid_say'), far = town.SETTLEMENTS.find((t) => t.r > 0 && t.id !== T.id && t.id < 100).id, A = L.filter((i) => role(i) !== 'child');
  const N = [['crisis', { at: far, a: ['wolves', ''], lv: 1 }, 'carter'], ['crisis', { at: far, a: ['plague', ''], lv: 2 }, ''], ['crisis', { at: T.id, a: ['bandits', ''], lv: 1, d: s.day }, ''], ['rob', { at: -1, x: T.x + 60, y: T.y, a: [A[3], -1, 3], lv: 1 }, 'rider'], ['missing', { at: far, a: [A[1]], lv: 1 }, ''], ['mine', { at: far, a: [far], lv: 1 }, 'letter']];
  const B = N.map(([k, o, how]) => { const t = TD.birth(s, k, { ...o, u: 'talk:' + k + o.a[0] }); if (how) TD.learn(s, t, T.id, how); TD.heroHears(s, t.i, 'walker', far); return [t, how]; });
  for (let k = 0; k < 660; k++) { core.simTick(s); state.drainSimEvents(s); if (s.combat) s.combat = null; } // une heure : ce qu'on a apporté fait le tour du bourg (tid_carry.js)
  for (const [t, how] of B) { console.log(`\n« ${TS.factLine(s, t)} »`);
    for (const i of L.slice(0, n)) { const x = state.getNpc(s, i); state.setNpc(s, me, { gridX: x.gridX + 1, gridY: x.gridY }); if (!how && t.at !== T.id) delete t.kn[T.id]; const S = KN.stanceOf(s, i, t), r = IN.npcChoose(s, i, 'tell:' + t.i); console.log(`  ${S.k.padEnd(6)} ${role(i)}, ${(await imp('hero_traits')).traitsOf(s, i).temper.k} : ${r.text}`);
      if (r.mode === 'src') { const c = IN.npcChoices(s, i, 'src'), z = c[i % c.length]; console.log(`           > ${z.label}\n           ${IN.npcChoose(s, i, z.k).text}`); } } }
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
