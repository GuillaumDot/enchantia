// www/src/pack_cols.js — Avant de compresser le JSON de la sauvegarde : une liste de fiches (les êtres, les charrettes, les nouvelles…) est
// rangée par colonnes, toutes les valeurs d'un même champ à la suite, et le nom du champ écrit une seule fois. Des valeurs qui se ressemblent
// se touchent : le compresseur (pack_rc.js) y gagne un sixième. Rien n'est perdu ni arrondi : colsOpen rend le même JSON, champs dans le même
// ordre. Pur, sans dépendance. Une table { "17": fiche, "20": fiche… } est rangée de même, avec la liste de ses clés.
// Forme : { "~c": [n, vide, présents, { champ: [présents ou 0 (= tous), valeurs] }] } ; « présents » = écart, longueur, écart, longueur…
// (écart : depuis le dernier indice de la plage d'avant) ; { "~m": [clés, table] }. Une sauvegarde d'avant, sans ces marques, passe telle quelle.
const TAB = '~c', MAP = '~m', MIN = 4, DENSE = 3; // MIN : fiches pour faire une table ; DENSE : valeurs par champ, en moyenne (sinon ce n'est pas une liste de fiches)
const plain = (o) => { if (!o || typeof o !== 'object') return false; const p = Object.getPrototypeOf(o); return p === Object.prototype || p === null; };
const runs = (a) => { const r = []; for (let q = 0; q < a.length;) { let m = 1; while (q + m < a.length && a[q + m] === a[q] + m) m++; r.push(q ? a[q] - a[q - 1] : a[q], m); q += m; } return r; };
const spans = (r, f) => { let last = 0; for (let q = 0; q < r.length; q += 2) { const a = q ? last + r[q] : r[q]; for (let k = 0; k < r[q + 1]; k++) f(a + k); last = a + r[q + 1] - 1; } };

// La liste en colonnes, ou null si elle ne s'y prête pas (trop courte, mêlée, ou ordre des champs impossible à rendre tel quel).
// loose : l'ordre des champs d'une fiche peut changer (les êtres : save.js le change déjà en relisant).
function table(list, walk, loose) {
  if (list.length < MIN) return null; let fill, objs = 0;
  for (const e of list) { if (plain(e)) objs++; else if (e !== null && e !== 0) return null; else if (fill === undefined) fill = e; else if (fill !== e) return null; }
  if (objs < MIN - 1) return null;
  const order = [], seen = new Set(); let cells = 0; // ordre commun des champs : un champ nouveau se glisse après celui qui le précède dans sa fiche
  for (const e of list) { if (!plain(e)) continue; let at = -1; for (const k in e) { if (e[k] === undefined || typeof e[k] === 'function') continue; cells++; if (seen.has(k)) at = order.indexOf(k, at + 1) < 0 ? at : order.indexOf(k, at + 1); else { seen.add(k); order.splice(++at, 0, k); } } }
  if (cells < order.length * DENSE) return null;
  const pos = new Map(order.map((k, i) => [k, i])), col = order.map(() => [[], []]), live = [];
  for (let i = 0; i < list.length; i++) { const e = list[i]; if (!plain(e)) continue; live.push(i); let at = -1;
    for (const k in e) { if (e[k] === undefined || typeof e[k] === 'function') continue; const p = pos.get(k); if (p <= at && !loose) return null; at = p; col[p][0].push(i); col[p][1].push(e[k]); } }
  const c = {}; order.forEach((k, p) => { c[k] = [col[p][0].length === live.length ? 0 : runs(col[p][0]), walk(col[p][1])]; });
  return [list.length, fill === undefined ? null : fill, runs(live), c];
}

// Le JSON de la sauvegarde, listes de fiches rangées par colonnes ; null si une clé réservée s'y trouve déjà (on écrit alors le JSON tel quel).
// loose : clés du premier niveau dont les fiches n'ont pas d'ordre de champs à garder.
export function colsPack(json, loose = []) {
  let bad = false;
  const walk = (v) => {
    if (Array.isArray(v)) { const t = table(v, walk); return t ? { [TAB]: t } : v.map(walk); }
    if (!plain(v)) return v;
    const ks = Object.keys(v); if (TAB in v || MAP in v) bad = true;
    if (ks.length >= MIN && ks.every((k) => plain(v[k]))) { const t = table(ks.map((k) => v[k]), walk); if (t) return { [MAP]: [ks, t] }; }
    const o = {}; for (const k of ks) o[k] = walk(v[k]); return o;
  };
  const out = walk(json); for (const k of loose) { const t = Array.isArray(json[k]) ? table(json[k], walk, true) : null; if (t) out[k] = { [TAB]: t }; }
  return bad ? null : out;
}

// L'inverse : le JSON tel qu'il était (sur place pour ce qui n'est pas une table).
export function colsOpen(v) {
  if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) v[i] = colsOpen(v[i]); return v; }
  if (!v || typeof v !== 'object') return v;
  const build = ([n, fill, live, c]) => { const out = new Array(n).fill(fill); spans(live, (i) => { out[i] = {}; });
    for (const k in c) { const vals = colsOpen(c[k][1]); let q = 0; spans(c[k][0] || live, (i) => { out[i][k] = vals[q++]; }); } return out; };
  if (v[TAB]) return build(v[TAB]);
  if (v[MAP]) { const [ks, t] = v[MAP], L = build(t), o = {}; ks.forEach((k, i) => { o[k] = L[i]; }); return o; }
  for (const k in v) v[k] = colsOpen(v[k]); return v;
}
