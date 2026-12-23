#!/usr/bin/env node
// tools/amity.mjs — L'entente entre bourgs sur N jours (monde complet sous Node, voyageur nourri comme scripts/soak.mjs) : par jour,
// combien de paires brouillées / en froid / en bons termes / liées, l'octroi versé, les pactes en cours, les portes fermées, les
// émissaires en route, les rixes ; à la fin, chaque paire (entente, cause, commerce), les événements comptés et le poids sauvé de
// s.w.dpl. Sert à régler AMITY, TOLL, PACT, RULE_TOWN, ENVOY, FRAY : ni île en guerre ouverte, ni île sans histoire.
//   node tools/amity.mjs [graine=7] [jours=30] [--every 5] [--near]     --near : le voyageur reste dans les bourgs (rixes jouées en vue)
import path from 'path';
import { pathToFileURL } from 'url';
import { www } from './lib/repo.mjs';

const pos = process.argv.slice(2).filter((a) => !a.startsWith('--')), opt = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const seed = +(pos[0] || 7) >>> 0, days = +(pos[1] || 30), every = +opt('--every', 5), near = process.argv.includes('--near');
globalThis.ENCHANTIA_SEED = seed;
const imp = (m) => import(pathToFileURL(path.join(www(), 'src', m + '.js')).href);
const [core, state, grid, collide, town, A, L, R] = await Promise.all(['sim_core', 'state', 'grid', 'collide', 'settlement', 'amity', 'amity_lines', 'repute'].map(imp));
const s = state.createWorldState(seed); collide.installCollide(s, grid.getCell); core.populateWorld(s, { name: 'Veilleur' }); core.installSim(s);
const TOWNS = town.SETTLEMENTS.filter((t) => t.r > 0);

function tend(hour) { // même voyageur que scripts/soak.mjs : nourri, et il change de bourg toutes les deux heures
  const p = s.playerIdx, n = state.getNpc(s, p); if (!(n.bitFlags & 1)) return;
  state.setNpc(s, p, { hunger: 40, thirst: 40, cold: 0, fatigue: 20, hp: n.maxHp });
  if (hour % 2 || !TOWNS.length) return;
  const t = TOWNS[((s.day * 12 + (hour >> 1)) >>> 0) % TOWNS.length];
  for (let r = near ? 1 : t.r + 3; r < t.r + 30; r++) for (let k = 0; k < 8; k++) { const x = Math.round(t.x + Math.cos(k * 0.785) * r), y = Math.round(t.y + Math.sin(k * 0.785) * r); if (!s.blocked(x, y, p)) { state.setNpc(s, p, { gridX: x, gridY: y }); return; } }
}

const seen = {}, bump = (k) => { seen[k] = (seen[k] | 0) + 1; };
let toll = 0;
function drain() { for (const e of state.drainSimEvents(s) || []) if (/^(ties|toll|pact|ban|charter|envoy|fray)$/.test(e.t)) { bump(e.t + (e.k ? ':' + e.k : '')); if (e.t === 'toll') toll += e.c; } }
const f = (v, n = 6) => String(v).padStart(n);
function line() {
  const D = A.tiesOf(s), c = [0, 0, 0, 0, 0]; for (const v of D.r) c[A.rankOf(v | 0) + 2]++;
  const used = D.r.filter((v) => v).length;
  console.log(`  ${f(s.day, 4)} ${f(c[0])} ${f(c[1])} ${f(c[3])} ${f(c[4])} ${f(used)} | ${f(D.p.length)} ${f(D.x.length)} ${f(D.m.length)} ${f(D.c ? 1 : 0)} | ${f((seen['fray:end'] | 0))} ${f(JSON.stringify(D).length)}`);
}

console.log(`graine ${seed}, ${days} jours${near ? ', voyageur dans les bourgs' : ''}\n  jour brouil.  froid   bons   liés  touch. | pactes fermés émiss. charte |  rixes octets`);
const d0 = s.day; line();
const combat = await imp('combat');
while (s.day < d0 + days) {
  const clk = core.simTick(s); drain();
  if (s.combat) { let g = 0; while (s.combat && g++ < 5000) combat.runAiTurn(s, s.combat.slots[s.combat.turn]); }
  if (clk && s.minute % 60 === 0) tend(s.minute / 60);
  if (clk === 2 && (s.day - d0) % every === 0) line();
}
const D = A.tiesOf(s);
console.log('\nPaires qui ont une histoire (entente, cause, commerce du jour en cuivres) :');
for (let p = 0; p < D.r.length; p++) { const v = D.r[p] | 0, vol = (D.v[p] | 0) * 10; if (!v && !vol) continue; const [a, b] = A.pairOf.ends(p); console.log(`  ${R.placeName(a).padEnd(18)} ${R.placeName(b).padEnd(18)} ${f(v, 4)}  ${A.TIE_FR[A.rankOf(v)].padEnd(16)} ${(L.WHY_FR[D.y[p]] || '').padEnd(44)} ${f(vol, 5)}`); }
console.log('\nPactes :', JSON.stringify(D.p), ' portes fermées :', JSON.stringify(D.x), ' charte :', JSON.stringify(D.c || null), ' missions :', JSON.stringify(D.m));
console.log('Événements :', Object.keys(seen).sort().map((k) => `${k} ${seen[k]}`).join(', ') || 'aucun', `| octroi vu par le voyageur : ${toll} c`);
const nv = s.w.nv || { L: [] }, K = {}; for (const x of nv.L) { const q = K[x.k] || (K[x.k] = [0, 0, 0]); q[0]++; q[1] += JSON.stringify(x).length; q[2] += Object.keys(x.kn).length; }
console.log(`Nouvelles (s.w.nv ${JSON.stringify(nv).length} octets, dont lettres ${JSON.stringify(nv.p || []).length}, gazettes ${JSON.stringify([nv.g, nv.gp]).length}) :`, Object.entries(K).sort((x, y) => y[1][1] - x[1][1]).map(([k, q]) => `${k} ${q[0]} (${q[1]} o, ${(q[2] / q[0]).toFixed(1)} lieux)`).join(', '));
console.log('Contrôle :', A.amityCheck(s) || 'sain');
