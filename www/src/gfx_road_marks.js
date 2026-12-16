// www/src/gfx_road_marks.js — Rendu des jalons de road_marks.js : chaque tronçon est construit à l'approche du joueur
// (hauteur du sol lue dans la grille déjà chargée autour de lui), 1 InstancedMesh par sous-maillage, masqué hors de la vue.
import * as THREE from '../vendor/three.module.min.js';
import { ROAD_MARKS } from './road_marks.js';
import { getCell } from './grid.js';
import { heightAt } from './relief.js';

const C = 2, _o = new THREE.Object3D(), _m = new THREE.Matrix4();

function build(grp, root, list) {
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh || !list.length) return;
    const im = new THREE.InstancedMesh(o.geometry, o.material, list.length); im.castShadow = im.receiveShadow = true;
    list.forEach((p, i) => { _o.position.set(p.x * C, p.h, p.y * C); _o.rotation.set(0, p.rot, 0); _o.scale.set(p.sx, p.sx, p.sz); _o.updateMatrix(); im.setMatrixAt(i, _m.multiplyMatrices(_o.matrix, o.matrixWorld)); });
    im.computeBoundingSphere(); grp.add(im);
  });
}

export function roadMarksTick(ctx, cx, cy) { // appelé par gfx_town.townTick (toutes les 20 images)
  const g = ctx.grid, load = ctx.townLoad; if (!g || !load) return 0;
  const st = ctx.roadMarks || (ctx.roadMarks = ROAD_MARKS.map(() => null)), view = (ctx.view || 36) * 0.5;
  let n = 0;
  ROAD_MARKS.forEach((t, i) => {
    const d = Math.hypot(t.x - cx, t.y - cy);
    if (st[i]) { st[i].visible = d < view + t.r + 12; return; }
    if (d > view + t.r) return;
    const grp = st[i] = new THREE.Group(); grp.userData = { key: 'road_marks', i }; ctx.scene.add(grp); n++;
    for (const k in t.batch) {
      const list = [];
      for (const p of t.batch[k]) { // posé sur le relief (relief.js) ; jamais dans l'eau
        const v = getCell(g, Math.round(p.x), Math.round(p.y)); if ((v & 15) === 4) continue;
        list.push({ ...p, h: heightAt(g, p.x, p.y) - 0.04 });
      }
      load(k).then((root) => root && build(grp, root, list));
    }
  });
  return n;
}
