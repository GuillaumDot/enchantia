// www/src/audio_voice.js — Synthèse des mimiques des PNJ (voice_mimic.js) : une seule chaîne de nœuds par réplique, automatisée
// syllabe par syllabe. Source glottale (dent de scie) + souffle (bruit), trois formants qui glissent d'une voyelle à l'autre, voie du
// nez pour « m », « n » et les voyelles nasales, consonnes en petits bruits (plosives, sifflantes, r roulé). Le timbre vient du
// locuteur (hauteur, taille du conduit vocal, éraillement, souffle), la couleur de l'émotion et la force de la voix (chuchotement…cri) :
// un cri monte et s'ouvre, un chuchotement perd sa voix. say(A, app, idx, clé|texte, niveau) la place dans le monde (audio_space).
// Vraies voix d'abord : la réplique est découpée en phrases (voice_lines.planOf), chacune dite par le comédien de l'habitant (voice_bank)
// à travers son gosier à lui (voice_id) ; la synthèse ne sert plus qu'en repli, tant que rien n'est décodé.
import { MIMICS, VOWELS, LEVELS, EMOTE, mimicFor, babbleOf, voiceOf } from './voice_mimic.js';
import { spatialIn, moveSpatial, audible, SP } from './audio_space.js';
import { getNpc } from './state.js';
import { roomAt } from './interiors.js';
import { voiceIdOf, bodyVoice } from './voice_id.js';
import { planOf, WORDLESS } from './voice_lines.js';
import { phraseOf, cryOf } from './voice_bank.js';

const CN = { p: [900, 0.012], b: [500, 0.01], t: [3800, 0.012], d: [2600, 0.01], k: [1900, 0.016], g: [1300, 0.012], s: [6200, 0.11], ch: [3200, 0.12], f: [4500, 0.09], r: [300, 0.05] };
const VO = {}, LAST = new Map(), LIVE = [], N = {}, H = {};

function burst(c, A, dest, t, f, dur, vol) { // consonne : bruit filtré court
  const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = A.noise; b.type = f > 2500 ? 'highpass' : 'bandpass'; b.frequency.value = f; b.Q.value = 1.2;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.01, dur * 0.3)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(b); b.connect(g); g.connect(dest); s.start(t, (t * 3.7) % 0.8); s.stop(t + dur + 0.02);
}

// Prononce une suite de syllabes avec le timbre v. o = { emo, level ('talk'…), whisper, t (début) }. Retourne la durée en secondes.
export function speak(A, dest, v, syl, o = {}) {
  const c = A.ctx; if (!c || !A.noise || !syl || !syl.length) return 0;
  const E = EMOTE[o.emo] || EMOTE[''], lv = LEVELS[o.level] || LEVELS.talk, shout = Math.max(0, lv - 0.9), wh = o.whisper || o.level === 'whisper' ? 1 : 0;
  const t0 = o.t || c.currentTime + 0.02, fs = v.fs * (1 + shout * 0.12), pitch = v.f0 * E[0] * (1 + shout * 0.25), rng = E[1], rate = v.rate * E[2];
  const src = c.createOscillator(), nz = c.createBufferSource(), vg = c.createGain(), bg = c.createGain(), env = c.createGain(), nas = c.createBiquadFilter(), ng = c.createGain(), oral = c.createGain();
  src.type = 'sawtooth'; nz.buffer = A.noise; nz.loop = true; nas.type = 'lowpass'; nas.frequency.value = 380; nas.Q.value = 2;
  vg.gain.value = wh ? 0.02 : 1; bg.gain.value = wh ? 3 : v.breath + E[4] + (lv < 0.6 ? 0.1 : 0);
  src.connect(vg); nz.connect(bg); vg.connect(oral); bg.connect(oral); vg.connect(nas); nas.connect(ng); ng.connect(env); env.connect(dest);
  const F = [0, 1, 2].map((k) => { const b = c.createBiquadFilter(), g = c.createGain(); b.type = 'bandpass'; b.Q.value = [7, 11, 13][k]; g.gain.value = [4, 2.4, 1.3][k] * (1 + (k === 0 ? v.str * 0.2 : 0)); oral.connect(b); b.connect(g); g.connect(env); return b; });
  if (v.rasp || E[5]) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = v.rasp > E[5] * 10 ? pitch * 0.5 : 6.5; lg.gain.value = pitch * Math.max(E[5], v.rasp * 0.04); l.connect(lg); lg.connect(src.frequency); l.start(t0); l.stop(t0 + 4); }
  env.gain.setValueAtTime(0.0001, t0);
  let t = t0;
  for (let i = 0; i < syl.length; i++) {
    const [on, vw, ms, p0, p1, force] = syl[i], d = ms / 1000 * rate, V = VOWELS[vw] || VOWELS.a, nasal = V[3] || 0, unv = vw === '-', amp = 0.22 * force * lv * v.gain * E[3];
    const jit = 1 + ((i * 0.37) % 1 - 0.5) * v.jit * 2, a0 = 1 + (p0 - 1) * rng, a1 = 1 + (p1 - 1) * rng;
    if (on === 'h' || unv) { bg.gain.setValueAtTime(wh || unv ? 3 : 1.6, t); bg.gain.setTargetAtTime(wh || unv ? 3 : v.breath + E[4], t + 0.06, 0.03); } // souffle : bruit fort dans les formants
    else if (CN[on]) { const [f, cd] = CN[on]; burst(c, A, env, t, f * (on === 'r' ? 1 : fs), cd * rate, amp * (on === 's' || on === 'ch' || on === 'f' ? 0.9 : 1.4)); t += cd * rate * (on === 's' || on === 'ch' || on === 'f' ? 1 : 0.6); }
    src.frequency.setValueAtTime(pitch * a0 * jit, t); src.frequency.linearRampToValueAtTime(pitch * a1 * jit, t + d);
    for (let k = 0; k < 3; k++) F[k].frequency.setTargetAtTime(V[k] * fs * (k === 0 ? 1 + shout * 0.15 : 1), t, on === 'l' ? 0.04 : 0.015);
    oral.gain.setTargetAtTime(1 - nasal, t, 0.01); ng.gain.setTargetAtTime(nasal * 1.3, t, 0.01);
    vg.gain.setTargetAtTime(unv || wh ? 0.02 : 1, t, 0.01);
    env.gain.setTargetAtTime(amp, t, 0.012); env.gain.setTargetAtTime(0.0001, t + d - 0.03, 0.025);
    t += d + (i < syl.length - 1 ? 0.04 * rate : 0);
  }
  src.start(t0); nz.start(t0, (t0 * 1.3) % 0.7); src.stop(t + 0.1); nz.stop(t + 0.1);
  return t - t0 + 0.1;
}

const BODY = [], SHOUT = /^(alarm|halt|fear)$/;
const free = (now) => { for (let k = LIVE.length - 1; k >= 0; k--) if (LIVE[k].end < now) LIVE.splice(k, 1); return LIVE.length; };
function lay(A, out, L, t) { // pose les phrases l'une après l'autre, avec leurs respirations ; rend la fin
  const c = A.ctx;
  for (const r of L.parts) {
    const at = t += r.gap, go = (buf) => { // redite à part (voice_job.js) : elle part dès qu'elle revient, à l'heure dite ou à peine après ; plus d'une seconde de retard : on la passe
      if (L.cut || c.currentTime > at + 1) return; const b = c.createBufferSource(), g = c.createGain(); b.buffer = buf; if (r.rate !== 1) b.playbackRate.value = r.rate; g.gain.value = r.gain;
      b.connect(g); g.connect(out); b.start(Math.max(at, c.currentTime)); L.src.push(b);
    };
    if (r.ready) r.ready(go); else go(r.buf); t += r.dur;
  }
  return t;
}

// Un habitant parle : clé de mimique ('ask', 'laugh'…), ou texte (dit phrase à phrase, dans son parler), au niveau donné.
// Limites : 1 réplique par habitant toutes les 1,4 s, 3 voix à la fois, 30 m d'écoute ; o.cut (dialogue) : il s'interrompt pour dire la suivante
// et passe toujours. o.most : phrases au plus. Retourne la durée (0 : rien dit).
export function say(A, app, idx, what, level = 'talk', o = {}) {
  if (!A || !A.ctx || A.ctx.state !== 'running' || !app || idx < 0) return 0;
  const s = app.state, now = A.ctx.currentTime, n = getNpc(s, idx, N), m = !(n.bitFlags & 256) && app.ctx && app.ctx.entityMeshes.get(n.entityId); // une bête n'a pas de voix humaine
  if (o.cut) hush(A, idx);
  if (!m || (!o.cut && (free(now) >= 3 || now - (LAST.get(idx) || -9) < 1.4 || LIVE.some((l) => l.idx === idx)))) return 0;
  if (Math.hypot(m.position.x - (A.lx || 0), m.position.z - (A.lz || 0)) > 30) return 0;
  voiceOf(s, idx, VO); const emo = o.emo !== undefined ? o.emo : VO.emo, key = MIMICS[what] || WORDLESS[what] ? what : mimicFor(what, emo), v = voiceIdOf(s, idx), body = bodyVoice(getNpc(s, idx, N), BODY);
  const lvl = o.whisper ? 'whisper' : level === 'auto' ? (SHOUT.test(key) ? 'shout' : key === 'greet' || key === 'call' ? 'call' : 'talk') : level, L = { idx, end: 0, src: [], parts: [], ch: null, vol: lvl === 'whisper' ? 0.5 : lvl === 'shout' ? 1 : lvl === 'call' ? 0.9 : 0.75, m };
  for (const p of planOf(what, { emo, level: o.whisper ? 'whisper' : level, most: o.most || (o.cut ? 4 : 2) })) { const r = phraseOf(A, v, p, body); if (r) L.parts.push({ ...r, gap: p.gap * v.pause }); else if (!L.parts.length) break; }
  if (!L.parts.length && WORDLESS[key] && !MIMICS[key]) return 0; // un ronflement, une toux pas encore décodés : rien, pas de babil
  const h = getNpc(s, s.playerIdx, H), up = idx !== s.playerIdx && roomAt.apart(n.gridX, n.gridY, h.gridX, h.gridY); if (!audible(m.position.x, m.position.z, L.vol)) return 0; // trop loin, muré, couvert par la pluie : rien à dire au téléphone
  SP.key = 'vo_'; SP.cap = 0; if (up) SP.from = [n.gridX, n.gridY]; L.ch = spatialIn(A, A.sfx, m.position.x, 1.6 * (v.kid ? 0.7 : 1), m.position.z, L.vol, true, lvl === 'shout' ? 1 : 2, L.vol); // un plancher entre eux : des mots sourds (hearing.soundPath, case repliée) ; un cri d'alarme se montre en danger
  const d = L.parts.length ? lay(A, L.ch.in, L, now + 0.02) - now : speak(A, L.ch.in, Object.assign(VO.v, { f0: v.f0, fs: (v.sex ? 1.15 : 1) * v.fm }), key && MIMICS[key] ? MIMICS[key] : babbleOf(what, (s.seed | 0) + idx), { emo, level: lvl, whisper: o.whisper });
  L.end = now + d; LAST.set(idx, now); LIVE.push(L); if (LAST.size > 256) LAST.clear(); say.n[L.parts.length ? 0 : 1]++;
  return d;
}
say.n = [0, 0]; // répliques dites par un comédien, répliques en voix de synthèse (comédien pas encore décodé) : tools/pw/audio.mjs --voices
say.key = (what, emo) => (MIMICS[what] ? what : mimicFor(what, emo) || 'chat');

// Il se tait : sa voix s'éteint en 80 ms (réplique passée, dialogue fermé, mort).
export function hush(A, idx) {
  for (let k = LIVE.length - 1; k >= 0; k--) { const l = LIVE[k]; if (l.idx !== idx) continue; l.cut = true; const t = A.ctx.currentTime, g = l.ch && l.ch.in.gain; LIVE.splice(k, 1); if (!g) continue;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + 0.08); for (const b of l.src) { try { b.stop(t + 0.1); } catch (e) { /* déjà fini */ } } }
}

// Un son sans mots (douleur, effort, dernier cri, rire, toux…), à la voix de l'habitant idx. 0 : pas encore décodé (audio_fx prend un repli).
export function cry(A, s, idx, kind, x, y, z, vol = 1, danger = true) {
  if (!A || !A.ctx || A.ctx.state !== 'running') return 0;
  const n = getNpc(s, idx, N), v = voiceIdOf(s, idx), shout = kind === 'alert', r = shout ? phraseOf(A, v, planOf('halt')[0], null) : cryOf(A, v, kind, '', 'talk', bodyVoice(n, BODY)); if (!r) return 0;
  hush(A, idx); SP.key = 'vo_'; const L = { idx, end: 0, src: [], parts: [{ ...r, gap: 0 }], ch: null, vol, m: null }; L.ch = spatialIn(A, A.sfx, x, y, z, vol, true, danger ? 1 : 2, vol);
  const now = A.ctx.currentTime, d = lay(A, L.ch.in, L, now + 0.005) - now; L.end = now + d; LIVE.push(L); return d;
}

// 4 Hz : la voix suit celui qui marche en parlant.
export function followVoices(A) {
  if (!A || !A.ctx) return 0; free(A.ctx.currentTime);
  for (const l of LIVE) if (l.m && l.ch && l.ch.p) moveSpatial(l.ch, l.m.position.x, 1.6, l.m.position.z, l.vol);
  return LIVE.length;
}
