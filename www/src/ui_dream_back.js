// www/src/ui_dream_back.js — Le rêve revient, à l'écran (dream_back.js dit quoi) : le noir, la brume, une phrase, puis les yeux s'ouvrent
// (wake_view.js). Le jeu attend pendant ce temps ; un toucher l'abrège.
//   feedDream(app, ev)   à chaque lot d'événements : 'sleep' (une vraie nuit), 'woke' (il sort d'un évanouissement).
import { dreamBack } from './dream_back.js';
import { closeEyes } from './wake_view.js';
import { bodyToast } from './ui_body.js';
import { getNpc } from './state.js';

const N = {}, MS = 6500, CSS = `#dream-back{position:fixed;inset:0;z-index:61;background:#07090c;overflow:hidden;display:flex;align-items:center;justify-content:center;animation:db-in .5s ease-out}
#dream-back::before,#dream-back::after{content:'';position:absolute;inset:-30%;background:radial-gradient(closest-side at 30% 60%,rgba(150,166,182,.30),transparent),radial-gradient(closest-side at 72% 40%,rgba(120,138,158,.26),transparent),radial-gradient(closest-side at 50% 85%,rgba(170,182,192,.20),transparent);animation:db-fog 13s ease-in-out infinite alternate}
#dream-back::after{animation-duration:19s;animation-direction:alternate-reverse;opacity:.7}#dream-back p{position:relative;z-index:1;margin:0;max-width:min(78vw,560px);text-align:center;font:italic 20px/1.5 var(--fell,Georgia,serif);color:#e9edf1;text-shadow:0 0 14px #000,0 1px 3px #000;animation:db-say 1.8s .5s ease-out both}
@keyframes db-in{from{opacity:0}}@keyframes db-say{from{opacity:0;filter:blur(6px)}}@keyframes db-fog{to{transform:translate(7%,-4%)}}`;

export function showDream(app, text, then) {
  if (typeof document === 'undefined' || !text || document.getElementById('dream-back')) return false;
  if (!document.getElementById('db-css')) { const st = document.createElement('style'); st.id = 'db-css'; st.textContent = CSS; document.head.appendChild(st); }
  const d = document.createElement('div'), p = document.createElement('p'), was = app.gpuPaused, t0 = performance.now(); d.id = 'dream-back'; p.textContent = text; d.appendChild(p); document.body.appendChild(d); app.gpuPaused = true;
  let over = false; const end = () => { if (over) return; over = true; clearTimeout(id); app.gpuPaused = was; app.last = performance.now(); if (then) then(); requestAnimationFrame(() => d.remove()); }; // les paupières sont déjà closes quand la brume s'en va
  const id = setTimeout(end, MS); d.onclick = (e) => { e.stopPropagation(); if (performance.now() - t0 > 900) end(); }; return true;
}

export function feedDream(app, ev) {
  const s = app.state; if (!s || s.combat || app.creating || !app.ctx) return; const me = s.playerIdx;
  for (const e of ev) {
    const why = e.t === 'sleep' && e.idx === me ? 'sleep' : e.t === 'body' && e.k === 'woke' && e.idx === me ? 'faint' : ''; if (!why) continue;
    const t = dreamBack(s, why, e.mins); if (!t) continue;
    const m = app.ctx.entityMeshes && app.ctx.entityMeshes.get(getNpc(s, me, N).entityId), T = app.hud && app.hud.toast, kept = T && T.classList.contains('on') ? T.textContent : '';
    if (showDream(app, t, () => { app.bodyT = 0; if (kept) bodyToast(app, kept, true); else bodyToast.go(app); app.ctx.needsResync = true; closeEyes(app, { pm: m }); })) { clearTimeout(app.bodyT); app.bodyT = -1; } // ce que le corps avait à dire attend qu'il ouvre les yeux
    return;
  }
}
