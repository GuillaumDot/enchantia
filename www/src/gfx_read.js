// www/src/gfx_read.js — La lecture vue dans le monde. Quand le héros ouvre un écrit, la caméra plonge par-dessus son épaule sur la page
// (fil caméra : événement cine_focus read/hold joué par gfx_shots.js ; sans lui, repli doux sur l'orbite de gfx_camera.js), il tient
// l'objet entre ses mains (livre ouvert, rouleau déroulé entre deux bâtons, carte dépliée) et prend la pose qui va avec : penché sur le
// livre, bras tendus pour le rouleau, la carte basse que l'on parcourt des yeux (clips read, read_scroll, read_map de clips_life.js).
// Ce qu'il avait en main (arme, lanterne) est rangé le temps de lire. Fermer rend la vue de jeu telle qu'elle était ; un combat, ou le
// héros déplacé, ferme l'écrit. Le sac (fenêtre qui fige le rendu) est masqué pendant la lecture pour que le plan se voie.
import * as THREE from '../vendor/three.module.min.js';
import { getNpc } from './state.js';
import { playGesture } from './anim_live.js';
import { buildParts } from './gfx_ground_kit.js';
import { boardAt } from './board_spot.js';
import { heightAt } from './relief.js';

const N = {}, C = 2, H = Math.PI / 2, TAU = Math.PI * 2, GEST = { book: 'read', scroll: 'read_scroll', map: 'read_map' };
const DIVE = { p: 1.12, z: 4.4, yaw: 0.45, ms: 1100, back: 700 }; // ~64°, ~5,5 m, trois quarts arrière droit
const BOARD = { h: 1.45, p: 0.62, z: 5, yaw: 0.3, leave: 4.5 }; // milieu des planches (gfx_props) ; repli caméra ; il s'éloigne de plus : on ferme
const COVER = { grim: 0x2a1a2e, chro: 0x6a1e18, cpt: 0x4a3418, abc: 0x2e4a24, jrn: 0x7a5a34 }, PAGE = 0xeee2c4, INK = 0x4a3826, WOOD = 0x7a5430;
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const near = (a, ref) => a + Math.round((ref - a) / TAU) * TAU; // même angle, au tour le plus proche
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const kindOf = (key) => (/^wr_([a-z]+)_/.exec(key) || [])[1] || 'let';
export const formOf = (key) => { if (/^board:/.test(key)) return 'board'; const k = kindOf(key); return k === 'map' ? 'map' : COVER[k] ? 'book' : 'scroll'; };

const lines = (x, w, n, z0, dz) => Array.from({ length: n }, (_, j) => ['box', INK, w * (j % 3 === 2 ? 0.6 : 1), 0.003, 0.008, x, 0.032, z0 + j * dz, 0, 0, 0]);
function parts(form, k) { // la chose tenue, posée à plat (la page regarde +y), le haut de la page vers +z
  if (form === 'book') return [['box', COVER[k] || COVER.cpt, 0.46, 0.02, 0.33, 0, 0, 0, 0, 0, 0], ['box', PAGE, 0.21, 0.03, 0.3, -0.11, 0.02, 0, 0, 0, 0.1], ['box', PAGE, 0.21, 0.03, 0.3, 0.11, 0.02, 0, 0, 0, -0.1],
    ['box', 0x8a7a5a, 0.012, 0.035, 0.3, 0, 0.02, 0, 0, 0, 0], ...lines(-0.11, 0.15, 6, -0.11, 0.04), ...lines(0.11, 0.15, 6, -0.11, 0.04)];
  if (form === 'map') return [['box', 0xe6d2a6, 0.5, 0.006, 0.36, 0, 0.01, 0, 0, 0, 0], ['box', INK, 0.22, 0.004, 0.008, -0.05, 0.016, 0.02, 0, 0.5, 0], ['box', INK, 0.16, 0.004, 0.008, 0.1, 0.016, -0.06, 0, -0.7, 0],
    ['box', 0x8a2a1a, 0.05, 0.004, 0.01, 0.14, 0.017, 0.08, 0, 0.8, 0], ['box', 0x8a2a1a, 0.05, 0.004, 0.01, 0.14, 0.017, 0.08, 0, -0.8, 0], ['box', 0x3a6a8a, 0.08, 0.004, 0.2, -0.18, 0.015, -0.04, 0, 0.3, 0]];
  return [['box', PAGE, 0.34, 0.006, 0.26, 0, 0.01, 0, 0, 0, 0], ['cyl', WOOD, 0.03, 0.31, 0.03, 0.18, 0.015, 0, H, 0, 0], ['cyl', WOOD, 0.03, 0.31, 0.03, -0.18, 0.015, 0, H, 0, 0], ...lines(0, 0.24, 6, -0.09, 0.035)]; // rouleau tenu par ses deux bâtons
}

// Le héros se met à lire « key » ; keep() dit si la lecture dure (la pose est tenue tant qu'elle rend vrai), abort() ferme l'écrit.
// key 'board:<lieu>' : le panneau d'affichage du bourg (ui_board.js) ; il va devant les planches, rien en main, la caméra passe par-dessus
// son épaule sur les feuilles clouées, qui jaillissent du panneau.
export function stageRead(app, key, keep, abort, prev) {
  if (prev) { prev.redo = 1; endRead(prev); } // rouvert pendant qu'il rangeait le précédent : on garde la vue d'avant la première lecture
  const ctx = app && app.ctx, s = app && app.state; if (!ctx || !ctx.entityMeshes || !ctx.scene || typeof requestAnimationFrame === 'undefined') return null;
  const i = s.playerIdx, pm = ctx.entityMeshes.get(getNpc(s, i, N).entityId); if (!pm) return null;
  const form = formOf(key), cam = ctx.cam, B = form === 'board' ? boardAt(+key.slice(6)) : null; if (form === 'board' && !B) return null;
  const T = { pm, form, i, x: pm.position.x, z: pm.position.z, t0: now(), on: 1, hid: [], sock: [], B, lim: B ? BOARD.leave : 1.2 };
  if (B) { T.x = B.x * C; T.z = B.y * C; T.y = heightAt(ctx.grid, B.x, B.y) + BOARD.h; } // ancre : le panneau (il peut marcher jusqu'à lui)
  const ry = B ? Math.atan2(T.x - pm.position.x, T.z - pm.position.z) : pm.rotation.y;
  T.dock = innerWidth > innerHeight * 1.2 ? 0.56 : 0; // page à droite (ui_read.js) : sujet à x = -0,5 de l'écran
  if (s.events) s.events.push(Object.assign(B ? { x: B.x, y: B.y, h: BOARD.h } : { idx: i }, { t: 'cine_focus', k: 3, read: 1, hold: 1, x0: -T.dock, tick: s.tick })); // le fil caméra fait le plan
  const V = B ? BOARD : DIVE;
  if (cam && !cam.cine) { T.save = prev && prev.save && prev.out ? prev.save : { p: cam.pitchT, z: cam.zoomT, y: cam.yawT }; T.a = { p: cam.pitchT, z: cam.zoomT, y: cam.yawT }; T.b = { p: V.p, z: V.z, y: near(ry + Math.PI + V.yaw, cam.yawT) }; }
  if (B) playGesture(app, pm, { kind: 'board', x: B.x, y: B.y }, 'read_board', null, T.x, T.y - BOARD.h, T.z, { keep });
  else playGesture(app, pm, { kind: 'doc' }, GEST[form], null, pm.position.x + Math.sin(ry), pm.position.y, pm.position.z + Math.cos(ry), { keep });
  if (!B) {
    T.prop = buildParts('rd_' + form + (form === 'book' ? kindOf(key) : ''), () => parts(form, kindOf(key)), form === 'map' ? 1.4 : 1); ctx.scene.add(T.prop);
    for (const n of ['Socket_HandL', 'Socket_HandR']) { const so = pm.getObjectByName(n); if (!so) continue; T.sock.push(so); for (const c of so.children) if (c.visible) { c.visible = false; T.hid.push(c); } }
  }
  aim(ctx, T);
  const w = document.querySelector('.win:not(.hidden)'); if (w && app.pauseGpuForMenu) { T.win = w; w.style.visibility = 'hidden'; app.pauseGpuForMenu(false); }
  const tick = () => { if (!T.on) return; step(app, T, abort); requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  return T;
}

function aim(ctx, T) { // d'où jaillit la page, à l'écran : les mains du lecteur, ou les planches ; suivi pendant que la caméra plonge
  const pm = T.pm; if (T.B) _c.set(T.x, T.y, T.z); else _c.set(pm.position.x, pm.position.y + 1.1, pm.position.z);
  if (ctx.camera) { _c.project(ctx.camera); T.sx = (_c.x * 0.5 + 0.5) * innerWidth; T.sy = (0.5 - _c.y * 0.5) * innerHeight; }
}

// Fin de lecture : la caméra revient, la chose suit les mains qui retombent puis disparaît, ce qu'il tenait revient.
export function unstageRead(app, T) {
  if (!T || T.out) return; const cam = app.ctx && app.ctx.cam, s = app.state;
  T.out = 1; T.t0 = now(); aim(app.ctx, T); // la page retourne là où est la chose maintenant
  if (s.events) s.events.push(Object.assign(T.B ? { x: T.B.x, y: T.B.y } : { idx: T.i }, { t: 'cine_focus', k: 1, read: 1, tick: s.tick }));
  if (T.save && cam) { T.a = { p: cam.pitchT, z: cam.zoomT, y: cam.yawT }; T.b = { p: T.save.p, z: T.save.z, y: near(T.save.y, cam.yawT) }; cam.recX = cam.recZ = 0; cam.recT = 0.9; }
  if (T.win) setTimeout(() => { if (T.redo) return; T.win.style.visibility = ''; if (app.pauseGpuForMenu) app.pauseGpuForMenu(true); }, 300); // le sac revient quand la page est refermée
}

function step(app, T, abort) {
  const s = app.state, pm = T.pm, cam = app.ctx.cam, k = Math.min(1, (now() - T.t0) / (T.out ? DIVE.back : DIVE.ms)), e = ease(k);
  if (!T.out && (s.combat || !pm.parent || Math.hypot(pm.position.x - T.x, pm.position.z - T.z) > T.lim)) { abort(); return; }
  if (!T.out && k < 1) aim(app.ctx, T);
  if (T.b && cam) {
    cam.pitchT = T.a.p + (T.b.p - T.a.p) * e; cam.zoomT = T.a.z + (T.b.z - T.a.z) * e; cam.yawT = T.a.y + (T.b.y - T.a.y) * e;
    if (!T.out) { // le regard sur la page, un pas devant lui ; en paysage la page est à droite : le lecteur passe dans le tiers gauche
      const K = app.ctx.camera, hw = T.dock && K ? (app.ctx.camDist || 8) * Math.tan(K.fov * Math.PI / 360) * K.aspect * T.dock : 0, ry = pm.rotation.y;
      const fx = T.B ? (T.x - pm.position.x) * 0.5 : Math.sin(ry) * 0.4, fz = T.B ? (T.z - pm.position.z) * 0.5 : Math.cos(ry) * 0.4; // entre lui et le panneau
      cam.recX = (fx + Math.cos(cam.yaw) * hw) / 0.6; cam.recZ = (fz - Math.sin(cam.yaw) * hw) / 0.6; cam.recT = 0.4;
    }
  }
  if (!T.prop) { if (T.out && k >= 1) endRead(T); return; } // panneau : rien en main
  const sc = pm.scale.y || 1, ry = pm.rotation.y;
  if (T.sock.length === 2) { T.sock[0].getWorldPosition(_a); T.sock[1].getWorldPosition(_b); _a.add(_b).multiplyScalar(0.5); _a.y += 0.04 * sc; }
  else _a.set(pm.position.x + Math.sin(ry) * 0.32 * sc, pm.position.y + 1.05 * sc, pm.position.z + Math.cos(ry) * 0.32 * sc);
  T.prop.position.copy(_a); T.prop.rotation.set(T.form === 'map' ? -0.25 : -0.6, ry, 0, 'YXZ'); // la page relevée vers ses yeux
  if (T.out) T.prop.scale.setScalar((T.form === 'map' ? 1.4 : 1) * Math.min(1, 2.2 * (1 - k)));
  if (T.out && k >= 1) endRead(T);
}
export function endRead(T) { if (!T || !T.on) return; T.on = 0; if (T.prop && T.prop.parent) T.prop.parent.remove(T.prop); for (const c of T.hid) c.visible = true; T.hid.length = 0; }
