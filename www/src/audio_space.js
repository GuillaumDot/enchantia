// www/src/audio_space.js — Son 3D « surround » : chaque son posé dans le monde passe par la même chaîne. Panoramique HRTF (casque :
// devant, derrière, gauche, droite se distinguent), distance réelle depuis la tête du héros, air qui mange les aigus avec la distance,
// murs, portes, planchers qui étouffent et bruit qui couvre (hearing.js : un son qui n'arrive pas au héros ne se joue pas), vent qui porte ou retient, et envoi vers la réverbération du lieu où l'on se tient
// (deux convolueurs en fondu enchaîné, réponses impulsionnelles générées, sans fichier). Réglage « Son 3D » : HRTF ou panoramique simple.
import { occlusion, windCarry, envAt, SPACES } from './audio_env.js';
import { heardOut, HEARD } from './heard.js'; import { heroHears } from './hearing.js';
import { shapeOf } from './audio_eav5.js';

export const SP = { key: '', cap: 0, hrtf: true, grid: null, lx: 0, lz: 0, gy: 0, wind: null, wet: 0.08, env: '', verb: null, info: {}, t: 0, range: -1, s: null, cover: 0, from: null }; // range : rayon de la bulle d'écoute du héros (m, audio_ear.js) ; -1 : pas de bulle ; s, cover : l'état et le bruit qui couvre (audio_ear.js) ; from : case vraie de la source quand elle est à un autre niveau (posé avant spatialIn)
const IR = new Map(); // lieu -> AudioBuffer (3 au plus)

// Réponse impulsionnelle stéréo : bruit décorrélé qui chute de 60 dB en rt secondes, aigus amortis avec le temps, réflexions premières.
export function buildIR(c, P, seed = 0x5eed) {
  const sr = c.sampleRate, pre = Math.round(P.pre * sr / 1000), last = P.er.length ? P.er[P.er.length - 1][0] : 0;
  const len = pre + Math.ceil(sr * (P.rt + last / 1000 + 0.05)), b = c.createBuffer(2, len, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch); let h = (seed + ch * 0x9e3779b9) | 0, y = 0;
    for (let i = pre; i < len; i++) {
      h = Math.imul(h ^ (h >>> 15), 2246822519); h ^= h >>> 13; const n = ((h >>> 0) / 4294967296) * 2 - 1, t = (i - pre) / sr;
      const fc = P.damp * (1 - 0.7 * Math.min(1, t / P.rt)), a = 1 - Math.exp(-6.283 * fc / sr); y += a * (n - y);
      d[i] = y * Math.pow(10, -3 * t / P.rt);
    }
    for (const [ms, g] of P.er) { const k = pre + Math.round((ms + ch * 0.7) * sr / 1000); if (k < len) d[k] += g * ((ms * 7 + ch) % 3 ? 1 : -1) * 3; }
  }
  return b;
}
function irOf(c, key) {
  let b = IR.get(key); if (b) return b;
  b = buildIR(c, SPACES[key] || SPACES.open); IR.set(key, b);
  if (IR.size > 3) for (const k of IR.keys()) if (k !== key && k !== SP.env) { IR.delete(k); break; }
  return b;
}

// Réverbération du monde : entrée unique (SP.verb.in), deux convolueurs en fondu, sortie vers dest. Retourne l'objet.
export function installReverb(A, dest) {
  const c = A.ctx, mk = () => { const cv = c.createConvolver(), g = c.createGain(); g.gain.value = 0; cv.connect(g); g.connect(dest); return { cv, g, on: false }; };
  const v = SP.verb = { in: c.createGain(), a: mk(), b: mk(), cur: null, t: 0 };
  return v;
}

// Change le lieu sonore : la réponse du nouveau lieu entre dans le convolueur libre, fondu 1,5 s, l'ancien est débranché ensuite.
export function setSpaceEnv(A, key) {
  const v = SP.verb; if (!v || !A.ctx || key === SP.env) return false;
  const c = A.ctx, t = c.currentTime, nxt = v.cur === v.a ? v.b : v.a, old = v.cur, P = SPACES[key] || SPACES.open;
  SP.env = key; SP.wet = P.wet;
  nxt.cv.buffer = irOf(c, key); if (!nxt.on) { v.in.connect(nxt.cv); nxt.on = true; }
  nxt.g.gain.cancelScheduledValues(t); nxt.g.gain.setValueAtTime(nxt.g.gain.value, t); nxt.g.gain.linearRampToValueAtTime(1, t + 1.5);
  if (old) { old.g.gain.cancelScheduledValues(t); old.g.gain.setValueAtTime(old.g.gain.value, t); old.g.gain.linearRampToValueAtTime(0, t + 1.5);
    setTimeout(() => { if (v.cur !== old && old.on) { try { v.in.disconnect(old.cv); } catch (e) { /* déjà débranché */ } old.on = false; } }, 1700); } // un seul convolueur actif au repos
  v.cur = nxt;
  return true;
}

// Chaîne d'un son posé en (x, y, z) mètres : entrée -> passe-bas (air, mur, vent) -> panoramique 3D -> dest, + envoi réverbération.
// keep : rend { in, p, lp, w } pour déplacer une source qui dure (moveSpatial) ; sinon l'entrée seule. kind : famille du son à montrer
// (heard.js : 0 pas/geste, 1 danger, 2 voix ; -1 ambiance) et loud son niveau propre : hors de la bulle d'écoute du héros, toujours en
// surround mais très atténué et sourd (heardOut) ; spatialIn.heard (vfx_heard.js) en dessine l'onde.
export function spatialIn(A, dest, x, y, z, vol = 1, keep = false, kind = -1, loud = 1) {
  const c = A.ctx, g = c.createGain(), lp = c.createBiquadFilter(), p = c.createPanner(), ch = { in: g, p, lp, w: null };
  p.panningModel = SP.hrtf ? 'HRTF' : 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = 2.5; p.rolloffFactor = 1; p.maxDistance = 90;
  if (SP.key) { const r = shapeOf(SP.key); p.refDistance = r[0]; p.rolloffFactor = r[1]; SP.key = ''; } // voix, grosses bêtes, pas : leur propre portée (audio_eav5.shapeOf, posé par audio.voice)
  if (SP.cap) { ch.cap = SP.cap; lp.Q.value = -3; SP.cap = 0; } // aigus plafonnés (audio_soft.mixOf, posé par audio.voice), sans bosse de résonance
  lp.type = 'lowpass'; g.gain.value = vol; g.connect(lp); lp.connect(p); p.connect(dest);
  if (SP.verb) { ch.w = c.createGain(); g.connect(ch.w); ch.w.connect(SP.verb.in); }
  if (!Number.isFinite(x + y + z)) { x = SP.lx; y = 0; z = SP.lz; }
  ch.loud = loud === 1 ? vol : loud; ch.from = SP.from; SP.from = null;
  const occ = moveSpatial(ch, x, y, z, vol, true);
  if (kind >= 0 && ch.k > 0 && spatialIn.heard) spatialIn.heard(x, z, A.lx ?? SP.lx, A.lz ?? SP.lz, loud * g.gain.value / (vol || 1), occ, kind); // ce que le héros entend se voit
  return keep ? ch : g;
}

// Le héros entend-il ce bruit ? null : pas d'état (bancs, aperçu de voix), l'ancienne occlusion suffit.
const judge = (x, z, loud, from) => (SP.s && SP.s.grid && SP.s.grid === SP.grid ? heroHears(SP.s, from ? from[0] : x / 2, from ? from[1] : z / 2, loud, SP) : null);
const edge = (H, loud) => { const raw = loud * H.gain * Math.min(1, 2.5 / Math.max(2.5, H.d)) * (SP.range < 0 ? 1 : 1 - (1 - HEARD.out[0]) * heardOut(H.d, SP.range)); return raw > 0 ? H.k / raw : 0; }; // 0 couvert, 1 net : il sort du fond sans surgir
// À demander avant de jouer un bruit de force loud en (x, z) mètres : faux, rien à créer (ni nœud, ni voix prise aux bruits qu'il entend).
export function audible(x, z, loud = 1) { const H = Number.isFinite(x + z) ? judge(x, z, loud, null) : null; return !H || H.k > 0; }

// Replace une source : distance, occlusion, vent et bulle d'écoute recalculés (une source qui dure : 4 fois par seconde au plus).
export function moveSpatial(ch, x, y, z, vol = 1, now = false) {
  if (!Number.isFinite(x + y + z)) { x = SP.lx; y = 0; z = SP.lz; if (!Number.isFinite(x + z)) return 0; } // position invalide : chez l'auditeur, jamais une exception en pleine image (un AudioParam refuse le non fini)
  const p = ch.p, d = Math.hypot(x - SP.lx, z - SP.lz), H = judge(x, z, ch.loud ?? vol, ch.from), occ = H ? H.occ : SP.grid && d > 3 ? occlusion(SP.grid, SP.lx / 2, SP.lz / 2, x / 2, z / 2) : 0;
  ch.k = H ? H.k : 1; const g = H ? H.gain * edge(H, ch.loud ?? vol) : 1 - 0.45 * occ;
  const wc = d > 8 ? windCarry(SP.wind, x, z, SP.lx, SP.lz) : 0, o = SP.range < 0 ? 0 : heardOut(d, SP.range); // hors de la bulle d'écoute
  const f1 = Math.min(18000 / (1 + d * 0.05) * (1 + 0.3 * wc), H ? H.hz : 9000 * (1 - occ) + 650), f0 = ch.cap ? Math.min(f1, ch.cap) : f1, f = o ? f0 + (Math.min(f0, HEARD.out[1]) - f0) * o : f0;
  const yy = Math.max(0, Math.min(8, y > SP.gy + 0.05 ? y - SP.gy : y)); // hauteur au-dessus du sol de l'auditeur (relief : SP.gy)
  if (now || !p.positionX.setTargetAtTime) { p.positionX.value = x; p.positionY.value = yy; p.positionZ.value = z; ch.lp.frequency.value = f; }
  else { const t = p.context.currentTime; p.positionX.setTargetAtTime(x, t, 0.08); p.positionY.value = yy; p.positionZ.setTargetAtTime(z, t, 0.08); ch.lp.frequency.setTargetAtTime(f, t, 0.15); }
  ch.in.gain.value = vol * g * Math.max(0.55, 1 + 0.35 * wc) * (1 - (1 - HEARD.out[0]) * o);
  if (ch.w) ch.w.gain.value = SP.wet * (0.45 + Math.min(1, d / 24) * 0.8) * (1 + occ * 0.6); // plus loin, plus de salle que de son direct
  return occ;
}

// 4 Hz : position de l'oreille (mètres), vent, lieu sonore (lu 1 fois par seconde). Retourne le lieu courant.
export function stepSpace(A, grid, lx, lz, wind, dt) {
  SP.grid = grid; SP.lx = lx; SP.lz = lz; SP.wind = wind; SP.gy = +A.gy || 0; SP.t -= dt; // A.gy : sol sous le héros (relief continu, PR 89)
  if (SP.t <= 0 && grid) { SP.t = 1; envAt(grid, lx / 2, lz / 2, SP.info); setSpaceEnv(A, SP.info.env); }
  return SP.env;
}
