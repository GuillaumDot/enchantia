// www/src/gfx_contact.js — Pousser et tirer au contact. Celui qui pousse vient contre l'objet (u.spot : loco.js), y pose les deux mains
// (anim_touch : u.hold, le bout des doigts sur la face, jamais dedans), s'arc-boute (clip push_heavy, u.strain), et l'objet avance
// avec lui : tant qu'on le déplace, son glissement (gfx_heft : t.w le retient, t.k où il en est) est mené d'ici, son centre à distance
// fixe du corps (drive). Celui qui tire un objet empoigné (movables.grab) lui fait face, les mains sur le bord du dessus, et recule :
// l'objet le suit au bout de ses bras, sans jamais le rattraper.
// Les bras chargés (gfx_tote.js), c'est la charge qui vient toucher ce qu'il pousse. Ici aussi : la boîte d'un objet (boxOf), et le
// recul de ce qu'on porte devant un mur (wallBack) : la charge ne rentre pas dans le décor, le porteur s'arrête avant.
import * as THREE from '../vendor/three.module.min.js';
import { getNpc } from './state.js';
import { MOVE, objById, crew, kgOf } from './movables.js'; import { effort } from './heft.js';
import { playAction } from './anim3d.js';

const C = 2, N = {}, GAP = 0.5, PULL = 0.38, FAR = 3.2, TIP = 0.6, SP = 0.2, STANCE = 'push_heavy';
const _b = new THREE.Box3(), _q = new THREE.Box3(), _v = new THREE.Vector3();
const sm = (x) => x * x * (3 - 2 * x), clamp = (x, a, b) => Math.max(a, Math.min(b, Number.isFinite(x) ? x : a));
const st = (ctx) => ctx.touch || (ctx.touch = { by: new Map() }); // qui pousse ou tire -> sa fiche

// Boîte d'un objet dans son propre repère (m) : { w largeur, h hauteur, d profondeur, y0 bas }.
export function boxOf(h) {
  if (h.tz) return h.tz;
  _b.makeEmpty();
  if (h.a) { const r = h.a.rotation.y; h.a.rotation.y = 0; h.a.updateMatrixWorld(true); _b.setFromObject(h.a); h.a.rotation.y = r; h.a.updateMatrixWorld(true); if (!_b.isEmpty()) _b.translate(_v.copy(h.a.position).negate()); }
  else {
    for (const q of h.parts) { const g = q.im.geometry; if (!g.boundingBox) g.computeBoundingBox(); _b.union(_q.copy(g.boundingBox).applyMatrix4(q.w)); }
    if (!_b.isEmpty()) { _v.set(h.p.sx || 1, h.p.sy ?? 1, h.p.sz || 1); _b.min.multiply(_v); _b.max.multiply(_v); }
  }
  const e = _b.isEmpty(), c = (x, a, b) => (e ? 0.5 : clamp(x, a, b));
  return (h.tz = { w: c(_b.max.x - _b.min.x, 0.15, 2.5), h: c(_b.max.y - _b.min.y, 0.1, 2.5), d: c(_b.max.z - _b.min.z, 0.15, 2.5), y0: e ? 0 : clamp(_b.min.y, -1, 1) });
}
// Demi-épaisseur de l'objet le long de la direction (ux, uz) du monde : sa boîte tournée de son angle de pose.
function half(h, z, ux, uz) { const r = h.a ? h.a.rotation.y : h.p.rot, c = Math.cos(r), s = Math.sin(r); return (Math.abs(ux * c - uz * s) * z.w + Math.abs(ux * s + uz * c) * z.d) / 2; }
// Où l'objet est à l'écran : en plein glissement (gfx_heft), sinon posé sur la case où gfx_heft l'a montré (h.cx : un déplacement du
// héros n'arrive à l'écran qu'à l'image suivante, la case du cœur a déjà changé).
function posOf(ctx, H, o, h) {
  const t = H.st(ctx).tw.find((q) => q.h === h); if (!t) return H.spot(ctx, o, h, h.cx ?? o.hx, h.cy ?? o.hy);
  const k = sm(Math.max(0, t.k)), a = t.a, b = t.b; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}
boxOf.pos = posOf; // gfx_tote : d'où il prend un objet encore en plein glissement

// Ce qu'on porte ne rentre pas dans le décor. pts : points du monde [x, z, …] du devant de la charge, (fx, fz) le devant du porteur,
// back : son recul actuel (m). Retourne le recul qu'il faut (0 : rien devant). Sa propre case, l'eau et la case skip ne comptent pas.
export function wallBack(s, idx, pts, fx, fz, back, skip) {
  if (!s.blocked || !s.cellAt) return 0;
  const n = getNpc(s, idx, N); let need = 0;
  for (let i = 0; i < pts.length; i += 2) {
    const px = pts[i] + fx * back, pz = pts[i + 1] + fz * back, gx = Math.round(px / C), gy = Math.round(pz / C);
    if ((gx === n.gridX && gy === n.gridY) || (skip && gx === skip[0] && gy === skip[1]) || !s.blocked(gx, gy) || (s.cellAt(gx, gy) & 15) === 4) continue;
    const tx = Math.abs(fx) > 0.05 ? (fx > 0 ? px - (gx * C - 1) : gx * C + 1 - px) / Math.abs(fx) : 9, tz = Math.abs(fz) > 0.05 ? (fz > 0 ? pz - (gy * C - 1) : gy * C + 1 - pz) / Math.abs(fz) : 9;
    need = Math.max(need, Math.min(tx, tz) + 0.04);
  }
  return Math.min(need, 0.9);
}

function touch(S, idx, id, kind, ux, uz, life) { // fiche de celui qui pousse (push) ou tire (pull) l'objet id ; (ux, uz) : de lui vers l'objet
  let P = S.by.get(idx);
  if (!P || P.id !== id || P.out) { const hd = P ? P.hold : null; if (P) leave(P); P = { idx, id, kind, ux, uz, t: 0, pt: 0, m: null, hold: hd, sp: { x: 0, z: 0 }, tw: null, pos: null, chk: 0, set: false, lock: false, out: false, lean: 0, f: 0, ht: 0, idle: 0, free: null }; S.by.set(idx, P); }
  if (kind === 'push') { P.kind = kind; P.ux = ux; P.uz = uz; P.pt = Math.max(P.pt, life); } else if (P.pt <= 0) P.kind = kind; // pousser prime sur tirer tant qu'il pousse
  P.t = Math.max(P.t, life); return P;
}

function leave(P) { // il lâche : la tenue retombe, puis les mains (elles ne traversent pas l'objet en revenant) ; le corps reste où il est jusqu'à son prochain pas (loco.js garde u.spot)
  if (P.out) return; P.out = true; P.t = 0.4;
  const m = P.m, u = m && m.userData; if (!u) return;
  if (P.set && u.tote === STANCE) { u.tote = null; const F = u.rig && u.rig.flow; if (F && F.stance && F.stance.D.name === STANCE) playAction(m, 'idle'); }
  if (P.lock) { u.faceLock = false; P.lock = false; }
  if (P.tw) P.tw.w = 0;
}

// Les deux mains, chacune droit devant son épaule, sur ce que l'objet lui présente (sa boîte, tournée de son angle de pose) : le bout
// des doigts sur la face, à hauteur de buste ; sur le bord du dessus d'un objet bas, ou de ce qu'il tire. (ux, uz) : son devant.
function hands(P, m, u, pos, z, h, sc, ux, uz) {
  if (!P.hold) P.hold = { l: new THREE.Vector3(), r: new THREE.Vector3(), w: 1, k: 0, put: null, tip: TIP, rate: 12 };
  const hd = P.hold; if (u.hold !== hd) { if (u.hold && u.hold.w > 0) return; hd.k = 0; u.hold = hd; }
  const pull = P.kind === 'pull', bot = pos[1] + z.y0, top = bot + z.h, chest = m.position.y + 1.12 * sc, low = top < chest + (pull ? 0.05 : -0.5) * sc;
  const hy = low ? top + 0.01 : clamp(chest - 0.1 * sc, bot + 0.08, top - 0.06), r = h.a ? h.a.rotation.y : h.p.rot, c = Math.cos(r), s = Math.sin(r);
  const dx = ux * c - uz * s || 1e-9, dz = ux * s + uz * c || 1e-9, hw = z.w / 2, hh = z.d / 2; // son devant, dans le repère de l'objet
  for (const sd of [1, -1]) {
    const wx = m.position.x + uz * SP * sc * sd - pos[0], wz = m.position.z - ux * SP * sc * sd - pos[2]; let ox = wx * c - wz * s, oz = wx * s + wz * c;
    const a1 = (-hw - ox) / dx, a2 = (hw - ox) / dx, b1 = (-hh - oz) / dz, b2 = (hh - oz) / dz, t0 = Math.max(Math.min(a1, a2), Math.min(b1, b2)), t1 = Math.min(Math.max(a1, a2), Math.max(b1, b2));
    if (t1 >= t0 && t1 > 0) { const t = t0 + (low ? 0.07 : -0.03); ox += dx * t; oz += dz * t; } // le bout des doigts à 3 cm de la face (la main a son épaisseur) ; ou 7 cm passé le bord du dessus
    else { ox = clamp(ox, -hw, hw); oz = clamp(oz, -hh, hh); } // l'objet est plus étroit que ses épaules : au plus près
    (sd > 0 ? hd.l : hd.r).set(pos[0] + ox * c + oz * s, hy, pos[2] - ox * s + oz * c);
  }
  const ek = 0.55 + 0.6 * (P.k || 0); hd.w = 1; P.lean = pull ? (low ? clamp((0.1 + (chest - hy) * 0.45) * ek, 0.06, 0.45) : -0.06 * ek) : clamp((0.2 + (chest - hy) * 0.45) * ek, 0.12, 0.62); // il se penche d'autant plus que la prise est basse et l'objet lourd pour lui (P.k)
}

// L'objet avance avec celui qui le déplace : le long de son trajet (a -> b) son centre reste à R du corps (mx, mz), ni dedans ni lâché.
// Poussé, il sort du cercle devant le corps ; tiré, il s'arrête au bord du cercle derrière lui. Arrivé (ou lâché), il finit seul.
function drive(P, t, H, mx, mz, R, dt, slow) {
  const a = t.a, b = t.b, dx = b[0] - a[0], dz = b[2] - a[2], L2 = dx * dx + dz * dz || 1, px = a[0] - mx, pz = a[2] - mz, pull = P.kind === 'pull';
  const pd = px * dx + pz * dz, q = pd * pd - L2 * (px * px + pz * pz - R * R);
  const f = (P.f = clamp(q < 0 ? (pull ? -pd / L2 : P.f) : (-pd + (pull ? -1 : 1) * Math.sqrt(q)) / L2, P.f, Math.min(1, P.f + 5 * dt / Math.sqrt(L2))));
  P.ht += dt; P.idle = slow && !pull ? P.idle + dt : 0; t.k = 0.5 - Math.sin(Math.asin(1 - 2 * f) / 3);
  if (f > 0.985 || P.idle > 0.6 || P.ht > 6) { t.w = 0; P.free = t; return; }
  t.w = 1; H.place(t.h, a[0] + dx * f, a[1] + (b[1] - a[1]) * f, a[2] + dz * f, false);
}

// Par image (fin de gfx_tote.stepToteGfx). H : aides de gfx_heft ; front(idx) : de combien la charge portée dépasse devant lui (0 : bras libres).
export function stepContactGfx(ctx, s, p, dt, H, front) {
  const S = st(ctx), I = s.wt && s.wt.mv, B = I && I.bump, G = I && I.grab;
  if (G && G.idx === s.playerIdx && !s.combat) touch(S, G.idx, G.id, 'pull', 0, 0, 0.3);
  if (B && B.id != null && s.tick - B.tk <= 3) { const l = Math.hypot(B.dx, B.dy) || 1; touch(S, s.playerIdx, B.id, 'push', B.dx / l, B.dy / l, 0.3); }
  if (!S.by.size) return 0;
  const Hs = H.st(ctx);
  for (const [idx, P] of [...S.by]) {
    const n = getNpc(s, idx, N), m = ctx.entityMeshes.get(n.entityId), o = objById(s, P.id), h = o && !o.st ? H.handle(ctx, o) : null, u = m ? m.userData : null;
    const tw = h ? Hs.tw.find((q) => q.h === h) : null; if (P.tw && P.tw !== tw) P.tw = null;
    if (m !== P.m) { if (P.m) leave(P); P.m = m; }
    P.t -= dt; P.pt -= dt; if (tw && !P.out) { P.t = Math.max(P.t, 0.25); if (P.kind === 'push') P.pt = Math.max(P.pt, 0.25); }
    if (u) u.strain = (u.strain || 0) + ((P.out ? 0 : P.lean + (P.kind === 'push' && !tw ? 0.03 * Math.sin((ctx.time || 0) * 9) : 0)) - (u.strain || 0)) * Math.min(1, dt * 9);
    if (P.out) { if (P.t <= 0.15 && P.hold && S.by.get(idx) === P) P.hold.w = 0; if (P.t <= 0) { if (u) u.strain = 0; S.by.delete(idx); } continue; }
    const far = o ? Math.max(Math.abs(o.x - n.gridX), Math.abs(o.y - n.gridY)) : 9;
    if (!m || !m.visible || !h || P.t <= 0 || far > 2 || (o.rec && o.rec[4] & MOVE.HELD) || !(n.bitFlags & 1) || (idx === s.playerIdx && s.combat)) { leave(P); continue; } // HELD : quelqu'un vient de le prendre dans ses bras
    if (P.k == null) P.k = Math.min(1, effort(s, crew(s, idx, o), kgOf(s, o)).ratio); // l'effort (heft) : masse face à la force de ceux qui poussent
    const sc = m.scale.y || 1, z = boxOf(h), cx = n.gridX * C, cz = n.gridY * C; let pos = (P.pos = posOf(ctx, H, o, h));
    if (P.kind === 'pull') { const dx = pos[0] - cx, dz = pos[2] - cz, l = Math.hypot(dx, dz); if (l > 0.3) { P.ux = dx / l; P.uz = dz / l; } else if (!P.ux && !P.uz) { leave(P); continue; } }
    const ux = P.ux, uz = P.uz, e = half(h, z, ux, uz), load = front ? front(idx) : 0, gap = load > 0 ? load + 0.04 : (P.kind === 'pull' ? PULL : GAP) * sc;
    const rest = H.spot(ctx, o, h, o.x, o.y), bx = rest[0] - ux * (e + gap), bz = rest[2] - uz * (e + gap); // où il se tient, l'objet arrivé à sa case
    if (Math.hypot(bx - cx, bz - cz) > FAR || (P.kind === 'push' && Math.abs((rest[0] - cx) * uz - (rest[2] - cz) * ux) > 1.3)) { leave(P); continue; } // la simulation a filé, ou il est parti de côté : il rejoint sa case
    const sp = P.sp; sp.x = sp.hx = bx; sp.z = sp.hz = bz; sp.tx = undefined; u.spot = sp; // hx, hz : input_move y mesure le retard du héros
    if (tw && P.free !== tw) { const v = u.mv || N; drive(P, tw, H, m.position.x + (v.vx || 0) * dt, m.position.z + (v.vz || 0) * dt, e + gap, dt, (u.spd || 0) < 0.05); pos = P.pos = posOf(ctx, H, o, h); }
    const near = Math.hypot(m.position.x - pos[0], m.position.z - pos[2]) - e - gap; // ce qui lui reste à faire pour être au contact
    if (P.kind === 'pull') { if (!P.lock && !u.faceLock) { u.faceLock = true; P.lock = true; } if (P.lock && u.mv) u.mv.yaw = Math.atan2(ux, uz); } // il fait face à ce qu'il tire et recule (anim_flow : le pas à l'envers)
    else { if (P.lock) { u.faceLock = false; P.lock = false; } if ((u.spd || 0) < 0.3 && u.mv) u.mv.yaw = Math.atan2(ux, uz); }
    if (load > 0) { P.lean = 0.08; continue; } // bras chargés : c'est la charge qui pousse
    if (near < 0.9) hands(P, m, u, pos, z, h, sc, ux, uz); else if (P.hold && u.hold === P.hold) P.hold.w = 0;
    if (P.kind !== 'push') continue;
    if (!u.tote) { u.tote = STANCE; P.set = true; }
    if (P.set && u.tote === STANCE && (P.chk -= dt) <= 0) { P.chk = 0.25; const F = u.rig && u.rig.flow; if (F && !F.dead && !(F.act && !F.act.out) && (!F.stance || F.stance.D.name !== STANCE)) playAction(m, STANCE); }
  }
  return S.by.size;
}

// Événements du cœur (fin de gfx_tote.feedToteFx) : un objet poussé ou tiré par quelqu'un (obj_move, by) part de là où il est à l'écran,
// mené par celui qui le déplace (drive) ; t.d : sa durée s'il finit seul. Soulevé ou posé (obj_lift, obj_put) : pas ici.
export function feedContactFx(app, ev, H) {
  const s = app.state, ctx = app.ctx, S = st(ctx), I = s.wt && s.wt.mv, G = I && I.grab; let k = 0, skip = null;
  for (const e of ev) {
    if (e.t !== 'obj_move' || !(e.by >= 0) || e.far) continue;
    if (!skip) skip = new Set(ev.filter((q) => q.t === 'obj_lift' || q.t === 'obj_put').map((q) => q.id));
    if (skip.has(e.id)) continue;
    const o = objById(s, e.id), h = o && !o.st ? H.handle(ctx, o) : null, t = h && H.st(ctx).tw.find((q) => q.h === h); if (!t) continue;
    const m = ctx.entityMeshes.get(getNpc(s, e.by, N).entityId); if (!m || !m.visible) continue;
    const pull = !!G && G.idx === e.by && G.id === e.id, dx = e.x - e.fx, dy = e.y - e.fy, l = Math.hypot(dx, dy) || 1, old = S.by.get(e.by);
    const from = old && old.id === e.id && !old.out ? old.pos : null, P = touch(S, e.by, e.id, pull ? 'pull' : 'push', dx / l, dy / l, 0.5), u = m.userData;
    if (from) t.a = from.slice();
    const v = clamp(e.by === s.playerIdx ? u.vmax || 2 : (u.mv && u.mv.cv) || 1.6, 1.1, 2.2);
    t.d = clamp(Math.hypot(t.b[0] - t.a[0], t.b[2] - t.a[2]) / v * 1.1, 0.45, 2.4); t.k = 0; t.w = 1; P.tw = t; P.f = P.ht = P.idle = 0; P.free = null; k++; // retenu : drive le mène
  }
  return k;
}
