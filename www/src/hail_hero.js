// www/src/hail_hero.js — Un brigand hèle le héros (pur, 0 DOM/Three/aléa), branché dans threat.js. Il a décidé de le détrousser (judge.js :
// attack, stand, ambush) : au lieu de charger, il se montre (ou surgit tout près de sa cachette : « Pas un geste »), hèle, vient à deux
// pas et attend la réponse (feuille de réponses : hail_fx.js). Le héros paie, marchande, dit qu'il n'a rien, supplie, crie que la garde
// arrive, le défie ou dégaine (hailChoose) ; s'il s'éloigne, c'est une fuite ; sans réponse au bout de HAIL.answer, le silence vaut un
// refus. La réaction du brigand (hail.reactTo : les mêmes règles que pour un habitant) dit la suite : il s'en va, et sa bande avec lui ;
// il insiste (une seconde réponse) ; ou il attaque (traque puis combat, il a l'avance de l'agresseur). Un second brigand de la bande ne
// hèle pas : il se tient derrière le premier et suit l'issue. État : l'entrée de menace s.th[i] (m 'hail', h = { ph, t, dem, n, r, d0,
// lead }), s.hlh (qui hèle le héros), s.hlr (la dernière issue) ; rien n'est sauvegardé.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { enterCombat } from './combat.js';
import { aggress } from './relations.js';
import { speedOf } from './perceive.js';
import { strike } from './eco_hunt.js';
import { HAIL, hl, robber, demandOf, reactTo, settle, foodOf, roll } from './hail.js';
import { callLine, answerLabels } from './hail_lines.js';

const P = {}, ALERT = 2, CHASE = 3, WANT = { attack: 1, stand: 1, ambush: 1 }; // états de threat.js (ST)
const xt = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
const lead = (s, i) => { const L = s.hlh, t = L >= 0 && L !== i && s.th ? s.th[L] : null; return t && t.m === 'hail' && t.h && t.h.lead < 0 && !t.h.r ? L : -1; };

// i hèle-t-il le héros plutôt que de l'attaquer, pour le verdict k de judge ?
// 0 non (il charge), 1 il hèle, 2 il a déjà eu affaire au héros aujourd'hui (payé, épargné, repoussé) : il le laisse passer.
export const hailOn = (s, i, k) => (!WANT[k] || !robber(s, i, s.playerIdx) ? 0 : s.hl && s.hl.hh && s.hl.hh[i] === s.day ? 2 : 1);
hailOn.who = (s, i) => robber(s, i, s.playerIdx);
const done = (s, i) => { const H = hl(s); (H.hh || (H.hh = {}))[i] = s.day; };

// Le brigand i hèle le héros, à d cases (sur : il surgit de sa cachette). Si un autre de sa bande le fait déjà, il se range derrière lui.
export function hailBegin(s, i, t, k, d, out, sur = false) {
  const L = lead(s, i); t.st = ALERT; t.m = 'hail'; t.t = 0; t.w = 1;
  if (L >= 0) { t.h = { lead: L, d0: d, r: '' }; out.push({ k: 'hail', idx: i, m: 'back' }); return true; }
  const dem = demandOf(s, i, s.playerIdx, k === 'ambush' ? 'attack' : k);
  t.h = { ph: 1, t: s.tick, dem, n: 0, r: '', d0: d, lead: -1, sur: sur ? 1 : 0 }; s.hlh = i;
  out.push({ k: 'hail', idx: i, m: 'call' });
  s.events.push({ t: 'hail', k: 'call', a: i, d: s.playerIdx, dem: dem.k, c: dem.c, f: dem.f, sur: sur ? 1 : 0, line: callLine(dem, roll(s, i, s.playerIdx, 1), sur), tick: s.tick });
  return true;
}

// Le héros répond k au brigand i (ou ne répond pas : 'mute', s'éloigne : 'flee'). Retourne la réaction (hail.reactTo) ou null.
export function hailAnswer(s, i, k) {
  const t = s.th && s.th[i], h = t && t.m === 'hail' ? t.h : null; if (!h || h.lead >= 0 || h.r) return null;
  s.events.push({ t: 'hail', k: 'answer', a: s.playerIdx, d: i, ans: k, n: h.n, line: '', tick: s.tick });
  const R = settle(s, i, s.playerIdx, reactTo(s, i, s.playerIdx, k, h.dem, h.n));
  if (R.r === 'insist' && h.n < 1) { h.n++; h.t = s.tick; return R; } // « Tout, j'ai dit » : une seconde réponse
  h.r = R.r === 'insist' ? 'attack' : R.r; s.hlr = { a: i, r: h.r, tick: s.tick };
  if (k === 'strike' && h.r === 'attack') { aggress(s, i); enterCombat(s, s.playerIdx); } // le héros a dégainé le premier : il est l'agresseur
  return R;
}

// Le pas de perception d'un brigand qui hèle (threat.stepThreats, 4 Hz) : -1 l'entrée disparaît (il s'en va), 0 rien encore. Quand il
// attaque, l'entrée passe en traque (CHASE) : threat.js le mène et ouvre le combat au contact.
export function hailStep(s, i, n, t, d, p, dt, out) {
  const h = t.h;
  if (!h.r && (t.t -= dt) <= 0 && d > (h.lead >= 0 ? HAIL.close + 1 : HAIL.close)) { t.t = 1 / speedOf(s, i, 'walk'); strike.toward(s, i, n, p.gridX, p.gridY); } // il vient à deux pas
  if (h.lead >= 0) { // il se tient derrière celui qui parle et suit l'issue
    const L = s.th && s.th[h.lead]; if (L && L.m === 'hail' && !L.h.r) return 0;
    const R = s.hlr; h.r = R && R.a === h.lead ? R.r : 'mock';
  } else if (!h.r) {
    if (d >= h.d0 + 3 && d > HAIL.close + 1) hailAnswer(s, i, 'flee'); // il s'éloigne : il fuit
    else if (s.tick - h.t > HAIL.answer) hailAnswer(s, i, 'mute'); // pas de réponse : un refus
    if (!h.r) return 0;
  }
  if (s.hlh === i) s.hlh = -1;
  done(s, i);
  if (h.r === 'attack' || h.r === 'chase') { t.st = CHASE; t.m = ''; t.t = 0; out.push({ k: 'chase', idx: i }); return 0; }
  const e = xt(s, i); e.calm = Math.max(e.calm | 0, s.tick + HAIL.calm);
  if (h.r === 'back' || h.r === 'flee') (s.react || (s.react = {}))[i] = { act: 'shelter', t: s.tick + HAIL.shelter }; // il recule vers son camp
  out.push({ k: h.r === 'back' || h.r === 'flee' ? 'shun' : 'pass', idx: i, seen: true });
  return -1;
}

// Les réponses offertes au héros (null si personne ne le hèle) ; .by : qui le hèle.
export function hailChoices(s) {
  const i = hailChoices.by(s); if (i < 0) return null;
  const h = s.th[i].h; return answerLabels(h.dem, getNpc(s, s.playerIdx, P).copper | 0, foodOf(s, s.playerIdx), h.n);
}
hailChoices.by = (s) => { const i = s.hlh, t = i >= 0 && s.th ? s.th[i] : null; return t && t.m === 'hail' && t.h && t.h.lead < 0 && !t.h.r ? i : -1; };

// Le héros choisit sa réponse -> { text (la réplique du brigand), close, combat, r }.
export function hailChoose(s, k) {
  const i = hailChoices.by(s), R = i >= 0 ? hailAnswer(s, i, k) : null; if (!R) return { text: '', close: true, r: '' };
  return { text: R.line, close: R.r !== 'insist' || !hailChoices(s), combat: !!s.combat, r: R.r, by: i, c: R.c };
}
