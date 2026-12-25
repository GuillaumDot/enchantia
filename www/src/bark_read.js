// www/src/bark_read.js — Lire une parole dite hors dialogue (pur, 0 DOM/Three/aléa) : combien de temps la laisser, laquelle attend, sur quelle
// largeur, dans quel habit. Le joueur lit une bulle après l'autre : le temps de chacune compte celui des bulles déjà ouvertes.
//   readTime(t)        s pour lire t (READ.cps caractères par seconde, comme un sous-titre, plus le temps de la voir)
//   readTime.among(t, L)  la même, à la suite de ce qui reste à lire ailleurs : L = [s restantes des autres bulles]
//   takeSlot(S)        l'emplacement d'une nouvelle parole : un libre d'abord, sinon celui qui a presque fini (S : [{ life, hot }])
//   turnOf(s, q)       q = { text, hot, cry, low, at } dite par le même habitant pendant s : 'same' (il se répète), 'wait' (il n'a pas été lu) ou 'now'
//   showable(L)        au plus READ.many bulles à la fois : les cris, puis celles déjà là, puis ce qu'on dit au héros ; rend les autres
//   dressOf(o)         les classes : hot (menace, cri), by (deux habitants entre eux), low (des bribes)
//   glue(t)            « ? », « ! », « : », « » » restent avec leur mot en fin de ligne ; widthOf(t) : des lignes courtes, trois le plus souvent
export const READ = Object.freeze({
  cps: 15, see: 1.1, min: 2.3, max: 9, after: 4, // lecture : car/s, s pour la voir, bornes ; s de plus au mieux quand une autre est à lire
  keep: 0.75, cut: 0.9, stale: 7, queue: 2, late: 0.5, // part lue avant qu'il ne dise la suite ; s au moins sous un cri ; s au-delà : elle n'a plus lieu d'être ; en attente au plus ; s sans place avant de céder la sienne
  hold: 2.5, many: 4, in: 0.22, out: 0.34, glide: 13 // s où une parole sans place n'use pas son temps ; à la fois ; fondus ; vitesse du glissement (1/s)
});
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const readTime = (t) => clamp(READ.see + String(t || '').length / READ.cps, READ.min, READ.max);
readTime.among = (t, L) => readTime(t) + Math.min(READ.after, L.reduce((a, l) => Math.max(a, l), 0));

export function takeSlot(S) {
  let k = 0, best = Infinity;
  for (let i = 0; i < S.length; i++) { const s = S[i], v = s.life > 0 ? s.life + (s.hot ? 100 : 0) : -1; if (v < best) { best = v; k = i; } }
  return k;
}

export function turnOf(s, q) {
  if (s.text === q.text) return 'same'; const up = q.hot || q.cry, was = s.hot || s.cry;
  if ((q.at !== undefined && q.at === s.at) || (s.low && !q.low)) return 'now'; // dites à la même image, la dernière compte ; la phrase entière remplace ses bribes
  if (!(s.age > 0) && (up || (s.held || 0) > READ.late)) return 'now'; // jamais montrée, faute de place : la plus fraîche passe
  return (s.age || 0) < (up && !was ? READ.cut : readTime(s.text) * READ.keep) ? 'wait' : 'now';
}

const rank = (s) => (s.hot || s.cry ? 16 : 0) + (s.on ? 8 : 0) + (s.tg ? 4 : 0) + (s.by ? 0 : 1);
export function showable(L) { // L est raccourcie sur place
  if (L.length <= READ.many) return [];
  const D = L.map((s, i) => [s, i]).sort((a, b) => rank(b[0]) - rank(a[0]) || a[1] - b[1]).map((x) => x[0]);
  L.length = 0; for (let i = 0; i < READ.many; i++) L.push(D[i]); return D.slice(READ.many);
}

export const dressOf = (o) => 'bark' + (o.hot ? ' hot' : '') + (o.by ? ' by' : '') + (o.low ? ' low' : '');

export const glue = (t) => String(t).replace(/ ([?!;:»])/g, '\u202f$1').replace(/« /g, '«\u202f');
glue.widthOf = (t) => (t.length <= 32 ? 230 : t.length <= 64 ? 194 : t.length <= 110 ? 226 : 262);
