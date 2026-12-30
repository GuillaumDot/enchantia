// www/src/input_move.js — Déplacement libre : joystick tactile flottant (pouce gauche), manette (Gamepad API) et clavier ZQSD/WASD/flèches.
// Zone z-index 0 : les boutons du #hud (placé après) restent prioritaires. Course (stick poussé à fond / Maj / L3) qui fatigue, marche furtive accroupie, glissement le long des obstacles, bouton d'action contextuelle.
import { stepUnstick } from './unstick.js'; import { getNpc, setNpc, dispatchIntent } from './state.js';
import { revealFog, navigateWater } from './explore.js';
import { hapticTap } from './native_bridge.js';
import { stepAwareness, findInteraction } from './gameplay.js';
import { actInteract, stepInteractFx } from './interact_fx.js';
import { feedThreatFx, stepThreatFx } from './threat_fx.js'; import { stepQuestFx } from './quest_fx.js'; import { stepAttackUi } from './ui_attack.js';
import { pathTo, swapAfterStep } from './collide.js';
import { stepGripUi } from './ui_grip.js'; import { totePace } from './tote.js'; // bouton Action ; ce qu'il porte à bras
import { makeWay } from './crowd.js';
import { bumpDoor } from './doors.js'; import { stepInteriorFx } from './gfx_interior.js'; import { stepWardFx } from './ward_fx.js'; import { stepNightFx } from './night_fx.js';
import { paceOf, stagger } from './body.js'; import { waterDrag } from './elem_water.js';
import { bumpPush, dragPace, dragAfterStep } from './movables.js';
import { climbStick, climbBump, stepClimbUi } from './ui_climb.js';
import { vaultStep } from './vault_ui.js';
import { steedOf } from './steed.js'; import { stepWalkFx } from './walk_fx.js';
import { stepClear } from './body_clear.js';
import { markView } from './mark_view.js'; import { UNDER } from './under.js'; import { bumpMine } from './mine_walk.js'; import { mineFx } from './mine_fx.js'; import { stepMineGfx } from './gfx_mine.js'; import { stairFx } from './stairs_fx.js'; import { stairWalk } from './stair_walk.js';
import { placeExplore } from './ui_thumb.js'; import { lookFrom, keyOf } from './act_rank.js'; import { sailPath } from './artery_use.js';

const N = {}, DEAD = 0.18, RUN = 0.86, R_PX = 52; // zone morte, seuil de course, rayon du stick (px)
const STEP_S = [1.0, 1.6, 2.4], RUN_S = 0.5, CELL = 2; // s par case (2 m) : debout 2 m/s (cycle walk 1,0 s), accroupi, couché ; course 4 m/s
const CSS = `.joy-zone{position:fixed;left:0;bottom:0;width:38vw;height:58vh;z-index:0;touch-action:none;-webkit-user-select:none;user-select:none}
.joy-zone.off{pointer-events:none;opacity:.25}
.joy-base{position:absolute;width:${R_PX * 2 + 40}px;height:${R_PX * 2 + 40}px;margin:-${R_PX + 20}px 0 0 -${R_PX + 20}px;border-radius:50%;
background:radial-gradient(circle,rgba(20,16,12,.15) 40%,rgba(20,16,12,.55) 70%);border:2px solid rgba(138,106,66,.55);box-shadow:inset 0 0 18px #000;opacity:.55;transition:opacity .2s}
.joy-zone.on .joy-base{opacity:1}.joy-base::after{content:'';position:absolute;inset:16px;border-radius:50%;border:1px dashed rgba(201,135,58,.35)}
.joy-knob{position:absolute;left:50%;top:50%;width:58px;height:58px;margin:-29px 0 0 -29px;border-radius:50%;
background:radial-gradient(circle at 40% 35%,#8a6a42,#3a2a1a 70%);border:2px solid #c9873a;box-shadow:0 3px 10px rgba(0,0,0,.8)}
.joy-zone.run .joy-knob{border-color:#f0c060;box-shadow:0 0 14px rgba(240,192,96,.7)}
.joy-ctx{position:fixed;right:calc(max(12px,env(safe-area-inset-right)) + 248px);bottom:calc(max(10px,env(safe-area-inset-bottom)) + 16px);flex-direction:row-reverse;z-index:21;display:flex;gap:8px;align-items:center;pointer-events:none}
.joy-act{pointer-events:auto;min-width:96px;min-height:46px;font-size:14px;border-radius:23px;border:2px solid #c9873a;background:linear-gradient(#3a2c1c,#1a130c);color:#f3e2c0;box-shadow:0 0 12px rgba(201,135,58,.45)}
.joy-act[hidden]{display:none}.joy-eye{width:34px;height:20px;border-radius:50%/60%;border:2px solid #6a5236;background:#0c0a08;position:relative;opacity:0;transition:opacity .2s}
.joy-eye i{position:absolute;inset:3px 8px;border-radius:50%;background:radial-gradient(circle,#f0c060,#8a2a1a)}`;

// Vecteur écran (x droite, y bas, |v| ≤ 1) -> pas de grille 8 directions selon l'angle caméra rotA.
export function stickToGrid(jx, jy, rotA) {
  const c = Math.cos(rotA), sn = Math.sin(rotA), wx = jx * c + jy * sn, wz = -jx * sn + jy * c, l = Math.hypot(wx, wz);
  if (l < 1e-6) return { dx: 0, dy: 0 };
  return { dx: Math.abs(wx) / l > 0.38 ? Math.sign(wx) : 0, dy: Math.abs(wz) / l > 0.38 ? Math.sign(wz) : 0 };
}

const say = (app, J, text, ms) => { const t = app.hud && app.hud.toast; if (!t) return; t.textContent = text; t.classList.add('on'); clearTimeout(J.tt); J.tt = setTimeout(() => t.classList.remove('on'), ms); };
export function initMoveInput(app) {
  if (app.joy) return app.joy;
  const J = app.joy = { x: 0, y: 0, touch: -1, ox: 0, oy: 0, keys: new Set(), acc: 0, walking: false, aw: {}, scan: 0, it: null, sprint: false, steps: 0 };
  if (typeof document === 'undefined') return J;
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const zone = J.zone = document.createElement('div'); zone.className = 'joy-zone';
  const base = J.base = document.createElement('div'); base.className = 'joy-base';
  J.knob = document.createElement('div'); J.knob.className = 'joy-knob'; base.appendChild(J.knob); zone.appendChild(base);
  const hud = document.getElementById('hud'); document.body.insertBefore(zone, hud || null);
  const rest = () => { const r = zone.getBoundingClientRect(); J.ox = Math.max(16, R_PX + 36); J.oy = r.height - Math.max(16, R_PX + 36); place(J, J.ox, J.oy, 0, 0); };
  rest(); window.addEventListener('resize', rest);
  let t0 = 0, sx = 0, sy = 0, moved = false;
  zone.addEventListener('pointerdown', (e) => {
    if (J.touch >= 0) return;
    const r = zone.getBoundingClientRect(); J.touch = e.pointerId; zone.setPointerCapture(e.pointerId);
    J.ox = e.clientX - r.left; J.oy = e.clientY - r.top; sx = e.clientX; sy = e.clientY; t0 = e.timeStamp; moved = false;
    place(J, J.ox, J.oy, 0, 0); zone.classList.add('on');
  });
  zone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== J.touch) return;
    const r = zone.getBoundingClientRect(); let dx = e.clientX - r.left - J.ox, dy = e.clientY - r.top - J.oy;
    const l = Math.hypot(dx, dy); if (l > 10) moved = true;
    if (l > R_PX) { dx *= R_PX / l; dy *= R_PX / l; }
    J.x = dx / R_PX; J.y = dy / R_PX; place(J, J.ox, J.oy, dx, dy);
  });
  const up = (e) => {
    if (e.pointerId !== J.touch) return;
    J.touch = -1; J.x = J.y = 0; zone.classList.remove('on', 'run'); rest();
    if (!moved && e.timeStamp - t0 < 300 && app.ctx) app.ctx.canvas.dispatchEvent(new PointerEvent('pointerup', { clientX: sx, clientY: sy, pointerId: 999 })); // tap court = tap monde
  };
  zone.addEventListener('pointerup', up); zone.addEventListener('pointercancel', up);
  const KEYS = { KeyW: 1, KeyZ: 1, ArrowUp: 1, KeyS: 1, ArrowDown: 1, KeyA: 1, KeyQ: 1, ArrowLeft: 1, KeyD: 1, ArrowRight: 1, ShiftLeft: 1, ShiftRight: 1 };
  window.addEventListener('keydown', (e) => { if (KEYS[e.code]) J.keys.add(e.code); else if (e.code === 'KeyE' || e.code === 'Space') doAct(app); });
  window.addEventListener('keyup', (e) => J.keys.delete(e.code));
  const ctx = document.createElement('div'); ctx.className = 'joy-ctx';
  J.eye = document.createElement('div'); J.eye.className = 'joy-eye'; J.eye.appendChild(document.createElement('i'));
  J.act = document.createElement('button'); J.act.className = 'joy-act'; J.act.hidden = true; J.act.onclick = () => doAct(app);
  J.actL = document.createElement('span'); J.actL.className = 'act-l'; J.act.appendChild(J.actL); // le bouton du contexte : au coin du pouce droit (ui_thumb)
  const cl = hud && hud.querySelector('.hud-cluster'); (cl || ctx).appendChild(J.act); ctx.append(J.eye); document.body.insertBefore(ctx, hud || null);
  return J;
}

function lookOf(app, s, p, prev) { // { id, x, y, fx, fy, prev } : corps du héros à l'écran (en cases), cap de son corps (loco.js mv.yaw)
  const m = app.ctx && app.ctx.entityMeshes && app.ctx.entityMeshes.get(p.entityId); if (!m) return { prev: keyOf(prev) };
  const L = lookFrom(p.entityId, m.position.x, m.position.z, m.userData.mv ? m.userData.mv.yaw : m.rotation.y, CELL); L.prev = keyOf(prev); return L;
}

function place(J, ox, oy, dx, dy) {
  J.base.style.left = ox + 'px'; J.base.style.top = oy + 'px'; J.knob.style.transform = `translate(${dx}px,${dy}px)`;
}

function doAct(app) {
  const J = app.joy; if (!J || !J.it || !app.state) return;
  const msg = actInteract(app, J.it); J.scan = 0; // mise en scène : regard, clip, surbrillance, dialogue
  if (msg && app.hud && app.hud.toast) { const t = app.hud.toast; t.textContent = msg; t.classList.add('on'); clearTimeout(J.tt); J.tt = setTimeout(() => t.classList.remove('on'), 3200); }
}

function readVector(J) { // tactile > manette > clavier
  let x = J.x, y = J.y, run = false;
  const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : null;
  if (Math.hypot(x, y) < DEAD && pads) for (const g of pads) {
    if (!g || !g.connected) continue;
    if (Math.hypot(g.axes[0], g.axes[1]) > DEAD) { x = g.axes[0]; y = g.axes[1]; run = !!(g.buttons[10] && g.buttons[10].pressed); }
    const a = !!(g.buttons[0] && g.buttons[0].pressed); if (a && !J.padA) J.padAct = true; J.padA = a;
    break;
  }
  if (Math.hypot(x, y) < DEAD && J.keys.size) {
    const k = J.keys, h = (c) => (k.has(c) ? 1 : 0);
    x = h('KeyD') + h('ArrowRight') - h('KeyA') - h('KeyQ') - h('ArrowLeft'); y = h('KeyS') + h('ArrowDown') - h('KeyW') - h('KeyZ') - h('ArrowUp');
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    run = k.has('ShiftLeft') || k.has('ShiftRight'); if (!run) { x *= 0.8; y *= 0.8; } // clavier : marche, Maj = course
  }
  const m = Math.hypot(x, y); return { x, y, m, run: run || m > RUN };
}

// Appelé à chaque frame par main. Pilote le joueur hors combat ; en combat le joystick s'efface (tour par tour au tap).
export function stepMoveInput(app, dt) {
  const J = initMoveInput(app), s = app.state; if (!s) return;
  const v = readVector(J), p = getNpc(s, s.playerIdx, N); if (v.m > 0 || J.touch >= 0 || J.padAct) app.touchT = performance.now(); // pouce tenu, manette : il joue (s.idleIn ne court qu'une fois tout lâché)
  if (J.padAct) { J.padAct = false; doAct(app); }
  if (J.zone) J.zone.classList.toggle('off', !!s.combat);
  if ((J.scan -= dt) <= 0 && (!app.ticked || J.scan < -0.08)) { // perception 4 Hz : œil + bouton contextuel ; jamais dans l'image qui vient de jouer un pas du monde, sauf si toutes en jouent un
    J.scan = 0.25;
    const a = stepAwareness(s, J.aw, 0.25, J.sprint && J.walking);
    J.it = findInteraction(s, lookOf(app, s, p, J.it)); // visée : le corps tel qu'on le voit et son regard ; la cible montrée tient (act_rank.js)
    if (J.act) { J.act.hidden = !J.it || !!s.combat; if (J.it && J.actL.textContent !== J.it.label) { J.actL.textContent = J.it.label; J.act.setAttribute('aria-label', J.it.label); } J.eye.style.opacity = a.alert > 0.05 ? 0.4 + a.alert * 0.6 : 0; }
    placeExplore(app); // qui va au coin du pouce, qui sur l'arc, qui disparaît (ui_thumb.js)
    feedThreatFx(app, a); // « ? » / « ! », cri, bandeau : l'ennemi s'annonce avant d'engager
  }
  stepThreatFx(app, dt); stepAttackUi(app, dt); stepGripUi(app, dt); // marqueurs de menace, boutons Attaquer / Utiliser / Action (ui_grip.js)
  stepQuestFx(app, dt, J.it); // marqueurs de quête / de dialogue au-dessus des PNJ
  stairWalk.step(app, dt); stepInteriorFx(app, dt); stepMineGfx(app, dt); // la galerie (gfx_mine.js) ; maison ouverte en coupe, porte qui pivote, herses des portails
  stepWardFx(app, dt); stepNightFx(app); // guetteurs perchés (ward_fx.js) ; torches, lanternes et braseros qui brûlent (night_fx.js)
  stepInteractFx(app, dt, J.it); // props animés, anneau + étiquette sur la cible, dialogue
  stepClimbUi(app, dt); stepWalkFx(app, dt); stepClear(app, dt); // corps en l'air, jauge de souffle (ui_climb.js) ; rochers franchis en marchant (walk_fx.js)
  const mesh = app.ctx && app.ctx.entityMeshes.get(p.entityId), u = mesh ? mesh.userData : {};
  const tap = !s.combat && app.move && v.m < DEAD ? app.move : null; // trajet au tap : même pas, même cadence que le stick
  if (tap && p.gridX === tap.x && p.gridY === tap.y) app.move = null;
  if (s.combat || !(p.bitFlags & 1) || (v.m < DEAD && !app.move)) { J.walking = false; J.dir = null; return; }
  if (v.m >= DEAD) app.move = null; // le stick annule le trajet au tap
  const tired = p.fatigue > 225, post = p.posture % 3, pace = paceOf(p); // charge, froid, faim, maladie : le corps décide de l'allure (body.js)
  if (pace.stop) { if (s.tick - (J.pin | 0) > 50) { J.pin = s.tick; s.events.push({ t: 'body', idx: s.playerIdx, k: 'pinned', tick: s.tick }); } app.move = null; J.walking = false; return; }
  const drag = dragPace(s, s.playerIdx) * totePace(s, s.playerIdx).k / waterDrag(s, s.playerIdx); // un objet tenu ou porté, l'eau d'un gué ralentissent (1 = mains libres, au sec) et interdisent la course (movables.js, tote.js, elem_water.js)
  J.sprint = !tap && v.run && !tired && post === 0 && pace.run && drag === 1;
  if (J.zone) J.zone.classList.toggle('run', J.sprint);
  const amp = tap ? 1 : Math.min(1, 0.6 + (v.m - DEAD) / (RUN - DEAD) * 0.4); // stick à mi-course : marche lente
  const stepS = (J.sprint ? RUN_S : STEP_S[post] * (tired ? 1.25 : 1) * (steedOf.up(s) >= 0 ? 1 : pace.k) * drag) / amp * steedOf.pace(s); // en selle : au trot, au galop si l'on pousse (steed.js)
  u.vmax = CELL / stepS; // loco.js : vitesse de croisière du mesh = vitesse de la simulation
  const c3 = app.ctx || {}, rotA = c3.rotA !== undefined ? c3.rotA : (c3.rot | 0) * Math.PI / 2 + Math.PI / 4; // caméra libre (ctx.rotA) ou quarts de tour
  let d = tap ? tapDir(J, s, p, tap) : stickToGrid(v.x, v.y, rotA); J.raw = tap ? null : v; // raw : la vraie direction du pouce (stairs_fx.js)
  if (!d) { app.move = null; J.walking = false; return; } // but atteint au plus près (maison, PNJ…)
  if (climbStick(app, d)) { J.walking = false; return; } // sur une paroi : le stick monte, redescend, franchit (ui_climb.js)
  if (vaultStep.busy(app)) { J.walking = true; J.acc = stepS; J.dir = d; return; } // au-dessus d'une barrière (vault.js) : le pas suivant attend qu'il retombe
  if (stairWalk.busy(app, d, J.sprint)) { J.walking = true; J.acc = 0; J.dir = d; return; } // dans l'escalier ou à l'échelle : le stick le mène de marche en marche (stair_walk.js)
  if (!tap && J.dir && (J.dir.dx !== d.dx || J.dir.dy !== d.dy) && holdDir(v, rotA, J.dir)) d = J.dir; // hystérésis : pas de zigzag 8 directions
  if (!tap && d.dx && d.dy) { const c = Math.cos(rotA), q = Math.sin(rotA), wx = v.x * c + v.y * q, wy = v.y * c - v.x * q; d = bumpDoor.aim(s, s.playerIdx, wx, wy) || stairFx.aim(J, s, wx, wy) || d; } // de biais devant une porte ou un escalier : on le prend, on ne glisse pas devant
  const turned = !J.dir || J.dir.dx !== d.dx || J.dir.dy !== d.dy;
  if (!J.walking) { J.walking = true; J.acc = stepS; J.st = 0; }
  J.acc += dt;
  // Pas suivant quand le mesh arrive à la case (vitesse constante, sans à-coup) ; demi-tour / virage : tout de suite s'il est proche.
  const lag = mesh ? stepMoveInput.lag(mesh, p) : 0;
  const lead = Math.max(0.35, (u.vmax * u.vmax) / 22 + 0.25), rev = J.dir && d.dx === -J.dir.dx && d.dy === -J.dir.dy;
  if (mesh ? !(lag <= lead || rev || (turned && lag < 1) || J.acc >= stepS * (u.sitS && u.sitS.ph !== 'out' ? 1 : 3)) : J.acc < stepS) return;
  if (!mesh || J.acc >= stepS) J.acc = Math.min(J.acc - stepS, stepS); else J.acc = 0;
  const free = !(u.push > 0) && !(s.ext[s.playerIdx] || {}).afloat && drag === 1 && steedOf.up(s) < 0, cr = Math.cos(rotA), sr = Math.sin(rotA), hop = !free ? null : tap ? J.path && vaultStep.tour(app, p, J.path, tap) : J.sprint ? vaultStep(app, p, d, v.x * cr + v.y * sr, v.y * cr - v.x * sr, true) : null; // en courant : par-dessus, sans s'arrêter ; au tap, plutôt qu'un long détour (vault_ui.js)
  const sw = hop ? [0, 0] : stagger(s, s.playerIdx, p, d.dx, d.dy); // ivre : un pas sur trois part de travers
  let r = hop || dispatchIntent(s, { type: 'move', idx: s.playerIdx, dx: sw[0], dy: sw[1] }), ok = r && r.t !== 'reject'; if (hop) { J.path = null; J.acc = 0; }
  if (!ok && d.dx && d.dy) ok = (r = dispatchIntent(s, { type: 'move', idx: s.playerIdx, dx: d.dx, dy: 0 })) && r.t !== 'reject'; // glisse sur l'obstacle
  if (!ok && d.dx && d.dy) ok = (r = dispatchIntent(s, { type: 'move', idx: s.playerIdx, dx: 0, dy: d.dy })) && r.t !== 'reject';
  if (!ok && bumpDoor(s, s.playerIdx, d.dx, d.dy)) { J.acc = stepS * 0.6; return; } // porte poussée : elle s'ouvre, on entre au pas suivant
  if (stairFx.push(app, J, ok, d.dx, d.dy)) return; // contre la volée : il monte ou descend à pied (stairs_fx.js)
  const mi = ok ? null : bumpMine(s, s.playerIdx, d.dx, d.dy); if (mi) { J.acc = 0; J.path = null; mineFx(app, mi); return; } // droit dans la bouche de la mine, ou dehors (mine_walk.js)
  if (!ok && !tap && bumpPush(s, s.playerIdx, d.dx, d.dy)) { J.acc = stepS; return; } // contre un objet : il s'arc-boute, l'objet cède ou non (movables.js) ; les bras chargés, c'est la charge qui le pousse
  makeWay.run = !!J.sprint; const [ex, ey] = ok ? [d.dx, d.dy] : makeWay.on(s, s.playerIdx, d.dx, d.dy), way = !ok && r && r.reason === 'blocked' && makeWay(s, s.playerIdx, p.gridX + ex, p.gridY + ey); // « Pardon ! » (crowd.js)
  if (way === 'aside') { J.acc = stepS; return; } // l'autre s'écarte : on passe au pas suivant
  if (way === 'swap') { ok = true; r = { x: p.gridX + ex, y: p.gridY + ey }; s.events.push({ t: 'move', idx: s.playerIdx, x: r.x, y: r.y, tick: s.tick }); } // coincé : on échange
  if (!ok && !way && r && r.reason === 'blocked') { // un dormeur, un cavalier, quelqu'un qui ne bouge pas : au deuxième essai, on passe à côté si l'on tient de front
    const hk = p.gridX * 4096 + p.gridY + (ex + 2) * 1e8 + (ey + 2) * 1e9, again = J.hk === hk, to = again ? makeWay.past(s, s.playerIdx, p.gridX + ex, p.gridY + ey) : null, q = again && !to ? makeWay.round(s, s.playerIdx, ex, ey) : null; J.hk = hk;
    if (to) { ok = true; r = { x: to[0], y: to[1] }; s.events.push({ t: 'move', idx: s.playerIdx, x: r.x, y: r.y, tick: s.tick }); J.acc = -stepS; } // deux cases : deux temps de marche
    if (q) { const m = dispatchIntent(s, { type: 'move', idx: s.playerIdx, dx: q[0], dy: q[1] }); if (m && m.t !== 'reject') { ok = true; r = m; J.path = null; } } // une charrette dans la rue, sous la porte : on la contourne
  }
  if (!ok && r && r.why && navigateWater.why[r.why]) { say(app, J, navigateWater.why[r.why], 2600); if (tap) J.path = null; return; } // à flot : la houle, le courant, une rive à pic
  if (!ok && !tap && r && r.reason === 'blocked' && climbBump(app, p, d)) return; // poussée contre la paroi : bouton « Grimper », on enjambe ce qui arrive à la taille
  if (!ok && stepUnstick.hero(s, d.dx, d.dy)) { J.path = null; J.acc = 0; return; } // enfermé : le filet le dégage (unstick.js)
  if (!ok) { if (tap) J.path = null; if (tap && (J.fail = (J.fail | 0) + 1) > 3) app.move = null; return; }
  if (mesh && (s.ext[s.playerIdx] || {}).afloat && Math.max(Math.abs(r.x - p.gridX), Math.abs(r.y - p.gridY)) > 1) { mesh.position.x = r.x * CELL; mesh.position.z = r.y * CELL; } // passé sous un pont : il ressort de l'autre côté, sans grimper sur le tablier (explore.navigateWater.under)
  J.fail = 0; dragAfterStep(s, s.playerIdx, p.gridX, p.gridY); swapAfterStep(s, s.playerIdx, p.gridX, p.gridY); // une recrue sous les pas du héros prend sa place
  J.dir = d; stepUnstick.pass(s, r.x, r.y);
  const up = r.x >= UNDER.EDGE; if (up) revealFog(s, r.x, r.y, post ? 6 : 8); // sous terre, la carte du jour ne se dévoile pas ; bruits de pas : calés sur le cycle de marche (ANIM_HOOKS.footstep)
  const mk = up && markView(s, r.x, r.y); if (mk) say(app, J, mk.text, 4200); // point remarquable : la carte se dévoile (Zelda : les tours)
  if (J.sprint && (++J.steps & 3) === 0) setNpc(s, s.playerIdx, { fatigue: Math.min(255, p.fatigue + 1) }); // la course use (Kenshi)
}

function holdDir(v, rotA, dir) { // garde la direction courante tant que le stick reste à < 30° d'elle
  const c = Math.cos(rotA), sn = Math.sin(rotA), wx = v.x * c + v.y * sn, wz = -v.x * sn + v.y * c;
  const l = Math.hypot(wx, wz) * Math.hypot(dir.dx, dir.dy);
  return l > 0 && (wx * dir.dx + wz * dir.dy) / l > 0.866;
}

// Prochain pas du trajet au tap : chemin A* (collide.pathTo ; à flot, sur l'eau : artery_use.sailPath) recalculé si le but change ou si le héros a quitté le chemin.
function tapDir(J, s, p, tap) {
  let P = J.path; const at = p.gridX * 65536 + p.gridY;
  if (!P || J.gx !== tap.x || J.gy !== tap.y || !P.length || (J.at !== at && Math.max(Math.abs(P[0][0] - p.gridX), Math.abs(P[0][1] - p.gridY)) > 1)) { // J.at : sous un pont, le pas suivant est plus loin ; un seul calcul par case
    const me = s.ext[s.playerIdx]; J.at = at; P = J.path = me && me.afloat ? sailPath(s, p.gridX, p.gridY, tap.x, tap.y) : pathTo(s, p.gridX, p.gridY, tap.x, tap.y); J.gx = tap.x; J.gy = tap.y;
  }
  while (P.length && P[0][0] === p.gridX && P[0][1] === p.gridY) P.shift();
  return P.length ? { dx: Math.sign(P[0][0] - p.gridX), dy: Math.sign(P[0][1] - p.gridY) } : null;
}

// Retard du corps (m) sur la case où il doit être. Au repos il n'est pas toujours au centre : écarté d'un étal ou d'un puits (loco.js mv.cs),
// au contact de l'objet qu'il pousse ou prend (gfx_contact.js, gfx_tote.js : hx, hz), rangé devant quelqu'un (mv.qx), sur le dallage du rempart
// (u.off : rampart_fx.js) : là, il est arrivé.
stepMoveInput.lag = (mesh, p) => {
  const u = mesh.userData, so = u.spot, mv = u.mv || {}, cs = mv.cs, off = u.off && !u.off.talk ? u.off : null, tx = p.gridX * CELL + (off ? off[0] : 0), tz = p.gridY * CELL + (off ? off[1] : 0), x = mesh.position.x - (mv.qx || 0) - (mv.cx || 0), z = mesh.position.z - (mv.qz || 0) - (mv.cz || 0);
  return Math.min(Math.hypot(x - tx, z - tz), so && so.hx !== undefined ? Math.hypot(x - so.hx, z - so.hz) : 9, cs && cs[2] === tx && cs[3] === tz ? Math.hypot(x - cs[0], z - cs[1]) : 9);
};
