// www/src/spell_fx.js — La magie, 7 : ce qu'on en voit (rendu). Peu d'effets, mais une vraie lumière : elle naît dans les mains, grandit tant que
// le sort se charge, éclaire les visages et les murs (sf_stage.flashAt). Juste avant un grand sort, le silence. Puis l'impact.
//   feedSpells(app, ev)   le lot d'événements (anim_sim) : sort lâché, retenu, brisé, glace qui prend ou qui fond
//   stepSpellFx(app, dt)  par image : mains qui se chargent, trait de feu en vol, éclair, fils de sang, lueur sur l'épaule, plaques de glace
// Tout tient en deux dessins : un lot de halos additifs (mains, traits, éclairs) et un lot de plaques de glace.
import * as THREE from '../vendor/three.module.min.js';
import { getNpc } from './state.js';
import { groundSmooth, faceToward } from './loco.js';
import { spawnParticles, spawnDecal } from './vfx3d.js';
import { flashAt } from './sf_stage.js';
import { sfHook } from './sf_body.js';
import { stagger } from './stagger_fx.js';
import { playAt, playVariant } from './audio.js';
import { SPELLS } from './spells.js';
import { castOut } from './spell_out.js';

const MAX = 120, ICE = 40, N = {}, A = {}, S = { t: 0, q: null, ice: null, n: 0, L: [], C: new Map(), Z: new Map(), key: '' }, _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _d = new THREE.Vector3(), _n = new THREE.Vector3(), _u = new THREE.Vector3(), _c = new THREE.Color(), hL = new THREE.Vector3(), hR = new THREE.Vector3(), _o = new THREE.Vector3();
// couleur, poussière, son, force de l'éclat ; geste : du bras qui part au sort lâché (s) ; vol (m/s) ; vue (m)
export const SFX = Object.freeze({ throw: 0.4, fly: 20, near: 40, hush: 0.7, col: { fire: 0xff7a2a, frost: 0x8fd4ff, light: 0xfff2cc, storm: 0xcfd8ff, shadow: 0x9a6ae0, blood: 0xff3040 }, dust: { fire: 'fire', frost: 'frost', light: 'light', storm: 'breath', shadow: 'shadow', blood: 'blood' }, snd: { fire: 'spell_fire', frost: 'spell_frost', light: 'spell_frost', storm: 'whoosh', shadow: 'spell_shadow', blood: 'spell_shadow' }, big: { spark: 90, ice: 45, glow: 130, gust: 14, sleep: 22, bolt: 240, dead: 34, leech: 30 } });
const VS = 'attribute vec4 aC; attribute float aK; varying vec2 vU; varying vec4 vC; varying float vK; void main() { vU = uv * 2. - 1.; vC = aC; vK = aK; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }';
const FS = 'varying vec2 vU; varying vec4 vC; varying float vK; void main() { float d = vK > .5 ? abs(vU.y) : length(vU); float e = vK > .5 ? smoothstep(1., .7, abs(vU.x)) : 1.; float h = max(0., 1. - d); float a = (h * h * .55 + smoothstep(.42, .0, d) * .9) * e * vC.a; vec3 c = mix(vC.rgb, vec3(1.), smoothstep(.34, .0, d) * .8 * vC.a); gl_FragColor = vec4(c * a, a); }';

function build(ctx) {
  const g = new THREE.PlaneGeometry(1, 1), c = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4), k = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1); g.setAttribute('aC', c); g.setAttribute('aK', k); for (const a of [c, k]) a.setUsage(THREE.DynamicDrawUsage);
  const m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }), MAX); m.count = 0; m.visible = false; m.frustumCulled = false; m.renderOrder = 5; m.userData.below = 1; ctx.scene.add(m); S.q = { m, c, k };
  const ig = new THREE.CylinderGeometry(1.22, 1.3, 0.16, 7), P = ig.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), r = Math.hypot(x, z); if (r > 0.1) { const f = 0.9 + 0.13 * Math.sin(Math.atan2(z, x) * 3 + 1); P.setX(i, x * f); P.setZ(i, z * f); } } ig.computeVertexNormals();
  const im = new THREE.InstancedMesh(ig, new THREE.MeshStandardMaterial({ color: 0xd6eef8, roughness: 0.22, metalness: 0.02, transparent: true, opacity: 0.88, emissive: 0x14303c, emissiveIntensity: 0.5 }), ICE); im.count = 0; im.visible = false; im.frustumCulled = false; im.receiveShadow = true; ctx.scene.add(im); S.ice = im;
}
function put(hex, a, k) { const i = S.n++; _c.setHex(hex); S.q.c.setXYZW(i, _c.r, _c.g, _c.b, a); S.q.k.setX(i, k); S.q.m.setMatrixAt(i, _m); }
function orb(cam, x, y, z, size, hex, a) { if (S.n >= MAX || a <= 0.01) return; _m.compose(_p.set(x, y, z), cam.quaternion, _s.set(size, size, 1)); put(hex, a, 0); }
function seg(cam, a, b, w, hex, k) { // un trait de lumière, toujours face à la caméra
  if (S.n >= MAX || k <= 0.01) return; _d.subVectors(b, a); const l = _d.length(); if (l < 1e-3) return; _d.multiplyScalar(1 / l); _p.addVectors(a, b).multiplyScalar(0.5); _n.subVectors(cam.position, _p); _u.crossVectors(_n, _d); if (_u.lengthSq() < 1e-6) return; _u.normalize(); _n.crossVectors(_d, _u);
  _m.makeBasis(_d, _u, _n); _m.scale(_s.set(l * 1.12, w, 1)); _m.setPosition(_p); put(hex, k, 1);
}
const meshOf = (app, i) => (i >= 0 ? app.ctx.entityMeshes.get(i + 1) : null), live = (m) => !!(m && m.parent !== null && m.visible !== false), colOf = (sp) => SFX.col[SPELLS[sp].elem];
function hands(m) { // les deux mains dans le monde ; à défaut, devant la poitrine
  const u = m.userData, H = u.mgH && u.mgH.r === m ? u.mgH : (u.mgH = { r: m, L: m.getObjectByName('Hand_L'), R: m.getObjectByName('Hand_R') }); if (H.L && H.R) { H.L.getWorldPosition(hL); H.R.getWorldPosition(hR); } else { const p = m.position; hL.set(p.x, p.y + 1.25, p.z); hR.copy(hL); } return _o.addVectors(hL, hR).multiplyScalar(0.5);
}
const lamp = (ctx, p, hex, k) => { const F = ctx.flash; if (F && F.t > 0.13 && F.k > k) return; flashAt(ctx, p.x, p.y + 0.15, p.z, hex, k, 0.12); }; // elle tient tant qu'on la rallume, et cède à un éclat plus fort
const later = (t, fn) => S.L.push({ t: 0, d: t, end: fn }), show = (d, fn) => S.L.push({ t: 0, d, fn }), hy = (ctx, x, y) => { const h = ctx.hmap ? groundSmooth.cell(ctx.hmap, x, y) : 0; return Number.isFinite(h) ? h : 0; };
const burst = (ctx, kind, x, y, z, n, r, up, o) => ctx.vfx && spawnParticles(ctx.vfx, kind, x, y, z, n, r, up, o);

const HIT = { // ce que fait le sort là où il arrive ; f : d'où il vient
  spark(app, x, y, z) { burst(app.ctx, 'fire', x, y, z, 18, 0.7, 2.2); burst(app.ctx, 'sparks', x, y, z, 10, 1.1, 2.6, { size: 0.2 }); if (app.ctx.vfx) spawnDecal(app.ctx.vfx, 1, x, z, 1.5, { y: y - 1 }); show(0.35, (k, cam) => orb(cam, x, y, z, 1 + k * 3.4, SFX.col.fire, (1 - k) * 0.9)); },
  ice(app, x, y, z) { burst(app.ctx, 'frost', x, y - 0.4, z, 22, 0.9, 1.2); const h = z * 7.3 + x; show(0.55, (k, cam) => { for (let i = 0; i < 7; i++) { const a = i * 0.898 + h, r = 0.25 + k * 1.3; hL.set(x + Math.cos(a) * r * 0.4, y - 0.3, z + Math.sin(a) * r * 0.4); hR.set(x + Math.cos(a) * r, y - 0.3 + 0.7 * (1 - k), z + Math.sin(a) * r); seg(cam, hL, hR, 0.2 * (1 - k) + 0.03, SFX.col.frost, (1 - k) * 0.9); } }); },
  glow(app, x, y, z) { show(0.9, (k, cam) => { orb(cam, x, y + 0.6 + k, z, 1.2 + Math.sqrt(k) * 9, SFX.col.light, (1 - k) * (1 - k) * 0.95); }); burst(app.ctx, 'light', x, y, z, 12, 0.8, 1.6, { size: 0.25 }); },
  gust(app, x, y, z, f) { const a = f.clone(), b = new THREE.Vector3(x, y, z), v = b.clone().sub(a); if (v.lengthSq() < 0.01) v.set(1, 0, 0); const l = v.length(); v.multiplyScalar(1 / l); const sx = -v.z, sz = v.x; burst(app.ctx, 'dodge_dust', x, y - 0.9, z, 12, 0.8, 0.7, { dir: [v.x * 5, v.z * 5] }); burst(app.ctx, 'breath', a.x, a.y, a.z, 8, 0.5, 0.4, { dir: [v.x * 6, v.z * 6] });
    show(0.45, (k, cam) => { for (let i = 0; i < 8; i++) { const o = (i - 3.5) * 0.24, s0 = Math.max(0, k * 1.7 - 0.5 - (i % 3) * 0.12) * (l + 3), s1 = Math.min(1, k * 1.7 - (i % 3) * 0.12) * (l + 3); if (s1 <= s0) continue; const up = Math.sin(i * 2.1) * 0.45; hL.set(a.x + v.x * s0 + sx * o, a.y + up, a.z + v.z * s0 + sz * o); hR.set(a.x + v.x * s1 + sx * o * 1.5, a.y + up * 1.3, a.z + v.z * s1 + sz * o * 1.5); seg(cam, hL, hR, 0.1, 0xdfe8ee, 0.4 * (1 - k)); } }); },
  sleep(app, x, y, z) { show(1.9, (k, cam) => { for (let i = 0; i < 9; i++) { const u = (k * 1.4 + i / 9) % 1, a = i * 2.4 + k * 3, r = 0.62 - u * 0.25; orb(cam, x + Math.cos(a) * r, y + 1.1 - u * 1.5, z + Math.sin(a) * r, 0.2, 0xb8b4ff, Math.sin(u * 3.14) * 0.75 * (1 - k * k)); } }); },
  bolt(app, x, y, z) { const P = (j) => { const v = [new THREE.Vector3(x + Math.sin(x + j * 5) * 5, y + 26, z + Math.cos(z + j * 3) * 5)]; for (let i = 1; i < 10; i++) { const t = i / 10, w = (1 - t) * 1.6 + 0.35; v.push(new THREE.Vector3(v[0].x + (x - v[0].x) * t + Math.sin(i * 12.9 + j * 7 + x) * w, y + 26 * (1 - t) - 0.8 * t, v[0].z + (z - v[0].z) * t + Math.cos(i * 7.7 + j * 11 + z) * w)); } v.push(new THREE.Vector3(x, y - 0.9, z)); return v; }, L = [P(0), P(1)];
    show(0.42, (k, cam) => { const on = k < 0.28 || (k > 0.4 && k < 0.62), v = L[k < 0.35 ? 0 : 1]; if (on) for (let i = 1; i < v.length; i++) { seg(cam, v[i - 1], v[i], 1.1, 0x9fb4ff, 0.5); seg(cam, v[i - 1], v[i], 0.3, 0xffffff, 1); } orb(cam, x, y - 0.4, z, 5.5 * (1 - k), 0xcfd8ff, (1 - k) * 0.9); });
    burst(app.ctx, 'lightning', x, y, z, 14, 1.2, 2.4); burst(app.ctx, 'sparks', x, y - 0.5, z, 16, 1.6, 3, { size: 0.2 }); if (app.ctx.vfx) spawnDecal(app.ctx.vfx, 1, x, z, 1.7, { y: y - 1 }); app.shake = Math.max(app.shake || 0, 0.4 * Math.max(0, 1 - Math.hypot(x - app.ctx.focus.x, z - app.ctx.focus.z) / 36)); playVariant('amb_thunder_near', 1, x, y, z, 0.8); },
  dead(app, x, y, z, f) { burst(app.ctx, 'shadow', x, y - 0.7, z, 16, 1, 1.5, { size: 0.8 }); show(1.5, (k, cam) => { for (let i = 0; i < 8; i++) { const a = i * 0.785 + k * 1.4, r = 1.5 * (1 - k * 0.6), u = Math.min(1, k * 1.6); hL.set(x + Math.cos(a) * r, y - 1 + u * 0.6, z + Math.sin(a) * r); hR.set(x + Math.cos(a + 0.5) * r * 0.8, y - 0.8 + u * 2.4, z + Math.sin(a + 0.5) * r * 0.8); seg(cam, hL, hR, 0.16, i & 1 ? SFX.col.shadow : 0x6ad0a0, Math.sin(Math.min(1, k * 1.1) * 3.14) * 0.6); } }); },
  leech(app, x, y, z, f, m) { const b = new THREE.Vector3(x, y, z); burst(app.ctx, 'blood', x, y, z, 8, 0.4, 0.8, { size: 0.25 }); show(1, (k, cam) => { if (live(m)) hands(m); else _o.copy(f); const e = _o.clone(), n = 9; for (let j = 0; j < 3; j++) for (let i = 0; i < n; i++) { const g = (t, v) => { const w = Math.sin(t * 3.14), q = j * 2.1 + S.t * 3; return v.set(b.x + (e.x - b.x) * t + Math.cos(q + t * 4) * w * 0.35, b.y + (e.y - b.y) * t + w * 0.5 + Math.sin(q + t * 5) * w * 0.25, b.z + (e.z - b.z) * t + Math.sin(q + t * 4) * w * 0.35); }, t0 = i / n, on = t0 < k * 2 && t0 > k * 2 - 1.1; if (on) seg(cam, g(t0, hL), g(t0 + 1 / n, hR), 0.09, SFX.col.blood, 0.85); } orb(cam, e.x, e.y, e.z, 0.7, SFX.col.blood, k * (1 - k) * 2.6); }); }
};
function land(app, sp, x, y, z, m) { const ctx = app.ctx, el = SPELLS[sp].elem, f = live(m) ? hands(m).clone() : new THREE.Vector3(x, y, z); HIT[sp](app, x, y, z, f, m); flashAt(ctx, x, y + 0.5, z, SFX.col[el], SFX.big[sp], sp === 'glow' ? 0.8 : sp === 'bolt' ? 0.45 : 0.4); if (sp !== 'bolt') playAt(SFX.snd[el], x, y, z, sp === 'gust' ? 1 : 0.8, sp === 'sleep' || sp === 'glow' ? 0.7 : 1); }
function fly(app, m, x, y, z, sp) { // le trait de feu quitte les mains ; rend l'objet, pour pouvoir le souffler
  const a = hands(m).clone(), b = new THREE.Vector3(x, y, z), d = a.distanceTo(b), T = Math.max(0.12, d / SFX.fly), q = new THREE.Vector3(), r = new THREE.Vector3(), hex = colOf(sp), at = (t, v) => v.copy(a).lerp(b, t).setY(a.y + (b.y - a.y) * t + Math.sin(t * 3.14) * Math.min(0.7, d * 0.05)); playAt(SFX.snd.fire, a.x, a.y, a.z, 0.5, 1.25);
  const o = { t: 0, d: T, fn: (k, cam) => { at(k, q); for (let i = 0; i < 6; i++) { at(Math.max(0, k - i * 0.05), r); orb(cam, r.x, r.y, r.z, 0.85 - i * 0.11, hex, 0.9 - i * 0.14); } lamp(app.ctx, q, hex, 46); if (((S.t * 60) | 0) & 1) burst(app.ctx, 'sparks', q.x, q.y, q.z, 1, 0.3, 0.6, { size: 0.16 }); } }; S.L.push(o); return o;
}

export function feedSpells(app, ev) {
  const s = app.state, ctx = app.ctx; if (!ctx || !ctx.scene) return;
  for (const e of ev) { const t = e.t; if (t === 'thaw') { ctx.needsResync = true; burst(ctx, 'frost', e.x * 2, hy(ctx, e.x, e.y) + 0.2, e.y * 2, 5, 0.8, 0.6); continue; } if (!/^(spell|sf_charge|sf_broke)$/.test(t) || !SPELLS[e.sp]) continue;
    if (!S.q) build(ctx); const m = meshOf(app, e.idx), hex = colOf(e.sp), near = live(m) && m.position.distanceTo(ctx.focus) < SFX.near;
    if (t === 'sf_charge') { if (near) { hands(m); flashAt(ctx, _o.x, _o.y, _o.z, hex, 40 + e.n * 20, 0.5); playAt(SFX.snd[SPELLS[e.sp].elem], _o.x, _o.y, _o.z, 0.45, 0.6); } continue; }
    if (t === 'sf_broke') { if (near) { const p = hands(m).clone(), o = S.C.get(e.idx); if (o && o.f) o.f.t = 9; burst(ctx, SFX.dust[SPELLS[e.sp].elem], p.x, p.y, p.z, 8 + e.n * 8, 0.6 + e.n * 0.4, 1.4); show(0.3, (k, cam) => orb(cam, p.x, p.y, p.z, 0.6 + k * (1 + e.n * 1.8), hex, 1 - k)); if (e.n) { flashAt(ctx, p.x, p.y, p.z, hex, 60 + e.n * 40, 0.35); const a = meshOf(app, e.a); if (live(a)) stagger.from(m, a, 1); playAt('spell_fire', p.x, p.y, p.z, 0.6, 0.8); } } continue; }
    const T = e.d >= 0 && e.d !== e.idx ? meshOf(app, e.d) : null, x = live(T) ? T.position.x : e.x * 2, z = live(T) ? T.position.z : e.y * 2, y = (live(T) ? T.position.y : hy(ctx, e.x, e.y)) + 1.1; if (Math.hypot(x - ctx.focus.x, z - ctx.focus.z) > SFX.near * 1.5) continue;
    if (e.dud) { if (near) { hands(m); burst(ctx, 'breath', _o.x, _o.y, _o.z, 10, 0.4, 0.8); } continue; }
    if (!e.out) { if (e.sp === 'glow' && live(m)) land(app, 'glow', m.position.x, m.position.y + 1.6, m.position.z, m); else land(app, e.sp, x, e.ok ? y : y - 0.9, z, m); continue; }
    const go = () => { if (e.what === 'ice') { S.key = ''; ctx.needsResync = true; playAt('spell_frost', x, y, z, 0.8); if (live(m)) { const f = hands(m); flashAt(ctx, f.x, f.y, f.z, hex, 60, 0.6); } return; } if (e.sp === 'glow') { if (live(m)) flashAt(ctx, m.position.x, m.position.y + 2, m.position.z, hex, 60, 0.6); return; } const L = (yy) => land(app, e.sp, x, yy, z, m); if (e.sp === 'spark' && live(m)) { const o = fly(app, m, x, y - 0.5, z, e.sp); o.end = () => L(y - 0.5); } else L(y); };
    if (near && m.userData.rig && m.userData.rig.has && m.userData.rig.has('cast_spell')) { if (x !== m.position.x || z !== m.position.z) faceToward(m, x, z); m.userData.rig.play(m, 'cast_spell'); later(SFX.throw, go); } else go();
    if (e.idx === s.playerIdx && s.combat && app.cflow && e.d >= 0) app.cflow.aim = e.d; } // il a ouvert le combat par un sort : c'est lui qu'il vise
}

function charging(app, s, cb, br, i, cam) { // les mains se chargent à la vue de tous
  const a = br.A && br.A[i], G = cb.chg && cb.chg[i], cast = a && a.k === 'cast' && SPELLS[a.sp], sp = G ? G.sp : cast ? a.sp : ''; if (!sp) return; const m = meshOf(app, i); if (!live(m) || m.position.distanceTo(cam.position) > SFX.near) return;
  let o = S.C.get(i); if (!o || o.n !== br.n) S.C.set(i, o = { n: br.n, k: o ? o.k : 0, f: null, go: 0, up: 0 }); const play = br.ph === 'play' && cast && a.st !== 'done', tl = play && a.st === 'blow' ? a.at - br.t : 9, rd = br.rd && br.rd[i], seen = i === s.playerIdx ? !!G || play : !!G || play || (cast && rd && rd.lvl > 0), held = G ? G.n : 0, rig = m.userData.rig, T = cast ? meshOf(app, a.t) : null;
  const want = !seen ? 0 : Math.min(1.5, held * 0.45 + (play ? 0.35 + 0.65 * Math.min(1, Math.max(0, 1 - (tl > 8 ? 0.6 : tl))) : 0.22)); o.k += (want - o.k) * 0.12; const hex = colOf(sp), k = o.k, w = 1 + Math.sin(S.t * 17 + i) * 0.08; hands(m);
  if (k > 0.04) { orb(cam, hL.x, hL.y, hL.z, (0.28 + k * 0.42) * w, hex, Math.min(1, 0.35 + k * 0.6)); orb(cam, hR.x, hR.y, hR.z, (0.28 + k * 0.42) * w, hex, Math.min(1, 0.35 + k * 0.6)); if (k > 0.6) orb(cam, _o.x, _o.y + 0.05, _o.z, (k - 0.4) * 1.3 * w, hex, Math.min(0.95, (k - 0.5) * 1.3)); lamp(app.ctx, _o, hex, (8 + k * 46) * w);
    for (let j = 0; j < 4 + held * 3; j++) { const u = (S.t * (0.7 + k * 0.5) + j * 0.37) % 1, q = j * 2.4 + S.t * 1.6, r = (1 - u) * (0.7 + k * 0.5); orb(cam, _o.x + Math.cos(q) * r, _o.y + Math.sin(q * 1.3) * r * 0.6, _o.z + Math.sin(q) * r, 0.1 + k * 0.05, hex, u * Math.min(1, k) * 0.9); } } // les grains tombent vers les mains
  if (!play || a.cut) return; if (i === s.playerIdx && !o.up && rig && rig.has && rig.has('invoke') && (a.hold || tl > SFX.throw + 0.25)) { o.up = 1; if (live(T)) faceToward(m, T.position.x, T.position.z); rig.play(m, 'invoke'); }
  if (a.hold || tl > 8) return; const d = live(T) ? m.position.distanceTo(T.position) : 0, F = a.sp === 'spark' && live(T) ? Math.max(0.12, d / SFX.fly) : 0;
  if (!o.go && tl <= SFX.throw + F) { o.go = 1; if (rig && rig.has && rig.has('cast_spell')) rig.play(m, 'cast_spell'); if ((held || /^(bolt|dead)$/.test(a.sp)) && sfHook.hush && (i === s.playerIdx || a.t === s.playerIdx)) sfHook.hush(SFX.hush + tl); } // le silence, juste avant
  if (F && !o.f && tl <= F) o.f = fly(app, m, T.position.x, T.position.y + 1.2, T.position.z, a.sp);
}

function plates(ctx, s) { // l'eau figée : une plaque par case, qui pousse en s'éloignant de la main
  const Z = s.frz, im = S.ice; if ((!Z || !Z.size) && !S.Z.size) { im.visible = false; return; } let n = 0; const f = ctx.focus;
  if (Z) for (const [k, end] of Z) { if (!S.Z.has(k)) { const y = ((k % 4096) + 4096 + 2048) % 4096 - 2048, x = Math.round((k - y) / 4096), p = getNpc(s, s.playerIdx, N); S.Z.set(k, { x, y, t: S.t + Math.min(1.6, Math.hypot(x - p.gridX, y - p.gridY) * 0.11) }); } S.Z.get(k).end = end; }
  for (const [k, o] of S.Z) { if (!Z || !Z.has(k)) o.gone = (o.gone || S.t); const g = Math.max(0, Math.min(1, (S.t - o.t) / 0.35)), out = o.gone ? 1 - (S.t - o.gone) / 0.6 : 1; if (out <= 0) { S.Z.delete(k); continue; } if (n >= ICE || !g || Math.hypot(o.x * 2 - f.x, o.y * 2 - f.z) > 60) continue;
    const w = ctx.wmap ? groundSmooth.cell(ctx.wmap, o.x, o.y) : 0; if (!Number.isFinite(w)) continue; const e = g * (2 - g) * out, h = o.x * 1.7 + o.y * 2.3, old = !o.gone && o.end - s.tick < 120 ? Math.sin(S.t * 4 + h) * 0.03 : 0; _m.compose(_p.set(o.x * 2, w - 0.06 - (1 - out) * 0.25 + old, o.y * 2), _q.setFromAxisAngle(_u.set(0, 1, 0), h), _s.set(e, 1, e)); im.setMatrixAt(n++, _m); }
  im.count = n; im.visible = n > 0; if (n) im.instanceMatrix.needsUpdate = true;
}

export function stepSpellFx(app, dt) {
  const s = app.state, ctx = app.ctx; if (!s || !ctx || !(s.playerIdx >= 0)) return; const me = meshOf(app, s.playerIdx); if (me && me.userData.mv) { const y = me.userData.mv.yaw; castOut.face = Number.isFinite(y) ? [Math.sin(y), Math.cos(y)] : null; }
  const cb = s.combat, br = cb && cb.sfm ? cb.br : null, cast = !!br && ((cb.chg && Object.keys(cb.chg).length > 0) || (br.A && br.ph && Object.values(br.A).some((a) => a.k === 'cast'))); let glow = 0; for (const [i, m] of ctx.seen || ctx.entityMeshes) { const e = s.ext[i - 1]; if (e && e.glw > s.tick && live(m)) { glow = 1; break; } }
  if (!cast) S.C.clear(); if (!S.q && !cast && !glow && !(s.frz && s.frz.size)) return; if (!S.q) build(ctx); S.t += dt; S.n = 0; const cam = ctx.camera;
  if (cast) for (let k = 0; k < cb.n; k++) charging(app, s, cb, br, cb.slots[k], cam);
  for (let k = 0; k < S.L.length; k++) { const o = S.L[k]; o.t += dt; if (o.t >= o.d) { S.L.splice(k--, 1); if (o.end && o.t < o.d + 5) o.end(); } else if (o.fn) o.fn(o.t / o.d, cam); }
  if (glow) for (const [id, m] of ctx.seen || ctx.entityMeshes) { const e = s.ext[id - 1]; if (!e || !(e.glw > s.tick) || !live(m)) continue; const p = m.position, y = m.userData.mv ? m.userData.mv.yaw : 0, x = p.x + Math.cos(y) * 0.5 + Math.sin(S.t * 0.9) * 0.08, z = p.z - Math.sin(y) * 0.5 + Math.cos(S.t * 0.7) * 0.08, h = p.y + 2.05 + Math.sin(S.t * 1.6) * 0.07, end = Math.min(1, (e.glw - s.tick) / 100); orb(cam, x, h, z, 0.26, 0xffffff, end); orb(cam, x, h, z, 1.3 + Math.sin(S.t * 2.3) * 0.08, SFX.col.light, 0.4 * end); if (id - 1 === s.playerIdx) lamp(ctx, _o.set(x, h, z), SFX.col.light, 26 * end); }
  if (br && cb.lum && cb.lum.r >= cb.round) { const m = meshOf(app, cb.lum.by); if (live(m)) { const p = m.position, h = p.y + 4 + Math.sin(S.t) * 0.15; orb(cam, p.x, h, p.z, 0.5, 0xffffff, 1); orb(cam, p.x, h, p.z, 3, SFX.col.light, 0.45); lamp(ctx, _o.set(p.x, h, p.z), SFX.col.light, 44); } }
  plates(ctx, s); const q = S.q; q.m.count = S.n; q.m.visible = S.n > 0; if (S.n) q.m.instanceMatrix.needsUpdate = q.c.needsUpdate = q.k.needsUpdate = true;
}
