// www/src/ui_grip.js — Le bouton Action, à droite, dans l'arc du pouce au-dessus d'Attaquer : un appui se sert de ce qui est devant le
// héros d'abord (s'asseoir, dormir, regarder dedans, prendre), sinon l'attrape (soulever ce qu'il peut porter, saisir pour pousser ou
// tirer ce qui est trop lourd, grimper) ; deux appuis rapprochés finissent ce qui dure (poser, lâcher, descendre, lâcher prise). Un seul appui pendant une action ne fait rien de brusque : un rappel s'affiche.
// Clavier V (deux fois : fin), manette B. L'étiquette dit ce qu'un appui fera, quatre fois par seconde (grip_act.findGrip) ; le
// bouton luit tant que la main tient quelque chose. Caché en combat (#hud.in-combat .atk-b : ui_attack.js).
import { getNpc } from './state.js';
import { findGrip, useGrip, endGrip } from './grip_act.js';
import { showUse } from './use_fx.js'; import { actInteract } from './interact_fx.js';

const N = {}, TWO = 0.42, CALM = 0.35; // deux appuis en moins de 0,42 s ; un appui juste après avoir lancé l'action ne la finit pas
const CSS = `.grip-b{right:78px;bottom:150px;width:56px;height:56px;border:2px solid #c9873a;background:radial-gradient(circle at 45% 35%,#3a2c1c,#120e0a 75%);
box-shadow:0 0 0 2px #120e0b,0 6px 14px rgba(0,0,0,.9)}.grip-b svg{width:34px;height:34px;pointer-events:none}
.grip-b.on{border-color:#f0c060;box-shadow:0 0 0 2px #120e0b,0 0 16px rgba(240,192,96,.65),0 6px 14px rgba(0,0,0,.9)}.grip-b.on svg{transform:rotate(-18deg) scale(.92)}`;
const HAND = '<svg viewBox="0 0 48 48"><path d="M16 26V12a3 3 0 0 1 6 0V24V9a3 3 0 0 1 6 0V24V11a3 3 0 0 1 6 0V25V15a3 3 0 0 1 6 0V31c0 7-5 12-12 12h-2c-5 0-8-3-10-7l-6-9a3 3 0 0 1 5-3.5z" fill="#e8c9a0" stroke="#3a2410" stroke-width="2" stroke-linejoin="round"/></svg>';

function say(app, msg) {
  const t = app.hud && app.hud.toast; if (!t || !msg) return;
  t.textContent = msg; t.classList.add('on'); clearTimeout(app.gripT); app.gripT = setTimeout(() => t.classList.remove('on'), 3000);
}

// Là où le héros regarde : le cap de son corps à l'écran (loco.js mv.yaw), en pas de grille [dx, dy].
function faceOf(app, s) {
  const p = getNpc(s, s.playerIdx, N), m = app.ctx && app.ctx.entityMeshes && app.ctx.entityMeshes.get(p.entityId); if (!m) return null;
  const yaw = m.userData.mv ? m.userData.mv.yaw : m.rotation.y, x = Math.sin(yaw), z = Math.cos(yaw);
  return [Math.abs(x) > 0.38 ? Math.sign(x) : 0, Math.abs(z) > 0.38 ? Math.sign(z) : 0];
}

function tap(app) {
  const G = app.grip, s = app.state; if (!G || !s || s.combat) return;
  const face = faceOf(app, s), it = findGrip(s, face); G.t = 0;
  if (!it) { say(app, 'Rien à attraper ni à gravir ici.'); return; }
  app.acted = 1; // première interaction : l'indice (hints.js)
  if (it.verb === 'well') { G.t0 = G.clock; G.t1 = -9; say(app, actInteract(app, Object.assign({}, it.it, { menu: null, opt: it.it.menu[0].k }))); return; } // le puits : la manivelle, puis le premier geste du menu (well_use.js)
  if (!it.end) { const t0 = s.day * 1440 + s.minute, r = useGrip(s, it, face); G.t0 = G.clock; G.t1 = -9; say(app, it.verb === 'use' ? showUse(app, r, t0) : r && r.text); return; } // usage : fouille, Atelier, nuit (use_fx.js)
  if (G.clock - G.t1 < TWO && G.clock - G.t0 > CALM) { G.t1 = -9; G.hint = 0; const r = endGrip(s, face); say(app, r && r.text); return; }
  G.t1 = G.clock; G.hint = G.clock + TWO; G.lab = it.label; // premier des deux appuis : le rappel attend le second
}

export function initGripUi(app) {
  if (app.grip !== undefined) return app.grip;
  const cl = typeof document !== 'undefined' && app.hud && app.hud.root && app.hud.root.querySelector('.hud-cluster');
  if (!cl) return (app.grip = null);
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const b = document.createElement('button'); b.className = 'atk-b grip-b off'; b.innerHTML = `${HAND}<span class="atk-l">Action</span>`; b.setAttribute('aria-label', 'Action');
  cl.appendChild(b);
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); tap(app); }); b.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('keydown', (e) => { if (e.code === 'KeyV' && !e.repeat && !/^(INPUT|TEXTAREA)$/.test((e.target && e.target.tagName) || '')) tap(app); });
  return (app.grip = { b, l: b.lastChild, clock: 0, t: 0, t0: -9, t1: -9, hint: 0, lab: '', padB: false, key: '' });
}

// Par image (input_move.stepMoveInput) : manette B, rappel du second appui, étiquette et lueur.
export function stepGripUi(app, dt) {
  const G = initGripUi(app), s = app.state; if (!G || !s) return;
  G.clock += dt;
  const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : null, g = pads && [...pads].find((x) => x && x.connected);
  if (g) { const b = !!(g.buttons[1] && g.buttons[1].pressed); if (b && !G.padB) tap(app); G.padB = b; }
  if (G.hint && G.clock >= G.hint) { G.hint = 0; say(app, `Deux appuis rapprochés : ${G.lab.toLowerCase()}.`); }
  if ((G.t -= dt) > 0) return; G.t = 0.25;
  const it = s.combat ? null : findGrip(s, faceOf(app, s)), label = it ? it.label : 'Action', key = label + (it && it.end ? 1 : 0);
  if (key === G.key) return; G.key = key;
  G.l.textContent = label; G.b.setAttribute('aria-label', label); G.b.classList.toggle('on', !!(it && it.end)); G.b.classList.toggle('off', !it);
}
