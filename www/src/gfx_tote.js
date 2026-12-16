// www/src/gfx_tote.js — L'objet porté à bras à l'écran (tote.js). Le porteur se tourne vers l'objet et se baisse (genoux pliés pour le
// lourd, d'un coup de reins pour le léger, de côté pour une anse) ; ses mains vont sur les flancs de l'objet, qui quitte le sol à
// l'instant où elles le prennent (événement « grab » du clip), puis le suit dans ses bras : devant lui, serré contre lui, renversé
// quand c'est à la limite de ses forces, d'une main le long du corps ou sur l'épaule (clips_tote.toteGrip). À chaque image les
// mains restent sur la charge (anim_touch : u.hold, cinématique inverse) et la charge suit le buste ; la démarche s'alourdit
// (clips carry_*, tote.totePace), un coup de reins la recale de temps en temps. Poser : il se baisse, l'objet descend vers sa case,
// les mains le lâchent (« release »), il s'y pose. gfx_heft l'appelle avec ses aides { handle, place, spot, st } : pas d'import croisé.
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
import * as THREE from '../vendor/three.module.min.js';

const N = {}, HP = Math.PI / 2, RISE = 0.4, LAND = 0.3, UP = 1.32;
const _b = new THREE.Box3(), _q = new THREE.Box3(), _v = new THREE.Vector3(), _c = new THREE.Vector3(), _f = new THREE.Vector3(), _r = new THREE.Vector3();
const sm = (x) => x * x * (3 - 2 * x), clamp = (x, a, b) => Math.max(a, Math.min(b, Number.isFinite(x) ? x : 0.5));
const lerpA = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
const DROP = { fight: TOTE_FR.fight, climb: TOTE_FR.climb, leash: TOTE_FR.leash };
const st = (ctx) => ctx.tote || (ctx.tote = { by: new Map(), land: [] }); // by : porteur -> fiche à l'écran ; land : objets lâchés qui se posent
const meshOf = (ctx, s, idx) => (ctx.entityMeshes && ctx.entityMeshes.get(getNpc(s, idx, N).entityId)) || null;
const evAt = (clip, name, d) => { const I = libInfo(clip), e = I && I.ev.find((q) => q[1] === name); return e ? e[0] : d; };

function sizeOf(h) { // boîte de l'objet dans son propre repère (m) : largeur, hauteur, profondeur, bas
  if (h.tz) return h.tz;
  _b.makeEmpty();
  if (h.a) { const r = h.a.rotation.y; h.a.rotation.y = 0; h.a.updateMatrixWorld(true); _b.setFromObject(h.a); h.a.rotation.y = r; h.a.updateMatrixWorld(true); if (!_b.isEmpty()) _b.translate(_v.copy(h.a.position).negate()); }
  else {
    for (const q of h.parts) { const g = q.im.geometry; if (!g.boundingBox) g.computeBoundingBox(); _b.union(_q.copy(g.boundingBox).applyMatrix4(q.w)); }
    if (!_b.isEmpty()) { _v.set(h.p.sx || 1, h.p.sy ?? 1, h.p.sz || 1); _b.min.multiply(_v); _b.max.multiply(_v); }
  }
  const e = _b.isEmpty();
  return (h.tz = { w: e ? 0.5 : clamp(_b.max.x - _b.min.x, 0.15, 2.5), h: e ? 0.5 : clamp(_b.max.y - _b.min.y, 0.1, 2.5), d: e ? 0.5 : clamp(_b.max.z - _b.min.z, 0.15, 2.5), y0: e ? 0 : clamp(_b.min.y, -1, 1) });
}

function rot(H, h, x, y, z, yaw, done) { // pose l'objet au point monde, tourné de yaw (gfx_heft.place garde sa rotation de case)
  if (h.a) { h.a.position.set(x, y, z); h.a.rotation.y = yaw; return; }
  const r0 = h.p.rot; h.p.rot = yaw; H.place(h, x, y, z, done); h.p.rot = r0;
}

// L'objet et les mains, d'après le buste c, le devant f et la main droite hr (monde) : à terre (lift), qui monte (rise), tenu (hold),
// qui descend vers sa case (put).
function fit(ctx, H, E, c, f, hr) {
  const z = E.z, sc = E.sc, lx = f.z, lz = -f.x, yaw = Math.atan2(f.x, f.z), g = E.g.hold, odd = Math.abs(Math.round(E.rel / HP)) % 2 === 1;
  const dd = odd ? z.w : z.d, ww = odd ? z.d : z.w;
  let x, y, w;
  if (g === 'one') { x = hr.x; w = hr.z; y = hr.y - z.h * 0.92 - z.y0; }
  else if (g === 'shoulder') { x = c.x - lx * 0.17 * sc + f.x * 0.04; w = c.z - lz * 0.17 * sc + f.z * 0.04; y = c.y + 0.1 * sc - z.y0; }
  else { const fw = clamp(dd / 2 + 0.17, 0.26, 0.62) * sc; x = c.x + f.x * fw; w = c.z + f.z * fw; y = c.y - (E.g.carry === 'carry_strain' ? 0.24 : 0.32) * sc - z.h / 2 - z.y0; }
  const k = E.ph === 'lift' ? 0 : E.ph === 'rise' ? sm(Math.min(1, E.t / RISE)) : E.ph === 'put' ? 1 - sm(Math.min(1, E.t / E.tr)) : 1;
  let ry = yaw + E.rel;
  if (k < 1) { const a = E.ph === 'put' ? E.b : E.a; x = a[0] + (x - a[0]) * k; y = a[1] + (y - a[1]) * k; w = a[2] + (w - a[2]) * k; ry = lerpA(E.h.r0, ry, k); }
  const bs = !E.bs || Math.abs(x - E.bs[0]) + Math.abs(w - E.bs[1]) > 1.5; if (bs) E.bs = [x, w]; // le lot d'instances refait sa sphère (culling) quand l'objet a bien bougé
  rot(H, E.h, x, y, w, ry, bs); E.last = [x, y, w, ry]; E.fr = ctx.frame | 0;
  const hold = E.u && E.u.hold; if (!hold || hold.put !== E.put) return;
  const cy = y + z.y0 + z.h * 0.5, hw = Math.min(ww / 2 + 0.02, 0.34 * sc), back = ww / 2 > 0.34 * sc ? dd / 2 - 0.04 : 0;
  if (g === 'two') { hold.l.set(x + lx * hw - f.x * back, cy, w + lz * hw - f.z * back); hold.r.set(x - lx * hw - f.x * back, cy, w - lz * hw - f.z * back); }
  else if (g === 'shoulder') hold.r.set(x + f.x * 0.3, cy, w + f.z * 0.3);
}

function bind(ctx, H, E, m) { // le porteur à l'écran : sa tenue, ses mains sur la charge
  E.m = m; E.u = m ? m.userData : null; if (!m) return;
  E.sc = m.scale.y || 1; E.u.tote = E.g.carry;
  E.put = (c, f, hr) => fit(ctx, H, E, c, f, hr);
  E.u.hold = { l: E.g.hold === 'two' ? new THREE.Vector3() : null, r: E.g.hold === 'one' ? null : new THREE.Vector3(), w: 1, k: E.ph === 'hold' ? 1 : 0, put: E.put };
  if (E.ph === 'hold') playAction(m, E.g.carry);
}

function start(ctx, s, idx, o, h, H) { // fiche d'un objet tenu ; ph : lift (à terre), rise, hold, put
  if (h.r0 === undefined) h.r0 = h.a ? h.a.rotation.y : h.p.rot;
  const n = getNpc(s, idx, N), kg = kgOf(s, o), g = toteGrip(o.k, kg, liftKg(s, idx), n.entityId | 0), z = sizeOf(h), m = meshOf(ctx, s, idx);
  const yaw = m ? m.rotation.y : 0, rel = g.hold === 'shoulder' ? (z.w > z.d ? HP : 0) : Math.round((h.r0 - yaw) / HP) * HP;
  const old = st(ctx).by.get(idx); if (old) release(ctx, H, old);
  const E = { idx, id: o.id, h, z, g, kg, rel, ph: 'hold', t: 0, tg: 0, tr: 0.6, a: null, b: null, last: null, fr: -9, m: null, u: null, sc: 1, put: null, chk: 0, hv: 4 + (idx % 5), n: 0 };
  st(ctx).by.set(idx, E); bind(ctx, H, E, m); return E;
}

function release(ctx, H, E) { // les mains lâchent : l'objet finit de se poser sur sa case
  const S = st(ctx); if (S.by.get(E.idx) === E) S.by.delete(E.idx);
  if (E.u) { if (E.u.tote === E.g.carry) E.u.tote = null; if (E.u.hold && E.u.hold.put === E.put) { E.u.hold.w = 0; E.u.hold.put = null; } }
  if (E.b) S.land.push({ h: E.h, a: E.last || [E.b[0], E.b[1] + 0.8, E.b[2], E.h.r0], b: E.b, k: 0, kg: E.kg });
  else if (E.h.a) E.h.a.rotation.y = E.h.r0;
}

function approx(ctx, H, E, m) { // sans squelette animé cette image (loin, modèle pas encore chargé) : d'après la place et l'orientation du corps
  const yaw = m.rotation.y, sc = m.scale.y || 1; _f.set(Math.sin(yaw), 0, Math.cos(yaw));
  _c.copy(m.position); _c.y += UP * sc; _r.copy(_c).addScaledVector(_f, 0.05); _r.x -= _f.z * 0.2 * sc; _r.z += _f.x * 0.2 * sc; _r.y -= 0.5 * sc;
  fit(ctx, H, E, _c, _f, _r);
}

function lifted(app, H, e) {
  const s = app.state, ctx = app.ctx, o = objById(s, e.id), h = o && H.handle(ctx, o); if (!h) return;
  const S = H.st(ctx); S.tw = S.tw.filter((t) => t.h !== h); // pas de glissement vers ses pieds : il le prend
  const m = meshOf(ctx, s, e.idx); if (m) { S.lean = S.lean.filter((q) => q.m !== m); m.userData.strain = 0; }
  const E = start(ctx, s, e.idx, o, h, H); if (!m || !m.visible) return;
  E.a = H.spot(ctx, o, h, e.fx, e.fy); E.ph = 'lift'; E.t = 0; E.tg = evAt(E.g.lift, 'grab', 0.5) + 0.25; E.u.hold.k = 0;
  rot(H, h, E.a[0], E.a[1], E.a[2], h.r0, true); E.last = [...E.a, h.r0];
  faceToward(m, E.a[0], E.a[2]); playAction(m, E.g.carry); playAction(m, E.g.lift);
  E.u.onTouch = (n) => { if (n === 'grab' && E.ph === 'lift') { E.ph = 'rise'; E.t = 0; } };
}

function putting(app, H, e) {
  const s = app.state, ctx = app.ctx, S = st(ctx), E = S.by.get(e.idx); if (!E || E.id !== e.id) return;
  const o = objById(s, e.id), Hs = H.st(ctx); Hs.tw = Hs.tw.filter((t) => t.h !== E.h);
  E.b = o ? H.spot(ctx, o, E.h, e.x, e.y) : null; const m = E.m;
  if (m) { Hs.lean = Hs.lean.filter((q) => q.m !== m); m.userData.strain = 0; }
  if (e.idx === s.playerIdx && DROP[e.why]) lifeToast(app, DROP[e.why]);
  if (!m || !m.visible || !E.b || !E.last || e.why === 'dead' || e.why === 'fight') { E.last = E.last || null; release(ctx, H, E); return; } // il tombe des mains
  E.ph = 'put'; E.t = 0; E.tr = evAt(E.g.put, 'release', 0.5); E.u.tote = null;
  faceToward(m, E.b[0], E.b[2]); playAction(m, 'idle'); playAction(m, E.g.put);
  E.u.onTouch = (n) => { if (n === 'release' && E.ph === 'put') release(ctx, H, E); };
}

function keep(E, m, dt) { // la tenue reste (une routine, un salut l'ont remplacée) ; de temps en temps, un coup de reins la recale
  const u = m.userData, F = u.rig && u.rig.flow;
  if ((E.chk -= dt) <= 0) { E.chk = 0.25; if (F && !F.dead && !(F.act && !F.act.out) && (!F.stance || F.stance.D.name !== E.g.carry)) playAction(m, E.g.carry); }
  if (E.g.heave && (E.hv -= dt) <= 0) { E.hv = 5 + ((E.idx + ++E.n * 3) % 5); if ((u.spd || 0) > 0.35 && !(F && F.act && !F.act.out)) playAction(m, E.g.heave); }
}

// Par image, en fin de gfx_heft.stepHeftGfx. H : aides de gfx_heft. Retourne le nombre d'objets tenus ou qui se posent.
export function stepToteGfx(ctx, s, p, dt, H) {
  const S = st(ctx), list = totes(s); if (!list.length && !S.by.size && !S.land.length) return 0;
  const seen = new Set();
  for (const [idx, r] of list) {
    let E = S.by.get(idx);
    if (!E || E.id !== r[0] || E.ph === 'put') { const o = objById(s, r[0]), h = o && H.handle(ctx, o); if (!h) continue; E = start(ctx, s, idx, o, h, H); } // partie reprise, bourg revenu
    seen.add(idx); E.t += dt;
    const m = meshOf(ctx, s, idx); if (m !== E.m) bind(ctx, H, E, m);
    if (E.ph === 'lift' && E.t > E.tg) { E.ph = 'rise'; E.t = 0; }
    else if (E.ph === 'rise' && E.t >= RISE) E.ph = 'hold';
    if (m && m.visible) { if ((ctx.frame | 0) - E.fr > 2) approx(ctx, H, E, m); if (E.ph === 'hold') keep(E, m, dt); }
  }
  for (const [idx, E] of [...S.by]) {
    if (seen.has(idx)) continue;
    if (E.ph !== 'put') { release(ctx, H, E); continue; } // plus tenu, sans obj_put vu : rendu à gfx_heft
    E.t += dt; if (!E.m || !E.m.visible || E.t > E.tr + 0.3) release(ctx, H, E); else if ((ctx.frame | 0) - E.fr > 2) approx(ctx, H, E, E.m);
  }
  for (let i = S.land.length - 1; i >= 0; i--) {
    const L = S.land[i]; L.k = Math.min(1, L.k + dt / LAND); const k = sm(L.k), a = L.a, b = L.b;
    rot(H, L.h, a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, lerpA(a[3], L.h.r0, k), L.k >= 1);
    if (L.k >= 1) { S.land.splice(i, 1); if (L.kg > 12 && ctx.vfx) spawnParticles(ctx.vfx, 'dust', b[0], b[1] + 0.1, b[2], 5, 0.6, 0.5); }
  }
  return S.by.size + S.land.length;
}

// Événements du cœur, en fin de gfx_heft.feedHeftFx : obj_lift (il le prend), obj_put (il le pose ou le lâche).
export function feedToteFx(app, ev, H) {
  let k = 0;
  for (const e of ev) { if (e.t === 'obj_lift') { k++; lifted(app, H, e); } else if (e.t === 'obj_put') { k++; putting(app, H, e); } }
  return k;
}
