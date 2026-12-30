// www/src/intro.js — Le monde avant la main du joueur, côté jeu. Deux moments, un seul état (app.creating : ni déplacement, ni sauvegarde) :
//   mode 'new'   le réveil : le rêve est fini (ui_dream.js), il est couché là où il s'éveille (s.start) ; les yeux s'ouvrent, il se relève
//                (wake_view.js), et la main est rendue au joueur (introEnd) ;
//   mode 'rest'  la reprise : le groupe dort, la caméra s'approche, l'heure est retenue (s.sub) ; hold : combat figé, rien ne bouge.
// Pendant ce temps : besoins figés, aucune menace n'engage.
import { getNpc, setNpc } from './state.js'; import { getCell } from './grid.js';
import { REST, party } from './rest.js';
import { startScene } from './start_scene.js';
import { setZoomTier } from './gfx_camera.js';
import { showBark } from './npc_barks.js'; import { lessons } from './lessons.js'; import { stepFollow } from './gfx_cam_follow.js'; import { restView, SWAY } from './gfx_rest.js';

export const INTRO = Object.freeze({ pitch: 0.72, restZoom: 2.1, restPitch: 0.5, restRoom: -2.2, sway: 0.4, settle: 9 }); // vue des dormeurs (de près, à droite des trois mots), balancement (rad/s), s pendant lesquelles le décor finit d'arriver
const N = {}, CELL = 2, body = (on) => { if (typeof document !== 'undefined') document.body.classList.toggle('creating', on); };
const needs = (n) => ({ hunger: n.hunger, thirst: n.thirst, fatigue: n.fatigue, cold: n.cold });

// À appeler avant la première image d'une partie neuve : il est couché, endormi, la caméra tournée vers le lieu.
export function introStart(app) {
  const s = app.state, n = getNpc(s, s.playerIdx, N), a = s.start || {}, c = app.ctx && app.ctx.cam;
  app.creating = { mode: 'new', ...needs(n), t: 0, at: [n.gridX, n.gridY] }; body(true); if (c && a.yaw !== undefined) c.yaw = c.yawT = a.yaw;
  return app.creating;
}
introStart.lie = (app) => nap(app, 'sleep_curled'); // une fois son corps dans le monde (main.buildMeshes)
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
  if (c && k.mode === 'rest' && !k.hold) {
    k.n = (k.n | 0) + 1; if (k.n > 2 && k.t < INTRO.settle && k.t >= (k.next || 0)) { lookAt(app, k, c); k.next = k.t + (k.aim.seen < 1 ? 4 : 0.7); } // au milieu des fourrés, tout le tour est essayé (20 à 100 ms) : rarement
    if (k.view) { const e = 1 - Math.exp(-1.2 * dt); k.view.yaw += (k.aim.yaw - k.view.yaw) * e; k.view.pitch += (k.aim.pitch - k.view.pitch) * e; c.pitchT = k.view.pitch; c.yawT = k.view.yaw + SWAY * Math.sin(k.t * INTRO.sway); }
    frameAt(c, k.at, INTRO.restRoom, dt); c.zoomT = INTRO.restZoom;
  }
}
stepIntro.tick = (app) => { // après chaque pas de simulation
  const k = app.creating, s = app.state; if (!k) return;
  setNpc(s, s.playerIdx, { hunger: k.hunger, thirst: k.thirst, fatigue: k.fatigue, cold: k.cold });
  if (k.mode === 'rest') s.sub = 0; // la minute ne passe pas : on reprend à l'heure où l'on s'est arrêté
};

export function introEnd(app) { // les yeux sont ouverts : il est debout, la main est au joueur
  if (!app.creating) return false; const s = app.state, c = app.ctx && app.ctx.cam;
  s.ext[s.playerIdx].nosac = 1; // zéro sac : les mains et la ceinture (pocket.js)
  app.creating = null; body(false); nap(app, null); s.graceT = s.tick + REST.grace; app.hint = ''; startScene.tracks(s); // convoi : les pas des pillards sont encore frais
  if (c && !s.combat) { setZoomTier(app.ctx, 1); c.pitchT = INTRO.pitch; c.idle = 99; }
  if (s.start && s.start.fate) lessons.start(s); // une vie rêvée : ses souvenirs, puis un geste à la fois
  const M = app.ctx && app.ctx.entityMeshes; if (M && s.start) startScene.words(s).forEach(([i, t], k) => showBark(app.ctx.barks, M.get(getNpc(s, i, N).entityId), t, false, 0.9 + k * 2.5, s.playerIdx)); // celui qui était là quand il a ouvert les yeux
  return true;
}
introEnd.rest = (app) => { // « Reprendre » : rest_open.riseUp fait le reste
  const c = app.ctx && app.ctx.cam; if (!app.creating) return false;
  app.creating = null; app.move = null; app.tapAct = null; body(false); nap(app, null); app.hint = ''; if (c && !app.state.combat) { setZoomTier(app.ctx, 1); c.pitchT = INTRO.pitch; c.idle = 99; }
  return true;
};
