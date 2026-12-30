// www/src/gfx_dream.js — Le brouillard du rêve : une scène à part, dessinée par le moteur du jeu (même canvas, mêmes corps), sans monde ni
// état. Le héros y flotte ; on le tourne au doigt, chaque trait changé naît dans une bouffée de brume. Les visions sortent du gris à
// gauche et à droite ; à la fin il tombe. Rien ne tourne une fois D.stop() appelé.
//   const D = openDream(ctx) ; D.hero(npc, ext) ; D.at(os) -> [x, y] à l'écran ; D.look('body'|'head'|'omen') ; D.puff() ;
//   await D.omens([clé, clé], sel) ; await D.take(0|1) ; await D.fall() ; D.stop().
import * as THREE from '../vendor/three.module.min.js';
import { ANIM_HOOKS } from './anim_blend.js';
import './duo_fx.js'; // il pose rigLast : on s'y enchaîne
import { buildEntityMesh } from './anim3d.js';
import { upgradeHuman } from './human_anim.js';
import { freeBody } from './body_reap.js';
import { omenMesh } from './gfx_dream_omen.js';

export const DREAM = Object.freeze({ fog: 0x6d7680, near: 5.2, far: 11, side: 1.55, fall: 1.9, views: { body: [0, 0.84, 5.7], head: [0, 1.42, 2.4], omen: [0, 1.02, 5.4], wide: [0, 0.98, 6] } }); // brume ; places des visions (m) ; chute (s) ; cadrages : x, y visés, recul
const NOISE = 'float hh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float nn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hh(i), hh(i + vec2(1., 0.)), f.x), mix(hh(i + vec2(0., 1.)), hh(i + vec2(1., 1.)), f.x), f.y); } float fb(vec2 p) { return nn(p) * .5 + nn(p * 2.03 + 3.1) * .28 + nn(p * 4.1 + 7.7) * .15 + nn(p * 8.3 + 1.3) * .07; }';
const SKY = `uniform float uT, uFall, uWarm, uAsp; varying vec2 vU; ${NOISE}
void main() { vec2 p = (vU - .5) * vec2(uAsp, 1.); float s = 1. + uFall * 5.; vec2 q = vec2(p.x * 1.6 * (1. + uFall), p.y * 1.9 / s - uFall * uT * 3.);
  float f = fb(q + vec2(uT * .035, uT * .012) + nn(q * .8 - uT * .02) * .8), g = exp(-dot(p * vec2(1.05, 1.25), p * vec2(1.05, 1.25)) * 3.4);
  vec3 c = mix(vec3(.055, .068, .088), vec3(.47, .505, .54), clamp(g * (.62 + f * .75) + f * .16 - .08, 0., 1.)); c = mix(c, c * vec3(1.35, 1.02, .72), uWarm * g);
  c *= 1. - smoothstep(.45, 1.15, length(p)) * .6; gl_FragColor = vec4(c * (1. - uFall * .55), 1.); }`;
const VEIL = `uniform float uT, uK, uPuff, uFall; varying vec2 vU; ${NOISE}
void main() { vec2 q = vec2(vU.x * 3.4 + uK * 9. + uT * (.05 + uK * .03), vU.y * 2.2 - uT * .03 - uFall * uT * 2.6); float f = fb(q + nn(q * .7 + uT * .04) * .8);
  float low = smoothstep(.62, .06, vU.y), mid = uPuff * exp(-dot(vU - vec2(.5, .5), vU - vec2(.5, .5)) * 9.); float a = smoothstep(.34, .8, f + (low + mid) * .42) * clamp(low * .85 + mid * 1.25 + uFall * .5, 0., 1.);
  a *= smoothstep(0., .14, vU.x) * smoothstep(1., .86, vU.x) * smoothstep(0., .05, vU.y) * smoothstep(1., .82, vU.y); gl_FragColor = vec4(mix(vec3(.36, .4, .45), vec3(.66, .7, .74), f), a * .9); }`;
const VS = 'varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', VSQ = 'varying vec2 vU; void main() { vU = uv; gl_Position = vec4(position.xy, 1., 1.); }';
const Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), BONES = new WeakMap();
// Il flotte : par-dessus sa respiration, le dos se cambre, la tête part en arrière, les bras et les jambes s'abandonnent. k : 0 debout, 1 flottant.
const FLOAT = [['Spine', -0.12, 0, 0, 0.04, 0.5], ['Chest', -0.12, 0, 0, 0.03, 0.9], ['Head', -0.22, 0, 0.06, 0.05, 0.4], ['UpperArm_L', 0.16, 0, 0.5, 0.1, 0.62], ['UpperArm_R', 0.16, 0, -0.5, 0.1, 0.7], ['LowerArm_L', -0.3, 0, 0, 0.06, 0.8], ['LowerArm_R', -0.38, 0, 0, 0.06, 0.55],
  ['UpperLeg_L', -0.42, 0, 0.05, 0.05, 0.5], ['UpperLeg_R', -0.08, 0, -0.05, 0.05, 0.42], ['LowerLeg_L', 0.75, 0, 0, 0.06, 0.6], ['LowerLeg_R', 0.3, 0, 0, 0.06, 0.45], ['Foot_L', 0.5, 0, 0, 0.04, 0.7], ['Foot_R', 0.45, 0, 0, 0.04, 0.6]];
const last = ANIM_HOOKS.rigLast;
ANIM_HOOKS.rigLast = (R, L, u, dt, m) => { if (last) last(R, L, u, dt, m); if (!u.dream) return;
  let B = BONES.get(L.root); if (!B) BONES.set(L.root, B = FLOAT.map((f) => { const b = L.root.getObjectByName(f[0]); return b && { b, q: b.quaternion.clone() }; })); const t = u.dream.t, k = u.dream.k;
  for (let i = 0; i < FLOAT.length; i++) { const f = FLOAT[i], o = B[i]; if (o) { o.q.copy(o.b.quaternion); o.b.quaternion.multiply(Q.setFromEuler(E.set((f[1] + Math.sin(t * f[5] * 1.7 + i) * f[4]) * k, f[2] * k, (f[3] + Math.sin(t * f[5] + i * 2) * f[4]) * k))); } } };
const undo = (m) => { const R = m.userData.rig, B = R && BONES.get(R.lods[R.cur].root); if (B) for (const o of B) if (o) o.b.quaternion.copy(o.q); }; // l'os revient à la pose du clip avant l'image suivante : le mixer ne réécrit pas une valeur qui n'a pas bougé
const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

export function openDream(ctx) {
  const r = ctx.renderer, S = new THREE.Scene(), cam = new THREE.PerspectiveCamera(27, 2, 0.1, 40), pivot = new THREE.Group(), own = [], veils = [], lit = [];
  S.fog = new THREE.Fog(DREAM.fog, DREAM.near, DREAM.far);
  const mat = (fs, u, vs = VS) => { const m = new THREE.ShaderMaterial({ uniforms: u, vertexShader: vs, fragmentShader: fs, transparent: vs === VS, depthWrite: false, depthTest: false, fog: false }); own.push(m); return m; };
  const uT = { value: 0 }, uFall = { value: 0 }, uPuff = { value: 0 }, uWarm = { value: 0 }, uAsp = { value: 2 }, plane = new THREE.PlaneGeometry(2, 2), wide = new THREE.PlaneGeometry(7.4, 2.9); own.push(plane, wide);
  const sky = new THREE.Mesh(plane, mat(SKY, { uT, uFall, uWarm, uAsp }, VSQ)); sky.frustumCulled = false; sky.renderOrder = -10; S.add(sky);
  for (let i = 0; i < 3; i++) { const v = new THREE.Mesh(wide, mat(VEIL, { uT, uFall, uPuff, uK: { value: i * 0.7 + 0.2 } })); v.position.set((i - 1) * 0.5, 0.86, [-0.9, 0.55, 1.05][i]); v.renderOrder = [-5, 20, 21][i]; S.add(v); veils.push(v); } // un voile derrière lui, deux devant ses jambes
  const key = new THREE.DirectionalLight(0xfff0dc, 2.7), rim = new THREE.DirectionalLight(0xbcd0ec, 3.2); key.position.set(-1.4, 2.2, 3.4); rim.position.set(1.6, 2.6, -3); S.add(new THREE.HemisphereLight(0xc4d0dc, 0x3a3e44, 1.7), key, rim, pivot);
  for (let i = 0; i < 2; i++) { const l = new THREE.PointLight(0xffa050, 0, 7, 1.6); S.add(l); lit.push(l); } // toujours deux : le nombre de lumières ne change pas, rien n'est recompilé
  const D = { ctx, scene: S, cam, t: 0, yaw: -0.25, spin: 0, drag: null, mesh: null, seen: [], view: [...DREAM.views.wide], goal: DREAM.views.wide, shift: 0, shiftT: 0, drop: 0, on: true, n: 0, turn: 0 };
  let raf = 0, t0 = 0, away = 0;

  const paint = () => { // une image, droit sur le canvas : ni post-traitement, ni ombre
    const w = r.domElement.width || 1, h = r.domElement.height || 1, a = uAsp.value = w / h, v = D.view, z = v[2] * (a < 1.2 ? 1.2 / a : 1); cam.aspect = a; cam.updateProjectionMatrix();
    cam.position.set(v[0] - D.shift, v[1] + 0.1 + Math.sin(D.t * 0.37) * 0.03, z); cam.lookAt(v[0] - D.shift, v[1], 0);
    r.setRenderTarget(null); r.toneMappingExposure = 1.15; r.info.reset(); r.clear(true, true, true); r.render(S, cam);
  };
  function step(dt) {
    D.t += dt; uT.value = D.t; const e = 1 - Math.exp(-2.6 * dt); for (let i = 0; i < 3; i++) D.view[i] += (D.goal[i] - D.view[i]) * e; D.shift += (D.shiftT - D.shift) * e;
    uPuff.value = Math.max(0, uPuff.value - dt * 1.5); D.spin *= Math.exp(-3 * dt); if (D.drag == null) { D.yaw += D.spin * dt; D.yaw += (Math.sin(D.t * 0.23) * 0.4 + Math.round(D.yaw / 6.2832) * 6.2832 - D.yaw) * Math.min(1, dt * 0.35); }
    const f = D.drop; uFall.value = ease(f * 1.6); away += ((D.seen.length ? 1 : 0) - away) * (1 - Math.exp(-2 * dt));
    pivot.rotation.set(-0.1 - f * f * 1.25, D.yaw, Math.sin(D.t * 0.31) * 0.05 + f * 0.5); pivot.position.set(Math.sin(D.t * 0.29) * 0.04, 0.05 + Math.sin(D.t * 0.61) * 0.045 - f * f * f * 3.4, -away * 1.7 - f * f * 1.4);
    const m = D.mesh; if (m) { m.userData.dream = { t: D.t, k: 1 + f * 0.6 }; undo(m); try { m.userData.tick(dt, m); } catch (x) { /* pose figée */ } m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); }
    let warm = 0; D.seen.forEach((o, i) => { o.t += dt; const k = o.out ? 1 - ease((o.t - o.out) / 0.9) : ease(o.t / 1.5), s = i ? 1 : -1, c = o.pick ? ease((o.t - o.out) / 0.9) : 0; o.k = k;
      o.group.position.set(s * DREAM.side * (1 - c), 0.02 + Math.sin(D.t * 0.5 + i * 2) * 0.03, -7 * (1 - k) * (o.pick ? 0 : 1) + c * 0.7); if (o.pick) o.group.scale.setScalar(1 + c * 0.25); o.tick(dt, D.t);
      const l = lit[i], w = o.warm ? 1 : 0; l.color.setHex(w ? 0xff9a48 : o.cold ? 0x9cc4ff : 0xdfe6ee); l.position.set(o.group.position.x + (w ? 0 : s * -0.35), w ? 0.75 : 1.9, o.group.position.z + (w ? 0.35 : 1.1)); l.intensity = k * (w ? 5 + Math.sin(D.t * 11) * 0.5 : 3.4); warm += w * k; });
    if (!D.seen.length) for (const l of lit) l.intensity *= Math.exp(-5 * dt); uWarm.value = Math.min(1, warm) * 0.7;
  }
  function frame(t) { if (!D.on) return; raf = requestAnimationFrame(frame); const dt = Math.min(0.05, t0 ? (t - t0) / 1000 : 0.016); t0 = t; D.turn += dt; if (ctx.lost) return; step(dt); for (const w of waits.splice(0)) if (D.turn < w[0]) waits.push(w); else w[1](); paint(); D.n++; }
  const waits = [], after = (s) => new Promise((ok) => waits.push([D.turn + s, ok])); // des secondes du rêve : un téléphone lent ne coupe pas une vision

  D.puff = (k = 1) => { uPuff.value = Math.max(uPuff.value, k); };
  D.look = (v) => { D.goal = DREAM.views[v] || DREAM.views.body; };
  D.hero = async (npc, ext) => { // un corps neuf remplace l'ancien quand il est prêt, dans la brume
    const n = D.bn = (D.bn | 0) + 1, m = buildEntityMesh(npc, { beast: false, ext, day: 1 }); Object.assign(m.userData, { auto: false, lodNear: true }); D.puff(0.85);
    const ok = await upgradeHuman(m).catch(() => false); if (!D.on || n !== D.bn) { freeBody(m); return false; }
    if (ok) m.userData.rig.play(m, 'idle'); if (D.mesh) freeBody(D.mesh); D.mesh = m; pivot.add(m); m.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = false; }); return true;
  };
  D.at = (bone, dx = 0, dy = 0) => { // place d'un os à l'écran (px CSS), null si le corps n'est pas là
    const m = D.mesh, R = m && m.userData.rig, b = R ? R.lods[R.cur].root.getObjectByName(bone) : null; if (!b) return null; b.getWorldPosition(V); V.x += dx; V.y += dy; V.project(cam);
    const c = r.domElement; return [(V.x + 1) / 2 * (c.clientWidth || innerWidth), (1 - V.y) / 2 * (c.clientHeight || innerHeight)];
  };
  D.omens = async (keys, salt) => { const L = await Promise.all(keys.map((k, i) => omenMesh(k, salt + i * 31).catch(() => null))); if (!D.on) { for (const o of L) if (o) o.dispose(); return; } D.look('omen'); D.seen = L.map((o) => Object.assign(o || { group: new THREE.Group(), tick: () => {}, dispose: () => {} }, { t: 0, out: 0, pick: 0 })); for (const o of D.seen) { o.group.position.z = -7; S.add(o.group); } await after(1.1); };
  D.take = async (i) => { const L = D.seen; L.forEach((o, j) => { o.out = o.t || 0.001; o.pick = j === i ? 1 : 0; }); await after(0.55); D.puff(1.2); await after(0.4); for (const o of L) o.dispose(); if (D.seen === L) D.seen = []; };
  D.fall = async () => { D.look('wide'); const m = D.mesh; if (m && m.userData.rig) m.userData.rig.play(m, 'fall_air'); const t1 = D.turn; while (D.on && D.turn - t1 < DREAM.fall) { D.drop = Math.min(1, (D.turn - t1) / DREAM.fall); await after(0); } };
  D.stop = () => { if (!D.on) return; D.on = false; ctx.dream = null; cancelAnimationFrame(raf); for (const w of waits.splice(0)) w[1](); for (const o of D.seen) o.dispose(); if (D.mesh) freeBody(D.mesh); D.mesh = null; D.seen = []; for (const o of own) o.dispose(); S.clear(); };
  raf = requestAnimationFrame(frame); ctx.dream = D;
  return D;
}
