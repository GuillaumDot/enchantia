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
