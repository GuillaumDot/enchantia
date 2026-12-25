// www/src/wait_anim.js — Le corps de celui qui attend (rendu ; appelé par env_touch.stepEnvTouch et anim_sim). Personne ne reste planté
// comme un piquet, comme chez Red Dead : après le mur ou la barrière (env_touch), celui qui attend longtemps va s'asseoir au feu le plus
// proche s'il fait nuit ou froid (les mains tendues vers les flammes), sinon s'assoit par terre (penché sur les mains, ou les bras
// autour des genoux s'il a froid ou s'ennuie la nuit) ; jamais sous la pluie, jamais dans une maison. Ceux qui suivent le héros
// (npc_wait.waitOf) s'assoient dès que le joueur lâche les commandes ; le héros aussi, au bout d'une demi-heure de jeu sans bouger.
// Les répliques : wait_moan (il se plaint), wait_fire (il fait du feu, il allume sa torche) -> bulle et geste.
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { faceToward } from './loco.js';
import { showBark } from './npc_barks.js';
import { waitOf, isNight, WAIT_LINES } from './npc_wait.js';
import { CAMP_LINES } from './npc_camp.js';

const CM = MATH_CAPS.CELL_M, N = {};
export const WAITA = { fire: 7, seat: 1.3, sit: 9, hero: 30, guard: 3.5, bed: 1.8, rain: /^(2|3)$/ }; // m, m, s d'attente avant de s'asseoir, minutes, m du guetteur au camp, m du dormeur au feu, temps
const wet = (s) => WAITA.rain.test(String(s.weather));

function fireOf(ctx, x, z) { // feu allumé le plus proche (ctx.fires : x, y, z par feu, rendu) à moins de WAITA.fire m
  const F = ctx.fires, n = ctx.fireCount | 0; let best = null, bd = WAITA.fire;
  for (let k = 0; k < n && F; k++) { const d = Math.hypot(F[k * 3] - x, F[k * 3 + 2] - z); if (d < bd) { bd = d; best = { x: F[k * 3], z: F[k * 3 + 2], d }; } }
  return best;
}

// Choisir où et comment attendre. stT : secondes passées debout sans rien faire. Rend vrai si une posture d'attente est lancée
// (u.spot + u.lnP : env_touch.arrive la pose à l'arrivée, tournée vers fx, fz si donnés).
export function waitPose(ctx, s, m, u, i, stT, h) {
  const n = getNpc(s, i, N), mate = waitOf(s, i), cold = n.cold > 90, night = isNight(s);
  if (u.inT > 0) return false;
  if (mate && ROLE[mate]) return role(ctx, s, m, u, i, mate, h, night);
  if (wet(s)) return false;
  const f = (night || cold || mate === 'fire') && fireOf(ctx, m.position.x, m.position.z);
  if (f && f.d > 0.6) { // au feu : un pas de côté selon chacun, pour ne pas s'asseoir tous au même endroit
    const a = Math.atan2(m.position.x - f.x, m.position.z - f.z) + (((h >>> 4) % 5) - 2) * 0.35;
    u.spot = { x: f.x + Math.sin(a) * WAITA.seat, z: f.z + Math.cos(a) * WAITA.seat };
    u.lnP = { clip: 'sit_warm', t: 4, for: 25 + (h % 35), fx: f.x, fz: f.z }; return true;
  }
  if (!mate && stT < WAITA.sit + (h % 9)) return false;
  u.lnP = { clip: cold || (night && h & 1) ? 'sit_hug' : (h & 3) === 0 && u.rig.has('sit_ground') ? 'sit_ground' : 'sit_rest', t: 0, for: 20 + (h % 30) }; u.spot = null;
  return true;
}

// La place d'un dormeur : le long du feu, jamais les bras dans la braise ni couché sur un autre. Six places en cercle, la libre la plus
// proche ; cercle plein : un second plus loin ; plus rien de libre : il dort où il est.
function bedOf(ctx, s, m, i, f) {
  const O = [], a0 = Math.atan2(m.position.x - f.x, m.position.z - f.z);
  for (const k in s.ext) if (+k !== i && (s.ext[k].follow || +k === s.playerIdx)) { const o = ctx.entityMeshes.get(+k + 1); if (o) O.push((waitOf(s, +k) === 'rest' && o.userData.bedP) || o.position); }
  for (const R of [WAITA.bed, WAITA.bed * 2]) for (const q of [0, 1, -1, 2, -2, 3]) {
    const a = a0 + q * (Math.PI / 3), x = f.x + Math.sin(a) * R, z = f.z + Math.cos(a) * R;
    if (!s.blocked(Math.round(x / CM), Math.round(z / CM)) && O.every((o) => Math.hypot(o.x - x, o.z - z) > 1.4)) return { x, z, a };
  }
  return null;
}

// Les rôles du camp (npc_camp.js) : le guetteur posté face au dehors, le cuisinier qui remue la marmite, le soigneur à genoux, celui
// qui aiguise sa lame, le dormeur roulé sur le côté. Le centre du camp : le feu, sinon le héros.
const ROLE = { guard: 1, cook: 1, mend: 1, whet: 1, rest: 1, brew: 1, ward: 1 }; // brew : le remède au feu ; ward : le mage à genoux dans son cercle (camp_work.js)
function role(ctx, s, m, u, i, r, h, night) {
  const pm = ctx.entityMeshes.get(s.playerIdx + 1), f = fireOf(ctx, m.position.x, m.position.z), c = f || (pm ? pm.position : m.position);
  const pick = (...L) => L.find((k) => u.rig.has(k)) || L[L.length - 1];
  if (r === 'guard') { const a = ((h >>> 3) % 628) / 100, R = WAITA.guard; // dos au camp, les yeux sur la nuit
    u.spot = { x: c.x + Math.sin(a) * R, z: c.z + Math.cos(a) * R }; u.lnP = { clip: pick(night ? 'look_around' : 'arms_crossed', 'guard', 'arms_crossed'), t: 6, for: 30 + (h % 20), fx: c.x + Math.sin(a) * R * 3, fz: c.z + Math.cos(a) * R * 3 }; return true; }
  if (r === 'cook' && f) { const a = Math.atan2(m.position.x - f.x, m.position.z - f.z); u.spot = { x: f.x + Math.sin(a) * 0.9, z: f.z + Math.cos(a) * 0.9 }; u.lnP = { clip: pick('stir', 'tend_fire'), t: 4, for: 25, fx: f.x, fz: f.z }; return true; }
  if (r === 'mend' && pm) { u.spot = { x: pm.position.x + 0.7, z: pm.position.z + 0.4 }; u.lnP = { clip: pick('kneel', 'sit_rest'), t: 4, for: 20, fx: pm.position.x, fz: pm.position.z }; return true; }
  if (r === 'brew') { const a = f ? Math.atan2(m.position.x - f.x, m.position.z - f.z) + 0.8 : 0; u.spot = f ? { x: f.x + Math.sin(a) * 1.1, z: f.z + Math.cos(a) * 1.1 } : null; u.lnP = { clip: pick('stir', 'kneel', 'sit_rest'), t: 4, for: 25, fx: c.x, fz: c.z }; return true; }
  if (r === 'ward') { u.spot = null; u.lnP = { clip: pick('pray', 'kneel', 'sit_rest'), t: 0, for: 30, fx: c.x, fz: c.z }; return true; }
  if (r === 'whet') { u.spot = null; u.lnP = { clip: pick('sharpen', 'sit_rest'), t: 0, for: 20 + (h % 15) }; return true; }
  if (r === 'rest') { const b = f && bedOf(ctx, s, m, i, f); u.spot = u.bedP = b ? { x: b.x, z: b.z } : null; // endormi : le vrai sommeil (body.js)
    u.lnP = { clip: pick('sleep_curled', 'lie_hurt'), t: b ? 6 : 0, for: 240, ...(b && { fx: b.x + Math.cos(b.a) * 3, fz: b.z - Math.sin(b.a) * 3 }) }; return true; }
  return false;
}

// Le héros dont le joueur a lâché les commandes : il finit par s'asseoir, au feu si l'on en a fait un (la reprise le relève : marcher).
export function stepHeroWait(ctx, s, pm, A) {
  const u = pm && pm.userData, R = u && u.rig; if (!R || !R.flow || s.combat || waitOf.idle(s) < WAITA.hero || (ctx.barks && ctx.barks.hush)) return; // on écoute debout (moot_fx.js)
  if (R.flow.stance || R.busy > 0 || u.lnP || u.spd > 0.05 || (u.hwAt || 0) > A.t) return;
  u.hwAt = A.t + 8; waitPose(ctx, s, pm, u, s.playerIdx, 99, hash2D(s.playerIdx, s.day | 0, 5) >>> 0);
}

// Pendant un dialogue (body_fx.stepTalkBody, par image ; t : ctx.animLive.t) : le héros assis par terre à attendre se relève pour parler à
// qui est debout, et ne se rassoit pas au milieu de la conversation, si longue soit la lecture. Assis tous les deux, ils le restent.
const REST = /^sit_(rest|hug|ground|warm)/, SAT = /^(sit|chair|lie|sleep|kneel|beg)/;
const poseOf = (u) => { const F = u.rig && u.rig.flow, a = F && F.act; return !F ? '' : a && !a.out && a.then ? (a.then.stance ? a.then.stance.name : '') : F.stance && !F.stance.out ? F.stance.D.name : ''; };
stepHeroWait.up = (t, pm, nm) => {
  const u = pm.userData, o = nm.userData; u.hwAt = Math.max(u.hwAt || 0, t + 8); if (u.lnP && REST.test(u.lnP.clip)) u.lnP = null;
  if (REST.test(poseOf(u)) && !u.offU && !u.seat && !o.seat && o.offU !== 2 && !SAT.test(poseOf(o))) u.rig.play(pm, 'idle');
};

function say(app, m, text) { const L = app.ctx.npcLife; if (L && L.b && m.visible) { showBark(L.b, m, text); m.userData.talkT = 2.4; } }

// Répliques de l'attente (anim_sim.feedSimAnim) : la bulle, et le geste qui va avec.
export function feedWaitFx(app, e) {
  if (e.t === 'camp_wake') { for (const k in app.state.ext) { const m = app.state.ext[k].follow && app.ctx.entityMeshes.get(+k + 1), R = m && m.userData.rig; // les dormeurs se lèvent
    if (R && R.flow && R.flow.stance && /sleep|lie/.test(R.flow.stance.D.name)) { m.userData.lnP = null; R.play(m, 'wake'); } } return; }
  const s = app.state, m = app.ctx.entityMeshes.get(e.idx + 1), R = m && m.userData.rig; if (!m || !R || !R.flow) return;
  if (e.t === 'mate_up') { if (R.flow.stance && /sleep|lie/.test(R.flow.stance.D.name)) { m.userData.lnP = null; R.play(m, 'wake'); } return; } // on l'appelle, ou il a assez dormi (mate_bed.js)
  if (e.t === 'wait_moan') {
    const pool = WAIT_LINES[e.k] || WAIT_LINES.night; say(app, m, pool[(e.line | 0) % pool.length]);
    const pm = app.ctx.entityMeshes.get(s.playerIdx + 1); if (pm && !R.flow.stance) faceToward(m, pm.position.x, pm.position.z);
    const g = e.k === 'cold' ? 'shiver' : e.k === 'hungry' ? 'shrug' : (e.idx + s.day) & 1 ? 'shrug' : 'shake_head';
    if (R.has(g)) R.play(m, g, undefined, g === 'shiver' ? { for: 1.6 } : undefined);
  } else if (e.t === 'wait_alert') { // le guetteur crie, montre du doigt ; tout le camp se relève (npc_camp.js)
    say(app, m, CAMP_LINES.alert[(e.line | 0) % CAMP_LINES.alert.length]); const o = app.ctx.entityMeshes.get(e.foe + 1);
    m.userData.lnP = null; if (o) faceToward(m, o.position.x, o.position.z); R.play(m, R.has('point') ? 'point' : 'call_out');
  } else if (e.t === 'camp_cook') { say(app, m, CAMP_LINES.cook[(e.idx + (s.day | 0)) & 1]); const o = e.to >= 0 && app.ctx.entityMeshes.get(e.to + 1); if (o) faceToward(m, o.position.x, o.position.z); R.play(m, 'give');
  } else if (e.t === 'wait_fire') {
    const pool = WAIT_LINES[e.k === 'torch' ? 'torch' : 'fire']; if (!e.quiet) say(app, m, pool[(e.idx + (s.day | 0)) % pool.length]); // quiet : sa réplique du camp vient d'être dite (camp_set.js)
    if (e.k === 'fire' && e.x !== undefined) { faceToward(m, e.x * CM, e.y * CM); R.play(m, 'tend_fire', undefined, { for: 3 }); }
  }
}
feedWaitFx.reads = /^(wait_(moan|fire|alert)|camp_(cook|wake)|mate_up)$/;
