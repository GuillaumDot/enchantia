// www/src/voice_bank.js — Les voix en mémoire : banques de phrases des comédiens (vp_*, voice_banks.js) et sons sans mots (vo_*), analysées
// une fois au décodage (voice_tract.tractOf, ~2,5 ms par seconde de voix), puis redites au gosier de chacun (revoice, ~1 ms/s) et gardées un
// moment. Seules les voix des gens proches sont chargées : au plus KEEP comédiens, rendus quand personne n'en a plus besoin ; le tampon
// décodé en 44 kHz est lâché dès l'analyse. Une voix pas encore là emprunte un comédien déjà prêt du même sexe : le gosier, lui, reste le sien.
import { tractOf, revoice, whisper } from './voice_tract.js';
import { BANKS, CRIES } from './voice_banks.js';
import { voiceIdOf, tractFor } from './voice_id.js';
import { WORDLESS, pickTake } from './voice_lines.js';
import { getNpc } from './state.js';

export const VB = { tr: new Map(), out: new Map(), sec: 0, banks: new Map(), use: new Map(), q: [], t: 0, n: 0, cries: false };
const KEEP = 7, IDLE = 45, OUT_S = 70, NEAR = 26, N = {}, ORDER = ['greet', 'chat', 'ask', 'yes', 'no', 'long', 'call', 'alarm'], url = (k) => `./audio/${k}.mp3`;
const FIRST = ['pain', 'effort', 'attack', 'death', 'laugh', 'cough', 'fear', 'sigh']; // d'avance : ce qui ne peut pas attendre un décodage

// Analyse d'un fichier (null : pas encore décodé, il se charge). Un tampon sans échantillons (tests) est joué tel quel.
export function tractAt(A, key) {
  const got = VB.tr.get(key); if (got) return got;
  const u = url(key), b = A.buf && A.buf.get(u); if (!b) { if (A.load && A.buf && !A.buf.has(u)) A.load(u); return null; }
  if (!b.duration) return null;
  const T = b.getChannelData ? tractOf(b.getChannelData(0), b.sampleRate) : { raw: b, f0: 0, dur: b.duration };
  VB.tr.set(key, T); if (!T.raw) A.buf.delete(u);
  return T;
}

const rms = (x) => { let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * x[i]; return Math.sqrt(s / (x.length || 1)); };
// La prise key redite avec le réglage o (tractFor) : { buf, dur, rate }. Même niveau que l'original, quel que soit le gosier.
export function redite(A, key, o, soft) {
  const T = tractAt(A, key); if (!T) return null;
  if (T.raw) return { buf: T.raw, dur: T.dur / o.rate, rate: o.rate };
  const tag = `${key}|${o.pitch.toFixed(2)}|${o.formant.toFixed(2)}|${o.rate.toFixed(2)}|${o.range.toFixed(1)}|${o.rasp.toFixed(1)}|${o.breath.toFixed(1)}|${o.tilt.toFixed(1)}|${o.trem.toFixed(2)}|${o.bend}|${soft ? 1 : 0}`, had = VB.out.get(tag);
  if (had) { VB.out.delete(tag); VB.out.set(tag, had); return had; }
  let y = revoice(T, o); if (soft) y = whisper(y, T.sr, o.seed);
  const g = Math.min(3, rms(T.x) * (soft ? 0.5 : 1) / (rms(y) + 1e-6)); let pk = 0; for (let i = 0; i < y.length; i++) { y[i] *= g; if (Math.abs(y[i]) > pk) pk = Math.abs(y[i]); }
  if (pk > 0.97) for (let i = 0; i < y.length; i++) y[i] *= 0.97 / pk;
  const buf = A.ctx.createBuffer(1, y.length, T.sr); buf.getChannelData(0).set(y);
  const r = { buf, dur: y.length / T.sr, rate: 1 }; VB.out.set(tag, r); VB.sec += r.dur;
  for (const [k, w] of VB.out) { if (VB.sec <= OUT_S) break; VB.out.delete(k); VB.sec -= w.dur; }
  return r;
}

const ready = (A, id, kind) => { const D = BANKS[id][kind]; if (!D) return false; for (let k = 1; k <= D.length; k++) if (VB.tr.has(`vp_${id}_${kind}_${k}`) || A.buf?.get(url(`vp_${id}_${kind}_${k}`))?.duration) return true; return false; };
// Qui dit cette phrase : son comédien ; à défaut (genre qu'il n'a pas, ou pas encore décodé), le plus proche en hauteur parmi ceux qui sont prêts.
export function castFor(A, v, kind) {
  const B = BANKS[v.bank]; if (B && B[kind] && ready(A, v.bank, kind)) return v.bank;
  let best = '', bs = 1e9; for (const k in BANKS) { const b = BANKS[k]; if (b.sex !== v.sex || !b[kind] || !ready(A, k, kind)) continue; const d = Math.abs(Math.log2(b.f0 / v.f0)) + (b.tongue === v.tongue ? 0 : 0.3); if (d < bs) { bs = d; best = k; } }
  if (!best) wantBank(v.bank);
  return best;
}

const past = (A, stem) => (k) => { const t = VB.use.get(`${stem}_${k}`); return t === undefined ? Infinity : A.ctx.currentTime - t; };
// Une phrase du plan (voice_lines.planOf) dans la bouche de v : { buf, dur, rate, gain } ou null.
export function phraseOf(A, v, p, body) {
  if (WORDLESS[p.kind]) return cryOf(A, v, p.kind, p.emo, p.level, body);
  let kind = p.kind, id = castFor(A, v, kind); if (!id && kind === 'long') id = castFor(A, v, kind = 'chat'); if (!id && (kind === 'call' || kind === 'alarm')) { needShout(A, v); id = castFor(A, v, kind = 'chat'); }
  if (!id) return null;
  const B = BANKS[id], stem = `vp_${id}_${kind}`, D = B[kind], fit = pickTake(D.map((d) => d / v.rate), p.d, past(A, stem), v.seed + (p.key || '').length);
  let k = fit; if (!tractAt(A, `${stem}_${k}`)) { k = 0; for (let j = 1; j <= D.length && !k; j++) if (VB.tr.has(`${stem}_${j}`) || tractAt(A, `${stem}_${j}`)) k = j; if (!k) return null; }
  const key = `${stem}_${k}`, o = tractFor(v, B.f0, p.emo, p.level, body, p.bend); if (kind === 'call' || kind === 'alarm') o.pitch = Math.max(0.6, o.pitch / 1.13); // déjà criée par le comédien
  o.rate = Math.max(o.rate * 0.88, Math.min(o.rate * 1.12, D[k - 1] / Math.max(0.3, p.d))); // il cale son débit sur ce qu'il a à dire
  const r = redite(A, key, o, p.level === 'whisper'); if (!r) return null;
  VB.use.set(key, A.ctx.currentTime); if (VB.use.size > 400) for (const x of VB.use.keys()) { VB.use.delete(x); if (VB.use.size < 300) break; }
  return { ...r, gain: o.gain };
}

// Un son sans mots (rire, toux, effort, douleur…) : prise de son sexe et de son âge, à sa hauteur. Chacun a ses deux ou trois façons à lui.
export function cryOf(A, v, kind, emo = '', level = 'talk', body = null) {
  const w = v.kid ? ['c', 'f'] : [v.sex ? 'f' : 'm'], list = kind === 'pain' && v.old > 0.4 && !v.sex ? ['oldpain', 'pain'] : WORDLESS[kind] || [kind];
  for (const g of list) for (const x of [...w, '']) {
    const stem = x ? `vo_${g}_${x}` : `vo_${g}`, n = CRIES[stem]; if (!n) continue;
    const m = Math.min(3, n), k = 1 + ((v.seed >>> 0) + (VB.n++ % m) * 5) % n, src = x === 'm' || (!x && !v.sex) ? 113 : x === 'c' ? 290 : 203, o = tractFor(v, src, '', level === 'whisper' ? 'whisper' : 'talk', body, 0);
    o.pitch = Math.max(0.72, Math.min(1.5, 1 + (o.pitch - 1) * 0.8)); o.range = 1; o.rate = Math.max(0.85, Math.min(1.18, o.rate)); o.rasp *= 0.6; o.trem = 0;
    const r = redite(A, `${stem}_${k}`, o, false); if (r) return { ...r, gain: 0.5 + 0.5 * v.gain };
    for (let j = 1; j <= n; j++) if (VB.tr.has(`${stem}_${j}`)) { const q = redite(A, `${stem}_${j}`, o, false); if (q) return { ...q, gain: 0.5 + 0.5 * v.gain }; }
  }
  return null;
}

function wantBank(id) { if (!BANKS[id]) return; if (!VB.banks.has(id)) for (const k of ORDER) (BANKS[id][k] || []).forEach((d, j) => VB.q.push(`vp_${id}_${k}_${j + 1}`)); VB.banks.set(id, VB.t); }
function needShout(A, v) { let b = '', bs = 9; for (const k in BANKS) { const B = BANKS[k]; if (B.sex !== v.sex || !B.alarm) continue; const d = Math.abs(Math.log2(B.f0 / v.f0)); if (d < bs) { bs = d; b = k; } } if (b) wantBank(b); }

// 4 Hz : les comédiens des habitants proches se chargent (les plus proches d'abord), 3 fichiers par passe, une analyse à la fois ; les autres sont rendus.
export function stepBanks(A, s, meshes, dt) {
  if (!A || !A.ctx || A.ctx.state !== 'running' || !A.load) return 0;
  VB.t += dt;
  if (meshes && (VB.t * 4 | 0) % 4 === 0) {
    const L = []; for (const m of meshes.values()) { const u = m.userData; if (u.beast || !(u.entityId > 0)) continue; const d = (m.position.x - A.lx) ** 2 + (m.position.z - A.lz) ** 2; if (d < NEAR * NEAR) L.push([d, u.entityId - 1]); }
    L.sort((a, b) => a[0] - b[0]); const ids = new Set();
    for (const [, i] of L) { if (ids.size >= KEEP) break; if (i >= s.npcCount || !(getNpc(s, i, N).bitFlags & 1)) continue; const v = voiceIdOf(s, i); if (v.bank) ids.add(v.bank); }
    for (const id of ids) wantBank(id);
    if (!VB.cries && (ids.size || VB.t > 6)) { VB.cries = true; for (const g of FIRST) for (const x of ['m', 'f']) for (let k = 1; k <= Math.min(4, CRIES[`vo_${g}_${x}`] || 0); k++) VB.q.push(`vo_${g}_${x}_${k}`); }
    for (const [id, t] of VB.banks) if (VB.t - t > IDLE && VB.banks.size > 2) { VB.banks.delete(id); for (const k of VB.tr.keys()) if (k.startsWith(`vp_${id}_`)) VB.tr.delete(k); VB.q = VB.q.filter((k) => !k.startsWith(`vp_${id}_`)); }
  }
  let got = 0, ask = 0; for (let j = 0; j < VB.q.length && ask < 3; j++) { // la file : demander, puis analyser ce qui est décodé
    const k = VB.q[j], u = url(k); if (VB.tr.has(k)) { VB.q.splice(j--, 1); continue; }
    if (!A.buf.has(u)) { A.load(u); ask++; } else { const b = A.buf.get(u); if (b === null) VB.q.splice(j--, 1); else if (b.duration && !got) { tractAt(A, k); got = 1; VB.q.splice(j--, 1); } }
    if (j > 24) break;
  }
  return VB.banks.size;
}
