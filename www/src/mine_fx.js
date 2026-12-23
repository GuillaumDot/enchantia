// www/src/mine_fx.js — Entrer dans la mine, en sortir, monter et descendre à l'échelle : fondu au noir, bruit de pas sur la roche, nom du lieu au bandeau.
// Le passage lui-même est fait par la simulation (mine_walk.useMine) au plus noir du fondu. Le coup de pic qui ouvre une case, la terre qui tombe et
// l'éboulement s'entendent et se voient (événements mine_cut, mine_fall). Un seul passage à la fois : un second appui pendant le fondu ne compte pas.
import { getNpc } from './state.js';
import { fadeTransition } from './gfx_camera.js';
import { spawnParticles } from './vfx3d.js';
import { spawnDebris } from './vfx_physics.js';
import { groundSmooth } from './loco.js';
import { useMine } from './mine_walk.js';
import { heroOpen } from './mine_found.js';

const N = {}, MS = 300;
const say = (app, m) => { const t = app.hud && app.hud.toast; if (!t || !m) return; t.textContent = m; t.classList.add('on'); clearTimeout(app.mineTT); app.mineTT = setTimeout(() => t.classList.remove('on'), 2800); };

// it : le geste de findMine ou de bumpMine (in, out, down, up).
export function mineFx(app, it) {
  const s = app.state, go = () => { app.mineOn = 0; const q = useMine(s, s.playerIdx, it); if (q.ok && app.ctx) { app.ctx.cam.tx = undefined; app.move = null; app.ctx.needsResync = true; } say(app, q.text); return q; }; // cam.tx : la caméra se pose d'un coup de l'autre côté
  if (app.mineOn) return ''; if (typeof document === 'undefined') return go().text;
  if (it.sub === 'dig') { const no = heroOpen.no(s, s.playerIdx, it); if (no) { say(app, no); return ''; } app.mineOn = 1; app.move = null; fadeTransition(go, '#000', 900); return ''; } // on perce l'entrée
  const no = useMine.no(s, s.playerIdx, it); if (no) { say(app, no); return ''; } // refusé : on le dit, l'écran ne noircit pas
  app.mineOn = 1; app.move = null; fadeTransition(go, '#000', MS); return '';
}

// Événements du cœur (main.onEvents) : la roche cède, un éboulement tombe ; on n'entend que ce qui se passe à l'étage où l'on est.
export function feedMineFx(app, ev) {
  const s = app.state, ctx = app.ctx; let k = 0; if (!ctx || !ctx.vfx || s.playerIdx < 0) return 0;
  for (const e of ev) {
    if (e.t === 'mine_weak') { const d = s.domains.find((q) => q.ug === e.key && q.owner === s.playerIdx); if (d) say(app, `⚒ ${d.name} : le boisage craque. Il faut des planches dans sa réserve, ou étayer.`); continue; }
    if (e.t !== 'mine_cut' && e.t !== 'mine_fall') continue; const p = getNpc(s, s.playerIdx, N), d = Math.max(Math.abs(e.x - p.gridX), Math.abs(e.y - p.gridY)); if (d > 20) continue; k++;
    const x = e.x * 2, z = e.y * 2, y = ctx.hmap ? groundSmooth(ctx.hmap, x, z) : 0, big = e.t === 'mine_fall';
    if (ctx.phys) spawnDebris(ctx.phys, x, y + (big ? 1.8 : 0.7), z, big ? 22 : 10, big ? 5 : 2.6, 0x6a625a); spawnParticles(ctx.vfx, 'dust', x, y + 0.9, z, big ? 18 : 8, big ? 1.6 : 0.8, 1.2, { size: big ? 1.4 : 0.9 });
    if (big && d < 10) app.shake = Math.max(app.shake || 0, 0.6); // le bruit : audio_events.js
  }
  return k;
}
