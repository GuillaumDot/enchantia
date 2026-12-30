// www/src/law_watch.js — Ce que le guet voit du héros au regard de la loi du bourg (pur, 0 DOM/Three/aléa). Le couvre-feu : la nuit,
// dehors dans un bourg qui l'a proclamé, le garde qui le voit le somme de rentrer (chez lui, à l'auberge) ; s'il traîne encore sous
// ses yeux, l'acte part à la justice (repute.commit 'curfew' : témoins, conscience du garde, amende ou pire selon le code). La chasse
// sur les terres du seigneur : abattre cerf, sanglier, chamois ou chevreuil près d'un bourg qui l'interdit est du braconnage (vu ou non :
// la carcasse reste, repute.commit laisse la preuve). Les lames au clair et les cercles tracés : la loi du bourg rend le geste plus ou
// moins grave aux yeux des gens (crochet unease.showsOf.law). Transitoire : s._lw = { cw: { k nuit, tn, by, t, done } }.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { roomAt } from './interiors.js';
import { commit } from './repute.js';
import { lawOf, nightNow, TOWNS_LAW, LAWC, lordOf } from './laws.js';
import { watchNear } from './law_npc.js';
import { beastKind } from './herd.js';
import { inParty } from './relations.js';
import { FAUNA, FAUNA_KINDS } from './fauna.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
export const WATCH = Object.freeze({ see: 6, grace: 200, game: Object.freeze({ stag: 1, boar: 1, ...Object.fromEntries(FAUNA_KINDS.filter((k) => FAUNA[k].game).map((k) => [k, 1])) }) }); // 20 min de jeu pour rentrer
export const WARN_FR = Object.freeze(['Couvre-feu ! Rentre chez toi, ou va à l\'auberge.', 'Hé, toi ! C\'est le couvre-feu. Au logis, et vite.', 'Couvre-feu, ordre du {l} : personne dehors la nuit. Circule.']);
const lord = (s, tn) => (lordOf(s, tn).k === 'king' ? 'roi' : 'maire'); // qui a proclamé, dans la bouche du garde
const W = (s) => s._lw || (s._lw = { cw: null });
const cheb = (t, p) => Math.max(Math.abs(t.x - p.gridX), Math.abs(t.y - p.gridY));
const night = (s) => (s.minute >= LAWC.night[0] ? s.day : s.day - 1);
const say = (s, g, text) => s.events.push({ t: 'job_say', idx: g, to: s.playerIdx, text, tick: s.tick }); // bulle au-dessus du garde (mate_fx)

curfewHero.spare = (s, tn) => { W(s).cw = { k: night(s), tn, by: -1, t: s.tick, done: 1 }; }; // cette nuit-ci, le guet de tn l'a vu et le laisse (réveil d'un rêve, start_scene.js)
// Une fois par minute de jeu : le héros dehors la nuit dans un bourg sous couvre-feu. Rend '', 'warn' (sommé) ou 'fined' (rapporté).
export function curfewHero(s) {
  if (s.playerIdx < 0 || s.combat || !nightNow(s)) return '';
  const p = getNpc(s, s.playerIdx, P); if ((p.bitFlags & (FL.ALIVE | FL.PRISON | FL.ASLEEP)) !== FL.ALIVE) return '';
  const r = roomAt(p.gridX, p.gridY); if (r && r.in) return '';
  const T = TOWNS_LAW.find((t) => cheb(t, p) <= t.r); if (!T || lawOf(s, T.id, 'curfew') < 1) return '';
  const g = watchNear(s, s.playerIdx, T.id, WATCH.see); if (g < 0) return '';
  const S = W(s), k = night(s), c = S.cw;
  if (c && c.k === k && c.tn === T.id) {
    if (c.done || s.tick - c.t < WATCH.grace) return '';
    c.done = 1; say(s, g, `Tu as été prévenu. Le ${lord(s, T.id)} saura ton nom.`);
    commit(s, 'curfew', p.gridX, p.gridY, { wit: [g], town: T.id });
    return 'fined';
  }
  S.cw = { k, tn: T.id, by: g, t: s.tick, done: 0 };
  s.events.push({ t: 'law_warn', idx: g, law: 'curfew', town: T.id, tick: s.tick });
  say(s, g, WARN_FR[(s.day + g) % WARN_FR.length].replace('{l}', lord(s, T.id)));
  return 'warn';
}

// Écoute : une bête de chasse abattue par le héros ou les siens sur les terres d'un seigneur qui l'interdit = braconnage. Rend le nombre d'actes.
export function poachTap(s, ev) {
  let k = 0;
  for (const e of ev) {
    if (e.t !== 'death' || !(e.by >= 0) || !(e.by === s.playerIdx || inParty(s, e.by)) || !(e.idx >= 0)) continue;
    const n = getNpc(s, e.idx, N), x = s.ext[e.idx]; if (!(n.bitFlags & FL.BEAST) || (x && (x.farm !== undefined || x.tamed || x.follow || x.cart !== undefined))) continue;
    if (!WATCH.game[beastKind(n, x)]) continue; // loups, ours, lynx, renards : nuisibles, chacun peut les tuer
    const T = TOWNS_LAW.find((t) => Math.hypot(t.x - n.gridX, t.y - n.gridY) <= t.r + LAWC.poachR && lawOf(s, t.id, 'poach') > 0); if (!T) continue;
    commit(s, 'poach', n.gridX, n.gridY, { town: T.id }); k++;
  }
  return k;
}

// Crochet unease.showsOf.law : une lame au clair ou un cercle tracé vaut plus ou moins selon la loi du bourg où l'on est.
export function lawShows(s, why, Pl, lvl) {
  if (!lvl || !(Pl.town >= 0) || Pl.town >= 100) return lvl;
  const L = lawOf(s, Pl.town, why === 'rite' ? 'magic' : 'blade');
  return L === 0 ? lvl - 1 : L >= 2 ? Math.min(3, lvl + 1) : lvl;
}
