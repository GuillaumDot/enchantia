#!/usr/bin/env node
// compare_glb.mjs — Prouve que des .glb refaits sont les mêmes que les anciens, _SURF mis à part. Aucune dépendance.
//   node tools/compare_glb.mjs <dossier avant> <dossier après> [expression sur la clé] [--quiet]
// Comparé, primitive par primitive et TRIANGLE PAR TRIANGLE (index dépliés : la soudure peut changer, pas le dessin) : positions,
// normales, couleurs, UV ; et aussi nœuds (nom, position, rotation, échelle), maillages, matières, textures, images.
// Contrôle de _SURF : VEC4 UNSIGNED_SHORT non normalisé, x entier de 0 à 18, même x sur les trois sommets d'un triangle, u et v
// présents si x vaut 1 à 16, aucun triangle étiré (densité de texture entre 0,5 et 2 fois la normale, en m d'image par m de modèle).
// Sortie : une ligne par écart, puis les totaux. Code 1 si une différence autre que _SURF existe, ou si _SURF est mal formé.
import fs from 'fs'; import path from 'path';
const A = process.argv.slice(2), quiet = A.includes('--quiet'), P = A.filter((a) => !a.startsWith('--')), [da, db] = P, re = new RegExp(P[2] || '.');
if (!da || !db) { console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 9).join('\n')); process.exit(2); }
const CT = { 5120: [Int8Array, 1], 5121: [Uint8Array, 1], 5122: [Int16Array, 2], 5123: [Uint16Array, 2], 5125: [Uint32Array, 4], 5126: [Float32Array, 4] }, NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
function glb(f) { const b = fs.readFileSync(f), n = b.readUInt32LE(12), J = JSON.parse(b.subarray(20, 20 + n).toString('utf8')), bin = b.subarray(20 + n + 8);
  const acc = (i) => { const a = J.accessors[i], v = J.bufferViews[a.bufferView], [T, s] = CT[a.componentType], c = NC[a.type], st = v.byteStride || c * s, o = (v.byteOffset || 0) + (a.byteOffset || 0), out = new Float64Array(a.count * c);
    for (let k = 0; k < a.count; k++) for (let j = 0; j < c; j++) { const p = o + k * st + j * s; out[k * c + j] = T === Float32Array ? bin.readFloatLE(p) : T === Uint16Array ? bin.readUInt16LE(p) : T === Uint32Array ? bin.readUInt32LE(p) : T === Uint8Array ? bin[p] : T === Int16Array ? bin.readInt16LE(p) : bin.readInt8(p); } return { d: out, c, n: a.count, a }; };
  return { J, acc, size: b.length }; }
const flat = (g, pr, name) => { const v = pr.attributes[name]; if (v === undefined) return null; const A = g.acc(v), I = pr.indices === undefined ? Float64Array.from({ length: A.n }, (_, i) => i) : g.acc(pr.indices).d, o = new Float64Array(I.length * A.c); for (let i = 0; i < I.length; i++) for (let j = 0; j < A.c; j++) o[i * A.c + j] = A.d[I[i] * A.c + j]; return { d: o, c: A.c, n: I.length, a: A.a }; };
const files = fs.readdirSync(da).filter((f) => f.endsWith('.glb') && re.test(f.slice(0, -4)) && fs.existsSync(path.join(db, f)));
const tot = { n: 0, same: 0, byte: 0, ka: 0, kb: 0, va: 0, vb: 0, tri: 0, tex: 0, stretch: 0 }, cells = {}, badS = []; let bad = 0;
for (const f of files) {
  const x = glb(path.join(da, f)), y = glb(path.join(db, f)), err = []; tot.n++; tot.ka += x.size; tot.kb += y.size;
  for (const k of ['nodes', 'materials', 'textures', 'images', 'samplers', 'scenes', 'extensionsUsed']) if (JSON.stringify(x.J[k]) !== JSON.stringify(y.J[k])) { const i = (x.J[k] || []).findIndex((v, i) => JSON.stringify(v) !== JSON.stringify((y.J[k] || [])[i])); err.push(`${k}${i >= 0 ? '[' + i + '] ' + JSON.stringify(x.J[k][i]).slice(0, 110) + ' -> ' + JSON.stringify((y.J[k] || [])[i] || null).slice(0, 110) : ' (nombre)'}`); }
  if ((x.J.meshes || []).length !== (y.J.meshes || []).length) err.push('nombre de maillages');
  else (x.J.meshes || []).forEach((m, i) => { const w = y.J.meshes[i]; if (m.name !== w.name || m.primitives.length !== w.primitives.length) return err.push(`maillage ${i} : ${m.name} -> ${w.name}, ${m.primitives.length} -> ${w.primitives.length} primitives`);
    m.primitives.forEach((p, j) => { const q = w.primitives[j]; if (p.material !== q.material) err.push(`${m.name}/${j} : matière`);
      for (const at of new Set([...Object.keys(p.attributes), ...Object.keys(q.attributes)])) { if (at === '_SURF') continue; const a = flat(x, p, at), b = flat(y, q, at);
        if (!a || !b) { err.push(`${m.name}/${j} : ${at} ${a ? 'disparu' : 'ajouté'}`); continue; } if (a.n !== b.n) { err.push(`${m.name}/${j} : ${at} ${a.n / 3} -> ${b.n / 3} triangles`); continue; }
        let k = 0, mx = 0; for (let i = 0; i < a.d.length; i++) { const e = Math.abs(a.d[i] - b.d[i]); if (e > 0 || Number.isNaN(b.d[i])) { k++; mx = Math.max(mx, e); } } if (k) err.push(`${m.name}/${j} : ${at} ${k} valeurs changées (écart ${mx.toPrecision(3)})`); }
      const pa = x.J.accessors[p.attributes.POSITION], pb = y.J.accessors[q.attributes.POSITION]; tot.va += pa.count; tot.vb += pb.count; tot.tri += (q.indices === undefined ? pb.count : y.J.accessors[q.indices].count) / 3;
      const s = flat(y, q, '_SURF'); if (!s) return; if (s.c !== 4 || s.a.componentType !== 5123 || s.a.normalized) badS.push(`${f} : _SURF doit être VEC4 UNSIGNED_SHORT non normalisé`);
      const P0 = flat(y, q, 'POSITION').d; for (let t = 0; t < s.n; t += 3) { const c = [0, 1, 2].map((k) => s.d[(t + k) * 4]); if (c[0] !== c[1] || c[1] !== c[2]) { badS.push(`${f} ${m.name}/${j} triangle ${t / 3} : cases ${c.join('/')}`); continue; } if (c[0] > 18) badS.push(`${f} : case ${c[0]}`);
        const e = [1, 2].map((k) => [0, 1, 2].map((d) => P0[(t + k) * 3 + d] - P0[t * 3 + d])), ar = Math.hypot(e[0][1] * e[1][2] - e[0][2] * e[1][1], e[0][2] * e[1][0] - e[0][0] * e[1][2], e[0][0] * e[1][1] - e[0][1] * e[1][0]) / 2; cells[c[0]] = (cells[c[0]] || 0) + ar;
        if (c[0] < 1 || c[0] > 16) continue; tot.tex++; const uv = [1, 2].map((k) => [1, 2].map((d) => (s.d[(t + k) * 4 + d] - s.d[t * 4 + d]) / 512)), au = Math.abs(uv[0][0] * uv[1][1] - uv[0][1] * uv[1][0]) / 2; if (ar > 0.002 && (au / ar > 2.6 || au / ar < 0.4)) tot.stretch++; }
    }); });
  if (fs.readFileSync(path.join(da, f)).equals(fs.readFileSync(path.join(db, f)))) tot.byte++;
  if (err.length) { bad++; if (!quiet) console.log(`✗ ${f} : ${err.slice(0, 4).join(' ; ')}${err.length > 4 ? ` ; +${err.length - 4}` : ''}`); } else tot.same++;
}
const miss = fs.readdirSync(da).filter((f) => f.endsWith('.glb') && re.test(f.slice(0, -4)) && !fs.existsSync(path.join(db, f))).length, mo = (v) => (v / 1048576).toFixed(2) + ' Mo';
for (const b of badS.slice(0, 12)) console.log('✗ _SURF ' + b);
console.log(`${tot.n} modèles comparés (${miss} du dossier « avant » absents d'« après ») : ${tot.same} identiques hors _SURF (${tot.byte} à l'octet près), ${bad} différents, ${badS.length} défauts de _SURF`);
console.log(`poids ${mo(tot.ka)} -> ${mo(tot.kb)} (${((tot.kb / tot.ka - 1) * 100).toFixed(1)} %) ; sommets ${tot.va} -> ${tot.vb} ; ${tot.tri} triangles, ${tot.tex} texturés, ${tot.stretch} étirés (aire d'image hors de 0,4 à 2,6 fois l'aire)`);
const T = Object.values(cells).reduce((a, b) => a + b, 0); if (T) console.log('aire par code x : ' + Object.entries(cells).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}:${v.toFixed(0)}m2`).join(' '));
process.exit(bad || badS.length ? 1 : 0);
