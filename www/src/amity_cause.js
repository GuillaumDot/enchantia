// www/src/amity_cause.js — Pourquoi deux bourgs s'aiment ou se fâchent (pur, 0 DOM/Three/aléa). Deux sortes de causes. Le fond, vers
// quoi l'entente glisse lentement (amity.driftDay) : la vieille histoire tirée de la graine, le caractère des deux maires (deux
// orgueilleux ne se supportent pas, deux doux s'accordent ; il change donc quand un maire meurt), deux villes-marchés voisines qui se
// disputent les mêmes rouliers, et le commerce, qui rapproche. Les
// secousses : un habitant détroussé ou tué chez l'autre, ou par un des siens. Elles ne comptent que le jour où la nouvelle arrive
// chez la victime (tidings.kn) : un crime que personne n'a rapporté ne fâche personne.
import { SETTLEMENTS } from './settlement.js';
import { traitsOf } from './hero_traits.js';
import { mayorOf } from './mayor.js';
import { WHY, tiesOf, baseOf, pairOf, nearOf, warm } from './amity.js';

export const CAUSE = Object.freeze({ hard: -20, greed: -10, mild: 12, rival: -12, trade: 1, top: 14, rob: -4, kill: -8, host: 0.5, road: 40 }); // maires durs tous deux, âpres tous deux, doux tous deux ; deux marchés voisins ; commerce (racine du registre), plafond ; vol, meurtre, part du bourg où c'est arrivé, portée d'une route
const HARD = /^(hot|grim|proud|wary|bold)$/, GREED = /^(greedy|thrifty|sly)$/, MILD = /^(gentle|jovial|dreamy|pious|loyal)$/;
export const temperKey = (s, id) => { const m = mayorOf(s, id); return m >= 0 ? traitsOf(s, m).temper.k : ''; };

// Ce que le caractère des deux maires fait à l'entente de leurs bourgs.
export function clash(s, a, b) {
  const p = temperKey(s, a), q = temperKey(s, b); if (!p || !q) return 0;
  return HARD.test(p) && HARD.test(q) ? CAUSE.hard : GREED.test(p) && GREED.test(q) ? CAUSE.greed : MILD.test(p) && MILD.test(q) ? CAUSE.mild : 0;
}
const market = (id) => /^(city|town)$/.test(SETTLEMENTS[id].kind);
// Le fond de l'entente entre a et b : [où elle va, la cause qui pèse le plus de ce côté-là].
export function aimOf(s, a, b) {
  const L = [[baseOf(s, a, b), WHY.old], [clash(s, a, b), WHY.mayors], [market(a) && market(b) && nearOf(a).includes(b) ? CAUSE.rival : 0, WHY.rival], [Math.min(CAUSE.top, Math.floor(Math.sqrt(tiesOf(s).v[pairOf(a, b)] | 0) * CAUSE.trade)), WHY.trade]];
  const v = Math.max(-80, Math.min(80, L.reduce((n, x) => n + x[0], 0))), g = v < 0 ? -1 : 1; let w = L[0]; for (const x of L) if (x[0] * g > w[0] * g) w = x;
  return [v, w[1]];
}

// Le bourg où une nouvelle a eu lieu : celui qui l'a vue, sinon le plus proche de cette route (-1 : en pleine sauvagerie).
function whereOf(t) {
  if (t.at >= 0) return t.at < 100 ? t.at : -1; let b = -1, bd = 1e9;
  for (const T of SETTLEMENTS) { if (!(T.r > 0)) continue; const d = Math.hypot(T.x - t.x, T.y - t.y) - T.r; if (d < bd) { bd = d; b = T.id; } }
  return bd <= CAUSE.road ? b : -1;
}
const townOfIdx = (s, i) => { const e = i >= 0 ? s.ext[i] : null; return e && e.town >= 0 && e.town < 100 ? e.town : -1; };
// Chaque jour : les vols et les meurtres dont la nouvelle est arrivée chez la victime depuis le jour `since` (hier, ou plus si le
// héros a dormi plusieurs nuits), aujourd'hui non compris. Rend le nombre de bourgs fâchés.
export function grudgeDay(s, since = s.day - 1) {
  const L = s.w && s.w.nv && s.w.nv.L; if (!L) return 0; let n = 0;
  for (const t of L) {
    const rob = t.k === 'rob'; if (t.gd) continue; if (!rob && !(t.k === 'death' && (t.a[1] === 1 || t.a[1] === 3))) continue; // tué par une bête ou un fantôme : personne n'y peut rien
    const v = rob ? townOfIdx(s, t.a[0]) : t.a[3] ?? -1; if (!(v >= 0) || t.kn[v] === undefined || t.kn[v] >> 3 < since || t.kn[v] >> 3 >= s.day) continue;
    t.gd = 1; // compté une fois : un bourg qui oublie puis réapprend le même crime ne se fâche pas deux fois
    const at = whereOf(t), by = rob ? townOfIdx(s, t.a[1]) : -1, d = rob ? CAUSE.rob : CAUSE.kill;
    if (by >= 0 && by !== v) { warm(s, v, by, d, WHY.crime); if (grudgeDay.on) grudgeDay.on(s, v, by, d); n++; } // le détroussé a vu qui c'était ; d'un meurtre, on dit « on ne sait par qui » : seul le lieu est mis en cause
    if (at >= 0 && at !== v && at !== by) { warm(s, v, at, Math.round(d * CAUSE.host), WHY.crime); if (grudgeDay.on) grudgeDay.on(s, v, at, Math.round(d * CAUSE.host)); n++; } // c'est chez eux, et leur garde n'a rien fait
  }
  return n;
}
