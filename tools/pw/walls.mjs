#!/usr/bin/env node
// tools/pw/walls.mjs — Murs traversés et murs invisibles, dans une vraie partie (Chromium) : la grille de la simulation (où l'on
// passe, collide.js, doors.js) comparée à ce qui est dessiné (maisons, remparts, portails, tours, clôtures des bourgs).
//   node tools/pw/walls.mjs                              tous les bourgs de la graine 7
//   node tools/pw/walls.mjs --at 40,52 --list 12         Brumeval, 12 exemples par sorte
//   node tools/pw/walls.mjs --root /tmp/base --json o.json   avant/après contre un arbre de main
// Traversée : un pas permis au héros (case vers case voisine, diagonales comprises, portes poussées) dont le trajet, à 0,5 m ou à
// 1,3 m du sol, coupe un modèle plein : on passe au travers. Vide : une case de rempart (TC.WALL) fermée au pas où rien n'est dessiné
// (rayons de 2 m en croix à 0,6 et 1,6 m) : un mur invisible, ou un trou entre deux pans, ou entre un pan et son portail ; idem pour
// les cases fermées sous les piles d'un portail ou une tour (gate_frame.js). Le château de la cité est compris.
// Code de sortie 1 s'il en reste. Ne lit pas les battants des portails ni la herse (ils s'ouvrent), ni les lumières et les flammes.
import fs from 'fs';
import { openGame, tp, sleep } from './lib.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const all = (k) => argv.flatMap((a, i) => (a === k ? [argv[i + 1]] : []));
const seed = +opt('--seed', 7), wait = +opt('--wait', 25), nList = +opt('--list', 5);
const SKIP = String.raw`Light|Camera|Fire|Flame|Smoke|Points|Line|Sprite|portcullis|vfx|^found$|banner|laundry|lantern|torch`; // ce qu'on traverse ou qui bouge exprès

const g = await openGame({ seed, root: opt('--root') || undefined });
const places = all('--at').map((q) => q.split(',').map(Number)).map(([x, y]) => ({ name: x + ',' + y, x, y }));
if (!places.length) places.push(...await g.page.evaluate(() => import('./src/settlement.js').then((S) => S.SETTLEMENTS.map((t) => ({ name: t.name, x: t.x, y: t.y })))));
const t0 = Date.now(), report = [];
let bad = 0;
try {
  for (const P of places) {
    await tp(g.page, P.x, P.y); await sleep(wait * 1000);
    const r = await g.page.evaluate(async ({ px, py, SKIP, nList }) => {
      const T = await import('./vendor/three.module.min.js'), Co = await import('./src/collide.js'), Do = await import('./src/doors.js');
      const R = await import('./src/relief.js'), St = await import('./src/settlement.js'), In = await import('./src/interiors.js');
      const app = window.__app, ctx = app.ctx, s = app.state, me = s.playerIdx, skip = new RegExp(SKIP), rc = new T.Raycaster();
      const t = St.SETTLEMENTS.reduce((b, q) => (Math.hypot(q.x - px, q.y - py) < Math.hypot(b.x - px, b.y - py) ? q : b));
      const rec = ctx.townObjs.get(t.id); if (!rec) return { town: t.name, none: true };
      const lab = (o) => { for (let q = o; q; q = q.parent) { const k = q.userData && q.userData.key; if (k) return String(k).replace(/^batch_/, ''); if (q.name && q.name !== 'Scene' && q.parent === ctx.scene) return q.name; } return o.name || o.type; };
      const gates = new Set((ctx.gateProps || []).map((q) => q.dr && q.dr.grp).filter(Boolean));
      const hid = rec.pieces.filter((o) => o.visible === false && !gates.has(o)); for (const o of hid) o.visible = true; // pièces seules masquées au loin (updateSetPieces) : lues quand même
      const objs = [...rec.pieces, ...rec.groups].filter((o) => o.visible !== false && !gates.has(o) && !skip.test(lab(o)));
      for (const o of objs) o.updateMatrixWorld(true);
      const hit = (x0, y0, x, y) => { const v = Do.roomBlock(s, x0, y0, x, y, me, true); return v === 1 || (v === 0 && Co.solidAt(s, x, y)); };
      const stand = (x, y) => !hit(x, y, x, y);
      const legal = (x0, y0, x, y) => stand(x0, y0) && stand(x, y) && !hit(x0, y0, x, y) && (x === x0 || y === y0 || (!hit(x0, y0, x0, y) && !hit(x0, y0, x, y0)));
      const gy = (x, y) => R.heightAt(ctx.grid, x, y), O = new T.Vector3(), Dv = new T.Vector3();
      const first = (ax, ay, az, bx, by, bz) => { // premier modèle plein coupé par le segment A -> B (monde, m)
        O.set(ax, ay, az); Dv.set(bx - ax, by - ay, bz - az); const L = Dv.length(); Dv.multiplyScalar(1 / L); rc.set(O, Dv); rc.far = L;
        const h = rc.intersectObjects(objs, true).find((q) => { const m = q.object.material, mm = Array.isArray(m) ? m[0] : m; return q.object.visible && !(mm && (mm.transparent && mm.opacity < 0.5 || mm.alphaTest > 0.3 || mm.visible === false)) && !skip.test(lab(q.object)); });
        return h ? lab(h.object) : null;
      };
      const GF = await import('./src/gate_frame.js').catch(() => null), cs = t.spots && t.spots.castle; // cases fermées sous les piles (gate_frame.js, absent avant)
      const mine = (x, y) => St.SETTLEMENTS.every((q) => q === t || Math.hypot(x - q.x, y - q.y) - q.r >= Math.hypot(x - t.x, y - t.y) - t.r);
      const cross = new Map(), holes = new Map(), R0 = Math.ceil(Math.max((t.r || 12) + 6, cs ? Math.hypot(cs.x - t.x, cs.y - t.y) + 8 : 0)); // château de la cité compris
      const note = (M, k, ex) => { const e = M.get(k) || M.set(k, { n: 0, ex: [] }).get(k); e.n++; if (e.ex.length < nList) e.ex.push(ex); };
      for (let y = t.y - R0; y <= t.y + R0; y++) for (let x = t.x - R0; x <= t.x + R0; x++) {
        if (stand(x, y)) {
          for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
            const x1 = x + dx, y1 = y + dy; if ((!legal(x, y, x1, y1) && !legal(x1, y1, x, y)) || (In.roomAt(x, y) && In.roomAt(x, y) === In.roomAt(x1, y1))) continue; // dans une pièce : le modèle est ôté, l'intérieur dessiné (gfx_interior)
            for (const hh of [0.5, 1.3]) { const k = first(x * 2, gy(x, y) + hh, y * 2, x1 * 2, gy(x1, y1) + hh, y1 * 2); if (k) { note(cross, k, `${x},${y}->${x1},${y1} à ${hh} m`); break; } }
          }
        } else if ((St.townCell(x, y) === St.TC.WALL || (GF && GF.gateShut(x, y))) && mine(x, y)) { // rempart de ce bourg (pas celui du voisin, lu à son tour)
          let k = null; const h0 = gy(x, y);
          for (const hh of [0.6, 1.6]) if (!k) k = first(x * 2 - 1.2, h0 + hh, y * 2, x * 2 + 1.2, h0 + hh, y * 2) || first(x * 2, h0 + hh, y * 2 - 1.2, x * 2, h0 + hh, y * 2 + 1.2);
          if (!k) note(holes, St.townCell(x - 1, y) === St.TC.GATE || St.townCell(x + 1, y) === St.TC.GATE || St.townCell(x, y - 1) === St.TC.GATE || St.townCell(x, y + 1) === St.TC.GATE ? 'à côté du portail' : 'pan de rempart', `${x},${y}`);
        }
      }
      for (const o of hid) o.visible = false;
      return { town: t.name, objs: objs.length, cross: [...cross].map(([k, e]) => ({ k, ...e })).sort((a, b) => b.n - a.n), holes: [...holes].map(([k, e]) => ({ k, ...e })) };
    }, { px: P.x, py: P.y, SKIP, nList });
    if (r.none) { console.log(`${P.name} : bourg pas encore construit (--wait plus long ?)`); continue; }
    const nc = r.cross.reduce((a, e) => a + e.n, 0), nh = r.holes.reduce((a, e) => a + e.n, 0); bad += nc + nh;
    console.log(`${r.town} (${P.x},${P.y}) : ${r.objs} modèles lus ; ${nc} pas au travers d'un modèle, ${nh} cases de rempart vides`);
    for (const e of r.cross) console.log(`   traverse ${e.k.padEnd(24)} ${String(e.n).padStart(4)}  ex. ${e.ex.join(' ; ')}`);
    for (const e of r.holes) console.log(`   vide     ${e.k.padEnd(24)} ${String(e.n).padStart(4)}  ex. ${e.ex.join(' ; ')}`);
    report.push({ place: P, ...r });
  }
} finally {
  if (g.errors.length) console.log('erreurs de la page :\n  ' + g.errors.join('\n  '));
  await g.close();
}
if (opt('--json')) fs.writeFileSync(opt('--json'), JSON.stringify(report, null, 1));
console.log(`${bad ? bad + ' écarts grille / modèles' : 'aucun écart'} — ${places.length} lieux en ${((Date.now() - t0) / 1000).toFixed(0)} s`);
process.exit(bad || g.errors.length ? 1 : 0);
