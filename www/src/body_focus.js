// www/src/body_focus.js — Le regard tenu sur ce qu'on fait (règles dans body_lang.js). Celui qui parle à quelqu'un le regarde, celui qui
// écoute regarde celui qui parle et acquiesce quand la phrase finit, le cercle autour d'un feu se regarde, celui qui travaille garde les
// yeux sur l'ouvrage, celui qui prend, ouvre, flatte ou montre regarde la chose. Le héros qui passe tout près d'eux est remarqué d'un coup
// d'œil, puis de loin en loin ; il ne capte plus tous les regards à 7 m. Héros et PNJ suivent la même règle.
//  - holdLook(m, tg) : tenir le regard de m sur tg = { m: mesh | x, z, h (hauteur au-dessus de ses pieds), sec, pri (0 ambiance, 1 geste,
//    2 échange), face (se tourner du corps), open (rad : le corps tourné de côté, les yeux sur la cible), spk (s de parole), nod, nodAt } ; une cible plus forte n'est pas chassée ;
//  - chatLook(L, A, B, text, h, tone) : A dit text à B (bavardage, rencontre) : B et le cercle regardent A, A parle avec le corps ;
//    chatLook.say(A, text, tone, h) : le geste de sa phrase, avec les mains qui lui restent (hands_free.js), jamais deux fois le même ;
//  - sceneLook(u, a, aware, d2, px, pz, dt) : par image et par PNJ proche (npc_life) : héros à portée, ouvrage ; circleLook(L) : le cercle ;
//  - lookOf(u, m, dt, out) : par image (npc_life.npcPost) : la cible du regard, son code, le tangage voulu ; faceOf : se tourner du corps ;
//  - feedFocusFx(app, ev) : approche et rencontre entre gens (npc_meet.js), par body_fx.feedBodyFx.
import { BODY_DATA } from './body_data.js';
import { getNpc } from './state.js';
import { FOCUS, TASK_EYES, peekAt, taskGlance, pitchTo, listenBeat, speechGesture } from './body_lang.js';
import { fitGesture, holdsOf } from './hands_free.js';

const LOW = /^(sit_|sleep|lie_|kneel|crouch|beg|mourn|pray|rest|mend)/, N = {}, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const seedOf = (u) => ((u.entityId | 0) * 0.6180339887) % 1, live = (f) => f && f.t < f.sec;
const TASK = { task: 1 }; // marque : les yeux sur l'ouvrage

// Hauteur des yeux d'un corps au-dessus de ses pieds (assis, accroupi, bête).
export function eyeOf(m) { const u = m.userData, k = m.scale ? m.scale.y || 1 : 1; return (u.beast ? (BODY_DATA[u.kind] || BODY_DATA.wolf).eye : LOW.test(u.act || u.anim || '') ? 0.95 : 1.6) * k; }

export function holdLook(m, tg) {
  if (!m || !tg) return false;
  const u = m.userData, f = u.fcs, pri = tg.pri | 0;
  if (live(f) && (f.pri | 0) > pri) return false; // il regarde déjà quelque chose de plus fort
  if (f && f.spk && !(tg.spk > 0)) u.spk = 0;
  const F = u.fcsB || (u.fcsB = {}); // un seul objet de regard par corps, réécrit (pas d'allocation à chaque appel)
  F.m = tg.m && tg.m !== m ? tg.m : null; F.x = tg.x; F.z = tg.z; F.h = tg.h ?? 0.9; F.sec = tg.sec || 1.6; F.t = 0; F.pri = pri; F.face = !!tg.face; F.spk = tg.spk || 0; F.nod = tg.nod || 0; F.nodAt = tg.nodAt ?? -1; F.open = tg.open || 0;
  u.fcs = F;
  return true;
}

export function chatLook(L, A, B, text, h, tone, g0) { // g0 : le geste de cette phrase-là (prise de bec), sinon tiré du texte
  if (!A || !B || A === B) return;
  const op = chatLook.stand ? chatLook.stand(A, B, tone, h >>> 0) : 0; // la bonne distance, les corps ouverts en V (talk_body.js)
  holdLook(A, { m: B, sec: FOCUS.TURN, pri: 2, face: upright(A), spk: FOCUS.LINE, open: op });
  holdLook(B, { m: A, sec: FOCUS.TURN, pri: 2, face: upright(B), nod: listenBeat(text, h >>> 0), nodAt: FOCUS.LINE, open: -op }); // il écoute, réagit à la fin
  const v = B.userData; A.userData.lsT = 0; v.lsT = FOCUS.LINE + 0.6; // il écoute avec le corps (hands_free.talkHold), le poids sur une jambe (idle_vary.js)
  if (h & 2 && v.ivS && v.ivS.next > 0.4) v.ivS.next = 0.4; // une fois sur deux, il change de jambe en se mettant à écouter
  chatLook.say(A, text, tone, h, g0); // la main appuie ce qu'il dit : debout, assis, à l'ouvrage, en marchant
  if (L && L.near) for (const it of L.near) { // le cercle tourne les yeux vers celui qui parle
    const m = it.mesh, u = m.userData; if (m === A || m === B || u.beast || !u.look || !m.visible) continue;
    if (Math.hypot(m.position.x - A.position.x, m.position.z - A.position.z) < 3.6 && inRing(it)) holdLook(m, { m: A, sec: FOCUS.LINE, pri: 1 });
  }
}

const NOLO = { nolo: true }, upright = (m) => !TASK_EYES.test(m.userData.act || ''); // penché sur l'ouvrage, la tête seule se tourne
chatLook.say = (A, text, tone, h, g0) => { // le geste d'une phrase (g0 : imposé) ; rend le nom joué, ou null
  const u = A && A.userData, R = u && u.rig, F = R && R.flow; if (!F || u.beast || u.fight || u.agS || u.duo) return null; // agS : une dispute mène déjà les mains (talk_more.js) ; duo : l'objet passe de main en main (duo_fx.js)
  const a = F.act; if (a && !a.out && (a.then || a.lock || a.W || a.keep)) return null; // un passage (s'asseoir, se relever), un coup, un salut ne se coupent pas
  const g = g0 || speechGesture(text, tone || '', h >>> 0, u.spG), f = g ? fitGesture(g, holdsOf.now(u), u.spd > 0.3, fitGesture.held(u)) : null;
  if (!f || !R.has(f.g)) return null;
  u.spG = g; R.play(A, f.g, undefined, f.nolo ? NOLO : undefined); return f.g;
};

export function sceneLook(u, a, aware, d2, px, pz, dt) {
  u.gaze = aware && d2 < 49 ? (u.gz0 || (u.gz0 = { x: 0, z: 0 })) : null; // le héros à 7 m (celui qui n'a rien à faire le regarde)
  if (u.gaze) { u.gaze.x = px; u.gaze.z = pz; }
  u.hn = aware && d2 < FOCUS.NEAR * FOCUS.NEAR ? (u.hn >= 0 ? u.hn + dt : 0) : -1; // depuis quand le héros est tout près
  if (u.wk !== TASK && u.wk && !(u.wkT > 0)) u.wk = null; if (u.wkT > 0) u.wkT -= dt;
  if (aware && a && a.arrived && TASK_EYES.test(u.act || '')) u.wk = TASK; else if (u.wk === TASK) u.wk = null;
}

// Du cercle : à la veillée ou au repas, arrivé, ou assis sur son banc (gfx_use : u.seat).
const inRing = (it) => !!(it.a && (it.a.arrived || it.mesh.userData.seat) && /^(social|eat)$/.test(it.a.act));
// Après la boucle des PNJ proches : dans un cercle (veillée, repas, causette), chacun regarde un voisin, change de temps en temps,
// et parfois personne (le feu, ses mains).
export function circleLook(L) {
  const W = L.near, ck = (L.ck = (L.ck || 0) + L.dt);
  for (const it of W) {
    const m = it.mesh, u = m.userData; if (u.beast || !u.look || !inRing(it) || u.wk === TASK) continue;
    const sd = seedOf(u), k = Math.floor((ck + sd * 17) / (4 + sd * 3)), h = Math.imul(k + 7, 2654435761) ^ (u.entityId | 0) * 40503;
    let n = 0, pick = null;
    for (const jt of W) { const o = jt.mesh; if (o === m || o.userData.beast || !inRing(jt) || Math.hypot(o.position.x - m.position.x, o.position.z - m.position.z) > 3.6) continue; n++; if ((h >>> 3) % n === 0) pick = o; }
    u.wk = (h >>> 1) % 4 === 0 ? null : pick; u.wkT = 0.2;
  }
}

function aim(out, m, x, z, th, src) { // cible au point (x, z), regardée à la hauteur th au-dessus des pieds de celui qui regarde
  const d = Math.hypot(x - m.position.x, z - m.position.z);
  out.x = x; out.z = z; out.src = src; out.ahead = false; out.yaw = 0; out.pt = pitchTo(eyeOf(m) - th, d); return out;
}
const onMesh = (out, m, o, src) => aim(out, m, o.position.x, o.position.z, o.position.y - m.position.y + eyeOf(o), src);

export function lookOf(u, m, dt, out) {
  const f = u.fcs, sd = seedOf(u); u.fcT = (u.fcT || 0) + dt;
  if (f) {
    const t0 = f.t; f.t += dt;
    if (f.nodAt >= 0 && t0 < f.nodAt && f.t >= f.nodAt && f.nod) u.nodK = f.nod; // la phrase de l'autre finit : il acquiesce, relève la tête
    if (f.spk) u.spk = f.t < f.spk ? 1 : 0;
    if (f.t >= f.sec || (f.m && !f.m.visible)) { if (f.spk) u.spk = 0; u.fcs = null; }
  }
  const g = u.gaze, hero = g && (u.tkT > 0 || u.faction === 0) ? g : null; // en dialogue avec le héros : rien d'autre
  if (hero) return aim(out, m, hero.x, hero.z, 1.6, 1);
  const F = live(u.fcs) ? u.fcs : null, pk = g && peekAt(u.hn, u.fcT, sd, F && F.pri >= 2);
  if (F && !pk) return F.m ? onMesh(out, m, F.m, 100 + (F.m.userData.entityId | 0)) : aim(out, m, F.x, F.z, F.h, 7);
  if (pk && (F || u.wk)) return aim(out, m, g.x, g.z, 1.6, 1); // occupé, mais le héros vient tout près : un coup d'œil (en pleine conversation, le premier seul)
  if (u.wk === TASK) { out.ahead = true; out.yaw = taskGlance(u.fcT, sd); out.src = out.yaw ? 5 : 4; out.pt = 0; return out; }
  if (u.wk && u.wk.visible) return onMesh(out, m, u.wk, 100 + (u.wk.userData.entityId | 0));
  return g ? aim(out, m, g.x, g.z, 1.6, 1) : null;
}

// Angle du corps vers celui avec qui il parle (debout, à l'arrêt), sinon undefined.
export function faceOf(u, m) {
  const f = u.fcs; if (!live(f) || !f.face || LOW.test(u.act || '') || u.spd > 0.3) return undefined;
  const x = f.m ? f.m.position.x : f.x, z = f.m ? f.m.position.z : f.z;
  return Math.hypot(x - m.position.x, z - m.position.z) > 0.3 ? Math.atan2(x - m.position.x, z - m.position.z) + (f.open || 0) : undefined; // open : corps ouvert de côté, les yeux restent sur l'autre
}

// Tangage lissé de la tête (ressort critique) vers pt ; rend la valeur à ajouter au hochement.
export function pitchStep(u, pt, dt) {
  const x0 = (u.gp || 0) - pt, e = Math.exp(-9 * dt), c2 = (u.gpV || 0) + 9 * x0;
  u.gp = pt + (x0 + c2 * dt) * e; u.gpV = (c2 - 9 * (x0 + c2 * dt)) * e; return u.gp;
}

function meshOf(app, i) { return i >= 0 && i < app.state.npcCount ? app.ctx.entityMeshes.get(getNpc(app.state, i, N).entityId) : null; }

// Approche (celui qui vient fixe celui qu'il va voir ; l'autre le remarque) et rencontre (ils se font face le temps de l'échange).
export function feedFocusFx(app, ev) {
  for (const e of ev) {
    if (e.t !== 'approach' && e.t !== 'meet' && e.t !== 'talk_halt') continue;
    const A = meshOf(app, e.t === 'talk_halt' ? e.a : e.by), B = meshOf(app, e.t === 'talk_halt' ? e.b : e.to); if (!A || !B) continue;
    if (e.t === 'talk_halt') { holdLook(A, { m: B, sec: e.n / 10, pri: 1, face: true }); if (!e.join) holdLook(B, { m: A, sec: e.n / 10, pri: 1, face: true }); continue; } // la halte à deux (npc_halt.js)
    if (e.t === 'approach') { holdLook(A, { m: B, sec: 14, pri: 1 }); holdLook(B, { m: A, sec: 2.5, pri: 0 }); continue; }
    holdLook(A, { m: B, sec: 9, pri: 2, face: true }); holdLook(B, { m: A, sec: 9, pri: 2, face: true });
    const L = app.ctx.npcLife; if (L) L.mt = { by: e.by, to: e.to, A, B };
  }
}
feedFocusFx.TASK = TASK;
