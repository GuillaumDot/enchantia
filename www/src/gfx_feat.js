// www/src/gfx_feat.js — Rendu des curiosités naturelles de biome_feat.js (ruines, pierres levées, troncs couchés, ossements…) :
// chaque curiosité est construite à l'approche du joueur (hauteur lue dans la grille déjà chargée), 1 InstancedMesh par
// sous-maillage et par modèle, masquée hors de la vue. Les rochers, arbres et fleurs viennent de gfx_flora.
import * as THREE from '../vendor/three.module.min.js';
import { featsIn, featProps } from './biome_feat.js';
import { getCell } from './grid.js';
import { heightAt, reliefCell } from './relief.js';
import { footOf } from './gfx_found.js';

const _m = new THREE.Matrix4(), near = [], props = [], R = {};

function build(grp, root, list) {
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh || !list.length) return;
    const im = new THREE.InstancedMesh(o.geometry, o.material, list.length); im.castShadow = im.receiveShadow = true;
    list.forEach((p, i) => im.setMatrixAt(i, footOf.mat(_m, p, p.sx, p.sx, p.sx, o.matrixWorld))); // un pan de ruine suit la pente (found.js)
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
    const grp = new THREE.Group(), by = {}; grp.userData = { key: 'feat_' + f.k, f }; ctx.scene.add(grp); st.set(f.id, { f, g: grp }); n++;
    for (const p of featProps(f, props)) { // posé sur le relief (relief.js) ; jamais dans l'eau sauf la barque, qui flotte au niveau de l'eau
      const v = getCell(g, Math.round(p.x), Math.round(p.y)), water = (v & 15) === 4; if (water && p.k !== 'boat_row') continue;
      (by[p.k] || (by[p.k] = [])).push({ ...p, fix: water, h: water ? reliefCell(g, Math.round(p.x), Math.round(p.y), R).water + 0.02 : heightAt(g, p.x, p.y) - 0.04 });
    }
    for (const k in by) load(k).then((root) => { if (!root) return; footOf.fit(g, k, footOf(k, root), by[k], null); for (const p of by[k]) if (!p.fix) p.h -= 0.04; build(grp, root, by[k]); });
  }
  return n;
}
