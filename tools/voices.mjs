#!/usr/bin/env node
// tools/voices.mjs — Entendre et mesurer les voix sans ouvrir le jeu : le vrai chemin (voice_id, voice_lines, voice_bank, voice_tract, beast_voice)
// sous Node, les fichiers de www/audio décodés par ffmpeg. Monde complet de la graine.
//   node tools/voices.mjs list [--town brumeval] [--n 20]            la voix de chacun : comédien, parler, hauteur, débit, éraillement…
//   node tools/voices.mjs say out.mp3 [--n 8] [--text "…"] [--emo joy] [--level call] [--who 12,40]   chacun dit la même phrase
//   node tools/voices.mjs moods out.mp3 [--who 12]                   un seul, toutes les humeurs puis chuchoté, murmuré, crié
//   node tools/voices.mjs cries out.mp3 [--kind pain] [--n 8]        douleur, effort, rire, toux, ronflement…
//   node tools/voices.mjs beasts out.mp3 [--kind cow] [--state idle] [--n 5]   cinq bêtes de l'espèce, chacune la sienne ; sans --kind : toutes
//   node tools/voices.mjs spread [--town brumeval]                   combien de voix différentes un bourg fait entendre
//   communs : [--seed 7] ; --split dossier : un .wav par voix (pour les mesurer)
import { spawnSync } from 'child_process';
import { mkdirSync, writeFileSync } from 'fs';
import { pathToFileURL } from 'url';
import { srcDir } from './lib/repo.mjs';

const imp = (m) => import(pathToFileURL(srcDir() + '/' + m + '.js').href), argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const MODE = argv[0] || 'list', OUT = argv[1] && !argv[1].startsWith('--') ? argv[1] : '', seed = +opt('--seed', 7) >>> 0, n = +opt('--n', 8), SPLIT = opt('--split', ''); globalThis.ENCHANTIA_SEED = seed;
const [core, state, grid, collide, town, VI, VL, VB, BV, BK, NN, NL, FX, SL] = await Promise.all(['sim_core', 'state', 'grid', 'collide', 'settlement', 'voice_id', 'voice_lines', 'voice_bank', 'beast_voice', 'voice_banks', 'npc_names', 'npc_look', 'audio_fx', 'audio_space'].map(imp));
const s = state.createWorldState(seed); collide.installCollide(s, grid.getCell); core.populateWorld(s, { name: 'Veilleur' }); core.installSim(s);
const DIR = srcDir() + '/../audio/', SR = 44100, FL = 256, N = {};
const pcm = (f) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-i', f, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 }).stdout; return new Float32Array(r.buffer.slice(r.byteOffset, r.byteOffset + (r.length & ~3))); };
const mk = (x, sr) => ({ length: x.length, sampleRate: sr, duration: x.length / sr, getChannelData: () => x });
const A = { ctx: { currentTime: 0, state: 'running', createBuffer: (c, len, sr) => mk(new Float32Array(len), sr) }, buf: new Map(), load(u) { const x = pcm(DIR + u.slice(8)); A.buf.set(u, x.length ? mk(x, SR) : null); } };
const put = [], T0 = 0.35; let at = 0.2;
const lay = (buf, rate, gain, gap = 0) => { at += gap; put.push([at, buf, rate, gain]); at += buf.duration / rate; };
function render(file, list, len) {
  const y = new Float32Array((len + 0.5) * SR | 0);
  for (const [t, b, rate, g] of list) { const x = b.getChannelData(0), k = b.sampleRate * rate / SR, o = t * SR | 0; for (let i = 0; i < x.length / k && o + i < y.length; i++) { const p = i * k, j = p | 0, f = p - j; y[o + i] += (x[j] * (1 - f) + (x[j + 1] || 0) * f) * g; } }
  const r = spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'f32le', '-ar', String(SR), '-ac', '1', '-i', '-', ...(file.endsWith('.mp3') ? ['-b:a', '96k'] : []), file], { input: Buffer.from(y.buffer) }); if (r.status) throw new Error(String(r.stderr));
}
const folk = () => { const T = opt('--town', '') && town.SETTLEMENTS.find((t) => t.key === opt('--town')); if (opt('--town', '') && !T) throw new Error('bourg inconnu : ' + opt('--town') + ' (clés : ' + town.SETTLEMENTS.map((t) => t.key).join(', ') + ')'); const W = opt('--who', ''), L = []; if (W) return W.split(',').map(Number);
  for (let i = 0; i < s.npcCount; i++) { const q = state.getNpc(s, i, N); if (i !== s.playerIdx && q.bitFlags & 1 && !(q.bitFlags & FL) && (!T || (s.ext[i] && s.ext[i].town === T.id))) L.push(i); } return L; };
const pick = (L, k) => L.filter((_, i) => i % Math.max(1, Math.floor(L.length / k)) === 0).slice(0, k), who = (i) => { const q = state.getNpc(s, i, {}), v = VI.voiceIdOf(s, i); return `${String(i).padStart(4)} ${String((NN.personOf(s, i) || {}).full || '').padEnd(20)} ${(NL.npcRole(q, s.ext[i] || {}) || '').padEnd(10)} ${String(v.age | 0).padStart(3)} ans  ${v.kid ? 'enfant' : v.sex ? 'femme ' : 'homme '} ${v.bank.padEnd(3)} ${String(v.tongue).padEnd(9)} ${v.f0.toFixed(0).padStart(4)} Hz  conduit ${v.fm.toFixed(2)}  débit ${v.rate.toFixed(2)}  mélodie ${v.range.toFixed(2)}  éraillé ${v.rasp.toFixed(2)}  souffle ${v.breath.toFixed(2)}  tremblé ${v.trem.toFixed(3)}`; };
const parts = []; const cut = (name, from) => parts.push([name, put.slice(from)]);
const got = new Set(), need = (id) => { if (got.has(id) || !BK.BANKS[id]) return; got.add(id); for (const k in BK.BANKS[id]) if (Array.isArray(BK.BANKS[id][k])) BK.BANKS[id][k].forEach((_, j) => { const key = `vp_${id}_${k}_${j + 1}`; VB.tractAt(A, key) || VB.tractAt(A, key); }); }; // le jeu charge en file (stepBanks) ; ici, d'un coup
function speakAs(i, text, o = {}) { // comme audio_voice.say : phrase par phrase
  const v = VI.voiceIdOf(s, i), body = VI.bodyVoice(state.getNpc(s, i, {}), []); let k = 0, said = []; need(v.bank); if (/call|shout/.test(o.level || '')) for (const id in BK.BANKS) if (BK.BANKS[id].sex === v.sex && BK.BANKS[id].alarm) need(id);
  for (const p of VL.planOf(text, { emo: '', most: 4, ...o })) { const r = VB.phraseOf(A, v, p, body); A.ctx.currentTime = at; if (!r) continue; lay(r.buf, r.rate, r.gain * 0.8, k++ ? p.gap * v.pause : 0); said.push(`${p.kind}${p.emo ? ':' + p.emo : ''}`); }
  return said.join(' ');
}
const TEXT = opt('--text', 'Bonjour, voyageur. Le blé a gelé cette nuit près du vieux moulin. Tu cherches quelque chose ?');
if (MODE === 'list') for (const i of pick(folk(), +opt('--n', 20))) console.log(who(i));
else if (MODE === 'spread') {
  const L = folk().map((i) => VI.voiceIdOf(s, i)), by = (f) => { const m = {}; for (const v of L) m[f(v)] = (m[f(v)] || 0) + 1; return Object.entries(m).sort((a, b) => b[1] - a[1]).map(([k, c]) => k + ' ' + c).join(', '); };
  let twins = 0; for (let i = 0; i < L.length; i++) if (L.some((q, j) => j !== i && q.bank === L[i].bank && Math.abs(Math.log2(q.f0 / L[i].f0)) < 0.04 && Math.abs(q.fm - L[i].fm) < 0.012)) twins++;
  console.log(`${L.length} habitants, ${new Set(L.map((v) => v.bank)).size} comédiens (${by((v) => v.bank)})\nparlers : ${by((v) => v.tongue)}\nqui ont un sosie de voix (même comédien, hauteur à 3 % et conduit à 1 % près) : ${twins}`);
} else {
  if (!OUT) throw new Error('donner un fichier de sortie');
  if (MODE === 'say') for (const i of pick(folk(), n)) { const k = put.length, w = speakAs(i, TEXT, { emo: opt('--emo', ''), level: opt('--level', 'auto') }); cut('v' + i, k); console.log(who(i), '|', w); at += T0; }
  else if (MODE === 'moods') { const i = opt('--who', '') ? +opt('--who') : pick(folk(), 1)[0]; console.log(who(i)); for (const [e, l] of [['', 'talk'], ['joy', 'talk'], ['anger', 'call'], ['fear', 'talk'], ['sad', 'talk'], ['drunk', 'talk'], ['', 'whisper'], ['', 'murmur'], ['anger', 'shout']]) { const k = put.length; console.log((e || 'neutre').padEnd(8), l.padEnd(8), speakAs(i, TEXT, { emo: e, level: l })); cut(`${e || 'neutre'}_${l}`, k); at += T0; } }
  else if (MODE === 'cries') for (const kind of opt('--kind', '') ? [opt('--kind')] : Object.keys(VL.WORDLESS)) for (const i of pick(folk(), opt('--kind', '') ? n : 3)) { const cv = [A, VI.voiceIdOf(s, i), kind, '', 'talk', VI.bodyVoice(state.getNpc(s, i, {}), [])], r = VB.cryOf(...cv) || VB.cryOf(...cv) || VB.cryOf(...cv); if (!r) { console.log(kind, i, '— rien'); continue; } const k = put.length; lay(r.buf, r.rate, r.gain); cut(`${kind}_${i}`, k); at += T0 * 0.6; }
  else if (MODE === 'beasts') for (const kind of opt('--kind', '') ? [opt('--kind')] : Object.keys(BK.BEASTS)) for (let j = 0; j < (opt('--kind', '') ? n : 2); j++) {
    const q = state.getNpc(s, 0, {}); q.entityId = 500 + j * 7; q.bodyFitness = 80 + j * 22; q.level = 1 + j; const key = BV.cryKey(kind, opt('--state', 'idle')); if (!key) throw new Error('espèce sans cri par état : ' + kind + ' (espèces : ' + Object.keys(BK.BEASTS).join(', ') + ')'); const v = BV.takeOf(s, q.entityId, key, BV.takesOf(key), 0), x = pcm(`${DIR}${key}_${v}.mp3`), pr = BV.beastPitch(s, 0, q, j === n - 1 && opt('--kind', '') ? 0.2 : 1);
    const k = put.length; lay(mk(x, SR), pr, 0.9); cut(`${kind}_${j}`, k); console.log(`${key}_${v}`, '×' + pr.toFixed(2)); at += T0; }
  render(OUT, put, at); console.log(`${OUT} : ${at.toFixed(1)} s`);
  if (SPLIT) { mkdirSync(SPLIT, { recursive: true }); for (const [name, L] of parts) { if (!L.length) continue; const t0 = L[0][0] - 0.05, e = L[L.length - 1]; render(`${SPLIT}/${name}.wav`, L.map(([t, ...r]) => [t - t0, ...r]), e[0] - t0 + e[1].duration / e[2]); } }
}
process.exit(0);
