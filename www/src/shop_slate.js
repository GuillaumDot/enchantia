// www/src/shop_slate.js — L'ardoise d'un commerce sans personne : qui, pourquoi, et l'heure où il revient (pur, 0 DOM/Three/aléa). Celui qui
// s'en va y met son heure (shop_hours.backAt) et l'heure ne bouge plus : on peut compter dessus. Il tient parole : son heure venue, il laisse une
// course qui peut attendre, n'en commence pas d'autre et reste un moment à servir. S'il tarde trop, un voisin corrige ; au matin, le temps qu'il
// fait la corrige aussi. À son retour il l'efface. État transitoire : s.wt.slt = Map commerce -> { i, at, why, k, t, d, c (corrections de retard) }.
import { transientOf } from './climate.js';
import { shopsOf, keeping, backAt } from './shop_hours.js';
import { chooseGoal } from './mind_goals.js';

// late : minutes de retard avant qu'on corrige l'heure ; look : entre deux regards quand nul ne sait ; soon : à moins de tant de son heure, il ne
// part plus ailleurs ; serve : de retour, il sert au moins autant ; firm : ce qui presse (faim, blessure) passe avant sa parole ; drop : courses qui attendront
export const SLATE = Object.freeze({ late: 30, look: 30, soon: 120, serve: 60, firm: 70, drop: /^(swap|garb|fair|peddle|stall|stand|learn|market)$/ });
const HELD = /^(moot|judged|rope|post|deep|jail)$/; // ce que rend backAt.held : la chose finie, le mot ne vaut plus
const book = (s) => { const T = transientOf(s); return T.slt || (T.slt = new Map()); }, clock = (s) => s.day * 1440 + (s.minute | 0);
const word = (s) => { const T = transientOf(s); return T.slw || (T.slw = new Map()); }; // être -> jusqu'à quand il reste servir

// Chaque minute (sim_core) : qui part écrit, qui revient efface. Rend le nombre d'ardoises sorties.
export function stepSlates(s, clk) {
  if (!clk) return 0; const B = book(s), now = clock(s), L = shopsOf(s); let c = 0;
  for (const P of L.values()) {
    const o = B.get(P.id); if (keeping(s, P) === 2) { if (o) { word(s).set(o.i, now + SLATE.serve); B.delete(P.id); } continue; }
    c++; const late = o && o.at !== null && now > o.at + SLATE.late, h = o ? backAt.held(s, P, o.i) : '', sum = o && (h ? o.why !== h : HELD.test(o.why)), m = o && s.mind && s.mind[o.i];
    if (m && o.at !== null && now >= o.at - SLATE.late && SLATE.drop.test(m.k) && m.life > now - m.born) m.life = now - m.born; // l'heure dite approche : il rentre
    if (o && !late && !sum && o.d === s.day && (o.at !== null || now - o.t < SLATE.look) && P.who.includes(o.i)) continue;
    const b = backAt(s, P); if (!b) { B.delete(P.id); continue; }
    if (o && !late && !sum && b.at !== null && o.at !== null && Math.abs(b.at - o.at) <= SLATE.late) o.d = s.day; else B.set(P.id, { i: b.i, at: b.at, why: b.why, k: b.k, t: now, d: s.day, c: o && late ? o.c + 1 : 0 });
  }
  for (const id of B.keys()) if (!L.has(id)) B.delete(id);
  return c;
}
export const slateOf = (s, P) => (P && book(s).get(P.id)) || null;

// chooseGoal.stay : le but g attendra-t-il ? Oui s'il a promis de rouvrir, ou s'il vient de rouvrir.
function promised(s, i, act, g) {
  if (promised.prev && promised.prev(s, i, act, g)) return true; if (g.sc >= SLATE.firm) return false;
  const now = clock(s); if ((word(s).get(i) || 0) > now) return true;
  for (const o of book(s).values()) if (o.i === i && o.at !== null) return now >= o.at - SLATE.soon;
  return false;
}
export function installSlates() { if (chooseGoal.stay !== promised) { promised.prev = chooseGoal.stay; chooseGoal.stay = promised; } }
