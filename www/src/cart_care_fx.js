// www/src/cart_care_fx.js — Le héros répare et entretient une charrette, à l'écran (rendu et interface). L'ouvrage choisi (menu du roulier,
// bouton de l'épave), il gagne sa place contre la caisse, puis ses mains suivent l'ouvrage : scier, ajuster, clouer, graisser à genoux. Un
// bandeau dit ce qu'il fait et où il en est ; « Arrêter », le stick ou un toucher ailleurs, et il laisse là : ses planches lui reviennent
// (cart_hands.stopCare). Autour : l'essieu à sec grince au passage de l'attelage, une casse soulève la poussière.
import { getNpc } from './state.js';
import { cartsOf } from './caravan.js';
import { careOf, stopCare } from './cart_hands.js';
import { JOB } from './cart_care.js';
import { BODY } from './cart_body.js';
import { stuckOf } from './cart_wear.js';
import { heightAt } from './relief.js';
import { playGesture } from './anim_live.js';
import { faceToward } from './loco.js';
import { spawnPuff } from './vfx_elem.js';
import { hapticTap } from './native_bridge.js';
import { playAt } from './audio.js';
import { lifeToast } from './life_fx.js';

const CSS = `.care-bar{position:fixed;left:50%;top:calc(var(--pad-t,10px) + 46px);transform:translateX(-50%);z-index:22;display:flex;align-items:center;gap:12px;min-width:250px;max-width:min(92vw,460px);padding:6px 8px 6px 14px;border-radius:14px;border:1px solid #8a6a3a;
background:linear-gradient(#2a2016ee,#140f0aee);color:#f3e2c0;font:13px Georgia,serif;box-shadow:0 2px 12px #000b}.care-bar[hidden]{display:none}.care-bar div{flex:1}.care-bar b{display:block;font-size:14px;color:#f0c878;margin-bottom:5px}
.care-bar i{display:block;height:6px;border-radius:3px;background:#0008;overflow:hidden}.care-bar u{display:block;height:100%;width:0;background:linear-gradient(90deg,#b07a30,#f0c060);transition:width .9s linear}
.care-bar button{min-height:44px;padding:0 12px;border-radius:10px;border:1px solid #8a6a3a;background:#3a2c1a;color:#f3e2c0;font:13px Georgia,serif}`;
// Les gestes de chaque ouvrage, dans l'ordre ; ce qu'en dit le bandeau.
export const CARE_CLIPS = Object.freeze({ grease: ['rummage'], nail: ['build'], mend: ['chop', 'build'], wheel: ['saw', 'lay_stone', 'build'], axle: ['saw', 'lay_stone', 'build'], wreck: ['saw', 'build', 'lay_stone', 'build'] });
const SAY = { rummage: 'Tu passes la graisse au pinceau', chop: 'Tu dégrossis le bois', saw: 'Tu coupes à longueur', lay_stone: 'Tu mets en place', build: 'Tu cloues' }, NAIL = 0.62;
const N = {}, G = { bar: null, w: null, mv: null, step: -1, sig: '', cry: 0 };
const cheb = (n, x, y) => Math.max(Math.abs(n.gridX - x), Math.abs(n.gridY - y));

// Où en est l'ouvrage W de la charrette c : part faite (0..1) et rang du geste. Aidé d'un roulier (W.hold), c'est son ouvrage qui compte.
export function careAt(W, c) {
  const left = !W.hold ? 1 - W.m / W.need : W.k === 'mend' ? (c.fix || 0) / JOB.mend.npc : c.jb ? c.jb[1] / JOB[W.k].npc : 0, f = Math.max(0, Math.min(1, 1 - left)), L = CARE_CLIPS[W.k];
  return { f, step: Math.min(L.length - 1, Math.floor(f * L.length)) };
}
function bar(app, W, A) {
  if (typeof document === 'undefined') return;
  if (!G.bar) {
    if (!W) return; const st = document.createElement('style'), B = (G.bar = document.createElement('div')), d = document.createElement('div'), b = document.createElement('button'); st.textContent = CSS; document.head.appendChild(st); B.className = 'care-bar';
    d.append(document.createElement('b'), document.createElement('span'), document.createElement('i')); d.lastChild.appendChild(document.createElement('u')); b.textContent = 'Arrêter'; b.onclick = (e) => { e.stopPropagation(); stopCare(app.state, 'left'); app.move = null; }; B.append(d, b); document.body.appendChild(B);
  }
  const say = W ? (W.on ? SAY[CARE_CLIPS[W.k][A.step]] : 'Tu rejoins la charrette') + (W.hold ? ', à deux' : '') : '', sig = W ? `${W.k}|${say}|${Math.round(A.f * 100)}` : ''; if (sig === G.sig) return; G.sig = sig; G.bar.hidden = !W; if (!W) return;
  const d = G.bar.firstChild; d.firstChild.textContent = JOB[W.k].fr; d.children[1].textContent = say + '.'; d.lastChild.firstChild.style.width = Math.round(A.f * 100) + '%';
}
function flank(app, c, pm) { // où les mains se posent : le flanc de la caisse le plus proche de lui
  const o = app.ctx.world && app.ctx.world.carts.get(c.id); if (!o) return [c.cx * 2, c.cy * 2]; const a = o.userData.yaw || 0, sn = Math.sin(a), cs = Math.cos(a), dx = pm.position.x - o.position.x, dz = pm.position.z - o.position.z, lx = dx * cs - dz * sn, lz = Math.max(-0.9, Math.min(0.7, dx * sn + dz * cs));
  const x = Math.abs(lx) > 0.5 ? Math.sign(lx) * NAIL : 0, z = x ? lz : Math.sign(dx * sn + dz * cs) * 0.95; return [o.position.x + x * cs + z * sn, o.position.z - x * sn + z * cs];
}
function follow(app, s, W, c, A) {
  const n = getNpc(s, s.playerIdx, N), J = app.joy, pm = app.ctx.entityMeshes.get(n.entityId), here = n.gridX === W.x && n.gridY === W.y;
  if (G.w !== W) { G.w = W; G.step = -1; G.mv = null; if (!here) app.move = G.mv = { x: W.x, y: W.y }; return; }
  if (app.move ? app.move !== G.mv : J && J.walking) { stopCare(s, 'left'); return; } // le pouce ou un toucher ailleurs reprend la main
  if (app.move || !pm || (!here && cheb(n, c.cx, c.cy) > 1) || G.step === A.step) return;
  G.step = A.step; const x0 = n.gridX, y0 = n.gridY, [X, Z] = flank(app, c, pm); faceToward(pm, X, Z);
  playGesture(app, pm, { kind: 'job', sub: CARE_CLIPS[W.k][A.step], x: c.cx, y: c.cy }, 'job', 'forge_hammer', X, heightAt(s.grid, c.cx, c.cy) + 0.5, Z, { keep: () => { const w = careOf(s), m = getNpc(s, s.playerIdx, N); return w === W && G.step === A.step && m.gridX === x0 && m.gridY === y0; } });
}

// À chaque image, après le pas du héros (main.js).
export function stepCareFx(app, dt) {
  const s = app.state; if (!app.ctx || !s || s.playerIdx < 0) return; const W = careOf(s), c = W && cartsOf(s).find((q) => q.id === W.id);
  if (c) { const A = careAt(W, c); follow(app, s, W, c, A); bar(app, careOf(s), A); } else if (G.w) { G.w = null; bar(app, null); if (app.move && app.move === G.mv) app.move = null; }
  if ((G.cry -= dt) > 0) return; G.cry = 0.9; // un essieu à sec, à chaque tour de roue ou presque
  const n = getNpc(s, s.playerIdx, N), o = app.ctx.world; if (!o) return;
  for (const q of (s.w && s.w.carts) || []) { if (q.st !== 0 || (q.dry || 0) < BODY.grind || cheb(n, q.cx, q.cy) > 13 || stuckOf(q)) continue; const m = o.carts.get(q.id); if (m) { playAt('fol_creak', m.position.x, m.position.y + 0.5, m.position.z, 0.3 + 0.25 * Math.min(1, (q.dry - BODY.grind) / 35), 1.15 + (q.id % 5) * 0.06); G.cry = 1.1 + (q.id % 3) * 0.2; break; } }
}
// Événements du cœur (main.onEvents). Retourne combien l'ont concerné.
export function feedCareFx(app, ev) {
  const s = app.state; let k = 0; if (!s || s.playerIdx < 0) return 0;
  for (const e of ev) {
    if (e.t === 'cart_work') { k++; if (e.on) { hapticTap('light'); continue; } if (e.text) lifeToast(app, e.text); if (e.why === 'done') { hapticTap('success'); playAt(e.k === 'grease' ? 'fol_cloth' : 'syn_hammer', e.x * 2, 1, e.y * 2, 0.5); } continue; }
    if (!/^cart_(break|snap|tip|collapse)$/.test(e.t) || !app.ctx.elemFx || cheb(getNpc(s, s.playerIdx, N), e.x, e.y) > 40) continue;
    k++; spawnPuff(app.ctx.elemFx, 'dust', e.x * 2, heightAt(s.grid, e.x, e.y) + 0.2, e.y * 2, 9, 1.2);
  }
  return k;
}
