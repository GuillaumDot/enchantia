#!/usr/bin/env node
// tools/pw/near.mjs — Gros plans d'êtres dans une vraie partie : le jeu tourne, le héros est posé à côté, une caméra à part cadre l'être
// (l'attelage et son harnais, un cavalier en selle, une bête, un habitant), sans l'interface. Une seule partie pour toutes les vues.
//   node tools/pw/near.mjs /tmp/cap cart mount hero        attelage au plus près, héros en selle, héros
//   node tools/pw/near.mjs /tmp/cap wolf cow guard@12      bête la plus proche de cette espèce ; n° d'être après @
// Options : --at 40,52 (départ), --hour 11, --seed 7, --dpr 1, --size 640x480, --dist 1 (facteur de recul), --wait 9 (s après la pose), --root <arbre>
import fs from 'fs';
import path from 'path';
import { openGame, tp, hour, sleep, openEyes } from './lib.mjs';
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); if (i < 0) return d; const v = argv[i + 1]; argv.splice(i, 2); return v; };
const at = opt('--at', '40,52').split(',').map(Number), H = +opt('--hour', 11), seed = +opt('--seed', 7), dpr = +opt('--dpr', 1), [w, h] = opt('--size', '640x480').split('x').map(Number), dist = +opt('--dist', 1), wait = +opt('--wait', 9), root = opt('--root');
const [dir, ...who] = argv; if (!dir || !who.length) { console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 7).join('\n')); process.exit(1); }
fs.mkdirSync(dir, { recursive: true });
const t0 = Date.now(), g = await openGame({ w, h, dpr, root, seed }), P = g.page; let bad = 0;
const find = (k) => P.evaluate(async (k) => { // indice de l'être visé (et la pose qu'il faut), héros posé à deux cases
  const S = await import('./src/state.js'), C = await import('./src/caravan.js'), St = await import('./src/steed.js'), a = window.__app, s = a.state, A = {}, me = S.getNpc(s, s.playerIdx, {}), ALIVE = 1;
  const near = (L) => L.map((i) => [i, S.getNpc(s, i, A) && Math.hypot(A.gridX - me.gridX, A.gridY - me.gridY)]).sort((p, q) => p[1] - q[1]).map((e) => e[0])[0] ?? -1, all = Array.from({ length: s.npcCount }, (_, i) => i).filter((i) => i !== s.playerIdx && S.getNpc(s, i, A).hp > 0);
  let i = -1; const [kind, n] = k.split('@');
  if (n !== undefined) i = +n; else if (kind === 'hero') return s.playerIdx;
  else if (kind === 'cart') i = near(C.cartsOf(s).filter((c) => c.h >= 0 && c.st < 2).map((c) => c.h));
  else if (kind === 'mount') { i = near(all.filter((q) => s.ext[q] && s.ext[q].kind === 'horse')); const c = i >= 0 && S.getNpc(s, i, {}); if (c) { S.setNpc(s, s.playerIdx, { gridX: c.gridX + 1, gridY: c.gridY }); St.takeHorse(s, i); St.steedUse(s, i, 'up'); a.ctx.needsResync = true; } return i; }
  else i = near(all.filter((q) => s.ext[q] && s.ext[q].kind === kind));
  if (i >= 0) { const c = S.getNpc(s, i, {}); for (const [dx, dy] of [[2, 1], [-2, 1], [1, 2], [1, -2], [3, 0]]) if (!s.blocked(c.gridX + dx, c.gridY + dy)) { S.setNpc(s, s.playerIdx, { gridX: c.gridX + dx, gridY: c.gridY + dy }); break; } a.ctx.needsResync = true; }
  return i;
}, k);
const view = (i, dist, side) => P.evaluate(async ([i, dist, side]) => {
  const T = await import('./vendor/three.module.min.js'), x = window.__app.ctx, m = x.entityMeshes.get(i + 1); if (!m || !m.visible) return null;
  const b = new T.Box3(), v = new T.Vector3(); m.updateMatrixWorld(true); m.traverseVisible((o) => { if (o.isMesh) { v.setFromMatrixPosition(o.matrixWorld); b.expandByPoint(v); } });
  const R = Math.max(1.5, m.userData.kind ? 2 : 1.5), a = m.rotation.y + side, c = new T.PerspectiveCamera(38, x.renderer.domElement.width / x.renderer.domElement.height, 0.1, 200); c.position.set(m.position.x + Math.sin(a) * R * 2.4 * dist, m.position.y + R * 1.1, m.position.z + Math.cos(a) * R * 2.4 * dist); c.lookAt(m.position.x, m.position.y + R * 0.42, m.position.z); c.updateMatrixWorld();
  x.renderer.setRenderTarget(null); x.renderer.clear(); x.renderer.render(x.scene, c); return x.renderer.domElement.toDataURL('image/png');
}, [i, dist, side]);
try {
  await tp(P, ...at); await hour(P, H, 900); await sleep(8000); await openEyes(P);
  for (const k of who) {
    const i = await find(k); if (i < 0) { console.log('✗ ' + k + ' : personne'); bad++; continue; }
    await sleep(wait * 1000); await openEyes(P);
    for (const [n, a] of [['a', 0.7], ['b', 1.75]]) { const d = await view(i, dist, a), f = path.join(dir, `${k.replace('@', '_')}_${n}.png`); if (!d) { console.log('✗ ' + k + ' : pas à l\'écran'); bad++; break; } fs.writeFileSync(f, Buffer.from(d.split(',')[1], 'base64')); console.log(f); }
  }
} finally { if (g.errors.length) console.log('erreurs de la page :\n  ' + g.errors.slice(0, 6).join('\n  ')); await g.close(); }
console.log(`fait en ${((Date.now() - t0) / 1000).toFixed(0)} s`); process.exit(g.errors.length || bad ? 2 : 0);
