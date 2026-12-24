// www/src/sewer_fx.js — Les bouches du souterrain à l'écran (rendu). En ville et au village, une bouche d'égout contre le mur d'une maison (sewer.js) : elle
// épouse la pente de la rue, sa grille se lève et retombe ; condamnée, l'arc est muré et des pierres la couvrent. Ailleurs, un porche de pierre, ou un tas
// de gravats. Descendre : on dit d'abord ce qui manque ; sinon le héros vient à la grille, la soulève, l'écran noircit et le trajet se fait (under_road.js) au
// plus noir ; de l'autre côté la grille retombe derrière lui. Un pas, un coup, et il renonce : la grille se referme.
//   syncMouths(ctx, B, s, p, { want, groundY })   deux fois par seconde (gfx_river.js)      syncMouths.frame(B, dt)   à chaque image : les grilles qui bougent
//   sewerRun(app, it, pm) -> ce qui l'empêche, ou ''                                        sewerRun.step(app, dt)    à chaque image (artery_fx.js)
import { mouthsOf, underAct } from './under_road.js';
import { useEnv } from './interact_env.js';
import { getNpc } from './state.js';
import { groundSmooth } from './loco.js';
import { playGesture } from './anim_live.js';
import { fadeTransition } from './gfx_camera.js';
import { playAt } from './audio.js';
import { resolveSoundAsset } from './native_bridge.js';

const P = {}, FAR = 30, OPEN = -1.6, FOOT = [[0, 0], [-0.55, -0.7], [0.55, -0.7], [-0.55, 0.6], [0.55, 0.6], [0, 0.6], [-0.55, 0], [0.55, 0]]; // le pourtour du modèle, en mètres ; OPEN : la grille levée, un peu avant l'avaloir
const swings = (B) => B.ugs || (B.ugs = new Map());

// La pente du sol sous le modèle, et de quoi le soulever pour qu'aucune bosse ne recouvre le puits.
function lay(ctx, o, x, z, rot) {
  const c = Math.cos(rot), n = Math.sin(rot), h = FOOT.map(([a, b]) => groundSmooth(ctx.hmap, x + a * c + b * n, z - a * n + b * c)); if (!h.every(Number.isFinite)) return;
  const kz = (h[3] + h[4] - h[1] - h[2]) / 2.6, kx = (h[2] + h[4] - h[1] - h[3]) / 2.2, y0 = h.reduce((v, q, i) => v + q - FOOT[i][0] * kx - FOOT[i][1] * kz, 0) / h.length;
  o.rotation.order = 'YXZ'; o.rotation.x = -Math.atan(kz); o.rotation.z = Math.atan(kx); o.position.y = y0 + Math.max(0, ...h.map((q, i) => q - y0 - FOOT[i][0] * kx - FOOT[i][1] * kz));
}
export function syncMouths(ctx, B, s, p, H) {
  const U = s.w && s.w.zn && s.w.zn.a.ug; let n = 0; if (!U) return 0;
  if (s.grid && !s.grid.drains) { s.grid.drains = new Set(mouthsOf(s).filter((m) => m.sew).map((m) => m.x + ',' + m.y)); if (mouthsOf(s).some((m) => m.sew && Math.abs(m.x - p.gridX) < 34 && Math.abs(m.y - p.gridY) < 34)) ctx.needsResync = true; } // l'herbe déjà posée dessus s'en va (gfx_flora_edge.js)
  for (const m of mouthsOf(s)) {
    if (Math.abs(m.x - p.gridX) > FAR || Math.abs(m.y - p.gridY) > FAR) continue; const shut = U[2 + m.m] !== undefined && U[2 + m.m] <= 0, x = m.px * 2, z = m.py * 2, y = H.groundY(ctx, m.x, m.y); n++;
    if (!m.sew) { H.want(ctx, B, 'ug' + m.m, shut ? 'rubble_pile' : 'cave_entrance', x, y - (shut ? 0 : 0.05), z, m.rot, shut ? 1.4 : 0.42); continue; }
    const o = H.want(ctx, B, 'ug' + m.m, shut ? 'sewer_shut' : 'sewer_mouth', x, y, z, m.rot, 1); if (o && ctx.hmap) lay(ctx, o, x, z, m.rot);
  }
  return n;
}
syncMouths.frame = (B, dt) => {
  if (!B.ugs || !B.ugs.size) return;
  for (const [m, g] of B.ugs) {
    if ((g.w -= dt) > 0) g.v = 0; else if (g.to) { g.a = Math.max(OPEN, g.a - dt * (0.6 + 3 * Math.min(1, -g.a + 0.1))); } else { g.v += dt * 7; g.a = Math.min(0, g.a + g.v * dt); } // levée à bras, elle retombe de son poids
    const o = B.objs.get('ug' + m), v = o && o.getObjectByName('Pivot_Grate'); if (v) v.rotation.x = g.a;
    if (!g.to && g.a >= 0) { B.ugs.delete(m); if (o) playAt('syn_mat_metal', o.position.x, 0.2, o.position.z, 0.9, 0.62); }
  }
};
const swing = (app, q, to, a, w = 0) => { const B = app.ctx && app.ctx.build; if (B && q && q.sew) swings(B).set(q.m, { to, a: a ?? (swings(B).get(q.m) || { a: 0 }).a, w, v: 0 }); }; // une galerie n'a pas de grille
const say = (app, t) => { const e = app.hud && app.hud.toast; if (!e || !t) return; e.textContent = t; e.classList.add('on'); clearTimeout(e._life); e._life = setTimeout(() => e.classList.remove('on'), 4200); if (app.socUi) app.socUi.t = Math.max(app.socUi.t, performance.now() + 3600); }; // la loi du bourg où il ressort attend son tour (ui_society.js)
const steps = () => { const f = resolveSoundAsset('step_stone'); for (let i = 0; i < 4; i++) setTimeout(() => f(), i * 170); };

const gone = (app, C) => { const s = app.state, p = getNpc(s, s.playerIdx, P); return !!s.combat || !!app.move || p.gridX !== C.x || p.gridY !== C.y || !!(app.dlg && app.dlg.src); }; // il s'en va, on l'attaque, on lui parle

function pass(app, C) { // au plus noir : des heures sous terre, puis l'autre bouche
  app.sewer = null; if (gone(app, C)) { swing(app, C.q, 0); return { ok: false, text: '' }; } const s = app.state, r = useEnv(s, s.playerIdx, C.it, 'ug_go'), L = mouthsOf(s); swing(app, C.q, 0); if (!r.ok || !app.ctx) { say(app, r.text); return r; }
  if (app.ctx.cam) app.ctx.cam.tx = undefined; app.move = null; app.ctx.needsResync = true; swing(app, L[r.to], 0, OPEN, 0.9); say(app, r.text); return r; // cam.tx : la caméra se pose d'un coup de l'autre côté
}
export function sewerRun(app, it, pm) {
  const s = app.state, q = mouthsOf(s)[it.m]; if (!q || app.sewer) return ''; const no = s.combat ? 'Pas le moment !' : underAct.no(s, s.playerIdx, it); if (no) return no;
  const p = getNpc(s, s.playerIdx, P), C = app.sewer = { it: { ...it, opt: 'ug_go' }, q, x: p.gridX, y: p.gridY, t: 0, up: 0 }; app.move = null; if (typeof document === 'undefined') return pass(app, C).text;
  if (!q.sew) { C.t = 0.05; C.up = 1; return ''; }
  const X = q.px * 2, Z = q.py * 2, fx = Math.sin(q.rot), fz = Math.cos(q.rot), y = app.ctx.hmap ? groundSmooth(app.ctx.hmap, X, Z) : 0; let d = 0;
  if (pm) { playGesture(app, pm, C.it, 'ug_go', '', X + fx * 0.3, y, Z + fz * 0.3, null); const u = { x: X + fx * 0.98, z: Z + fz * 0.98 }; d = Math.hypot(u.x - pm.position.x, u.z - pm.position.z); if (d < 4) pm.userData.spot = u; } // devant la grille, face au mur
  C.t = Math.min(2.6, 1.1 + d / 1.6); return '';
}
sewerRun.step = (app, dt) => {
  const C = app.sewer, s = app.state; if (!C || !s || C.on) return; if (gone(app, C)) { app.sewer = null; if (C.up) swing(app, C.q, 0); return; }
  if ((C.t -= dt) > 0) return;
  if (!C.up) { C.up = 1; C.t = 0.85; swing(app, C.q, 1); playAt('syn_gate', C.q.px * 2, 0.3, C.q.py * 2, 0.5, 1.25); return; }
  C.on = 1; if (C.q.sew) playAt('syn_splash', C.q.px * 2, 0, C.q.py * 2, 0.25, 0.8); steps(); fadeTransition(() => pass(app, C), '#000', 420);
};
