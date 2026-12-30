// www/src/voice_bank.js — Les voix en mémoire : banques de phrases des comédiens (vp_*, voice_banks.js) et sons sans mots (vo_*), analysées
// une fois au décodage (voice_tract.tractOf, ~2,5 ms par seconde de voix), puis redites au gosier de chacun (revoice, ~1 ms/s) et gardées un
// moment. Seules les voix des gens proches sont chargées : ceux des KEEP plus proches, rendus 45 s après qu'on n'en a plus besoin ; le tampon
// décodé en 44 kHz est lâché dès l'analyse. Une voix pas encore là emprunte un comédien déjà prêt du même sexe : le gosier, lui, reste le sien.
import { tractOf } from './voice_tract.js';
import { voiceJob, sayJob } from './voice_job.js'; // les deux calculs, hors du fil du jeu quand c'est possible
import { BANKS, CRIES } from './voice_banks.js';
import { voiceIdOf, tractFor } from './voice_id.js';
import { WORDLESS, pickTake } from './voice_lines.js';
import { getNpc } from './state.js';

export const VB = { tr: new Map(), out: new Map(), sec: 0, banks: new Map(), use: new Map(), q: [], t: 0, cries: false, loan: new Map(), turn: new Map(), wait: new Set() };
const KEEP = 7, IDLE = 45, OUT_S = 70, NEAR = 26, N = {}, ORDER = ['greet', 'chat', 'ask', 'yes', 'no', 'long', 'call', 'alarm'], SHOUT = ['call', 'alarm'], url = (k) => `./audio/${k}.mp3`;
const CRY_MAX = 48; // rires, toux, sanglots… gardés prêts en plus de FIRST ; les plus anciens sont rendus
const FIRST = ['pain', 'effort', 'attack', 'death', 'laugh', 'cough', 'fear', 'sigh']; // d'avance : ce qui ne peut pas attendre un décodage

// Analyse d'un fichier (null : pas encore décodé, il se charge). Un tampon sans échantillons (tests) est joué tel quel.
export function tractAt(A, key) {
  const got = VB.tr.get(key); if (got) { if (!part(key)) { VB.tr.delete(key); VB.tr.set(key, got); } return got; } // le dernier entendu en dernier (trimCries)
  const u = url(key), b = A.buf && A.buf.get(u); if (!b) { if (A.load && A.buf && !A.buf.has(u)) A.load(u); return null; }
  if (!b.duration || VB.wait.has(key)) return null; const put = (T) => { VB.tr.set(key, T); if (!T.raw) A.buf.delete(u); return T; };
  if (!b.getChannelData) return put({ raw: b, f0: 0, dur: b.duration });
  if (voiceJob.on()) { // analysée à part : prête quelques images plus tard
    const x = b.getChannelData(0).slice(); VB.wait.add(key);
    if (voiceJob({ k: 'tract', x, sr: b.sampleRate }, [x.buffer], (T) => { VB.wait.delete(key); if (T && (!part(key) || held(key))) put(T); })) return null; // rendue entre-temps : on n'en veut plus
    VB.wait.delete(key);
  }
  return put(tractOf(b.getChannelData(0), b.sampleRate));
}

// La prise key redite avec le réglage o (tractFor) : { buf, dur, rate, ready }. Même niveau que l'original, quel que soit le gosier. Sa durée est connue
// tout de suite ; buf reste null tant que le Worker la redit : ready(fn) rappelle fn(buf) dès qu'elle est là.
export function redite(A, key, o, soft) {
  const T = tractAt(A, key); if (!T) return null;
  if (T.raw) return { buf: T.raw, dur: T.dur / o.rate, rate: o.rate };
  const tag = `${key}|${o.pitch.toFixed(2)}|${o.formant.toFixed(2)}|${o.rate.toFixed(2)}|${o.range.toFixed(1)}|${o.rasp.toFixed(1)}|${o.breath.toFixed(1)}|${o.tilt.toFixed(1)}|${o.trem.toFixed(2)}|${o.bend}|${soft ? 1 : 0}`, had = VB.out.get(tag);
  if (had) { VB.out.delete(tag); VB.out.set(tag, had); return had; }
  const L = [], r = { buf: null, dur: sayJob.len(T, o) / T.sr, rate: 1, ready: (fn) => { if (r.buf) fn(r.buf); else L.push(fn); } }; VB.out.set(tag, r); VB.sec += r.dur;
  const put = (y) => { r.buf = A.ctx.createBuffer(1, y.length, T.sr); r.buf.getChannelData(0).set(y); for (const fn of L.splice(0)) fn(r.buf); };
  if (!voiceJob({ k: 'say', T: { x: T.x, sr: T.sr, m: T.m, p: T.p, f0: T.f0 }, o, soft }, null, (y) => put(y || sayJob(T, o, soft)))) put(sayJob(T, o, soft));
  for (const [k, w] of VB.out) { if (VB.sec <= OUT_S) break; VB.out.delete(k); VB.sec -= w.dur; }
  return r;
}

const ready = (A, id, kind) => { const D = BANKS[id][kind]; if (!D) return false; for (let k = 1; k <= D.length; k++) if (VB.tr.has(`vp_${id}_${kind}_${k}`) || (!voiceJob.on() && A.buf?.get(url(`vp_${id}_${kind}_${k}`))?.duration)) return true; return false; };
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
  const who = v.seed + kind, turn = VB.turn.get(who) || 0; // à chacun son tour de façons : un compteur commun rendait toujours la même prise à deux adversaires qui frappent en cadence
  for (const g of list) for (const x of [...w, '']) {
    const stem = x ? `vo_${g}_${x}` : `vo_${g}`, n = CRIES[stem]; if (!n) continue;
    const m = Math.min(3, n), k = 1 + ((v.seed >>> 0) + turn % m) % n, src = g === 'baby' ? v.f0 : x === 'm' || (!x && !v.sex) ? 113 : x === 'c' ? 290 : 203, o = tractFor(v, src, '', level === 'whisper' ? 'whisper' : 'talk', body, 0);
    o.pitch = Math.max(0.72, Math.min(1.5, 1 + (o.pitch - 1) * 0.8)); o.range = 1; o.rate = Math.max(0.85, Math.min(1.18, o.rate)); o.rasp *= 0.6; o.trem = 0; if (g === 'baby') o.formant = 1; // le pleur du nourrisson est déjà à sa hauteur (370 à 470 Hz) : il se joue tel quel
    const r = redite(A, `${stem}_${k}`, o, false); if (r) { VB.turn.delete(who); VB.turn.set(who, turn + 1); if (VB.turn.size > 256) VB.turn.delete(VB.turn.keys().next().value); return { ...r, gain: 0.5 + 0.5 * v.gain }; } // la façon suivante au prochain cri entendu
    for (let j = 1; j <= n; j++) if (VB.tr.has(`${stem}_${j}`) || A.buf?.get(url(`${stem}_${j}`))?.duration) { const q = redite(A, `${stem}_${j}`, o, false); if (q) return { ...q, gain: 0.5 + 0.5 * v.gain }; }
  }
  return null;
}

const keysOf = (id, kinds) => { const L = []; for (const k of kinds) (BANKS[id][k] || []).forEach((d, j) => L.push(`vp_${id}_${k}_${j + 1}`)); return L; };
const part = (k) => /^vp_([a-z]\d+)_([a-z]+)_/.exec(k), lent = (m) => VB.loan.has(m[1]) && SHOUT.includes(m[2]), held = (k) => { const m = part(k); return !!m && (VB.banks.has(m[1]) || lent(m)); };
const rank = (k) => { const m = part(k); return !m ? 1.5 : lent(m) ? -1 : ORDER.indexOf(m[2]); }; // cris empruntés en tête, puis saluts et causeries de tous : chacun a vite sa voix
const line = (keys) => { for (const k of keys) if (!VB.tr.has(k) && !VB.q.includes(k)) VB.q.push(k); VB.q.sort((x, y) => rank(x) - rank(y)); };
function wantBank(id) { if (!BANKS[id]) return; if (!VB.banks.has(id)) { VB.banks.set(id, VB.t); line(keysOf(id, ORDER)); } VB.banks.set(id, VB.t); }
function free(A, keys) { for (const key of keys) { if (held(key)) continue; const u = url(key), b = A.buf.get(u); VB.tr.delete(key); if (b && b.then) b.then(() => { if (!held(key)) A.buf.delete(u); }); else A.buf.delete(u); } VB.q = VB.q.filter((k) => !part(k) || held(k)); } // un décodage en route se rend à l'arrivée
function trimCries() { const L = []; for (const k of VB.tr.keys()) if (!part(k) && !FIRST.includes(k.split('_')[1])) L.push(k); for (let i = 0; i < L.length - CRY_MAX; i++) VB.tr.delete(L[i]); }
function drop(A, id) { VB.banks.delete(id); free(A, keysOf(id, ORDER)); } // un cri qu'un autre lui emprunte encore reste
// Son comédien n'a ni appel ni alarme (12 sur 19) : il emprunte ceux du plus proche en hauteur, ces deux genres seuls, chargés en tête de file.
function needShout(A, v) { let b = '', bs = 9; for (const k in BANKS) { const B = BANKS[k]; if (B.sex !== v.sex || !B.alarm) continue; const d = Math.abs(Math.log2(B.f0 / v.f0)); if (d < bs) { bs = d; b = k; } } if (!b) return; const fresh = !VB.loan.has(b); VB.loan.set(b, VB.t); if (fresh) line(keysOf(b, SHOUT)); }

// 4 Hz : les comédiens des habitants proches se chargent (les plus proches d'abord), 4 fichiers demandés et 3 analysés au plus par passe ; les autres sont rendus.
export function stepBanks(A, s, meshes, dt) {
  if (!A || !A.ctx || A.ctx.state !== 'running' || !A.load) return 0;
  VB.t += dt;
  if (meshes && (VB.t * 4 | 0) % 4 === 0) {
    const L = []; for (const m of meshes.values()) { const u = m.userData; if (u.beast || !(u.entityId > 0)) continue; const d = (m.position.x - A.lx) ** 2 + (m.position.z - A.lz) ** 2; if (d < NEAR * NEAR) L.push([d, u.entityId - 1]); }
    L.sort((a, b) => a[0] - b[0]); const ids = new Set();
    for (const [, i] of L) { if (ids.size >= KEEP) break; if (i >= s.npcCount || !(getNpc(s, i, N).bitFlags & 1)) continue; const v = voiceIdOf(s, i); if (v.bank) { ids.add(v.bank); if (!BANKS[v.bank].alarm && ids.size <= 4) needShout(A, v); } } // les plus proches peuvent crier d'un instant à l'autre
    for (const id of ids) wantBank(id);
    if (!VB.cries && (ids.size || VB.t > 6)) { VB.cries = true; line(FIRST.flatMap((g) => ['m', 'f'].flatMap((x) => Array.from({ length: Math.min(4, CRIES[`vo_${g}_${x}`] || 0) }, (_, k) => `vo_${g}_${x}_${k + 1}`)))); }
    for (const [id, t] of VB.banks) if (!ids.has(id) && VB.banks.size > 2 && VB.t - t > IDLE) drop(A, id); // les rendre plus tôt fait recharger sans fin les mêmes : en ville, les sept plus proches changent à chaque pas
    trimCries(); for (const [id, t] of VB.loan) if (VB.t - t > IDLE) { VB.loan.delete(id); free(A, keysOf(id, SHOUT)); }
  }
  let got = 0, ask = 0; const t0 = performance.now(); for (let j = 0; j < VB.q.length && ask < 4; j++) { // la file : demander, puis analyser ce qui est décodé (3 fichiers ou 4 ms par passe)
    const k = VB.q[j], u = url(k); if (VB.tr.has(k)) { VB.q.splice(j--, 1); continue; }
    if (!A.buf.has(u)) { A.load(u); ask++; } else { const b = A.buf.get(u); if (b === null) VB.q.splice(j--, 1); else if (b.duration && got < 3 && (!got || performance.now() - t0 < 4)) { tractAt(A, k); got++; VB.q.splice(j--, 1); } }
    if (j > 24) break;
  }
  return VB.banks.size;
}
