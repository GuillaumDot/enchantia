// www/src/stoop_life.js — Les raisons de se baisser au grand jour (pur, 0 DOM ni aléa). Loin de chez lui quand rôde un loup ou un
// brigand, le passant ne court plus à l'aveugle : il se jette derrière un mur, une haie, à plat ventre dans l'herbe haute, retient son
// souffle, et ne détale que si on le découvre. Le chasseur approche sa proie courbé, rampe dans l'herbe, et tire sans avoir été vu.
// Branché sur npc_react (stepReactions.hide), mind_verbs (runStep.stalk). Transitoire.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { noticed } from './perceive.js';
import { traitsOf } from './hero_traits.js';
import { stoop, stoopWhy } from './stance.js';
import { hideNear, lowCover } from './cover.js';

const FL = MATH_CAPS.FLAGS, N = {};
// home : chez lui à moins de tant de cases, il y court ; r : cachette à tant de cases ; min : elle est au moins à tant du danger ; hold : pas
// qu'il reste caché après l'avoir vu pour la dernière fois ; found : de si près, vu, il détale ; hunt : cases d'où le chasseur se courbe
export const DUCK = Object.freeze({ home: 9, r: 7, min: 4, hold: 220, found: 3, hunt: 11, crawl: [4, 8] });
const PROUD = /^(bold|hot|proud)$/;
const cheb = (a, x, y) => Math.max(Math.abs(a.gridX - x), Math.abs(a.gridY - y));

// Crochet npc_react : i a peur de by (fiche q, à d cases). r : sa réaction en cours. Rend la réaction « caché », ou null (il court chez lui).
export function duckFrom(s, i, n, r, by, q, d) {
  if (r && r.act === 'hide') {
    if (d <= DUCK.found && noticed(s, by, i)) return null; // découvert : il détale
    r.t = s.tick + DUCK.hold; r.cx = q.gridX; r.cy = q.gridY;
    if (cheb(n, r.x, r.y) === 0) stoop(s, i, r.low ? 2 : 1, DUCK.hold, 'fear'); return r;
  }
  if (r && r.act === 'shelter') return null;
  const e = s.ext[i] || {}, h = e.home; if (d <= 2 || (h && cheb(n, h[0], h[1]) <= DUCK.home) || PROUD.test(traitsOf(s, i).temper.k)) return null;
  const c = hideNear(s, i, n.gridX, n.gridY, [{ x: q.gridX, y: q.gridY }], { r: DUCK.r, min: DUCK.min, lazy: 0.8 }); if (!c) return null;
  return { act: 'hide', x: c.x, y: c.y, cx: q.gridX, cy: q.gridY, low: c.low, by, pace: 5, t: s.tick + DUCK.hold };
}

// Crochet mind_verbs (chasse, près du héros) : i approche sa proie tg, à d cases. Rend vrai s'il est en approche, pas encore vu d'elle.
export function stalkPrey(s, i, tg, d) {
  const t = getNpc(s, tg, N); if (!(t.bitFlags & FL.BEAST) || d > DUCK.hunt || (s.eco && s.eco[tg] && s.eco[tg].st === 'flee')) return false;
  const n = getNpc(s, i, N), crawl = d >= DUCK.crawl[0] && d <= DUCK.crawl[1] && lowCover(s, n.gridX, n.gridY);
  return stoop(s, i, crawl ? 2 : 1, 25, 'hunt') && !noticed(s, tg, i);
}
stalkPrey.on = (s, i) => stoopWhy(s, i) === 'hunt';
