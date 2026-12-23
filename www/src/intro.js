// www/src/intro.js — Création dans le monde vivant, côté jeu. Le monde tourne déjà (les gens vaquent, le jour se lève) ; la caméra
// serre le héros et tourne lentement autour de lui, décalée pour laisser le volet de création à droite. Tant que le volet est
// ouvert : le héros ne bouge pas, ses besoins sont figés, rien n'est sauvegardé (main.js). Un danger qui approche referme le volet.
import { getNpc, setNpc } from './state.js'; import { freeBody } from './body_reap.js';
import { dressHero } from './hero_start.js';
import { setZoomTier } from './gfx_camera.js';
import { closeEyes } from './wake_view.js';

const N = {}, SHIFT = 2.4, ZOOM = 2.05, PITCH = 0.5; // décalage du regard (m) et gros plan pendant la création

export function introStart(app) {
  const s = app.state, n = getNpc(s, s.playerIdx, N);
  app.creating = { hunger: n.hunger, thirst: n.thirst, fatigue: n.fatigue, cold: n.cold, t: 0 };
  if (typeof document !== 'undefined') document.body.classList.add('creating');
  return app.creating;
}

export function stepIntro(app, dt) { // par image : cadrage du portrait vivant
  const c = app.ctx && app.ctx.cam, k = app.creating; if (!k) return;
  k.t += dt;
  if (c) {
    const e = Math.min(1, dt * 3); c.zoomT = ZOOM; c.pitchT = PITCH; c.idle = 0; c.yawT += dt * 0.06;
    c.panX += (Math.cos(c.yaw) * SHIFT - c.panX) * e; c.panZ += (-Math.sin(c.yaw) * SHIFT - c.panZ) * e;
  }
  if (app.state.combat && app.intro && app.intro.close) app.intro.close(); // on vous réveille : la création se referme d'elle-même
}
stepIntro.tick = (app) => { const k = app.creating; if (k) setNpc(app.state, app.state.playerIdx, { hunger: k.hunger, thirst: k.thirst, fatigue: k.fatigue, cold: k.cold }); }; // après chaque pas de simulation

// Applique la fiche au vrai héros et refait son modèle (même chemin que tout PNJ : npc_look lit ext.look / ext.sex).
export function introRestyle(app, hero, rebuild) {
  const s = app.state, ctx = app.ctx; dressHero(s, hero);
  const id = getNpc(s, s.playerIdx, N).entityId, old = ctx && ctx.entityMeshes.get(id);
  if (!old) return null;
  ctx.scene.remove(old); freeBody(old); ctx.entityMeshes.delete(id); rebuild(app); // chaque essai de la création rend le corps d'avant (body_reap.js)
  const m = ctx.entityMeshes.get(id); if (m) { m.position.copy(old.position); m.rotation.y = old.rotation.y; }
  return m;
}

export function introEnd(app, hero, rebuild) {
  if (!app.creating) return false;
  if (hero) introRestyle(app, hero, rebuild);
  app.creating = null;
  if (typeof document !== 'undefined') document.body.classList.remove('creating');
  if (app.ctx && app.ctx.cam) { setZoomTier(app.ctx, 1); app.ctx.cam.pitchT = 0.72; app.ctx.cam.idle = 99; } // la caméra reprend sa hauteur de jeu
  const pm = app.ctx && app.ctx.entityMeshes.get(getNpc(app.state, app.state.playerIdx, N).entityId); closeEyes(app, { pm }); // l'histoire commence : il ouvre les yeux (wake_view.js)
  app.hint = app.state.settings.hint || ''; app.hintT = app.state.tick + 150; // la phrase du réveil, quinze secondes (les yeux s'ouvrent d'abord), puis les micro-indices
  return true;
}
