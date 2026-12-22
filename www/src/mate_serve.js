// www/src/mate_serve.js — Ce que chaque recrue sait faire pour le groupe, selon son ancien métier, son caractère et son passé (pur,
// 0 DOM/Three/aléa). On le lui demande en parlant avec lui : le chasseur part au lièvre (la petite faune comptée de small_life.js),
// le pêcheur tend ses lignes, le paysan cueille, l'aubergiste fait un vrai repas au feu avec ce qu'il y a dans les sacs, l'herboriste
// prépare un remède, le prêtre et le pieux disent la prière, le forgeron monte le feu et juge ta lame, le soldat t'entraîne, le
// marchand estime ton sac, l'économe compte les vivres, l'éclaireur va voir devant, le jovial raconte une histoire à la veillée, le
// palefrenier soigne les bêtes, le mage trace un cercle de garde, le milicien prend le premier tour de garde. Chacun a son rythme (le
// gibier se refait, la prière se dit une fois le jour). Seules les choses possibles ici et maintenant sont proposées.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { mates } from './squad.js';
import { mateState, goOf, sendOn, nearKind } from './mate_go.js';
import { traitsOf } from './hero_traits.js';
import { fireNear } from './npc_wait.js'; import { hearthLit } from './hearth.js';
import { waitState, makeFire } from './camp_set.js';
import { brewOf } from './camp_work.js';
import { brewAlchemy, cookMeal } from './crafting.js';
import { smallAt, huntSmall } from './small_life.js';
import { discLevel, gainXp, D } from './disciplines.js';
import { cohAdd, pairAdd } from './squad_bonds.js';
import { bondAdd, tamedName } from './taming.js';
import { wielded, weaponLore } from './weapon_life.js';
import { itemName } from './interact_env.js';
import { barterTrade } from './locations.js';
import { COOKING_MATRIX } from './data_gear.js';
import { RAW_FOOD } from './inventory.js';
import { heldBy } from './memo.js';
import { memLine } from './memo_say.js';
import { deadwoodAt } from './deadwood.js';
import { lineOf } from './mate_lines.js';
import { jobOf, canDo, emit } from './mate_ask.js';
import { moodOf, sexed, taleSay } from './mate_ask_lines.js';
import { scoutAhead } from './mate_scout.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
const clock = (s) => (s.day | 0) * 1440 + (s.minute | 0);
const hourOf = (s) => ((s.minute / 60) | 0) % 24;
const inv = (s, i) => (s.ext[i] && s.ext[i].inv) || (s.ext[i].inv = {});
const humans = (s) => [s.playerIdx, ...mates(s).filter((i) => !(getNpc(s, i, N).bitFlags & FL.BEAST))];
const lift = (s, L, d) => { for (const j of L) setNpc(s, j, { moral: Math.min(255, getNpc(s, j, N).moral + d) }); };
const DISHES = ['stew', 'roast', 'pie', 'fish', 'bread', 'porridge', 'jerky', 'cheese'];
const PRAYER = { priest: 'Que la lumière garde nos pas, et que nos morts dorment en paix.', pilgrim: 'Comme au sanctuaire : un pas, une prière. Gardez-nous.',
  novice: 'Je ne sais plus bien les mots… mais les dieux comprendront.', pious: 'Gardez-nous, nous et ceux qui nous attendent. Ainsi soit-il.' };
const SPAR = ['Garde haute… voilà. Tu progresses.', 'Encore ! Tu baisses la garde quand tu frappes.', 'Regarde mes pieds, pas ma lame : c\'est là que tout se joue.'];

// Le plat que i peut cuire avec son sac et celui du héros ('' : rien).
export function dishOf(s, i) {
  const a = inv(s, i), b = inv(s, s.playerIdx);
  return DISHES.find((m) => { const need = cookMeal.need[m]; return need && Object.keys(need).every((k) => (a[k] | 0) + (b[k] | 0) >= need[k]); }) || '';
}
// Comment i ferait du feu : 'bag' (un feu dans le sac), 'build' (planches ou bûches, pierres), 'dead' (bois mort à 9 cases), 'chop' (une hache) ; ''.
export function fireWay(s, i) {
  const v = inv(s, i), n = getNpc(s, i, N); if (n.bitFlags & FL.BEAST) return '';
  if ((v.campfire | 0) > 0) return 'bag';
  if (((v.plank | 0) >= 2 || (v.log | 0) >= 2) && ((v.stone | 0) >= 2 || nearKind(s, n.gridX, n.gridY, 'rock', 3))) return 'build';
  if ((v.twig | 0) >= 3 && (v.branch | 0) >= 2) return 'build';
  for (let r = 1; r <= 9; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r && deadwoodAt(s, n.gridX + dx, n.gridY + dy)) return 'dead';
  return n.bitFlags & FL.ALIVE && nearKind(s, n.gridX, n.gridY, 'tree') ? 'chop' : '';
}
// Faire le feu au camp, là où est le héros. Rend ce que makeFire a fait ('' : rien).
export function lightFire(s, i) {
  const w = waitState(s), p = getNpc(s, s.playerIdx, P); if (!w.m) { w.x = p.gridX; w.y = p.gridY; }
  return makeFire(s, w, [i, ...mates(s).filter((j) => j !== i)], i);
}

// Part chasser le petit gibier à quelques cases (le geste du héros n'existe pas pour ça : la course porte son acte).
export function goHunt(s, i) {
  const n = getNpc(s, i, N), a = ((hash2D(i, clock(s), s.seed | 0) >>> 0) % 8) * Math.PI / 4;
  let x = n.gridX + Math.round(Math.cos(a) * 5), y = n.gridY + Math.round(Math.sin(a) * 5);
  for (let k = 0; k < 8 && s.blocked && s.blocked(x, y); k++) { const b = a + (k + 1) * Math.PI / 4; x = n.gridX + Math.round(Math.cos(b) * 5); y = n.gridY + Math.round(Math.sin(b) * 5); }
  return sendOn(s, i, 'hunt', x, y, { life: 30, line: sexed(s, i, 'Je reviens avec du gibier. Ne fais pas de bruit.'), act: huntAct });
}
function huntAct(s, a, g) {
  const share = smallAt(s, g.x, g.y).hare, ok = ((hash2D(a, clock(s), (s.seed | 0) ^ 0x4e7) >>> 0) % 100) < 25 + share * 75;
  if (!ok) { emit(s, a, 'hunt', 'Rien. Le gibier est malin, par ici.', 3); return { ok: false }; }
  huntSmall(s, g.x, g.y, 1); const q = share > 0.6 ? 2 : 1, v = inv(s, a); v.meat = (v.meat | 0) + q; gainXp(s, a, D.TRAQUE, 4);
  emit(s, a, 'hunt', q > 1 ? 'Deux lièvres ! On mange bien, ce soir.' : 'Un lièvre. De quoi tenir.', 3);
  return { ok: true, loot: { meat: q } };
}

// Les services : [qui, ce qu'on lui dit, ce qui le rend possible ici, ce qu'il fait, minutes avant de redemander].
const SV = {
  hunt: [(j, T, O) => j === 'hunter' || j === 'scout' || O === 'poacher', 'Va nous chercher du gibier.', (s, i) => canDo(s, i, 'hunt'), (s, i) => (goHunt(s, i) ? 'J\'y vais. Garde le feu, je reviens.' : ''), 240],
  fish: [(j, T, O) => j === 'fisher' || O === 'sailor' || O === 'fisher', 'Tends tes lignes pour nous.', (s, i) => canDo(s, i, 'fish'),
    (s, i, n) => { const w = nearKind(s, n.gridX, n.gridY, 'water', 9); return w && sendOn(s, i, 'fish', w[0], w[1], { life: 30, line: lineOf(s, i, 'fish') }) ? 'Je vais voir si ça mord.' : ''; }, 120],
  gather: [(j, T, O) => /^(farmer|peasant|herbalist|miller)$/.test(j) || O === 'herbalist' || O === 'shepherd', 'Cueille-nous quelque chose.', (s, i) => canDo(s, i, 'gather'),
    (s, i, n) => { const b = nearKind(s, n.gridX, n.gridY, 'bush', 9); return b && sendOn(s, i, 'gather', b[0], b[1], { line: lineOf(s, i, 'gather') }) ? 'Je vais voir ce que donnent ces buissons.' : ''; }, 120],
  cook: [(j, T) => /^(innkeeper|miller|home)$/.test(j) || T === 'greedy', 'Fais-nous un vrai repas.', (s, i, n) => !!fireNear(s, n.gridX, n.gridY, 3) && !!dishOf(s, i), cook, 180],
  brew: [(j, T, O, s, i) => j === 'herbalist' || j === 'priest' || discLevel(s, i, D.REMEDES) >= 10, 'Prépare-nous un remède.', (s, i) => !!brewOf(s, i), brew, 180],
  pray: [(j, T, O) => j === 'priest' || T === 'pious' || O === 'pilgrim' || O === 'novice', 'Dis une prière pour nous.', () => true, pray, 1200],
  fire: [(j, T, O) => /^(smith|mason|miner|logger)$/.test(j) || O === 'lumber' || O === 'miner' || O === 'smith', 'Monte-nous un feu.',
    (s, i) => { const p = getNpc(s, s.playerIdx, P), w = s.wt && s.wt.wait; return !fireNear(s, p.gridX, p.gridY, 5) && !(w && hearthLit.camp(s, w, 5)) && !!fireWay(s, i); }, fire, 30],
  blade: [(j, T, O) => j === 'smith' || O === 'smith', 'Jette un œil à ma lame.', (s) => !!wielded(s, s.playerIdx), blade, 60],
  spar: [(j, T, O, s, i) => j === 'soldier' || j === 'watch' || T === 'bold' || T === 'hot' || O === 'deserter' || discLevel(s, i, D.MELEE) >= 20, 'Entraînons-nous un peu.',
    (s) => { const h = hourOf(s), w = s.wt && s.wt.wait; return h >= 7 && h < 19 && !!w && w.m >= 2; }, spar, 1200],
  value: [(j, T, O) => j === 'merchant' || T === 'sly' || O === 'peddler', 'Combien vaut ce que je porte ?', (s) => Object.keys(inv(s, s.playerIdx)).length > 0, value, 30],
  count: [(j, T) => T === 'thrifty' || j === 'merchant', 'Combien de jours de vivres nous reste-t-il ?', () => true, count, 30],
  scout: [(j, T, O, s, i) => j === 'scout' || j === 'hunter' || T === 'curious' || discLevel(s, i, D.TRAQUE) >= 20, 'Va voir ce qui nous attend.', (s, i) => !goOf(s, i), (s, i) => scoutAhead(s, i), 120],
  tale: [(j, T, O) => T === 'jovial' || O === 'jester' || j === 'innkeeper', 'Raconte-nous une histoire.', (s) => hourOf(s) >= 18, tale, 1200],
  beasts: [(j, T, O) => j === 'groom' || O === 'shepherd', 'Occupe-toi des bêtes.', (s, i) => beastsNear(s, i).length > 0, beasts, 1200],
  ward: [(j, T, O, s, i) => j === 'mage' || discLevel(s, i, D.CERCLE) >= 10, 'Trace un cercle de garde.', (s, i) => { const w = s.wt && s.wt.wait; return !!w && w.m >= 2 && w.ward !== i; }, ward, 60],
  guard: [(j, T) => j === 'watch' || j === 'soldier' || T === 'wary' || T === 'loyal', 'Prends le premier tour de garde.', (s) => { const h = hourOf(s), w = s.wt && s.wt.wait; return (h >= 18 || h < 5) && !!w && w.m >= 2; }, guard, 600]
};
export const SERVICES = Object.freeze(Object.keys(SV));

// Ce qu'on peut demander à i, ici et maintenant (3 au plus) : [{ k: 'ms:hunt', label }].
export function mateServices(s, i) {
  const e = s.ext[i], n = getNpc(s, i, N); if (!e || !e.follow || n.bitFlags & (FL.BEAST | FL.ASLEEP) || goOf(s, i)) return [];
  const T = traitsOf(s, i), j = jobOf(s, i), M = mateState(s), C = M.sv || {}, now = clock(s), out = [];
  for (const k of SERVICES) {
    const v = SV[k]; if (out.length >= 3 || (C[i + ':' + k] | 0) > now || !v[0](j, T.temper.k, T.origin.k, s, i)) continue;
    if (v[2](s, i, n)) out.push({ k: 'ms:' + k, label: v[1] });
  }
  return out;
}
// Il rend le service k. { text } ; rien de possible : il le dit.
export function doService(s, i, k) {
  const v = SV[k], n = getNpc(s, i, N); if (!v || !v[2](s, i, n)) return { text: 'Pas ici. Pas maintenant.' };
  const text = v[3](s, i, n); if (!text) return { text: 'Je ne peux pas, là.' };
  const M = mateState(s); (M.sv || (M.sv = {}))[i + ':' + k] = clock(s) + v[4];
  s.events.push({ t: 'mate_serve', idx: i, k, tick: s.tick });
  return { text: sexed(s, i, text) };
}

function cook(s, i) {
  const m = dishOf(s, i), a = inv(s, i), b = inv(s, s.playerIdx), need = cookMeal.need[m];
  for (const k in need) { const miss = need[k] - (a[k] | 0); if (miss > 0) { b[k] -= miss; if (!b[k]) delete b[k]; a[k] = (a[k] | 0) + miss; } } // il prend dans ton sac ce qui lui manque
  const r = cookMeal(s, i, m); if (!r.ok) return 'Raté… j\'ai laissé brûler. Pardon.';
  let to = s.playerIdx, worst = -1; for (const j of humans(s)) { const h = getNpc(s, j, N).hunger; if (j !== i && h > worst) { worst = h; to = j; } }
  a[m]--; if (!a[m]) delete a[m]; const t = inv(s, to); t[m] = (t[m] | 0) + 1;
  s.events.push({ t: 'camp_cook', idx: i, meal: m, to, tick: s.tick });
  return `Un ${itemName(m)} comme à l'auberge. ${to === s.playerIdx ? 'Le premier pour toi.' : 'Le premier pour qui a le plus faim.'}`;
}
function brew(s, i) {
  const k = brewOf(s, i), [herb, base] = k.split('_'); if (!k || !brewAlchemy(s, i, herb, base).ok) return '';
  s.events.push({ t: 'crafted', idx: i, out: 'potion_' + k, cat: 'potion', n: 1, tick: s.tick });
  return 'Voilà un remède. Garde-le pour les mauvais jours.';
}
function pray(s, i) {
  lift(s, humans(s), 12); cohAdd(s, 1);
  const T = traitsOf(s, i), j = jobOf(s, i);
  return PRAYER[j] || PRAYER[T.origin.k] || PRAYER.pious;
}
function fire(s, i) { const r = lightFire(s, i); return { fire: 'Voilà, le feu est posé.', built: lineOf(s, i, 'build'), deadwood: 'Je ramasse du bois mort, je reviens.', chop: 'Je vais couper du bois.' }[r] || ''; }
function blade(s, i) {
  const L = weaponLore(wielded(s, s.playerIdx)); if (!L) return 'Tu n\'as rien à me montrer. Prends au moins un couteau.';
  const k = L.kills, name = L.name ? `« ${L.name} »… ` : '';
  return `${name}Une lame ${L.stageFr.toLowerCase()}, ${k ? `${k} vie${k > 1 ? 's' : ''} prise${k > 1 ? 's' : ''}` : 'vierge de sang'}. ${L.q >= 3 ? 'Belle facture : celui qui l\'a forgée connaissait son métier.' : 'Le fil tient. Graisse-la, le soir.'}`;
}
function spar(s, i) {
  const me = s.playerIdx; gainXp(s, me, D.MELEE, 12); gainXp(s, i, D.MELEE, 8); cohAdd(s, 1);
  for (const j of [me, i]) setNpc(s, j, { fatigue: Math.min(255, getNpc(s, j, N).fatigue + 12) });
  s.events.push({ t: 'mate_spar', idx: i, to: me, tick: s.tick });
  return SPAR[moodOf(s, i)];
}
function value(s, i) {
  const v = inv(s, s.playerIdx); let sum = 0, top = '', tv = 0;
  for (const k in v) { const x = barterTrade.valueOf(k) * (v[k] | 0); sum += x; if (barterTrade.valueOf(k) > tv) { tv = barterTrade.valueOf(k); top = k; } }
  return `À vue de nez, ton sac vaut ${sum} cuivres au marché. ${top ? itemName(top)[0].toUpperCase() + itemName(top).slice(1) + ', c\'est ce qui se vendra le mieux.' : ''}`.trim();
}
function count(s, i) {
  const L = humans(s); let u = 0;
  for (const j of L) { const v = inv(s, j); for (const k in v) { const c = COOKING_MATRIX[k], r = RAW_FOOD[k]; if (c && !c.drink) u += (c.hunger | 0) * 2 * v[k]; else if (r && k !== 'rot') u += r[0] * 3 * v[k]; } }
  const d = Math.floor(u / (120 * L.length));
  return d < 1 ? `À ${L.length}, on n'a même pas de quoi tenir une journée. Il faut trouver à manger.` : `À ${L.length}, on a de quoi tenir ${d} jour${d > 1 ? 's' : ''}. ${d < 3 ? 'Ce n\'est pas beaucoup.' : 'On voit venir.'}`;
}
function tale(s, i) {
  const me = s.playerIdx, m = heldBy(s, i, (x) => x[5] >= 4 && (x[2] === me || x[3] === me))[0];
  const text = m ? `Vous vous souvenez ? ${memLine(s, i, m, me)} On en parlera encore dans vingt ans.` : taleSay(s, i);
  lift(s, humans(s), 10); cohAdd(s, 2); for (const j of mates(s)) if (j !== i) pairAdd(s, i, j, 2);
  return text;
}
const beastsNear = (s, i) => { const n = getNpc(s, i, N); return mates(s).filter((j) => { const b = getNpc(s, j, P); return b.bitFlags & FL.BEAST && Math.max(Math.abs(b.gridX - n.gridX), Math.abs(b.gridY - n.gridY)) <= 8; }); };
function beasts(s, i) {
  const L = beastsNear(s, i);
  for (const j of L) { const b = getNpc(s, j, P); setNpc(s, j, { hp: Math.min(b.maxHp, b.hp + Math.ceil(b.maxHp / 4)) }); bondAdd(s, j, 2); }
  return L.length === 1 ? `J'ai regardé les pattes et les dents de ${tamedName(getNpc(s, L[0], P))}. Tout va bien.` : 'J\'ai regardé les pattes et les dents de chacune. Elles vont bien.';
}
function ward(s, i) { const w = s.wt.wait; w.ward = i; s.events.push({ t: 'npc_act', idx: i, kind: 'grave', o: 'ward', x: w.x, y: w.y, tick: s.tick }); return lineOf(s, i, 'ward'); }
function guard(s, i) { waitState(s).first = i; return 'Dors tranquille : je prends le premier tour.'; }
