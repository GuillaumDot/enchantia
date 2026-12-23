// www/src/tidings.js — Les nouvelles du royaume (pur, 0 DOM/Three/aléa). Une seule règle pour tout ce qui se sait : une nouvelle naît
// là où quelqu'un l'a vue (un témoin, celui qui rentre au bourg et raconte) et ne voyage qu'avec des gens : rouliers, cavaliers, messagers
// de la garde, éclaireurs, voyageurs, compagnons du héros (tid_carry.js) ; une lettre, la Gazette de la capitale, la chronique (gazette.js) ;
// le héros lui-même quand il raconte (interact_news.js). Un lieu sait ce qu'on lui a apporté, depuis le jour où on le lui a apporté et par
// quel moyen ; il l'oublie avec le temps, sauf ce que la chronique a consigné. Une nouvelle que personne n'a rapportée existe (le héros l'a
// faite, ses compagnons l'ont vue) mais aucun lieu ne la sait : elle attend qu'on la raconte. Les habitants savent ce que sait leur lieu.
// Sauvegardé : s.w.nv = { n, L: [{ i, k, u, d, at, x, y, lv, a, kn: { lieu: jour * 8 + moyen }, lg?, sg? }], h: [[id, jour, moyen, lieu]],
// g (gazettes), gp (dernière gazette arrivée par lieu), p (lettres en route), lt (dernier fait lu au journal des crises) }.
import { worldOf } from './climate.js';
import { placeAt, placeById, PLACES } from './repute.js';

// Moyens : vu sur place, dit par un voyageur, un roulier, un cavalier ou messager, une lettre, la Gazette, la chronique, le héros.
export const HOW = Object.freeze(['seen', 'walker', 'carter', 'rider', 'letter', 'gazette', 'book', 'hero']);
const H = Object.fromEntries(HOW.map((k, j) => [k, j]));
export const TID = Object.freeze({ max: 48, hero: 24, forget: Object.freeze([4, 7, 16]), tale: 30, legend: 12, secret: 20 }); // oubli (jours) selon l'importance 0, 1, 2 ; les hauts faits du héros durent plus
const code = (d, how) => d * 8 + (typeof how === 'number' ? how & 7 : H[how] | 0);

export function tidOf(s) { const W = worldOf(s); return W.nv || (W.nv = { n: 1, L: [], h: [], g: [], gp: {}, p: [], lt: 0 }); }
export const tidById = (s, id) => tidOf(s).L.find((t) => t.i === id) || null;
export const tidByKey = (s, u) => (u ? tidOf(s).L.find((t) => t.u === u) || null : null);
export { placeAt as placeOfCell, placeById };

// Une nouvelle naît. o = { at (lieu qui la sait d'emblée, -1 : personne encore), x, y, lv 0|1|2, a (arguments), u (clé : une seule fois),
// how (comment le lieu l'a apprise, 'seen' par défaut), sg (signalement), d (jour) }. Rend la nouvelle (déjà née : la même).
export function birth(s, k, o = {}) {
  const T = tidOf(s), old = tidByKey(s, o.u); if (old) { if (o.at >= 0) learn(s, old, o.at, o.how || 'seen'); return old; }
  const at = o.at ?? -1, P = at >= 0 ? placeById(at) : null;
  const t = { i: T.n++, k, d: o.d ?? s.day, at, x: Math.round(o.x ?? (P ? P.x : 0)), y: Math.round(o.y ?? (P ? P.y : 0)), lv: o.lv ?? 1, a: o.a || [], kn: {} };
  if (o.u) t.u = o.u; if (o.sg) t.sg = o.sg;
  T.L.push(t); if (at >= 0) learn(s, t, at, o.how || 'seen', t.d);
  if (T.L.length > TID.max) trim(s);
  s.events.push({ t: 'tiding', id: t.i, k, at, lv: t.lv, tick: s.tick });
  return t;
}
function trim(s) { // trop de nouvelles : la moins importante et la plus vieille s'oublie partout (jamais une chronique)
  const L = tidOf(s).L; let w = -1, ws = 1e9;
  for (let j = 0; j < L.length; j++) { const t = L[j]; if (t.lg) continue; const sc = t.lv * 40 + t.d + (t.k === 'deed' ? 20 : 0); if (sc < ws) { ws = sc; w = j; } }
  if (w >= 0) L.splice(w, 1);
}

// Le lieu `place` apprend la nouvelle t (par `how`). Rend true si c'est neuf pour lui. Un lieu ne réapprend pas ce qu'il sait déjà.
export function learn(s, t, place, how = 'walker', d = s.day) {
  if (!t || place < 0 || t.kn[place] !== undefined) return false;
  t.kn[place] = code(d, how); (learn.hooks || []).forEach((f) => f(s, t, place, how));
  return true;
}
learn.hooks = []; // écoutes pures (repute : la rumeur arrive ; gazette : la plume écrit à la capitale) ; f(s, t, lieu, moyen)
learn.on = (f) => { if (!learn.hooks.includes(f)) learn.hooks.push(f); return f; };

// Ce que sait un lieu de la nouvelle t : { d (jour où il l'a apprise), how } ou null.
export function knownAt(s, t, place) { const v = t && place >= 0 ? t.kn[place] : undefined; return v === undefined ? null : { d: v >> 3, how: HOW[v & 7] }; }
export const placesKnowing = (t) => Object.keys(t.kn).map(Number);
// Tout ce que sait un lieu : [{ t, d, how }], les plus importantes puis les plus fraîches d'abord. minLv : importance minimale.
export function newsAt(s, place, minLv = 0) {
  const out = []; if (place < 0) return out;
  for (const t of tidOf(s).L) { const v = t.kn[place]; if (v !== undefined && t.lv >= minLv) out.push({ t, d: v >> 3, how: HOW[v & 7] }); }
  return out.sort((a, b) => b.t.lv - a.t.lv || b.d - a.d || b.t.d - a.t.d);
}
// Le lieu dont dépend la case (x, y) : celui qui la couvre, sinon le plus proche à moins de r cases (ses champs, ses bois), sinon -1.
export function placeNear(x, y, r = 40) {
  const p = placeAt(x, y); if (p >= 0) return p;
  let b = -1, bd = r; for (const t of PLACES) { const d = Math.hypot(t.x - x, t.y - y) - (t.r | 0); if (d < bd) { bd = d; b = t.id; } }
  return b;
}
// Ce que sait un habitant à sa case : ce que sait son lieu (ou le lieu le plus proche s'il est dans ses champs).
export const newsHere = (s, x, y, minLv) => newsAt(s, placeNear(x, y), minLv);
// La nouvelle de clé u est-elle arrivée jusqu'à la case (x, y) ? null si le monde n'a pas de registre (règle des distances d'avant).
export function reachedHere(s, u, x, y) { if (!s.w || !s.w.nv) return null; const t = tidByKey(s, u), p = placeNear(x, y); return !!t && p >= 0 && t.kn[p] !== undefined; }

// Le héros apprend la nouvelle id (by : lieu où il l'apprend, ou -1). Rend true si c'est neuf pour lui. Il garde TID.hero nouvelles.
export function heroHears(s, id, how = 'walker', place = -1) {
  const T = tidOf(s), t = tidById(s, id); if (!t || T.h.some((h) => h[0] === id)) return false;
  T.h.unshift([id, s.day, H[how] ?? 1, place]); if (T.h.length > TID.hero) T.h.length = TID.hero;
  if (heroHears.more) heroHears.more(s, t, place);
  return true;
}
heroHears.more = null; // f(s, nouvelle, lieu) : ce que le héros en tire (lgd_talk : la traque s'ouvre)
// Ce que sait le héros : [{ t, d (jour), how, at (lieu où il l'a apprise) }], du plus récent au plus ancien.
export function heroNews(s) { const out = []; for (const [id, d, how, at] of tidOf(s).h) { const t = tidById(s, id); if (t) out.push({ t, d, how: HOW[how], at }); } return out; }
export const heroKnows = (s, id) => tidOf(s).h.some((h) => h[0] === id);

// Chaque aube : chaque lieu oublie ce qui a vieilli chez lui (sauf la chronique) ; une nouvelle que plus personne ne sait s'efface,
// sauf le haut fait du héros pas encore raconté (TID.secret jours) ; les lettres trop vieilles se perdent ; le héros n'oublie pas.
export function stepTidingsDay(s) {
  const T = tidOf(s); let gone = 0;
  for (let j = T.L.length - 1; j >= 0; j--) {
    const t = T.L[j], keep = t.k === 'deed' ? TID.tale : TID.forget[t.lv] ?? 6; let n = 0;
    for (const p in t.kn) { if (!t.lg && s.day - (t.kn[p] >> 3) > keep) delete t.kn[p]; else n++; }
    if (!n && !t.lg && s.day - t.d > (t.k === 'deed' ? TID.secret : 1) && !T.h.some((h) => h[0] === t.i)) { T.L.splice(j, 1); gone++; }
  }
  T.p = T.p.filter((l) => s.day - l[4] <= 8 && T.L.some((t) => t.i === l[0])); // lettre d'il y a plus de huit jours : perdue en route
  T.h = T.h.filter((h) => T.L.some((t) => t.i === h[0]));
  return gone;
}
