// www/src/face_fx.js — Le visage vivant, branché sur le jeu (règles dans face_mood.js, dessin dans gfx_face.js). Chaque image, pour le héros
// et chaque habitant affiché à portée (ctx.npcLife.near) : l'expression voulue est relue dans son état trois fois par
// seconde, ou tout de suite si son geste change (un coup, un rire) ; le visage y glisse (sourcils et bouche en ~0,25 s, paupières et
// mâchoire plus vite) ; par-dessus vivent le clignement, la bouche qui parle (u.spk, u.talkT), la mastication, et le regard : les yeux
// devancent la tête qui tourne, puis se posent çà et là. Au-delà de FACEFX.far, le visage repose : rien n'est calculé.
// Rien n'est sauvé, rien ne passe par la simulation : coût mesuré ~0,3 µs par visage et par image.
import { FACE, faceOf, faceMix, blinkAt, speakJaw, glanceAt } from './face_mood.js';
import { setFx } from './gfx_face.js';

// far : distance (m) où l'on cesse d'animer ; read : secondes entre deux lectures de l'état ; k, fast : vitesses de glissement (1/s)
export const FACEFX = Object.freeze({ far: 18, read: 0.33, k: 8, fast: 20, hero: 4.5 });
const T = [0, 0, 0, 0, 0, 0, 0], G = [0, 0], O = { anim: '', mood: '', toHero: false, tone: '' }, OSC = { laugh: 9, chew: 5.5 };

// L'uniforme du visage d'un être : celui du corps affiché (chaque niveau de détail a ses matériaux, donc le sien).
export function fxOf(u) { const R = u && u.rig, L = R && R.lods[R.cur | 0], m = L && L.root && L.root.userData.mats, f = m && m[0] && m[0].userData.fx; return f ? f.value : null; }

function one(s, i, u, d2, dt, toHero) {
  const v = fxOf(u); if (!v) return 0;
  const F = u.fcx || (u.fcx = { e: FACE.calm.slice(), w: FACE.calm.slice(), next: 0, an: '', t: (i * 0.371) % 5, gz: 0, gx: 0, gy: 0, osc: 0, rest: 0, v: null });
  if (F.v !== v) { F.v = v; F.rest = 0; } // le corps a changé de niveau de détail : son autre visage est resté où on l'avait laissé
  if (d2 > FACEFX.far * FACEFX.far) { if (!F.rest) { F.rest = 1; for (let q = 0; q < 7; q++) F.e[q] = FACE.calm[q]; setFx(v, F.e); } return 0; }
  F.rest = 0; F.t += dt;
  if ((F.next -= dt) <= 0 || u.anim !== F.an) { // lecture de l'état : 3 fois par seconde, ou dès que le geste change
    F.next = FACEFX.read; F.an = u.anim; O.anim = u.anim; O.mood = u.mood; O.toHero = toHero; O.tone = u.tkT > 0 ? u.fcTone : '';
    const L = faceOf(s, i, O); faceMix(F.w, L); F.osc = L.length ? OSC[L[0].k] || 0 : 0;
  }
  const a = 1 - Math.exp(-FACEFX.k * dt), b = 1 - Math.exp(-FACEFX.fast * dt);
  for (let q = 0; q < 7; q++) { F.e[q] += (F.w[q] - F.e[q]) * (q === 2 || q === 4 ? b : a); T[q] = F.e[q]; }
  const awake = F.w[2] > 0.25;
  if (awake) T[2] *= 1 - blinkAt(F.t, i, F.e[2] > 1.2 ? 1.7 : F.e[2] < 0.7 ? 0.7 : 1); // les yeux écarquillés ne clignent guère, les yeux lourds souvent
  if (F.osc) T[4] *= 0.55 + 0.45 * Math.sin(F.t * F.osc * 2);
  else if (awake && (u.spk || u.talkT > 0)) T[4] = Math.max(T[4], speakJaw(F.t, i));
  const gz = u.gz || 0, lead = Math.max(-1, Math.min(1, ((gz - F.gz) / Math.max(dt, 0.004)) * 0.3)); F.gz = gz; // la tête tourne : les yeux y sont déjà
  if (awake) { glanceAt(F.t, i, G); const c = Math.min(1, dt * 14); F.gx += (lead + (Math.abs(lead) < 0.15 ? G[0] : 0) - F.gx) * c; F.gy += (G[1] - F.gy) * c; }
  setFx(v, T, F.gx, F.gy); return 1;
}

// Appel par image (render3d, après updateNpcLife qui remplit ctx.npcLife.near). Rend le nombre de visages animés.
export function stepFaces(ctx, s, p, dt) {
  const L = ctx.npcLife, near = L ? L.near : [], hm = ctx.entityMeshes.get(p.entityId), h2 = FACEFX.hero * FACEFX.hero; let n = 0;
  for (const e of near) { const u = e.mesh.userData; if (!u.beast && u.rig) n += one(s, e.i, u, e.d2, dt, u.tkT > 0 || (!!u.gaze && e.d2 < h2)); }
  if (hm && s.playerIdx >= 0) n += one(s, s.playerIdx, hm.userData, 0, dt, false);
  return n;
}
