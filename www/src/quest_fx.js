// www/src/quest_fx.js — Marqueurs au-dessus des PNJ (images du Bloc 5) : quête à prendre, quête à rendre, PNJ à qui parler.
// Fait aussi avancer les quêtes (quests.stepQuests), affiche leurs annonces et le suivi à l'écran (ui_quests.js).
// Les alertes de menace gardent leur « ! » rouge (threat_fx.js). Pool DOM fixe ; la liste des PNJ est recalculée 2 fois par seconde.
import * as THREE from '../vendor/three.module.min.js';
import { getNpc } from './state.js';
import { npcChoose } from './interact_npc.js';
import { stepQuests } from './quests.js';
import { updateQuestTracker } from './ui_quests.js';
import { openWindow } from './ui_menus.js';

const MAX = 6, RANGE = 14, N = {}, _v = new THREE.Vector3();
const FILE = ['', 'marker_quest_available', '', 'marker_quest_turnin', 'marker_interact'];
const CSS = `.q-layer{position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:3}
.q-m{position:absolute;left:0;top:0;width:36px;height:36px;margin:-38px 0 0 -18px;display:none;background:center/contain no-repeat;will-change:transform;filter:drop-shadow(0 2px 3px #000a)}
.q-m.k3{animation:q-bob 1s ease-in-out infinite alternate}@keyframes q-bob{from{opacity:.75}to{opacity:1}}`;

function fx(app) {
  if (app.qfx !== undefined) return app.qfx;
  if (typeof document === 'undefined' || !app.ctx) return (app.qfx = null);
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const layer = document.createElement('div'); layer.className = 'q-layer'; document.body.appendChild(layer);
  const marks = []; for (let i = 0; i < MAX; i++) { const d = document.createElement('div'); d.className = 'q-m'; layer.appendChild(d); marks.push({ d, k: 0 }); }
  app.openQuests = () => openWindow(app, 'quests');
  return (app.qfx = { layer, marks, list: [], t: 9, say: 0 });
}

export function questMarks(s, talkIdx = -1, out = []) { // pur : [idx, état] des PNJ proches (1 à prendre, 3 à rendre, 4 parler)
  out.length = 0;
  if (!s || s.playerIdx < 0) return out;
  const p = getNpc(s, s.playerIdx, N), px = p.gridX, py = p.gridY;
  for (let i = 0; i < s.npcCount && out.length < MAX * 2; i++) {
    if (i === s.playerIdx) continue;
    const f = s.dv.getUint32(i * 64 + 32, true); if (!(f & 1) || f & (256 | 4096 | 4)) continue; // vivant, ni bête, ni hostile, ni en combat
    const n = getNpc(s, i, N); if (Math.abs(n.gridX - px) > RANGE || Math.abs(n.gridY - py) > RANGE) continue;
    const q = npcChoose.questState(s, i), k = q === 1 || q === 3 ? q : i === talkIdx ? 4 : 0;
    if (k) out.push(i, k);
  }
  return out;
}

export function stepQuestFx(app, dt, it) { // par frame ; `it` = interaction contextuelle courante (gameplay.findInteraction)
  const F = fx(app), s = app.state; if (!F || !s) return;
  const hud = document.getElementById('hud'), hide = s.combat || app.talkIdx >= 0 || (hud && hud.classList.contains('photo'));
  F.layer.style.display = hide ? 'none' : 'block';
  if ((F.t += dt) > 0.5) { // 2 fois par seconde : avancement des quêtes (même en combat), marqueurs, suivi, annonces une à une
    F.t = 0; stepQuests(s); questMarks(s, it && it.kind === 'talk' ? it.idx : -1, F.list); updateQuestTracker(app, hide);
    const t = app.hud && app.hud.toast, q = s.qnews;
    if (--F.say <= 0 && t && q && q.length) { F.say = 5; t.textContent = q.shift(); t.classList.add('on'); clearTimeout(F.tt); F.tt = setTimeout(() => t.classList.remove('on'), 3000); }
  }
  let k = 0;
  if (!hide) {
    const cam = app.ctx.camera, w = (app.ctx.vw || app.ctx.canvas.clientWidth), h = (app.ctx.vh || app.ctx.canvas.clientHeight);
    for (let j = 0; j < F.list.length && k < MAX; j += 2) {
      const mesh = app.ctx.entityMeshes.get(getNpc(s, F.list[j], N).entityId); if (!mesh || !mesh.visible) continue;
      const u = mesh.userData, p = mesh.position;
      _v.set(p.x, p.y + (u.age === 1 ? 1.5 : 2.35 * (u.look ? u.look.height || 1 : 1)), p.z).project(cam);
      if (_v.z > 1 || Math.abs(_v.x) > 1 || Math.abs(_v.y) > 1) continue;
      const M = F.marks[k++], kind = F.list[j + 1];
      if (M.k !== kind) { M.k = kind; M.d.className = 'q-m k' + kind; M.d.style.backgroundImage = `url(./textures/${FILE[kind]}.webp)`; }
      M.d.style.display = 'block'; M.d.style.transform = `translate3d(${((_v.x * 0.5 + 0.5) * w) | 0}px,${((-_v.y * 0.5 + 0.5) * h) | 0}px,0)`;
    }
  }
  for (; k < MAX; k++) if (F.marks[k].d.style.display !== 'none') F.marks[k].d.style.display = 'none';
}
