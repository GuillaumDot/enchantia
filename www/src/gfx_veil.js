// www/src/gfx_veil.js — L'écran de chargement entre deux lieux (rendu seul). Un fondu rouvrait l'image 60 ms après le passage : on voyait le monde se
// refaire (sol, murs, lumière, caméra qui se pose). Ici le noir tient, avec un mot, jusqu'à ce que le lieu d'arrivée soit prêt : resynchronisé, bâti
// (ready), puis quelques images dessinées ; jamais moins de min ms, jamais plus de max. Les doigts ne passent pas au travers pendant l'attente.
//   veil(onMid, ready, { text, ms, min, max, frames, done }) : noircit, appelle onMid au plus noir, rouvre quand ready() est vrai
let el = null, on = false;
export function veil(onMid, ready, o = {}) {
  if (typeof document === 'undefined') { if (onMid) onMid(); if (o.done) o.done(); return true; }
  if (on) return false; on = true; const ms = o.ms || 300, min = o.min || 650, max = o.max || 5000, need = o.frames || 8;
  if (!el) { el = document.createElement('div'); el.id = 'veil'; el.style.cssText = 'position:fixed;inset:0;z-index:46;background:#000;opacity:0;transition:opacity ease-in-out;display:flex;align-items:center;justify-content:center;color:#cdbb94;font:italic 17px/1.4 Georgia,serif;letter-spacing:.04em;pointer-events:none'; document.body.appendChild(el); }
  el.textContent = o.text || ''; el.style.transitionDuration = ms + 'ms'; el.style.pointerEvents = 'auto'; el.style.opacity = '1';
  setTimeout(() => {
    if (onMid) onMid(); const t0 = performance.now(); let n = 0;
    const tick = () => { const dt = performance.now() - t0; let ok = false; try { ok = !ready || ready(); } catch (e) { ok = true; } if (ok) n++; else n = 0; if ((n >= need && dt >= min) || dt >= max) { el.style.opacity = '0'; el.style.pointerEvents = 'none'; on = false; if (o.done) o.done(); } else requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }, ms);
  return true;
}
veil.on = () => on;
