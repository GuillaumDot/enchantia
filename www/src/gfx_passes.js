// www/src/gfx_passes.js — Passes de rendu d'une image et économies par image (60 FPS iPhone).
// 1) Scène, puis silhouettes X-Ray (alliés / ennemis / interactifs) seulement pour les calques réellement présents à l'écran.
// 2) Les matrices du monde ne sont calculées qu'une fois par image : les passes X-Ray réutilisent celles de la scène.
// 3) Les lumières sont vues par tous les calques : sinon leur compte change entre deux passes et Three.js réévalue le programme
//    de chaque matériau à chaque image (≈ 250 Ko d'allocations par image mesurés).
// 4) Un être hors champ (masqué) ne recalcule plus ses matrices ni celles de ses os : ~19 000 nœuds sur 20 000 étaient dans ce cas.
import * as THREE from '../vendor/three.module.min.js';
import { createXRaySilhouetteMaterial } from './gfx_materials.js';
import { sendBones } from './gfx_send.js'; // avant BONES : le calcul des os passe par lui

const XRAY_DEF = { xray_ally: [0x6fb3ff, 0.75], xray_enemy: [0xff4a3a, 0.78], xray_interactive: [0xf0c060, 0.7] }, XRAY_MIN = 0.7; // silhouettes presque pleines : jamais « fantômes »
const XRAY_BITS = [2, 4, 16], UPDATE = THREE.Object3D.prototype.updateMatrixWorld, BONES = THREE.Skeleton.prototype.update;

function xrayMat(hex, op) { // silhouette tirée de 1 m vers la caméra : ni auto-occlusion ni herbes aux pieds (effet fantôme)
  const m = createXRaySilhouetteMaterial(hex, op); // jamais par-dessus un corps : le pochoir écrit par les êtres (drawPasses.solid) l'arrête
  Object.assign(m, { stencilWrite: true, stencilWriteMask: 0, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.KeepStencilOp });
  m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nmvPosition.z += 1.; gl_Position = projectionMatrix * mvPosition;'); };
  return m;
}

export function createXray(ctx) { // combat_text_styles.json (Grok) : xray_ally / xray_enemy / xray_interactive, sinon défauts
  ctx.xray = [xrayMat(...XRAY_DEF.xray_ally), xrayMat(...XRAY_DEF.xray_enemy), xrayMat(...XRAY_DEF.xray_interactive)];
  if (typeof fetch === 'undefined') return ctx.xray;
  fetch('./assets/combat_text_styles.json').then((r) => (r.ok ? r.json() : null)).then((j) => {
    if (!j) return;
    ['xray_ally', 'xray_enemy', 'xray_interactive'].forEach((k, i) => {
      const v = j[k]; if (!v) return;
      const mat = ctx.xray[i]; mat.color.set(typeof v === 'string' ? v : v.color || mat.color);
      if (typeof v === 'object' && v.opacity != null) mat.opacity = Math.max(XRAY_MIN, +v.opacity);
    });
  }).catch(() => {});
  return ctx.xray;
}

function lazyWorld(force) { if (this.visible && !this.userData.rest) UPDATE.call(this, force); } // masqué, ou au repos au fond d'une foule : ni lui ni ses os ne sont recalculés
export function sleepWhenHidden(mesh) { mesh.updateMatrixWorld = lazyWorld; return mesh; }
// Un groupe bâti sur place et jamais déplacé (maisons, remparts, clôtures d'un bourg : 340 nœuds sur 760 vus) : ses matrices sont faites une fois, à la pose.
const STILL = () => {}; sleepWhenHidden.still = (g) => { g.updateMatrixWorld(true); g.updateMatrixWorld = STILL; return g; };
// Tout un bourg devant le roi : passé les premiers rangs (u.thin, npc_life.js), un corps n'a plus d'ombre portée et garde ses os d'une pose à l'autre
// tant qu'il ne marche pas. tk : posé à cette image ; tout lui est rendu dès qu'il n'est plus de la foule.
function lazyBones() { if (!this.own.rest) BONES.call(this); }
sleepWhenHidden.crowd = (mesh, u, tk, k) => {
  if (!u.thin && (u.thk === undefined || u.thk === false)) { u.rest = false; return; }
  if (!mesh.visible || !u.thin) u.seen = 0; else if (tk) u.seen = (u.seen | 0) + 1;
  u.rest = u.seen > 1 && !tk && !u.seat && !((u.spd || 0) > 0.02);
  if (u.thk === u.thin && k % 90) return; u.thk = u.thin;
  mesh.traverse((o) => {
    if (o.skeleton && !o.skeleton.own) { o.skeleton.own = u; o.skeleton.update = lazyBones; }
    if (u.thin && o.castShadow) { o.castShadow = false; o.userData.noSh = 1; } else if (!u.thin && o.userData.noSh) { o.castShadow = true; o.userData.noSh = 0; }
  });
};
// Corps et habits d'un même être : mêmes os, même pose de repos → un seul squelette, donc une seule texture d'os calculée et envoyée par image
// (avant : une par pièce, 80 envois par image dans un bourg). Une pièce à autre pose (homme sur corps de femme) ou à os Cape garde le sien.
const near = (a, b) => { for (let i = 0; i < 16; i++) if (Math.abs(a.elements[i] - b.elements[i]) > 1e-5) return false; return true; };
sleepWhenHidden.oneSkeleton = (root) => {
  const S = []; root.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    const k = o.skeleton, q = S.find((s) => s === k || (s.bones.length === k.bones.length && s.bones.every((b, i) => b === k.bones[i] && near(s.boneInverses[i], k.boneInverses[i]))));
    if (!q) S.push(k); else if (q !== k) { o.skeleton = q; k.dispose(); }
  });
  return S.length;
};

// Dans une cave ou une crypte, le dehors ne se dessine pas : on ne garde que les lumières, ce qui est posé dans la boîte de la pièce et les effets sans place
// à eux (sang, éclats, flammes : userData.below = 1, posé par qui les crée). Tout le reste est masqué le temps de l'image, puis rendu.
const GONE = [], back = (L) => { if (L) for (const o of L) o.visible = true; };
function indoorsOnly(kids, B) {
  GONE.length = 0;
  for (const o of kids) { if (!o.visible || o.isLight || o.userData.below) continue; const p = o.position; if (p.x > B.x0 - 1 && p.x < B.x1 + 1 && p.z > B.z0 - 1 && p.z < B.z1 + 1 && (p.x || p.z) && !o.userData.town && o.name !== 'brume') continue; o.visible = false; GONE.push(o); }
  return GONE;
}

export function drawPasses(ctx) { // ctx.xrayBits : calques X-Ray présents cette image (render3d.renderFrame)
  const r = ctx.renderer, sc = ctx.scene, cam = ctx.camera, kids = sc.children;
  if (ctx.kidCount !== kids.length) { ctx.kidCount = kids.length; for (let i = 0; i < kids.length; i++) if (kids[i].isLight) kids[i].layers.mask = -1; } // nouvelle lumière : tous calques
  r.info.reset(); if (!(ctx.below && ctx.twin && ctx.twin.draw(ctx, kids, ctx.below))) r.clear(); const out = ctx.below ? indoorsOnly(kids, ctx.below) : null; // à la cave : seulement ce qui s'y trouve ; près de la bouche d'une mine, le dehors est déjà dessiné derrière (gfx_twin.js)
  cam.layers.mask = ctx.cine && ctx.cine.bare ? 1 : 33; sendBones.begin(); r.render(sc, cam); // calque 5 (32) : repères de jeu posés au sol (anneaux, trait de visée), effacés pendant un plan de cinéma (gfx_scene.js)
  const bits = ctx.xrayCount ? ctx.xrayBits | 0 : 0;
  if (!bits) { sendBones.end(); back(out); return; }
  sc.matrixWorldAutoUpdate = false; // déjà à jour : la passe de scène vient de les calculer
  for (let i = 0; i < 3; i++) if (bits & XRAY_BITS[i]) { cam.layers.mask = XRAY_BITS[i]; sc.overrideMaterial = ctx.xray[i]; r.render(sc, cam); }
  sc.overrideMaterial = null; sc.matrixWorldAutoUpdate = true; cam.layers.mask = 1; sendBones.end(); back(out);
}
// Un être (corps, habits, ce qu'il tient) écrit 1 au pochoir là où il se dessine : la silhouette d'un autre ne passe plus par-dessus
// lui (combattants serrés, passants : plus de fantôme coloré sur les corps), seulement par-dessus le décor. Réglage d'état GL, sans
// recompiler. Appelé par gfx_grip.js quand la liste des pièces change (modèle riggé arrivé, rhabillé).
drawPasses.solid = (root) => { if (root) root.traverse((o) => { if (!o.isMesh || !o.material) return; for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (!m.stencilWrite) Object.assign(m, { stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp }); }); };
