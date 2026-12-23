// www/src/intro.js — Le monde avant la main du joueur, côté jeu. Deux moments, un seul état (app.creating : ni déplacement, ni sauvegarde) :
//   mode 'new'   la création : la caméra tient le lieu où il va arriver (s.start, tiré par la graine), le monde y vit déjà ; lui attend
//                hors du champ. Encart validé : il entre par le bas de l'image, à pied, jusque-là (introEnd puis stepIntro.walk) ;
//   mode 'rest'  la reprise : le groupe dort, la caméra s'approche, l'heure est retenue (s.sub) ; hold : combat figé, rien ne bouge.
// Pendant ce temps : besoins figés, aucune menace n'engage. Un danger qui passe quand même referme l'encart.
import { getNpc, setNpc } from './state.js'; import { getCell } from './grid.js'; import { freeBody } from './body_reap.js';
import { dressHero } from './hero_start.js';
import { entryOf } from './start_sites.js';
import { REST, party } from './rest.js';
import { zoneAt } from './biome.js'; import { startScene } from './start_scene.js';
import { setZoomTier } from './gfx_camera.js';
import { stepFollow } from './gfx_cam_follow.js'; import { restView, SWAY } from './gfx_rest.js';

export const INTRO = Object.freeze({ zoom: 0.85, pitch: 0.72, room: 5.5, eye: 3, walk: 14, restZoom: 2.1, restPitch: 0.5, restRoom: -2.2, sway: 0.4, settle: 9 }); // vue de l'arrivée, m laissés à l'encart, cases au plus vers le repère, s au plus pour entrer ; vue des dormeurs (de près, à droite des trois mots), balancement (rad/s), s pendant lesquelles le décor finit d'arriver
const N = {}, CELL = 2, body = (on) => { if (typeof document !== 'undefined') document.body.classList.toggle('creating', on); };
const needs = (n) => ({ hunger: n.hunger, thirst: n.thirst, fatigue: n.fatigue, cold: n.cold });

// À appeler avant la première image d'une partie neuve : le héros passe hors du champ, la caméra se tourne vers le lieu.
export function introStart(app) {
  const s = app.state, n = getNpc(s, s.playerIdx, N), a = s.start || {}, at = [n.gridX, n.gridY], c = app.ctx && app.ctx.cam;
  const m = a.mark || (a.cart && { x: a.cart[0], y: a.cart[1] }), d = m ? Math.hypot(m.x - at[0], m.y - at[1]) : 0, q = d > 0 && !(a.from && (m.x - at[0]) * (a.from[0] - at[0]) + (m.y - at[1]) * (a.from[1] - at[1]) > 0) ? Math.min(0.5, INTRO.eye / d) : 0, eye = q ? [at[0] + (m.x - at[0]) * q, at[1] + (m.y - at[1]) * q] : at; // la vue tient ensemble le repère et la place où il s'arrêtera ; jamais vers le bas, par où il arrive
  app.creating = { mode: 'new', ...needs(n), t: 0, at, eye }; body(true);
  if (c && a.yaw !== undefined) c.yaw = c.yawT = a.yaw;
  if (a.from) { app.creating.from = a.from; setNpc(s, s.playerIdx, { gridX: a.from[0], gridY: a.from[1], zone: zoneAt(s.seed, a.from[0], a.from[1], n.zone) }); if (c) { c.panX = (eye[0] - a.from[0]) * CELL; c.panZ = (eye[1] - a.from[1]) * CELL; } }
  if (c) { c.zoomT = c.zoomV = INTRO.zoom; c.pitchT = c.pitch = INTRO.pitch; c.room = INTRO.room; }
  return app.creating;
}
introStart.rest = (app, how) => { // reprise : how = rest_open.openRest
  const c = app.ctx && app.ctx.cam, n = getNpc(app.state, app.state.playerIdx, N); app.creating = { mode: 'rest', ...needs(n), t: 0, at: [n.gridX, n.gridY], hold: how === 'fight' }; body(true); nap(app, how === 'fight' ? null : 'sleep_curled');
  if (c && how !== 'fight') { c.zoomT = c.zoomV = INTRO.restZoom * 0.86; c.pitchT = c.pitch = INTRO.restPitch; c.room = INTRO.restRoom; }
  return app.creating;
};

const held = (app) => { const j = app.joy; return !!(j && (j.touch >= 0 || (j.keys && j.keys.size))); }; // le joueur tient le stick ou une touche
const nap = (app, clip) => { const M = app.ctx && app.ctx.entityMeshes; if (M) for (const i of party(app.state)) { const m = M.get(getNpc(app.state, i, N).entityId); if (m) m.userData.nap = clip; } }; // le héros et les siens couchés tant qu'on n'a pas repris (anim3d.autoLocomotion)
const roofed = (s, at) => (getCell(s.grid, at[0], at[1]) >>> 23) & 1; // sous un toit, la vue d'intérieur ouvre déjà les murs
const pals = (s) => party(s).filter((i) => i !== s.playerIdx).map((i) => { const n = getNpc(s, i, N); return [n.gridX, n.gridY]; });
function lookAt(app, k, c) { // le côté d'où rien ne cache les dormeurs : pris d'un coup écran noir, puis suivi en douceur si un arbre arrive après (modèles chargés en route)
  const v = !roofed(app.state, k.at) && restView(app.ctx, k.at, k.aim ? k.aim.yaw : c.yaw, { pitch: INTRO.restPitch, room: INTRO.restRoom, pals: pals(app.state) });
  if (!k.aim || (v && (v.seen === 1 || v.seen > k.aim.seen))) k.aim = v || { yaw: c.yaw, pitch: INTRO.restPitch, seen: 1 };
  if (!k.view) { k.view = { yaw: k.aim.yaw, pitch: k.aim.pitch }; c.yaw = c.yawT = k.view.yaw; c.pitch = c.pitchT = k.view.pitch; }
}
function frameAt(c, at, room, dt) { // tient la case at au centre, décalée de room m vers la gauche de l'écran, où que soit le héros
  stepFollow.glide(c, 'room', room, 3, dt); c.idle = 0;
  c.panX = at[0] * CELL - c.focusX + Math.cos(c.yaw) * c.room; c.panZ = at[1] * CELL - c.focusZ - Math.sin(c.yaw) * c.room;
}

export function stepIntro(app, dt) { // par image, création ou reprise ouverte
  const c = app.ctx && app.ctx.cam, k = app.creating; if (!k) return;
  k.t += dt; app.state.graceT = app.state.tick + REST.grace;
  if (c && k.mode === 'new') frameAt(c, k.eye, INTRO.room, dt);
  else if (c && !k.hold) {
    k.n = (k.n | 0) + 1; if (k.n > 2 && k.t < INTRO.settle && k.t >= (k.next || 0)) { lookAt(app, k, c); k.next = k.t + (k.aim.seen < 1 ? 4 : 0.7); } // au milieu des fourrés, tout le tour est essayé (20 à 100 ms) : rarement
    if (k.view) { const e = 1 - Math.exp(-1.2 * dt); k.view.yaw += (k.aim.yaw - k.view.yaw) * e; k.view.pitch += (k.aim.pitch - k.view.pitch) * e; c.pitchT = k.view.pitch; c.yawT = k.view.yaw + SWAY * Math.sin(k.t * INTRO.sway); }
    frameAt(c, k.at, INTRO.restRoom, dt); c.zoomT = INTRO.restZoom;
  }
  if (k.mode === 'new' && app.state.combat && app.intro && app.intro.close) app.intro.close(); // on vous tombe dessus : la création se referme d'elle-même
}
stepIntro.tick = (app) => { // après chaque pas de simulation
  const k = app.creating, s = app.state; if (!k) return;
  setNpc(s, s.playerIdx, { hunger: k.hunger, thirst: k.thirst, fatigue: k.fatigue, cold: k.cold });
  if (k.mode === 'rest') s.sub = 0; // la minute ne passe pas : on reprend à l'heure où l'on s'est arrêté
};
stepIntro.walk = (app, dt) => { // par image, en jeu : la caméra tient le lieu pendant qu'il y marche ; un doigt, le stick, un combat la rendent
  const E = app.entry; if (!E) return false; const c = app.ctx && app.ctx.cam; E.t += dt; if (c) c.hush = true; // il entre sans voile, même s'il change de région en marchant (gfx_camera.trackTransitions)
  if (!app.move && !held(app) && !E.to.there(app.state)) app.move = E.to; // quelqu'un lui barrait la route : il insiste
  if (app.move !== E.to || app.state.combat || E.t > INTRO.walk || (c && c.n > 0)) { app.entry = null; if (c) { c.hush = false; c.idle = 99; setZoomTier(app.ctx, 1); c.idle = 99; } return false; }
  if (c) frameAt(c, E.eye, 0, dt);
  return true;
};

// Applique la fiche au vrai héros et refait son modèle (même chemin que tout PNJ : npc_look lit ext.look / ext.sex).
export function introRestyle(app, hero, rebuild) {
  const s = app.state, ctx = app.ctx; dressHero(s, hero);
  const id = getNpc(s, s.playerIdx, N).entityId, old = ctx && ctx.entityMeshes.get(id);
  if (!old) return null;
  ctx.scene.remove(old); freeBody(old); ctx.entityMeshes.delete(id); rebuild(app); // chaque essai de la création rend le corps d'avant (body_reap.js)
  const m = ctx.entityMeshes.get(id); if (m) { m.position.copy(old.position); m.rotation.y = old.rotation.y; }
  return m;
}

export function introEnd(app, hero, rebuild) { // « Commencer » : ni noir, ni réveil, ni phrase ; il entre
  const k = app.creating; if (!k) return false;
  if (hero) introRestyle(app, hero, rebuild);
  const s = app.state, i = s.playerIdx, n = getNpc(s, i, N); s.ext[i].nosac = 1; // zéro sac : les mains et la ceinture (pocket.js)
  app.creating = null; body(false); s.graceT = s.tick + REST.grace; app.hint = ''; startScene.tracks(s); // convoi : les pas des pillards sont encore frais
  if (k.from && !s.combat) { const f = entryOf.clear(s, k.at, k.from), m = app.ctx && app.ctx.entityMeshes.get(n.entityId); setNpc(s, i, { gridX: n.gridX = f[0], gridY: n.gridY = f[1] }); if (m) { m.position.x = f[0] * CELL; m.position.z = f[1] * CELL; } } // la rue a vécu : une case d'où la voie est libre
  if (k.at && !s.combat && (n.gridX !== k.at[0] || n.gridY !== k.at[1])) { app.move = { x: k.at[0], y: k.at[1], at: k.at, there: (q) => { const c = getNpc(q, i, N); return c.gridX === k.at[0] && c.gridY === k.at[1]; } }; app.entry = { to: app.move, t: 0, eye: k.eye }; }
  else if (app.ctx && app.ctx.cam) { setZoomTier(app.ctx, 1); app.ctx.cam.idle = 99; }
  return true;
}
introEnd.rest = (app) => { // « Reprendre » : rest_open.riseUp fait le reste
  const c = app.ctx && app.ctx.cam; if (!app.creating) return false;
  app.creating = null; app.move = null; app.tapAct = null; body(false); nap(app, null); app.hint = ''; if (c && !app.state.combat) { setZoomTier(app.ctx, 1); c.pitchT = INTRO.pitch; c.idle = 99; }
  return true;
};
