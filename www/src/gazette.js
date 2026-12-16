// www/src/gazette.js — La Gazette de la capitale et la chronique du royaume (pur, 0 DOM/Three/aléa). Tous les trois jours au matin, la
// plume de la capitale (chroniqueur, clerc du fisc, écrivain public, copiste : scribes.js) tire une feuille de ce qu'on sait à Brumeval ;
// pas de plume vivante, pas de Gazette. La feuille ne voyage qu'avec ceux qui partent de là où elle est arrivée (tid_carry.js) : on la cloue
// au panneau du bourg, les lettrés la lisent aux autres, et chacun sait alors ce qu'elle dit (moyen 'gazette'). Ce qui est grave et connu
// dans plusieurs lieux depuis quelques jours entre dans la chronique d'un chroniqueur ou d'un copiste : ce qui est consigné ne s'oublie
// plus (t.lg). Mémoire : s.w.nv.g = [[numéro, jour, ids…]] (trois dernières), s.w.nv.gp = { lieu: dernier numéro arrivé }.
import { tidOf, tidById, newsAt, learn, placesKnowing } from './tidings.js';
import { pensIn, penOf } from './scribes.js';
import { CROWN } from './crown.js';

export const GZ = Object.freeze({ every: 3, hour: 8, lines: 6, keep: 3, legend: 12, places: 3, age: 3, fresh: 6 });
const SEAT = CROWN.seat, EDIT = /^(chronicler|clerk|scribe|copyist)$/, KEEP = /^(chronicler|copyist)$/;
export const editorOf = (s, place = SEAT) => pensIn(s, place).find((p) => EDIT.test(p.k)) || null;

// Le matin de parution : une feuille de ce qu'on sait à la capitale et que la feuille d'avant ne disait pas. Rend la feuille ou null.
export function stepGazette(s, clk) {
  if (!clk || s.minute !== GZ.hour * 60 || s.day % GZ.every) return null;
  const T = tidOf(s), ed = editorOf(s); if (!ed) return null;
  const prev = new Set(T.g.flatMap((g) => g.slice(2)));
  const ids = newsAt(s, SEAT, 1).filter((x) => !prev.has(x.t.i) && s.day - x.d <= GZ.fresh).slice(0, GZ.lines).map((x) => x.t.i);
  if (!ids.length) return null;
  const no = (T.g[0] ? T.g[0][0] : 0) + 1; T.g.unshift([no, s.day, ...ids]); if (T.g.length > GZ.keep) T.g.length = GZ.keep;
  T.gp[SEAT] = no; s.events.push({ t: 'gazette', no, n: ids.length, by: ed.i, tick: s.tick });
  return T.g[0];
}
export const gzPick = (s, p) => (p >= 0 ? tidOf(s).gp[p] | 0 : 0);
// Le porteur m (tid_carry) arrive en p avec la feuille m.g : on la cloue au panneau si elle est plus fraîche, et on la lit.
export function gzCarry(s, m, p) {
  const T = tidOf(s); if (!m.g || (T.gp[p] | 0) >= m.g) return 0;
  const g = T.g.find((x) => x[0] === m.g); if (!g) return 0;
  T.gp[p] = m.g; let n = 0; for (const id of g.slice(2)) if (learn(s, tidById(s, id), p, 'gazette')) n++;
  return n;
}
// La dernière feuille clouée au panneau du lieu p : { no, d, items: [tiding] } ou null (la feuille a pu être oubliée à la capitale).
export function gazetteAt(s, p) {
  const T = tidOf(s), no = T.gp[p] | 0, g = no && T.g.find((x) => x[0] === no); if (!g) return null;
  return { no, d: g[1], items: g.slice(2).map((id) => tidById(s, id)).filter(Boolean) };
}

// Chaque aube : le chroniqueur (ou le copiste du temple) consigne ce qui est grave et su de plusieurs lieux depuis GZ.age jours.
export function stepChronicle(s) {
  const T = tidOf(s), pens = []; for (const t of T.L) if (t.lg) pens.push(t);
  let n = 0;
  for (const t of T.L) {
    if (t.lg || t.lv < 2 || s.day - t.d < GZ.age) continue;
    const at = placesKnowing(t); if (at.length < GZ.places) continue;
    const pen = at.map((p) => pensIn(s, p).find((x) => KEEP.test(x.k))).find(Boolean); if (!pen) continue;
    t.lg = 1; pens.push(t); n++; learn(s, t, (s.ext[pen.i] || {}).town ?? -1, 'book');
    s.events.push({ t: 'chronicled', id: t.i, by: pen.i, tick: s.tick });
  }
  if (pens.length > GZ.legend) pens.sort((a, b) => a.d - b.d).slice(0, pens.length - GZ.legend).forEach((t) => { delete t.lg; }); // la chronique a ses limites : le plus ancien retombe dans l'oubli ordinaire
  return n;
}
export const chronicler = (s, i) => { const p = penOf(s, i); return !!p && KEEP.test(p.k); };
