// www/src/gfx_feat.js — Rendu des curiosités naturelles de biome_feat.js (ruines, pierres levées, troncs couchés, ossements…) :
// chaque curiosité est construite à l'approche du joueur (hauteur lue dans la grille déjà chargée), 1 InstancedMesh par
// sous-maillage et par modèle, masquée hors de la vue. Les rochers, arbres et fleurs viennent de gfx_flora.
import * as THREE from '../vendor/three.module.min.js';
import { featsIn, featProps } from './biome_feat.js';
import { getCell } from './grid.js';
import { heightAt, reliefCell } from './relief.js';
import { footOf } from './gfx_found.js';
import { bumpReg, bumpAdd } from './bumps.js';
import { WILD } from './wild_mv.js';

const _m = new THREE.Matrix4(), near = [], props = [], R = {}, TOP = new Map(), _bx = new THREE.Box3();
const SHAPE = { log_fallen_01: 'log', pillar_broken: 'flat', statue_broken: 'dome', rubble_pile: 'dome', boat_row: 'log', corpse_stage3: 'dome' };
function bumps(ctx, k, root, list, fid) { // ce qui dépasse du sol, pour les corps et les pieds qui passent (bumps.js)
  if (!SHAPE[k]) return;
  const fp = footOf(k, root), top = TOP.get(k) ?? TOP.set(k, _bx.setFromObject(root).max.y).get(k), B = ctx.bumps || (ctx.bumps = ctx.hmap.bumps = bumpReg());
  const ex = (fp.x1 - fp.x0) / 2, ez = (fp.z1 - fp.z0) / 2, mx = (fp.x1 + fp.x0) / 2, mz = (fp.z1 + fp.z0) / 2, along = ex >= ez;
  for (const p of list) {
    if (p.fix) continue; const a = p.rot || 0, c = Math.cos(a), s = Math.sin(a), sx = p.sx || 1;
    const id = WILD.base + fid * WILD.per + p.pi; p.ba = [B, 'g', p.x * 2 + (mx * c + mz * s) * sx, p.y * 2 + (-mx * s + mz * c) * sx, along ? a + Math.PI / 2 : a, (along ? ex : ez) * sx, (along ? ez : ex) * sx, top * sx - 0.04, SHAPE[k], id]; bumpAdd(...p.ba); // id de l'objet : gfx_heft l'ôte quand on le pousse ailleurs
  }
}

function build(grp, root, list, mv, key) { // mv : poignée de chaque objet par rang (gfx_heft le déplace, comme ceux des bourgs)
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh || !list.length) return;
    const im = new THREE.InstancedMesh(o.geometry, o.material, list.length); im.castShadow = im.receiveShadow = true;
    list.forEach((p, i) => { im.setMatrixAt(i, footOf.mat(_m, p, p.sx, p.sx, p.sx, o.matrixWorld)); let e = mv.get(p.pi); if (!e) mv.set(p.pi, e = { a: null, parts: [], p: { x: p.x, y: p.y, rot: p.rot || 0, sx: p.sx, sy: p.sx, sz: p.sx }, key, ba: p.ba }); e.parts.push({ im, i, w: o.matrixWorld }); }); // un pan de ruine suit la pente (found.js)
    im.computeBoundingSphere(); grp.add(im);
  });
}

export function featTick(ctx, cx, cy) { // appelé par gfx_town.townTick (toutes les 20 images)
  const g = ctx.grid, load = ctx.townLoad; if (!g || !load) return 0;
  const st = ctx.feats || (ctx.feats = new Map()), view = (ctx.view || 36) * 0.5 + 8;
  let n = 0;
  for (const [, e] of st) e.g.visible = Math.hypot(e.f.x - cx, e.f.y - cy) < view + 12;
  for (const f of featsIn(g.seed, cx - view, cy - view, cx + view, cy + view, near)) {
    if (st.has(f.id)) continue;
    const grp = new THREE.Group(), by = {}, mv = new Map(); grp.userData = { key: 'feat_' + f.k, f }; ctx.scene.add(grp); st.set(f.id, { f, g: grp, mv }); n++;
    (ctx.wildObjs || (ctx.wildObjs = new Map())).set(f.id, { mv, dead: false }); // objets du dehors (wild_mv.js) : gfx_heft.handle
    for (const [pi, p] of featProps(f, props).entries()) { // posé sur le relief (relief.js) ; jamais dans l'eau sauf la barque, qui flotte au niveau de l'eau
      const v = getCell(g, Math.round(p.x), Math.round(p.y)), water = (v & 15) === 4; if (water && p.k !== 'boat_row') continue;
      (by[p.k] || (by[p.k] = [])).push({ ...p, pi, fix: water, h: water ? reliefCell(g, Math.round(p.x), Math.round(p.y), R).water + 0.02 : heightAt(g, p.x, p.y) - 0.04 });
    }
    for (const k in by) load(k).then((root) => { if (!root) return; footOf.fit(g, k, footOf(k, root), by[k], null); for (const p of by[k]) if (!p.fix) p.h -= 0.04; bumps(ctx, k, root, by[k], f.id); build(grp, root, by[k], mv, k); });
  }
  return n;
}
