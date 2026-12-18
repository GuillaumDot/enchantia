// www/src/witness.js — Les témoins (pur, 0 DOM/Three/aléa). Qui a vu le héros commettre un méfait n'est pas une caméra : chacun décide
// selon ce qu'il est. Le garde honnête, le pieux, la famille de la victime, l'ennemi juré dénoncent ; l'ami, les siens, l'allié juré, le
// hors-la-loi se taisent ; le craintif se tait tant que le héros lui fait peur ; l'avide attend qu'on le paie et va voir la garde si
// personne ne paie (WIT.wait jours). Le héros peut acheter son silence ou le menacer (witness_talk.js) : ext.hu = jour du marché. Ce que
// les témoins ont vu fait le signalement (wanted.viewOf) : de nuit une silhouette, sous la capuche ni visage ni cheveux ; à visage
// découvert un visage, et son nom si l'un d'eux le connaît (sg[12] : 0 silhouette, 1 visage, 2 nom). Un méfait vu sans visage est su
// sans coupable (repute.known) jusqu'à ce qu'on reconnaisse le héros (unmask). Un méfait tu reste un secret (s.soc.sc) qu'un témoin peut
// lâcher plus tard. ext.hn : il connaît le nom du héros (ils se sont parlé).
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { soc, known, unmask, DEEDS, reputeOf } from './repute.js';
import { viewOf, seenSig, wantedAt } from './wanted.js';
import { birth } from './tidings.js';
import { knowOf } from './kin_know.js';
import { opinionOf } from './npc_bonds.js';
import { traitsOf } from './hero_traits.js';
import { bondSide } from './nemesis.js';
import { npcRole } from './npc_look.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, E0 = {};
// Seuils : opinion d'un ami cher / d'un ami ; opinion sous laquelle un marché ne tient plus ; moral d'un pauvre hère / d'un garde
// corruptible ; jours avant que l'avide non payé parle ; secrets gardés ; oubli ; prix du silence par gravité ; renommée qui précède.
export const WIT = Object.freeze({ dear: 60, friend: 30, turn: -60, poor: 70, corrupt: 90, wait: 2, keep: 12, forget: 30, price: Object.freeze([0, 6, 18, 45]), famed: 40, dread: 120, gap: 3 });
const GREEDY = new Set(['greedy', 'sly', 'thrifty']), HONEST = new Set(['pious', 'loyal', 'stoic', 'proud']), BRAVE = new Set(['bold', 'proud', 'loyal', 'hardy', 'hot', 'pious', 'stoic']); // ceux-là ne plient pas devant la menace
const alive = (s, i) => i >= 0 && i < s.npcCount && !!(getNpc(s, i, N).bitFlags & FL.ALIVE);

// L'habitant i connaît-il le nom du héros ? Ils se sont parlé, c'est l'un des siens ou son ennemi juré, ou sa renommée le précède.
export function nameKnownBy(s, i) {
  if (s.playerIdx < 0 || i < 0) return false;
  const e = s.ext[i] || E0; if (e.hn || e.nm || knowOf.kin(s, i) || (e.kt !== undefined && e.kt < s.day)) return true;
  const p = getNpc(s, s.playerIdx, P), r = e.town >= 0 ? reputeOf(s, e.town) : { e: 0, c: 0 };
  return p.esteem >= 70 || p.dread >= 70 || Math.abs(r.e) >= WIT.famed || r.c >= WIT.famed; // comme tid_say.heroAs
}
const feared = (s, i, n) => { const p = getNpc(s, s.playerIdx, P), e = s.ext[i] || E0; return p.dread >= WIT.dread || p.level >= n.level + WIT.gap || (e.town >= 0 && reputeOf(s, e.town).c >= 50); };
function kinOfVictim(s, v, i) {
  if (!(v >= 0)) return false;
  const a = s.ext[v] || E0, b = s.ext[i] || E0;
  return a.spouse === i || b.spouse === v || (a.children || []).includes(i) || (b.children || []).includes(v);
}

// Ce que le témoin i fera du méfait c ({ k, tn, vi victime, d jour }) : 'tell' dénoncer, 'keep' se taire, 'sell' monnayer, 'fear' se taire de peur.
export function stanceOf(s, i, c) {
  const e = s.ext[i] || E0, n = getNpc(s, i, N), g = (DEEDS[c.k] || [0, 0, 0])[2], op = opinionOf(s, i), tk = traitsOf(s, i).temper.k, side = bondSide(s, i);
  if (c.cry === i) return 'tell'; // il a déjà crié à la garde (habitant surpris chez lui : fil maisons, cr.cry) : c'est dit
  if (e.hu !== undefined && e.hu >= (c.d | 0) && op > WIT.turn) return 'keep'; // acheté ou menacé depuis le méfait : il tient parole tant qu'on ne l'a pas trahi
  if (n.bitFlags & FL.HOSTILE || n.faction !== 1 || side > 0 || knowOf.kin(s, i)) return 'keep'; // hors-la-loi, allié juré, les siens
  if (side < 0 || kinOfVictim(s, c.vi, i)) return 'tell'; // l'ennemi juré, la famille de la victime : rien ne les arrête
  const sv = stanceOf.soul ? stanceOf.soul(s, i, c, g) : ''; if (sv) return sv; // son âme : un cœur droit ferme les yeux sur un interdit sans mal, parle du sang versé ; un cruel monnaie (law_tick.js)
  if (npcRole(n, e) === 'guard') return n.moral < WIT.corrupt && GREEDY.has(tk) ? 'sell' : 'tell';
  if (op >= WIT.dear || (op >= WIT.friend && g <= 2)) return 'keep'; // un ami ne dénonce pas un vol ; un meurtre, si (sauf ami très cher)
  if (feared(s, i, n) && !BRAVE.has(tk)) return 'fear';
  if (HONEST.has(tk)) return 'tell';
  return GREEDY.has(tk) || n.moral < WIT.poor ? 'sell' : 'tell';
}
stanceOf.brave = (s, i) => BRAVE.has(traitsOf(s, i).temper.k);
// Prix du silence de i pour le méfait c (cuivres).
export function priceOf(s, i, c) {
  const n = getNpc(s, i, N), tk = traitsOf(s, i).temper.k, b = WIT.price[(DEEDS[c.k] || [0, 0, 0])[2]] || 0;
  return Math.round(b * (GREEDY.has(tk) ? 1.5 : 1) * (npcRole(n, s.ext[i] || E0) === 'guard' ? 2 : 1) * (1 + n.level / 10));
}

// justice.arrestMenu.bribe : le prix auquel le garde qui interpelle le héros regarde ailleurs (0 s'il n'est pas corrompu).
export function bribeFor(s, a) {
  const c = { k: a.lvl >= 3 ? 'slay_civil' : a.lvl === 2 ? 'theft' : 'brawl', d: s.day + 1, vi: -1 }; // d : un marché d'aujourd'hui ne vaut pas pour demain
  return stanceOf(s, a.by, c) === 'sell' ? Math.max(priceOf(s, a.by, c), (a.fine | 0) >> 1) : 0;
}

// repute.commit.sig : ce que les témoins W ont vu du héros, ensemble (un trait vu par l'un suffit) ; sg[12] = 0, 1 ou 2.
export function sigSeenBy(s, x, y, W) {
  if (!W || !W.length || s.playerIdx < 0 || !s.w || !s.w.nv) return undefined; // sans registre des nouvelles : comme avant (tid_born.tellDeed)
  let out = null, face = false, name = false;
  for (const i of W) {
    const v = viewOf(s, i), g = seenSig(s, s.playerIdx, v);
    if (v.face) { face = true; if (nameKnownBy(s, i)) name = true; }
    if (!out) out = g; else for (let k = 0; k < g.length; k++) if (g[k] > out[k]) out[k] = g[k];
  }
  out[12] = name ? 2 : face ? 1 : 0;
  return out;
}

// repute.stepRepute.talk : le moment est venu de parler. true : quelqu'un dénonce ; false : tous se taisent (secret gardé) ; null : tous morts.
export function reportOf(s, c) {
  const W = c.w.filter((i) => alive(s, i)); if (!W.length) return null;
  if (!s.w || !s.w.nv) return true; // sans registre des nouvelles : le premier témoin vivant parle (ancien comportement)
  const by = W.find((i) => stanceOf(s, i, c) === 'tell');
  if (by !== undefined) { s.events.push({ t: 'denounced', by, kind: c.k, town: c.tn, tick: s.tick }); return true; }
  const S = soc(s), K = S.sc || (S.sc = []); K.push({ k: c.k, tn: c.tn, w: W, v: c.v | 0, x: c.x, y: c.y, sg: c.sg, vi: c.vi ?? -1, d: c.d ?? s.day }); if (K.length > WIT.keep) K.shift();
  s.events.push({ t: 'hushed', kind: c.k, town: c.tn, n: W.length, tick: s.tick });
  return false;
}

// Chaque aube : un témoin qui s'est tu change d'avis (l'amitié s'est rompue, la peur est passée, personne n'a payé l'avide) et dénonce.
export function stepWitnessDay(s) {
  const K = s.soc && s.soc.sc; if (!K || !K.length) return 0;
  let n = 0;
  for (let j = K.length - 1; j >= 0; j--) {
    const c = K[j]; c.w = c.w.filter((i) => alive(s, i));
    const by = c.w.find((i) => { const st = stanceOf(s, i, c); return st === 'tell' || (st === 'sell' && s.day - c.d >= WIT.wait); });
    if (by === undefined) { if (!c.w.length || s.day - c.d > WIT.forget) K.splice(j, 1); continue; }
    K.splice(j, 1); known(s, c.k, c.tn, c.v, 1, c.sg); n++;
    s.events.push({ t: 'denounced', by, kind: c.k, town: c.tn, late: 1, tick: s.tick });
  }
  return n;
}

// Le méfait dont i est témoin (encore à rapporter ou tu), le plus grave : { c, held (déjà tu) } ou null.
export function witnessOf(s, i) {
  const S = s.soc; if (!S) return null;
  let best = null;
  for (const [L, held] of [[S.cr || [], false], [S.sc || [], true]]) for (const c of L) if (c.w.includes(i) && DEEDS[c.k] && (!best || DEEDS[c.k][2] > DEEDS[best.c.k][2])) best = { c, held };
  return best;
}

// Tap des événements : le héros reconnu en `place` par `by` (signalé, reconnu en face, interpellé) n'est plus un inconnu : ses méfaits
// commis sans visage lui sont imputés (repute.unmask) ; si celui qui l'a reconnu sait son nom, le nom part avec la nouvelle (« named »).
export function witnessTap(s, ev) {
  for (const e of ev) {
    if (e.t !== 'spotted' && e.t !== 'recognized' && e.t !== 'halt') continue;
    const place = e.t === 'recognized' ? e.place : e.town, by = e.t === 'halt' ? e.idx : e.by; if (!(place >= 0)) continue;
    unmask(s, place);
    if (!s.w || !s.w.nv || !(e.nm ?? nameKnownBy(s, by))) continue; // nm : savait-il son nom avant de lui parler (witness_talk.faceGreet)
    for (const { t } of wantedAt(s, place)) if (!(t.sg[12] >= 2)) birth(s, 'named', { u: 'nm:' + t.i, at: place, lv: t.lv, a: [t.i, by] });
  }
  return 0;
}
