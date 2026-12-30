// www/src/raise_fx.js — Le chantier vivant à l'écran (rendu) : la poutre sur l'épaule, la pierre contre le ventre, l'ouvrier qui monte sur l'échafaudage, la
// poussière et le coup de maillet quand une pièce prend sa place, et le corps du héros qui suit son ouvrage (work_use.js). Lecture seule du cœur.
//   stepWorksFx(app, dt) à chaque image      feedWorksFx(app, ev) événements du cœur (main.js)      workRun(app, it) action du bouton (interact_fx.js)
import * as THREE from '../vendor/three.module.min.js';
import { getNpc } from './state.js';
import { groundSmooth, faceToward } from './loco.js';
import { spawnPuff } from './vfx_elem.js';
import { playGesture } from './anim_live.js';
import { SETTLEMENTS } from './settlement.js';
import { hapticTap } from './native_bridge.js';
import { Clay, bar } from './frame_geo.js';
import { workById, worksOf } from './works.js';
import { helpOf, stopHelp, useSite } from './work_use.js';
import { syncWorks } from './gfx_works.js';
import { stepFallFx, feedFallFx } from './fall_fx.js';
import { stake } from './stake.js';

const G = { hold: new Map(), up: new Set(), geo: {}, key: '', mv: null, tt: 0 }, N = {}, _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), Y = new THREE.Vector3(0, 1, 0);
const WOOD = [0.16, 0.125, 0.078], STONE = [0.2, 0.18, 0.15], STRAW = [0.14, 0.09, 0.04];
// Ce qu'on porte, selon la matière ou la pièce : longueur (m), à l'épaule ou contre soi
const LOAD = { beam: 'beam', post: 'beam', plate: 'beam', truss: 'beam', plank: 'plank', door: 'plank', wall: 'plank', stone: 'stone', base: 'stone', cover: 'cover', roof: 'cover' };
const kindOf = (r, q) => (r.load === 'wall' || r.load === 'post') && q && syncStone(q) ? 'stone' : LOAD[r.load] || '';
const syncStone = (q) => /^(house_z1_02)|stone|church|castle/.test(q.k);
function clay(k) { // géométrie d'une charge, une fois
  if (G.geo[k]) return G.geo[k]; const C = Clay();
  if (k === 'beam') bar(C, [0, 0.1, -1.1], [0, 0.1, 1.2], 0.18, 0.18, WOOD, 2, 0.6); else if (k === 'plank') for (let i = 0; i < 3; i++) bar(C, [0.02 * i, 0.03 + i * 0.05, -0.95], [0.02 * i, 0.03 + i * 0.05, 1.05], 0.2, 0.04, WOOD, 1, 0.3 + i * 0.3);
  else if (k === 'stone') bar(C, [-0.19, 0.12, 0], [0.19, 0.12, 0], 0.27, 0.24, STONE, 8, 0.6); else for (let i = 0; i < 4; i++) bar(C, [-0.18 + (i % 2) * 0.2, 0.07 + (i >> 1) * 0.12, -0.35], [-0.18 + (i % 2) * 0.2, 0.07 + (i >> 1) * 0.12, 0.4], 0.18, 0.11, STRAW, 0, 0.3 * i);
  return (G.geo[k] = { pos: new Float32Array(C.p), nrm: new Float32Array(C.n), col: new Float32Array(C.c), surf: new Float32Array(C.s) });
}
function take(ctx, m, k, W) { // la charge et les mains dessus (anim_touch : u.hold)
  const im = syncWorks.piece(W, clay(k)); im.frustumCulled = false; ctx.scene.add(im); const u = m.userData, arms = k === 'stone', E = { im, k, m, h: null };
  E.h = { l: arms ? new THREE.Vector3() : null, r: new THREE.Vector3(), w: 1, k: 0, tip: 0, put: (c, f) => {
    const sc = m.scale.y || 1, lx = f.z, lz = -f.x; if (arms) _p.set(c.x + f.x * 0.4 * sc, c.y - 0.22 * sc, c.z + f.z * 0.4 * sc); else _p.set(c.x + f.x * 0.05 - lx * 0.27 * sc, c.y + 0.27 * sc, c.z + f.z * 0.05 - lz * 0.27 * sc);
    _q.setFromAxisAngle(Y, Math.atan2(f.x, f.z)); im.setMatrixAt(0, _m.compose(_p, _q, _s)); im.instanceMatrix.needsUpdate = true;
    if (arms) { E.h.l.set(_p.x + lx * 0.2, _p.y + 0.08, _p.z + lz * 0.2); E.h.r.set(_p.x - lx * 0.2, _p.y + 0.08, _p.z - lz * 0.2); } else E.h.r.set(_p.x + f.x * 0.3, _p.y + 0.02, _p.z + f.z * 0.3);
  } };
  u.hold = E.h; u.tote = arms ? 'carry_front' : 'carry_shoulder'; return E;
}
function letGo(ctx, E) { const u = E.m.userData; ctx.scene.remove(E.im); E.im.geometry.dispose(); E.im.dispose(); E.h.w = 0; E.h.put = null; if (u.tote === 'carry_shoulder' || u.tote === 'carry_front') u.tote = null; }

export function stepWorksFx(app, dt) {
  const s = app.state, ctx = app.ctx; if (!ctx || !ctx.entityMeshes || s.playerIdx < 0) return 0; const W = s.wt && s.wt.workAct, H = helpOf(s); if (!worksOf.all(s).length && !G.hold.size && !stepFallFx.busy()) return 0;
  const seen = new Set(), rise = new Set(), one = (r) => {
    if (r.wk === undefined) return; const m = ctx.entityMeshes.get(r.idx + 1), V = syncWorks.at(ctx, r.wk); if (!m || !m.visible || !V || !m.userData.rig) return; const u = m.userData, busy = r.kind === 'wset' && r.active && r.k === 1, k = r.load && !busy ? kindOf(r, V.q) : '';
    if (k) { seen.add(r.idx); let E = G.hold.get(r.idx); if (E && (E.k !== k || E.m !== m)) { letGo(ctx, E); E = null; G.hold.delete(r.idx); } if (!E && (!u.hold || !u.hold.put)) G.hold.set(r.idx, take(ctx, m, k, V)); }
    if (busy && r.h > 0) { rise.add(m); G.up.add(m); const to = Math.max(0, V.P.h + r.h - groundSmooth(ctx.hmap, m.position.x, m.position.z)); u.lift = Math.min(to, (u.lift || 0) + dt * 1.5); } // il monte à l'échelle
  };
  if (W) for (const r of W.values()) one(r); if (H && H.r) one(H.r);
  for (const [i, E] of G.hold) if (!seen.has(i)) { letGo(ctx, E); G.hold.delete(i); }
  for (const m of G.up) if (!rise.has(m)) { const u = m.userData; u.lift = Math.max(0, (u.lift || 0) - dt * 3); if (!u.lift) G.up.delete(m); }
  stepFallFx(app, dt); follow(app, s, H); return G.hold.size;
}

// --- le héros : il va où son ouvrage l'appelle, et son geste tient tant qu'il y est
export function workRun(app, it) { const r = useSite(app.state, it); app.move = null; G.key = ''; G.mv = null; return r.text; }
function follow(app, s, H) {
  const r = H && H.r; if (!r) { if (app.move && app.move === G.mv) app.move = null; G.key = ''; G.mv = null; return; } const n = getNpc(s, s.playerIdx, N), J = app.joy, pm = app.ctx.entityMeshes.get(n.entityId), here = n.gridX === r.sx && n.gridY === r.sy;
  if (app.move ? app.move !== G.mv : J && J.walking) { stopHelp(s, 'left'); return; } // le pouce ou un toucher ailleurs reprend la main
  const key = [r.kind, r.pc, r.k, r.sx, r.sy, here].join(); if (key === G.key) return; const again = G.key; G.key = key;
  if (!here) { if (again && G.mv && !app.move && Math.max(Math.abs(n.gridX - r.sx), Math.abs(n.gridY - r.sy)) <= 1) { r.near = 1; } app.move = G.mv = { x: r.sx, y: r.sy }; return; }
  if (!pm) return; const X = r.x * 2, Z = r.y * 2, clip = r.kind === 'wdig' || r.kind === 'wclear' ? 'dig' : r.k ? (/base|wall/.test(r.part || '') ? 'lay_stone' : 'build') : 'rummage'; faceToward(pm, X, Z);
  playGesture(app, pm, { kind: 'job', sub: clip, x: r.x, y: r.y }, 'job', 'forge_hammer', X, pm.position.y, Z, { keep: () => { const h = helpOf(s); return !!h && h.r === r && G.key === key; } });
}

function toast(app, text) { const t = app.hud && app.hud.toast; if (!t || !text) return; t.textContent = text; t.classList.add('on'); clearTimeout(G.tt); G.tt = setTimeout(() => t.classList.remove('on'), 3200); }
const WHY = { done: 'L\'ouvrage est fini.', wait: 'Plus rien à faire ici pour l\'instant.', tired: 'Tu ne tiens plus debout.', far: 'Tu t\'éloignes du chantier.', left: '', fight: '' };
// Ce qui se passe sur un chantier (site_life.js), en une phrase : le tien où que tu sois, les autres si tu les vois.
const near = (s, e) => { const n = getNpc(s, s.playerIdx, N); return Math.max(Math.abs(n.gridX - e.x), Math.abs(n.gridY - e.y)) < 24; }, who = (s, e) => (s.ext[e.idx] && s.ext[e.idx].name) || 'Un homme';
const SITE = {
  paid: (e) => (e.mine ? `Paie du soir : ${e.n} cuivre${e.n > 1 ? 's' : ''} à tes ouvriers.` : ''), strike: (e) => (e.mine ? `Tes ouvriers posent leurs outils : tu leur dois ${e.due} cuivres.` : 'la paie n\'est pas venue, l\'équipe pose ses outils.'),
  back: (e) => (e.mine ? 'Tes ouvriers sont payés, ils reprennent.' : 'la paie est tombée, l\'équipe reprend.'), quit: (e) => (e.mine ? 'Tes ouvriers sont partis, et ils le diront.' : 'l\'équipe s\'en va.'), owed: (e) => `La maison est debout, mais il manque ${e.due} cuivres à tes ouvriers.`,
  fall: (e, s) => `${who(s, e)} tombe du toit${e.wet ? ', le bois est trempé' : e.tired ? ', épuisé' : ''}.`, storm: () => 'le vent couche une ferme sans couverture.', theft: (e, s) => (e.seen ? `${who(s, e)} est surpris près du tas.` : ''),
};
export function feedWorksFx(app, ev) {
  const s = app.state, ctx = app.ctx; let k = 0; if (s.playerIdx < 0) return 0; k += feedFallFx(app, ev);
  for (const e of ev) {
    if (e.t === 'help_end') { if (app.move === G.mv) app.move = null; if (e.why !== 'left') toast(app, WHY[e.why] + (e.pay ? ` + ${e.pay} cuivre${e.pay > 1 ? 's' : ''}` : '')); if (e.why === 'done') hapticTap('success'); k++; continue; }
    if (e.t === 'work_creak') { const n = getNpc(s, s.playerIdx, N); if (Math.max(Math.abs(n.gridX - e.x), Math.abs(n.gridY - e.y)) < 6) toast(app, 'La charpente craque !'); continue; }
    if (e.t === 'yard' && e.k !== 'give' && e.k !== 'take') { const n = getNpc(s, s.playerIdx, N), T = SETTLEMENTS[e.town]; if (T && stake(s, e) && Math.hypot(n.gridX - T.x, n.gridY - T.y) < T.r + 30) toast(app, e.k === 'dry' ? `${T.name} : le front de la carrière est épuisé.` : `${T.name} : la carrière rouvre sur un nouveau front.`); k++; continue; }
    if (e.t === 'site') { const w = SITE[e.k] && SITE[e.k](e, s); if (w && stake(s, e) && (e.mine || near(s, e))) { toast(app, (SETTLEMENTS[e.town] && !e.mine ? SETTLEMENTS[e.town].name + ' : ' : '') + w); if (/^(strike|quit|owed|fall|storm)$/.test(e.k)) hapticTap('warning'); } k++; continue; }
    if (e.t === 'work_mine') { toast(app, 'Le faîtage est posé : la maison est à toi.'); hapticTap('success'); k++; continue; }
    if (!/^work_(piece|open|done|give|home|mend)$/.test(e.t)) continue; const n = getNpc(s, s.playerIdx, N), d = Math.max(Math.abs(n.gridX - e.x), Math.abs(n.gridY - e.y)); if (d > 44) continue; k++; const T = SETTLEMENTS[e.town], V = syncWorks.at(ctx, e.id);
    if (e.t === 'work_piece' && V && ctx.elemFx) { const p = syncWorks.point(V, e.i); spawnPuff(ctx.elemFx, 'dust', p.x, p.y, p.z, e.k === 'truss' || e.k === 'wall' ? 7 : 4, 0.7); if (e.by === s.playerIdx) hapticTap('light'); }
    if (!stake(s, e)) continue; // un chantier se voit
    if (e.t === 'work_open' && e.fresh) toast(app, `${T ? T.name + ' : on' : 'On'} trace une maison au cordeau.`); else if (e.t === 'work_mend') toast(app, `${T ? T.name + ' : une' : 'Une'} équipe vient relever une maison.`); else if (e.t === 'work_done') toast(app, e.fresh ? `${T ? T.name + ' : une' : 'Une'} maison neuve est debout.` : 'Les murs sont relevés.');
    else if (e.t === 'work_home') { const w = workById(s, e.id), x = w && s.ext[e.idx]; if (x && x.name) toast(app, `${x.name} s'installe dans la maison neuve.`); }
  }
  return k;
}
