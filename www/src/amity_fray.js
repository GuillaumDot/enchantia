// www/src/amity_fray.js — Les rixes entre gens de deux bourgs en froid (pur, 0 DOM/Three ; aléa = graine). Quand un habitant croise
// celui d'un bourg avec qui le sien est en froid ou brouillé (npc_cross), ou qu'une bourrade éclate entre eux (npc_spat), les mots
// peuvent tourner aux poings : jamais d'arme, jamais de mort (les coups s'arrêtent à 55 % des points de vie), un bleu, parfois un
// homme à terre quelques secondes. Sous les yeux du héros la rixe se joue coup par coup (événement 'fray' : start, hit, part, end) ;
// le garde du bourg accourt, sépare et juge (loi 'brawl' du lieu : amende ou geôle) ; le héros peut s'interposer. Loin de lui elle se
// règle en un appel. Chaque rixe refroidit l'entente des deux bourgs (amity.js), laisse un souvenir au battu et fait une nouvelle.
import { PRIO } from './act_rank.js';
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { realX } from './fold.js';
import { transientOf } from './climate.js';
import { traitsOf } from './hero_traits.js';
import { placeAt } from './repute.js';
import { strike } from './eco_hunt.js';
import { knockOut } from './afflict.js';
import { markZone } from './wounds.js';
import { remember } from './memo.js';
import { favor } from './mind_will.js';
import { sway } from './soul.js';
import { addOpinion } from './npc_bonds.js';
import { watchNear, npcSentence } from './law_npc.js';
import { inView } from './cause_acts.js';
import { utter } from './listen.js';
import { birth } from './tidings.js';
import { give } from './tid_carry.js';
import { AMITY, WHY, tie, warm, pairOf } from './amity.js';
import { jeer } from './amity_lines.js';
import { missionOf } from './amity_envoy.js';

export const FRAY = Object.freeze({ beat: 14, words: 3, max: 8, enough: 12, floor: 0.55, dmg: [2, 4], day: 3, again: 2, odds: [9, 4], see: 16, ko: 90, long: 420, cold: -3, down: -5, part: -1, reach: 3 }); // pas entre deux temps, temps de mots avant les poings, coups au plus, dégâts qui font céder, plancher de vie, dégâts d'un coup, rixes par jour, jours entre deux rixes des mêmes bourgs, 1 chance sur 9 (froid) ou 4 (brouille), portée du garde, pas à terre, durée au plus, entente, portée du héros
const FL = MATH_CAPS.FLAGS, A = {}, B = {}, G = {}, OUT = /^(mayor|king|consort|prince|guard)$/, MILD = /^(gentle|dreamy|pious|jovial)$/, HOT = /^(hot|bold|proud|grim)$/;
const cheb = (p, q) => Math.max(Math.abs(realX(p.gridX) - realX(q.gridX)), Math.abs(p.gridY - q.gridY));
const st = (s) => { const wt = transientOf(s); return wt.fry || (wt.fry = { L: [], d: 0, n: 0, last: {} }); };
const up = (n) => !!(n.bitFlags & FL.ALIVE) && !(n.bitFlags & (FL.ASLEEP | FL.PRISON | FL.COMBAT | FL.HOSTILE));
const temper = (s, i) => traitsOf(s, i).temper.k;

// Les bourgs de a et de b s'ils peuvent en venir aux mains : deux habitants de deux bourgs en froid, ni maire, ni garde, ni soldat, ni émissaire.
function sides(s, a, b) {
  const ea = s.ext[a], eb = s.ext[b]; if (!ea || !eb || a === s.playerIdx || b === s.playerIdx) return null; const ta = ea.town, tb = eb.town;
  if (ta === undefined || tb === undefined || ta === tb || ta >= 100 || tb >= 100 || tie(s, ta, tb) > AMITY.cold) return null;
  if (OUT.test(ea.job || '') || OUT.test(eb.job || '') || ea.unit !== undefined || eb.unit !== undefined || ea.guet || eb.guet || ea.follow || eb.follow) return null;
  return missionOf(s, a) || missionOf(s, b) ? null : [ta, tb];
}
// Qui est mené par un autre module (roulier, marcheur, éclaireur, cavalier) ne s'arrête pas : sa rixe se règle loin du héros ou pas du tout.
const led = (s, i) => { const e = s.ext[i]; return !!e && (e.cart !== undefined || !!e.walk || !!e.go || e.mount !== undefined); };
// Occupé avec le héros : il lui parle, vient le trouver, ou l'arrête.
const held = (s, i) => { const T = s._tc && s._tc.get(i); return !!(T && T.open) || !!(s._mt && s._mt.who === i) || !!(s.arrest && s.arrest.by === i); };
// npc_cross.cross.first : deux passants se croisent. Rend 1 si la causerie tourne à la rixe (elle n'a pas lieu), 0 sinon.
export function meetFoe(s, a, b, h) {
  if (!s.w || !s.w.dpl || s.combat) return 0; const T = sides(s, a, b); if (!T) return 0;
  return (h >>> 12) % FRAY.odds[tie(s, T[0], T[1]) <= AMITY.feud ? 1 : 0] ? 0 : start(s, a, b, h) ? 1 : 0;
}
// npc_spat.shove.rise : une bourrade entre gens de deux bourgs en froid ne s'arrête pas là.
export const rise = (s, a, b) => (s.w && s.w.dpl && !s.combat && sides(s, a, b) ? !!start(s, a, b, hash2D(a, b, s.tick) >>> 0, false, true) : false);

// La rixe part entre a et b (force : sans regarder les quotas du jour, pour les tests et les scènes ; first : a a déjà porté la main sur b). Rend la rixe, ou null.
export function start(s, a, b, h = 0, force = false, first = false) {
  const T = sides(s, a, b); if (!T) return null; const S = st(s), key = pairOf(T[0], T[1]); if (S.d !== s.day) { S.d = s.day; S.n = 0; }
  if (!force && (S.n >= FRAY.day || S.last[key] > s.day - FRAY.again || S.L.length)) return null;
  const na = getNpc(s, a, A), nb = getNpc(s, b, B); if (!up(na) || !up(nb) || (s.react && (s.react[a] || s.react[b])) || held(s, a) || held(s, b)) return null;
  const x = realX(na.gridX), y = na.gridY, at = placeAt(x, y), home = !first && (at === T[1] || (at !== T[0] && HOT.test(temper(s, b)) && !HOT.test(temper(s, a)))); // chez soi, on cherche l'étranger ; ailleurs, le plus vif
  const [p, q, tp, tq] = home ? [b, a, T[1], T[0]] : [a, b, T[0], T[1]]; if (!force && MILD.test(temper(s, p))) return null; // un doux ne cherche pas la bagarre
  const seen = inView(s, x, y, 4); if (seen && (led(s, a) || led(s, b))) return null; S.n++; S.last[key] = s.day;
  const f = { a: p, b: q, ta: tp, tb: tq, town: at >= 0 && at < 100 ? at : -1, x, y, t0: s.tick, at: s.tick + FRAY.beat, n: 0, g: -2, ha: 0, hb: 0, h };
  if (!seen) { far(s, f); return f; }
  S.L.push(f); f.seen = 1; if (start.seen) start.seen(s, f); // les badauds (sf_crowd.js)
  const end = s.tick + FRAY.long + 40, R = s.react || (s.react = {}); R[p] = { act: 'fray', tg: q, t: end }; R[q] = { act: 'fray', tg: p, t: end };
  s.events.push({ t: 'fray', k: 'start', a: p, b: q, ta: tp, tb: tq, town: f.town, x, y, tick: s.tick });
  utter(s, p, q, jeer(s, 'open', tp, tq, h), { vol: 2, tone: 'cold', once: 1 }); utter(s, q, p, jeer(s, 'back', tp, tq, h >>> 3), { vol: 2, tone: 'cold', once: 1, wait: 14 });
  return f;
}
// Loin du héros : tout se règle d'un coup. Le plus fort (niveau, sort du jour) l'emporte, l'autre garde un bleu.
function far(s, f) {
  const na = getNpc(s, f.a, A), nb = getNpc(s, f.b, B), win = (f.h >>> 4) % ((na.level | 0) + (nb.level | 0) + 4) < (na.level | 0) + 2 ? f.a : f.b, lose = win === f.a ? f.b : f.a, nl = win === f.a ? nb : na;
  const dmg = Math.max(0, Math.min(6, nl.hp - Math.ceil(nl.maxHp * FRAY.floor))); if (dmg > 0) setNpc(s, lose, { hp: nl.hp - dmg });
  markZone(s, lose, (f.h >>> 7) & 1, { bruise: 1 });
  after(s, f, win, lose, false, f.town >= 0 && !led(s, f.a) ? watchNear(s, f.a, f.town, FRAY.see) : -1);
}
// La rixe est finie : entente, souvenir, peine, nouvelle. guard : le garde qui a jugé (-1 aucun).
function after(s, f, win, lose, down, guard) {
  const nl = getNpc(s, lose >= 0 ? lose : f.b, B), x = realX(nl.gridX), y = nl.gridY, tw = win < 0 ? -1 : win === f.a ? f.ta : f.tb;
  warm(s, f.ta, f.tb, win < 0 ? FRAY.part : down ? FRAY.down : FRAY.cold, WHY.fray);
  if (win >= 0) { if (!down) remember(s, 'beat', win, lose, { x, y, noWit: !f.seen }); favor(s, lose, win, -3); } // à terre : l'événement 'ko' l'écrit déjà dans sa mémoire (memo_feed.js)
  sway(s, f.a, 'brawl', { victim: f.b, town: f.town });
  const lvl = guard >= 0 && f.town >= 0 ? npcSentence(s, f.a, 'brawl', f.town, guard) : 0;
  const t = birth(s, 'fray', { at: f.town, x, y, lv: down || lvl ? 1 : 0, a: [f.ta, f.tb, f.town >= 0 ? 0 : 2, tw, lvl ? 1 : 0], u: `fr:${s.day}:${Math.min(f.ta, f.tb)}:${Math.max(f.ta, f.tb)}` });
  give(s, f.a, t.i); give(s, f.b, t.i); // chacun rapporte l'affaire chez lui (tid_carry.js)
  s.events.push({ t: 'fray', k: 'end', a: f.a, b: f.b, ta: f.ta, tb: f.tb, win, lose, down: down ? 1 : 0, lvl, town: f.town, far: f.seen ? 0 : 1, x, y, tick: s.tick });
}
function finish(s, f, why, by = -1) {
  const S = st(s), k = S.L.indexOf(f); if (k >= 0) S.L.splice(k, 1);
  for (const i of [f.a, f.b, f.g]) if (s.react && s.react[i] && s.react[i].act === 'fray') delete s.react[i];
  if (why === 'off') return;
  const win = why !== 'won' && f.ha === f.hb ? -1 : f.hb >= f.ha ? f.a : f.b, lose = win < 0 ? -1 : win === f.a ? f.b : f.a, floor = why === 'won' && ((f.h >>> 9) & 1) === 1;
  if (why === 'won') { utter(s, lose, win, jeer(s, 'yield', win === f.a ? f.ta : f.tb, win === f.a ? f.tb : f.ta, f.h >>> 5), { vol: 2, once: 1 }); utter(s, win, lose, jeer(s, 'won', win === f.a ? f.ta : f.tb, win === f.a ? f.tb : f.ta, f.h >>> 6), { vol: 2, once: 1, wait: 10 }); }
  const down = floor && knockOut(s, lose, win, 0); if (down) s.ext[lose].ko = s.tick + FRAY.ko; // sonné : il se relève en quelques secondes
  after(s, f, win, lose, down, why === 'guard' ? by : -1);
}

const on = (s, i) => !!(s.react && s.react[i] && s.react[i].act === 'fray');
// À chaque pas (npc_spat.stepSpats.fray) : rien à faire tant qu'aucune rixe ne se joue sous les yeux du héros.
export function stepFray(s) {
  const S = s.wt && s.wt.fry; if (!S || !S.L.length) return 0;
  for (let k = S.L.length - 1; k >= 0; k--) {
    const f = S.L[k]; if (!on(s, f.a) || !on(s, f.b)) { finish(s, f, 'off'); continue; } // un danger les a séparés (npc_react)
    if (s.tick < f.at) continue; f.at = s.tick + FRAY.beat;
    const na = getNpc(s, f.a, A), nb = getNpc(s, f.b, B);
    if (s.combat || !up(na) || !up(nb) || s.tick - f.t0 > FRAY.long) { finish(s, f, 'off'); continue; }
    if (f.g === -2) { f.g = f.town >= 0 ? watchNear(s, f.a, f.town, FRAY.see) : -1; if (f.g >= 0) { if (s.react[f.g] || held(s, f.g) || (s.wd && s.wd.up[f.g] !== undefined)) f.g = -1; else s.react[f.g] = { act: 'fray', tg: f.a, t: f.t0 + FRAY.long + 40 }; } } // le garde du bourg qui les voit (une passe, une fois) lâche sa ronde ; celui du rempart reste à son poste
    if (f.g >= 0 && !on(s, f.g)) f.g = -1;
    if (f.g >= 0) {
      const g = getNpc(s, f.g, G); if (!up(g)) { delete s.react[f.g]; f.g = -1; }
      else if (cheb(g, na) <= 2) { s.events.push({ t: 'fray', k: 'part', by: f.g, a: f.a, b: f.b, town: f.town, tick: s.tick }); utter(s, f.g, f.a, jeer(s, 'guard', f.ta, f.tb, f.h >>> 8), { vol: 3, once: 1 }); finish(s, f, 'guard', f.g); continue; }
      else { strike.toward(s, f.g, g, realX(na.gridX), na.gridY); strike.toward(s, f.g, getNpc(s, f.g, G), realX(na.gridX), na.gridY); }
    }
    if (cheb(na, nb) > 1) { strike.toward(s, f.a, na, realX(nb.gridX), nb.gridY); continue; }
    if (s.tick - f.t0 < FRAY.beat * FRAY.words) continue; // les mots d'abord
    const h = hash2D(f.a * 131 + f.n, s.tick, s.seed | 0) >>> 0, la = (na.level | 0) + 2, byA = h % (la + (nb.level | 0) + 2) < la, p = byA ? f.a : f.b, q = byA ? f.b : f.a, nq = byA ? nb : na;
    const dmg = Math.max(0, Math.min(FRAY.dmg[0] + ((h >>> 8) % FRAY.dmg[1]), nq.hp - Math.ceil(nq.maxHp * FRAY.floor)));
    if (dmg > 0) setNpc(s, q, { hp: nq.hp - dmg }); f.n++; if (byA) f.hb += dmg || 1; else f.ha += dmg || 1;
    s.events.push({ t: 'fray', k: 'hit', a: p, d: q, dmg, n: f.n, part: (h >>> 5) & 1, tick: s.tick });
    if (f.n >= FRAY.max || Math.max(f.ha, f.hb) >= FRAY.enough) finish(s, f, 'won');
  }
  return S.L.length;
}

// Le héros : la rixe à portée de bras (bouton du contexte, gameplay.js), et « S'interposer ».
export function frayNear(s, p) {
  const S = s.wt && s.wt.fry; if (!S || !S.L.length) return null;
  for (const f of S.L) { const n = getNpc(s, f.a, A), d = Math.max(Math.abs(realX(n.gridX) - p.gridX), Math.abs(n.gridY - p.gridY)); if (d <= FRAY.reach) return { kind: 'fray', idx: f.a, tier: PRIO.halt, label: 'S\'interposer', name: 'Rixe', dist: d, x: realX(n.gridX), y: n.gridY, f }; }
  return null;
}
// Il s'interpose : les deux se séparent sans vainqueur, et s'en souviennent en bien ; au premier essai, s'ils sont plus aguerris que lui, il se fait bousculer.
export function breakUp(s, it) {
  const f = it && it.f, S = s.wt && s.wt.fry, me = s.playerIdx; if (!f || !S || !S.L.includes(f) || me < 0) return { ok: false, text: '' };
  const lv = getNpc(s, me, G).level | 0, top = Math.max(getNpc(s, f.a, A).level | 0, getNpc(s, f.b, B).level | 0);
  if (!f.tried && top > lv + 2) { f.tried = 1; s.events.push({ t: 'shove', a: f.a, d: me, ok: 1, tick: s.tick }); return { ok: false, text: 'On te repousse d\'une bourrade : « Mêle-toi de tes affaires ! »' }; }
  s.events.push({ t: 'fray', k: 'part', by: me, a: f.a, b: f.b, town: f.town, tick: s.tick }); f.ha = f.hb = 0;
  finish(s, f, 'part', me); addOpinion(s, f.a, 2); addOpinion(s, f.b, 3); warm(s, f.ta, f.tb, 2, WHY.hero);
  return { ok: true, text: 'Tu t\'interposes. Ils se toisent, puis chacun s\'en va de son côté.' };
}
