// www/src/rig_child.js — Stades d'âge en 3D (ageLife & 7) : 0 nourrisson (human_infant, statique, emmailloté), 1 enfant
// (human_child / human_child_f, squelette 17 os à leur taille : aucune échelle de racine), 2 adolescent (corps adulte x 0,9), 3 adulte.
// Les clips adultes sont rejoués sur l'enfant en multipliant la piste Hips.position par 0,5413 (sinon le bassin flotte).
import * as THREE from '../vendor/three.module.min.js';

export const HIPS_K = 0.5413, TEEN_K = 0.9;
const PROC_K = [0.55, 0.7, 0.85], CLIPS = new WeakMap();

export const childKey = (L) => (L && L.age === 1 ? (L.sex ? 'human_child_f' : 'human_child') : null);
export const ageScale = (L) => (L && L.age === 2 ? TEEN_K : 1); // échelle du porteur de rig (les modèles enfant sont déjà à leur taille)

export function childClips(clips) { // copie des clips adultes, bassin ramené à la hauteur de l'enfant (une fois par jeu de clips)
  let out = CLIPS.get(clips);
  if (!out) {
    out = clips.map((c) => { const k = c.clone(); for (const t of k.tracks) if (t.name === 'Hips.position') for (let i = 0; i < t.values.length; i++) t.values[i] *= HIPS_K; return k; });
    CLIPS.set(clips, out);
  }
  return out;
}

export function shrinkProcedural(mesh) { // repli procédural (pas de .glb) : silhouette réduite par le corps, pas par la racine
  const u = mesh.userData, b = mesh.getObjectByName('Body');
  if (b && u.age < 3 && !u.ageDone) { u.ageDone = true; b.scale.multiplyScalar(PROC_K[u.age]); }
  return mesh;
}

export function mountInfant(mesh, model) { // nourrisson : modèle posé au sol sur le dos (pas de squelette), corps procédural masqué
  const body = mesh.getObjectByName('Body'), h = new THREE.Group(); h.name = 'RigHolder';
  model.position.y = 0.02; h.add(model); mesh.add(h);
  if (body) body.visible = false;
  mesh.userData.auto = false; mesh.userData.infant = true;
  return h;
}

// Coiffures et coiffes sur la tête d'un enfant. Les pièces hm_* sont modelées sur la tête de l'homme adulte et suivent l'os Head ; le
// crâne de l'enfant n'est ni à la même hauteur au-dessus de son os ni de la même largeur (human_child_f : os 5 cm plus bas sous le crâne,
// les cheveux s'y enfonçaient de 3 cm ; les deux : tempes 10 % plus larges). On lit le crâne du corps (sommets liés à Head, dans le
// repère de l'os) et l'on rend la matrice qui recale la pièce dans ce repère : même écart au sommet et aux tempes que sur l'adulte.
// Elle se glisse devant la matrice de liaison de l'os Head (human_rig.bindPiece) ; null : adulte, ou pièce qui n'est pas de tête.
// Largeur et front se lisent entre 2 et 6 cm sous le sommet, au-dessus des oreilles ; HEAD_REF : l'homme, tête sculptée (près) ou des volumes (loin).
const HEAD_REF = [{ top: 0.2292, half: 0.0691, front: 0.092 }, { top: 0.2307, half: 0.0761, front: 0.0822 }], SKULL = new WeakMap(), ONHEAD = new WeakMap(), _v = new THREE.Vector3();
function headShare(geo, hi, each) { // part des sommets liés surtout à l'os n° hi ; each(i) pour chacun d'eux
  const SI = geo.attributes.skinIndex, SW = geo.attributes.skinWeight; let n = 0; if (!SI || !SW || hi < 0) return 0;
  for (let i = 0; i < SI.count; i++) { let w = 0; for (let k = 0; k < 4; k++) if (SI.getComponent(i, k) === hi) w += SW.getComponent(i, k); if (w >= 0.9) { n++; if (each) each(i); } }
  return n / (SI.count || 1);
}
childKey.head = (piece, body) => {
  if (!piece || !body || !body.userData.kid) return null;
  const bones = piece.skeleton.bones, hi = bones.findIndex((b) => b.name === 'Head'); let on = ONHEAD.get(piece.geometry);
  if (on === undefined) { on = headShare(piece.geometry, hi) >= 0.2; ONHEAD.set(piece.geometry, on); } // cheveux longs, capuche, voile : 25 à 47 % de leurs sommets à la tête ; mantelet : 3 %
  if (!on) return null;
  let sk = null; body.traverse((o) => { if (sk || !o.isSkinnedMesh) return; const g = o.geometry; sk = SKULL.get(g); if (sk) return;
    const bi = o.skeleton.bones.findIndex((b) => b.name === 'Head'), P = g.attributes.position, M = bi < 0 ? null : o.skeleton.boneInverses[bi].clone().multiply(o.bindMatrix); let top = -9, half = 0, front = 0, n = 0; const see = (fn) => headShare(g, bi, (i) => { _v.fromBufferAttribute(P, i).applyMatrix4(M); fn(_v); });
    if (M && see((v) => { n++; top = Math.max(top, v.y); }) > 0) { see((v) => { if (v.y < top - 0.06 || v.y > top - 0.02) return; half = Math.max(half, Math.abs(v.x)); front = Math.max(front, v.z); }); sk = { top, half, front, R: HEAD_REF[n > 450 ? 0 : 1] }; SKULL.set(g, sk); } });
  if (!sk) return null;
  const dy = Math.max(-0.05, Math.min(0.1, sk.top - sk.R.top)), by = (a, b) => Math.max(1, Math.min(1.14, a / b)) * 1.015;
  return new THREE.Matrix4().makeTranslation(0, dy, 0).multiply(new THREE.Matrix4().makeScale(by(sk.half, sk.R.half), 1.01, by(sk.front, sk.R.front)));
};

