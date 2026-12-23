#!/usr/bin/env node
// tools/voice_scan.mjs — Relit les voix de www/audio et réécrit www/src/voice_banks.js : pour chaque comédien (vp_<id>_<genre>_<n>) la durée de
// ses prises et sa hauteur médiane (mesurée par voice_tract.js, la même analyse que le jeu), puis le nombre de prises des sons sans mots
// (vo_*) et des cris (beast_*). Appelé par tools/audio_import.mjs --banks.
//   node tools/voice_scan.mjs           réécrit la table
//   node tools/voice_scan.mjs --check   code 1 si la table n'est plus celle des fichiers
import { spawnSync } from 'child_process';
import { readdirSync, readFileSync, writeFileSync } from 'fs';
import { VOICE_BANKS } from './voice_plan.mjs';

const DIR = new URL('../www/audio/', import.meta.url).pathname, OUT = new URL('../www/src/voice_banks.js', import.meta.url).pathname;
const { tractOf } = await import('../www/src/voice_tract.js');
export const STATES = ['idle', 'alert', 'attack', 'hurt', 'death'];
const pcm = (files) => files.map((f) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-i', DIR + f, '-ac', '1', '-ar', '44100', '-f', 'f32le', '-'], { maxBuffer: 1 << 28 }).stdout; return new Float32Array(r.buffer.slice(r.byteOffset, r.byteOffset + (r.length & ~3))); });
const num = (a, b) => +/_(\d+)\.mp3$/.exec(a)[1] - +/_(\d+)\.mp3$/.exec(b)[1];

export function banksText() {
  const all = readdirSync(DIR), by = new Map(); for (const f of all) { const m = /^((?:vp|vo|beast|amb_owl|amb_wolf)[a-z0-9_]*)_(\d+)\.mp3$/.exec(f); if (m) { if (!by.has(m[1])) by.set(m[1], []); by.get(m[1]).push(f); } }
  const B = [], C = [], Y = [], S = new Map();
  for (const id in VOICE_BANKS) {
    const M = VOICE_BANKS[id], kinds = [], F = [];
    for (const k of ['greet', 'ask', 'yes', 'no', 'chat', 'long', 'call', 'alarm']) { const L = (by.get(`vp_${id}_${k}`) || []).sort(num); if (!L.length) continue;
      const T = pcm(L).map((x) => tractOf(x, 44100)); if (k === 'chat' || k === 'long' || k === 'ask') for (const t of T) for (const p of t.p) if (p > 0) F.push(t.sr / p); kinds.push(`${k}: [${T.map((t) => +t.dur.toFixed(2)).join(', ')}]`); }
    F.sort((a, b) => a - b); if (kinds.length) B.push(`  ${id}: { sex: ${M.sex}, tongue: '${M.tongue}', f0: ${Math.round(F[F.length >> 1] || M.f0)}, ${kinds.join(', ')} }`);
  }
  for (const [k, L] of [...by].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const m = /^beast_([a-z]+)_([a-z]+)$/.exec(k);
    if (/^vo_/.test(k)) C.push(`${k}: ${L.length}`); else if (m && STATES.includes(m[2])) { if (!S.has(m[1])) S.set(m[1], [0, 0, 0, 0, 0]); S.get(m[1])[STATES.indexOf(m[2])] = L.length; } else if (/^(beast_(rooster|chick|lamb|calf|puppy|kid)|amb_owl|amb_wolf_howl)$/.test(k)) Y.push(`${k}: ${L.length}`);
  }
  const wrap = (A, n) => { const r = []; for (let i = 0; i < A.length; i += n) r.push('  ' + A.slice(i, i + n).join(', ')); return r.join(',\n'); };
  return `// www/src/voice_banks.js — Les voix enregistrées (écrit par tools/voice_scan.mjs, ne pas retoucher à la main). Une banque = une seule personne : son
// sexe (1 femme), son parler, sa hauteur médiane (Hz) et, par genre de phrase, la durée de ses prises (s) : www/audio/vp_<banque>_<genre>_<n>.mp3.
export const BANKS = Object.freeze({
${B.join(',\n')}
});
export const TONGUES = Object.freeze([...new Set(Object.values(BANKS).map((b) => b.tongue))].sort());
// Sons sans mots (rire, douleur, toux…) : vo_<genre>_<m homme | f femme | c enfant> -> nombre de prises, de personnes différentes.
export const CRIES = Object.freeze({
${wrap(C, 8)}
});
// Bêtes : prises par état [repos, alerte, attaque, blessure, mort] ; www/audio/beast_<espèce>_<état>_<n>.mp3.
export const BEASTS = Object.freeze({
${wrap([...S].map(([k, v]) => `${k}: [${v.join(', ')}]`), 5)}
});
// Basse-cour, petits et nuit (coq, poussin, agneau, veau, chiot ; chouette, loup au loin) : clé -> nombre de prises.
export const YARD = Object.freeze({ ${Y.join(', ')} });
`;
}
export function writeBanks() { const t = banksText(); writeFileSync(OUT, t); console.log('voice_banks.js :', (t.length / 1024).toFixed(1), 'Ko'); }
if (process.argv[1] && process.argv[1].endsWith('voice_scan.mjs')) {
  if (process.argv.includes('--check')) { const same = readFileSync(OUT, 'utf8') === banksText(); console.log(same ? '✓ voice_banks.js à jour' : '✗ voice_banks.js à refaire : node tools/voice_scan.mjs'); process.exit(same ? 0 : 1); } else writeBanks();
}
