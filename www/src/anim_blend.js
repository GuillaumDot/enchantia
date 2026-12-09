// www/src/anim_blend.js — Clips à clés (anim_clips.json + défauts), blending 120 ms, layering haut/bas du corps, impacts & morts directionnels, ressorts 1D.
import { GLOBAL_UNIFORMS } from './gfx_materials.js';

// Pose : 0 body.rx 1 body.rz 2 body.y 3 armL.rx 4 armL.rz 5 armR.rx 6 armR.rz 7 legL.rx 8 legR.rx 9 head.rx
const P = 10, BLEND_S = 0.12;
const J = { brx: 0, brz: 1, by: 2, alx: 3, alz: 4, arx: 5, arz: 6, llx: 7, lrx: 8, hx: 9 };
const k = (t, o) => [t, o];
// layer : lower (jambes + corps) | upper (bras) | full ; next = clip suivant à la fin (non bouclé)
export const DEFAULT_CLIPS = {
  idle: { layer: 'lower', loop: true, dur: 3, keys: [k(0, { by: 0 }), k(1.5, { by: 0.012, brx: 0.02 }), k(3, { by: 0 })] },
  walk: { layer: 'lower', loop: true, dur: 0.63, step: true, keys: [k(0, { llx: 0.6, lrx: -0.6, by: 0 }), k(0.16, { by: 0.04 }), k(0.315, { llx: -0.6, lrx: 0.6, by: 0 }), k(0.47, { by: 0.04 }), k(0.63, { llx: 0.6, lrx: -0.6, by: 0 })] },
  limp: { layer: 'lower', loop: true, dur: 0.9, step: true, keys: [k(0, { llx: 0.5, lrx: -0.2, brz: 0.08 }), k(0.3, { by: -0.05, brz: 0.14 }), k(0.45, { llx: -0.4, lrx: 0.15, brz: 0.02 }), k(0.9, { llx: 0.5, lrx: -0.2, brz: 0.08 })] },
  swing: { layer: 'upper', loop: true, dur: 0.63, keys: [k(0, { alx: -0.42, arx: 0.42 }), k(0.315, { alx: 0.42, arx: -0.42 }), k(0.63, { alx: -0.42, arx: 0.42 })] },
  hold_lantern: { layer: 'upper', loop: true, dur: 1, keys: [k(0, { alx: -1.1, alz: -0.15 }), k(1, { alx: -1.1, alz: -0.15 })] },
  guard: { layer: 'upper', loop: true, dur: 1, keys: [k(0, { alx: -1.2, arx: -1.0, arz: 0.3 }), k(1, { alx: -1.2, arx: -1.0, arz: 0.3 })] },
  parry: { layer: 'upper', dur: 0.35, next: 'guard', keys: [k(0, { arx: -1.0 }), k(0.12, { arx: -1.9, arz: 0.6 }), k(0.35, { arx: -1.0, arz: 0.3 })] },
  drink: { layer: 'upper', dur: 1.4, keys: [k(0, { arx: 0 }), k(0.4, { arx: -2.3, arz: 0.4, hx: -0.4 }), k(1.1, { arx: -2.3, arz: 0.4, hx: -0.4 }), k(1.4, { arx: 0 })] },
  cast: { layer: 'upper', dur: 0.6, keys: [k(0, { alx: 0, arx: 0 }), k(0.2, { alx: -1.7, arx: -1.7 }), k(0.45, { alx: -1.5, arx: -1.5 }), k(0.6, { alx: 0, arx: 0 })] },
  attack: { layer: 'upper', dur: 0.4, keys: [k(0, { arx: -0.4 }), k(0.12, { arx: -2.3, arz: 0.3, brx: -0.08 }), k(0.24, { arx: 0.5, brx: 0.12 }), k(0.4, { arx: 0 })] },
  flinch_front: { layer: 'full', dur: 0.3, keys: [k(0, {}), k(0.07, { brx: -0.3, hx: -0.3, alx: -0.4, arx: -0.4 }), k(0.3, {})] },
  flinch_back: { layer: 'full', dur: 0.3, keys: [k(0, {}), k(0.07, { brx: 0.3, hx: 0.25 }), k(0.3, {})] },
  flinch_side: { layer: 'full', dur: 0.3, keys: [k(0, {}), k(0.07, { brz: 0.32, alz: -0.5 }), k(0.3, {})] },
  death_fall_1: { layer: 'full', dur: 0.7, hold: true, keys: [k(0, {}), k(0.25, { brx: -0.6, llx: 0.4 }), k(0.7, { brx: -1.57, by: -0.6, alx: -2.6, arx: -2.4 })] },
  death_fall_2: { layer: 'full', dur: 0.7, hold: true, keys: [k(0, {}), k(0.3, { brx: 0.5, lrx: -0.4 }), k(0.7, { brx: 1.57, by: -0.6, alx: 0.3, arx: 0.2 })] },
  death_fall_3: { layer: 'full', dur: 0.8, hold: true, keys: [k(0, {}), k(0.3, { brz: 0.6, llx: 0.3 }), k(0.8, { brz: 1.5, by: -0.55, alz: -1.2 })] },
  wake: { layer: 'full', dur: 2.5, keys: [k(0, { brx: -1.57, by: -0.6 }), k(1.4, { brx: -0.7, by: -0.3, llx: 1.2, lrx: 1.2 }), k(2.5, {})] }
};
const CLIPS = { ...DEFAULT_CLIPS };
export const ANIM_HOOKS = { footstep: null }; // audio.js : playSurfaceFootstep(mesh)
const ALIAS = { idle: ['idle', null], walk: ['walk', 'swing'], limp: ['limp', 'swing'], hit: ['flinch_front', null], die: ['death_fall_1', null] };

export function hasClip(name) { return !!CLIPS[name]; }

export function loadAnimClips() { // www/assets/anim_clips.json -> fusion (fallback intégré)
  if (typeof fetch === 'undefined') return Promise.resolve(0);
  return fetch('./assets/anim_clips.json').then((r) => (r.ok ? r.json() : null)).then((j) => {
    const c = j && (j.clips || j); let n = 0;
    if (c) for (const name in c) if (Array.isArray(c[name].keys)) { CLIPS[name] = c[name]; n++; }
    return n;
  }).catch(() => 0);
}

function sample(clip, t, out) { // interpolation linéaire entre clés (clé absente = 0)
  const ks = clip.keys, n = ks.length;
  let tt = clip.loop ? t % clip.dur : Math.min(t, clip.dur), i = 0;
  while (i < n - 2 && ks[i + 1][0] <= tt) i++;
  const a = ks[i], b = ks[Math.min(i + 1, n - 1)], span = b[0] - a[0], f = span > 0 ? Math.min(1, (tt - a[0]) / span) : 1, s = f * f * (3 - 2 * f);
  for (const name in J) { const va = a[1][name] || 0, vb = b[1][name] || 0; out[J[name]] = va + (vb - va) * s; }
  return out;
}

export function createAnimState() {
  return { lower: 'idle', upper: null, full: null, tl: 0, tu: 0, tf: 0, blend: 1, from: new Float32Array(P), cur: new Float32Array(P), tmp: new Float32Array(P), up: new Float32Array(P),
    springA: 0, springV: 0, lastX: 0, lastZ: 0, velX: 0, velZ: 0, stepPhase: 0 };
}

export function setClip(st, name, dirAngle) { // dirAngle : angle de l'attaque relatif à l'entité (rad), pour impacts/morts
  if (name === 'hit' && dirAngle !== undefined) { const a = Math.abs(dirAngle); name = a < 0.9 ? 'flinch_front' : a > 2.3 ? 'flinch_back' : 'flinch_side'; }
  else if (name === 'die' && dirAngle !== undefined) { const a = Math.abs(dirAngle); name = a < 0.9 ? 'death_fall_1' : a > 2.3 ? 'death_fall_2' : 'death_fall_3'; }
  const al = ALIAS[name];
  if (al && !st.full && st.lower === al[0] && (name === 'walk' || name === 'idle' || name === 'limp')) return name; // déjà en cours : pas de reset
  const c0 = !al && CLIPS[name]; if (c0 && c0.loop && !st.full && (st.lower === name || st.upper === name)) return name; // boucle déjà en cours
  st.from.set(st.cur); st.blend = 0; // blending doux depuis la pose courante
  if (al) { st.full = al[0] === 'idle' || al[0] === 'walk' || al[0] === 'limp' ? null : al[0]; if (!st.full) { st.lower = al[0]; st.upper = al[1]; st.tl = 0; } else st.tf = 0; }
  else { const c = CLIPS[name]; if (!c) return null; if (c.layer === 'upper') { st.upper = name; st.tu = 0; } else if (c.layer === 'lower') { st.lower = name; st.tl = 0; } else { st.full = name; st.tf = 0; } }
  return name;
}

export function evalPose(st, dt, onStep) { // layering : bas du corps + haut du corps superposé, ou clip complet
  st.tl += dt; st.tu += dt; st.tf += dt;
  const out = st.tmp, lo = CLIPS[st.lower] || CLIPS.idle;
  if (st.full && CLIPS[st.full]) {
    const c = CLIPS[st.full]; sample(c, st.tf, out);
    if (st.tf >= c.dur && !c.hold) { st.from.set(out); st.blend = 0; st.full = c.next || null; st.tf = 0; }
  } else {
    sample(lo, st.tl, out);
    if (lo.step && onStep) { const ph = Math.floor((st.tl % lo.dur) / (lo.dur / 2)); if (ph !== st.stepPhase) { st.stepPhase = ph; onStep(ph); } }
    const uc = st.upper && CLIPS[st.upper];
    if (uc) {
      sample(uc, st.tu, st.up);
      for (let i = 3; i < 7; i++) out[i] = st.up[i]; out[9] += st.up[9]; out[0] += st.up[0]; out[1] += st.up[1];
      if (!uc.loop && st.tu >= uc.dur) { st.upper = uc.next || (st.lower === 'idle' ? null : 'swing'); st.tu = 0; }
    }
  }
  st.blend = Math.min(1, st.blend + dt / BLEND_S);
  const b = st.blend * st.blend * (3 - 2 * st.blend);
  for (let i = 0; i < P; i++) st.cur[i] = st.from[i] + (out[i] - st.from[i]) * b;
  return st.cur;
}

export function stepSpring(st, dt, px, pz) { // balancement amorti (lanterne, enseigne, bannière) : ressort 1D vitesse + vent
  const vx = (px - st.lastX) / Math.max(dt, 1e-3), vz = (pz - st.lastZ) / Math.max(dt, 1e-3);
  const ax = vx - st.velX, az = vz - st.velZ; st.velX = vx; st.velZ = vz; st.lastX = px; st.lastZ = pz;
  const w = GLOBAL_UNIFORMS.uWindVec.value, target = (w.x + w.y) * 0.12;
  const force = -(st.springA - target) * 38 - st.springV * 4.5 - (Math.abs(ax) + Math.abs(az) > 40 ? 0 : (ax + az) * 0.02);
  st.springV += force * dt; st.springA += st.springV * dt;
  st.springA = Math.max(-0.9, Math.min(0.9, st.springA));
  return st.springA;
}
