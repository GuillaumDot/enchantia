// www/src/gfx_perf.js — Garde 60 FPS iPhone : mesure glissante, baisse auto du Tier sous 50 FPS, overlay FPS/draw calls (?fps dans l'URL).
const WIN = 90, LOW_FPS = 50, LOW_HOLD_S = 3, COOLDOWN_S = 8;

export function createPerfMonitor(ctx) {
  const show = typeof location !== 'undefined' && /[?&]fps\b/.test(location.search);
  let el = null;
  if (show && typeof document !== 'undefined') {
    el = document.createElement('div');
    el.style.cssText = 'position:fixed;left:max(8px,env(safe-area-inset-left));top:max(8px,env(safe-area-inset-top));z-index:60;font:11px/1.3 monospace;color:#c9e0a0;background:rgba(0,0,0,.6);padding:4px 6px;border-radius:4px;pointer-events:none;white-space:pre';
    document.body.appendChild(el);
  }
  const p = ctx.perf = { el, dts: new Float32Array(WIN), i: 0, n: 0, sum: 0, low: 0, cool: 0, t: 0, fps: 60, downgrades: 0 };
  return p;
}

export function stepPerf(ctx, dt, onDowngrade) { // 0 allocation par frame (hors texte de l'overlay, 2x/s)
  const p = ctx.perf; if (!p || dt <= 0) return 60;
  p.sum += dt - p.dts[p.i]; p.dts[p.i] = dt; p.i = (p.i + 1) % WIN; if (p.n < WIN) p.n++;
  p.fps = p.n / Math.max(1e-3, p.sum);
  p.cool = Math.max(0, p.cool - dt); p.t += dt;
  if (p.n === WIN && p.fps < LOW_FPS && ctx.tier > 0 && p.cool === 0) {
    if ((p.low += dt) > LOW_HOLD_S) { p.low = 0; p.cool = COOLDOWN_S; p.downgrades++; p.n = 0; p.sum = 0; p.dts.fill(0); if (onDowngrade) onDowngrade(ctx.tier - 1); }
  } else p.low = Math.max(0, p.low - dt * 0.5);
  if (p.el && p.t > 0.5) {
    p.t = 0; const r = ctx.renderer.info;
    p.el.textContent = `${p.fps.toFixed(0)} FPS · Tier ${ctx.tier}${p.downgrades ? ' (auto -' + p.downgrades + ')' : ''}\n${r.render.calls} draws · ${(r.render.triangles / 1000).toFixed(0)}k tris\n${r.memory.geometries} geo · ${r.memory.textures} tex`;
  }
  return p.fps;
}
