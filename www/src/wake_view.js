// www/src/wake_view.js — Ouvrir les yeux avec le héros. L'écran est noir comme des paupières fermées ; derrière, le jeu se prépare
// (shaders compilés, textures envoyées, premières images jouées à vide) : les yeux ne s'ouvrent que lorsque les images arrivent
// régulièrement, si bien que la première image vue est déjà fluide. Puis : une fente floue (il est encore couché), un battement de
// cils, et les yeux s'ouvrent pour de bon pendant qu'il se relève ; la caméra part de près et bas, à hauteur d'homme couché, et
// remonte avec lui. Sert au début d'une partie (après « Commencer »), à la reprise, et au réveil d'un sommeil ou d'un évanouissement.
import { playAction, playWakeUp } from './anim3d.js';
import { ZOOM_TIERS } from './gfx_camera.js';
import { shadowMerge } from './gfx_shadow.js';

export const WAKEV = { near: 60, ready: 5, d: 3.6, wait: 2.6, body: 6, okMs: 38, okN: 5, blur: 9, pitch0: 0.44, zoom0: 2.1 }; // préchauffage : corps simples à moins de near m ; durée (s), attente max des images régulières, du corps détaillé, seuil (ms), nombre, flou (px), caméra de départ
const W = { el: null, top: null, bot: null, veil: null, t: -1, wait: 0, ok: 0, app: null, pm: null, woke: false, then: null, soft: false };
const sm = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const lid = (top) => { const d = document.createElement('div'); d.style.cssText = `position:absolute;left:-10%;width:120%;height:52%;background:#000;${top ? 'top:0;border-radius:0 0 50% 50%/0 0 26% 26%' : 'bottom:0;border-radius:50% 50% 0 0/26% 26% 0 0'};will-change:transform`; return d; };

function build() {
  const el = document.createElement('div'); el.id = 'wake'; el.style.cssText = 'position:fixed;inset:0;z-index:60;pointer-events:none;overflow:hidden';
  const veil = document.createElement('div'); veil.style.cssText = 'position:absolute;inset:0;background:radial-gradient(ellipse at center,rgba(0,0,0,0) 35%,rgba(0,0,0,.85) 100%)';
  W.top = lid(true); W.bot = lid(false); W.veil = veil; el.append(veil, W.top, W.bot); document.body.appendChild(el); return el;
}

// Ouverture des paupières (0 fermées, 1 ouvertes) au temps k (0..1) : une fente, un battement, puis grandes ouvertes.
export function lidsAt(k) { return k < 0.22 ? sm(k / 0.22) * 0.32 : k < 0.34 ? 0.32 - sm((k - 0.22) / 0.12) * 0.27 : 0.05 + sm((k - 0.34) / 0.6) * 0.95; }

function warm(app) { // tout compiler pendant que les yeux sont fermés : pas de saccade à la première image
  const c = app.ctx; if (!c || !c.renderer || c.warmAt === (c.frame | 0)) return; c.warmAt = c.frame | 0; // déjà fait, aucune image dessinée depuis
  const far = warm.far(c);
  try { c.renderer.compile(c.scene, c.camera); shadowMerge.warm(c.renderer, c.scene, c.camera); } catch (e) { /* contexte perdu : il se refera */ } finally { for (const o of far) o.isMesh = true; }
}
// Compiler lit la géométrie de tout ce qui est dans la scène : les 800 corps simples étaient alors cuits d'un coup au lancement (30 Mo,
// une demi-seconde), pour rien. Les pièces lointaines jamais regardées (raw, gfx_human.js) sont sautées, sauf ce qu'il faut pour voir passer
// leurs deux matières. Rend les pièces sautées, à remettre après.
warm.far = (c) => {
  const far = [], seen = new Set(), f = c.focus || { x: 0, z: 0 };
  for (const m of (c.entityMeshes || new Map()).values()) {
    const near = Math.hypot(m.position.x - f.x, m.position.z - f.z) < WAKEV.near;
    m.traverse((o) => { if (!o.raw) return; if (near || seen.size < 2) for (const k of [].concat(o.material)) seen.add(k); else { o.isMesh = false; far.push(o); } });
  }
  return far;
};
closeEyes.far = warm.far;

// Avant la toute première image (main.startGame) : tous les programmes demandés d'un coup, le navigateur les compile en parallèle et le
// titre reste vivant ; sans cela la première image les compilait un par un, écran figé. Lumières et ciel doivent être posés : ils font
// partie du programme (sinon tout est compilé deux fois). Au plus WAKEV.ready s : la partie part de toute façon.
closeEyes.ready = async (app) => {
  const c = app.ctx, gl = c && c.renderer && c.renderer.getContext(); if (!gl) return 0;
  warm(app); const x = gl.getExtension('KHR_parallel_shader_compile'), t0 = performance.now(); if (!x) return 0;
  const L = c.renderer.info.programs.map((p) => p.program);
  while (performance.now() - t0 < WAKEV.ready * 1000 && L.some((p) => gl.isProgram(p) && !gl.getProgramParameter(p, x.COMPLETION_STATUS_KHR))) await new Promise((k) => setTimeout(k, 16));
  return performance.now() - t0;
};

// Les yeux se ferment (noir tout de suite). opt.pm : le héros (il est couché jusqu'au réveil) ; opt.then : appelé, yeux ouverts ;
// opt.soft : simple voile noir le temps que les images soient régulières (création du héros), sans sommeil ni battement.
export function closeEyes(app, opt = {}) {
  if (typeof document === 'undefined') return false;
  W.el = W.el || build(); W.app = app; W.pm = opt.pm && opt.pm.userData ? opt.pm : null; W.t = -1; W.wait = 0; W.ok = 0; W.woke = false; W.then = opt.then || null; W.soft = !!opt.soft;
  W.top.style.transform = 'translateY(0)'; W.bot.style.transform = 'translateY(0)'; W.el.style.backdropFilter = W.el.style.webkitBackdropFilter = `blur(${WAKEV.blur}px)`;
  if (W.pm && W.pm.userData.rig && !W.soft) playAction(W.pm, 'sleep'); // couché : il dort encore
  warm(app); return true;
}
closeEyes.open = () => !!W.el; // les yeux sont encore (en partie) fermés

// Chaque image (main.frame) : attendre des images régulières, puis ouvrir les yeux.
export function stepWake(app, dt) {
  if (!W.el) return;
  const cam = app.ctx && app.ctx.cam;
  if (W.t < 0) {
    W.wait += dt; W.ok = dt * 1000 < WAKEV.okMs ? W.ok + 1 : 0;
    if ((W.ok < WAKEV.okN && W.wait < WAKEV.wait) || (W.pm && !W.soft && !W.pm.userData.rig && W.wait < WAKEV.body)) return; // son vrai corps d'abord : on se réveille couché, pas debout
    W.t = 0; if (cam && !W.soft) { cam.zoomT = cam.zoomV = WAKEV.zoom0; cam.pitchT = cam.pitch = WAKEV.pitch0; }
  }
  W.t += dt; const k = Math.min(1, W.t / (W.soft ? 1.1 : WAKEV.d)), o = W.soft ? sm(k) : lidsAt(k);
  if (!W.woke && k > 0.3 && !W.soft) { W.woke = true; if (W.pm) { W.pm.userData.nap = null; playWakeUp(W.pm); } } // il se relève quand les yeux s'ouvrent pour de bon
  W.top.style.transform = `translateY(${-o * 104}%)`; W.bot.style.transform = `translateY(${o * 104}%)`;
  const b = (1 - sm(k / 0.85)) * WAKEV.blur; W.el.style.backdropFilter = W.el.style.webkitBackdropFilter = b > 0.2 ? `blur(${b.toFixed(1)}px)` : 'none';
  W.veil.style.opacity = String(1 - sm((k - 0.5) / 0.5));
  if (cam && k > 0.35 && !W.soft) { const r = sm((k - 0.35) / 0.65); cam.pitchT = WAKEV.pitch0 + (0.72 - WAKEV.pitch0) * r; cam.zoomT = WAKEV.zoom0 + (ZOOM_TIERS[1] - WAKEV.zoom0) * r; } // la caméra remonte avec lui
  if (k >= 1) { W.el.remove(); W.el = null; const f = W.then; W.then = null; if (f) f(app); }
}
