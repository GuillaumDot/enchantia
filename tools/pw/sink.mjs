#!/usr/bin/env node
// tools/pw/sink.mjs — Ce qui rentre dans le sol, sommet par sommet, dans une vraie partie (Chromium) : êtres (humains, bêtes, vivants ou
// morts, modèles déformés par leur squelette) et objets de moins de 3 m (tas au sol, caisses, tonneaux, charrettes, outils posés…),
// comparés au relief sous chaque sommet (relief.heightAt : sol, tablier ; l'eau ne compte pas ; un objet contre un rocher non plus).
// Les bâtiments, la flore, les pieux et poteaux plantés exprès, les soubassements (afloat.mjs les lit à part) ne comptent pas.
//   node tools/pw/sink.mjs                            Brumeval, colline, Gué-du-Moulin (graine 7), seuil 5 cm
//   node tools/pw/sink.mjs --at 40,52 --at -52,14 --tol 0.03 --radius 20 --hour 11 --json out.json --root /tmp/base
//   --raw : sommets tels que les déforme le squelette, sans le plan du sol que le shader des habits ajoute (ground_guard.js)
// Sortie : par sorte (humain + geste, bête + espèce + geste, objet), combien sont enfoncés au-delà du seuil, le pire (m) et où.
import fs from 'fs';
import { openGame, tp, sleep, hour } from './lib.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const all = (k) => argv.flatMap((a, i) => (a === k ? [argv[i + 1]] : []));
const seed = +opt('--seed', 7), tol = +opt('--tol', 0.05), radius = +opt('--radius', 24), wait = +opt('--wait', 25);
const PLANTED = String.raw`Light|Camera|Smoke|Flame|Sky|Rain|Snow|Cloud|Fog|vfx|Bird|Moth|Bee|Points|Line|Sprite|flore|tree|bush|grass|reed|fence|post|pole|stake|pieu|poteau|found|sign|well|wall|stone_|rock|gate|portcullis|bridge|pier|quay|dock|Harness|small_life|terrain|Terrain|water|Water|ore_|notice|lantern|leaves`; // plantés ou enfoncés exprès : poteaux, avis, lanternes de route, filons, feuilles d'un tronc couché
const places = all('--at').map((s) => s.split(',').map(Number)).map(([x, y]) => ({ name: x + ',' + y, x, y }));
if (!places.length) places.push({ name: 'Brumeval', x: 40, y: 52 }, { name: 'colline', x: -52, y: 14 }, { name: 'Gué-du-Moulin', x: -3, y: 103 });

const g = await openGame({ seed, root: opt('--root') || undefined }), report = [];
try {
  for (const P of places) {
    await tp(g.page, P.x, P.y); await hour(g.page, +opt('--hour', 11), wait); await sleep(wait * 1000);
    const r = await g.page.evaluate(async ({ tol, radius, PLANTED, raw }) => {
      const R = await import('./src/relief.js'), T = await import('./vendor/three.module.min.js');
      const app = window.__app, ctx = app.ctx, s = app.state, grid = ctx.grid, skip = new RegExp(PLANTED, 'i'), me = ctx.entityMeshes.get(s.playerIdx + 1);
      const hx = me.position.x / 2, hz = me.position.z / 2, ents = new Set(ctx.entityMeshes.values()), o = {}, v = new T.Vector3(), M = new T.Matrix4(), B3 = new T.Box3();
      const ground = (x, z) => { R.reliefCell(grid, Math.round(x / 2), Math.round(z / 2), o); return o.water === o.water ? NaN : R.heightAt(grid, x / 2, z / 2); }; // le relief seul : un objet posé contre un rocher ou une souche n'est pas « dans le sol »
      const out = new Map(), put = (k, d, x, z, n, q, why) => { const e = out.get(k) || out.set(k, { n: 0, bad: 0, worst: 0, at: null }).get(k); e.n += n; if (d > tol) { e.bad++; if (d > e.worst) { e.worst = +d.toFixed(3); e.at = [Math.round(x / 2), Math.round(z / 2)]; if (why) e.why = why; e.blk = s.blocked(Math.round(x / 2), Math.round(z / 2)) ? 1 : 0; e.gy = +ground(x, z).toFixed(2); if (q) { q.getWorldPosition(v); e.y = +v.y.toFixed(2); e.g = +ground(v.x, v.z).toFixed(2); } } } };
      const deep = (q, inst) => { // enfoncement le plus profond des sommets d'un objet (inst : matrice d'instance)
        let w = -9, wx = 0, wz = 0, wn = ''; q.updateMatrixWorld(true);
        q.traverseVisible((c) => {
          const pos = c.isMesh && c.geometry.attributes.position; if (!pos) return; const mt = Array.isArray(c.material) ? c.material[0] : c.material; let G = null; // G : plan du sol que le shader des habits impose (ground_guard.js, cloth_caps uCap[2 N])
          if (!raw && c.isSkinnedMesh && mt && mt.userData.cap) for (let a = c; a && !G; a = a.parent) if (a.userData.gnd && a.userData.gnd[3] > 0) G = a.userData.gnd; const ix = c.geometry.index, n = ix ? ix.count : pos.count, st = Math.max(1, Math.ceil(n / (inst ? 80 : 400))); // indexé : seulement les sommets tracés (cart_rig : roues et caisse partagent leurs sommets)
          for (let j = 0; j < n; j += st) {
            const i = ix ? ix.getX(j) : j; if (c.isSkinnedMesh) c.getVertexPosition(i, v); else v.fromBufferAttribute(pos, i);
            if (inst) v.applyMatrix4(inst); v.applyMatrix4(c.matrixWorld);
            if (G) v.y = Math.max(v.y, G[2] + G[0] * v.x + G[1] * v.z + G[3]);
            const gy = ground(v.x, v.z), d = gy - v.y; if (d > w) { w = d; wx = v.x; wz = v.z; wn = c.name; }
          }
        });
        return [w, wx, wz, wn];
      };
      const near = (x, z) => Math.max(Math.abs(x / 2 - hx), Math.abs(z / 2 - hz)) <= radius;
      for (const m of ents) { // êtres : humains et bêtes, vivants ou morts
        const u = m.userData; if (!m.visible || !near(m.position.x, m.position.z) || u.lift || u.seat || u.ride || u.mount || u.climb || u.fly || (u.mv && u.mv.lift > 0.05)) continue;
        const F = u.rig && u.rig.flow, act = F && F.act ? F.act.D.name : u.anim || '?', who = (u.beast || u.species ? 'bête ' + (u.species || u.kind || u.asset || '?') : 'humain') + (u.lodNear === false ? ' loin' : ''), dead = (F && F.dead) || u.dead ? ' mort' : '';
        const [d, x, z, wn] = deep(m); put(who + dead + ' · ' + act, d, x, z, 1, null, wn + (u.rig && u.rig.phys && u.rig.phys.w ? ' jambes ' + u.rig.phys.w.lo.toFixed(1) : '') + (u.rig && u.rig.lods && u.rig.lods[0] && u.rig.lods[0].feet ? ' pas ' + u.rig.lods[0].feet.w.toFixed(1) : ''));
      }
      const lab = (q) => { if (q.name && q.name !== 'Scene') return q.name; const u = q.userData; if (u.key) return String(u.key); if (u.asset) return String(u.asset); let n = ''; q.traverse((c) => { if (!n && c !== q && c.name) n = c.name; }); if (n) return n + '…'; const mt = Array.isArray(q.material) ? q.material[0] : q.material, up = q.parent && q.parent !== ctx.scene ? lab(q.parent) + '/' : ''; return up + ((mt && mt.name) || q.type + (q.geometry ? '#' + q.geometry.attributes.position.count + 'v' : '')); };
      const small = (b) => !b.isEmpty() && b.max.x - b.min.x < 3 && b.max.z - b.min.z < 3 && b.max.y - b.min.y < 3;
      const walk = (q) => {
        if (!q.visible || ents.has(q) || skip.test(q.type) || skip.test(lab(q))) return;
        if ((ctx.flora || []).some((f) => f.im === q)) return;
        const mt = q.material && (Array.isArray(q.material) ? q.material[0] : q.material); if (q.isInstancedMesh && mt && mt.alphaTest > 0) return; // touffes, fleurs, cartes de feuillage : plantées
        q.updateMatrixWorld(true);
        if (q.isInstancedMesh) { if (!q.geometry.boundingBox) q.geometry.computeBoundingBox(); for (let i = 0; i < Math.min(q.count, 3000); i++) { q.getMatrixAt(i, M); B3.copy(q.geometry.boundingBox).applyMatrix4(M).applyMatrix4(q.matrixWorld); const cx = (B3.min.x + B3.max.x) / 2, cz = (B3.min.z + B3.max.z) / 2; if (!small(B3) || !near(cx, cz)) continue; const [d, x, z] = deep(q, M.clone()); if (d > -8) put(lab(q), d, x, z, 1); } return; }
        if (!q.isMesh && q.children.length && (q.position.lengthSq() < 1e-8 || !small(B3.setFromObject(q)))) { for (const c of q.children) walk(c); return; } // conteneur ou grand ensemble : ses pièces une à une
        B3.setFromObject(q); const cx = (B3.min.x + B3.max.x) / 2, cz = (B3.min.z + B3.max.z) / 2; if (!small(B3) || !near(cx, cz)) return;
        const [d, x, z] = deep(q); if (d > -8) put(lab(q), d, x, z, 1, q);
      };
      for (const c of ctx.scene.children) walk(c);
      return [...out].map(([k, e]) => ({ k, ...e }));
    }, { tol, radius, PLANTED, raw: argv.includes('--raw') });
    const bad = r.filter((e) => e.bad).sort((a, b) => b.worst - a.worst);
    console.log(`${P.name} (${P.x},${P.y}) : ${r.reduce((a, e) => a + e.n, 0)} lus (${r.length} sortes), ${bad.length ? bad.length + ' sortes enfoncées' : 'rien dans le sol'}`);
    console.log('   êtres lus : ' + r.filter((e) => /^(humain|bête)/.test(e.k)).map((e) => e.k + ' ×' + e.n).join(', '));
    for (const e of bad) console.log(`   ${e.k.slice(-60).padEnd(60)} ${String(e.bad).padStart(3)} sur ${String(e.n).padEnd(4)} pire ${(e.worst * 100).toFixed(0).padStart(3)} cm en ${e.at}${e.y !== undefined ? ' (origine ' + e.y + ' m, sol ' + e.g + ' m)' : ''} sol au pire ${e.gy} m${e.blk ? ', case bloquée' : ''}${e.why ? ' — ' + e.why : ''}`);
    report.push({ place: P, all: r });
  }
} finally {
  if (g.errors.length) console.log('erreurs de la page :\n  ' + g.errors.join('\n  '));
  await g.close();
}
if (opt('--json')) fs.writeFileSync(opt('--json'), JSON.stringify(report, null, 1));
