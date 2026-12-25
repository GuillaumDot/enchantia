// www/src/train_fx.js — L'exercice à l'écran (rendu ; règles dans train.js et train_hero.js). Le héros marche jusqu'à sa place et se met en
// garde ; un coup de stick et c'est fini. Chaque coup compté par le cœur (train_hit) est joué par le corps, héros ou habitant : il s'approche
// à portée de son arme, frappe haut, au corps, bas ; à l'instant du contact le mannequin balance sur son poteau et perd de la paille. À la
// cible, la flèche part quand la main lâche la corde : l'habile la met au cœur, le novice se disperse et en envoie dans l'herbe.
import * as THREE from '../vendor/three.module.min.js';
import { getNpc, hash2D } from './state.js';
import { heightAt } from './relief.js';
import { D, discLevel } from './disciplines.js';
import { famOf, strikeOf, guardOf } from './fight_style.js';
import { weaponBase } from './combo.js';
import { faceToward } from './loco.js';
import { TOUCH } from './anim_touch.js';
import { spawnPuff } from './vfx_elem.js';
import { spawnProjectile, spawnDebris } from './vfx_physics.js';
import { playAt } from './audio.js';
import { hapticTap } from './native_bridge.js';
import { postOf } from './train.js';
import { startTrain, stopTrain, trainingOf } from './train_hero.js';

const N = {}, NODE = { dummy: 'Pivot_Body', target: 'Pivot_Butt' }, G = { app: null, mv: null, tt: 0 }, SW = new Map(), AIM = new Map(), ON = new Map();
const FAR = 34, HIT = /^(hit|impact)$/, LOW = [1, 0, 0, 1, 0, 4, 0]; // zones des coups qui s'enchaînent : tête, corps, parfois les jambes
const NEAR = { fists: 0.72, dagger: 0.85, blade: 1.2, heavy: 1.3, staff: 1.45, pole: 1.75 }; // du corps au mannequin (m), selon l'arme
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _w = new THREE.Vector3();
const bodyOf = (app, i) => (i >= 0 ? app.ctx.entityMeshes.get(i + 1) : null);

function toast(app, text) {
  const t = app.hud && app.hud.toast; if (!t || !text) return;
  t.textContent = text; t.classList.add('on'); clearTimeout(G.tt); G.tt = setTimeout(() => t.classList.remove('on'), 3400);
}
// Le nœud qui balance du poste id, ou null (hors de vue, modèle pas encore là).
function pivotOf(app, id, kind) {
  let o = null; const c = app.ctx;
  if (id[0] === 's') o = c.build && c.build.objs && c.build.objs.get(id); else { const k = id.indexOf(':'), r = c.townObjs && c.townObjs.get(+id.slice(1, k)), h = r && !r.dead && r.mv.get(+id.slice(k + 1)); o = h && h.a; }
  return o && o.parent ? o.getObjectByName(NODE[kind]) || null : null;
}
// Le poste encaisse un coup venu de (x, z), de force k : il part à l'opposé, tourne un peu, puis revient (ressort amorti).
function rock(app, id, kind, x, z, k, turn) {
  const o = pivotOf(app, id, kind); if (!o) return;
  let w = SW.get(o); if (!w) SW.set(o, w = { o, q: o.quaternion.clone(), x: 0, z: 0, y: 0, vx: 0, vz: 0, vy: 0, st: kind === 'target' ? 14 : 9 });
  o.parent.getWorldQuaternion(_q).invert(); o.getWorldPosition(_v); _w.set(_v.x - x, 0, _v.z - z).normalize().applyQuaternion(_q);
  w.vx += _w.z * k; w.vz -= _w.x * k; w.vy += turn;
}
function stepRock(dt) {
  const h = Math.min(0.033, dt);
  for (const [o, w] of SW) {
    const k = w.st * w.st, c = 2 * 0.16 * w.st; let e = 0;
    for (const a of ['x', 'y', 'z']) { w['v' + a] += (-k * w[a] - c * w['v' + a]) * h; w[a] = Math.max(-0.32, Math.min(0.32, w[a] + w['v' + a] * h)); e += Math.abs(w[a]) + Math.abs(w['v' + a]) * 0.1; }
    if (e < 0.002 || !o.parent) { o.quaternion.copy(w.q); SW.delete(o); } else o.quaternion.copy(_q.setFromEuler(_e.set(w.x, w.y, w.z))).multiply(w.q);
    o.updateMatrix(); o.updateMatrixWorld(true);
  }
}

// L'instant où l'arme touche, où la corde est lâchée (anim_touch : événements du clip).
TOUCH.train = (name, mesh) => {
  const t = mesh.userData.trnA, app = G.app; if (!t || !app) return; const shot = t.kind === 'target';
  if (shot ? name !== 'release' : !HIT.test(name)) return; mesh.userData.trnA = null;
  const X = t.x * 2, Z = t.y * 2, s = app.state, y = heightAt(s.grid, t.x, t.y), a = mesh.position;
  if (!shot) {
    const f = t.fam, k = f === 'heavy' ? 2 : f === 'fists' || f === 'dagger' ? 1 : 1.5; rock(app, t.id, t.kind, a.x, a.z, k, (t.n & 1 ? 1 : -1) * k * 0.7);
    if (app.ctx.elemFx) spawnPuff(app.ctx.elemFx, 'dust', X + (a.x - X) * 0.12, y + (t.z === 1 ? 1.6 : t.z ? 0.7 : 1.15), Z + (a.z - Z) * 0.12, 3, 0.18);
    playAt('syn_mat_cloth', X, 1, Z, 0.8, f === 'fists' ? 0.8 : 0.95); if (f !== 'fists' && f !== 'dagger') playAt('syn_mat_wood', X, 1, Z, 0.45, f === 'heavy' ? 0.8 : 1.1); else playAt('syn_thud', X, 1, Z, 0.3, 1.5);
    return;
  }
  const i = (mesh.userData.entityId | 0) - 1, l = discLevel(s, i, D.TIR), h = hash2D(i * 13 + t.n, s.day * 1440 + s.minute, 77) >>> 0, dx = X - a.x, dz = Z - a.z, L = Math.hypot(dx, dz) || 1;
  const r = 0.62 / (1 + l / 14) * (((h >>> 8) & 255) / 255), g = ((h & 255) / 255) * 6.283, side = Math.cos(g) * r, up = Math.sin(g) * r, miss = r > 0.42; // l'écart fond avec le métier
  const over = miss ? 1.6 : -0.12, tx = X - (dz / L) * side + (dx / L) * over, tz = Z + (dx / L) * side + (dz / L) * over, ty = miss ? heightAt(s.grid, tx / 2, tz / 2) + 0.1 : y + 1.05 + up;
  spawnProjectile(app.ctx.phys, 0, a.x + (dx / L) * 0.4, a.y + 1.42, a.z + (dz / L) * 0.4, tx, ty, tz, 24); playAt('bow_release', a.x, 1.4, a.z, 0.8);
  if (!miss) AIM.set(mesh, { t: L / 24, id: t.id, x: a.x, z: a.z });
  if (i === s.playerIdx && r < 0.09) hapticTap('light');
};

// Il fait le pas qui le sépare du mannequin : à portée de son arme, tant qu'il garde sa case.
function close(s, i, u, X, Z, fam) {
  if (u.spot && !u.spot.talk) return; const n = getNpc(s, i, N), cx = n.gridX * 2 - X, cz = n.gridY * 2 - Z, L = Math.hypot(cx, cz), d = NEAR[fam] || 0.9;
  if (L > 0.5 && L < 3.2) u.spot = { x: X + (cx / L) * d, z: Z + (cz / L) * d };
}
// Le corps joue le coup compté : à portée, tourné vers le poste, l'arme de son bras.
function strike(app, e) {
  const s = app.state, m = bodyOf(app, e.idx), pm = bodyOf(app, s.playerIdx); if (!m || m.parent === null || !pm || Math.hypot(m.position.x - pm.position.x, m.position.z - pm.position.z) > FAR) return 0;
  const u = m.userData, R = u.rig; if (!R || !R.flow || s.combat) return 0; const base = weaponBase(s, e.idx), fam = famOf(base), z = LOW[(e.n + e.idx) % LOW.length], X = e.x * 2, Z = e.y * 2;
  if (e.kind === 'dummy') close(s, e.idx, u, X, Z, fam);
  faceToward(m, X, Z); const c = strikeOf(base, z, e.n); if (!R.has(c) || !R.play(m, c)) return 0;
  u.trnA = { id: e.id, kind: e.kind, x: e.x, y: e.y, n: e.n, z, fam }; const g = guardOf(base); if (g) ON.set(m, { g, t: 4 }); return 1;
}

// Dans interact_fx.run : le bouton Action près d'un mannequin ou d'une cible.
export function trainRun(app, it) {
  const s = app.state, r = startTrain(s, it.id); G.mv = null; hapticTap(r.ok ? 'medium' : 'light'); if (!r.ok) return r.text;
  const n = getNpc(s, s.playerIdx, N); app.move = null; if (n.gridX !== r.at[0] || n.gridY !== r.at[1]) app.move = G.mv = { x: r.at[0], y: r.at[1] };
  return r.text;
}
// À chaque image, après le pas du héros (main.js).
export function stepTrainFx(app, dt) {
  G.app = app; if (SW.size) stepRock(dt); const s = app.state, T = trainingOf(s); if (!app.ctx || s.playerIdx < 0) return;
  for (const [m, a] of AIM) if ((a.t -= dt) <= 0) { AIM.delete(m); rock(app, a.id, 'target', a.x, a.z, 0.9, 0); } // la flèche arrive
  for (const [m, o] of ON) { const u = m.userData, R = u.rig; if ((o.t -= dt) <= 0 || m.parent === null || s.combat || u.spd > 0.5 || u.tkT > 0) ON.delete(m); else if (R && R.flow && !R.flow.act && R.has(o.g)) R.play(m, o.g, undefined, { for: 0.5 }); } // en garde entre deux coups
  if (!T) return; const J = app.joy || null, stick = app.move ? app.move !== G.mv : J && J.walking; if (stick) { stopTrain(s, 'left'); return; } // le pouce reprend la main
  const pm = bodyOf(app, s.playerIdx), R = pm && pm.userData.rig; if (!T.on || !R || !R.flow || pm.userData.spd > 0.3) return;
  const p = postOf(s, T.id); if (!p) return; faceToward(pm, p.px * 2, p.py * 2); const base = weaponBase(s, s.playerIdx), g = guardOf(base); if (T.kind === 'dummy') close(s, s.playerIdx, pm.userData, p.px * 2, p.py * 2, famOf(base)); if (g) ON.set(pm, { g, t: 0.4 });
}
// Événements du cœur (main.onEvents).
export function feedTrainFx(app, ev) {
  let k = 0; const s = app.state;
  for (const e of ev) {
    if (e.t === 'train_hit') k += strike(app, e);
    else if (e.t === 'train_end') { if (app.move === G.mv) app.move = null; const m = bodyOf(app, e.idx); if (m && m.userData.spot) m.userData.spot = null; toast(app, e.text); k++; }
    else if (e.t === 'train_break') { app.ctx.needsResync = true; const X = e.x * 2, Z = e.y * 2; spawnDebris(app.ctx.phys, X, heightAt(s.grid, e.x, e.y), Z, 12, 2.4, 0x8a7a48); playAt('wood_shatter', X, 1, Z, 0.7, 0.9); k++; }
  }
  return k;
}
