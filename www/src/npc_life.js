// www/src/npc_life.js — PNJ vivants côté rendu : activité de routine -> clip (forge, champs, assis au feu, sommeil, lanterne de garde),
// regard (tête + cou) et corps qui se tournent vers le joueur, rotation lissée, barks au passage, bavardages au coin du feu.
// Regard et corps suivent body_lang.js : temps de réaction, regard vif qui se pose puis tient, buste qui suit, hochements, sursaut d'un témoin.
import { heroSees } from './stealth.js'; import { downOf } from './balance.js';
import * as THREE from '../vendor/three.module.min.js';
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { ANIM_HOOKS } from './anim_blend.js';
import { npcActivity, stepNpcRoutines } from './npc_routine.js';
import { pickBark, createBarks, showBark } from './npc_barks.js';
import { moodOf } from './needs.js';
import { opinionOf, toneOf, bondOf, greetGift } from './npc_bonds.js'; import { toneFor } from './repute.js';
import { applyLifeAnim, openFacing } from './life_anim.js'; import { mootPose } from './gest_moot.js'; import { ostPose } from './ost_pose.js'; import { boundTo } from './captives.js'; // sur la place : la tenue de qui parle, écoute, attend sa peine
import { richClip } from './gesture.js'; import { stepAnimLive } from './anim_live.js'; import { faceToward } from './loco.js';
import { voiced, voicePair, hello } from './voice.js'; import { barkOf, chatOf } from './npc_news.js'; // ce qui se dit vient de l'état : blessures vues, deuils, menaces, disette
import { hear } from './npc_meet.js'; import { LISTEN, clarity, utter, chatting } from './listen.js'; // qui vient parler au héros, et ce que le héros écoute
import { saidFx } from './said_fx.js';
import { GAZE, gazeStep, torsoOf, aversion } from './body_lang.js';
import { holdLook, lookOf, sceneLook, circleLook, chatLook, faceOf, pitchStep } from './body_focus.js'; // regard tenu sur l'ouvrage, l'autre, la chose
import { talkHold } from './hands_free.js'; import { USE_CLIP } from './room_walk.js'; import { heardAt } from './npc_sense.js';
import { tending } from './stall_keep.js'; import { standAt } from './work_fit.js'; import { activeWork } from './work_act.js'; // sa place devant sa chose ; un vrai ouvrage

const FL = MATH_CAPS.FLAGS, N = {}, CM = MATH_CAPS.CELL_M, FIT = { job: false, th: null, near: false, beast: false, dt: 0 }; // FIT : sa place et qui est à portée (gesture.richClip) ; dt : la durée de l'image
const WORK = { smith: 'forge_hammer', farmer: 'work_homemaker', guard: 'guard', merchant: 'talk', beggar: 'sit_ground', priest: 'talk', hunter: 'crouch' };
const GAZE_M = 7, FACE_M = 3.2, BARK_M = 4.5, FAR2 = 60 * 60, byD2 = (a, b) => a.d2 - b.d2, HUMANS = [6, 10, 14], THRONG = [24, 64, 64]; // humains riggés dessinés au plus par Tier (bas / moyen / haut) ; quand tout un bourg écoute le roi (moot_fx.js : ctx.mootK)
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// À l'ouvrage dehors (enclume, puits, étal, tronc) : il va à la place que prévoit le modèle, ou au bord de la chose, une fois par case (work_fit.js, abord.js) ;
// u.wkP = { k, th (ce qu'il a devant), x, z, hx, hz, face } ; u.wk est au regard (body_focus.js). Il lève les yeux vers la chose en arrivant.
function workSpot(s, u, mesh, n, a) {
  const how = a.act !== 'work' ? 'drink' : activeWork(s, (u.entityId | 0) - 1) ? 'job' : a.verb ? 'drink' : 'work', // un but à lui (a.verb) : la chose qu'il est venu chercher, pas celle de son métier
    tr = (u.bear && u.bear.trade) || '', k = how + tr + (n.gridX * 8192 + n.gridY) + ':' + a.fx + ',' + a.fy; let w = u.wkP;
  if (!w || w.k !== k) { w = u.wkP = standAt(s, tr, n.gridX, n.gridY, a.fx, a.fy, mesh.position.x, mesh.position.z, how); w.k = k; w.job = how === 'job'; if (w.x !== undefined) holdLook(mesh, { x: w.hx, z: w.hz, h: 0.9, sec: 2.5, pri: 0 }); }
  standAt.step(u, w, FIT.dt); return w;
}

// Clip voulu à l'arrêt pour une activité de routine (null : idle de rôle par défaut).
export function activityClip(a, i, night) {
  if (!a) return null;
  if (a.use && a.arrived) return USE_CLIP[a.use] || 'idle_breath'; // chez lui, au meuble dont il se sert (room_walk.js)
  switch (a.act) {
    case 'sleep': return a.arrived ? 'sleep_curled' : 'idle';
    case 'wake': case 'shelter': return 'idle_breath';
    case 'work': return a.arrived ? WORK[a.role] || 'idle_breath' : 'idle';
    case 'eat': return a.arrived ? 'sit_ground' : 'idle';
    case 'gawk': return !a.arrived ? 'idle' : ['arms_crossed', 'idle', 'hands_hips', 'idle'][i % 4]; // attroupé, il regarde (throng.js)
    case 'social': return !a.arrived ? 'idle' : i % 3 === 0 ? (night ? 'hold_lantern' : 'talk') : 'sit_ground';
    case 'watch': return night ? 'hold_lantern' : 'guard';
    case 'patrol': return 'guard';
    case 'talk': return a.was === 'watch' ? (night ? 'hold_lantern' : 'guard') : 'idle'; // en halte avec quelqu'un (npc_halt.js) : le garde garde sa tenue
    case 'drill': return a.arrived ? 'drill' : 'idle'; // l'exercice (drill.js ; gesture.richClip précise le geste)
    default: return 'idle';
  }
}

function turnBone(L, key, name, ang, pit) { // lacet (Y) puis tangage (X, + = tête qui s'incline) posés en dernier sur la pose ; défaits par lookPre
  const b = L[key + 'B'] || (L[key + 'B'] = L.root.getObjectByName(name)); if (!b) return;
  const st = L[key] || (L[key] = { q0: new THREE.Quaternion(), q1: new THREE.Quaternion(), ok: false });
  st.q0.copy(b.quaternion); b.rotateY(ang); b.rotateX(pit); st.q1.copy(b.quaternion); st.ok = true;
}
// Juste après le mixer (human_anim), avant toute autre retouche défaite : le regard de l'image d'avant est ôté là où le mixer n'a pas
// réécrit l'os (pose tenue : garde, lame tirée, fin de geste). Il était défait dans npcPost, après le port de human_pose : chacun ne se
// défaisait que si l'os portait encore SA dernière valeur, les deux se masquaient et s'additionnaient à chaque image (tête renversée).
function lookPre(R, L) { for (const k of ['gH', 'gN']) { const st = L[k]; if (st && st.ok) { const b = L[k + 'B']; if (b.quaternion.equals(st.q1)) b.quaternion.copy(st.q0); st.ok = false; } } }
ANIM_HOOKS.lookPre = lookPre;

function glance(u, o) { // cible de regard par paliers (2-5 s), propre à chacun, avec retours face ; o.k = numéro du palier
  const t = (u.t || 0) + (u.entityId | 0) * 3.7, k = Math.floor(t / 3.2), h = Math.imul(k * 2654435761 + (u.entityId | 0), 2246822519) >>> 0;
  o.k = k; return (h % 5 < 2) ? 0 : ((h >>> 8) % 1000 / 1000 - 0.5) * 1.5;
}
const GK = { k: 0 }, LK = {}, seedOf = (u) => ((u.entityId | 0) * 0.6180339887) % 1;

function flinch(mesh, u, nt) { // sursaut d'un témoin, du côté d'où vient le bruit
  const R = u.rig, d = wrap(Math.atan2(nt.x - mesh.position.x, nt.z - mesh.position.z) - mesh.rotation.y), a = Math.abs(d);
  const c = a < 0.8 ? 'flinch_front' : a > 2.3 ? 'flinch_back' : 'flinch_side';
  if (R && R.flow && R.has(c) && !(u.spd > 0.4)) R.play(mesh, c, d);
}

const LOW = /^(sit_|sleep|lie_|kneel|beg|pray|mourn|rest)/, NEARBY = { cone: 0.7, wait: 0.4 }; // assis, à genoux : la tête seule ; rad où le corps laisse la tête suivre le héros ; s avant de se tourner
// Le héros passe : le corps garde son cap tant que l'écart tient dans le cône (la tête le suit), et ne se tourne qu'une fois, s'il en sort pour de bon.
function heroCap(u, mesh, want, dt) {
  if (u.hrF === undefined || u.spd > 0.4) { u.hrF = mesh.rotation.y; u.hrT = 0; }
  if (Math.abs(wrap(want - u.hrF)) <= NEARBY.cone) u.hrT = 0; else if ((u.hrT += dt) > NEARBY.wait) { u.hrF = want; u.hrT = 0; }
  return u.hrF;
}

// Après l'animation (anim3d tickAnim) : corps lissé vers sa cible, regard (body_lang.gazeStep), buste, hochement.
function npcPost(dt, mesh) {
  const u = mesh.userData, nt = u.ntc;
  if (nt) { nt.t += dt; if (nt.t >= nt.life) u.ntc = null; else if (nt.t >= 0 && nt.fl) { nt.fl = false; flinch(mesh, u, nt); } } // un témoin perçoit (body_fx.feedBodyFx)
  const see = nt && nt.t >= 0 && u.ntc ? nt : null, ask = u.fcY ? faceToward.held(u) : undefined; // ask : le cap d'un geste adressé (loco.faceToward), tenu 1,8 s
  if (u.mv && u.faction !== 0 && u.spd < 0.25) { // à l'arrêt : se tourne (rotation lissée par loco.js) ; vers ce qui est grave, d'abord
    if (see && see.face) u.mv.yaw = Math.atan2(see.x - mesh.position.x, see.z - mesh.position.z); else if (ask !== undefined && !(u.tkT > 0) && u.offU !== 2 && !u.seat && !LOW.test(u.act || '')) u.mv.yaw = ask; else if (u.faceT !== undefined) u.mv.yaw = u.faceT;
  }
  if (!u.look || u.beast) return;
  const tg = see || lookOf(u, mesh, dt, LK), sd = seedOf(u);
  let want = 0, src = 0;
  if (tg && tg.ahead) { want = tg.yaw; src = tg.src; } // absorbé par sa tâche : les yeux sur l'ouvrage (la tête du clip s'incline)
  else if (tg) {
    const a = wrap(Math.atan2(tg.x - mesh.position.x, tg.z - mesh.position.z) - mesh.rotation.y);
    want = Math.abs(a) < 2 || tg === see ? Math.max(-1.1, Math.min(1.1, a)) : 0; src = tg === see ? 2 : tg.src; // un bruit dans son dos : il tourne la tête autant qu'il peut
    if (u.spk && !see) want += aversion(u.t || 0, sd); // il parle : ses yeux se détournent un instant pour chercher ses mots
  } else if ((u.spd || 0) < 0.25) { want = glance(u, GK); src = 10 + GK.k; } // personne à regarder : coups d'œil autour de soi, jamais figé
  else { want = Math.max(-0.4, Math.min(0.4, (u.mv ? wrap((u.mv.ah ?? u.mv.yaw) - mesh.rotation.y) : 0) * 0.8)); src = 3; } // en marche : la tête devance le virage (cap voulu, loco.js)
  const gz = u.gz = gazeStep(u.gst || (u.gst = {}), want, src, dt, sd), c = torsoOf(gz);
  u.gzC = (u.gzC || 0) + (c - (u.gzC || 0)) * Math.min(1, dt * 4); // le buste suit, plus lentement (human_pose.js)
  if (u.nodK) { u.ndV = (u.ndV || 0) + u.nodK * GAZE.NOD * 16; u.nodK = 0; } // hochement : une impulsion qui retombe (ressort critique)
  if (u.nd || u.ndV) { const x0 = u.nd || 0, e = Math.exp(-11 * dt), c2 = (u.ndV || 0) + 11 * x0; u.nd = (x0 + c2 * dt) * e; u.ndV = (c2 - 11 * (x0 + c2 * dt)) * e; if (Math.abs(u.nd) + Math.abs(u.ndV) < 1e-4) u.nd = u.ndV = 0; }
  const hy = gz - u.gzC, nd = u.nd || 0, gp = pitchStep(u, tg && tg !== see && !tg.ahead ? tg.pt : 0, dt); // lever ou baisser les yeux vers ce qu'il regarde
  if (u.rig) { const L = u.rig.lods[u.rig.cur]; if (L) { turnBone(L, 'gN', 'Neck', hy * 0.4, nd * 0.35 + gp * 0.4); turnBone(L, 'gH', 'Head', hy * 0.6, nd * 0.65 + gp * 0.6); } }
  else { const h = u.headM || (u.headM = mesh.getObjectByName('Mesh_Head')); if (h) { h.rotation.y = gz; h.rotation.x = nd + gp; } }
}
ANIM_HOOKS.npcPost = npcPost;

function bark(ctx, L, s, i, n, u, mesh, a, hostile) {
  if (n.bitFlags & FL.GHOST) return; // un mort ne salue pas (ghost_fx dit ce qu'il y a à dire)
  const h = hash2D(i, (s.tick / 7) | 0, s.seed) >>> 0;
  const gift = !hostile && (!a || a.act !== 'sleep') ? greetGift(s, i) : null; // un habitant reconnaissant glisse de quoi manger (1 / jour)
  if (gift && ctx.onGift) ctx.onGift(gift);
  const c = { act: n.bitFlags & FL.ASLEEP ? 'sleep' : a ? a.act : '', hostile, h }, said = gift ? '' : barkOf(s, i, c); // un fait vrai d'abord ; les salutations d'usage sinon
  if (c.fact && clarity(s, i, LISTEN.call) >= LISTEN.know) hear(s, i, c.fact, 'bark'); // une nouvelle dite au passage : le héros l'a entendue
  const text = gift ? pickBark.alarm('gift', h) : voiced(s, i, said || ((h >>> 9) & 1 && !hostile && c.act !== 'sleep' && c.act !== 'flee' ? hello(s, i) : '') || pickBark({ role: u.role, act: c.act, hour: s.minute / 60, weather: s.weather | 0, hostile, h, mood: moodOf(n), tone: toneFor(s, i, toneOf(opinionOf(s, i))) }), h, { bark: 1 }); // de sa voix, son salut à lui une fois sur deux (voice.js)
  showBark(L.b, mesh, text, hostile);
  if (!a || a.act !== 'sleep') { u.talkT = 2.4; if (!hostile) chatLook.say(mesh, text, toneFor(s, i, toneOf(opinionOf(s, i))), h); } // la main dit la même chose que la bulle
  L.gap = 2.5;
}

function chatter(L, s) { // deux PNJ assis/debout au même feu échangent deux répliques (listen.js : le héros n'en saisit que ce qu'il écoute)
  if ((L.chat -= L.dt) > 0) return;
  L.chat = 7 + (s.tick % 5);
  const c = [], P = []; L.chatK = (L.chatK | 0) + 1;
  for (const it of L.near) if (it.a && (it.a.act === 'social' || it.a.act === 'eat') && (it.a.arrived || it.mesh.userData.seat) && !(it.a.with >= 0) && it.d2 < 400 && !(it.mesh.userData.talkT > 0) && !chatting(s, it.i)) c.push(it); // qui parle déjà (croisement, npc_cross) n'est pas coupé ; assis dehors, il est de la partie
  for (let k = 0; k < c.length; k++) for (let j = k + 1; j < c.length; j++) {
    const A = c[k].mesh.position, B = c[j].mesh.position;
    if ((A.x - B.x) ** 2 + (A.z - B.z) ** 2 < 13) P.push(hash2D(c[k].i * 4096 + c[j].i, L.chatK, s.seed) & 1 ? [k, j] : [j, k]); // 3,6 m : à portée de causerie
  }
  const key = (q) => Math.min(c[q[0]].i, c[q[1]].i) * 4096 + Math.max(c[q[0]].i, c[q[1]].i), F = P.length > 1 ? P.filter((q) => key(q) !== L.chatLast) : P;
  if (F.length) { // une paire tirée à la graine, pas deux fois de suite la même
    const [k, j] = F[(hash2D(L.chatK, s.day * 31 + F.length, s.seed) >>> 3) % F.length]; L.chatLast = key([k, j]);
    const hc = hash2D(c[k].i, s.day * 31 + (s.tick >> 6), s.seed), bd = bondOf(s, c[k].i, c[j].i), pair = voicePair(s, c[k].i, c[j].i, ((hc >>> 5) & 1 && chatOf(s, c[k].i, c[j].i, hc)) || pickBark.chat(hc, bd), hc); // une fois sur deux ce qu'ils partagent vraiment
    if (utter(s, c[k].i, c[j].i, pair[0], { f: pair[2], tone: bd === 'rival' ? 'cold' : bd === 'kin' || bd === 'friend' ? 'warm' : '' })) utter(s, c[j].i, c[k].i, pair[1]);
  }
}

// K humains au plus, les plus proches d'abord ; qui est déjà montré le reste 2 s au moins, puis tant qu'un autre n'est pas 30 % plus près :
// personne ne clignote quand deux se croisent à la même distance. u.bgH : caché par ce seul budget (il est bien là : sa place assise reste à lui).
const SHOWN = { edge: 0.7 * 0.7, sec: 2 };
function budget(hum, K, dt, T = 0) {
  if (hum.length > K) { for (const u of hum) if (u.shT !== undefined) u.d2 *= u.shT < SHOWN.sec ? 0 : SHOWN.edge; hum.sort(byD2); }
  for (let j = 0; j < hum.length; j++) { const u = hum[j]; if ((u.bgH = j >= K)) { u.hide = true; u.shT = undefined; } else u.shT = (u.shT || 0) + dt; }
  if (T) { for (const u of hum) u.d2 = u.bgH ? Infinity : (u.dr ?? u.d2) * (u.thin === false ? SHOWN.edge : 1); hum.sort(byD2); } // le plein soin va aux plus proches du héros, pas à toute l'estrade
  for (let j = 0; j < hum.length; j++) hum[j].thin = T > 0 && j >= T;
}

updateNpcLife.budget = budget; updateNpcLife.heroCap = heroCap;

// Appel par frame (render3d renderFrame.world) : activité -> mesh, regard, barks.
// Fluidité : la routine d'un habitant est relue une image sur deux (les uns aux images paires, les autres aux impaires), celle d'un être loin et caché
// une sur huit ; le temps passé lui est compté. En combat ou devant le roi, à chaque image.
export function updateNpcLife(ctx, s, p, dt0) {
  let dt = dt0; const fr = !s.combat && !ctx.mootK && ctx.frame ? ctx.frame : -1;
  const L = ctx.npcLife || (ctx.npcLife = { b: createBarks(ctx), gap: 0, chat: 4, pend: null, near: [], dt: 0 }); if (L.b) (ctx.after || (ctx.after = {})).barks = L.b.step; // les bulles se posent une fois l'image dessinée (render3d)
  L.dt = FIT.dt = dt; L.gap -= dt; L.near.length = 0; (L.hum || (L.hum = [])).length = 0;
  const px = p.gridX * CM, pz = p.gridY * CM, hr = s.minute / 60, night = hr >= 20.5 || hr < 6;
  const FAR = L.far && L.far.length > s.npcCount ? L.far : (L.far = new Uint8Array(s.npcCount + 64));
  for (let i = 0; i < s.npcCount; i++) {
    if (i === s.playerIdx || (FAR[i] && fr > 0 && (fr + i) & 7 && Math.max(Math.abs(s.dv.getInt16(i * 64 + 4, true) - p.gridX), Math.abs(s.dv.getInt16(i * 64 + 6, true) - p.gridY)) > 40)) continue; // l'étage où le héros débouche se montre d'un coup
    const mesh = ctx.entityMeshes.get(s.dv.getUint32(i * 64, true));
    if (!mesh) continue;
    const u = mesh.userData, dx = px - mesh.position.x, dz = pz - mesh.position.z, d2 = dx * dx + dz * dz;
    if (d2 > FAR2 && !mesh.visible) { const far = !!(s.rt && s.rt[i] && s.rt[i].in && !(s.dv.getUint32(i * 64 + 32, true) & FL.COMBAT)); u.hide = far; u.inT = far ? 1 : 0; if (!far) u.out = true; u.near = false; u.nrE = null; u.nrH = false; FAR[i] = 1; continue; } // loin et hors champ : rien à animer
    FAR[i] = 0; if (fr > 0 && u.nrE && !u.offU && (fr + i) & 1) { u.owT = (u.owT || 0) + dt0; if (u.nrH) { u.d2 = u.nrD; L.hum.push(u); } if (mesh.visible) L.near.push(u.nrE); continue; } // pas son tour : ce qu'il faisait tient encore (sauf à son siège, à son lit : roomShow les redemande à chaque image)
    dt = FIT.dt = dt0 + (u.owT || 0); u.owT = 0; u.nrE = null; u.nrH = false;
    const n = getNpc(s, i, N);
    const ins = !!(s.rt && s.rt[i] && s.rt[i].in && !(n.bitFlags & FL.COMBAT)); // rentré chez lui : il franchit le seuil (0,7 s ; 1,4 s quand on voit la porte ouverte) puis disparaît (render3d)
    u.inT = ins ? (u.inT || 0) + dt : 0; u.hide = u.vlt && u.vlt.W && u.vlt.W.folk ? false : (ins && (!u.out || u.inT > (ctx.doorFx && ctx.doorFx.size ? 1.4 : 0.7)) && !(ctx.roomShow && ctx.roomShow(n.gridX, n.gridY, u, i))) || !heroSees(s, i); // sauf dans la maison ouverte (gfx_interior) ; caché et pas repéré : le héros ne le voit pas (stealth.js) ; dans l'escalier : stair_folk.js
    if (!ins) { u.out = true; if (u.offU) ctx.roomShow.free(u); } // ressorti : il quitte le siège, le lit ou l'âtre
    if (!u.hide && !u.beast && u.faction && n.bitFlags & FL.ALIVE) { const mq = s._moot && s._moot.G.get(i); u.dr = mq && (mq.role === 'speaker' || mq.role === 'accused') ? 0 : d2; u.d2 = (mq && mq.role !== 'crowd') || (ctx.ostK && s.ext[i] && s.ext[i].ost !== undefined) ? 0 : d2 < 900 && !s.combat && tending.busy(s, i) ? d2 * 0.25 : d2; u.nrD = u.d2; u.nrH = true; L.hum.push(u); } else { u.bgH = u.thin = false; u.shT = undefined; } // budget d'humains dessinés ; un étal garni montre d'abord son vendeur et son client, une assemblée celui qui parle et celui qu'on juge
    if (!u.faction) { if (u.talkT > 0) u.talkT -= dt; if (u.lsT > 0) u.lsT -= dt; } // les siens aussi finissent leur phrase (sinon, ni assis ni couchés après la première)
    if (u.unseen && u.act && !u.hide && (fr + i) % 16 === 0) { const a = npcActivity(s, i); if (!(a && a.arrived && a.act === 'work')) u.act = null; } if (!mesh.visible || u.hide || !u.faction) continue; // hors de la vue du héros : on sait seulement s'il est encore à l'ouvrage (view_fx.js)
    if (d2 > 900) { u.gaze = null; u.near = false; continue; }
    const a = npcActivity(s, i), alive = n.bitFlags & FL.ALIVE, asleep = n.bitFlags & FL.ASLEEP || downOf.lies(s, i), fight = n.bitFlags & FL.COMBAT || s.combat;
    if (u.talkT > 0) u.talkT -= dt; if (u.lsT > 0) u.lsT -= dt;
    const base = applyLifeAnim(s, i, n, u, a, u.beast ? null : boundTo(s, i) >= 0 ? 'bound' : a && a.act === 'moot' && a.arrived ? mootPose(s, i, ((s.minute | 0) + i * 5) / 24 | 0) : (s.w && s.w.ost && !u.beast && ostPose(s, i)) || activityClip(a, i, night)); // humeur u.mood + clip de réaction (life_anim.js)
    const wp = a && a.arrived && !ins && !u.beast && u.role !== 'guard' && /^(work|drink)$/.test(a.act) && !(a.with >= 0) ? workSpot(s, u, mesh, n, a) : null; if (wp) { FIT.job = wp.job; FIT.th = wp.th; FIT.near = !!u.wkN; FIT.beast = !!u.wkB; }
    const clip = u.rig && u.rig.flow ? richClip(base, a, i, s.minute, u.mood, u.bear ? u.bear.trade : undefined, wp ? FIT : undefined) : base; // squelette : le geste précis du métier, du repas, de la veillée (gesture.js)
    if (u.beast) u.act = !alive || fight || u.mood === 'eat' ? null : asleep || (a && a.arrived && a.act === 'sleep') ? 'sleep_curled' : a && a.arrived && a.wat && u.mood !== 'alert' ? ((u.drT = (u.drT ?? ((u.entityId | 0) % 5) * 0.8) + dt) % 4 < 2.8 ? 'drink' : null) : a && a.arrived && a.act === 'rest' ? 'rest' : a && a.act === 'graze' && u.mood !== 'alert' ? 'graze' : null; // beast_gait.js
    else u.act = !alive || fight ? null : talkHold(u, clip); // il parle, il écoute ; à l'ouvrage, à table, il garde sa tenue (hands_free.js)
    L.near.push(u.nrE = { i, mesh, a, d2 });
    const aware = alive && !asleep && !fight && !u.beast;
    sceneLook(u, a, aware, d2, px, pz, dt); // le héros à portée, l'ouvrage (body_focus.js)
    u.enR = !a ? undefined : a.arrived || s.combat || s.rt[i].stuck > 0 || a.act === 'busy' || (n.bitFlags & FL.CIVIL && a.act !== 'haul' && Math.max(Math.abs(n.gridX - p.gridX), Math.abs(n.gridY - p.gridY)) <= 1 && !(stepNpcRoutines.pass && stepNpcRoutines.pass(s, i))) ? 0 : 1; // en route : une autre case va suivre, il ne freine pas (loco.js) ; 0 : c'est là qu'il s'arrête
    const busy = (a && a.arrived && (a.act === 'work' || a.act === 'eat' || a.act === 'social') && !(n.bitFlags & FL.HOSTILE)) || (a && a.with >= 0) || faceOf(u, mesh) !== undefined;
    const vis = !u.offU && aware && d2 < FACE_M * FACE_M && !busy; if (!vis) u.hrF = undefined;
    if (u.offU) u.faceT = u.offY; // au meuble dont il se sert : tourné comme le modèle le veut (gfx_interior.js, abord.js)
    else if (vis) u.faceT = heroCap(u, mesh, Math.atan2(dx, dz), dt);
    else if (wp && wp.x !== undefined) u.faceT = Math.atan2(wp.hx - mesh.position.x, wp.hz - mesh.position.z); else if (wp && wp.face !== undefined && !a.verb) u.faceT = wp.face;
    else if (a && a.fx !== null && a.arrived) u.faceT = Math.atan2(a.fx * CM - mesh.position.x, a.fy * CM - mesh.position.z);
    else u.faceT = undefined;
    if (u.faceT === undefined && alive && !asleep && !u.beast && u.spd < 0.2) { // arrêté le nez contre un mur : il se retourne vers l'espace libre
      const key = n.gridX * 8192 + n.gridY; if (u.fwK !== key) { u.fwK = key; u.fwT = openFacing(s, n.gridX, n.gridY, mesh.rotation.y, p.gridX, p.gridY); }
      u.faceT = u.fwT;
    } else if (u.spd > 0.4) u.fwK = -1;
    const fo = faceOf(u, mesh); if (fo !== undefined && alive) u.faceT = fo; // il se tourne vers celui avec qui il parle (debout)
    const hq = alive && !asleep && !fight ? heardAt.turns(s, i, (a && a.with >= 0) || fo !== undefined) : null; if (hq && (hq.x !== n.gridX || hq.y !== n.gridY)) u.faceT = Math.atan2(hq.x - n.gridX, hq.y - n.gridY); // un bruit : il tourne la tête (npc_sense.js)
    if (!hq && alive && s.th && s.th[i] && s.th[i].st) u.faceT = Math.atan2(dx, dz); // menace annoncée (threat.js) : elle fixe le joueur
    if (u.tkT > 0) { u.tkT -= dt; u.faceT = Math.atan2(dx, dz); } // en dialogue avec le héros (body_fx.stepTalkBody) : il lui fait face, même au travail
    if (u.offU === 2) u.faceT = u.offY; // assis, couché : la tête seule se tourne
    const near = d2 < BARK_M * BARK_M && alive && !fight && !u.beast;
    if (near && !u.near && L.gap <= 0 && !(a && a.with >= 0) && !(s._mt && s._mt.who === i) && !(u.talkT > 0) && !(u.barkAt > ctx.time - 25)) { u.barkAt = ctx.time; bark(ctx, L, s, i, n, u, mesh, a, !!(n.bitFlags & FL.HOSTILE)); }
    u.near = near;
  }
  dt = FIT.dt = dt0;
  const K0 = (HUMANS[ctx.tier | 0] ?? 14) + (ctx.barks && ctx.barks.hush ? 2 + 2 * (ctx.tier | 0) : 0) + (s.wt && s.wt.thg ? Math.min(6, s.wt.thg.on.size) : 0), mk = Math.max(ctx.mootK || 0, ctx.ostK || 0), all = mk > Math.max(0, K0 - 6), K = all ? Math.max(K0, Math.min(THRONG[ctx.tier | 0] ?? 64, ctx.throngMax ?? 64, mk + 6)) : K0; // une assemblée sur la place, un attroupement (throng.js) : un peu plus de monde ; iPhone : au-delà des K plus proches (place du bourg à la veillée), les humains ne sont pas dessinés
  ctx.throngOn = all && L.hum.length > K0; budget(L.hum, K, dt, all ? K0 : 0); // au roi, tout le monde se voit : passé les premiers, corps de loin, sans ombre portée (render3d.js : u.thin)
  circleLook(L); if (!s.combat) chatter(L, s);
  saidFx(ctx, L, s, dt); // les phrases dites à quelqu'un, une par une (said_fx.js)
  stepAnimLive(ctx, s, p, dt); // saluts, gestes d'attente, garde de combat, gestes du héros en attente
}
