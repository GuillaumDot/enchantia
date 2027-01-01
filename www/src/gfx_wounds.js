// www/src/gfx_wounds.js — Les marques à l'écran (rendu seul) : uniformes des humains riggés (gfx_marks.markView, programme des habits
// partagé), sang sur le pelage des bêtes (matériau cloné une fois pour la bête touchée, même programme : gfx_surface lit uMkB/uMkC),
// boiterie du héros quand une jambe est entaillée, et répliques de ceux qui remarquent (événements 'noticed' de wound_seen.js).
// 0 draw call ni programme de plus ; mis à jour 4 fois par seconde pour les êtres visibles.
import * as THREE from '../vendor/three.module.min.js';
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { marksOf, limpOf, hourOf, MARK } from './wounds.js';
import { markView } from './gfx_marks.js';
import { showBark } from './npc_barks.js';
import { talkNotice } from './npc_talk.js';
import { lgdTint } from './gfx_lgd.js';

const FL = MATH_CAPS.FLAGS, N = {}, M = {}, _b = new THREE.Box3(), _q = new THREE.Box3(), _s = new THREE.Vector3(), _c = new THREE.Vector3();
export const LINES = Object.freeze({ // répliques de repli (clé = genre de réaction) : sur le héros, la parole des PNJ passe d'abord (SEEN)
  suspect: ['Halte. D\'où vient ce sang ?', 'Ce sang-là n\'est pas le tien. Explique-toi.', 'Un mort aujourd\'hui, et te voilà couvert de sang…'],
  blood_guard: ['Du sang sur tes habits. Je t\'ai à l\'œil.', 'Va te laver avant de traîner en ville.', 'Pas d\'histoires ici, compris ?'],
  heal: ['Ne bouge pas, je te panse.', 'Que la flamme referme cette plaie.'],
  heal_call: ['Viens au temple, cette plaie doit être soignée.', 'Approche, que je voie cette blessure.'],
  fear: ['Par les dieux… tout ce sang !', 'N\'approche pas !', 'Qu\'est-ce que tu as fait ?'],
  guard_care: ['Tu saignes. Va voir le prêtre.', 'Sale blessure. Le temple est par là.'],
  worry: ['Tu saignes ! Il faut panser ça.', 'Ça a l\'air grave… assieds-toi.', 'Tu es pâle comme la mort.'],
  limp: ['Tu boites… une mauvaise chute ?', 'Ménage cette jambe.'],
  rags: ['Montre d\'abord que tu peux payer.', 'Pas de crédit pour les guenilles.'],
  scar: ['Belle balafre. Une histoire, sans doute.', 'Ce visage en a vu d\'autres.'],
  prey: ['Une proie qui boite…', 'Du sang… suivons la trace.', 'Celle-là, on la cueille sans peine.'],
  mate_heal: ['Tiens bon, j\'ai un bandage.', 'Laisse-moi panser ça.']
});
const SCAR_FR = ['au torse', 'au visage', 'au bras gauche', 'au bras droit', 'à la jambe gauche', 'à la jambe droite'];

function wfx(app) { return app.wfx || (app.wfx = { t: 0 }); }
const toast = (app, msg) => { const t = app.hud && app.hud.toast; if (!t) return; t.textContent = msg; t.classList.add('on'); clearTimeout(app.wfxT); app.wfxT = setTimeout(() => t.classList.remove('on'), 3200); };

// Sang sur une bête : matériaux clonés une fois par pièce (même onBeforeCompile, même clé de programme), uniformes propres à la bête.
// Repris à chaque mise à jour : le modèle .glb arrive après la silhouette de repli, et la tache se cale sur ce qui se voit.
const shown = (o, root) => { for (let x = o; x && x !== root; x = x.parent) if (!x.visible) return false; return true; };
function beastUniforms(mesh) {
  const u = mesh.userData, U = u.wMk || (u.wMk = { uMkB: { value: new THREE.Vector4() }, uMkC: { value: new THREE.Vector4() }, uMkT: { value: new THREE.Vector4(0, 0, 0, 0) } });
  _b.makeEmpty();
  mesh.traverse((o) => {
    if (!o.isMesh || !shown(o, mesh)) return;
    const g = o.geometry; if (g && g.attributes.position) { if (!g.boundingBox) g.computeBoundingBox(); o.getWorldScale(_s); _q.copy(g.boundingBox); _q.min.multiply(_s); _q.max.multiply(_s); _b.union(_q); }
    if (o.userData.wMkU === U) return;
    const one = (m) => {
      if (!m) return m;
      const c = m.clone(), prev = m.onBeforeCompile, key = m.customProgramCacheKey ? m.customProgramCacheKey() : '';
      c.onBeforeCompile = (sh, r) => { prev.call(m, sh, r); sh.uniforms.uMkB = U.uMkB; sh.uniforms.uMkC = U.uMkC; sh.uniforms.uMkT = U.uMkT; };
      c.customProgramCacheKey = () => key;
      return c;
    };
    o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material); o.userData.wMkU = U;
  });
  if (!_b.isEmpty()) { _b.getCenter(_c); _b.getSize(_s); U.uMkC.value.set(_c.x, _c.y, _c.z, Math.max(_s.x, _s.z)); }
  return U;
}

function beastView(s, i, mesh) {
  const e = s.ext[i], m = marksOf(e, M), n = getNpc(s, i, N), bleed = n.injuryFlags & 32;
  let flank = bleed ? 2 : 0, muzzle = m.blood[1]; for (let z = 0; z < 6; z++) if (z !== 1) flank = Math.max(flank, m.blood[z]);
  const tint = lgdTint(n, e); if (!flank && !muzzle && !mesh.userData.wMk && !tint) return; // une bête légendaire porte sa robe (gfx_lgd.js), blessée ou non
  const U = beastUniforms(mesh); if (tint) U.uMkT.value.copy(tint); const fresh = bleed ? 1 : m.t ? Math.max(0, Math.min(1, 1 - (hourOf(s) - m.t) / MARK.fresh)) : 0;
  const side = (hash2D(n.entityId | 0, 3, 7) & 1) ? 1 : -1;
  U.uMkB.value.set(flank * side, muzzle, fresh, Math.max(1, s.settings.gore | 0));
}

// Chaque image (main.frame, à côté de combat_fx.stepBodyFx) : 4 fois par seconde, les marques des êtres visibles.
export function stepWoundFx(app, dt) {
  const F = wfx(app), s = app.state, ctx = app.ctx; if (!s || !ctx || !ctx.entityMeshes) return 0;
  if ((F.t -= dt) > 0) return 0; F.t = 0.25;
  let k = 0;
  for (const [id, mesh] of ctx.seen || ctx.entityMeshes) {
    const i = id - 1; if (i < 0 || i >= s.npcCount || !mesh.visible) continue;
    const u = mesh.userData, n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE)) continue;
    if (u.look && u.look.mk) { markView(s, i, u.look.mk); k++; }
    else if (n.bitFlags & FL.BEAST) { beastView(s, i, mesh); k++; }
    if (i === s.playerIdx) { // le héros boite d'une jambe entaillée (les PNJ : life_anim.applyLifeAnim)
      const e = s.ext[i];
      if (limpOf(e)) { u.hurt = true; u.wLimp = 1; } else if (u.wLimp) { u.wLimp = 0; u.hurt = !!(e && e.bone & 12) || undefined; }
    }
  }
  return k;
}

stepWoundFx.coat = (mesh, tint) => { beastUniforms(mesh).uMkT.value.copy(tint); }; // la robe seule (planche : tools/pw/beings.mjs --legends)

// Réaction -> ce qui se voit (wound_seen.js) : la réplique vient alors de la parole des PNJ (npc_talk.talkNotice.wound), au ton du
// métier de celui qui parle. La peur, le soin, la proie gardent leur réplique : c'est la réaction elle-même qui parle.
const SEEN = { suspect: ['other'], blood_guard: ['blood', 'stain'], worry: ['cut', 'blood'], guard_care: ['cut', 'band'], heal_call: ['cut'], limp: ['limp'], scar: ['scar'], rags: ['torn'] };
function lineOf(s, e, pool) {
  if (e.idx === s.playerIdx) for (const k of SEEN[e.k] || []) { const t = talkNotice.wound(s, e.by, k); if (t) return t; }
  return pool[(hash2D(e.by, e.tick | 0, 11) >>> 0) % pool.length];
}
// Chaque lot d'événements du cœur (main.onEvents) : répliques de ceux qui remarquent, cicatrices et soins du héros.
export function feedWoundFx(app, ev) {
  const s = app.state, ctx = app.ctx, p = s.playerIdx; let k = 0;
  for (const e of ev) {
    if (e.t === 'noticed') {
      const pool = LINES[e.k], mesh = ctx.entityMeshes.get(e.by + 1); if (!pool || !(e.idx === p ? showBark.there(mesh) : mesh && mesh.visible)) continue;
      showBark(ctx.barks, mesh, lineOf(s, e, pool), e.k === 'prey', 0, e.idx); mesh.userData.talkT = 2.4; k++;
    } else if (e.t === 'mark' && e.idx === p) {
      if (e.k === 'scar') { toast(app, 'Une cicatrice ' + SCAR_FR[e.z] + ', pour toujours.'); k++; }
      else if (e.k === 'mended') { toast(app, e.n > 1 ? e.n + ' accrocs recousus.' : 'Accroc recousu.'); k++; }
    } else if (e.t === 'care' && e.d === p && (e.k === 'priest' || e.k === 'mate')) { toast(app, e.k === 'priest' ? 'Le prêtre panse ta plaie.' : 'On te panse.'); k++; }
  }
  return k;
}
