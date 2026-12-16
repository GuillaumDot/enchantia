// www/src/ui_pick.js — L'écran du mini-jeu de crochetage, à côté du héros penché sur la serrure (la caméra y plonge : gfx_shots, plan
// « pick » tenu tant que l'écran est ouvert). Un panneau de fer : le nom du mécanisme, sa coupe (ui_pick_draw.js), ce qu'il reste au
// crochet avant de casser, le geste à faire. Le doigt : toucher (goupille, rune), tenir puis lâcher (gorge, verrou), glisser (roue à
// secret). Le monde continue pendant la partie : chaque image, le temps passe dans le mécanisme (lockgame.gameStep) et ce qui s'y
// produit part au monde (pick_job.pickFeed : bruit, brûlure, casse, ouverture). « Lâcher », Échap ou s'éloigner abandonne la partie.
// Interpellé, attaqué, éloigné : pick_fx.js referme l'écran. Aucune règle ici.
import { gameStep, gameInput, contactOf } from './lockgame.js';
import { pickFeed, pickStop, jobOf } from './pick_job.js';
import { MECH } from './lock_mech.js';
import { drawPick, pickHit } from './ui_pick_draw.js';
import { hapticTap } from './native_bridge.js';
import { playUi } from './audio.js';
import { focusOn } from './gfx_shots.js';

const h = (tag, cls, parent, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (parent) parent.appendChild(e); return e; };
const STEP = 13, END_MS = 520; // px de glissé par cran de la roue ; ms pendant lesquelles on voit la serrure céder (ou le crochet casser)
const CSS = `.pk{position:fixed;inset:0;z-index:44;display:flex;align-items:center;justify-content:flex-end;padding:0 max(3vw,env(safe-area-inset-right)) 0 0;pointer-events:auto;-webkit-user-select:none;user-select:none;touch-action:none;
background:linear-gradient(90deg,#06040200 34%,#060402a8 82%);animation:pk-in .35s ease-out both}
.pk[hidden]{display:none!important}@keyframes pk-in{from{opacity:0}}
.pk-box{position:relative;width:min(400px,46vw);padding:10px 12px 12px;border-radius:8px;border:3px solid #2e1a0c;background:linear-gradient(#3a2a18f2,#1c140cf2);box-shadow:0 12px 40px #000c,inset 0 0 30px #0007;color:#f0dcb0;font:13px/1.3 Georgia,serif;animation:pk-up .4s cubic-bezier(.2,.85,.25,1) .12s both}
@keyframes pk-up{from{translate:40px 0;opacity:0}}
.pk-h{margin:0 84px 2px 2px;font:bold 17px/1.2 Georgia,serif;font-variant:small-caps;letter-spacing:.05em;color:#f6d268}
.pk-s{margin:0 84px 8px 2px;font-size:12px;color:#d8c090;font-style:italic}
.pk-cv{display:block;width:100%;aspect-ratio:17/11;border-radius:5px;touch-action:none;cursor:pointer}
.pk-w{display:flex;align-items:center;gap:5px;min-height:14px;margin:8px 2px 4px;font-size:12px;color:#d8c090}.pk-w i{width:9px;height:9px;border-radius:50%;background:#c9873a;box-shadow:inset 0 0 0 1px #2e1a0c}.pk-w i.off{background:#3a2a18}
.pk-tip{min-height:34px;margin:0 2px;font-size:12.5px;color:#f0dcb0}
.pk-x{position:absolute;right:8px;top:8px;height:34px;padding:0 12px;border-radius:17px;border:1px solid #2e1a0c;background:#e8d4a8;color:#3a2410;font:13px Georgia,serif}
body.pk-on .ia-tag,body.pk-on .hud-hint,body.pk-on .hud-reticle{opacity:0!important;transition:opacity .3s}body.pk-on #hud>:not(.hud-toast){opacity:.15;transition:opacity .35s}body.pk-on .joy-ctx{opacity:0}
@media (max-aspect-ratio:1/1){.pk{align-items:flex-end;justify-content:center;padding:0 0 max(2vh,env(safe-area-inset-bottom));background:linear-gradient(#06040200 40%,#060402a8 85%)}.pk-box{width:min(430px,94vw)}@keyframes pk-up{from{translate:0 40px;opacity:0}}}
@media (max-height:400px){.pk-box{padding:6px 10px 8px}.pk-cv{aspect-ratio:2/1}.pk-tip{min-height:0;font-size:12px}.pk-h{font-size:15px}.pk-s{margin-bottom:4px}}
@media (prefers-reduced-motion:reduce){.pk,.pk-box{animation:none!important}}`;

const live = (U) => (U.on && !U.done && U.J && U.J.on ? U.J.G : null); // la partie accepte-t-elle le doigt ?
function quit(app) { if (app.state) pickStop(app.state, 'quit'); closePick(app); }

function ui(app) {
  if (app.pickUi) return app.pickUi;
  const U = app.pickUi = { el: null, on: false, J: null, F: null, dial: -1, dx: 0, done: 0, key: '' };
  if (typeof document === 'undefined') return U;
  h('style', null, document.head).textContent = CSS;
  U.el = h('div', 'pk', document.body); U.el.hidden = true; const box = h('div', 'pk-box', U.el), cv = U.cv = document.createElement('canvas');
  h('button', 'pk-x', box, 'Lâcher').onclick = () => quit(app);
  U.h = h('div', 'pk-h', box); U.s = h('div', 'pk-s', box); cv.className = 'pk-cv'; box.appendChild(cv); U.w = h('div', 'pk-w', box); U.tip = h('div', 'pk-tip', box);
  for (const t of ['pointerdown', 'pointerup', 'pointermove', 'touchstart', 'wheel', 'click']) U.el.addEventListener(t, (e) => e.stopPropagation(), { passive: true });
  cv.addEventListener('pointerdown', (e) => {
    const G = live(U), b = cv.getBoundingClientRect(), a = G && pickHit(G, b.width, b.height, e.clientX - b.left, e.clientY - b.top); if (!a) return;
    if (cv.setPointerCapture) try { cv.setPointerCapture(e.pointerId); } catch (err) { U.dial = -1; }
    if (a.k === 'dial') { U.dial = e.pointerId; U.dx = e.clientX; } else gameInput(G, a.k, a.v);
  });
  cv.addEventListener('pointermove', (e) => { // la roue suit le doigt : un cran tous les STEP px
    const G = live(U); if (!G || U.dial !== e.pointerId) return;
    for (let d = e.clientX - U.dx; Math.abs(d) >= STEP && G.phase === 1 && !G.done; d = e.clientX - U.dx) { const sg = d > 0 ? 1 : -1; gameInput(G, 'turn', sg); U.dx += sg * STEP; }
  });
  const up = (e) => { const G = live(U); if (U.dial === e.pointerId) U.dial = -1; else if (G) gameInput(G, 'up'); };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  window.addEventListener('keydown', (e) => { if (U.on && e.code === 'Escape') quit(app); });
  return U;
}

function note(U, q, now) { // ce que la partie vient de produire, pour l'œil, l'oreille et le doigt (le monde le reçoit par pickFeed)
  const F = U.F;
  if (q.k === 'set') { F.ok[q.j | 0] = now; if (q.dial) F.dialOk = now; playUi('syn_equip_metal', 0.5, q.half ? 1.3 : 1.7); hapticTap('medium'); }
  else if (q.k === 'miss') { F.bad = now; F.badJ = q.j; playUi(q.loud ? 'syn_thud' : 'syn_equip_metal', q.loud ? 0.8 : 0.5, 0.75); hapticTap('heavy'); }
  else if (q.k === 'drop') { if (q.flash) F.flash = now; else { F.bad = now; F.badJ = q.j; } playUi('syn_drop', 0.5, 1.2); hapticTap('light'); }
  else if (q.k === 'tick') { const on = q.dial && contactOf(U.J.G); playUi('ui_iron_click', on ? 0.4 : 0.16, on ? 0.8 : q.dial ? 1.9 : 1.2); if (on) hapticTap('medium'); } // au cran, le clic est plus sourd
  else if (q.k === 'stage' || q.k === 'open') { playUi('syn_chime', q.k === 'open' ? 0.6 : 0.4, q.k === 'open' ? 1 : 1.4); hapticTap('heavy'); }
}
function texts(U) { // le geste à faire et ce qu'il reste au crochet ; réécrits seulement quand ils changent
  const G = U.J.G, left = G.wear + 1 - G.miss, key = G.k + G.phase + ':' + left + ':' + G.done; if (key === U.key) return; U.key = key;
  U.tip.textContent = G.done === 1 ? 'Ça cède.' : G.done === 2 ? 'Le crochet casse.' : G.k === 'seal' ? (G.phase === 0 ? 'Regarde les runes s\'éclairer…' : 'À toi : touche-les dans le même ordre. Le cœur du sceau les remontre, mais il luit et on le voit de loin.')
    : G.k === 'strong' && G.phase === 1 ? 'La roue à secret : glisse le doigt. Arrête-toi sur le cran, puis repars dans l\'autre sens.' : MECH[G.k].how;
  U.w.textContent = '';
  if (G.wear >= 50) { U.w.textContent = 'À mains nues : rien à casser, mais la chaîne s\'entend de loin.'; return; }
  h('span', null, U.w, 'Crochet'); for (let k = 0; k <= G.wear; k++) h('i', k < left ? '' : 'off', U.w);
}
function frame(app, U, now) { // chaque image tant que l'écran est ouvert
  if (!U.on) return;
  const s = app.state, J = U.J, G = J.G, dt = Math.max(0, Math.min(50, now - U.last)); U.last = now; U.F.now = now;
  if (U.done) { if (now > U.done) return closePick(app); }
  else if (!s || jobOf(s) !== J || !J.on) return closePick(app); // interpellé, attaqué, éloigné
  else {
    gameStep(G, dt); for (const q of G.ev) note(U, q, now);
    const r = pickFeed(s);
    if (r && (r.open || r.broke)) { U.done = now + END_MS; const t = app.hud && app.hud.toast; if (t && r.text) { t.textContent = r.text; t.classList.add('on'); clearTimeout(U.tt); U.tt = setTimeout(() => t.classList.remove('on'), 3200); } }
  }
  const cv = U.cv, W = cv.clientWidth || 340, H = cv.clientHeight || 220, dpr = Math.min(3, window.devicePixelRatio || 1);
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); drawPick(c, G, W, H, U.F); texts(U);
  requestAnimationFrame((t) => frame(app, U, t));
}

// Ouvre l'écran sur la partie r (pick_job.pickStart) ; at = { x, y, h } : la serrure, en cases (fractions admises) et en mètres de haut.
export function openPick(app, r, at) {
  const U = ui(app); if (!U.el || !r || !r.game) return false;
  const m = r.mech, land = innerWidth > innerHeight;
  Object.assign(U, { J: r.job, on: true, done: 0, dial: -1, key: '', at: at || { x: r.job.x, y: r.job.y, h: 1 }, F: { now: 0, ok: {}, bad: 0, badJ: -1, flash: 0, dialOk: 0 }, last: performance.now() });
  U.h.textContent = m.fr; U.s.textContent = `${MECH[m.k].hard ? 'Mécanisme complexe' : 'Serrure simple'} · force ${m.lvl}${r.tune.dark ? ' · à tâtons dans le noir' : ''}`;
  U.el.hidden = false; document.body.classList.add('pk-on');
  focusOn(app, { x: U.at.x, y: U.at.y }, 3, 0, { pick: 1, by: r.job.i, hold: 1, h: U.at.h, x0: land ? -0.44 : 0, up: land ? 0.08 : 0.42 }); // la caméra plonge sur ses mains, à côté du panneau
  requestAnimationFrame((t) => frame(app, U, t));
  return true;
}
openPick.on = (app) => !!(app.pickUi && app.pickUi.on);

// Referme l'écran et rend la vue de jeu (la partie, elle, vit ou meurt dans pick_job).
export function closePick(app) {
  const U = app.pickUi; if (!U || !U.on) return false;
  U.on = false; U.dial = -1; if (U.el) { U.el.hidden = true; document.body.classList.remove('pk-on'); }
  focusOn(app, { x: U.at.x, y: U.at.y }, 1);
  return true;
}
