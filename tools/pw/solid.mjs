#!/usr/bin/env node
// tools/pw/solid.mjs — Ce qui bloque le pas contre ce qui est dessiné, case par case, dans une vraie partie (Chromium). Les triangles
// pleins de la scène (sans les êtres, le sol, l'eau, les feuillages découpés, les herbes et buissons que l'on traverse) sont couchés sur une grille de 10 cm : « couvert » (du
// plein à n'importe quelle hauteur : un toit compte) et « tranche » (du plein entre 0,3 et 1,8 m du sol : ce qui arrête un corps).
// Chaque case de 2 m de la fenêtre est alors jugée contre la simulation (s.blocked, décor seul) :
//   A  fermée, rien de dessiné       la case bloque et moins de 15 % de sa surface porte un modèle : mur invisible
//   B  fermée, on y tiendrait        la case bloque, un corps tiendrait à l'aise (0,4 m de rayon) à 0,7 m du centre et moins de 60 % est couvert
//   C  ouverte, pleine               on y passe alors qu'aucun corps n'y tient debout à 0,7 m du centre
//   c  ouverte, centre pris          le corps posé au centre de la case est dans du plein (il tient à côté : le rendu doit l'écarter)
//   D  bord de pièce sans mur        une case de bâtiment donne sur la rue et moins de 40 % de ce bord porte un mur à 0,5 m près
// Par sorte, la clé du modèle le plus présent dans la case (ou « rien »). L'eau ne compte pas ; une case de bâtiment n'est jugée que sur D.
//   node tools/pw/solid.mjs                               Brumeval (graine 7), rayon 16 cases
//   node tools/pw/solid.mjs --at 40,52 --at -52,14 --r 14 --list 6 [--map]     plusieurs lieux ; --map : plan (# fermée pleine, A B C c D, o bâtiment, ~ eau, . libre)
//   node tools/pw/solid.mjs --root /tmp/base --json avant.json                  avant/après contre un arbre de main
import fs from 'fs';
import { openGame, tp, sleep } from './lib.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; }, all = (k) => argv.flatMap((a, i) => (a === k ? [argv[i + 1]] : []));
const seed = +opt('--seed', 7), wait = +opt('--wait', 25), nList = +opt('--list', 4), RAD = +opt('--r', 16), MAP = argv.includes('--map');
const places = all('--at').map((q) => q.split(',').map(Number)); if (!places.length) places.push([40, 52]);
const g = await openGame({ seed, root: opt('--root') || undefined }), out = [], KINDS = ['A', 'B', 'C', 'c', 'D'], tot = { A: 0, B: 0, C: 0, c: 0, D: 0, cells: 0, shut: 0 };
try {
  for (const [px, py] of places) {
    await tp(g.page, px, py); await sleep(wait * 1000);
    const r = await g.page.evaluate(async ({ px, py, RAD, nList, MAP }) => {
      const T = await import('./vendor/three.module.min.js'), L = await import('./src/loco.js'), In = await import('./src/interiors.js');
      const app = window.__app, ctx = app.ctx, s = app.state, hm = ctx.hmap, c = 0.1, W = (RAD * 2 + 1) * 20, x0 = (px - RAD) * 2 - 1, z0 = (py - RAD) * 2 - 1;
      const cover = new Uint8Array(W * W), slice = new Uint8Array(W * W), who = new Int16Array(W * W).fill(-1), gnd = new Float32Array(W * W).fill(NaN), names = [], ents = new Set(ctx.entityMeshes ? ctx.entityMeshes.values() : []);
      const box = new T.Box3(new T.Vector3(x0, -50, z0), new T.Vector3(x0 + W * c, 400, z0 + W * c)), sph = new T.Sphere(), M = new T.Matrix4(), A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3();
      const ground = (i, j) => { const k = j * W + i; if (Number.isNaN(gnd[k])) gnd[k] = L.groundSmooth(hm, x0 + (i + 0.5) * c, z0 + (j + 0.5) * c); return gnd[k]; };
      const AM = await import('./src/asset_manifest.js'), byGeo = new Map(); // géométrie -> clé du modèle chargé (les lots instanciés ne portent pas de nom)
      for (const k of Object.keys(AM.ASSET_MANIFEST)) if (AM.getAssetSync.ready(k)) AM.getAssetSync(k).traverse((o) => { if (o.geometry && !byGeo.has(o.geometry.uuid)) byGeo.set(o.geometry.uuid, k); });
      const byObj = new Map(); for (const L of ctx.flora || []) for (const m of [L.im, L.im2]) if (m) byObj.set(m, L.key || 'flore'); // calques de flore : géométrie cuite, sans nom
      const lab = (o) => { const gk = byObj.get(o) || (o.geometry && byGeo.get(o.geometry.uuid)); if (gk) return gk; for (let q = o; q; q = q.parent) { const k = q.userData && q.userData.key; if (k) return String(k).replace(/^batch_/, ''); if (q.name) return q.name; } const m = Array.isArray(o.material) ? o.material[0] : o.material; return (m && m.name) || (o.geometry && o.geometry.type) || o.type; };
      const full = (m) => { m = Array.isArray(m) ? m[0] : m; return !!m && m.visible !== false && !(m.alphaTest > 0) && !(m.transparent && m.opacity < 0.9) && !m.isLineBasicMaterial && !m.isPointsMaterial && !m.isSpriteMaterial; };
      const put = (g, Mw, id) => { // triangles -> points serrés (7 cm) -> grilles
        const pos = g.attributes.position, idx = g.index, n = idx ? idx.count : pos.count;
        for (let i = 0; i + 2 < n; i += 3) {
          A.fromBufferAttribute(pos, idx ? idx.getX(i) : i).applyMatrix4(Mw); B.fromBufferAttribute(pos, idx ? idx.getX(i + 1) : i + 1).applyMatrix4(Mw); C.fromBufferAttribute(pos, idx ? idx.getX(i + 2) : i + 2).applyMatrix4(Mw);
          if (Math.max(A.x, B.x, C.x) < box.min.x || Math.min(A.x, B.x, C.x) > box.max.x || Math.max(A.z, B.z, C.z) < box.min.z || Math.min(A.z, B.z, C.z) > box.max.z) continue;
          const m = Math.max(1, Math.ceil(Math.max(A.distanceTo(B), A.distanceTo(C), B.distanceTo(C)) / 0.07));
          for (let u = 0; u <= m; u++) for (let v = 0; v <= m - u; v++) {
            const a = u / m, b = v / m, x = A.x + (B.x - A.x) * a + (C.x - A.x) * b, y = A.y + (B.y - A.y) * a + (C.y - A.y) * b, z = A.z + (B.z - A.z) * a + (C.z - A.z) * b;
            const gi = Math.floor((x - x0) / c), gj = Math.floor((z - z0) / c); if (gi < 0 || gj < 0 || gi >= W || gj >= W) continue;
            const k = gj * W + gi, h = y - ground(gi, gj); if (h < 0.12) continue; cover[k] = 1; if (who[k] < 0) who[k] = id; if (h >= 0.3 && h <= 1.8) { slice[k] = 1; who[k] = id; }
          }
        }
      };
      const walk = (o) => {
        if (!o.visible || ents.has(o) || o === ctx.terrain || o === ctx.water || o === ctx.contact || (o.userData && o.userData.noGrip) || /Light|Camera|vfx|Fire|Flame|Smoke/.test(o.type + o.name)) return; // noGrip : herbes, fleurs, buissons, que l'on traverse
        if (o.isMesh && !o.isSkinnedMesh && o.geometry && o.geometry.attributes.position && full(o.material)) {
          const ge = o.geometry; if (!ge.boundingSphere) ge.computeBoundingSphere(); let id = names.indexOf(lab(o)); if (id < 0) id = names.push(lab(o)) - 1;
          if (o.isInstancedMesh) { for (let k = 0; k < o.count; k++) { o.getMatrixAt(k, M); M.premultiply(o.matrixWorld); if (box.intersectsSphere(sph.copy(ge.boundingSphere).applyMatrix4(M))) put(ge, M, id); } }
          else if (box.intersectsSphere(sph.copy(ge.boundingSphere).applyMatrix4(o.matrixWorld))) put(ge, o.matrixWorld, id);
        }
        for (const ch of o.children) walk(ch);
      };
      ctx.scene.updateMatrixWorld(true); walk(ctx.scene);
      const free = (wx, wz, R = 0.3) => { const i0 = Math.floor((wx - R - x0) / c), i1 = Math.floor((wx + R - x0) / c), j0 = Math.floor((wz - R - z0) / c), j1 = Math.floor((wz + R - z0) / c);
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { if (i < 0 || j < 0 || i >= W || j >= W) continue; const dx = x0 + (i + 0.5) * c - wx, dz = z0 + (j + 0.5) * c - wz; if (dx * dx + dz * dz <= R * R && slice[j * W + i]) return false; } return true; };
      const kinds = { A: new Map(), B: new Map(), C: new Map(), c: new Map(), D: new Map() }, rows = [], at = (wx, wz) => { const i = Math.floor((wx - x0) / c), j = Math.floor((wz - z0) / c); return i >= 0 && j >= 0 && i < W && j < W && slice[j * W + i]; }, note = (K, k, ex) => { const e = K.get(k) || K.set(k, { n: 0, ex: [] }).get(k); e.n++; if (e.ex.length < nList) e.ex.push(ex); };
      let cells = 0, shut = 0;
      for (let y = py - RAD + 1; y < py + RAD; y++) { let row = '';
        for (let x = px - RAD + 1; x < px + RAD; x++) {
          const v = s.cellAt(x, y), room = In.roomAt(x, y); if ((v & 15) === 4 && !room) { row += '~'; continue; }
          if (room) { let bad = 0; // un bord qui donne sur la rue : le mur dessiné le suit-il ?
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { if (In.roomAt(x + dx, y + dy)) continue; let n = 0;
              for (let t = 0; t < 20; t++) { let any = 0; for (let d = 0; d < 5 && !any; d++) any = at(x * 2 + dx * (0.95 - d * 0.1) + (dx ? 0 : (t - 9.5) * 0.1), y * 2 + dy * (0.95 - d * 0.1) + (dy ? 0 : (t - 9.5) * 0.1)); if (any) n++; }
              if (n < 8) bad++; }
            if (bad) note(kinds.D, String(room.type || room.kind || 'pièce'), `${x},${y}`); row += bad ? 'D' : 'o'; continue; }
          const i0 = Math.round((x * 2 - 1 - x0) / c), j0 = Math.round((y * 2 - 1 - z0) / c), cnt = new Map(); let cov = 0;
          for (let j = j0; j < j0 + 20; j++) for (let i = i0; i < i0 + 20; i++) { const k = j * W + i; if (cover[k]) { cov++; cnt.set(who[k], (cnt.get(who[k]) || 0) + 1); } }
          const mid = free(x * 2, y * 2), near = (R) => { let ok = free(x * 2, y * 2, R); for (let rr = 0.14; !ok && rr <= 0.71; rr += 0.14) for (let a = 0; a < 12 && !ok; a++) ok = free(x * 2 + rr * Math.cos(a * 0.5236), y * 2 + rr * Math.sin(a * 0.5236), R); return ok; }, stand = near(0.3);
          const blk = !!s.blocked(x, y), best = [...cnt].sort((a, b) => b[1] - a[1])[0], key = best && best[0] >= 0 ? names[best[0]] : 'rien', f = cov / 400; cells++; if (blk) shut++;
          let t = blk ? '#' : '.';
          if (blk && f < 0.15) t = 'A'; else if (blk && f < 0.6 && near(0.4)) t = 'B'; else if (!blk && !stand) t = 'C'; else if (!blk && !mid) t = 'c';
          if (kinds[t]) note(kinds[t], key, `${x},${y} (${Math.round(f * 100)} %)`); row += t;
        }
        rows.push(row); }
      const list = (K) => [...K].map(([k, e]) => ({ k, ...e })).sort((a, b) => b.n - a.n);
      return { cells, shut, A: list(kinds.A), B: list(kinds.B), C: list(kinds.C), c: list(kinds.c), D: list(kinds.D), map: MAP ? rows : null, models: names.length };
    }, { px, py, RAD, nList, MAP });
    const n = (K) => r[K].reduce((a, e) => a + e.n, 0); out.push({ at: [px, py], ...r }); for (const K of KINDS) tot[K] += n(K); tot.cells += r.cells; tot.shut += r.shut;
    console.log(`${px},${py} (rayon ${RAD}) : ${r.cells} cases, ${r.shut} fermées, ${r.models} sortes de modèles ; A fermée sans rien ${n('A')} · B fermée où l'on tiendrait ${n('B')} · C ouverte pleine ${n('C')} · c centre pris ${n('c')} · D bord de pièce sans mur ${n('D')}`);
    for (const K of KINDS) for (const e of r[K].slice(0, 14)) console.log(`   ${K} ${e.k.padEnd(26)} ${String(e.n).padStart(4)}  ex. ${e.ex.join(' ; ')}`);
    if (r.map) console.log(r.map.join('\n'));
  }
} finally { if (g.errors.length) console.log('erreurs de la page :\n  ' + [...new Set(g.errors)].slice(0, 8).join('\n  ')); await g.close(); }
console.log(`total : ${tot.cells} cases, ${tot.shut} fermées ; A ${tot.A} · B ${tot.B} · C ${tot.C} · c ${tot.c} · D ${tot.D}`);
if (opt('--json')) fs.writeFileSync(opt('--json'), JSON.stringify({ seed, tot, out }));
