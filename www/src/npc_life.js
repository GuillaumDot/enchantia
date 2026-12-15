// www/src/npc_life.js — PNJ vivants côté rendu : activité de routine -> clip (forge, champs, assis au feu, sommeil, lanterne de garde),
// regard (tête + cou) et corps qui se tournent vers le joueur, rotation lissée, barks au passage, bavardages au coin du feu.
import * as THREE from '../vendor/three.module.min.js';
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { ANIM_HOOKS } from './anim_blend.js';
import { npcActivity } from './npc_routine.js';
import { pickBark, createBarks, showBark, stepBarks } from './npc_barks.js';
import { moodOf } from './needs.js';
import { opinionOf, toneOf, bondOf, greetGift } from './npc_bonds.js'; import { toneFor } from './repute.js';
import { applyLifeAnim, openFacing } from './life_anim.js';
import { richClip } from './gesture.js'; import { stepAnimLive } from './anim_live.js';
import { barkOf, chatOf } from './npc_news.js'; // ce qui se dit vient de l'état : blessures vues, deuils, menaces, disette
import { hear, takeSaid, MEET } from './npc_meet.js'; // qui vient parler au héros, et ce que le héros entend

const FL = MATH_CAPS.FLAGS, N = {}, CM = MATH_CAPS.CELL_M;
const WORK = { smith: 'forge_hammer', farmer: 'work_homemaker', guard: 'guard', merchant: 'talk', beggar: 'sit_ground', priest: 'talk', hunter: 'crouch' };
const GAZE_M = 7, FACE_M = 3.2, BARK_M = 4.5, FAR2 = 60 * 60, byD2 = (a, b) => a.d2 - b.d2, HUMANS = [6, 10, 14]; // humains riggés dessinés au plus par Tier (bas / moyen / haut)
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// Clip voulu à l'arrêt pour une activité de routine (null : idle de rôle par défaut).
export function activityClip(a, i, night) {
  if (!a) return null;
  switch (a.act) {
    case 'sleep': return a.arrived ? 'sleep_curled' : 'idle';
    case 'wake': case 'shelter': return 'idle_breath';
    case 'work': return a.arrived ? WORK[a.role] || 'idle_breath' : 'idle';
    case 'eat': return a.arrived ? 'sit_ground' : 'idle';
    case 'social': return !a.arrived ? 'idle' : i % 3 === 0 ? (night ? 'hold_lantern' : 'talk') : 'sit_ground';
    case 'watch': return night ? 'hold_lantern' : 'guard';
    case 'patrol': return 'guard';
    default: return 'idle';
  }
}

function turnBone(L, key, name, ang) { // rotation Y ajoutée après le mixer, annulée si le mixer n'a pas réécrit l'os
  const b = L[key + 'B'] || (L[key + 'B'] = L.root.getObjectByName(name)); if (!b) return;
  const st = L[key] || (L[key] = { q: new THREE.Quaternion(), a: 0, ok: false });
  if (st.ok && b.quaternion.equals(st.q)) b.rotateY(-st.a);
  b.rotateY(ang); st.q.copy(b.quaternion); st.a = ang; st.ok = true;
}

function glance(u) { // cible de regard par paliers (2-5 s), propre à chacun, avec retours face
  const t = (u.t || 0) + (u.entityId | 0) * 3.7, k = Math.floor(t / 3.2), h = Math.imul(k * 2654435761 + (u.entityId | 0), 2246822519) >>> 0;
  return (h % 5 < 2) ? 0 : ((h >>> 8) % 1000 / 1000 - 0.5) * 1.5;
}

// Après l'animation (anim3d tickAnim) : corps lissé vers sa cible, tête + cou vers le joueur.
function npcPost(dt, mesh) {
  const u = mesh.userData;
  if (u.mv && u.faction !== 0 && u.faceT !== undefined && u.spd < 0.25) u.mv.yaw = u.faceT; // à l'arrêt : se tourne (rotation lissée par loco.js)
  if (!u.look || u.beast) return;
  let want = 0;
  if (u.gaze) {
    const a = wrap(Math.atan2(u.gaze.x - mesh.position.x, u.gaze.z - mesh.position.z) - mesh.rotation.y);
    want = Math.abs(a) < 2 ? Math.max(-1.1, Math.min(1.1, a)) : 0;
  } else if ((u.spd || 0) < 0.25) want = glance(u); // personne à regarder : coups d'œil autour de soi, jamais figé
  else want = Math.max(-0.4, Math.min(0.4, (u.mv ? wrap(u.mv.yaw - mesh.rotation.y) : 0) * 0.8)); // en marche : la tête devance le virage
  u.gz = (u.gz || 0) + (want - (u.gz || 0)) * Math.min(1, dt * (u.gaze ? 4 : 2.5));
  if (u.rig) { const L = u.rig.lods[u.rig.cur]; if (L) { turnBone(L, 'gN', 'Neck', u.gz * 0.4); turnBone(L, 'gH', 'Head', u.gz * 0.6); } }
  else { const h = u.headM || (u.headM = mesh.getObjectByName('Mesh_Head')); if (h) h.rotation.y = u.gz; }
}
ANIM_HOOKS.npcPost = npcPost;

function bark(ctx, L, s, i, n, u, mesh, a, hostile) {
  if (n.bitFlags & FL.GHOST) return; // un mort ne salue pas (ghost_fx dit ce qu'il y a à dire)
  const h = hash2D(i, (s.tick / 7) | 0, s.seed) >>> 0;
  const gift = !hostile && (!a || a.act !== 'sleep') ? greetGift(s, i) : null; // un habitant reconnaissant glisse de quoi manger (1 / jour)
  if (gift && ctx.onGift) ctx.onGift(gift);
  const c = { act: a ? a.act : '', hostile, h }, said = gift ? '' : barkOf(s, i, c); // un fait vrai d'abord ; les salutations d'usage sinon
  if (c.fact) hear(s, i, c.fact, 'bark'); // une nouvelle dite au passage : le héros l'a entendue
  const text = gift ? pickBark.alarm('gift', h) : said || pickBark({ role: u.role, act: a ? a.act : '', hour: s.minute / 60, weather: s.weather | 0, hostile, h, mood: moodOf(n), tone: toneFor(s, i, toneOf(opinionOf(s, i))) });
  showBark(L.b, mesh, text, hostile);
  if (!a || a.act !== 'sleep') u.talkT = 2.4;
  L.gap = 2.5;
}

function chatter(ctx, L, s, px, pz) { // deux PNJ assis/debout au même feu échangent deux répliques
  if (L.pend) { if ((L.pend.t -= L.dt) <= 0) { const m = L.pend; L.pend = null; if (m.mesh.visible) { showBark(L.b, m.mesh, m.text); m.mesh.userData.talkT = 2.4; } } return; }
  if ((L.chat -= L.dt) > 0) return;
  L.chat = 7 + (s.tick % 5);
  const c = [];
  for (const it of L.near) if (it.a && (it.a.act === 'social' || it.a.act === 'eat') && it.a.arrived && it.d2 < 400) c.push(it);
  for (let k = 0; k < c.length; k++) for (let j = k + 1; j < c.length; j++) {
    const A = c[k].mesh.position, B = c[j].mesh.position;
    if ((A.x - B.x) ** 2 + (A.z - B.z) ** 2 > 50) continue;
    const hc = hash2D(c[k].i, s.day * 31 + (s.tick >> 6), s.seed), pair = ((hc >>> 5) & 1 && chatOf(s, c[k].i, c[j].i, hc)) || pickBark.chat(hc, bondOf(s, c[k].i, c[j].i)); // une fois sur deux ce qu'ils partagent vraiment
    showBark(L.b, c[k].mesh, pair[0]); c[k].mesh.userData.talkT = 2.4;
    if (pair[2] && Math.min(c[k].d2, c[j].d2) < (MEET.ear * CM) ** 2) hear(s, c[k].i, pair[2], 'overheard'); // assez près pour entendre
    L.pend = { t: 2.6, mesh: c[j].mesh, text: pair[1] };
    return;
  }
}

// Appel par frame (render3d renderFrame.world) : activité -> mesh, regard, barks.
export function updateNpcLife(ctx, s, p, dt) {
  const L = ctx.npcLife || (ctx.npcLife = { b: createBarks(ctx), gap: 0, chat: 4, pend: null, near: [], dt: 0 });
  L.dt = dt; L.gap -= dt; L.near.length = 0; (L.hum || (L.hum = [])).length = 0;
  const px = p.gridX * CM, pz = p.gridY * CM, hr = s.minute / 60, night = hr >= 20.5 || hr < 6;
  for (let i = 0; i < s.npcCount; i++) {
    if (i === s.playerIdx) continue;
    const mesh = ctx.entityMeshes.get(s.dv.getUint32(i * 64, true));
    if (!mesh) continue;
    const u = mesh.userData, dx = px - mesh.position.x, dz = pz - mesh.position.z, d2 = dx * dx + dz * dz;
    if (d2 > FAR2 && !mesh.visible) { const far = !!(s.rt && s.rt[i] && s.rt[i].in && !(s.dv.getUint32(i * 64 + 32, true) & FL.COMBAT)); u.hide = far; u.inT = far ? 1 : 0; if (!far) u.out = true; u.near = false; continue; } // loin et hors champ : rien à animer
    const n = getNpc(s, i, N);
    const ins = !!(s.rt && s.rt[i] && s.rt[i].in && !(n.bitFlags & FL.COMBAT)); // rentré chez lui : il franchit le seuil (0,7 s) puis disparaît (render3d)
    u.inT = ins ? (u.inT || 0) + dt : 0; u.hide = ins && (!u.out || u.inT > 0.7) && !(ctx.roomShow && ctx.roomShow(n.gridX, n.gridY, u)); // sauf dans la maison ouverte (gfx_interior)
    if (!ins) u.out = true;
    if (!u.hide && !u.beast && u.faction && n.bitFlags & FL.ALIVE) { u.d2 = d2; L.hum.push(u); } // budget d'humains dessinés
    if (!mesh.visible || u.hide || !u.faction) continue;
    if (d2 > 900) { u.gaze = null; u.near = false; continue; }
    const a = npcActivity(s, i), alive = n.bitFlags & FL.ALIVE, asleep = n.bitFlags & FL.ASLEEP, fight = n.bitFlags & FL.COMBAT || s.combat;
    if (u.talkT > 0) u.talkT -= dt;
    const base = applyLifeAnim(s, i, n, u, a, u.beast ? null : activityClip(a, i, night)); // humeur u.mood + clip de réaction (life_anim.js)
    const clip = u.rig && u.rig.flow ? richClip(base, a, i, s.minute, u.mood) : base; // squelette : le geste précis du métier, du repas, de la veillée (gesture.js)
    if (u.beast) u.act = !alive || fight || u.mood === 'eat' ? null : asleep || (a && a.arrived && a.act === 'sleep') ? 'sleep_curled' : a && a.arrived && a.act === 'rest' ? 'rest' : a && a.act === 'graze' && u.mood !== 'alert' ? 'graze' : null; // beast_gait.js
    else u.act = !alive || fight ? null : u.talkT > 0 && !/^(fear|mourn|engage)$/.test(u.mood) && !/^(sit_|sleep|beg|pray|mourn|kneel)/.test(clip || '') ? 'talk' : clip;
    L.near.push({ i, mesh, a, d2 });
    const aware = alive && !asleep && !fight && !u.beast;
    u.gaze = aware && d2 < GAZE_M * GAZE_M ? (u.gz0 || (u.gz0 = { x: 0, z: 0 })) : null;
    if (u.gaze) { u.gaze.x = px; u.gaze.z = pz; }
    const busy = a && a.arrived && (a.act === 'work' || a.act === 'eat' || a.act === 'social') && !(n.bitFlags & FL.HOSTILE);
    if (aware && d2 < FACE_M * FACE_M && !busy) u.faceT = Math.atan2(dx, dz);
    else if (a && a.fx !== null && a.arrived) u.faceT = Math.atan2(a.fx * CM - mesh.position.x, a.fy * CM - mesh.position.z);
    else u.faceT = undefined;
    if (u.faceT === undefined && alive && !asleep && !u.beast && u.spd < 0.2) { // arrêté le nez contre un mur : il se retourne vers l'espace libre
      const key = n.gridX * 8192 + n.gridY; if (u.fwK !== key) { u.fwK = key; u.fwT = openFacing(s, n.gridX, n.gridY, mesh.rotation.y, p.gridX, p.gridY); }
      u.faceT = u.fwT;
    } else if (u.spd > 0.4) u.fwK = -1;
    if (alive && s.th && s.th[i] && s.th[i].st) u.faceT = Math.atan2(dx, dz); // menace annoncée (threat.js) : elle fixe le joueur
    const near = d2 < BARK_M * BARK_M && alive && !fight && !u.beast;
    if (near && !u.near && L.gap <= 0 && !(u.barkAt > ctx.time - 25)) { u.barkAt = ctx.time; bark(ctx, L, s, i, n, u, mesh, a, !!(n.bitFlags & FL.HOSTILE)); }
    u.near = near;
  }
  const K = HUMANS[ctx.tier | 0] ?? 14; // iPhone : au-delà des K plus proches (place du bourg à la veillée), les humains ne sont pas dessinés
  if (L.hum.length > K) { L.hum.sort(byD2); for (let j = K; j < L.hum.length; j++) L.hum[j].hide = true; }
  if (!s.combat) chatter(ctx, L, s, px, pz);
  for (const q of takeSaid(s)) { const m = ctx.entityMeshes.get(s.dv.getUint32(q.i * 64, true)); if (m && m.visible && q.text) { showBark(L.b, m, q.text); m.userData.talkT = 2.4; } } // celui qui est venu parler (npc_meet.js)
  stepBarks(L.b, dt); stepAnimLive(ctx, s, p, dt); // saluts, gestes d'attente, garde de combat, gestes du héros en attente
}
