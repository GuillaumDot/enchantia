// www/src/mate_talk.js — Les compagnons se parlent (pur, 0 DOM/Three/aléa). En marchant comme au camp, deux d'entre eux causent de ce qu'ils
// vivent : le coup porté tout à l'heure, le bandage qu'on doit à l'autre, la plaie qui boite, la pluie, le pays, le métier laissé, le chef, ou rien du
// tout ; un troisième s'en mêle parfois. Ce qu'ils se disent compte : ils se rapprochent (squad_bonds.pairAdd), ou s'agacent. Deux qui ne se
// supportent pas finissent par se disputer devant le héros, qui peut trancher (mate_voice.js). Rien n'est tiré au sort : le sujet vient des faits
// (squad_bonds.deeds, le corps, le ciel, le lieu), la phrase la moins récente passe d'abord. État transitoire mateState(s).tk, jamais sauvé.
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { traitsOf } from './hero_traits.js';
import { voiceOf } from './voice.js';
import { sampleBiome } from './biome.js';
import { SETTLEMENTS, townCell } from './settlement.js';
import { hearthLit } from './hearth.js';
import { mateState } from './mate_go.js';
import { stepSquad } from './squad.js';
import { pairOf, pairAdd, cohAdd, pairWord } from './squad_bonds.js';
import { pastOf, workOf } from './mate_past.js';
import { foeNear } from './mate_watch.js';
import { CHAT, THIRD, QUARREL, JUDGE, fitLine } from './mate_talk_lines.js';

const FL = MATH_CAPS.FLAGS, A = {}, B = {}, P = {}, BIO = {};
export const TALK = Object.freeze({ go: 28, rest: 15, spread: 12, ear: 8, apart: 5, fresh: 200, foe: 9, tie: 2, spat: 720, judge: 90, sour: -14, third: 3 }); // minutes entre deux causeries (en marche, à l'arrêt) ; cases ; minutes ; cases ; gestes par jour ; minutes ; lien ; 1 fois sur
const LAND = ['open', 'wood', 'wood', 'marsh', 'high', 'open', 'wood', 'marsh', 'high', 'shore'];
const JOB = { peasant: 'farmer', miller: 'farmer', soldier: 'watch', herbalist: 'herbalist' };
const AGAIN = { fire: 90, small: 60, friend: 300, rival: 240, town: 300 }; // minutes avant de revenir au même sujet (420 sinon)
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
const clock = (s) => (s.day | 0) * 1440 + (s.minute | 0);
const mix = (s, a, b) => hash2D(a, b, (s.seed | 0) ^ 0x7a1c) >>> 0;
export const talkState = (s) => { const M = mateState(s); return M.tk || (M.tk = { next: 0, used: {}, seen: {}, tie: {}, day: -1, spat: null, spatT: -1e9, met: {}, town: 0 }); };
// Le héros écoute-t-il déjà quelqu'un (dialogue ouvert), ou avance-t-il à pas de loup ? On se tait.
export const hushed = (s, p) => { return stepSquad.heard(s) >= 0 || (p.posture | 0) % 3 !== 0 || (p.bitFlags & FL.ASLEEP) !== 0; };

// Une conversation : L = [[qui, à qui, texte]], chaque réplique attend la fin de l'autre (late, en secondes) ; tone : 'warm', 'cold', ''. k : la sorte.
export function speak(s, L, tone = '', k = 'banter') {
  let late = 0; for (const [i, to, text] of L) { if (!text) continue; const e = { t: 'mate_say', idx: i, to, k, text, tone, tick: s.tick }; if (late) e.late = +late.toFixed(1); s.events.push(e); late += Math.max(1.9, Math.min(3.8, 1.2 + text.length * 0.045)); }
  return L.length;
}
speak.script = (s, a, b, lines, o) => lines.map((t, q) => (q & 1 ? [b, a, fitLine(s, t, b, a, o)] : [a, b, fitLine(s, t, a, b, o)])); // deux voix qui alternent

// Ce qui se dit aujourd'hui rapproche, un peu, deux fois par jour au plus ; une pique éloigne.
function tie(s, T, a, b, d) {
  if (T.day !== s.day) { T.day = s.day; T.tie = {}; } const k = Math.min(a, b) + ':' + Math.max(a, b); if ((T.tie[k] | 0) >= TALK.tie) return;
  T.tie[k] = (T.tie[k] | 0) + 1; pairAdd(s, a, b, d);
}

// Tout ce que a pourrait dire à b maintenant : [sujet, poids, données]. C : ce qui vaut pour tout le groupe.
function subjects(s, a, b, C) {
  const na = getNpc(s, a, A), nb = getNpc(s, b, B), ea = s.ext[a], eb = s.ext[b], out = [], add = (k, w, o) => { if (CHAT[k]) out.push([k, w, o]); }, v = pairOf(s, a, b), pw = pairWord(v);
  for (const d of C.deeds) {
    if (d.told) continue; const o = { d };
    if (d.k === 'kill' && d.a === b) add(d.b === a ? (v < -10 ? 'steal' : 'assist') : d.beast ? 'beast' : 'kill', 100, o); else if (d.k === 'revive' && d.a === b && d.b === a) add('revive', 130, o);
    else if (d.k === 'heal' && d.a === b && d.b === a) add('heal', 105, o); else if (d.k === 'down' && d.a === b) add('down', 115, o); else if (d.k === 'win') add('win', 90, o); else if (d.k === 'death') add('death', 120, { d, n: d.n });
  }
  if (nb.hp < nb.maxHp * 0.6) add('hurt', 80); if (Math.min(na.fatigue, nb.fatigue) > 140) add('tired', 60); if (Math.min(na.hunger, nb.hunger) > 110) add('hungry', 60); if (Math.min(na.thirst, nb.thirst) > 110) add('thirsty', 58); if (Math.min(na.cold, nb.cold) > 110) add('cold', 70);
  if (C.sky) add(C.sky, 62); if (C.hour) add(C.hour, 48);
  if (C.town) add(eb.town === C.town.id ? 'home' : 'town', eb.town === C.town.id ? 85 : 55, { t: C.town.name }); else add(C.land, 46);
  if (C.fire) add('fire', 64, { s: voiceOf(s, a).saying }); if (pw === 'amis') add('friend', 58); else if (pw === 'rivaux') add('rival', 75);
  const f = pastOf(s, b); if (f && f.trade) { add(f.regret > 40 ? 'jobHigh' : 'jobLow', 44, { w: workOf(f.trade) }); add(JOB[f.trade] || f.trade, 46); }
  add('t_' + traitsOf(s, b).temper.k, 46); const oa = ea.op | 0, ob = eb.op | 0; if (oa >= 20 && ob >= 20) add('heroUp', 42); else if (oa <= -5) add('heroLow', 52); else add('hero', 34);
  if (C.pet) add('pet', 40); add('small', 40, { o: SETTLEMENTS[eb.town] ? SETTLEMENTS[eb.town].name : '' });
  return out;
}

function around(s, p, w, list) { // ce qui vaut pour tous : les faits récents, le ciel, l'heure, le pays, le feu
  const now = clock(s), h = s.minute / 60, sky = s.weather | 0, t = townCell(p.gridX, p.gridY) ? SETTLEMENTS.find((q) => Math.hypot(q.x - p.gridX, q.y - p.gridY) <= q.r + 2) : null;
  return { deeds: ((s.wt && s.wt.deeds) || []).filter((d) => now - d.m < (d.k === 'death' ? 4320 : TALK.fresh)), sky: sky === 2 ? 'rain' : sky === 3 ? 'storm' : sky === 4 ? 'snow' : '', hour: h >= 5 && h < 7.5 ? 'dawn' : h >= 18.5 && h < 20.5 ? 'dusk' : h >= 22 || h < 4 ? 'night' : '',
    town: t, land: LAND[sampleBiome(s.seed | 0, p.gridX, p.gridY, BIO).b | 0] || 'open', fire: !!hearthLit.at(s, p.gridX, p.gridY, 5), pet: list.pet };
}

// Le meilleur sujet entre tous ceux qui sont là : ce qui presse d'abord, ce qu'on n'a pas dit depuis longtemps ensuite.
function choose(s, T, list, C, now) {
  let best = null, bs = -1e9;
  for (const a of list) for (const b of list) {
    if (a === b || cheb(getNpc(s, a, A), getNpc(s, b, B)) > TALK.apart) continue;
    for (const [k, w, o] of subjects(s, a, b, C)) {
      const key = o && o.d ? '' : k, ago = key ? now - (T.seen[key] ?? -1e9) : 1e9; if (ago < (AGAIN[k] || 420)) continue;
      const L = CHAT[k]; let j = 0, old = 1e9; for (let q = 0; q < L.length; q++) { const u = T.used[k + q] ?? -1e6 + (mix(s, q * 31 + k.length, s.day) & 15); if (u < old) { old = u; j = q; } }
      if (k === 'small' && !(o && o.o) && L[j][1].includes('%o')) continue;
      const v = w + (mix(s, a * 977 + b, now + k.length * 131 + w) % 44) - (old > -1e5 ? Math.max(0, 30 - (now - old) / 144) : 0); if (v > bs) { bs = v; best = { a, b, k, j, o: o || {} }; }
    }
  }
  return best;
}

// Deux qui ne se supportent pas : la dispute éclate, l'un des deux prend le héros à témoin.
function quarrel(s, T, list, now) {
  if (T.spat || now - T.spatT < TALK.spat) return false;
  for (const a of list) for (const b of list) {
    if (a === b || pairOf(s, a, b) > TALK.sour || cheb(getNpc(s, a, A), getNpc(s, b, B)) > TALK.apart || !/^(hot|proud|bold|sly|wary|greedy|thrifty)$/.test(traitsOf(s, a).temper.k)) continue;
    const h = mix(s, a * 31 + b, now), L = speak.script(s, a, b, QUARREL[h % QUARREL.length]), q = h & 16 ? a : b, o = q === a ? b : a;
    L.push([q, s.playerIdx, fitLine(s, JUDGE.ask[(h >>> 6) % JUDGE.ask.length], q, o)]); speak(s, L, 'cold', 'spat'); T.spat = { a, b, t: now }; T.spatT = now; return true;
  }
  return false;
}

// Une minute de jeu (mate_eye.stepMateEye) : list = ceux qui sont là, éveillés, humains. Rend vrai si quelqu'un a parlé.
export function stepMateTalk(s, list, now) {
  const T = talkState(s), w = s.wt && s.wt.wait, still = !!w && w.m >= 8;
  if (T.spat && now - T.spat.t > TALK.judge) { pairAdd(s, T.spat.a, T.spat.b, -3); cohAdd(s, -1); T.spat = null; } // personne n'a tranché : ça couve
  if (list.length < 2 || now < T.next) return false;
  const p = getNpc(s, s.playerIdx, P); if (hushed(s, p) || foeNear(s, p.gridX, p.gridY, TALK.foe) >= 0) return false;
  const near = list.filter((i) => cheb(getNpc(s, i, A), p) <= TALK.ear); if (near.length < 2) return false; near.pet = list.pet;
  T.next = now + (still ? TALK.rest : TALK.go) + (mix(s, now, near.length) % TALK.spread);
  if (quarrel(s, T, near, now)) return true;
  const x = choose(s, T, near, around(s, p, w, near), now); if (!x) return false;
  const { a, b, k, o } = x, cold = /^(rival|steal)$/.test(k), L = speak.script(s, a, b, CHAT[k][x.j], o), h = mix(s, a + now, b), c = near.find((i) => i !== a && i !== b && cheb(getNpc(s, i, A), getNpc(s, a, B)) <= TALK.apart);
  T.used[k + x.j] = now; if (o.d) o.d.told = 1; else T.seen[k] = now;
  if (c !== undefined && h % TALK.third === 0 && k !== 'death') { const Q = cold ? THIRD.cold : THIRD.warm; L.push([c, a, fitLine(s, Q[(h >>> 5) % Q.length], c, a)]); if (!cold) tie(s, T, a, c, 1); }
  speak(s, L, cold || k === 'heroLow' ? 'cold' : pairWord(pairOf(s, a, b)) === 'amis' ? 'warm' : ''); tie(s, T, a, b, cold ? -2 : 2);
  if (k === 'fire' && T.coh !== s.day) { T.coh = s.day; cohAdd(s, 1); } return true; // une veillée où l'on parle soude
}
