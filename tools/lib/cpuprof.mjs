// tools/lib/cpuprof.mjs — Lire un profil CPU de V8 (Profiler.stop ou --cpu-prof) : qui a pris le temps dans une fenêtre donnée.
//   const P = readProfile(json) ; P.sum(t0, t1, bilan) : échantillons de [t0, t1[ (µs du profil) ; bilan = tally(), tally().top('cum', 12) ; peaks() : les à-coups
const IDLE = /^\((root|idle)\)/;
export function readProfile(P) {
  const byId = new Map(P.nodes.map((n) => [n.id, n])), par = new Map(), names = new Map();
  for (const n of P.nodes) for (const c of n.children || []) par.set(c, n.id);
  const file = (n) => n.callFrame.url.split('?')[0].split('/').pop();
  for (const n of P.nodes) names.set(n.id, (n.callFrame.functionName || '(anonyme)') + (file(n) ? ' ' + file(n) + ':' + (n.callFrame.lineNumber + 1) : ''));
  const T = new Float64Array(P.samples.length); let t = P.startTime; P.timeDeltas.forEach((d, i) => { t += d; T[i] = t; });
  const stack = new Map(); // nœud -> noms uniques, du plus profond à la racine
  const up = (id) => { let a = stack.get(id); if (!a) { a = []; for (let x = id; x !== undefined; x = par.get(x)) { const k = names.get(x); if (!a.includes(k)) a.push(k); } stack.set(id, a); } return a; };
  const lo = (x) => { let a = 0, b = T.length; while (a < b) { const m = (a + b) >> 1; if (T[m] < x) a = m + 1; else b = m; } return a; };
  const align = (fr, off) => { // horloge de la page et du profil : à 1 ms près par __sync, puis calé pour que « frame main.js » tombe dans les images
    const inF = new Uint8Array(T.length); P.samples.forEach((id, i) => { inF[i] = up(id).some((k) => k.startsWith('frame main.js')) ? 1 : 0; });
    let best = -1, at = off; for (let d = -4000; d <= 4000; d += 100) { let h = 0, j = lo(fr[0][0] * 1000 + off + d); for (const f of fr) { const a = f[0] * 1000 + off + d, b = f[1] * 1000 + off + d; while (j < T.length && T[j] < a) j++; while (j < T.length && T[j] < b) h += inF[j++]; } if (h > best) { best = h; at = off + d; } }
    return at;
  };
  return { T, align, first: (fn) => { const i = P.samples.findIndex((id) => up(id).some((k) => k.startsWith(fn))); return i < 0 ? 0 : T[i]; },
    sum(t0, t1, out = tally()) { // un échantillon vaut jusqu'au suivant
      for (let i = lo(t0); i < T.length && T[i] < t1; i++) {
        const id = P.samples[i], d = Math.min(t1, i + 1 < T.length ? T[i + 1] : T[i]) - T[i], a = up(id); if (IDLE.test(a[0])) continue;
        out.tot += d; out.self.set(a[0], (out.self.get(a[0]) || 0) + d); for (const k of a) out.cum.set(k, (out.cum.get(k) || 0) + d);
      }
      return out;
    } };
}
export function tally() {
  const o = { tot: 0, self: new Map(), cum: new Map() };
  o.top = (which, n, skip = /^\((root|idle)\)/) => [...o[which]].filter(([k]) => !skip.test(k)).sort((a, b) => b[1] - a[1]).slice(0, n);
  return o;
}
// Les à-coups : par fonction du jeu, sa pire fenêtre (µs), le nombre de fenêtres où elle passe `over` µs, son total.
export function peaks(over = 3000) {
  const M = new Map();
  return { add(T) { for (const [k, v] of T.cum) if (/\.js:/.test(k) && !/three\.module/.test(k)) { const o = M.get(k) || [0, 0, 0]; o[0] = Math.max(o[0], v); o[2] += v; if (v >= over) o[1]++; M.set(k, o); } },
    show(n, skip = /^(frame|simStep) main/) { for (const [k, o] of [...M].filter(([k]) => !skip.test(k)).sort((a, b) => b[1][0] - a[1][0]).slice(0, n)) console.log((o[0] / 1000).toFixed(1).padStart(8) + String(o[1]).padStart(5) + (o[2] / 1000).toFixed(1).padStart(9) + '  ' + k); } };
}
