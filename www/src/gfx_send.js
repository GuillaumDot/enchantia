// www/src/gfx_send.js — Ce qui part à la puce graphique, au juste prix (fluidité, iPhone : chaque ordre WebGL y traverse un autre processus).
// 1) Lots d'un même modèle : three garde le branchement des tampons (VAO) par géométrie. Quand seize lots d'un bourg partagent la même, chacun
//    défait le branchement du précédent et tout est redit à chaque image (un quart des ordres d'une image mesurés à Brumeval). lotGeo donne à
//    chaque lot sa géométrie à lui, faite des MÊMES tampons : rien de plus en mémoire, un branchement dit une seule fois.
// 2) Textures d'os : écrites au milieu d'une passe de dessin, elles la coupent en deux (la puce range l'image, reçoit, la reprend : 8 à 16 fois
//    par image dans un bourg). Ici tous les squelettes d'une image sont calculés puis envoyés d'un bloc, avant la passe d'ombre et celle de la scène.
// 3) Lots vides (une espèce de fleur absente d'ici, un effet au repos) : three leur règle quand même programme, matières et lumières avant de
//    dessiner zéro objet ; un dessin sur huit d'une image. sendBones.install les saute, une fois leur programme prêt.
import * as THREE from '../vendor/three.module.min.js';

export function lotGeo(base) { // géométrie d'un lot : mêmes tampons que le modèle (g.base), branchement à elle
  if (!base.boundingSphere) base.computeBoundingSphere(); if (!base.boundingBox) base.computeBoundingBox();
  const g = new THREE.BufferGeometry(); g.base = base; g.name = base.name; g.index = base.index; g.groups = base.groups; g.userData = base.userData;
  for (const k in base.attributes) g.attributes[k] = base.attributes[k];
  g.morphAttributes = base.morphAttributes; g.morphTargetsRelative = base.morphTargetsRelative; g.drawRange = base.drawRange; g.boundingSphere = base.boundingSphere; g.boundingBox = base.boundingBox;
  return g;
}
lotGeo.free = (g) => { if (!g || !g.base) return false; g.index = null; g.attributes = {}; g.morphAttributes = {}; g.dispose(); return true; }; // les tampons restent au modèle : seul le branchement part

const UPDATE = THREE.Skeleton.prototype.update, S = { on: false, n: 0, now: [], cast: [], inScene: true, sent: 0, dry: 0 };
THREE.Skeleton.prototype.update = function () { // une fois par image au plus : la passe d'ombre et celle de la scène montrent la même pose
  if (!S.on) return UPDATE.call(this);
  if (this.atImage === S.n) return; this.atImage = S.n; UPDATE.call(this); (S.inScene ? S.now : S.cast).push(this); // cast : vu par la seule passe d'ombre (corps derrière soi)
};
export const sendBones = { // render3d : begin avant la passe de scène, end après ; gfx_shadow : flush juste avant la passe d'ombre
  begin() { S.on = true; S.n++; S.inScene = true; S.now.length = 0; },
  flush(renderer) {
    if (!S.on || !S.inScene) return 0; for (const k of S.cast) if (k.boneTexture) k.update(); S.cast.length = 0; S.inScene = false; // ceux que l'ombre a demandés à l'image d'avant : prêts avant elle
    for (const k of S.now) { if (k.boneTexture === null) k.computeBoneTexture(); renderer.initTexture(k.boneTexture); }
    return (S.sent = S.now.length);
  },
  end() { S.on = false; S.now.length = 0; },
  install(renderer) { // une fois par rendu (gfx_shadow.installShadowKinds)
    const draw = renderer.renderBufferDirect; if (!draw || renderer.lotSkip) return; renderer.lotSkip = true;
    renderer.renderBufferDirect = function (cam, scene, geo, mat, o, group) {
      if (o.isInstancedMesh && o.count === 0) { const K = o.dry || (o.dry = new Set()); if (K.has(mat.id)) { S.dry++; return; } K.add(mat.id); } // la première fois passe : le programme se prépare pendant le chargement, pas en marchant
      draw.call(renderer, cam, scene, geo, mat, o, group);
    };
  },
  stats: S,
};
