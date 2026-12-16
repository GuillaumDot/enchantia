// www/src/gfx_tote.js — L'objet porté à bras à l'écran (tote.js). Le porteur vient contre l'objet (un pas : u.spot), se tourne vers lui
// et se baisse (genoux pliés pour le lourd, d'un coup de reins pour le léger, de côté pour une anse) ; ses mains vont sur l'objet, qui
// quitte le sol à l'instant où elles le prennent (événement « grab » du clip), puis le suit dans ses bras : devant lui, à bout de
// bras pliés, la face arrière décollée du ventre et des habits (grip : d'après ce que ses bras atteignent), d'une main le long du corps
// ou sur l'épaule (clips_tote.toteGrip). Les mains restent posées sur la charge sans y entrer (anim_touch : u.hold) : le bout des
// doigts sur les flancs d'un objet étroit, les poignets aux arêtes d'un objet large. La charge ne rentre pas dans le décor : devant un
// mur le porteur s'arrête avant, sans se retourner (wall : gfx_contact.wallBack, u.off, u.faceLock). La démarche s'alourdit (clips carry_*, tote.totePace), un coup de reins
// recale la charge de temps en temps. Poser : il vient contre la case, se baisse, l'objet descend, les mains le lâchent (« release »).
// gfx_heft l'appelle avec ses aides { handle, place, spot, st } : pas d'import croisé. Pousser, tirer : gfx_contact.js.
import { getNpc } from './state.js';
import { objById, kgOf } from './movables.js';
import { liftKg } from './heft.js';
import { totes, TOTE_FR } from './tote.js';
import { toteGrip } from './clips_tote.js';
import { libInfo } from './anim_lib.js';
import { playAction } from './anim3d.js';
import { faceToward } from './loco.js';
import { lifeToast } from './life_fx.js';
import { spawnParticles } from './vfx3d.js';
import { boxOf, wallBack, stepContactGfx, feedContactFx } from './gfx_contact.js';
import * as THREE from '../vendor/three.module.min.js';

const N = {}, HP = Math.PI / 2, RISE = 0.4, LAND = 0.3, UP = 1.24, COME = 0.9, PTS = [0, 0, 0, 0, 0, 0];
const _c = new THREE.Vector3(), _f = new THREE.Vector3();
const sm = (x) => x * x * (3 - 2 * x), clamp = (x, a, b) => Math.max(a, Math.min(b, Number.isFinite(x) ? x : 0.5));
const lerpA = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
const DROP = { fight: TOTE_FR.fight, climb: TOTE_FR.climb, leash: TOTE_FR.leash };
const st = (ctx) => ctx.tote || (ctx.tote = { by: new Map(), land: [] }); // by : porteur -> fiche à l'écran ; land : objets lâchés qui se posent
const meshOf = (ctx, s, idx) => (ctx.entityMeshes && ctx.entityMeshes.get(getNpc(s, idx, N).entityId)) || null;
const evAt = (clip, name, d) => { const I = libInfo(clip), e = I && I.ev.find((q) => q[1] === name); return e ? e[0] : d; };

function rot(H, h, x, y, z, yaw, done) { // pose l'objet au point monde, tourné de yaw (gfx_heft.place garde sa rotation de case)
  if (h.a) { h.a.position.set(x, y, z); h.a.rotation.y = yaw; return; }
  const r0 = h.p.rot; h.p.rot = yaw; H.place(h, x, y, z, done); h.p.rot = r0;
}

// Où tenir la charge, dans le repère du buste (m) : cen et lat (son centre : devant, à gauche), by (son bas), hy (la hauteur des mains),
// hl et hd (les mains depuis son centre : de côté, devant), tip (le bout des doigts sur un flanc). D'après le corps mesuré : épaules à
// 0,21 au-dessus du buste et 0,18 de côté, poignet à 0,53 de l'épaule, ventre et habits jusqu'à 0,26 devant.
function grip(E) {
  const z = E.z, sc = E.sc, odd = Math.abs(Math.round(E.rel / HP)) % 2 === 1, dd = odd ? z.w : z.d, ww = odd ? z.d : z.w, g = E.g.hold;
  const SH = 0.21 * sc, SL = 0.18 * sc, R = 0.53 * sc, FEET = -1.2 * sc;
  if (g === 'one') { // une anse : au bout du bras droit, à l'écart de la cuisse
    const lat = SL + 0.04 * sc + ww / 2; let hy = SH - Math.sqrt(Math.max(0.01, R * R - (lat - SL) ** 2 - 0.0036)) * 0.97;
    hy += Math.max(0, FEET + 0.06 - (hy - 0.09 * sc - z.h)); return { dd, ww, cen: 0.06, lat: -lat, by: hy - 0.09 * sc - z.h, hy, hl: 0, hd: 0, tip: 0 };
  }
  if (g === 'shoulder') { const by = SH + 0.07 * sc; return { dd, ww, cen: 0.04, lat: -Math.max(SL, 0.12 * sc + ww / 2), by, hy: by - 0.06, hl: 0, hd: Math.min(0.3, dd * 0.3), tip: 0 }; } // posé sur l'épaule droite, à côté de la tête
  const narrow = ww / 2 <= 0.2 * sc; let near = 0.29 * sc, G = null;
  for (let i = 0; i < 2; i++) { // étroit : les doigts sur les flancs ; large : les poignets aux arêtes de la face tournée vers lui
    const hl = ww / 2 + (narrow ? 0.02 : 0.035), dep = narrow ? near + Math.min(dd * 0.45, 0.15) : near - 0.01, reach = narrow ? R + 0.19 * sc : R;
    const hy = Math.max(-0.3 * sc, SH - Math.sqrt(Math.max(0, reach * reach - (hl - SL) ** 2 - dep * dep)) * 0.96);
    const by = Math.max(Math.min(hy - z.h / 2, 0.42 * sc - z.h), Math.min(FEET + 0.25 * sc, hy - 0.08));
    G = { dd, ww, cen: near + dd / 2, lat: 0, by, hy: clamp(hy, by + 0.06, by + z.h - 0.05), hl, hd: dep - near - dd / 2, tip: narrow ? 0.6 : 0 };
    if (by > FEET + 0.62 * sc) break; near = 0.34 * sc; // bas devant les cuisses : un peu plus loin des genoux
  }
  return G;
}

// Devant un mur, il s'arrête avant que la charge y entre (sauf dans ce qu'il pousse) : compté comme s'il était d'aplomb sur sa case, dès
// qu'il en approche (il freine plus tôt, sans à-coup) ; s'il doit reculer, c'est sans se retourner (u.faceLock : loco.js, anim_flow.js).
const unback = (E) => { const u = E.u; E.back = 0; if (!u) return; if (u.off && u.off.tote) u.off = null; if (E.lock) { u.faceLock = false; E.lock = false; } };
function wall(ctx, E, u, f, x, w, lx, lz) {
  const fd = E.G.dd / 2, hw = E.G.ww / 2, n = getNpc(E.s, E.idx, N), ox = n.gridX * 2 - E.m.position.x, oz = n.gridY * 2 - E.m.position.z;
  if (ox * ox + oz * oz > 1.3) return unback(E); // en chemin vers une autre case
  const T = ctx.touch && ctx.touch.by.get(E.idx), po = T && !T.out ? objById(E.s, T.id) : null;
  for (let i = 0; i < 3; i++) { PTS[i * 2] = x + ox + f.x * fd + lx * hw * (i - 1); PTS[i * 2 + 1] = w + oz + f.z * fd + lz * hw * (i - 1); }
  E.back += (wallBack(E.s, E.idx, PTS, f.x, f.z, 0, po ? [po.x, po.y] : null) - E.back) * 0.3; if (E.back <= 0.01) return unback(E);
  if (!u.off) u.off = Object.assign([0, 0], { tote: 1 }); if (u.off.tote) { u.off[0] = -f.x * E.back; u.off[1] = -f.z * E.back; }
  if (!E.lock && !u.faceLock) { u.faceLock = true; E.lock = true; }
}

// L'objet et les mains, d'après le buste c et le devant f (monde) : à terre (come, lift), qui monte (rise), tenu (hold, go), qui
// descend vers sa case (put).
function fit(ctx, H, E, c, f) {
  const z = E.z, G = E.G, lx = f.z, lz = -f.x, yaw = Math.atan2(f.x, f.z), g = E.g.hold, u = E.u;
  let x = c.x + f.x * G.cen + lx * G.lat, w = c.z + f.z * G.cen + lz * G.lat, y = c.y + G.by - z.y0;
  const k = E.ph === 'lift' || E.ph === 'come' ? 0 : E.ph === 'rise' ? sm(Math.min(1, E.t / RISE)) : E.ph === 'put' ? 1 - sm(Math.min(1, E.t / E.tr)) : 1;
  if (E.ph === 'hold' && u) wall(ctx, E, u, f, x, w, lx, lz);
  let ry = yaw + E.rel;
  if (k < 1) { const a = E.ph === 'put' ? E.b : E.a; x = a[0] + (x - a[0]) * k; y = a[1] + (y - a[1]) * k; w = a[2] + (w - a[2]) * k; ry = lerpA(E.h.r0, ry, k); }
  const bs = !E.bs || Math.abs(x - E.bs[0]) + Math.abs(w - E.bs[1]) > 1.5; if (bs) E.bs = [x, w]; // le lot d'instances refait sa sphère (culling) quand l'objet a bien bougé
  rot(H, E.h, x, y, w, ry, bs); E.last = [x, y, w, ry]; E.fr = ctx.frame | 0;
  const hold = u && u.hold; if (!hold || hold.put !== E.put) return;
  const hy = y + z.y0 + (g === 'shoulder' ? z.h * 0.6 * (1 - k) - 0.06 * k : G.hy - G.by), ax = x + f.x * G.hd, az = w + f.z * G.hd; hold.tip = G.tip;
  if (g === 'two') { hold.l.set(ax + lx * G.hl, hy, az + lz * G.hl); hold.r.set(ax - lx * G.hl, hy, az - lz * G.hl); } else hold.r.set(ax, hy, az);
}

function bind(ctx, H, E, m) { // le porteur à l'écran : sa tenue, ses mains sur la charge
  unback(E); E.m = m; E.u = m ? m.userData : null; E.sc = m ? m.scale.y || 1 : 1; E.G = grip(E); if (!m) return;
  E.put = (c, f) => fit(ctx, H, E, c, f);
  E.hd = { l: E.g.hold === 'two' ? new THREE.Vector3() : null, r: new THREE.Vector3(), w: 1, k: E.ph === 'hold' ? 1 : 0, put: E.put, tip: E.G.tip };
  E.u.hold = E.ph === 'come' ? null : E.hd; if (E.ph !== 'come') E.u.tote = E.g.carry;
  if (E.ph === 'hold') playAction(m, E.g.carry);
}

function start(ctx, s, idx, o, h, H, ph = 'hold') { // fiche d'un objet tenu ; ph : come (il vient contre lui), lift (à terre), rise, hold, go (il vient contre la case), put
  if (h.r0 === undefined) h.r0 = h.a ? h.a.rotation.y : h.p.rot;
  const n = getNpc(s, idx, N), kg = kgOf(s, o), g = toteGrip(o.k, kg, liftKg(s, idx), n.entityId | 0), z = boxOf(h), m = meshOf(ctx, s, idx);
  const yaw = m ? m.rotation.y : 0, rel = g.hold === 'shoulder' ? (z.w > z.d ? HP : 0) : Math.round((h.r0 - yaw) / HP) * HP;
  const old = st(ctx).by.get(idx); if (old) release(ctx, H, old);
  const E = { idx, id: o.id, s, h, z, g, kg, rel, ph, t: 0, tg: 0, tr: 0.6, a: null, b: null, last: null, fr: -9, m: null, u: null, sc: 1, G: null, hd: null, sp: null, back: 0, lock: false, put: null, chk: 0, hv: 4 + (idx % 5), n: 0 };
  st(ctx).by.set(idx, E); bind(ctx, H, E, m); return E;
}

function release(ctx, H, E) { // les mains lâchent : l'objet finit de se poser sur sa case
  const S = st(ctx), u = E.u; if (S.by.get(E.idx) === E) S.by.delete(E.idx);
  unback(E); if (u) { if (u.tote === E.g.carry) u.tote = null; if (u.hold && u.hold.put === E.put) { u.hold.w = 0; u.hold.put = null; } }
  if (E.b) S.land.push({ h: E.h, a: E.last || [E.b[0], E.b[1] + 0.8, E.b[2], E.h.r0], b: E.b, k: 0, kg: E.kg });
  else if (E.h.a) E.h.a.rotation.y = E.h.r0;
}

function approx(ctx, H, E, m) { // sans squelette animé cette image (loin, modèle pas encore chargé) : d'après la place et l'orientation du corps
  const yaw = m.rotation.y; _f.set(Math.sin(yaw), 0, Math.cos(yaw)); _c.copy(m.position); _c.y += UP * (m.scale.y || 1);
  fit(ctx, H, E, _c, _f);
}

// Un pas vers l'objet à prendre, ou vers la case où le poser (T, monde) : à portée de bras, là où la charge tenue tombe d'aplomb.
function come(E, m, T) {
  const dx = m.position.x - T[0], dz = m.position.z - T[2], l = Math.hypot(dx, dz), D = E.g.hold === 'two' ? E.G.cen + 0.29 * E.sc : Math.max(E.G.dd, E.G.ww) / 2 + 0.34 * E.sc;
  if (l <= D + 0.1) { E.sp = null; return; }
  const x = T[0] + (dx / l) * D, z = T[2] + (dz / l) * D; E.sp = E.u.spot = { x, z, hx: x, hz: z }; // hx, hz : input_move y mesure le retard du héros
}
const near = (E) => !E.sp || E.u.spot !== E.sp || Math.hypot(E.m.position.x - E.sp.x, E.m.position.z - E.sp.z) < 0.14; // arrivé, ou reparti (loco.js a rendu u.spot)

function raise(E, m) { // contre l'objet : il se baisse, les mains vont dessus ; « grab » : il le soulève
  E.ph = 'lift'; E.t = 0; E.tg = evAt(E.g.lift, 'grab', 0.5) + 0.25; E.hd.w = 1; E.hd.k = 0; E.u.hold = E.hd; E.u.tote = E.g.carry;
  faceToward(m, E.a[0], E.a[2]); playAction(m, E.g.carry); playAction(m, E.g.lift);
  E.u.onTouch = (n) => { if (n === 'grab' && E.ph === 'lift') { E.ph = 'rise'; E.t = 0; } };
}
function lower(ctx, H, E, m) { // contre la case : il se baisse, l'objet descend ; « release » : les mains le lâchent
  E.ph = 'put'; E.t = 0; E.tr = evAt(E.g.put, 'release', 0.5); E.u.tote = null;
  faceToward(m, E.b[0], E.b[2]); playAction(m, 'idle'); playAction(m, E.g.put);
  E.u.onTouch = (n) => { if (n === 'release' && E.ph === 'put') release(ctx, H, E); };
}

function lifted(app, H, e) {
  const s = app.state, ctx = app.ctx, o = objById(s, e.id), h = o && H.handle(ctx, o); if (!h) return;
  const S = H.st(ctx), at = S.tw.some((t) => t.h === h) ? boxOf.pos(ctx, H, o, h) : null; S.tw = S.tw.filter((t) => t.h !== h); // pas de glissement vers ses pieds : il le prend là où on le voit
  const m = meshOf(ctx, s, e.idx), E = start(ctx, s, e.idx, o, h, H, m && m.visible ? 'come' : 'hold'); if (E.ph !== 'come') return;
  E.a = at || H.spot(ctx, o, h, e.fx, e.fy); rot(H, h, E.a[0], E.a[1], E.a[2], h.r0, true); E.last = [...E.a, h.r0]; come(E, m, E.a);
}

function putting(app, H, e) {
  const s = app.state, ctx = app.ctx, S = st(ctx), E = S.by.get(e.idx); if (!E || E.id !== e.id) return;
  const o = objById(s, e.id), Hs = H.st(ctx); Hs.tw = Hs.tw.filter((t) => t.h !== E.h);
  E.b = o ? H.spot(ctx, o, E.h, e.x, e.y) : null; const m = E.m;
  if (e.idx === s.playerIdx && DROP[e.why]) lifeToast(app, DROP[e.why]);
  if (!m || !m.visible || !E.b || !E.last || E.ph !== 'hold' || e.why === 'dead' || e.why === 'fight') { E.last = E.last || null; release(ctx, H, E); return; } // il tombe des mains
  E.ph = 'go'; E.t = 0; unback(E); come(E, m, E.b);
}

function keep(E, m, dt) { // la tenue reste (une routine, un salut l'ont remplacée) ; de temps en temps, un coup de reins la recale
  const u = m.userData, F = u.rig && u.rig.flow;
  if ((E.chk -= dt) <= 0) { E.chk = 0.25; if (F && !F.dead && !(F.act && !F.act.out) && (!F.stance || F.stance.D.name !== E.g.carry)) playAction(m, E.g.carry); }
  if (E.g.heave && (E.hv -= dt) <= 0) { E.hv = 5 + ((E.idx + ++E.n * 3) % 5); if ((u.spd || 0) > 0.35 && !(F && F.act && !F.act.out)) playAction(m, E.g.heave); }
}

function carry(ctx, s, dt, H, S, list) { // ceux qui portent, ceux qui posent, ce qui finit de se poser
  const seen = new Set();
  for (const [idx, r] of list) {
    let E = S.by.get(idx);
    if (!E || E.id !== r[0] || E.ph === 'put' || E.ph === 'go') { const o = objById(s, r[0]), h = o && H.handle(ctx, o); if (!h) continue; E = start(ctx, s, idx, o, h, H); } // partie reprise, bourg revenu
    seen.add(idx); E.t += dt;
    const m = meshOf(ctx, s, idx), on = !!m && m.visible; if (m !== E.m) bind(ctx, H, E, m);
    if (E.ph === 'come') { if (!on) { E.ph = 'hold'; bind(ctx, H, E, m); } else if (near(E) || E.t > COME) raise(E, m); }
    else if (E.ph === 'lift' && E.t > E.tg) { E.ph = 'rise'; E.t = 0; }
    else if (E.ph === 'rise' && E.t >= RISE) E.ph = 'hold';
    if (on) { if ((ctx.frame | 0) - E.fr > 2) approx(ctx, H, E, m); if (E.ph === 'hold') keep(E, m, dt); }
  }
  for (const [idx, E] of [...S.by]) {
    if (seen.has(idx)) continue;
    E.t += dt; const m = E.m;
    if ((E.ph !== 'put' && E.ph !== 'go') || !m || !m.visible || (E.ph === 'put' && E.t > E.tr + 0.3)) { release(ctx, H, E); continue; } // plus tenu, sans obj_put vu : rendu à gfx_heft
    if (E.ph === 'go' && (near(E) || E.t > COME)) lower(ctx, H, E, m);
    if ((ctx.frame | 0) - E.fr > 2) approx(ctx, H, E, m);
  }
  for (let i = S.land.length - 1; i >= 0; i--) {
    const L = S.land[i]; L.k = Math.min(1, L.k + dt / LAND); const k = sm(L.k), a = L.a, b = L.b;
    rot(H, L.h, a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, lerpA(a[3], L.h.r0, k), L.k >= 1);
    if (L.k >= 1) { S.land.splice(i, 1); if (L.kg > 12 && ctx.vfx) spawnParticles(ctx.vfx, 'dust', b[0], b[1] + 0.1, b[2], 5, 0.6, 0.5); }
  }
}

let CUR = null; // de combien la charge dépasse devant son porteur (gfx_contact : c'est elle qui touche ce qu'il pousse) ; 0 : bras libres
const front = (idx) => { const E = CUR.by.get(idx); return !E ? 0 : E.g.hold === 'two' && E.ph === 'hold' ? E.G.cen + E.G.dd / 2 : 0.3; };

// Par image, en fin de gfx_heft.stepHeftGfx. H : aides de gfx_heft. Retourne le nombre d'objets tenus ou qui se posent.
export function stepToteGfx(ctx, s, p, dt, H) {
  const S = (CUR = st(ctx)), list = totes(s);
  if (list.length || S.by.size || S.land.length) carry(ctx, s, dt, H, S, list);
  stepContactGfx(ctx, s, p, dt, H, front); // pousser, tirer : le corps au contact, les mains sur la face
  return S.by.size + S.land.length;
}

// Événements du cœur, en fin de gfx_heft.feedHeftFx : obj_lift (il le prend), obj_put (il le pose ou le lâche), obj_move (gfx_contact).
export function feedToteFx(app, ev, H) {
  let k = 0;
  for (const e of ev) { if (e.t === 'obj_lift') { k++; lifted(app, H, e); } else if (e.t === 'obj_put') { k++; putting(app, H, e); } }
  return k + feedContactFx(app, ev, H);
}
