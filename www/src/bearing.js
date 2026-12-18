// www/src/bearing.js — Le port d'un être (pur : 0 Three, 0 DOM, 0 aléa) : ce que son corps dit de lui avant qu'il parle. Tout vient
// de son état réel : l'âge (le vieux se voûte et va plus lentement, l'enfant va plus vite), le métier (le soldat se tient droit, le
// lettré avance la tête, l'artisan a les épaules en avant), la richesse (cuivre : le riche lève le menton, le pauvre le baisse), la
// réputation (estime : on se tient droit quand on est considéré), le tempérament (hero_traits : le fier bombe le torse, le sanguin
// gesticule vite, le rêveur regarde ailleurs), la fatigue et le moral du jour, la corpulence. La graine de chacun ajoute sa nuance :
// deux habitants ne se tiennent jamais tout à fait pareil. Lu par human_pose.js (posture), anim_sim.js (cadence des gestes) et
// gest_vary.js (quelle variante d'un geste, de quelle main, avec quelle ampleur), gesture.js (les gestes de son métier). Rien n'est
// sauvegardé : recalculé quand le corps est à l'écran (anim_live.js). La peur se recroqueville, la fierté lève le menton (mettle.js).
import { getNpc, hash2D } from './state.js';
import { traitsOf } from './hero_traits.js';
import { tradeOf } from './livelihood.js';

export const BEAR = Object.freeze({ poor: 25, rich: 600, esteem: 150, tired: 170, low: 70 });
const SOLDIER = /^(guard|scout|warlord|soldier|knight|sergeant|militia)$/, WORKER = /^(smith|farmer|miner|woodcutter|butcher|fisher|hunter|mason|carter|tanner|baker|miller)$/;
const SCHOLAR = /^(scholar|priest|scribe|cultist|healer|alchemist)$/, ROUGH = /^(bandit|raider_bow|brigand|thug)$/;
// Tempérament -> [menton (− levé), torse (− bombé), cadence, profil de petits gestes]
const TMP = { proud: [-0.08, -0.06, 0.95, 'proud'], bold: [-0.04, -0.05, 1.05, ''], hot: [-0.02, -0.03, 1.1, 'hot'], gentle: [0.05, 0.02, 0.95, 'shy'], dreamy: [0.02, 0, 0.92, 'dreamy'],
  grim: [0.06, 0, 0.95, ''], stoic: [0, -0.02, 0.97, ''], wary: [0.03, 0.03, 1.02, 'wary'], jovial: [-0.03, -0.02, 1.06, 'jolly'], pious: [0.08, 0.02, 0.94, 'shy'] };

// Port de i (role : métier lu sur le corps, u.role). out réutilisé.
export function bearingOf(s, i, role, out = {}) {
  const n = getNpc(s, i, {}), age = n.ageLife & 7, h = hash2D(i, s.seed >>> 0, 0xbea7) >>> 0, sd = (h % 1000) / 1000, j = (k) => (((h >>> k) & 255) / 255 - 0.5);
  const tk = traitsOf(s, i).temper.k, T = TMP[tk] || [0, 0, 1, ''], cu = n.copper >>> 0, rich = cu >= BEAR.rich ? 1 : cu < BEAR.poor ? -1 : 0, est = n.esteem | 0;
  const r = role || '', sol = SOLDIER.test(r), wk = WORKER.test(r), sch = SCHOLAR.test(r), rough = ROUGH.test(r) || r === 'beggar';
  let stoop = age >= 4 ? 0.22 + (age - 4) * 0.08 : age < 2 ? -0.02 : 0, chin = T[0] + j(3) * 0.06, chest = T[1] + j(11) * 0.04, rate = T[2];
  if (sol) { stoop -= 0.04; chest -= 0.05; chin -= 0.03; } else if (wk) { stoop += 0.05; chest += 0.03; } else if (sch) { stoop += 0.04; chin -= 0.02; }
  if (rich > 0) { chin -= 0.05; chest -= 0.03; rate *= 0.95; } else if (rich < 0) { chin += 0.05; stoop += 0.04; }
  if (est > BEAR.esteem) { stoop -= 0.03; chin -= 0.02; } // considéré : il se tient droit
  if (n.fatigue > BEAR.tired) { stoop += 0.06; rate *= 0.9; } if (n.moral < BEAR.low) { stoop += 0.05; chin += 0.06; } // las, abattu
  if (n.bodyFat > 170) { chest += 0.03; rate *= 0.95; }
  const m = bearingOf.mettle ? bearingOf.mettle(s, i, r) : null; // peur, fierté, courage (mettle.js, branché par impress_links.js) : ça se voit
  if (m && m.k === 'afraid') { stoop += 0.08; chin += 0.08; chest += 0.03; rate *= 1.08; } else if (m && m.pride >= 0.65) { chin -= 0.05; chest -= 0.03; }
  if (m && m.grit >= 0.68 && m.k !== 'afraid') { chest -= 0.02; stoop -= 0.02; }
  rate *= age < 2 ? 1.15 : age === 2 ? 1.06 : age >= 4 ? 0.84 - (age - 4) * 0.05 : 1;
  out.sd = sd; out.age = age; out.stoop = Math.max(-0.05, Math.min(0.42, stoop + j(19) * 0.04)); out.chin = Math.max(-0.2, Math.min(0.2, chin)); out.chest = Math.max(-0.12, Math.min(0.1, chest));
  out.lean = j(23) * 0.08; out.rate = Math.max(0.7, Math.min(1.25, rate * (1 + j(27) * 0.08))); out.tmp = T[3];
  out.prof = age < 2 ? 'child' : age >= 4 ? 'old' : sol ? 'soldier' : sch ? 'scholar' : rough ? 'rough' : rich > 0 ? 'rich' : wk ? 'worker' : rich < 0 ? 'poor' : '';
  out.armed = sol || rough; out.rich = rich;
  out.hand = (h >>> 12) % 9 === 0 ? 'l' : ''; // un sur neuf est gaucher : ses gestes d'un seul bras en miroir (gest_vary.js)
  const tm = out.tmp; out.amp = age >= 4 || tm === 'shy' || tm === 'dreamy' || (rich > 0 && tm === 'proud') ? 'r' : age < 3 || tm === 'hot' || tm === 'jolly' ? 'a' : sd < 0.18 ? 'a' : sd > 0.84 ? 'r' : ''; // ampleur stable : ni la fatigue ni l'humeur du jour
  out.trade = s.ext ? tradeOf(s, i, n) : ''; // son métier réel (livelihood.js) : quels gestes au travail (gest_trade.js)
  return out;
}
