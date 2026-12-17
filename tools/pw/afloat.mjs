#!/usr/bin/env node
// tools/pw/afloat.mjs — Objets en l'air ou enterrés, dans une vraie partie (Chromium) : chaque chose posée dans la scène est comparée
// au relief (relief.heightAt, la surface où l'on marche ; niveau de l'eau sur l'eau).
//   node tools/pw/afloat.mjs                       tous les bourgs de la graine 7, en arrivant de 30 cases (objets créés de loin)
//   node tools/pw/afloat.mjs --at 144,96 --at 40,52 --approach 0     ces lieux, téléporté directement
//   node tools/pw/afloat.mjs --sites --tol 0.25 --json out.json --root /tmp/base   lieux aussi, seuil 0,25 m (0,4 par défaut), avant/après contre main
// Lit : pièces des bourgs (une à une, instances comprises), bornes de relais, charrettes, ruines, port, tas au sol, morts, maisons,
// enseignes… ; à part, les êtres debout (ni assis, ni montés, ni grimpés, ni en vol). Code de sortie 1 si un objet dépasse le seuil.
// SKIP : ce qui est en l'air exprès (lumières, flammes, fumées, oiseaux, particules, ciel). Une nouvelle sorte d'objet tenue en hauteur
// exprès s'y ajoute avec sa raison. Lieux : node tools/map.mjs find --seed N.
import fs from 'fs';
import { openGame, tp, sleep } from './lib.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const all = (k) => argv.flatMap((a, i) => (a === k ? [argv[i + 1]] : []));
const seed = +opt('--seed', 7), tol = +opt('--tol', 0.4), deep = +opt('--deep', 1e9), approach = +opt('--approach', 30), wait = +opt('--wait', 20), radius = +opt('--radius', 40);
const SKIP = String.raw`Light|Camera|FireSmoke|FireFlames|small_life|Points|Line|Sprite|Sky|Rain|Snow|Cloud|Fog|vfx|Flame|Smoke|Bird|Moth|Bee|Harness|portcullis|^fence/`; // en l'air exprès (harnais : sur le cheval ; herse : levée ; lisses des clôtures, poteaux vus par tools/fences.mjs)

const g = await openGame({ seed, root: opt('--root') || undefined });
const places = all('--at').map((s) => s.split(',').map(Number)).map(([x, y]) => ({ name: x + ',' + y, x, y }));
if (!places.length) {
  const list = await g.page.evaluate(async (sites) => {
    const S = await import('./src/settlement.js'), T = await import('./src/settle_sites.js');
    return [...S.SETTLEMENTS, ...(sites ? T.SITES : [])].map((t) => ({ name: t.name, x: t.x, y: t.y }));
  }, argv.includes('--sites'));
  places.push(...list);
}
const t0 = Date.now(), report = [];
let bad = 0;
try {
  for (const P of places) {
    if (approach) { await tp(g.page, P.x + approach, P.y); await sleep(wait * 500); } // de loin : bornes, charrettes, ruines naissent hors de la vue
    await tp(g.page, P.x, P.y); await sleep(wait * 1000);
    const r = await g.page.evaluate(async ({ tol, deep, radius, SKIP }) => {
      const R = await import('./src/relief.js'), app = window.__app, ctx = app.ctx, s = app.state, grid = ctx.grid, skip = new RegExp(SKIP), DEEP = /^found$/; // soubassements (gfx_found) : sous terre exprès
      const me = ctx.entityMeshes.get(s.playerIdx + 1), hx = me.position.x / 2, hz = me.position.z / 2, ents = new Set(ctx.entityMeshes.values()), o = {};
      const T = (await import('./vendor/three.module.min.js')), M4 = new T.Matrix4(), M5 = new T.Matrix4(), B3 = new T.Box3(), U = new T.Box3();
      const surf = (gx, gz) => R.heightAt(grid, gx, gz); // là où l'on marche : sol, tablier d'un pont, niveau de l'eau
      const out = new Map(), lab = (q) => {
        if (q.name && q.name !== 'Scene') return q.name; const u = q.userData, f = (ctx.flora || []).find((l) => l.im === q); if (f) return 'flore ' + f.key; if (u.key) return String(u.key); if (u.asset) return String(u.asset);
        let n = ''; q.traverse((c) => { if (!n && c !== q && c.name) n = c.name; }); if (n) return n + '…';
        const m = Array.isArray(q.material) ? q.material[0] : q.material, up = q.parent && q.parent !== ctx.scene ? lab(q.parent) + '/' : '';
        return up + ((m && m.name) || q.type + (q.isInstancedMesh ? '#' + (q.geometry.attributes.position || {}).count + 'v' : ''));
      };
      const note = (L, b, oy) => { // b : boîte monde de l'objet entier ; son dessous (oy : son origine) comparé au sol sous son centre
        if (b.isEmpty()) return; const cx = (b.min.x + b.max.x) / 4, cz = (b.min.z + b.max.z) / 4, d = Math.max(Math.abs(cx - hx), Math.abs(cz - hz)); if (d > radius) return;
        const y = surf(cx, cz), up = (oy ?? b.min.y) - y, e = out.get(L) || out.set(L, { n: 0, up: 0, down: 0, worst: 0, at: null, d: 0 }).get(L); e.n++;
        R.reliefCell(grid, Math.round(cx), Math.round(cz), o); const wet = o.water === o.water; // pieux, quais, barques : sous le tablier ou dans l'eau, c'est voulu
        const gap = up > tol ? up : !wet && !DEEP.test(L) && (b.max.y < y - 0.05 || up < -deep) ? up : 0; if (up > tol) e.up++; else if (gap) e.down++; // enterré : tout entier sous le sol (--deep : ou plus bas que ça)
        if (gap && Math.abs(gap) > Math.abs(e.worst)) { e.worst = +gap.toFixed(2); e.at = [Math.round(cx), Math.round(cz)]; e.d = Math.round(d); }
      };
      const inst = (im, i, into) => { if (!im.geometry.boundingBox) im.geometry.computeBoundingBox(); im.getMatrixAt(i, M4); M5.multiplyMatrices(im.matrixWorld, M4); return into.union(U.copy(im.geometry.boundingBox).applyMatrix4(M5)); };
      const walk = (q) => {
        if (!q.visible || ents.has(q) || skip.test(q.type) || skip.test(lab(q))) return;
        q.updateMatrixWorld(true);
        if (q.isInstancedMesh) { const hi = (q.geometry.boundingBox || (q.geometry.computeBoundingBox(), q.geometry.boundingBox)).min.y > tol; for (let i = 0; i < Math.min(q.count, 4000); i++) { inst(q, i, B3.makeEmpty()); note(lab(q), B3, hi ? M5.elements[13] : undefined); } return; } // forme dessinée au-dessus de son origine (houppier) : l'origine compte
        const kids = q.children, batch = kids.length && kids.every((c) => c.isInstancedMesh && c.count === kids[0].count && c.position.lengthSq() < 1e-8); // gfx_town.batch : un modèle = une instance de chaque sous-maillage
        if (batch && !q.isMesh) { for (let i = 0; i < kids[0].count; i++) { B3.makeEmpty(); for (const c of kids) if (c.visible) inst(c, i, B3); note(lab(q), B3); } return; }
        if (!q.isMesh && q.position.lengthSq() < 1e-8 && kids.length) { for (const c of kids) walk(c); return; } // conteneur à l'origine (bourg) : ses pièces une à une
        note(lab(q), B3.setFromObject(q));
      };
      for (const c of ctx.scene.children) walk(c);
      const B = { n: 0, up: 0, down: 0, worst: 0, at: null, d: 0 }; // êtres debout, posés par loco (pieds sur le sol lissé)
      for (const m of ents) {
        const u = m.userData; if (!m.visible || !u.parts || u.lift || u.seat || u.ride || u.mount || u.climb || u.fly || u.held || u.off || (u.mv && (u.mv.lift || u.mv.bl))) continue;
        const gx = m.position.x / 2, gz = m.position.z / 2, d = Math.max(Math.abs(gx - hx), Math.abs(gz - hz)); if (d > radius) continue;
        const gap = m.position.y - R.heightAt(grid, gx, gz); B.n++; if (gap > tol) B.up++; if (gap < -deep) B.down++;
        if ((gap > tol || gap < -deep) && Math.abs(gap) > Math.abs(B.worst)) { B.worst = +gap.toFixed(2); B.at = [Math.round(gx), Math.round(gz)]; B.d = Math.round(d); }
      }
      out.set('(êtres debout)', B);
      return [...out].filter(([, e]) => e.up || e.down).map(([k, e]) => ({ k, ...e })).concat([{ k: '(lu)', n: [...out.values()].reduce((a, e) => a + e.n, 0) }]);
    }, { tol, deep, radius, SKIP });
    const seen = r.pop(), off = r.filter((e) => e.k !== '(êtres debout)' || e.up + e.down);
    bad += off.reduce((a, e) => a + e.up + e.down, 0);
    console.log(`${P.name} (${P.x},${P.y}) : ${seen.n} objets lus, ${off.length ? off.length + ' sortes hors du sol' : 'tout est au sol'}`);
    for (const e of off) console.log(`   ${e.k.padEnd(28)} ${String(e.up).padStart(3)} en l'air, ${String(e.down).padStart(3)} enterrés sur ${e.n} ; pire ${e.worst} m en ${e.at} (à ${e.d} cases)`);
    report.push({ place: P, seen: seen.n, off });
  }
} finally {
  if (g.errors.length) console.log('erreurs de la page :\n  ' + g.errors.join('\n  '));
  await g.close();
}
if (opt('--json')) fs.writeFileSync(opt('--json'), JSON.stringify(report, null, 1));
console.log(`${bad ? bad + ' objets hors du sol (en l\'air au-delà de ' + tol + ' m' + (deep < 1e8 ? ', enfoncés au-delà de ' + deep + ' m' : '') + ')' : 'aucun objet hors du sol'} — ${places.length} lieux en ${((Date.now() - t0) / 1000).toFixed(0)} s`);
process.exit(bad || g.errors.length ? 1 : 0);
