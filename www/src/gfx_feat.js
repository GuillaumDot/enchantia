// www/src/gfx_feat.js — Rendu des curiosités naturelles de biome_feat.js (ruines, pierres levées, troncs couchés, ossements…) :
// chaque curiosité est construite à l'approche du joueur (hauteur lue dans la grille déjà chargée), 1 InstancedMesh par
// sous-maillage et par modèle, masquée hors de la vue. Les rochers, arbres et fleurs viennent de gfx_flora.
import * as THREE from '../vendor/three.module.min.js';
import { featsIn, featProps } from './biome_feat.js';
import { getCell } from './grid.js';
import { heightAt, reliefCell } from './relief.js';
import { footOf } from './gfx_found.js';
import { bumpReg } from './bumps.js';
import { footBumps } from './foot_bumps.js';
import { WILD } from './wild_mv.js';

const _m = new THREE.Matrix4(), near = [], props = [], R = {};
// Ce qui arrête ou soulève le corps : la forme du modèle (foot_bumps.js), dure ou souple au dehors ; elle suit l'objet qu'on pousse (gfx_heft.js).
function bumps(ctx, k, list, fid) {
  const B = ctx.bumps || (ctx.bumps = ctx.hmap.bumps = bumpReg());
  for (const p of list) if (!p.fix && footBumps(B, k, p.x * 2, p.y * 2, p.rot || 0, p.sx, p.sx, WILD.base + fid * WILD.per + p.pi, footBumps.WILD)) p.fb = [k, p.rot || 0, p.sx, p.sx, footBumps.WILD];
}

function build(grp, root, list, mv, key) { // mv : poignée de chaque objet par rang (gfx_heft le déplace, comme ceux des bourgs)
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh || !list.length) return;
    const im = new THREE.InstancedMesh(o.geometry, o.material, list.length); im.castShadow = im.receiveShadow = true;
    list.forEach((p, i) => { im.setMatrixAt(i, footOf.mat(_m, p, p.sx, p.sx, p.sx, o.matrixWorld)); let e = mv.get(p.pi); if (!e) mv.set(p.pi, e = { a: null, parts: [], p: { x: p.x, y: p.y, rot: p.rot || 0, sx: p.sx, sy: p.sx, sz: p.sx }, key, fb: p.fb }); e.parts.push({ im, i, w: o.matrixWorld }); }); // un pan de ruine suit la pente (found.js)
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
    for (const k in by) load(k).then((root) => { if (!root) return; footOf.fit(g, k, footOf(k, root), by[k], null); for (const p of by[k]) if (!p.fix) p.h -= 0.04; bumps(ctx, k, by[k], f.id); build(grp, root, by[k], mv, k); });
  }
  return n;
}
