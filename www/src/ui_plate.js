// www/src/ui_plate.js — Ce que l'écran dit d'un habitant au-dessus de sa tête : son prénom s'il est connu (kin_know), teinté selon le
// lien (ennemi juré rouge, allié juré vert : nemesis), sinon rien que l'icône de l'interaction. Sert l'étiquette de la cible
// (interact_fx), les bulles de parole (npc_barks), le dialogue et le Livre des Liens.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { nameOf } from './interact_npc.js';
import { deriveNpcLook } from './npc_look.js';
import { knowOf } from './kin_know.js';
import { recOf, sideOfRec } from './nemesis.js';
import { titleOf } from './nemesis_lines.js';
import { fameAt } from './renown.js';
import { heardAlias } from './reserve_say.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {};

// { known, lv, name, side, title, fem } pour un habitant (null pour une bête ou un index hors monde).
export function plateOf(s, i) {
  if (!s || i == null || i < 0 || i >= s.npcCount) return null;
  const n = getNpc(s, i, N); if (n.bitFlags & (FL.BEAST | 32768)) return null;
  const e = s.ext[i], lv = knowOf(s, i), r = recOf(s, i), side = sideOfRec(r), fem = deriveNpcLook.sexOf(n, e) === 1;
  const me = s.playerIdx >= 0 ? getNpc(s, s.playerIdx, P) : null, fame = lv && me && s.w && s.w.rn ? fameAt(s, i, me.gridX, me.gridY) : null; // un surnom connu là où se tient le héros (renown.js)
  const al = lv ? '' : heardAlias(s, i); // le nom d'emprunt qu'il t'a donné, tant que tu ne sais pas le vrai (reserve_say.js)
  return { known: lv > 0 || !!al, lv, name: lv ? nameOf(n, e) : al, side, title: r && r[2] ? titleOf(r[2], fem) : fame ? fame.ep : '', fem };
}

export const sideClass = (side) => (side < 0 ? 'foe' : side > 0 ? 'ally' : '');

// Index du PNJ porté par un mesh (anim3d pose userData.entityId ; state.spawn donne entityId = index + 1).
export const idxOfMesh = (m) => (m && m.userData && m.userData.entityId ? (m.userData.entityId | 0) - 1 : -1);

// Hauteur monde juste au-dessus des cheveux (ou du chapeau) du mesh : l'os Head du LOD affiché (matrice de l'image d'avant), sinon la
// taille du modèle. Le prénom s'y pose, la parole juste au-dessus.
plateOf.headY = (m) => plateOf.head(m, H).y;
plateOf.head = (m, o) => { // le même point, avec sa place au sol : la tête d'un assis, d'un couché, d'un penché n'est pas au-dessus de ses pieds
  const u = m.userData || {}, R = u.rig, L = R && R.lods && R.lods[R.cur], k = u.look ? u.look.height || 1 : 1;
  const b = L && (L.hdB || (L.hdB = L.root.getObjectByName('Head'))), e = b && b.matrixWorld.elements;
  if (e) { o.x = e[12]; o.y = e[13] + 0.26 * k; o.z = e[14]; } else { o.x = m.position.x; o.y = m.position.y + 1.9 * k; o.z = m.position.z; }
  return o;
};
const H = {};
