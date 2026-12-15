// tools/lib/diff3.mjs — Fusion à trois voies (base, nous, eux) sans conflit pour les fichiers de listes (sw.js, test.html).
// Par lignes d'abord ; deux changements qui ne se recouvrent pas passent tous les deux ; deux ajouts au même endroit sont mis
// bout à bout (nous puis eux) ; deux retouches de la même ligne (même nombre de lignes des deux côtés) sont fusionnées mot à mot
// (jetons : mots, blancs, ponctuation) : deux modules ajoutés à la même liste, deux exports ajoutés à
// la même entrée EXPORTS ; si les deux côtés n'ont pas le même nombre de lignes, la zone entière est fusionnée mot à mot. Rend { text, conflicts } ; conflicts > 0 = il reste des zones à trancher à la main (marquées <<<<<<<).

// Plus longue sous-suite commune -> morceaux [b0, b1, rempl] : base[b0..b1) devient rempl.
function chunks(base, mine) {
  const n = base.length, m = mine.length, L = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = base[i] === mine[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = []; let i = 0, j = 0, cur = null;
  while (i < n || j < m) {
    if (i < n && j < m && base[i] === mine[j]) { if (cur) { out.push(cur); cur = null; } i++; j++; continue; }
    if (!cur) cur = [i, i, []];
    if (j < m && (i >= n || L[i][j + 1] >= L[i + 1][j])) cur[2].push(mine[j++]); else { i++; cur[1] = i; }
  }
  if (cur) out.push(cur);
  return out;
}

const TOK = /\w+|[ \t]+|\n|./g; // mots, blancs, ponctuation (une apostrophe est un jeton : deux exports ajoutés dans la même chaîne passent)
const eq = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

// Fusion de deux suites (lignes ou jetons) contre leur base ; join = séparateur à la reconstruction.
export function merge3(base, ours, theirs, deep = true) {
  const A = chunks(base, ours), B = chunks(base, theirs), out = []; let pos = 0, conflicts = 0, ia = 0, ib = 0;
  const take = (to) => { while (pos < to) out.push(base[pos++]); };
  while (ia < A.length || ib < B.length) {
    const a = A[ia], b = B[ib];
    const over = a && b && (a[0] < b[1] || (a[0] === b[0])) && (b[0] < a[1] || a[0] === b[0]);
    if (!over) { const c = !b || (a && a[0] <= b[0]) ? A[ia++] : B[ib++]; take(c[0]); out.push(...c[2]); pos = c[1]; continue; }
    // recouvrement : étendre aux morceaux qui chevauchent encore
    let s = Math.min(a[0], b[0]), e = Math.max(a[1], b[1]); const ga = [a], gb = [b]; ia++; ib++;
    for (let grow = true; grow;) {
      grow = false;
      while (ia < A.length && A[ia][0] < e) { ga.push(A[ia]); e = Math.max(e, A[ia++][1]); grow = true; }
      while (ib < B.length && B[ib][0] < e) { gb.push(B[ib]); e = Math.max(e, B[ib++][1]); grow = true; }
    }
    const side = (g) => { const r = []; let p = s; for (const c of g) { r.push(...base.slice(p, c[0]), ...c[2]); p = c[1]; } r.push(...base.slice(p, e)); return r; };
    const so = side(ga), st = side(gb), sb = base.slice(s, e); take(s); pos = e;
    if (eq(so, st)) out.push(...so);
    else if (sb.length === 0) out.push(...so, ...st); // deux ajouts au même endroit : nous puis eux
    else if (deep && so.length === sb.length && st.length === sb.length) { // mêmes lignes retouchées des deux côtés : mot à mot
      for (let k = 0; k < sb.length; k++) {
        if (so[k] === st[k]) { out.push(so[k]); continue; }
        const r = merge3(sb[k].match(TOK) || [], so[k].match(TOK) || [], st[k].match(TOK) || [], false);
        if (r.conflicts) { conflicts++; out.push('<<<<<<< nous', so[k], '=======', st[k], '>>>>>>> eux'); } else out.push(r.items.join(''));
      }
    } else {
      const tk = (a) => a.join('\n').match(TOK) || [], r = deep ? merge3(tk(sb), tk(so), tk(st), false) : { conflicts: 1 }; // zone entière mot à mot
      if (!r.conflicts) out.push(...r.items.join('').split('\n'));
      else { conflicts++; out.push('<<<<<<< nous', ...so, '||||||| base', ...sb, '=======', ...st, '>>>>>>> eux'); }
    }
  }
  take(base.length);
  return { items: out, conflicts };
}

// Fusion de trois textes par lignes (fin de ligne conservée).
export function mergeText(base, ours, theirs) {
  const sp = (t) => t.split('\n'), r = merge3(sp(base), sp(ours), sp(theirs));
  return { text: r.items.join('\n'), conflicts: r.conflicts };
}
