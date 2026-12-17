// www/src/climb_fx.js — Ce que l'œil et l'oreille perçoivent de la grimpe et du vol. La simulation garde l'être au pied de la paroi
// (climb.js) ; ici son corps est porté contre elle (u.off : loco.js), monté à sa hauteur (u.lift), tourné vers elle (u.faceLock),
// et joue les gestes de clips_climb.js par le moteur de fondu (anim_flow.js) : monter, pendre au faîte, s'accroupir sur l'appui,
// planer. Une bête qui grimpe (l'ours) se dresse le long du tronc. Les événements du cœur (s.up.fx, remplis par climb_ai.feedClimb)
// donnent le reste : chute et poussière, branche qui craque puis cède, phrases du bandeau.
import { MATH_CAPS } from './data_world.js';
import { playAction } from './anim3d.js';
import { LIB } from './anim_lib.js';
import { spawnParticles } from './vfx3d.js';
import { playAt } from './audio.js';
import { heroName } from './dynasty.js';
import { CLIMBS } from './clips_climb.js';
import { pullRhythm } from './climb_holds.js';
import { stepGrip, dropGrip } from './climb_grip.js';
import './climb_cog.js'; // mains et pieds sur les prises (climb_ik.js), le poids du corps et le souffle qui se voit (ANIM_HOOKS.climbPre / climbPost)
import { dropBody, stepDrop } from './climb_drop.js';

Object.assign(LIB, CLIMBS); // gestes de grimpe et de vol : ajoutés à la bibliothèque avant leur premier emploi
const CM = MATH_CAPS.CELL_M;
const FACE = { tree: 1.5, dead: 1.55, pal: 1.5, wall: 1.1, tower: 1.1, roof: 0.75, built: 1.2, cliff: 0.9, prop: 1.0, rock: 1.0, stone: 1.2, ruin: 1.4 }; // m entre le centre de la case du pied et le corps contre la paroi
const FALL_FR = { spent: 'À bout de souffle, tu lâches prise.', grab: 'Il t\'arrache à ta prise !', hit: 'Le coup te fait lâcher prise.', snap: '', jump: '', shot: 'Touché en plein vol !' };
const SNAP_FR = { tree: 'La branche cède !', dead: 'Le bois mort cède !', roof: 'Le toit cède sous le poids !', ruin: 'Le vieux mur s\'éboule !' };
export const CLIMB_CLIP = Object.freeze({ up: 'climb_up', hang: 'climb_hang', perch: 'climb_perch', fly: 'fly_glide', knee: 'mantle_knee', elbow: 'mantle_elbow' });
const MANTLE = /^mantle_/, FRESH = 0.5; // rétablissement : genou si le souffle dépasse la moitié, sinon les coudes

export function climbToast(app, msg) {
  const t = app.hud && app.hud.toast; if (!t || !msg) return;
  t.textContent = msg; t.classList.add('on'); clearTimeout(app.clbT); app.clbT = setTimeout(() => t.classList.remove('on'), 3200);
}

// Où poser le corps : { ox, oz (m, depuis le centre de la case du pied), lift (m), clip, yaw (ou null : libre) }. Pur. face : distance
// mesurée sur le vrai modèle (climb_grip.js, en pas de case), sinon celle de la sorte de paroi. En montée, la hanche marque un temps
// sur chaque prise puis se hisse (climb_holds.pullRhythm).
export function climbPose(c, out = {}, face0 = 0) {
  const wx = c.x - c.x0, wy = c.y - c.y0, face = face0 > 0 ? face0 : FACE[c.k] ?? 1;
  if (c.ph === 'fly') { out.ox = out.oz = 0; out.lift = c.h; out.clip = CLIMB_CLIP.fly; out.yaw = null; return out; }
  const top = c.ph === 'top', hang = top && !c.hold, near = c.dn ? 1 : Math.max(0, Math.min(1, (c.h - (c.top - 1)) / 1)); // dernier mètre : on bascule sur l'appui
  const d = top && c.hold ? CM : hang || c.wait > 0 ? (c.wait > 0 ? CM : face) : face + (c.hold && c.ph === 'up' ? (CM - face) * near * near : 0);
  out.ox = wx * d; out.oz = wy * d; out.lift = hang ? Math.max(0, c.top - 0.95) : c.dn ? c.h - c.top : c.ph === 'up' ? pullRhythm(c.k, c.h) : c.h;
  out.clip = top && c.hold ? CLIMB_CLIP.perch : hang ? CLIMB_CLIP.hang : CLIMB_CLIP.up; out.yaw = Math.atan2(wx, wy); out.rate = 1;
  if (c.ph === 'up' && c.hold && !c.dn && !c.cliff && near > 0) { const r = c.max > 0 ? Math.max(0, c.st) / c.max : 1, d0 = r >= FRESH ? 1 : 1.8; out.clip = r >= FRESH ? CLIMB_CLIP.knee : CLIMB_CLIP.elbow; out.rate = d0 / Math.max(0.4, (c.top - c.h) / Math.max(0.1, c.v)); } // dernier mètre vers un appui : on se rétablit au rythme de la montée
  return out;
}

function hold(m, c, f, app, dt, hero) { // une image pour un corps en l'air
  const u = m.userData, g = u.rig && u.lodNear !== false && c.ph !== 'fly' ? stepGrip(app, m, c, f, dt, hero) : null, wall = !!g && (c.ph === 'up' || c.ph === 'down') && !c.dn;
  if (!g && u.grip) dropGrip(m, f, dt);
  const P = climbPose(c, f.P || (f.P = {}), wall && g.face > 0 ? g.face / Math.hypot(c.x - c.x0, c.y - c.y0) : 0); if (wall && g.yaw !== null) P.yaw = g.yaw; // contre la vraie paroi, face à elle
  if (!u.off) u.off = [0, 0];
  if (u.off[0] !== P.ox || u.off[1] !== P.oz) { u.off[0] = P.ox; u.off[1] = P.oz; }
  u.lift = P.lift; u.faceLock = P.yaw !== null; if (P.yaw !== null && u.mv) u.mv.yaw = P.yaw;
  if (c.ph !== 'fly') u.vmax = 2.6;
  const R = u.rig && u.rig.flow ? u.rig : null;
  u.cbR = c.max > 0 ? Math.max(0, c.st) / c.max : 1; // le souffle qui se voit (climb_cog.js)
  if (R && R.has(P.clip)) {
    const once = MANTLE.test(P.clip); // joué une fois, puis la tenue accroupie (next) ; jamais relancé à chaque image
    if (once ? f.clip !== P.clip : f.clip !== P.clip || !(R.flow.stance && R.flow.stance.D.name === P.clip)) { R.play(m, P.clip, undefined, once ? { rate: P.rate } : undefined); f.clip = P.clip; u.anim = P.clip; u.actOn = P.clip; }
  }
  f.pitch = u.beast && c.ph !== 'fly' ? -1.15 : 0;
}

function free(m, f, F) { // retour au sol : on rend au corps ce qu'on lui a pris
  const u = m.userData; u.off = null; u.lift = 0; u.faceLock = false; u.auto = f.auto; u.vmax = f.vmax; u.cbR = undefined; if (f.tick) u.tick = f.tick;
  if (u.grip) F.rel.set(m, f); // les membres lâchent les prises en douceur
  if (u.rig && u.rig.flow && f.clip) playAction(m, 'idle');
}

function events(app, s, M) { // ce que le cœur a émis depuis la dernière image
  const q = s.up.fx; if (!q || !q.length) return;
  const ctx = app.ctx, hero = s.playerIdx, pm = M.get(hero + 1);
  const near = (x, z) => !!pm && Math.hypot(pm.position.x - x, pm.position.z - z) < 24;
  for (const e of q.splice(0)) {
    const m = e.idx !== undefined ? M.get(e.idx + 1) : null, me = e.idx === hero;
    if (e.t === 'climb_fall') {
      if (m && near(m.position.x, m.position.z) && !m.userData.beast) dropBody(app, s, m, e); // chute libre, poussière au contact, réception selon la hauteur (climb_drop.js)
      else if (m && near(m.position.x, m.position.z) && e.h >= 1) { spawnParticles(ctx.vfx, 'dust', m.position.x, m.position.y + 0.2, m.position.z, 10, 0.9, 1.2, { size: 0.6 }); playAt('syn_thud', m.position.x, m.position.y, m.position.z, Math.min(1, 0.35 + e.h / 6)); }
      if (me) climbToast(app, FALL_FR[e.why] || '');
    } else if (e.t === 'climb_snap') {
      const x = e.x * CM, z = e.y * CM; if (!near(x, z)) continue;
      playAt('syn_chop', x, e.h, z, 1); spawnParticles(ctx.vfx, 'dust', x, e.h, z, 14, 1.2, 0.4, { size: 0.5 });
      climbToast(app, SNAP_FR[e.k] || 'Ça cède !');
    } else if (e.t === 'climb_crack') { if (m) playAt('syn_chop', m.position.x, m.position.y + 1, m.position.z, 0.45); if (me) climbToast(app, e.k === 'roof' ? 'Le toit ploie sous ton poids…' : 'Ça craque sous ton poids…'); }
    else if (e.t === 'climb') { if (m && near(m.position.x, m.position.z)) playAt(e.k === 'tree' || e.k === 'dead' ? 'syn_rustle' : 'syn_equip_cloth', m.position.x, m.position.y + 1, m.position.z, 0.6); }
    else if (e.t === 'climb_lvl') { if (me) climbToast(app, `Grimpe : niveau ${e.lvl}.`); }
    else if (e.t === 'climb_refuse') climbToast(app, `${heroName(s, e.idx)} : « Je ne passerai pas par là. »`);
    else if (e.t === 'climb_giveup') { if (m && near(m.position.x, m.position.z)) climbToast(app, 'En bas, on se lasse et on s\'éloigne.'); }
    else if (e.t === 'fly') { if (m && near(m.position.x, m.position.z)) { playAt(e.wing ? 'syn_flap' : 'syn_cast', m.position.x, m.position.y + 1, m.position.z, 0.9); spawnParticles(ctx.vfx, 'dust', m.position.x, m.position.y + 0.2, m.position.z, 8, 1, 1.4, { size: 0.5 }); } }
  }
}

// Chaque image (appelé par ui_climb.stepClimbUi) : porte les corps en l'air, rend ceux qui sont redescendus, joue les événements.
export function stepClimbFx(app, dt = 1 / 60) {
  const ctx = app.ctx, s = app.state; if (!ctx || !s || !s.up || !ctx.entityMeshes) return 0;
  const M = ctx.entityMeshes, F = app.climbFx || (app.climbFx = { on: new Map(), rel: new Map(), fr: 0 }), on = s.up.on; F.fr++;
  for (const key in on) {
    const m = M.get(+key + 1); if (!m) continue;
    let f = F.on.get(m);
    if (!f) {
      const u = m.userData; f = { auto: u.auto, vmax: u.vmax, clip: '', tick: null, pitch: 0, fr: 0 }; F.on.set(m, f); u.auto = false;
      if (u.beast && u.tick) { f.tick = u.tick; u.tick = (dt, mm) => { f.tick(dt, mm); if (f.pitch) mm.rotation.x = f.pitch; }; } // après loco : la bête dressée contre le tronc
    }
    f.fr = F.fr; hold(m, on[key], f, app, dt, +key === s.playerIdx);
  }
  for (const [m, f] of F.on) if (f.fr !== F.fr) { free(m, f, F); F.on.delete(m); }
  for (const [m, f] of F.rel) if (F.on.has(m) || dropGrip(m, f, dt)) F.rel.delete(m);
  events(app, s, M); stepDrop(s, dt);
  return F.on.size;
}
