// www/src/face_fx.js — Le visage vivant, branché sur le jeu (règles dans face_mood.js, dessin dans gfx_face.js). Chaque image, pour le héros
// et chaque habitant affiché à portée (ctx.npcLife.near) : l'expression voulue est relue dans son état trois fois par seconde, ou tout de suite
// si son geste change ; le visage y glisse en 0,2 à 0,5 s sans saut et revient plus lentement au calme ; par-dessus vivent le clignement
// irrégulier (plus fréquent sous l'émotion), la bouche qui articule (fermée, ouverte, arrondie), la mastication, et le regard par saccades.
// Au-delà de FACEFX.far, le visage repose : rien n'est calculé. Coût ~0,3 µs par visage et par image.
import { FACE, faceOf, faceMix, blinkAt, speakJaw, glanceAt } from './face_mood.js';
import { setFx } from './gfx_face.js';
import { poseFace } from './face_bones.js';

// far : distance (m) d'arrêt ; read : s entre lectures ; k, fast : glissement vers une émotion (0,2–0,4 s) ; slow : retour lent au calme (~0,9 s)
export const FACEFX = Object.freeze({ far: 18, read: 0.33, k: 7.5, fast: 14, slow: 2.6, hero: 4.5 });
const T = [0, 0, 0, 0, 0, 0, 0], G = [0, 0], O = { anim: '', mood: '', toHero: false, tone: '' }, OSC = { laugh: 9, chew: 5.5 };

// L'uniforme du visage d'un être : celui du corps affiché (chaque niveau de détail a ses matériaux, donc le sien).
const bodyOf = (u) => { const R = u && u.rig, L = R && R.lods[R.cur | 0]; return L ? L.root : null; };
export function fxOf(u) { const L = bodyOf(u), m = L && L.userData.mats, f = m && m[0] && m[0].userData.fx; return f ? f.value : null; }

function one(s, i, u, d2, dt, toHero) {
  const v = fxOf(u); if (!v) return 0;
  const F = u.fcx || (u.fcx = { e: FACE.calm.slice(), w: FACE.calm.slice(), next: 0, an: '', t: (i * 0.371) % 5, gz: 0, gx: 0, gy: 0, osc: 0, calm: 1, rest: 0, v: null });
  if (F.v !== v) { F.v = v; F.rest = 0; }
  if (d2 > FACEFX.far * FACEFX.far) { if (!F.rest) { F.rest = 1; for (let q = 0; q < 7; q++) F.e[q] = FACE.calm[q]; setFx(v, F.e); poseFace(bodyOf(u), F.e); } return 0; }
  F.rest = 0; F.t += dt;
  if ((F.next -= dt) <= 0 || u.anim !== F.an) {
    F.next = FACEFX.read; F.an = u.anim; O.anim = u.anim; O.mood = u.mood; O.toHero = toHero; O.tone = u.tkT > 0 ? u.fcTone : '';
    const L = faceOf(s, i, O); faceMix(F.w, L); F.osc = L.length ? OSC[L[0].k] || 0 : 0; F.calm = L.length === 0 ? 1 : 0;
  }
  const rate = F.calm ? FACEFX.slow : FACEFX.k, a = 1 - Math.exp(-rate * dt), b = 1 - Math.exp(-(F.calm ? FACEFX.slow * 1.4 : FACEFX.fast) * dt);
  for (let q = 0; q < 7; q++) { F.e[q] += (F.w[q] - F.e[q]) * (q === 2 || q === 4 ? b : a); T[q] = F.e[q]; }
  const awake = F.w[2] > 0.25;
  if (awake) {
    const emo = Math.min(1, (Math.abs(F.e[0]) + Math.abs(F.e[1]) + Math.abs(F.e[3]) + Math.abs(F.e[5])) * 0.45);
    const calm = Math.max(0.48, (F.e[2] < 0.65 ? 0.72 : 1) * (1 - 0.42 * emo));
    T[2] *= 1 - blinkAt(F.t, i, calm);
  }
  if (F.osc) T[4] *= 0.55 + 0.45 * Math.sin(F.t * F.osc * 2);
  else if (awake && (u.spk || u.talkT > 0)) {
    const j = speakJaw(F.t, i);
    if (j > 0.02) {
      T[4] = Math.max(T[4], j);
      const sh = speakJaw.shape(F.t, i);
      if (sh === 2) T[3] = Math.max(-1, T[3] - 0.34 * j);
      else if (sh === 1) T[3] = Math.min(1, T[3] + 0.14 * j);
    }
  }
  const gz = u.gz || 0, lead = Math.max(-1, Math.min(1, ((gz - F.gz) / Math.max(dt, 0.004)) * 0.3)); F.gz = gz;
  if (awake) { glanceAt(F.t, i, G); const c = Math.min(1, dt * 22); F.gx += (lead + (Math.abs(lead) < 0.15 ? G[0] : 0) - F.gx) * c; F.gy += (G[1] - F.gy) * c; }
  setFx(v, T, F.gx, F.gy); poseFace(bodyOf(u), T, F.gx, F.gy); return 1;
}

// Appel par image (render3d, après updateNpcLife qui remplit ctx.npcLife.near). Rend le nombre de visages animés.
export function stepFaces(ctx, s, p, dt) {
  const L = ctx.npcLife, near = L ? L.near : [], hm = ctx.entityMeshes.get(p.entityId), h2 = FACEFX.hero * FACEFX.hero; let n = 0;
  for (const e of near) { const u = e.mesh.userData; if (!u.beast && u.rig) n += one(s, e.i, u, e.d2, dt, u.tkT > 0 || (!!u.gaze && e.d2 < h2)); }
  if (hm && s.playerIdx >= 0) n += one(s, s.playerIdx, hm.userData, 0, dt, false);
  return n;
}
