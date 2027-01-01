// www/src/tap_pick.js — Sélection tactile précise : on vise sous le doigt (pas 36 px au-dessus), les entités et objets passent
// avant le sol avec une tolérance de doigt (~34 px autour du corps projeté), le sol est trouvé en suivant le relief (hmap),
// 1 tap suffit hors combat (marcher, parler, ouvrir, ramasser) ; en combat tap 1 = aperçu, tap 2 = confirmer, même si le 2e
// tap tombe à côté. Retour visuel : anneau au sol coloré selon l'action + vibration légère.
import * as THREE from '../vendor/three.module.min.js';
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { consumeDrag } from './gfx_camera.js';
import { initHud } from './ui_hud.js';
import { enterCombat, previewAction } from './combat.js';
import { sfKey } from './sf_keys.js';
import { myTurn, combatMoveTo, combatAim, combatApproach, combatDo } from './combat_flow.js';
import { actInteract } from './interact_fx.js';
import { groundHits } from './gfx_ground.js';
import { hapticTap, resolveSoundAsset } from './native_bridge.js';
import { faceToward, groundSmooth } from './loco.js';
import { squadTap, squadSelect } from './ui_squad.js'; import { foes } from './relations.js'; import { isMate } from './squad.js';
import { aggress } from './relations.js';
import { findRoomAction } from './room_use.js';
import { wellsAll } from './wells.js'; import { boards } from './board_spot.js'; import { furnAt, roomAt } from './interiors.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
export const TAP_TOL = 34; // rayon du doigt (px CSS) autour de la silhouette projetée
const COL = { move: 0xf3e2c0, talk: 0x8ec8ff, well: 0x8ec8ff, board: 0xe8c890, attack: 0xff5a3a, butcher: 0xd08a5a, pickup: 0x9be07a, chest: 0xf0c060, door: 0xf0c060, rest: 0xffa040, no: 0x9a8a78 };
const OBJ = { drop: ['pickup', 1.0], chest: ['chest', 1.1], door_wood: ['door', 2.6], campfire: ['rest', 0.9], grave: ['grave', 1.0] };
const _v = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const isAdult = (n) => (n.ageLife & 7) >= 2;
const threat = (n) => (n.bitFlags & FL.ALIVE) && isAdult(n) && ((n.bitFlags & FL.HOSTILE) || ((n.bitFlags & FL.BEAST) && (n.beastVar & 3) !== 3));

function groundAt(ctx, wx, wz) { const h = ctx.hmap ? groundSmooth(ctx.hmap, wx, wz) : NaN; return Number.isFinite(h) ? h : 0.1; } // surface lissée : celle que l'on voit et où l'on marche

function proj(ctx, r, x, y, z) { _v.set(x, y, z).project(ctx.camera); return [r.left + (_v.x + 1) / 2 * r.width, r.top + (1 - _v.y) / 2 * r.height, _v.z]; }

function segDist(px, py, ax, ay, bx, by) { // distance point -> segment (pieds -> tête) à l'écran
  const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy, t = L > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L)) : 0;
  return Math.hypot(px - ax - dx * t, py - ay - dy * t);
}

function score(ctx, r, sx, sy, x, y, z, h) { // < 1 : sous le doigt ; plus petit = meilleur
  const f = proj(ctx, r, x, y + 0.05, z), t = proj(ctx, r, x, y + h, z);
  if (f[2] > 1 || t[2] > 1) return 9; // derrière la caméra
  const half = Math.hypot(t[0] - f[0], t[1] - f[1]) * 0.22, tol = Math.max(TAP_TOL, half + 14);
  return segDist(sx, sy, f[0], f[1], t[0], t[1]) / tol + f[2] * 0.05; // à égalité : le plus proche de la caméra
}

// Sol sous le doigt : rayon caméra -> relief (marche 0,5 m puis dichotomie). Repli : plan y = 0,1.
function groundCell(ctx, r, sx, sy) {
  const nx = ((sx - r.left) / r.width) * 2 - 1, ny = -(((sy - r.top) / r.height) * 2 - 1);
  _a.set(nx, ny, -1).unproject(ctx.camera); _b.set(nx, ny, 1).unproject(ctx.camera); _b.sub(_a).normalize();
  let lo = 0, hi = -1;
  for (let t = 0.5; t < 240; t += 0.5) { const y = _a.y + _b.y * t; if (y <= groundAt(ctx, _a.x + _b.x * t, _a.z + _b.z * t)) { hi = t; break; } lo = t; }
  if (hi < 0) { const k = _b.y < -1e-4 ? (0.1 - _a.y) / _b.y : 0; hi = lo = Math.max(0, k); }
  for (let i = 0; i < 8; i++) { const m = (lo + hi) / 2; if (_a.y + _b.y * m <= groundAt(ctx, _a.x + _b.x * m, _a.z + _b.z * m)) hi = m; else lo = m; }
  return { kind: 'cell', x: Math.round((_a.x + _b.x * hi) / 2), y: Math.round((_a.z + _b.z * hi) / 2) };
}

// Ce que le doigt désigne : { kind:'npc', idx } | { kind:'obj', sidx, it } | { kind:'cell' } (+ x, y case, sx, sy écran).
export function pickAt(app, sx, sy) {
  const s = app.state, ctx = app.ctx; if (!s || !ctx || !ctx.camera) return null;
  const r = ctx.canvas.getBoundingClientRect ? ctx.canvas.getBoundingClientRect() : { left: 0, top: 0, width: ctx.canvas.width, height: ctx.canvas.height };
  const p = getNpc(s, s.playerIdx, P);
  let best = null, bs = 1;
  for (let i = 0; i < s.npcCount; i++) {
    if (i === s.playerIdx) continue;
    const n = getNpc(s, i, N), f = n.bitFlags;
    if (!(f & FL.ALIVE) && !(f & FL.CARCASS)) continue;
    if (cheb(n.gridX, n.gridY, p.gridX, p.gridY) > 30 || roomAt.apart(n.gridX, n.gridY, p.gridX, p.gridY)) continue;
    const m = ctx.entityMeshes && ctx.entityMeshes.get(n.entityId), h = f & FL.BEAST ? 1.1 : isAdult(n) ? 1.75 : 1.2;
    if (m && (m.userData.hide || m.userData.unseen)) continue; // rentré chez lui, ou hors de la vue du héros (view_fx.js) : pas visable
    const wx = m ? m.position.x : n.gridX * 2, wy = m ? m.position.y : groundAt(ctx, n.gridX * 2, n.gridY * 2), wz = m ? m.position.z : n.gridY * 2;
    let sc = score(ctx, r, sx, sy, wx, wy, wz, f & FL.ALIVE ? h : 0.5);
    if (s.combat && threat(n)) sc -= 0.25; // en combat, l'ennemi passe devant
    if (sc < bs) { bs = sc; best = { kind: 'npc', idx: i, x: n.gridX, y: n.gridY, w: [wx, wy, wz] }; }
  }
  for (let i = 0; i < s.structures.length; i++) {
    const st = s.structures[i], o = OBJ[st.kind];
    if (!o || st.broken || st.taken || (st.kind === 'chest' && !(st.inv && Object.keys(st.inv).length))) continue;
    if (cheb(st.x, st.y, p.gridX, p.gridY) > 30) continue;
    const pr = app.ia && app.ia.props.get(st.uid), wy = pr ? pr.position.y : groundAt(ctx, st.x * 2, st.y * 2);
    const sc = score(ctx, r, sx, sy, st.x * 2, wy, st.y * 2, o[1]) + 0.12; // un PNJ devant un coffre reste prioritaire
    if (sc < bs) { bs = sc; best = { kind: 'obj', sidx: i + 1, x: st.x, y: st.y, w: [st.x * 2, wy, st.y * 2], it: { kind: o[0], sidx: i + 1, x: st.x, y: st.y, label: '', name: '' } }; }
  }
  for (const w of wellsAll(s)) { // les puits : on tape sur la margelle, le héros y va et s'en sert (well_use.js)
    if (cheb(w.x, w.y, p.gridX, p.gridY) > 30) continue;
    const wy = groundAt(ctx, w.x * 2, w.y * 2), sc = score(ctx, r, sx, sy, w.x * 2, wy, w.y * 2, 2.6) + 0.12;
    if (sc < bs) { bs = sc; best = { kind: 'obj', sidx: 'w' + w.id, x: w.x, y: w.y, w: [w.x * 2, wy, w.y * 2], it: { kind: 'well', id: w.id, x: w.x, y: w.y, label: '', name: '' } }; }
  }
  for (const b of boards()) { // le panneau du bourg : on tape dessus, le héros va le lire (ui_board.js)
    if (cheb(b.x, b.y, p.gridX, p.gridY) > 30) continue; const wy = groundAt(ctx, b.x * 2, b.y * 2), sc = score(ctx, r, sx, sy, b.x * 2, wy, b.y * 2, 2.2) + 0.12;
    if (sc < bs) { bs = sc; best = { kind: 'obj', sidx: 'b' + b.place, x: b.x, y: b.y, w: [b.x * 2, wy, b.y * 2], it: { kind: 'board', place: b.place, x: b.x, y: b.y, label: 'Lire le panneau', name: 'Panneau d\'affichage' } }; }
  }
  for (const g of groundHits(app)) { // objets au sol, dépouilles à fouiller (gfx_ground.js)
    if (cheb(g.x, g.y, p.gridX, p.gridY) > 30) continue;
    const sc = score(ctx, r, sx, sy, g.w.x, g.w.y, g.w.z, g.top) + 0.1;
    if (sc < bs) { bs = sc; best = { kind: 'obj', sidx: 'g' + g.x + ',' + g.y, x: g.x, y: g.y, w: [g.w.x, g.w.y, g.w.z], it: Object.assign({}, g.it) }; }
  }
  if (!best) { best = groundCell(ctx, r, sx, sy); best.w = [best.x * 2, groundAt(ctx, best.x * 2, best.y * 2), best.y * 2]; }
  best.sx = sx; best.sy = sy;
  const c = proj(ctx, r, best.w[0], best.w[1] + (best.kind === 'cell' ? 0 : 1), best.w[2]); best.rx = c[0]; best.ry = c[1]; // réticule aimanté
  return best;
}

// Intention hors combat pour une cible désignée.
export function tapIntent(s, pk) {
  if (!pk) return null;
  if (pk.kind === 'obj') return pk.it;
  if (pk.kind !== 'npc') return findRoomAction.at(s, getNpc(s, s.playerIdx, P), pk.x, pk.y) || { kind: 'move', x: pk.x, y: pk.y }; // meuble de la pièce où l'on se tient : on y va et on s'en sert
  const n = getNpc(s, pk.idx, N);
  if (n.bitFlags & FL.CARCASS) return { kind: 'butcher', idx: pk.idx, label: 'Dépecer' };
  if (threat(n)) return { kind: 'attack', idx: pk.idx, label: 'Attaquer' };
  return (n.bitFlags & FL.BEAST) ? { kind: 'move', x: pk.x, y: pk.y } : { kind: 'talk', idx: pk.idx, label: 'Parler' };
}

function mark(app, pk, kind) { // anneau qui s'ouvre et s'efface (suit le PNJ visé)
  const ctx = app.ctx, T = app.tapFx || (app.tapFx = { rings: [] });
  if (!ctx.scene) return;
  let R = T.rings.find((q) => q.t <= 0);
  if (!R) {
    if (T.rings.length >= 4) R = T.rings[0];
    else { const m = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.8, 36).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending })); m.renderOrder = 8; ctx.scene.add(m); R = { m, t: 0 }; T.rings.push(R); }
  }
  R.m.material.color.setHex(COL[kind] || COL.move); R.t = 0.6; R.pk = pk; R.m.visible = true;
  R.m.position.set(pk.w[0], pk.w[1] + 0.06, pk.w[2]);
}

function wellSide(s, pk) { // case libre contre la margelle (personne dessus), la plus proche du héros
  const p = getNpc(s, s.playerIdx, P); let best = null, bd = 1e9;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = pk.x + dx, y = pk.y + dy, d = Math.hypot(x - p.gridX, y - p.gridY); if ((dx || dy) && d < bd && (d < 0.5 || !s.blocked(x, y, s.playerIdx))) { bd = d; best = [x, y]; } }
  return best;
}
function queue(app, it, x, y) { app.tapAct = { it, x, y, t: 12 }; app.move = { x, y }; }

// Point d'entrée du tap sur le canvas (main).
export function handleTap(app, ev) {
  if (consumeDrag(app.ctx) || performance.now() - (app.pressAt || 0) < 700 || (app.anat && app.anat.root)) return; // glissement caméra, ou appui long qui vient d'ouvrir la silhouette (ui_anatomy.js)
  const s = app.state, hud = app.hud, L = app.tapLast;
  if (s.combat && s.combat.sfm && s.combat.br && s.combat.br.ph === 'play' && sfKey(app, 'sf:tap')) return; // Le Souffle : pendant l'action, toucher la scène appuie au contact, ou fait passer plus vite
  let pk = pickAt(app, ev.clientX, ev.clientY); if (!pk) return;
  if (app.squadPick && squadTap(app, pk)) { mark(app, pk, pk.kind === 'npc' ? 'attack' : 'move'); return; } // ordre d'escouade en attente de cible
  if (L && hud.pending && performance.now() - L.t < 4000 && Math.hypot(ev.clientX - L.x, ev.clientY - L.y) < TAP_TOL) pk = L.pk; // 2e tap un peu à côté = confirmer
  const it = tapIntent(s, pk), key = pk.kind === 'npc' ? 'n' + pk.idx : pk.kind === 'obj' ? 'o' + pk.sidx : pk.x + ',' + pk.y;
  if (it.kind !== 'move') app.acted = 1; // marcher n'est pas agir : l'indice attend la première interaction (hints.js)
  app.tapLast = { x: ev.clientX, y: ev.clientY, t: performance.now(), pk };
  if (pk.kind !== 'cell') faceToward(app.ctx.entityMeshes.get(getNpc(s, s.playerIdx, P).entityId), pk.w[0], pk.w[2]); // le héros regarde ce qu'il vise
  hapticTap('light');
  if (!s.combat && it.kind !== 'attack') { // hors combat : un seul tap
    hud.pending = null; if (hud.reticle) hud.reticle.style.display = 'none';
    resolveSoundAsset('ui_tap')(); mark(app, pk, it.kind);
    if (it.kind === 'move') { app.tapAct = null; app.move = { x: pk.x, y: pk.y }; return; }
    queue(app, it, pk.x, pk.y); if (it.kind === 'well') { const a = wellSide(s, pk); if (a) app.move = { x: a[0], y: a[1] }; } return; // le puits : on va à la margelle libre la plus proche
  }
  const target = pk.kind === 'npc' ? pk.idx : -1, ours = !!s.combat && target >= 0 && target !== s.playerIdx && !foes(s, s.playerIdx, target); // un allié, un compagnon : le toucher ne l'attaque jamais
  mark(app, pk, ours ? 'talk' : target >= 0 ? 'attack' : 'move');
  initHud.tap(hud, pk.rx, pk.ry + hud.offset, key, () => { resolveSoundAsset('ui_tap')(); combatAim(app, target, pk.x, pk.y); }, () => {
    if (ours) { if (isMate(s, target)) squadSelect.at(app, target); return; } // 2e tap sur un compagnon : ses ordres, même hors de son tour
    if (!myTurn(app)) return; // pas d'action pendant le tour adverse
    if (target >= 0 && (getNpc(s, target, N).ageLife & 7) >= 2) {
      aggress(s, target); if (!s.combat) enterCombat(s, s.playerIdx);
      if (/range|sight/.test(previewAction(s, s.playerIdx, { kind: 'attack', targetIdx: target, part: 0 }).reason)) { combatApproach(app, target, { kind: 'attack', targetIdx: target, part: 0 }); return; } // pas au contact : on y va, puis le coup part si les PA y suffisent, comme le gros bouton (ap_plan.js)
      combatDo(app, { kind: 'attack', targetIdx: target, part: 0 }); // 2e tap = confirmer (torse) ; viser un membre : appui long (ui_anatomy.js)
    } else if (s.combat) combatMoveTo(app, pk.x, pk.y);
    else app.move = { x: pk.x, y: pk.y };
  });
}

// Par frame : anneaux, et action différée (marcher jusqu'à la cible puis parler / ouvrir / ramasser).
export function stepTapAct(app, dt) {
  const T = app.tapFx;
  if (T) for (const R of T.rings) {
    if (R.t <= 0) continue;
    R.t -= dt; const k = 1 - Math.max(0, R.t) / 0.6;
    if (R.pk.kind === 'npc') { const m = app.ctx.entityMeshes.get(getNpc(app.state, R.pk.idx, N).entityId); if (m) R.m.position.set(m.position.x, m.position.y + 0.06, m.position.z); }
    R.m.scale.setScalar(0.55 + k * 0.65); R.m.material.opacity = 0.95 * (1 - k * k); R.m.visible = R.t > 0;
  }
  const A = app.tapAct, s = app.state; if (!A || !s) return;
  if (s.combat || (A.t -= dt) <= 0) { app.tapAct = null; return; }
  const p = getNpc(s, s.playerIdx, P);
  if (A.it.idx !== undefined) { const n = getNpc(s, A.it.idx, N); A.x = n.gridX; A.y = n.gridY; if (app.move) app.move = { x: A.x, y: A.y }; }
  const d = cheb(p.gridX, p.gridY, A.x, A.y);
  if (d <= 1 && !furnAt.cut(p.gridX, p.gridY, A.x, A.y) && (A.it.kind !== 'door' || d === 1 || !app.move)) {
    app.tapAct = null; app.move = null;
    const msg = actInteract(app, A.it);
    if (msg && app.hud && app.hud.toast) { const t = app.hud.toast; t.textContent = msg; t.classList.add('on'); clearTimeout(app.tapTT); app.tapTT = setTimeout(() => t.classList.remove('on'), 3200); }
  } else if (!app.move) app.tapAct = null; // chemin bloqué : on abandonne sans bruit
}
