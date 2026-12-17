// www/src/climb_cog.js — Le poids du grimpeur (rendu, après le mixer, autour de climb_ik.js ; LOD0 seul). Avant qu'un membre lâche sa
// prise, le bassin glisse vers les trois appuis qui restent (jusqu'à 12 cm de côté, 4 cm vers la paroi) et y reste tant que le membre
// cherche : c'est le transfert de poids qui rend la grimpe crédible. Les bras ne montent jamais au-delà de 135° : le buste se cambre
// (25° au plus, Spine + Chest) pour donner l'allonge, puis l'épaule est bornée. Le souffle (u.cbR, climb_fx.js) se voit : sous la
// moitié, les avant-bras tremblent (9-12 Hz) et le bassin descend ; sous 35 %, pieds posés, une main lâche et se secoue le long du corps
// (0,9 s, une fois toutes les 4 s, l'autre ensuite) ; sous 15 %, la poitrine halète et le front se pose contre la paroi.
import './climb_ik.js'; // ses crochets d'abord : on s'y enchaîne (le reste se pose avant et après les membres sur les prises)
import * as THREE from '../vendor/three.module.min.js';
import { ANIM_HOOKS } from './anim_blend.js';
import { twoBone } from './climb_ik.js';
import { addOf, addTurn, addUndo } from './rig_add.js';
import { spring } from './hit_read.js';
import { hash2D } from './state.js';

export const COG = Object.freeze({ side: 0.12, wall: 0.04, w: 12, z: 0.9, lean: 0.44, sh: 2.36, low: 0.04, trem: [0.01, 0.035], hz: [9, 12], shake: [0.15, 0.5, 0.25], every: 4, tired: 0.5, shk: 0.35, spent: 0.15 });
const NAMES = ['Hips', 'Spine', 'Chest', 'Neck', 'Head', 'UpperArm_L', 'LowerArm_L', 'Hand_L', 'UpperArm_R', 'LowerArm_R', 'Hand_R'], SD = ['_L', '_R'], UP = new THREE.Vector3(0, 1, 0), TAU = Math.PI * 2;
const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3(), vO = new THREE.Vector3(), vN = new THREE.Vector3(), vT = new THREE.Vector3(), vP = new THREE.Vector3();
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function stOf(u) { return u.cogS || (u.cogS = { s: new Float32Array(4), c: [0, 0], ln: 0, t: 0, sj: 0, sk: -1, sn: 2, f: COG.hz[0] + ((hash2D(u.entityId | 0, 5, 0xC06) >>> 0) % 300) / 100 }); }
// Élévation du bras j (rad, 0 = pendant) vers le point P, dans le repère du buste.
function elev(T, j, P) {
  T.b['UpperArm' + SD[j]].getWorldPosition(vA); T.b.Chest.getWorldPosition(vB); T.b.Neck.getWorldPosition(vC);
  vC.sub(vB).normalize(); vB.copy(P).sub(vA); if (vB.lengthSq() < 1e-6) return 0; return Math.acos(Math.max(-1, Math.min(1, -vB.normalize().dot(vC))));
}

// Le bassin vers les appuis tenus ; le buste qui donne l'allonge ; la main qui lâche pour se secouer (avant climb_ik).
function before(R, L, u, dt, G, T, S) {
  const M = G.L && G.L.m, k = R.flow && R.flow.rest ? R.flow.rest.k : 1, r = u.cbR ?? 1; if (!M) return;
  let ax = 0, an = 0, hx = 0, hn = 0, move = 0;
  for (let j = 0; j < 4; j++) { const p = G.P[j], x = vT.copy(p).dot(vO); ax += x; an++; if (M[j].t >= 1) { hx += x; hn++; } else move = 1; }
  const tx = move && hn ? Math.max(-COG.side, Math.min(COG.side, hx / hn - ax / an)) * k : 0, tz = move ? -COG.wall * k : 0;
  const s = S.s; s[0] = S.c[0] - tx; spring(s, COG.w, COG.z, dt, 0); S.c[0] = tx + s[0]; s[2] = S.c[1] - tz; spring(s, COG.w, COG.z, dt, 2); S.c[1] = tz + s[2];
  const H = T.b.Hips; H.getWorldPosition(vP).addScaledVector(vO, S.c[0]).addScaledVector(vN, S.c[1]); vP.y -= COG.low * k * sm(COG.tired, 0.1, r); // fatigué : plus bas
  if (!T.pOn) { T.p0 = (T.p0 || new THREE.Vector3()).copy(H.position); T.pOn = true; } H.parent.worldToLocal(vP); H.position.copy(vP); T.p1 = (T.p1 || new THREE.Vector3()).copy(H.position);
  H.updateWorldMatrix(true, true);
  let need = 0; for (let j = 0; j < 2; j++) { const w = G.w[0] * G.wl[j]; if (w > 0.3) need = Math.max(need, (elev(T, j, G.P[j]) - COG.sh + 0.03) * w); }
  S.ln += (Math.min(COG.lean, Math.max(0, need)) - S.ln) * Math.min(1, dt * 8);
  if (S.ln > 1e-3) { addTurn(T, 'Spine', vO, 0.4 * S.ln); addTurn(T, 'Chest', vO, 0.6 * S.ln); H.updateWorldMatrix(false, true); } // cambré : le haut du corps s'écarte, l'épaule a sa marge
  S.t += dt; const feet = G.w[1] > 0.9 && M[2].t >= 1 && M[3].t >= 1, idle = M[0].t >= 1 && M[1].t >= 1; // secouer une main : pieds posés, mains tenues
  if (S.sk < 0 && r < COG.shk && feet && idle && S.t >= S.sn) { S.sj ^= 1; S.sk = 0; S.sn = S.t + COG.every; }
  G.wl[0] = G.hw ? G.hw[0] : 1; G.wl[1] = G.hw ? G.hw[1] : 1; // main lâchée d'une glissade (climb_grip.js)
  if (S.sk >= 0) { const p = (S.sk += dt), a = COG.shake; G.wl[S.sj] = p < a[0] ? 1 - p / a[0] : p < a[0] + a[1] ? 0 : Math.min(1, (p - a[0] - a[1]) / a[2]); if (p >= a[0] + a[1] + a[2]) S.sk = -1; }
}

// Après climb_ik : bras secoué, épaule bornée à 135°, tremblement des avant-bras, souffle, front contre la paroi.
function after(R, L, u, dt, G, T, S) {
  const r = u.cbR ?? 1, C = L.climb;
  const sw = S.sk >= 0 ? 1 - G.wl[S.sj] : 0;
  if (sw > 0.01 && C && C.ok) { // le bras pend le long du corps, la main se secoue
    const j = S.sj; T.b['UpperArm' + SD[j]].getWorldPosition(vT); vT.addScaledVector(UP, -0.5).addScaledVector(vO, (j ? 1 : -1) * 0.1).addScaledVector(vN, 0.1);
    twoBone(C, j, vT, vN, sw, sw); for (const nm of C.on) C.q1[nm].copy(C.b[nm].quaternion);
    addTurn(T, 'Hand' + SD[j], vO, 0.45 * sw * Math.sin(S.t * TAU * 6));
  }
  for (let j = 0; j < 2; j++) {
    const U = T.b['UpperArm' + SD[j]], K = T.b['LowerArm' + SD[j]]; K.getWorldPosition(vP); const e = elev(T, j, vP) - COG.sh;
    if (e > 0.01) { vA.copy(vP).sub(U.getWorldPosition(vB)).normalize(); T.b.Neck.getWorldPosition(vC).sub(T.b.Chest.getWorldPosition(vT)).normalize().negate(); vT.crossVectors(vA, vC); if (vT.lengthSq() > 1e-6) addTurn(T, 'UpperArm' + SD[j], vT.normalize(), e); }
  }
  const kt = sm(COG.tired, 0.1, r), kb = sm(COG.tired, 0, r), ks = sm(COG.spent, 0.05, r);
  if (kt > 0) for (let j = 0; j < 2; j++) if (!(sw > 0.01 && j === S.sj)) addTurn(T, 'LowerArm' + SD[j], vO, (COG.trem[0] + (COG.trem[1] - COG.trem[0]) * kt) * Math.sin(S.t * TAU * S.f + j * 1.7));
  const br = Math.sin(S.t * TAU * (0.6 + 0.5 * kb)); addTurn(T, 'Chest', vO, (0.012 + 0.03 * kb) * br); // le souffle soulève la poitrine
  if (ks > 0) addTurn(T, 'Head', vO, -0.2 * ks); // à bout : le front contre la paroi (body_clear.js l'en garde dehors)
}

function undoHips(T) { if (!T || !T.pOn) return; const H = T.b.Hips; if (H.position.equals(T.p1)) H.position.copy(T.p0); T.pOn = false; }

const pre = ANIM_HOOKS.climbPre, post = ANIM_HOOKS.climbPost;
ANIM_HOOKS.climbPre = (R, L) => { addUndo(L.cogT); undoHips(L.cogT); if (pre) pre(R, L); };
ANIM_HOOKS.climbPost = (R, L, u, dt, mesh) => {
  const G = u.grip, on = !!G && G.w[0] + G.w[1] > 0.01 && !!G.wl && !u.beast;
  if (!on) { if (post) post(R, L, u, dt, mesh); return; }
  const T = addOf(L, 'cogT', NAMES), S = stOf(u); if (!T.b.Hips || !T.b.Neck) { if (post) post(R, L, u, dt, mesh); return; }
  vN.copy(G.n); vO.crossVectors(UP, vN).normalize(); // vN : hors de la paroi ; vO : à droite du grimpeur
  before(R, L, u, dt, G, T, S); if (post) post(R, L, u, dt, mesh); after(R, L, u, dt, G, T, S);
};
