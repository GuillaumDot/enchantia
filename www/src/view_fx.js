// www/src/view_fx.js — À l'écran, les êtres que le héros ne voit pas (hero_view.js) s'effacent en fondu : ni dessinés, ni animés, ni ombre. Le
// décor reste, la simulation continue, et leur corps suit sa route en silence de rendu : on les retrouve là où ils sont vraiment. Un être caché
// s'entend toujours : ses pas sonnent à chaque foulée, l'ouvrier frappe ; accroupi ou allongé, le héros en voit l'onde (vfx_heard.js).
// Jamais effacés : les siens, qui lui parle, crie ou qu'il écoute, les combattants, et ce qui tient à une charrette ou à une selle.
// u.unseen : vrai quand c'est la vue du héros qui le cache (lu par les lumières, le son, les marqueurs). État : u.seeS. Rien n'est sauvegardé.
import * as THREE from '../vendor/three.module.min.js';
import { MATH_CAPS } from './data_world.js';
import { VIEW, sightClear, inField } from './hero_view.js';
import { groundSmooth } from './loco.js';
import { ANIM_HOOKS } from './anim_blend.js';
import { WORKS } from './work_fx.js';
import { mountOf } from './riders.js';

// in, out : durée des fondus (s) ; every : images entre deux jugements du même être ; ear : ses pas sonnent jusque-là (m) ; foot : foulée
// (m : au pas, en course, bête) ; up : au-dessus du sol de tant, il voit et se voit par-dessus les murs ; lag : un corps caché avance par pas de (s)
export const VEIL = Object.freeze({ in: 0.2, out: 0.55, every: 8, ear: 15, foot: [0.75, 1.15, 0.9], up: 2.2, lag: 0.05 });
const FL = MATH_CAPS.FLAGS, CHASE = 3;
const base = (n) => { const i = n.indexOf('@'); return i > 0 ? n.slice(0, i) : n; };

// ---- fondu d'un corps : transparence constante, par pièce, sans recompiler (les matières sont partagées : réglées juste avant le dessin, rendues après)
function dim(r, sc, cam, geo, m) { if (m.transparent || m === sc.overrideMaterial) return; const K = this.vwK; K[0] = m.blending; K[1] = m.blendSrc; K[2] = m.blendDst; K[3] = m.blendAlpha; m.blending = THREE.CustomBlending; m.blendSrc = THREE.ConstantAlphaFactor; m.blendDst = THREE.OneMinusConstantAlphaFactor; m.blendAlpha = this.vwS.a; }
function undim(r, sc, cam, geo, m) { if (m.transparent || m === sc.overrideMaterial) return; const K = this.vwK; m.blending = K[0]; m.blendSrc = K[1]; m.blendDst = K[2]; m.blendAlpha = K[3]; }
function veil(mesh, S) { // le fondu commence : chaque pièce se dessine après le décor plein (renderOrder), à l'opacité S.a
  S.L = []; mesh.traverse((o) => { if (!o.isMesh || !o.material || o.vwS) return; o.vwS = S; o.vwK = [0, 0, 0, 0]; o.vwO = o.renderOrder; o.renderOrder += 6; o.onBeforeRender = dim; o.onAfterRender = undim; S.L.push(o); });
}
function unveil(S) { if (!S.L) return; for (const o of S.L) { delete o.onBeforeRender; delete o.onAfterRender; o.renderOrder = o.vwO; o.vwS = null; } shade(S, true); S.L = null; }
function shade(S, on) { if (S.sh === on || !S.L) return; S.sh = on; for (const o of S.L) { if (!on && o.castShadow) { o.castShadow = false; o.vwC = true; } else if (on && o.vwC) { o.vwC = false; if (!o.userData.noSh) o.castShadow = true; } } } // l'ombre part à mi-fondu

// ---- par image : d'où et vers où il regarde (renderFrame, avant la boucle des corps) ; null : règle coupée, tout le monde se voit
export function viewFrame(ctx, s, dt) {
  const V = ctx.heroV || (ctx.heroV = { on: false, un: [], mnt: new Set(), t: 0, k: 0, at: unseenAt }), m = s && s.playerIdx >= 0 && s.dv ? ctx.entityMeshes.get(s.playerIdx + 1) : null; V.un.length = 0; V.t += dt; V.k++; V.s = s; V.ctx = ctx;
  const f = m ? s.dv.getUint32(s.playerIdx * 64 + 32, true) : 0;
  V.on = !viewFrame.off && !!m && (f & FL.ALIVE) !== 0 && !(f & FL.ASLEEP); if (!V.on) return V; // mort ou endormi : rien ne s'efface, l'image a ses propres règles
  const u = m.userData, p = m.position, D = ctx.talkBody, L = s._ls;
  V.x = p.x; V.z = p.z; V.gx = s.dv.getInt16(s.playerIdx * 64 + 4, true); V.gy = s.dv.getInt16(s.playerIdx * 64 + 6, true); V.h = p.y + VIEW.eye; V.fx = Math.sin(m.rotation.y); V.fz = Math.cos(m.rotation.y);
  V.high = V.k % 6 && V.high !== undefined ? V.high : p.y - groundSmooth(ctx.hmap, p.x, p.z) > VEIL.up;
  V.talk = D ? D.idx : -1; V.cone = !s.combat && !(ctx.cine && ctx.cine.on) && V.talk < 0 && !u.off; // un plan de caméra, un dialogue, un combat montrent tout autour de lui ; contre une paroi (il grimpe), il regarde par-dessus l'épaule
  if (V.k % 32 === 1) { V.mnt.clear(); for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i], h = e && e.ride ? mountOf(s, i) : -1; if (h >= 0) V.mnt.add(h); } } // une bête en selle reste avec son cavalier
  const a = L && L.key >= 0 ? L.key : -1; V.la = a < 0 ? -1 : Math.floor(a / 4096); V.lb = a < 0 ? -1 : a % 4096; return V; // ceux qu'il écoute parler (listen.js)
}

const held = (u) => (!!u.seat && !(u.sitS && u.seat === u.sitS.P)) || !!(u.drive && u.drive.on > 0) || !!(u.shaft && u.shaft[1] > 0) || !!u.fight || !!u.duo || !!u.tote || u.tkT > 0 || u.call > 0 || !!u.vlt; // porté (mais pas assis sur un banc), attelé, chargé d'un objet, à deux, en plein geste vers lui, en l'air au-dessus d'un muret
const ground = (x, y) => groundSmooth.cell(NOW.hmap, x, y), NOW = { hmap: null };
function judge(V, mesh, u, i, was) {
  const s = V.s, dv = s.dv, e = s.ext[i], p = mesh.position, dx = p.x - V.x, dz = p.z - V.z, d2 = dx * dx + dz * dz;
  if (u.faction === 0 || d2 <= VIEW.touch * VIEW.touch || Math.abs(dx) > VIEW.far || i === V.talk || i === V.la || i === V.lb || V.mnt.has(i) || held(u) || (e && (e.follow || e.tamed || e.ride || e.peer)) || dv.getUint32(i * 64 + 32, true) & FL.COMBAT) return true;
  const t = s.th && s.th[i]; if (V.cone && !inField(dx, dz, V.fx, V.fz, was, !!t && t.st >= CHASE)) return false;
  if (V.high) return true; NOW.hmap = V.ctx.hmap; if (p.y - groundSmooth(NOW.hmap, p.x, p.z) > VEIL.up) return true; // d'en haut, ou là-haut : par-dessus les murs
  return sightClear(s, V.gx, V.gy, V.h, dv.getInt16(i * 64 + 4, true), dv.getInt16(i * 64 + 6, true), p.y + (u.beast ? 0.8 : VIEW.eye), ground);
}

// Un corps qui serait montré : l'est-il vraiment ? Mène son fondu, fait sonner ses pas s'il est caché. Rend faux quand il ne se dessine pas.
export function stepSeen(V, mesh, u, i, d2, dt) {
  const S = u.seeS || (u.seeS = { a: -1, t: -9, w: true, d: 0, L: null, sh: true });
  if (u.call > 0) u.call -= dt; // il vient d'interpeller (npc_barks.showBark) : il se montre le temps de sa phrase
  if (!V.on || i === V.s.playerIdx) { S.w = true; S.t = V.t; } else if (S.a < 0 || u.call > 0 || (V.k + i) % VEIL.every === 0) { if (judge(V, mesh, u, i, S.w)) { S.w = true; S.t = V.t; } else if (S.a < 0 || V.t - S.t > VIEW.hold) S.w = false; }
  if (S.a < 0) S.a = S.w ? 1 : 0; // il entre dans le cadre : ni fondu, ni éclair
  else if (S.w ? S.a < 1 : S.a > 0) { S.a = Math.max(0, Math.min(1, S.a + (S.w ? dt / VEIL.in : -dt / VEIL.out))); if (S.a <= 0 || S.a >= 1) unveil(S); else { if (!S.L) veil(mesh, S); shade(S, S.a > 0.5); } }
  u.unseen = S.a <= 0; if (!u.unseen) return true;
  V.un.push(mesh); if (d2 < VEIL.ear * VEIL.ear && !u.hide) noise(mesh, u, S, V, i, dt); return false;
}
// Il ne se voit plus, mais il vit : sa foulée sonne, et l'ouvrier près de là continue de frapper (geste joué une image sur quatre, jamais dessiné).
function noise(mesh, u, S, V, i, dt) {
  const v = u.spd || 0; if (v > 0.2) { S.d += v * dt; const L = VEIL.foot[u.beast ? 2 : v > 2.4 ? 1 : 0]; if (S.d >= L) { S.d = 0; if (ANIM_HOOKS.footstep) ANIM_HOOKS.footstep(mesh); } return; }
  if (u.beast || !u.tick || !u.act || !WORKS[base(u.act)]) return; S.k = (S.k || 0) + dt; if ((V.k + i) % 4) return; u.tick(Math.min(0.2, S.k), mesh); S.k = 0;
}
// Hors du cadre (loin, rentré chez lui) : l'état repart de zéro, sans laisser un corps à moitié effacé.
stepSeen.lag = VEIL.lag;
stepSeen.gone = (u) => { const S = u.seeS; if (S) { unveil(S); S.a = -1; S.w = true; S.t = -9; } u.unseen = false; };
// Ce bruit en (x, z) vient-il d'un être caché ? (vfx_heard.js : lui seul laisse un signe hors de l'affût)
function unseenAt(x, z) { if (!this.on) return false; for (const m of this.un) { const p = m.position; if (Math.abs(p.x - x) < 1.5 && Math.abs(p.z - z) < 1.5) return true; } return false; }
