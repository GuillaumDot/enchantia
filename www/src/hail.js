// www/src/hail.js — Les brigands interpellent avant d'attaquer (pur, 0 DOM/Three/aléa). Même règle pour tous : le héros ou un habitant
// qu'un brigand a repéré (judge.js : il veut sa bourse et se sent de taille) n'est pas chargé d'emblée, il est hélé. La demande vient de
// ce que le brigand veut : au roulier sa charge (hail_road.js), à l'affamé le pain du sac ; la bande qui vit sur le dos d'un bourg (ou
// le brigand qui doute) veut un péage, les autres la bourse entière. La victime répond : payer, marchander, dire qu'elle n'a rien, supplier, crier que la garde arrive, le
// défier, fuir, dégainer ; un habitant choisit selon son caractère, sa bourse, ses forces et les gardes autour (npcAnswer). Le brigand
// réagit selon la réponse ET ses envies (reactTo) : il prend et s'en va ; prend tout et cogne pour la leçon (sanguin ou taciturne très
// sûr de lui) ; vide aussi le sac (rusé ou gourmand) ; fouille le menteur (rusé, méfiant, bourse qui tinte) ; épargne le miséreux ou
// celui qui supplie (pieux, doux, loyal) ; se moque ; recule devant plus fort que lui ; détale devant la garde ; insiste ; attaque.
// settle applique : pièces et vivres passent vraiment de l'un à l'autre, et l'événement 'robbed' fait le reste (souvenir de la victime,
// nouvelle qu'elle portera, route qu'on évitera, geste du poing), le méfait compte pour la bande (causes.note). Rien n'est sauvegardé.
import { MATH_CAPS } from './data_world.js';
import { COOKING_MATRIX } from './data_gear.js';
import { RAW_FOOD } from './inventory.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { traitsOf } from './hero_traits.js';
import { judge, JUDGE } from './judge.js';
import { speedOf } from './perceive.js';
import { strike } from './eco_hunt.js';
import { isFighter } from './npc_react.js';
import { inParty, isFeud } from './relations.js';
import { jingles } from './money.js';
import { causeOf, causesOn, recOf, note } from './causes.js';
import { REPLY, ANSWER, pickLine } from './hail_lines.js';
import { ROAD, cartOfV, loadOf, mounted, loot, whips } from './hail_road.js';

const FL = MATH_CAPS.FLAGS, N = {}, O = {}, G = {};
// voice : portée de la sommation (cases) ; close : il vient à deux pas ; toll : péage ; poor : en dessous, on est vraiment sans le sou ;
// hungry : faim qui fait demander du pain ; calm : pas de répit après l'échange ; beat : coup de la leçon ; guards : garde « juste derrière » ;
// answer : pas laissés au héros pour répondre ; think, reply : pas avant la réponse d'un habitant, puis avant la réplique ; hold : durée max.
export const HAIL = Object.freeze({ voice: 6, close: 2, toll: 12, poor: 3, hungry: 150, calm: 1200, beat: 6, guards: 10, answer: 150, think: 18, reply: 16, hold: 600, shelter: 400 });
export const ANSWERS = Object.freeze(['pay', 'haggle', 'poor', 'plead', 'warn', 'defy', 'flee', 'strike', 'mute']);
export const LEAVE = Object.freeze({ take: 1, accept: 1, strip: 1, beat: 1, search: 1, spare: 1, mock: 1, back: 1, flee: 1 }); // il s'en va
const CRUEL = { hot: 1, grim: 1 }, SOFT = { pious: 1, gentle: 1, loyal: 1 }, KEEN = { sly: 1, wary: 1 }, GRAB = { sly: 1, greedy: 1 };
const PROUD = { proud: 1, hot: 1, bold: 1 }, GULL = { dreamy: 1, curious: 1, jovial: 1 }, LIAR = { sly: 1, thrifty: 1 };
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
const xt = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
export const roll = (s, a, b, k = 0) => (hash2D(a * 31 + k * 977, b ^ (s.tick >>> 3), s.seed | 0) >>> 0) % 100;

// État transitoire : s.hl = { b: { brigand: échange en cours }, dn: { victime: jour où elle a été hélée }, hh }.
export const hl = (s) => s.hl || (s.hl = { b: {}, dn: {}, hh: {} }); // hh : brigand -> jour où il a eu affaire au héros

// Un vivre dans le sac de v (clé), ou ''.
export function foodOf(s, v) {
  const inv = (s.ext[v] && s.ext[v].inv) || {};
  for (const k in inv) if ((inv[k] | 0) > 0 && (COOKING_MATRIX[k] || (RAW_FOOD[k] && k !== 'rot'))) return k;
  return '';
}
// Un garde ou un chasseur éveillé, du bourg, à HAIL.guards cases de v (le brigand ex exclu) ?
export function guardsNear(s, v, ex = -1) {
  const q = getNpc(s, v, O);
  for (let j = 0; j < s.npcCount; j++) {
    if (j === v || j === ex || j === s.playerIdx) continue;
    const g = getNpc(s, j, G); if ((g.bitFlags & (FL.ALIVE | FL.ASLEEP)) !== FL.ALIVE || g.faction !== 1 || cheb(g, q) > HAIL.guards) continue;
    if (isFighter(g, s.ext[j])) return true;
  }
  return false;
}

// i vit-il de la route au point de héler plutôt que de charger ? Un brigand (pas une bête), qui n'en veut pas personnellement à v
// (frappé à l'instant, rancune, assassin sous contrat, ennemi juré) : ceux-là ne parlent pas, ils frappent.
export function robber(s, i, v) {
  const n = getNpc(s, i, N), e = s.ext[i] || {};
  if (!(n.bitFlags & FL.HOSTILE) || n.bitFlags & FL.BEAST || (n.ageLife & 7) < 3 || e.asn || e.follow) return false;
  return !((e.prov | 0) > s.tick || (v === s.playerIdx && (isFeud(s, i) || (e.nm && e.nm[0] < 0 && e.nm[1] >= 1)))); // ext.nm : ennemi juré (nemesis.js)
}

// Ce que b demande à v. mood : verdict de judge (attack, ambush, stand) : celui qui doute se contente d'un péage.
export function demandOf(s, b, v, mood = 'attack') {
  const n = getNpc(s, b, N), q = getNpc(s, v, O), c = causeOf(s, b), cash = q.copper | 0, f = foodOf(s, v);
  const ld = loadOf(s, v); if (ld > 0) return { k: 'load', c: Math.min(ld, ROAD.load + (roll(s, b, v, 2) & 1)), f: '' }; // le roulier : sa charge
  if (f && ((n.hunger | 0) >= HAIL.hungry || (c && c.famine))) return { k: 'food', c: 0, f };
  if (mood === 'stand' || (c && c.doing === 'racket')) return { k: 'toll', c: HAIL.toll, f: '' };
  return { k: 'purse', c: cash, f: '' };
}

// La réponse d'un habitant v hélé par b (round 1 : il a déjà répondu une fois, le brigand insiste).
export function npcAnswer(s, v, b, dem, round = 0) {
  const q = getNpc(s, v, O), e = s.ext[v] || {}, tk = traitsOf(s, v).temper.k, J = judge(s, v, b), h = roll(s, v, b, round + 5), cash = q.copper | 0;
  const has = dem.k === 'food' ? !!dem.f || cash > 0 : dem.k === 'load' ? loadOf(s, v) > 0 || cash > 0 : cash > 0, near = guardsNear(s, v, b), ride = mounted(s, v);
  if ((q.ageLife & 7) < 3) return h < 50 ? 'plead' : 'flee';
  if (isFighter(q, e) || inParty(s, v)) return J.k === 'attack' || J.k === 'ambush' ? 'strike' : J.k === 'shun' ? (near && round === 0 ? 'warn' : 'pay') : 'defy'; // garde, chasseur, recrue
  if (near && round === 0 && h < 70) return 'warn';
  if (ride && h < 55) return 'flee'; // en selle : il pique des deux
  if (round === 0 && dem.k === 'load' && whips.dares(s, v, h)) return 'flee'; // le roulier hardi fouette sa bête et force le passage
  if (!has) return h < 60 ? 'poor' : 'plead';
  if (round === 0 && LIAR[tk] && h < 55) return dem.k === 'toll' || dem.k === 'load' ? 'haggle' : 'poor'; // le rusé ment, l'économe marchande
  if (round === 0 && (tk === 'thrifty' || tk === 'greedy') && h < 60) return 'haggle';
  if (PROUD[tk] && J.grit >= 0.8) return 'defy';
  if (tk === 'wary' && !cartOfV(s, v) && speedOf(s, v) >= speedOf(s, b)) return 'flee'; // le roulier ne laisse pas sa charrette
  if (SOFT[tk] && round === 0 && h < 60) return 'plead';
  return 'pay';
}

// La réaction du brigand b à la réponse ans de v : { r, c (pièces prises), f (vivre pris), line }. Ses envies : avidité et cran (judge),
// faim, tempérament ; ce qu'il voit (bourse qui tinte, âge, gardes). round : 0 à la première réponse, 1 s'il a déjà insisté.
export function reactTo(s, b, v, ans, dem, round = 0) {
  const J = judge(s, b, v), tk = traitsOf(s, b).temper.k, q = getNpc(s, v, O), cash = q.copper | 0, h = roll(s, b, v, round), age = q.ageLife & 7;
  const cruel = !!CRUEL[tk] && J.grit >= 2, soft = !!SOFT[tk], keen = !!KEEN[tk] || jingles(s, v) || !!(reactTo.smells && reactTo.smells(s, v, b)), want = J.want, grit = J.grit, food = dem.f && foodOf(s, v) === dem.f ? dem.f : '';
  const owed = dem.k === 'toll' ? Math.min(cash, dem.c | 0) : dem.k === 'food' ? (food ? 0 : cash) : dem.k === 'load' ? 0 : cash, gd = dem.k === 'load' ? Math.min(dem.c | 0, loadOf(s, v)) : 0; let r = 'take';
  switch (ans) {
    case 'pay': r = cruel && h < 30 ? 'beat' : GRAB[tk] && grit >= 1.6 && h < 40 && foodOf(s, v) ? 'strip' : 'take'; break;
    case 'haggle': r = round > 0 ? 'take' : soft || want < 1 || h < 35 ? 'accept' : 'insist'; break;
    case 'poor': r = gd > 0 ? 'search' : cash < HAIL.poor ? (food ? 'take' : soft || h < 50 ? 'spare' : 'mock') : keen || h < 25 ? 'search' : soft ? 'spare' : 'mock'; break; // il ment ? le rusé le fouille
    case 'plead': r = soft || cash < HAIL.poor || age < 3 || age >= 4 ? (soft || h < 60 ? 'spare' : 'take') : cruel ? 'beat' : 'take'; break;
    case 'warn': r = guardsNear(s, v, b) || (GULL[tk] && h < 50) || h < 12 ? 'flee' : round > 0 ? (grit >= 1 ? 'attack' : 'back') : 'insist'; break;
    case 'defy': r = grit < 0.9 ? 'back' : PROUD[tk] || grit >= JUDGE.ambush || want >= JUDGE.hot || h < 50 ? 'attack' : 'back'; break;
    case 'mute': r = grit >= 1 ? 'attack' : 'back'; break;
    case 'flee': r = mounted(s, v) || whips.on(s, v) ? 'mock' : want >= JUDGE.hot || (want >= 0.8 && speedOf(s, b) > speedOf(s, v)) ? 'chase' : 'mock'; break;
    case 'strike': r = grit < 0.6 ? 'back' : 'attack'; break;
  }
  if ((r === 'take' || r === 'beat') && !owed && !food && !gd) r = soft ? 'spare' : 'mock'; // rien à prendre
  const c = r === 'accept' ? Math.floor(owed / 2) : r === 'take' || r === 'beat' ? owed : r === 'strip' || r === 'search' ? cash : 0;
  const g = !gd ? 0 : r === 'accept' ? Math.max(1, gd >> 1) : r === 'take' || r === 'beat' ? gd : r === 'strip' || r === 'search' ? gd + ROAD.more : 0; // sacs de la charrette
  const f = r === 'strip' ? foodOf(s, v) : (r === 'take' || r === 'beat' || r === 'search') && dem.k === 'food' ? food : '';
  const pool = r === 'insist' && ans === 'warn' ? REPLY.bluff : r === 'take' && ans !== 'pay' ? REPLY.grab : REPLY[r]; // il prend malgré les larmes
  return { r, c, f, g, ans, line: pickLine(pool, h + 7), beat: r === 'beat' || (r === 'search' && cruel) };
}

reactTo.smells = null; // (s, menteur, celui qui écoute) -> il flaire le mensonge : reserve.smells, branché par sim_core (même flair que le héros)

// Applique la réaction R de b envers v : transferts, coup, calme, événements. Retourne R.
export function settle(s, b, v, R) {
  const n = getNpc(s, b, N), q = getNpc(s, v, O), c = Math.min(R.c | 0, q.copper | 0);
  if (c > 0) { setNpc(s, v, { copper: (q.copper | 0) - c }); setNpc(s, b, { copper: (getNpc(s, b, N).copper | 0) + c }); }
  if (R.f) { const a = xt(s, v).inv, z = xt(s, b).inv; if ((a[R.f] | 0) > 0) { a[R.f]--; if (!a[R.f]) delete a[R.f]; z[R.f] = (z[R.f] | 0) + 1; } else R.f = ''; }
  R.c = c; R.g = R.g > 0 ? (R.gk = loot(s, b, v, R.g)).length : 0; // la charge passe de la charrette à son sac
  if (R.beat) { const hp = getNpc(s, v, O).hp | 0, d = Math.min(HAIL.beat + ((n.level | 0) >> 1), hp - 1); if (d > 0) strike(s, b, v, d); } // la leçon, jamais le coup de grâce
  if (v !== s.playerIdx && R.r !== 'insist') setNpc(s, v, { moral: Math.max(0, (getNpc(s, v, O).moral | 0) - (c > 0 || R.f || R.g ? 20 : 8)) });
  if (LEAVE[R.r]) xt(s, b).calm = s.tick + HAIL.calm; // il a ce qu'il voulait, ou il renonce : il ne revient pas à la charge
  s.events.push({ t: 'hail', k: 'react', a: b, d: v, r: R.r, ans: R.ans, c, f: R.f, g: R.g, line: R.line, tick: s.tick });
  if (c > 0 || R.f || R.g) {
    s.events.push({ t: 'robbed', idx: v, by: b, c, f: R.f, g: R.g, how: 'hail', tick: s.tick }); // souvenir, nouvelle, route évitée (memo_feed, tid_born, news)
    const g = s.ext[b] && s.ext[b].grp; if (g !== undefined && causesOn(s) && recOf(s, g)) note(s, 'rob', g, { x: q.gridX, y: q.gridY, coins: c, food: R.f ? 1 : 0, goods: R.g, prey: v }, 1);
  }
  return R;
}
// La réplique de la victime (bulle) pour sa réponse.
export const answerLine = (s, v, ans) => pickLine(ANSWER[ans === 'flee' && whips.on(s, v) ? 'whip' : ans], roll(s, v, v, 3));
