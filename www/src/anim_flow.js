// www/src/anim_flow.js — Corps humain riggé : qui joue quoi, avec quel poids, à quel instant. Trois étages par morceau du corps
// (bas, buste, bras gauche, bras droit ; anim_lib.js) : l'allure (repos, marche, course, accroupi, reptation, mélangés selon la
// vitesse réelle et calés sur une seule phase de pas), la tenue (assis, couché, en garde, au travail : elle dure) et le geste (un
// coup, un salut, ramasser : il passe). Chaque étage recouvre celui du dessous à proportion de son poids, les poids suivent une
// courbe amortie, et un geste commence à s'effacer avant sa dernière pose : rien ne saute, rien ne se fige. Changer de posture joue
// le geste de passage voulu (anim_graph.js), la tenue change dessous pendant qu'il la couvre. L'AnimationMixer ne sert qu'à mélanger
// les poses : horloges et poids sont tenus ici (actions en pause, temps posé à la main), d'où la lecture à l'envers et les reprises.
import * as THREE from '../vendor/three.module.min.js';
import { ANIM_HOOKS } from './anim_blend.js';
import { PARTS, libInfo, libPart, splitParts, restOf } from './anim_lib.js';
import { LOOPS, HOLDS, KEEP_WALK, CLEAR, poseOf, transition, fadeOf, resolve } from './anim_graph.js';
import { strideK } from './loco.js';
import { foleyEv } from './clip_foley.js';
import { warpK, lockLeft } from './fight_read.js';

const SIT = /^(chair|sit)$/, REACT = /^(flinch|hit_|stagger|parry|block|dodge|disarm|startle|get_up|wake)/;
const NONE = {}, POSTURE = ['stand', 'crouch', 'prone'], sm = (x) => x * x * (3 - 2 * x), s01 = (a, b, x) => sm(Math.max(0, Math.min(1, (x - a) / (b - a))));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// Allures : [clip du bas, clip du haut, 1 = calé sur la phase de pas, foulée en m par cycle]
const NODES = { idle: ['idle', 'stand', 0, 0], shuf: ['shuffle', 'stand', 1, 0], walk: ['walk', 'walk', 1, 1.5], limp: ['limp_injured', 'swing', 1, 1.2], run: ['run', 'run', 1, 2.9],
  crouch: ['crouch', 'crouch', 0, 0], cwalk: ['crouch_walk', 'crouch_walk', 1, 1.15], prone: ['prone', 'prone', 0, 0], crawl: ['crawl', 'crawl', 1, 0.95], fight: ['fight_idle', 'fight_idle', 0, 0] };
const KEYS = Object.keys(NODES);

export function createFlow(root, clips, ph0 = 0) {
  const F = { rest: restOf(root), clips, defs: new Map(), ents: [], stance: null, act: null, frame: 0, ph0, dead: false, onEvent: null, strideK: 1, fu: null, lo: 'idle', busy: 0,
    A: { lo: 0, to: 0, al: 0, ar: 0 }, S: { lo: 0, to: 0, al: 0, ar: 0 }, lc: { ph: 0, it: ph0 * 3, p: [1, 0, 0], post: 0, m: 0, run: 0, limp: 0, shuf: 0, fight: 0, yaw: NaN, half: 0, frz: null, w: {} } };
  for (const k of KEYS) F.lc.w[k] = 0;
  F.has = (n) => !!def(F, n);
  return F;
}

function def(F, name) { // fiche d'un clip : durée, boucle, morceaux, fondus, étage, posture
  let D = F.defs.get(name); if (D !== undefined) return D;
  const I = libInfo(name), g = I ? null : THREE.AnimationClip.findByName(F.clips, name);
  if (I) D = { name, d: I.d, loop: I.loop, hold: I.hold, mask: I.parts, ev: foleyEv(I.ev, name, I.src && I.src.mir), src: I.src, clip: {}, lib: true };
  else if (g) { const P = splitParts(g); D = { name, d: g.duration, loop: LOOPS.test(name), hold: HOLDS.test(name), mask: P, ev: foleyEv([], name), src: NONE, clip: P, lib: false }; }
  else D = null;
  if (D) { const f = fadeOf(name, D.src), h = D.ev.find((v) => v[1] === 'hit'); D.in = f[0]; D.out = f[1]; D.rate = D.src.rate || 1; D.tier = (D.loop || D.hold) && !D.src.tr ? 1 : 2; D.pose = poseOf(name); D.hit = h ? h[0] : -1; D.free = !!I && D.tier === 2 && D.hit < 0 && !D.src.tr && !D.src.next && !REACT.test(name) && libInfo.legs(name) < 0.42; } // free : un geste du haut du corps (saluer, héler, dégainer) ; en marche, les jambes continuent de marcher
  F.defs.set(name, D); return D;
}
function part(F, D, p) { return D.mask[p] ? D.clip[p] || (D.clip[p] = libPart(D.name, p, F.rest)) : null; }

function leave(e, T) { if (!e.out) { e.out = true; e.w0 = e.w; e.ft = 0; e.T = Math.max(0.01, T); } }
// Coupe le geste en cours (feinte : le coup s'arrête au milieu de l'armé, fight_more.js) ; l'inertialisation rattrape la coupure.
flowPlay.cut = (F, T = 0.2) => { const A = F && F.act; if (!A || A.out) return false; A.then = null; A.rate = 0; leave(A, T); return true; }; // figé là où il s'arrête, le fondu le ramène en garde
function enter(F, D, tier, dirn, rate, T) { // nouvelle entrée : les autres du même étage lui cèdent la place sur la même durée
  if (F.inert && T < 0.12) { F.pop = Math.max(F.pop || 0, 0.12 + T * 1.6); T = 0.02; } // coup, esquive, chute : le geste part tout de suite, l'écart de pose s'efface en douceur (anim_inert.js)
  const e = { D, tier, t: dirn < 0 ? D.d : D.loop ? F.ph0 * D.d : 0, dirn, rate: D.loop ? rate * (0.9 + F.ph0 * 0.2) : rate, w: 0, w0: 0, ft: 0, T: Math.max(0.01, T), out: false, then: null, lock: false };
  for (const o of F.ents) if (o.tier === tier) { leave(o, T); if (o.then) { if (o.then.post || o.then.stance === null) finish(F, o); else o.then = null; } } // un passage interrompu : on garde ce qui doit l'être (posture, tenue quittée)
  F.ents.push(e); if (tier === 1) F.stance = e; else F.act = e;
  return e;
}
const wOf = (e, p, m) => (p === 'lo' && e.D.free ? e.w * (1 - m) : e.w); // m : part de marche
const on = (e, p) => e.D.mask[p] && !(e.nolo && p === 'lo'); // un geste pris assis ou à genoux laisse les jambes à la tenue
function finish(F, e) { // ce qu'un geste de passage laisse derrière lui : la nouvelle tenue (ou plus de tenue), la nouvelle posture
  const th = e.then; e.then = null; if (!th) return;
  if (th.post) { const lc = F.lc; for (let i = 0; i < 3; i++) lc.p[i] = lc.post === i ? 1 : 0; lc.frz = null; F.pop = Math.max(F.pop || 0, 0.15); return; }
  const cur = F.stance; if (cur) leave(cur, 0.2); F.stance = null;
  if (th.stance) enter(F, th.stance, 1, 1, th.stance.rate, 0.2).life = th.life || 0;
}
const settling = (F) => !!F.act && !F.act.out && !!F.act.D.src.tr && F.act.dirn > 0; // il est en train de s'asseoir, de se coucher
const stanceOf = (F) => (F.stance && !F.stance.out ? F.stance : null);

function stand(F, walking) { // « idle » ou « walk » : on quitte la tenue en cours (en se relevant s'il le faut)
  const cur = stanceOf(F), pend = F.act && !F.act.out && F.act.then;
  if (pend && pend.stance === null) return F.act;
  if (F.u && F.u.seat && settling(F)) { const a = F.act; a.dirn = -1; a.re = null; a.then = { stance: null }; a.lock = true; return a; } // assis à moitié : il se redresse par le même geste
  if (pend && pend.stance) { F.act.then = { stance: null }; return F.act; }
  if (walking && F.act && !F.act.out && !F.act.then && !F.act.lock && !F.act.D.free && on(F.act, 'lo')) leave(F.act, 0.22); // il repart : le geste en cours lui rend ses jambes
  if (!cur || (walking && !cur.D.mask.lo && KEEP_WALK.test(cur.D.name.split('@')[0]))) return cur;
  const tr = transition(cur.D.pose, POSTURE[F.lc.post], F.has, F.u);
  if (tr) { const T = def(F, tr[0]), a = enter(F, T, 2, tr[1], tr[2] * (walking ? 1.25 : 1), T.in); a.then = { stance: null }; a.lock = true; return a; }
  leave(cur, cur.D.out); F.stance = null; return null;
}

// Joue « name » (nom du jeu ou d'un clip). dir : angle d'où vient le coup ; opt.rate : vitesse ; opt.for : durée d'une tenue (s),
// après quoi le corps se relève de lui-même. Retourne l'entrée lancée, ou null.
export function flowPlay(F, u, name, dir, opt) {
  if (F.dead && name !== 'idle' && name !== 'wake' && name !== 'get_up') return null; // mort : seul un allié le relève
  const cur = stanceOf(F), pose = cur && cur.D.mask.lo ? cur.D.pose : POSTURE[F.lc.post]; F.u = u;
  const n = name === 'still' ? name : resolve(name, dir, u, F.has, pose); if (!n) return null;
  if (n === 'still') { if (cur) cur.rate = 0; F.dead = true; return cur; } // mort là où il gisait : plus un souffle
  if (n === 'idle' || n === 'walk') { if (F.dead) { F.dead = false; return flowPlay(F, u, F.has('get_up') ? 'get_up' : 'wake'); } return stand(F, n === 'walk'); }
  const S0 = u.seat || u.offU === 2 ? !u.fight && name !== u.act && SIT.test(poseOf(u.act)) : false, held = S0 && SIT.test(pose); // tenu sur son siège : un geste n'y prend que le haut du corps
  const D = def(F, n), life = (opt && opt.for) || 0, rk = flowPlay.rate ? flowPlay.rate(u, n, D) : 1; // vitesse selon la maîtrise (anim_sim.js)
  if (D.tier === 2) {
    if (S0 && settling(F) && D.pose === 'stand' && D.hit < 0 && !REACT.test(n)) { F.act.re = [name, dir, opt]; return F.act; } // il finit de s'asseoir, puis fait son geste
    if (!held && pose !== 'stand' && pose !== 'crouch' && poseOf.rise.test(n) && !F.dead) { const a = stand(F, false); if (a && a.then) { a.re = [name, dir, opt]; return a; } } // assis, à genoux : il se relève, puis frappe
    const A = F.act; if (D.hit > 0 && A && !A.out && lockLeft(A.W, A.t, A.D.d, A.rate, A.D.out * 0.85) > 0) { A.re = [name, dir, opt, /^attack(_|$)/.test(name) ? n : null]; return A; } // le coup choisi (dégâts, son) est celui qui sera rejoué ; la fin d'un coup lourd ne se coupe pas : le suivant attend (fight_read.js)
    const e = enter(F, D, 2, 1, ((opt && opt.rate) || D.rate) * rk, D.in);
    if (D.hit > 0 && flowPlay.warp) e.W = flowPlay.warp(u, n, D); // anticipation | frappe | récupération (strike_fx.js)
    if (CLEAR.test(n) && cur) e.then = { stance: null };
    else if (D.src.next) { e.then = { stance: def(F, D.src.next), life }; e.lock = !!D.mask.lo; } // geste qui débouche sur une tenue (jeté à terre, ligne lancée)
    else e.nolo = (pose !== 'stand' && D.pose === 'stand' && !D.src.tr) || !!(opt && opt.nolo); // opt.nolo : les jambes à l'allure (titubation à vrais pas, stagger_fx.js)
    F.dead = false; return e;
  }
  if (cur && cur.D === D) { if (life) cur.life = life; return cur; }
  if (F.act && !F.act.out && F.act.then && F.act.then.stance === D) return F.act;
  if (held && D.pose === 'stand' && !F.dead) { const e = enter(F, D, 2, 1, D.rate, D.in); e.nolo = true; return e; } // croiser les bras, parler, réfléchir, assis : un tour de la boucle, puis la tenue reprend
  F.dead = HOLDS.test(n);
  const from = cur ? cur.D.pose : POSTURE[F.lc.post], tr = F.dead ? null : transition(from, D.pose, F.has, u);
  if (tr) { const T = def(F, tr[0]), a = enter(F, T, 2, tr[1], tr[2], T.in); a.then = { stance: D, life }; return a; }
  if (!F.dead && from !== 'stand' && D.pose !== from && transition(from, 'stand', F.has)) { const a = stand(F, false); if (a && a.then) { a.re = [name, dir, opt]; return a; } } // pas de passage direct (à genoux -> attablé) : on se relève, puis on y va
  for (const o of F.ents) if (o.tier === 2 && o.then && !o.then.post) { o.then = null; leave(o, 0.12); }
  const e = enter(F, D, 1, 1, D.rate, D.in); e.life = life; return e;
}

// Découvert déjà assis ou couché : la tenue tout de suite, sans le geste de passage (sit_fx.js).
flowPlay.settle = (F) => { const a = F.act; if (a && a.then) { finish(F, a); F.ents.splice(F.ents.indexOf(a), 1); F.act = null; } const c = F.stance; if (c) { c.w = c.w0 = 1; c.ft = c.T; } };

function locoStep(F, u, dt, mesh) { // poids des allures selon la posture et la vitesse, phase de pas commune
  const lc = F.lc, W = lc.w, spd = u.spd || 0, post = Math.min(2, u.post | 0);
  if (post !== lc.post) {
    const tr = !F.dead && !(stanceOf(F) && F.stance.D.mask.lo) && transition(POSTURE[lc.post], POSTURE[post], F.has, u);
    lc.post = post;
    if (tr) { const T = def(F, tr[0]), a = enter(F, T, 2, tr[1], tr[2], T.in); a.then = { post: 1 }; lc.frz = a; } // la posture change sous le geste de passage
  }
  if (lc.frz && (lc.frz.out || !F.ents.includes(lc.frz))) lc.frz = null;
  if (!lc.frz) for (let i = 0; i < 3; i++) lc.p[i] += ((lc.post === i ? 1 : 0) - lc.p[i]) * Math.min(1, dt * 6);
  const mT = post === 0 ? s01(0.12, 0.85, spd) : post === 1 ? s01(0.08, 0.5, spd) : s01(0.05, 0.35, spd);
  lc.m += (mT - lc.m) * Math.min(1, dt * 10); lc.run += (s01(2.5, 3.7, spd) - lc.run) * Math.min(1, dt * 6);
  lc.limp += ((u.hurt || (u.injury | 0) & 12 ? 1 : 0) - lc.limp) * Math.min(1, dt * 4);
  const yr = Number.isFinite(lc.yaw) && dt > 0 ? Math.abs(wrap(mesh.rotation.y - lc.yaw)) / dt : 0; lc.yaw = mesh.rotation.y;
  lc.shuf += ((spd < 0.3 ? s01(0.8, 3, yr) : 0) - lc.shuf) * Math.min(1, dt * 8); // pivot sur place : petits pas, pas de glissade
  lc.fight += ((u.fight ? 1 : u.armed || 0) - lc.fight) * Math.min(1, dt * 5); // en combat : la garde remplace le repos ; lame tirée hors combat (gfx_carry u.armed) : à demi en garde
  const m = lc.m, r = lc.run * (1 - lc.limp), sh = lc.shuf * 0.55, st = lc.p[0];
  W.idle = st * (1 - m) * (1 - sh) * (1 - lc.fight); W.fight = st * (1 - m) * (1 - sh) * lc.fight; W.shuf = st * (1 - m) * sh; W.walk = st * m * (1 - r) * (1 - lc.limp); W.limp = st * m * lc.limp; W.run = st * m * r;
  W.crouch = lc.p[1] * (1 - m); W.cwalk = lc.p[1] * m; W.prone = lc.p[2] * (1 - m); W.crawl = lc.p[2] * m;
  const sk = strideK.pace(spd), rk = strideK.run(spd), mov = W.walk + W.limp + W.run + W.cwalk + W.crawl;
  const stride = (mov > 0.01 ? (W.walk * 1.5 * sk + W.limp * 1.2 + W.run * 2.9 * rk + W.cwalk * 1.15 + W.crawl * 0.95) / mov : 1.5) * F.rest.k * ((u.look && u.look.height) || 1) * (u.gait ? 2 - u.gait.tempo : 1) * (u.strideMul || 1) * (u.slMul || 1); // chacun sa foulée (gait.js) ; chargé, plus courte (gait_feed.js) ; dans la pente aussi (gait_env.js)
  F.strideK = sk + (rk - sk) * r; lc.cyc = stride / Math.max(0.3, spd);
  const bk = u.mv && (u.faceLock || u.stg || u.mv.bk) && u.mv.vx * Math.sin(mesh.rotation.y) + u.mv.vz * Math.cos(mesh.rotation.y) < -0.1 ? -1 : 1; // il recule face à ce qu'il tire (gfx_contact.js) : le pas se déroule à l'envers
  lc.ph = (lc.ph + (bk * spd / stride + lc.shuf * (1 - m) * 1.5) * dt + 1) % 1; lc.it += dt * (0.88 + F.ph0 * 0.24); // chacun son tempo au repos
  const half = lc.ph < 0.5 ? 0 : 1;
  if (half !== lc.half) { lc.half = half; if (m > 0.4 && lc.p[2] < 0.5 && u.lodNear && ANIM_HOOKS.footstep) ANIM_HOOKS.footstep(mesh); }
}

function use(L, clip, w, t, frame) { // demande d'un morceau de clip pour cette image (les demandes du même clip s'additionnent)
  let r = L.rec.get(clip);
  if (!r) { r = { a: L.mixer.clipAction(clip), w: 0, t: 0, f: -1, on: false }; L.rec.set(clip, r); L.recs.push(r); }
  if (r.f !== frame) { r.f = frame; r.w = 0; }
  r.w += w; r.t = t;
}

function guard(F, L, p, name, w, fr) { const D = (name && def(F, name)) || def(F, 'fight_idle'), c = D && part(F, D, p); if (c) use(L, c, w, F.lc.it % D.d, fr); }

// Une image : fait avancer allures, tenues et gestes, puis pose poids et temps sur les actions du mixer du LOD affiché (L).
export function flowStep(F, L, u, dt, mesh) {
  const fr = ++F.frame, lc = F.lc, A = F.A, S = F.S;
  locoStep(F, u, dt, mesh);
  for (const p of PARTS) A[p] = S[p] = 0;
  const hk = F.hs > 0 ? ((F.hs -= dt), F.hsK || 0.05) : 1, de = dt * hk; // hit-stop : le corps presque figé au contact (fight_fx.js)
  for (let i = F.ents.length - 1; i >= 0; i--) {
    const e = F.ents[i], D = e.D, t0 = e.t; e.ft += de;
    if (e.out) { e.w = e.w0 * (1 - sm(Math.min(1, e.ft / e.T))); if (e.ft >= e.T) { F.ents.splice(i, 1); if (F.act === e) F.act = null; if (F.stance === e) F.stance = null; continue; } }
    else { e.w = e.w0 + (1 - e.w0) * sm(Math.min(1, e.ft / e.T)); if (e.then && e.ft >= e.T) finish(F, e); }
    e.t += de * e.rate * e.dirn * warpK(e.t, e.W); e.t = D.loop ? ((e.t % D.d) + D.d) % D.d : Math.max(0, Math.min(D.d, e.t));
    if (D.ev.length && F.onEvent && e.dirn > 0) for (const ev of D.ev) if (t0 < ev[0] && e.t >= ev[0]) F.onEvent(ev[1], e, mesh);
    if (e.tier === 2 && !e.out && (e.dirn > 0 ? D.d - e.t : e.t) / (e.rate * warpK(e.t, e.W)) <= D.out * 0.85) { if (e.then) finish(F, e); leave(e, D.out); if (e.re) { F.pend = e.re; e.re = null; } } // s'efface avant sa dernière pose ; un passage plus court que son fondu d'entrée laisse quand même sa tenue (ou son absence)
    if (e.life > 0 && !e.out && (e.life -= de) <= 0) stand(F, false); // tenue à durée comptée : on se relève
    for (const p of PARTS) if (on(e, p)) (e.tier === 2 ? A : S)[p] += wOf(e, p, lc.m);
  }
  if (F.pend) { const r = F.pend; F.pend = null; if (r[3] && !F.dead) (F.u || u).strike = r[3]; flowPlay(F, F.u || u, r[0], r[1], r[2]); } // debout : le geste attendu part (relevé puis frappe, détour par la pose debout)
  for (const e of F.ents) for (const p of PARTS) {
    const c = on(e, p) && part(F, e.D, p), w = c ? wOf(e, p, lc.m) : 0; if (!(w > 0)) continue;
    use(L, c, e.tier === 2 ? w / Math.max(1, A[p]) : (w / Math.max(1, S[p])) * (1 - Math.min(1, A[p])), e.t, fr);
  }
  const g = u.guard && def(F, u.guard) ? u.guard : null; // la garde de son arme, tournée vers ce qui menace (fight_fx.js) : on passe de l'une à l'autre en fondu
  if (g !== lc.g1) { lc.g0 = lc.g1; lc.g1 = g; lc.gf = 0; } lc.gf = Math.min(1, (lc.gf || 0) + dt / (u.guardT || 0.2));
  for (const p of PARTS) {
    const base = (1 - Math.min(1, S[p])) * (1 - Math.min(1, A[p])); if (base < 1e-3) continue;
    for (const k of KEYS) {
      const w = lc.w[k]; if (w < 1e-3) continue;
      const N = NODES[k];
      if (k === 'fight') { const f = sm(lc.gf); guard(F, L, p, lc.g1, w * base * f, fr); if (f < 1) guard(F, L, p, lc.g0, w * base * (1 - f), fr); continue; }
      const D = def(F, p === 'lo' ? N[0] : N[1]), c = D && part(F, D, p);
      if (c) use(L, c, w * base, N[2] ? ((lc.ph - (k === 'walk' && p !== 'lo' ? 0.05 : 0) + 1) % 1) * D.d : lc.it % D.d, fr);
    }
  }
  for (const r of L.recs) {
    if (r.f === fr && r.w > 1e-3) { if (!r.on) { r.a.play(); r.on = true; } r.a.paused = true; r.a.weight = r.w; r.a.time = r.t; }
    else if (r.on) { r.a.stop(); r.on = false; }
  }
  // ce que lisent les retouches (human_pose.js), la cape et la marche automatique (anim3d.js)
  const st = stanceOf(F), a = F.act && !F.act.out ? F.act : null, moving = lc.m > 0.5, low = a && on(a, 'lo') && !(moving && a.D.free) ? a : st && st.D.mask.lo ? st : null;
  F.fu = low ? low.D.name : lc.post ? POSTURE[lc.post] : moving ? 'walk' : null; F.lo = moving && !lc.post ? 'walk_cycle' : 'idle';
  F.busy = a ? (a.dirn > 0 ? a.D.d - a.t : a.t) / (a.rate * warpK(a.t, a.W)) + ((a.then && a.then.life) || 0) : st && st.life > 0 ? st.life : 0; u.lock = !!(a && a.lock);
}

export function flowDrop(L) { for (const r of L.recs) if (r.on) { r.a.stop(); r.on = false; } } // LOD quitté : plus rien ne tourne dessus
