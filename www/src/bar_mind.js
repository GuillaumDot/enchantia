// www/src/bar_mind.js — Devant un obstacle, chacun trouve sa solution (pur, headless, 0 aléa). La seconde moitié de la règle commune : « je
// juge, j'ajuste ». Ce que sait faire i (meansOf : sa force contre le poids, une hache, ses mains libres, son âge, son rang), ce que vaut son
// but (hâte), son caractère : une seule échelle, le temps que ça lui prendrait, en secondes, corrigé par ce qui lui coûte. Le moins cher gagne :
//   round contourner · over enjamber · clear pousser ou emporter · cut débiter à la hache · help demander un coup de main (à un voisin
//   choisi pour ses bras ou son outil) · wait patienter · quit renoncer · lurk (un brigand) attendre là ceux que l'obstacle arrête.
// helpFor : à qui demander. askAid : l'autre accepte-t-il ? Lien, caractère, ce qu'il fait, fatigue, une pièce promise par qui en a.
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { canRest } from './movables.js';
import { effort, forceOf, objInfo, HEFT } from './heft.js';
import { toolOwned } from './tool_hand.js';
import { traitsOf } from './hero_traits.js';
import { affOf } from './mind_will.js';
import { npcRole } from './npc_look.js';
import { toteOf } from './tote.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
// see : jusqu'où l'on cherche de l'aide ; s : secondes par case ; cut : le temps de débiter un tronc ; coin : la pièce promise ; quit : ce que coûte de renoncer
export const WILL_BAR = Object.freeze({ see: 9, s: 1.1, over: 3, cut: 16, clear: 5, ask: 8, wait: 14, quit: 55, coin: 2, rich: 60 });
const LORD = /^(noble|king|queen|prince|princess|mayor|lord|scholar|priest)$/, LOG = /^(logger|woodcutter|carpenter)$/;

// Ce dont i est capable, là, maintenant. beast : une bête (ni mains ni outil) ; foe : brigand ; lord : il fait faire ; frail : trop jeune, trop vieux, blessé.
export function meansOf(s, i) {
  const n = getNpc(s, i, N), e = s.ext[i] || {}, f = n.bitFlags, stage = n.ageLife & 7, role = npcRole(n, e), beast = !!(f & FL.BEAST);
  return { beast, foe: !beast && !!(f & FL.HOSTILE), lord: LORD.test(role) || !!e.royal, frail: beast || stage < 3 || n.hp < n.maxHp * 0.45, tired: n.fatigue > 190 || stage > 3,
    hands: !beast && !toteOf(s, i), axe: !beast && toolOwned(s, i, 'chop') !== null, log: LOG.test(role), force: beast ? 0 : forceOf(s, i), k: beast ? '' : traitsOf(s, i).temper.k, coin: n.copper | 0, role };
}

// Prix (en cases) d'ouvrir un obstacle, pour wayThrough. 999 : non. m : meansOf.
export function priceOf(s, i, m) {
  return (b) => {
    if (b.k === 'being') return b.who === s.playerIdx ? 12 : 6; // quelqu'un : il finira par bouger, mais le tour vaut mieux
    if (b.k === 'cart') return 40;
    if (b.k === 'log') return m.frail && !m.beast ? 30 : 6;
    if (b.k !== 'obj' || m.beast) return 999;
    return (effort(s, i, b.kg, 0.55 * objInfo(b.o.k).roll).ok && !m.frail ? 5 : 22) + (b.o.rec && b.o.rec.no === s.day ? 30 : 0);
  };
}

const TEMPER = { hot: { clear: 0.7, wait: 1.8, help: 1.3 }, bold: { over: 0.6, clear: 0.8, wait: 1.5 }, stoic: { wait: 0.6, help: 1.3 }, wary: { round: 0.8, over: 1.4 }, gentle: { help: 0.8, wait: 0.8 }, proud: { help: 1.7, quit: 1.3 },
  sly: { round: 0.8, help: 0.7, clear: 1.4 }, dreamy: { round: 0.7, quit: 0.8 }, thrifty: { cut: 0.7 }, hardy: { clear: 0.7, cut: 0.7 }, jovial: { help: 0.6 }, grim: { help: 1.6, clear: 0.8 }, pious: { wait: 0.7 }, curious: { round: 0.9 }, greedy: { clear: 1.4, quit: 0.8 }, loyal: { clear: 0.8, quit: 1.4 } };

// Le choix de i. free, thru : wayThrough sans prix, avec prix. rush 0..1 : sa hâte. -> { how, bar, path, cost, why }.
export function decide(s, i, free, thru, m, rush = 0.3) {
  const T = TEMPER[m.k] || {}, W = WILL_BAR, L = [], add = (how, t, more) => L.push(Object.assign({ how, cost: t * (T[how] || 1) }, more)), b = thru && thru.ok ? thru.bars[0] : null, walk = thru ? thru.n * W.s : 0;
  if (free.ok) add('round', free.n * W.s, { path: free.path });
  if (b) {
    const alone = b.k === 'obj' ? effort(s, i, b.kg, 0.55 * objInfo(b.o.k).roll) : null;
    if (b.k === 'log') {
      if (m.hands && !m.frail) add('over', walk + W.over + (m.tired ? 4 : 0));
      if (m.axe && m.hands && !m.frail && !m.foe) add('cut', walk + W.cut * (m.log ? 0.1 + rush * 0.2 : 1) * (m.tired ? 1.6 : 1)); // le bûcheron dégage la route, c'est son métier
      if (m.foe) add('lurk', 6);
    }
    if (alone && alone.ok && m.hands && !m.frail && !m.lord) add('clear', walk + W.clear + alone.ticks * 0.3 + (m.tired ? 4 : 0));
    if (!m.beast && !m.foe && (b.k === 'obj' || b.k === 'log')) { const h = helpFor(s, i, b, m); if (h.length) add('help', walk + W.ask + (m.lord ? 0 : 5) + (alone && alone.ok ? 6 : 0), { who: h }); }
    if (b.k === 'being' || b.k === 'cart') add('wait', walk + W.wait * (b.k === 'cart' ? 1.6 : 1));
  }
  if (!b && free.h > 0) add('wait', W.wait + 60); // rien à ouvrir : seule l'heure changera quelque chose
  add('quit', W.quit * (0.5 + rush), {});
  L.sort((a, c) => a.cost - c.cost); return Object.assign(L[0], { bar: b, path: L[0].path || (thru ? thru.path : null) });
}

// À qui i peut-il demander un coup de main pour l'obstacle b ? Les voisins éveillés, dehors, inoccupés, dans l'ordre : l'outil ou la force qu'il faut, puis l'amitié.
export function helpFor(s, i, b, m = meansOf(s, i)) {
  const need = b.k === 'obj' ? effort(s, i, b.kg, 0.55 * objInfo(b.o.k).roll) : null, out = [];
  for (let j = 0; j < s.npcCount; j++) {
    const e = s.ext[j], r = s.rt && s.rt[j]; if (j === i || j === s.playerIdx || !e || !r || r.in || s.tick - r.seen > 20 || e.follow || e.cart !== undefined || e.on) continue;
    const n = getNpc(s, j, P), d = cheb(n.gridX, n.gridY, b.x, b.y); if (d > WILL_BAR.see || !aidFit(s, j, n)) continue;
    const axe = b.k === 'log' && toolOwned(s, j, 'chop') !== null, f = forceOf(s, j);
    if (b.k === 'log' ? !axe : f * HEFT.team + (m.frail || m.lord ? 0 : need.have) < need.need) continue; // ni l'outil, ni les bras
    out.push([j, affOf(s, i, j) / 10 - d + (axe ? 4 : 0)]);
  }
  return out.sort((a, c) => c[1] - a[1]).slice(0, 3).map((x) => x[0]);
}
const NOPE = FL.PLAYER | FL.COMBAT | FL.PRISON | FL.FLEE | FL.DEAD | FL.CARCASS | FL.ASLEEP | FL.BEAST | FL.HOSTILE;
const aidFit = (s, j, n) => (n.bitFlags & (FL.ALIVE | NOPE)) === FL.ALIVE && (n.ageLife & 7) >= 3 && n.hp > n.maxHp * 0.5 && !toteOf(s, j) && !(s.react && s.react[j] && s.react[j].t > s.tick);

// j aide-t-il a ? { ok, why : love (il tient à lui), kind (bonne pâte), coin (pour une pièce) | busy, tired, grudge, no, coin (combien) }. Toujours la même réponse le même jour.
export function askAid(s, a, j, rush = 0) {
  const n = getNpc(s, j, P), ma = getNpc(s, a, N).copper | 0, t = traitsOf(s, j).temper.k, aff = affOf(s, j, a), r = (s.rt && s.rt[j]) || {}, luck = ((hash2D(a, j, s.day * 31 + (s.seed | 0)) >>> 0) % 40) - 20;
  if (n.fatigue > 215) return { ok: false, why: 'tired' };
  if (aff < -25) return { ok: false, why: 'grudge' };
  let v = 12 + aff + luck + ({ jovial: 22, loyal: 20, gentle: 24, pious: 12, hardy: 8, curious: 6, grim: -14, proud: -12, wary: -12, hot: -6, greedy: -14, sly: -10, thrifty: -8 }[t] || 0) - (r.dv ? 18 : 0) - (r.act === 'work' ? 8 : 0) - (n.fatigue > 160 ? 12 : 0) + rush * 15;
  if (v >= 0) return { ok: true, why: aff > 35 ? 'love' : 'kind', coin: 0 };
  const pay = WILL_BAR.coin + (/^(greedy|sly|thrifty)$/.test(t) ? 1 : 0); if (v > -40 && ma >= WILL_BAR.rich / 2 + pay) return { ok: true, why: 'coin', coin: pay };
  return { ok: false, why: r.dv || r.act === 'work' ? 'busy' : 'no' };
}
export const aidSpot = (s, o, dx, dy) => !canRest(s, o, o.x + dx, o.y + dy); // l'objet peut-il glisser d'une case par là ?
