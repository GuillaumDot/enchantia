// www/src/combat_talk.js — Parler au combat (pur, 0 DOM/Three/aléa) : raisonner, narguer, un tour du Cercle, intimider, céder. Mêmes gestes
// pour le héros (bouton « Parler ») et pour l'IA (restraint.js : le plus fort qui ne veut pas d'un vrai combat). Chaque mot use le cran de
// l'autre (restraint.wear) ; à zéro, il cède, ou le héros tremble. Appelé par combat_env (KIND 3) : mêmes aperçu et exécution que pousser.
// Événements : talk { k, a, d, ok, line, fx }, yield, robbed, shaken. Les répliques sont ici (WORDS) pour l'interface (restraint_fx.js).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { traitsOf } from './hero_traits.js';
import { discLevel, D } from './disciplines.js';
import { readOf, judge, JUDGE } from './judge.js';
import { foes, sideOf, SIDE } from './relations.js';
import { stun } from './combat_body.js';
import { dropAt } from './ground.js';
import { RESTRAIN, wear, yieldTo, shaken, inVoice } from './restraint.js';

const FL = MATH_CAPS.FLAGS, N = {}, O = {};
export const TALK = Object.freeze({ reason: 2, mock: 2, trick: 3, bluff: 2, yield: 0, backfire: 8, dazzle: 3, frost: 2 });
export const WORDS = Object.freeze({
  reason: ['Range ça, tu vas te faire mal.', 'Personne n\'a besoin de mourir aujourd\'hui.', 'Calme-toi. Tu ne fais pas le poids.', 'Rentre chez toi, va.'],
  rob: ['Pose ta bourse, et chacun rentre entier.', 'Sois malin : ta bourse, pas ta vie.'],
  duty: ['Bas les armes, au nom du bourg !', 'Ne m\'oblige pas à te blesser.'],
  hero: ['Baisse ton arme. Ça n\'en vaut pas la peine.', 'Tu ne gagneras rien ici. Va-t\'en.', 'Je ne veux pas te tuer.'],
  bluff: ['Recule, ou je t\'ouvre en deux !', 'Un pas de plus et c\'est ta tombe.', 'Regarde-moi bien. Tu trembles.', 'Tu veux vraiment mourir ici ?'],
  retort: ['Même pas peur.', 'C\'est censé m\'effrayer ?', 'Parle toujours.', 'Tes mots ne coupent pas.', 'Garde ton souffle, tu vas en avoir besoin.'],
  mock: ['C\'est tout ce que tu as ?', 'Ma grand-mère frappe plus fort.', 'Tu danses bien, au moins.', 'Allez, encore une fois, pour rire.', 'Tu tiens ton arme à l\'envers.'],
  dazzle: ['Regarde la jolie lumière.'], disarm: ['Oups. Tu as perdu quelque chose ?'], frost: ['Attention, ça glisse.'], flames: ['Ça chauffe, hein ?'],
  yield: ['Assez ! Je me rends.', 'Pitié, j\'arrête !', 'C\'est bon, c\'est bon…'],
  accept: ['Sage décision. Ta bourse, maintenant.', 'Voilà qui est raisonnable.'],
  enrage: ['Assez joué !', 'Tu l\'auras voulu.', 'Bon. Fini de rire.'],
  spurn: ['Tu n\'en vaux pas la peine.', 'Va jouer ailleurs.', 'Je perds mon temps.']
});
const KIND = { reason: 1, mock: 1, trick: 1, bluff: 1, yield: 1 };
// tour du Cercle selon le tempérament de celui qui le joue
const TRICK = { sly: 'disarm', greedy: 'disarm', curious: 'disarm', proud: 'dazzle', jovial: 'dazzle', pious: 'dazzle', gentle: 'dazzle', hot: 'flames', bold: 'flames' };
const clamp = (v) => Math.max(10, Math.min(90, Math.round(v)));
export const isTalkAct = (act) => !!KIND[act.kind];
export const sayOf = (k, h) => { const a = WORDS[k]; return a ? a[(h >>> 0) % a.length] : ''; };
export const trickOf = (s, i) => TRICK[traitsOf(s, i).temper.k] || 'frost';

// Céder est-il accepté ? Pas par une bête affamée qui veut le manger : il faut fuir.
function deaf(s, i) {
  const cb = s.combat; if (!cb) return true; let any = false;
  for (let k = 0; k < cb.n; k++) {
    const j = cb.slots[k]; if (j === i || !foes(s, i, j) || !(getNpc(s, j, O).bitFlags & FL.ALIVE) || (cb.out && cb.out.has(j))) continue;
    any = true; if (!(getNpc(s, j, O).bitFlags & FL.BEAST) || judge(s, j, i).want < JUDGE.hot) return false;
  }
  return any;
}

// Aperçu (même forme que previewAction) : { ok, hit, ap, reason, notes }.
export function talkPreview(s, idx, act, apLeft, res) {
  const k = act.kind; res.ap = TALK[k]; res.notes = res.notes || [];
  if (k === 'yield') { res.ok = !!s.combat && !deaf(s, idx); res.reason = res.ok ? '' : 'deaf'; res.hit = res.ok ? 100 : 0; return res; }
  const t = act.targetIdx; if (t == null || t < 0 || t === idx || !foes(s, idx, t)) { res.reason = 'target'; return res; }
  const a = getNpc(s, idx, N), d = getNpc(s, t, O), beastT = d.bitFlags & FL.BEAST, odds = readOf(s, idx, t, 1).odds, lg = Math.log2(Math.max(0.25, odds));
  if (!(d.bitFlags & FL.ALIVE)) { res.reason = 'target'; return res; }
  if (!inVoice(s, idx, t)) { res.reason = 'range'; return res; }
  if ((k === 'reason' || k === 'mock') && (beastT || a.bitFlags & FL.BEAST)) { res.reason = 'beast'; return res; } // on ne raisonne pas un loup
  if (k === 'trick' && discLevel(s, idx, D.CERCLE) < RESTRAIN.magic) { res.reason = 'magic'; return res; }
  res.hit = clamp(k === 'reason' ? 35 + 20 * lg : k === 'mock' ? 45 + 15 * lg : k === 'trick' ? 50 + discLevel(s, idx, D.CERCLE) / 2 : a.bitFlags & FL.BEAST ? 70 : 40 + 15 * lg);
  res.odds = odds; res.notes.push(k === 'trick' ? 'Tour : ' + trickOf(s, idx) : 'Use son cran');
  res.ok = apLeft >= res.ap; if (!res.ok) res.reason = 'ap';
  return res;
}

// Ce que dit celui qui parle (selon qui il est et ce qu'il veut).
function lineOf(s, idx, t, k) {
  const cb = s.combat, c = cb ? (cb.tc = (cb.tc | 0) + 1) : 0, h = hash2D(idx + c * 31, s.tick, s.seed), n = getNpc(s, idx, N); // la réplique varie d'une fois à l'autre
  if (k === 'reason') return sayOf(idx === s.playerIdx ? 'hero' : n.bitFlags & FL.HOSTILE ? 'rob' : sideOf(s, idx, n) === SIDE.TOWN ? 'duty' : 'reason', h);
  return k === 'trick' ? sayOf(trickOf(s, idx), h) : k === 'bluff' && n.bitFlags & FL.BEAST ? '' : sayOf(k, h); // une bête gronde sans mots
}

// Exécute ; les PA sont déjà débités par combat.execAction.
export function talkExec(s, cb, slot, idx, act, pv) {
  const k = act.kind, t = act.targetIdx;
  if (k === 'yield') return giveUp(s, idx);
  const ok = s.rng() * 100 < pv.hit, line = lineOf(s, idx, t, k), ev = { t: 'talk', k, a: idx, d: t, ok, line, fx: '', tick: s.tick };
  setNpc(s, idx, { actionAnim: 2, targetId: t + 1 });
  if (k === 'trick' && s.rng() * 100 < TALK.backfire) { ev.fx = 'backfire'; ev.ok = false; stun(s, idx, TALK.frost); s.events.push(ev); return { ok: true, hit: false, kind: k }; } // le tracé se retourne
  if (ok && k === 'trick') ev.fx = trick(s, idx, t);
  s.events.push(ev);
  const R = cb && cb.rs && cb.rs[t];
  if (k === 'mock' && R && /hot|proud|bold/.test(traitsOf(s, t).temper.k)) R.ang += ok ? 0.35 : 0.2; // ça le pique au vif
  if (!ok) return { ok: true, hit: false, kind: k };
  if (k === 'mock' && cb) (cb.hitBy || (cb.hitBy = {}))[t] = idx; // provoqué : c'est à lui qu'il en veut (combat_flow.pickAiTarget)
  const left = wear(s, t, k === 'trick' && ev.fx === 'flames' ? 'bluff' : k, pv.odds || 1);
  if (left <= 0) {
    if (t === s.playerIdx) { if (shaken(s, t)) { stun(s, t, RESTRAIN.shaken); s.events.push({ t: 'shaken', idx: t, by: idx, tick: s.tick }); } }
    else yieldTo(s, t, idx);
  }
  return { ok: true, hit: true, kind: k, left };
}

// Le tour lui-même : éblouir (PA perdus), geler les pieds, faire sauter l'arme (elle tombe à terre), faire danser des flammes (peur).
function trick(s, idx, t) {
  let fx = trickOf(s, idx); const e = s.ext[t], g = e && e.gear;
  if (fx === 'disarm' && !(g && g.weapon && g.weapon !== 'fists')) fx = 'dazzle';
  if (fx === 'dazzle') stun(s, t, TALK.dazzle); else if (fx === 'frost') stun(s, t, TALK.frost);
  else if (fx === 'disarm') {
    const key = g.weapon, d = getNpc(s, t, O); g.weapon = 'fists'; s.events.push({ t: 'disarm', idx: t, key, tick: s.tick });
    if (!(e.inv && e.inv[key] > 0)) dropAt(s, d.gridX, d.gridY, { [key]: 1 }); // elle gît à ses pieds, à ramasser
  }
  return fx;
}

// idx cède : il sort du combat avec les siens ; un brigand prend la moitié de la bourse de celui qui cède.
function giveUp(s, idx) {
  const cb = s.combat; let to = -1, robber = -1;
  for (let k = 0; k < cb.n; k++) { const j = cb.slots[k]; if (j !== idx && foes(s, idx, j) && getNpc(s, j, O).bitFlags & FL.ALIVE) { if (to < 0) to = j; if (robber < 0 && sideOf(s, j, getNpc(s, j, O)) === SIDE.OUTLAW) robber = j; } }
  yieldTo(s, idx, to); const k0 = cb.slots.indexOf(idx); if (k0 >= 0) cb.ap[k0] = 0; // il a baissé les armes : son tour s'achève
  const me = getNpc(s, idx, N), c = robber >= 0 ? Math.floor((me.copper | 0) / 2) : 0;
  if (c > 0) { const r = getNpc(s, robber, O); setNpc(s, idx, { copper: me.copper - c }); setNpc(s, robber, { copper: (r.copper | 0) + c }); s.events.push({ t: 'robbed', idx, by: robber, c, tick: s.tick }); }
  s.events.push({ t: 'talk', k: 'accept', a: robber >= 0 ? robber : to, d: idx, ok: true, line: to >= 0 && !(getNpc(s, to, O).bitFlags & FL.BEAST) ? WORDS.accept[robber >= 0 ? 0 : 1] : '', fx: '', tick: s.tick });
  return { ok: true, hit: true, kind: 'yield', c };
}
