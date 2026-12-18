#!/usr/bin/env node
// tools/audio_levels.mjs — Niveau réel des sons de www/audio, famille par famille, sans oreille : RMS des passages actifs (même mesure
// qu'audio_import : trames de 512 à moins de 30 dB de la plus forte), crête, part de l'énergie au-dessus de 6 kHz (souffle). Les familles
// EAV-5 (refonte v22) sont comparées aux sons de main qu'elles remplacent, avant et après le réglage d'audio_soft.js (TRIM, CAP).
//   node tools/audio_levels.mjs                  toutes les familles EAV-5 : main, EAV-5, EAV-5 réglé, écart à la référence, souffle
//   node tools/audio_levels.mjs 'step_|act_'     seulement ces familles (regex) ; --all : aussi les familles de main seules
//   node tools/audio_levels.mjs --check          code 1 si une famille EAV-5 réglée sort plus de 3,5 dB au-dessus de sa référence de main
// Le réglage fin se fait à l'oreille du moteur : node tools/pw/audio.mjs --mix (énergie d'un coup à 3 m, même chaîne que le jeu) ; un son
// court et sec (EAV-5) a moins d'énergie qu'un son de main de même RMS actif mais à longue traîne, d'où l'écart toléré ici.
// Repères (mélange de main, tools/audio_plan.mjs) : pas -26 à -28 dB, gestes et matières -21 à -24, coups -17 à -22, voix -19.
// Le moteur ajoute ensuite : volume de l'appel (0,5 à 1), distance, bus SFX 0,62. Ffmpeg requis.
import { spawnSync } from 'child_process';
import { readdirSync } from 'fs';
import { pathToFileURL } from 'url';
import { srcDir, www } from './lib/repo.mjs';

const imp = (m) => import(pathToFileURL(srcDir() + '/' + m + '.js').href);
const { EAV5_REAL } = await imp('audio_eav5'), { TRIM, CAP, eav5Of } = await imp('audio_soft');
const argv = process.argv.slice(2), CHECK = argv.includes('--check'), ALL = argv.includes('--all'), RE = new RegExp(argv.find((a) => !a.startsWith('--')) || '.');
const D = www() + '/audio/', SR = 44100;
// Référence de main pour une famille EAV-5 sans moitié de main : le son qu'elle remplace dans le jeu.
const REF = { act_chop: 'syn_chop', act_mine: 'syn_mine', act_hoe_dig: 'syn_hoe', act_build_hammer: 'syn_build', act_harvest: 'syn_scythe', act_anvil: 'forge',
  act_cook_chop: 'syn_butcher', swing_sword: 'syn_swing', swing_axe: 'syn_swing', swing_mace: 'syn_swing', hit_axe: 'hit', hit_mace: 'hit', dodge_roll: 'miss',
  bow_draw: 'bow_shot', act_climb_land: 'syn_fall', act_climb_grip_wood: 'syn_surf_wood', act_climb_grip_stone: 'syn_surf_hard', act_log_split: 'wood_break',
  amb_thunder_near: 'amb_thunder', amb_thunder_far: 'amb_thunder', npc_m_murmur: 'vo_chat_m', npc_f_murmur: 'vo_chat_f', beast_bite: 'hit', beast_charge: 'syn_hoof' };

function measure(f) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', D + f, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
  const x = new Float32Array(r.stdout.buffer, r.stdout.byteOffset, r.stdout.length >> 2); let pk = 0, top = 0; const E = [];
  for (let i = 0; i + 512 <= x.length; i += 512) { let e = 0; for (let j = i; j < i + 512; j++) { e += x[j] * x[j]; pk = Math.max(pk, Math.abs(x[j])); } e /= 512; E.push(e); top = Math.max(top, e); }
  const th = Math.max(3.2e-7, top / 1000); let s = 0, n = 0; for (const e of E) if (e > th) { s += e; n++; }
  // part au-dessus de 6 kHz : énergie d'un passe-haut du 1er ordre (différence) comparée au tout, corrigée à 6 kHz
  let hi = 0, all = 0, y = 0, a = Math.exp(-2 * Math.PI * 6000 / SR); for (let i = 1; i < x.length; i++) { y = a * (y + x[i] - x[i - 1]); hi += y * y; all += x[i] * x[i]; }
  return { e: n ? s / n : 0, pk, hi: all ? hi / all : 0 };
}
const db = (e) => (e > 0 ? 10 * Math.log10(e) : -99), mean = (a) => a.reduce((p, q) => p + q, 0) / (a.length || 1);

const fam = new Map();
for (const f of readdirSync(D).filter((f) => f.endsWith('.mp3')).sort()) {
  const m = /^(.*?)(?:_(\d+))?\.mp3$/.exec(f), k = m[1], v = +m[2] || 0;
  if (!(EAV5_REAL[k] || ALL || Object.values(REF).includes(k)) || !(RE.test(k) || Object.values(REF).includes(k))) continue;
  if (!fam.has(k)) fam.set(k, { main: [], eav: [] });
  const o = measure(f); (eav5Of(k, v) ? fam.get(k).eav : fam.get(k).main).push(o);
}
const lvl = (a) => (a.length ? db(mean(a.map((o) => o.e))) : null), f1 = (x) => (x === null ? '    ·' : x.toFixed(1).padStart(5));
console.log('famille'.padEnd(24), ' main  EAV-5 réglé   réf  écart  crête  aigus>6k  plafond');
let bad = 0;
for (const [k, o] of [...fam].sort((p, q) => p[0].localeCompare(q[0]))) {
  if (!RE.test(k) || (!o.eav.length && !ALL)) continue;
  const m = lvl(o.main), e = lvl(o.eav), t = e === null ? null : e + (TRIM[k] || 0), rk = o.main.length ? k : REF[k], r = rk ? lvl((fam.get(rk) || { main: [] }).main) : null;
  const gap = t !== null && r !== null ? t - r : null, pk = Math.max(0, ...o.eav.map((x) => x.pk)), hi = mean(o.eav.map((x) => x.hi));
  if (CHECK && gap !== null && gap > 3.5) bad++;
  console.log(k.padEnd(24), f1(m), f1(e), f1(t), f1(r), f1(gap), (pk ? (20 * Math.log10(pk)).toFixed(0) : '').padStart(5), `${(hi * 100).toFixed(0)} %`.padStart(9), String(CAP[k] || '').padStart(8), gap !== null && gap > 3.5 ? ' ✗ trop fort' : '');
}
if (CHECK) { console.log(bad ? `✗ ${bad} famille(s) EAV-5 plus de 3,5 dB au-dessus de main` : '✓ familles EAV-5 au niveau de main'); process.exit(bad ? 1 : 0); }
