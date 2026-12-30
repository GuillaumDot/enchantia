// www/src/gfx_perf.js — Garde 60 FPS iPhone, en deux étages, sans jamais geler le jeu :
// 1) Résolution adaptative : l'échelle de rendu (0,62 à 1 × le pixelRatio du Tier) suit le débit mesuré. Elle baisse dès que deux
//    fenêtres d'une demi-seconde passent sous 54 FPS (en proportion du retard), et remonte par petits pas quand le débit tient,
//    avec un délai doublé après chaque essai raté (pas de pompage).
// 2) Si l'échelle est au plancher et que le débit reste sous 50 FPS pendant 3 s : baisse du Tier (ombres, lumières, distance de vue).
// La cause de la lenteur (écran bridé, processeur, carte graphique) est jugée d'abord par gfx_pace.js : la netteté ne baisse que si elle y peut quelque chose.
// Écran bridé à 30 images (économie d'énergie d'iOS) : tous les seuils sont divisés par deux (createPerfMonitor.hz).
// Statistiques pour le diagnostic des Réglages : moyenne, 1 % des images les plus lentes, échelle, Tier. Overlay avec ?fps dans l'URL.
import { paceState, countPace, judgePace } from './gfx_pace.js';

const WIN = 90, LOW_FPS = 50, LOW_HOLD_S = 3, COOLDOWN_S = 8;
const SCALE_MIN = 0.62, DOWN_FPS = 54, UP_FPS = 58.5, EVAL_S = 0.5, GRACE_S = 4, PROBE_S = 5, PROBE_MAX_S = 80;

export function createPerfMonitor(ctx) {
  const show = typeof location !== 'undefined' && /[?&]fps\b/.test(location.search);
  let el = null;
  if (show && typeof document !== 'undefined') {
    el = document.createElement('div');
    el.style.cssText = 'position:fixed;left:max(8px,env(safe-area-inset-left));top:max(8px,env(safe-area-inset-top));z-index:60;font:11px/1.3 monospace;color:#c9e0a0;background:rgba(0,0,0,.6);padding:4px 6px;border-radius:4px;pointer-events:none;white-space:pre';
    document.body.appendChild(el);
  }
  const p = ctx.perf = { el, dts: new Float32Array(WIN), i: 0, n: 0, sum: 0, low: 0, cool: 0, t: 0, fps: 60, downgrades: 0,
    scale: 1, apply: null, lock: false, age: 0, et: 0, en: 0, bad: 0, good: 0, probe: PROBE_S, tried: 0, k: createPerfMonitor.hz < 45 ? 0.5 : 1,
    hist: new Uint32Array(64), frames: 0, total: 0, cpu: false, pc: paceState() }; // hist : images par durée (ms) pour le 1 % bas
  return p;
}

function setScale(p, k) {
  k = Math.max(SCALE_MIN, Math.min(1, Math.round(k * 20) / 20)); // pas de 5 % : peu de réallocations du tampon
  if (k === p.scale) return false;
  p.scale = k; if (p.apply) p.apply(k);
  p.n = 0; p.sum = 0; p.i = 0; p.dts.fill(0); // la mesure glissante repart sur la nouvelle taille
  return true;
}

function adapt(p, fps) { // une décision par demi-seconde ; p.k = 0,5 si l'écran est bridé à 30 images (mode économie d'énergie d'iOS)
  fps /= p.k;
  if (fps < DOWN_FPS) {
    p.good = 0;
    if (++p.bad >= 2) { p.bad = 0; if (p.tried && p.age - p.tried < 6) p.probe = Math.min(PROBE_MAX_S, p.probe * 2); p.tried = 0; setScale(p, p.scale * Math.max(0.72, Math.sqrt(fps / 60) * 0.98)); }
  } else {
    p.bad = 0;
    if (fps >= UP_FPS && p.scale < 1 && (p.good += EVAL_S) >= p.probe) { p.good = 0; p.tried = p.age; setScale(p, p.scale + 0.05); } // essai : une marche plus haut
    else if (p.tried && p.age - p.tried > 12) { p.tried = 0; p.probe = Math.max(PROBE_S, p.probe * 0.5); } // l'essai a tenu
  }
}

export function stepPerf(ctx, dt, onDowngrade) { // 0 allocation par frame (hors texte de l'overlay, 2x/s)
  const p = ctx.perf; if (!p || dt <= 0) return 60;
  p.sum += dt - p.dts[p.i]; p.dts[p.i] = dt; p.i = (p.i + 1) % WIN; if (p.n < WIN) p.n++;
  p.fps = p.n / Math.max(1e-3, p.sum);
  p.cool = Math.max(0, p.cool - dt); p.t += dt; p.age += dt;
  p.hist[Math.min(63, (dt * 1000) | 0)]++; p.frames++; p.total += dt; countPace(p.pc, dt, p.k);
  if (!p.lock && p.age > (p.pc.last ? GRACE_S + 3 : GRACE_S)) { // les premières secondes chargent des modèles : pas de décision
    p.et += dt; p.en++;
    if (p.et >= EVAL_S) { const f = p.en / p.et; if (!judgePace(ctx, p, f, EVAL_S, DOWN_FPS, UP_FPS, SCALE_MIN, (k) => setScale(p, k), (t) => { p.downgrades = 0; p.cool = COOLDOWN_S; p.n = p.sum = p.i = 0; p.dts.fill(0); if (onDowngrade) onDowngrade(t); })) adapt(p, f); else p.bad = p.good = 0; p.et = 0; p.en = 0; }
  }
  if (p.n === WIN && p.fps < LOW_FPS * p.k && ctx.tier > 0 && p.cool === 0 && (p.scale <= SCALE_MIN + 0.01 || (p.cpu && ctx.lean))) {
    if ((p.low += dt) > LOW_HOLD_S && ctx.throngOn && (ctx.throngMax ?? 64) > 16) { p.low = 0; p.cool = 2; ctx.throngMax = (ctx.throngMax ?? 64) - 16; } // la foule du roi pèse trop pour cet appareil : moins de corps d'abord (npc_life.js), la qualité ensuite
    else if (p.low > LOW_HOLD_S) { p.low = 0; p.cool = COOLDOWN_S; if (!p.downgrades++) p.pc.tier0 = ctx.tier; p.n = 0; p.sum = 0; p.dts.fill(0); p.scale = 1; p.bad = 0; p.good = 0; if (onDowngrade) onDowngrade(ctx.tier - 1); }
  } else p.low = Math.max(0, p.low - dt * 0.5);
  if (p.el && p.t > 0.5) {
    p.t = 0; const r = ctx.renderer.info;
    p.el.textContent = `${p.fps.toFixed(0)} FPS · Tier ${ctx.tier}${p.downgrades ? ' (auto -' + p.downgrades + ')' : ''} · ${Math.round(p.scale * 100)} %\n${r.render.calls} draws · ${(r.render.triangles / 1000).toFixed(0)}k tris\n${r.memory.geometries} geo · ${r.memory.textures} tex`;
  }
  return p.fps;
}

stepPerf.work = (ctx, ms) => { const p = ctx && ctx.perf; if (p) { p.pc.wk += ms; p.pc.wn++; p.pc.last = ms; } }; // main.frame : temps de calcul de cette image
// Diagnostic lisible (Réglages) : { fps, low (1 % des images les plus lentes, en FPS), scale, tier, downgrades, frames, minutes, ms (calcul par image), why (frein), lean }.
stepPerf.stats = (ctx) => {
  const p = ctx && ctx.perf; if (!p || !p.frames) return null;
  let acc = 0, ms = 63; const cut = Math.max(1, Math.ceil(p.frames * 0.01));
  for (let b = 63; b >= 0; b--) { acc += p.hist[b]; if (acc >= cut) { ms = b; break; } }
  return { fps: Math.round(p.frames / Math.max(1e-3, p.total)), low: Math.round(1000 / (ms + 0.5)), scale: p.scale, tier: ctx.tier | 0, downgrades: p.downgrades, frames: p.frames, minutes: p.total / 60, ms: Math.round(p.pc.ms * 10) / 10, why: ctx.pace ? 'pace' : p.pc.why, lean: !!ctx.lean };
};
stepPerf.reset = (ctx) => { const p = ctx && ctx.perf; if (p) { p.hist.fill(0); p.frames = 0; p.total = 0; } };
stepPerf.SCALE_MIN = SCALE_MIN;
// Cadence de l'écran, mesurée sur l'écran titre (rien à dessiner) : 30 = iPhone en mode économie d'énergie -> la cible devient 30 FPS,
// sinon la garde baisserait la qualité pour rien. main.js la renseigne avant de créer le rendu.
createPerfMonitor.hz = 60;
