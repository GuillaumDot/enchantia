// www/src/dress_fx.js — Rhabiller les modèles en jeu (rendu). Quand quelqu'un s'équipe, se rase, ou que ses cheveux ou sa barbe ont
// poussé d'un cran, son modèle riggé change de pièces sans être reconstruit (human_rig.buildRiggedHuman.redress) : même squelette,
// même geste en cours, mêmes marques. On regarde à l'événement (equip, groom) pour l'être concerné, et une fois par jour du monde pour
// tous ceux qui ont un modèle, par tranches de 40 par image. Le look vient toujours de npc_look.deriveNpcLook (couches de wear.js).
import { getNpc } from './state.js';
import { deriveNpcLook } from './npc_look.js';
import { humanPieces, buildRiggedHuman } from './human_rig.js';
import { attachGear } from './asset_manifest.js';

const N = {}, SLICE = 40;
let day = -1, at = -1;
// Ce qui change le modèle : pièces, teintes, coupe, barbe, corps rentré, arme et bouclier en main.
export const lookSig = (L) => JSON.stringify([humanPieces(L), L.skin, L.shirt, L.pants, L.boots, L.overCol, L.cloak, L.headCol, L.metal, L.trim, L.hair, L.beard, L.pat, L.pat1, L.dirt, L.tk, L.weapon, L.off, L.sg, L.paint, L.apron]);

function clearSock(mesh, name) {
  const so = mesh.getObjectByName(name); if (!so) return;
  for (let k = so.children.length - 1; k >= 0; k--) so.remove(so.children[k]);
  if (name === 'Socket_HandR') mesh.userData.weapon = undefined;
}

function refreshParts(mesh) { // calques X-Ray (render3d) : liste des meshes à jour
  const u = mesh.userData, parts = u.parts; if (!parts) return;
  parts.length = 0; mesh.traverse((o) => { if (o.isMesh) parts.push(o); }); u.mask = -1;
}

// true si le look a changé (le modèle riggé suit dès que les pièces nouvelles sont chargées).
export function redressMesh(s, i, mesh) {
  const u = mesh && mesh.userData; if (!u || u.beast || !u.look) return false;
  const L = deriveNpcLook(getNpc(s, i, N), s.ext[i], s.day, s), sig = lookSig(L);
  if (u.lookSig === undefined) u.lookSig = lookSig(u.look);
  if (sig === u.lookSig) return false;
  const old = u.look; L.age = old.age; L.mk = old.mk; u.look = L; u.lookSig = sig;
  if (u.carryOn) { if (redressMesh.carry) redressMesh.carry(u); } else { // LINK gfx_carry (branche jhslb6) : il tient mains et dos, crochet = carryLook
    if (L.weapon !== old.weapon) { if (L.weapon) attachGear(mesh, L.weapon); else clearSock(mesh, 'Socket_HandR'); }
    if (L.off !== old.off) { if (L.off) attachGear(mesh, L.off); else clearSock(mesh, 'Socket_HandL'); }
  }
  const R = u.rig; if (!R || !R.lods) return true;
  for (const lod of R.lods) if (lod) buildRiggedHuman.redress(lod.root, L).then(() => { lod.cape = lod.root.userData.cape; refreshParts(mesh); });
  return true;
}
redressMesh.sig = lookSig;
redressMesh.carry = null; // crochet posé par gfx_carry à la fusion (carryLook), appelé avant le rhabillage du modèle riggé

export function feedDress(app, ev) {
  const s = app.state, M = app.ctx && app.ctx.entityMeshes; if (!s || !M) return;
  const meshOf = (i) => M.get(getNpc(s, i, N).entityId);
  for (const e of ev) if ((e.t === 'equip' || e.t === 'groom') && e.idx != null && e.idx < s.npcCount) redressMesh(s, e.idx, meshOf(e.idx));
  if (s.day !== day) { day = s.day; at = 0; }
  if (at < 0) return;
  const end = Math.min(s.npcCount, at + SLICE);
  for (let i = at; i < end; i++) { const m = meshOf(i); if (m) redressMesh(s, i, m); }
  at = end >= s.npcCount ? -1 : end;
}
