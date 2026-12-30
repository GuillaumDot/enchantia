// www/src/ui_climb.js — La grimpe au pouce (mobile d'abord). Pousser le stick contre une paroi : le bouton contextuel propose
// « Grimper » (climb_use.findClimbAction, via gameplay.findInteraction) ; contre ce qui arrive à la taille (clôture, tonneau) ou contre un
// rocher, tenir la poussée 0,4 s suffit : on enjambe, ou on s'y hisse, sans bouton. En l'air le stick reste la commande : vers la paroi on monte, à l'opposé on
// redescend, du haut on franchit dans le sens poussé ; le bouton dit « Descendre », « Lâcher prise » ou « Se poser ». Une jauge de
// souffle suit le héros au-dessus de sa tête tant qu'il grimpe ou reprend haleine. Le rendu des corps est dans climb_fx.js.
import * as THREE from '../vendor/three.module.min.js';
import { stepVaultFx } from './vault_fx.js';
import { getNpc } from './state.js';
import { hapticTap } from './native_bridge.js';
import { aloft, breathNow } from './climb.js';
import { CLIMB } from './climb_site.js';
import { pushAt, findClimbAction, useClimb, steerClimb, AUTO_TICKS, CLIMB_FR } from './climb_use.js';
import { stepClimbFx, climbToast } from './climb_fx.js';

const P = {}, _v = new THREE.Vector3(), NATURE = /^(rock|stone|ruin)$/;
const CSS = `.clb-g{position:fixed;left:0;top:0;width:64px;height:9px;margin:-4px 0 0 -32px;border-radius:5px;border:1px solid rgba(201,135,58,.75);background:rgba(12,10,8,.7);
box-shadow:0 1px 6px rgba(0,0,0,.8);z-index:6;pointer-events:none;display:none;overflow:hidden}.clb-g i{display:block;height:100%;width:100%;transform-origin:left;background:linear-gradient(90deg,#c9873a,#f0c060);transition:background .3s}
.clb-g.low i{background:linear-gradient(90deg,#8a2a1a,#d0502a)}.clb-g.rest i{background:linear-gradient(90deg,#5a6a3a,#9ab060)}`;

function ui(app) {
  if (app.climbUi) return app.climbUi;
  const U = app.climbUi = { g: null, bar: null, said: '', st: -1, auto: 0 };
  if (typeof document === 'undefined') return U;
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  U.g = document.createElement('div'); U.g.className = 'clb-g'; U.bar = document.createElement('i'); U.g.appendChild(U.bar);
  document.body.appendChild(U.g);
  return U;
}

// Le stick quand le héros est sur une paroi (input_move.js, après le calcul du pas d). true : la grimpe a pris la commande.
export function climbStick(app, d) {
  const s = app.state, c = s && aloft(s, s.playerIdx); if (!c || c.ph === 'fly') return false;
  const r = steerClimb(s, d.dx, d.dy), U = ui(app);
  if ((r === 'no' || r === 'edge') && U.said !== r) climbToast(app, CLIMB_FR[r === 'no' ? 'over' : 'edge']);
  if (r) { U.said = r; if (r === 'over') hapticTap('light'); }
  return true;
}

// Le pas vers (p + d) a été refusé (input_move.js) : le héros pousse contre la paroi. Contre ce qui arrive à la taille, on enjambe.
export function climbBump(app, p, d) {
  if (app.state.net) return false;
  const s = app.state, t = pushAt(s, p.gridX + d.dx, p.gridY + d.dy, p.gridX, p.gridY), U = ui(app);
  if (t < AUTO_TICKS || U.auto === s.bump.t0) return false;
  U.auto = s.bump.t0;
  const it = findClimbAction(s, p); if (!it || it.sub !== 'up' || it.risk || !(it.low || (NATURE.test(it.k) && it.top <= CLIMB.ledge + 0.4))) return false; // rocher, pierre levée, pan de ruine : on s'y hisse d'un mouvement
  return useClimb(s, it).ok;
}

// Chaque image (input_move.js) : corps en l'air (climb_fx.js) et jauge de souffle au-dessus du héros.
export function stepClimbUi(app, dt) {
  const s = app.state, ctx = app.ctx; if (!s || !ctx) return;
  stepClimbFx(app, dt); stepVaultFx(app); // qui franchit d'un bond : vault_fx.js
  const U = ui(app); if (!U.g) return;
  const hero = s.playerIdx, c = aloft(s, hero), b = breathNow(s, hero), show = !!c && c.ph !== 'fly' || (b.max > 0 && b.st < b.max - 0.05 && !s.combat);
  if (!c) U.said = '';
  if (!show) { if (U.st !== -1) { U.g.style.display = 'none'; U.st = -1; } return; }
  const n = getNpc(s, hero, P), m = ctx.entityMeshes.get(n.entityId), cam = ctx.camera; if (!m || !cam) return;
  _v.set(m.position.x, m.position.y + 2.25, m.position.z).project(cam);
  if (_v.z > 1) { U.g.style.display = 'none'; U.st = -1; return; }
  const w = (ctx.vw || ctx.canvas.clientWidth), h = (ctx.vh || ctx.canvas.clientHeight), k = b.max ? Math.max(0, Math.min(1, b.st / b.max)) : 0, cls = 'clb-g' + (k < 0.25 ? ' low' : !c ? ' rest' : '');
  if (U.st === -1) U.g.style.display = 'block';
  if (U.cls !== cls) { U.cls = cls; U.g.className = cls; }
  const q = Math.round(k * 50) / 50; if (U.st !== q) { U.st = q; U.bar.style.transform = `scaleX(${q})`; }
  U.g.style.transform = `translate3d(${((_v.x * 0.5 + 0.5) * w) | 0}px,${((-_v.y * 0.5 + 0.5) * h) | 0}px,0)`;
}
