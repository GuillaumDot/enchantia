// www/src/ui_lessons.js — Les gestes qui s'apprennent en jouant, à l'écran (lessons.js dit lesquels et quand) : une ligne gravée à la place de l'indice,
// et sous elle « Passer » (ce geste) et « Tout passer » (tous, comme Réglages > Conseils du début). Rien n'attend, rien n'est grisé.
//   stepLessons(app, dt)   par image : ce que le joueur vient de faire (pas, caméra, bouton), puis la ligne, cinq fois par seconde.
import { getNpc } from './state.js';
import { lessons } from './lessons.js';

const N = {}, V = { t: 0, steps: 0, turn: 0, ctx: '', acted: 0, talk: false, free: true, o: null };
const CSS = `#hud .hud-hint.les{display:block;text-align:center}#hud .hud-hint.les[hidden]{display:none}.les b{font-weight:400;display:block}.les.say{color:#e6dcc4;opacity:.95}
.les i{display:block;margin-top:2px}.les i[hidden]{display:none}.les button{pointer-events:auto;background:none;border:0;color:#b9a070;font:italic 12px/1 inherit;font-family:inherit;padding:9px 12px;min-height:34px;text-decoration:underline;text-underline-offset:3px}
#hud.in-combat .hud-hint.les{left:50%;right:auto;top:calc(var(--pad-t) + 62px);bottom:auto;transform:translateX(-50%);max-width:46vw}`;

function build(app) {
  const root = app.hud && app.hud.root; if (!root) return null; const el = (t, c, p) => { const e = document.createElement(t); e.className = c; p.appendChild(e); return e; };
  if (!document.getElementById('les-css')) { const st = el('style', '', document.head); st.id = 'les-css'; st.textContent = CSS; }
  const d = el('div', 'hud-hint les', root); d.hidden = true; const say = el('b', '', d), bar = el('i', '', d), U = { d, say, bar, line: '', n: 0, s: null, at: null, yaw: 0, did: null };
  const btn = (t, f) => { const b = el('button', '', bar); b.textContent = t; b.onclick = (e) => { e.stopPropagation(); f(app.state); U.n = 0; }; }; btn('Passer', lessons.pass); btn('Tout passer', lessons.stop); return U;
}

export function stepLessons(app, dt) {
  const s = app.state; if (!s || s.settings.les === undefined || app.creating) return;
  const U = app.les || (app.les = build(app)); if (!U) return; const p = getNpc(s, s.playerIdx, N), c = app.ctx && app.ctx.cam, J = app.joy;
  if (U.s !== s) { U.s = s; Object.assign(V, { t: 0, steps: 0, turn: 0, acted: 0 }); U.at = [p.gridX, p.gridY]; U.yaw = c ? c.yawT : 0; if (!s.wt || !s.wt.les) lessons.resume(s); }
  V.t += Math.min(dt, 0.1); if (p.gridX !== U.at[0] || p.gridY !== U.at[1]) { V.steps++; U.at[0] = p.gridX; U.at[1] = p.gridY; }
  if (c) { if (c.n > 0 && Math.abs(c.yawT - U.yaw) < 1) V.turn += Math.abs(c.yawT - U.yaw); U.yaw = c.yawT; } // le doigt, pas la caméra d'elle-même
  if ((U.n = (U.n + 1) % 12) !== 1) return;
  V.ctx = J && J.act && !J.act.hidden && J.it ? J.it.label : ''; if (app.acted) { V.acted++; app.acted = 0; } V.talk = app.talkIdx >= 0 || !!(app.dlg && app.dlg.src);
  V.free = !V.talk && !app.tapAct && !(app.ctx.cine && app.ctx.cine.on) && !app.gpuPaused;
  const line = lessons(s, V), hide = !line || V.talk; if (line !== U.line) { U.line = line; if (line) U.say.textContent = line; U.bar.hidden = !lessons.teaching(s); U.d.classList.toggle('say', !lessons.teaching(s)); }
  if (U.d.hidden !== hide) U.d.hidden = hide;
}
