// www/src/ui_slate.js — L'heure de retour au-dessus des commerces fermés tout proches : une petite ardoise à l'écran, « de retour vers 13 h 30 ».
// Sous la caméra haute du jeu l'auvent cache l'ardoise accrochée (gfx_slate.js, qui dit où et quoi) : celle-ci se lit de partout. Rien sur le
// commerce que l'on vise (son étiquette le dit déjà), ni en combat, en causerie, en photo, chez quelqu'un. Quatre au plus, rien de créé par image.
import * as THREE from '../vendor/three.module.min.js';
import { getNpc } from './state.js';
import { roomAt } from './interiors.js';

export const CHIP = Object.freeze({ far: 7, max: 4, top: 92 }); // cases ; ardoises à l'écran ; px : pas sous la boussole
const N = {}, _v = new THREE.Vector3();
const CSS = `.slt-layer{position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:2;transition:opacity .3s}.cine-on .slt-layer,body.seal-open .slt-layer,body.pk-on .slt-layer,body.rd-on .slt-layer,body.bd-on .slt-layer{opacity:0}
.slt{position:absolute;left:0;top:0;display:none;padding:2px 9px 3px;border:2px solid #7a5836;border-radius:4px;background:#262b2ee8;color:#ece8dc;text-align:center;white-space:nowrap;font:12px/1.15 'IM Fell English SC',Georgia,serif;box-shadow:0 2px 6px #000a;will-change:transform}
.slt b{display:block;font-size:20px;line-height:1;font-weight:400}`;

function ui(app) {
  if (app.slt !== undefined) return app.slt; if (typeof document === 'undefined' || !app.ctx) return (app.slt = null);
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); const layer = document.createElement('div'); layer.className = 'slt-layer'; document.body.appendChild(layer);
  const L = []; for (let i = 0; i < CHIP.max; i++) { const d = document.createElement('div'), t = document.createElement('span'), h = document.createElement('b'); d.className = 'slt'; d.append(t, h); layer.appendChild(d); L.push({ d, t, h, say: '', on: false }); }
  return (app.slt = { L, hud: document.getElementById('hud') });
}
// Par image, après le dessin (à sa place exacte, comme l'étiquette) ; it : ce que vise le bouton du contexte.
export function stepSlateUi(app, it) {
  const U = ui(app), s = app.state, G = app.ctx && app.ctx.slate; if (!U || !s || !G) return 0; const p = getNpc(s, s.playerIdx, N), B = app.ctx.slateBox || (app.ctx.slateBox = []); let k = 0; B.length = 0;
  if (G.at.length && !s.combat && !(app.talkIdx >= 0) && !(U.hud && U.hud.classList.contains('photo')) && !roomAt(p.gridX, p.gridY)) {
    const cam = app.ctx.camera, W = (app.ctx.vw || app.ctx.canvas.clientWidth), H = (app.ctx.vh || app.ctx.canvas.clientHeight);
    for (const q of G.at) {
      if (k >= CHIP.max) break; const P = q.P; if (Math.max(Math.abs(P.x - p.gridX), Math.abs(P.y - p.gridY)) > CHIP.far || (it && (P.rm ? it.kind === 'room' && it.rid === P.rm.id : it.kind === 'use' && it.id === P.sid))) continue;
      _v.set(q.x, q.y, q.z).project(cam); const y = (-_v.y * 0.5 + 0.5) * H; if (_v.z > 1 || Math.abs(_v.x) > 0.94 || y < CHIP.top || _v.y < -0.92) continue; const c = U.L[k++], say = q.w.lead + q.w.h + (P.rm ? P.fr : '');
      if (c.say !== say) { c.say = say; c.t.textContent = P.rm ? `${P.fr} · ${q.w.lead}` : q.w.lead; c.h.textContent = q.w.h; } if (!c.on) { c.on = true; c.d.style.display = 'block'; }
      c.d.style.transform = `translate3d(${((_v.x * 0.5 + 0.5) * W).toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,-100%)`; if (!c.b || c.b.say !== say) c.b = { say, bw: c.d.offsetWidth, bh: c.d.offsetHeight, soft: true }; c.b.x = (_v.x * 0.5 + 0.5) * W; c.b.y = y; B.push(c.b); // une parole ne se pose pas dessus (npc_barks.js)
    }
  }
  for (let j = k; j < CHIP.max; j++) if (U.L[j].on) { U.L[j].on = false; U.L[j].d.style.display = 'none'; }
  return k;
}
