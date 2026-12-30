// www/src/gfx_ghost.js — Les morts rendus visibles (côté rendu) : la silhouette d'un mort apparu (ghosts.js) devient une lueur
// pâle et translucide qui vacille, rouge sombre quand il se dresse contre le héros ; sans ombre portée ; il se relève s'il gisait.
// Vu de près (ghost_float) : il flotte (pieds sans appui), gestes au ralenti (anim_sim), les yeux sur le héros sans jamais les détourner,
// et la pose de sa mort le reprend 0,4 s toutes les 10 à 20 s (règles : mob_life.js).
// Là où un mort de la partie attend sa tombe, ses os restent par terre jusqu'à ce qu'on l'enterre. Appelé chaque image par
// gfx_world.stepWorldGfx ; trois matières partagées, rien d'alloué dans la boucle.
import * as THREE from '../vendor/three.module.min.js';
import { getNpc } from './state.js';
import { MATH_CAPS } from './data_world.js';
import { getAssetSync } from './asset_manifest.js';
import { playAction } from './anim3d.js';
import { ghostsOf, liveGhosts, G, ST } from './ghosts.js';
import { groundSmooth } from './loco.js'; // hauteur d'une case, exacte même hors de la fenêtre du relief
import { holdLook } from './body_focus.js';
import { flowPlay } from './anim_flow.js';
import { MOB2, floatAt, glitchGap } from './mob_life.js';

const FL = MATH_CAPS.FLAGS, N = {}, FAR = 34;
const groundY = (ctx, x, y) => { const h = ctx.hmap ? groundSmooth.cell(ctx.hmap, x, y) : 0; return Number.isFinite(h) ? h : 0.1; };

function mats(ctx) {
  if (ctx.ghostMats) return ctx.ghostMats;
  const m = (c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending, fog: true });
  return (ctx.ghostMats = { calm: m(0x46658f), hot: m(0x8f3a30), veil: m(0x5a6f86) }); // veil : discerné par un œil doué, à peine là
}

function dress(mesh, mat) { // toutes les pièces passent à la matière spectrale (le modèle riggé peut arriver après coup : refait de temps en temps)
  mesh.traverse((o) => { if (o.isMesh && o.material !== mat) { o.material = mat; o.castShadow = false; o.receiveShadow = false; } });
}

function state(ctx) { return ctx.ghosts || (ctx.ghosts = { seen: new Set(), was: new Set(), bones: new Map(), t: 0, f: 0 }); }

export function stepGhostGfx(ctx, s, p, dt) {
  const st = state(ctx), M = mats(ctx), L = liveGhosts(s); st.t += dt; st.f++;
  const k = 0.62 + Math.sin(st.t * 2.3) * 0.14 + Math.sin(st.t * 7.1) * 0.06; M.calm.opacity = k; M.hot.opacity = Math.min(1, k + 0.15); M.veil.opacity = k * 0.4;
  const now = st.seen, was = st.was, hero = p && ctx.entityMeshes ? ctx.entityMeshes.get(p.entityId) : null; now.clear();
  for (const [i] of L) {
    const n = getNpc(s, i, N), mesh = ctx.entityMeshes && ctx.entityMeshes.get(n.entityId); if (!mesh) continue;
    const u = mesh.userData, hot = !!(n.bitFlags & FL.ALIVE), gv = (s.ext[i] && s.ext[i].gv) | 0, look = hot ? 2 : gv; now.add(mesh);
    u.keepVisible = gv > 0 || hot; u.ghost = 1; // il se tient coi : invisible pour qui n'a pas le don (ghost_mind.shows)
    if (!u.spectral || u.ghostLook !== look || (st.f + i) % 30 === 0) { dress(mesh, hot ? M.hot : gv === 2 ? M.calm : M.veil); u.ghostLook = look; }
    if (!u.spectral || u.anim === 'die' || u.anim === 'down') { playAction(mesh, 'idle'); u.spectral = true; }
    if (u.lodNear !== false) haunt(mesh, u, n.entityId | 0, st.t, dt, hero);
  }
  for (const mesh of was) if (!now.has(mesh)) { const u = mesh.userData; u.keepVisible = false; u.ghost = 0; u.spectral = false; if (u.ghL) { u.lift = 0; u.ghL = 0; } if (u.ghO > 0 && u.rig && u.rig.flow) { u.ghO = 0; flowPlay.cut(u.rig.flow, 0.2); u.rig.flow.dead = false; } } // dissipé : la case dort
  st.seen = was; st.was = now;
  if (st.f % 20 === 0) bones(ctx, st, s, p);
  return L.size;
}

function haunt(m, u, seed, t, dt, hero) { // il flotte, fixe le héros, et la pose de sa mort revient par instants
  u.lift = floatAt(seed, t); u.ghL = 1; // loco.js : le corps monte, foot_plant lâche les pieds
  if (hero && hero !== m && (u.ghT = (u.ghT || 0) - dt) <= 0) { u.ghT = 1; holdLook(m, { m: hero, sec: 1.6, pri: 2 }); }
  const R = u.rig, F = R && R.flow; if (!F) return;
  if (u.ghO > 0) { if ((u.ghO -= dt) <= 0) { flowPlay.cut(F, 0.2); F.dead = false; } return; }
  if (u.ghW === undefined) u.ghW = glitchGap(seed, (u.ghN = 0));
  if ((u.ghW -= dt) > 0 || (F.act && !F.act.out)) return; // pas au milieu d'un autre geste
  const e = R.play(m, 'death_fall_' + (1 + ((seed + u.ghN) % 3))); u.ghW = glitchGap(seed, ++u.ghN);
  if (e && e.D) { e.rate = e.D.d / (MOB2.ghost.gd * 0.75); u.ghO = MOB2.ghost.gd; } else F.dead = false;
}

stepGhostGfx.haunt = haunt; // pour la suite de tests

function bones(ctx, st, s, p) { // les os d'un mort de la partie restent là où il est tombé, tant qu'on ne l'a pas enterré
  const keep = new Set();
  for (const r of ghostsOf(s).g) {
    if (r[G.SRC] < 0 || r[G.ST] === ST.CORPSE || Math.abs(r[G.X] - p.gridX) > FAR || Math.abs(r[G.Y] - p.gridY) > FAR) continue;
    keep.add(r[G.ID]); if (st.bones.has(r[G.ID])) continue;
    const o = getAssetSync('corpse_stage3'); if (!o) continue;
    o.position.set(r[G.X] * 2 + 0.6, groundY(ctx, r[G.X], r[G.Y]), r[G.Y] * 2 + 0.4); o.rotation.y = (r[G.ID] * 2.399) % 6.283; ctx.scene.add(o); st.bones.set(r[G.ID], o);
  }
  for (const [id, o] of st.bones) if (!keep.has(id)) { ctx.scene.remove(o); st.bones.delete(id); }
}
