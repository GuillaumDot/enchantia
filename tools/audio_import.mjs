#!/usr/bin/env node
// tools/audio_import.mjs — Vrais enregistrements libres -> www/audio/*.mp3 : coupe, hauteur, niveau, boucles sans couture, crédits.
// Les sources ne sont pas dans git : clones GitHub publics sous --src (défaut /tmp/dl), voir docs/CREDITS_AUDIO.md pour les commandes.
//   K: Kenney RPG Audio (CC0)            k_rpg/…/*.ogg (cherché par nom)   (dépôts : docs/CREDITS_AUDIO.md)
//   I: Kenney Impact Sounds (CC0)        kap/imp/Audio/*.ogg
//   Z: 0 A.D., Wildfire Games (CC-BY-SA 3.0)   zad/binaries/data/mods/public/audio/<chemin>.ogg
//   F: Flare (CC-BY-SA 3.0, CC-BY 3.0, CC0 selon le fichier)   flare/mods/fantasycore/<chemin>.ogg
//   M: Luanti « ambience » (CC-BY 3.0, CC0, domaine public)    amb/ambience/sounds/<nom>.ogg
//   G: Luanti Minetest Game (CC-BY-SA 3.0, CC-BY 3.0, CC0 selon le mod)   mtg/g/mods/<mod>/sounds/<nom>.ogg
// Source = 'Z:actor/singlesteps/fs_grass1' [@hauteur] [#début-fin en s]. Une clé à n sources -> <clé>_1..n.mp3 ; une boucle -> <clé>.mp3
// (pad 0,3 s de chaque côté pour les décodeurs qui gardent le silence du MP3 : voir audio_files.js loopIt).
//   node tools/audio_import.mjs [--src /tmp/dl] [--only regex] [--dry] [--credits]
import { spawnSync } from 'child_process';
import { readdirSync, statSync, writeFileSync, existsSync } from 'fs';
import { join } from 'path';
import { PLAN, CREDIT, VOICE_BANK, VOICE_EXTRA } from './audio_plan.mjs';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const SRC = arg('--src', '/tmp/dl'), ONLY = new RegExp(arg('--only', '.')), DRY = process.argv.includes('--dry'), OUT = new URL('../www/audio/', import.meta.url).pathname;
const SR = 44100, PAD = 0.3;
const ROOT = { K: join(SRC, 'k_rpg'), I: join(SRC, 'kap/imp/Audio'), Z: join(SRC, 'zad/binaries/data/mods/public/audio'), F: join(SRC, 'flare/mods/fantasycore'), M: join(SRC, 'amb/ambience/sounds'), G: join(SRC, 'mtg/g/mods') };
const KMAP = new Map();
(function walk(d) { if (!existsSync(d)) return; for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (f.endsWith('.ogg')) KMAP.set(f.slice(0, -4), p); } })(ROOT.K);

function parse(spec) { // 'Z:attack/weapon/swordhit_10@0.95#0.1-0.6'
  const m = /^([KIZFMG]):([^@#]+)(?:@([\d.]+))?(?:#([\d.]+)-([\d.]+))?$/.exec(spec); if (!m) throw new Error('source illisible : ' + spec);
  const [, k, p, r, a, b] = m, path = k === 'K' ? KMAP.get(p) : join(ROOT[k], p + '.ogg');
  if (!path || !existsSync(path)) throw new Error('source absente : ' + spec + ' (' + path + ')');
  return { k, p, path, rate: +r || 1, a: a === undefined ? null : +a, b: b === undefined ? null : +b };
}
function decode(src, ch) { // f32 entrelacé à 44,1 kHz ; hauteur par ré-échantillonnage (comme une bande ralentie)
  const af = [`asetrate=${Math.round(SR * src.rate)}`, `aresample=${SR}`];
  if (src.a !== null) af.unshift(`atrim=${src.a}:${src.b}`, 'asetpts=PTS-STARTPTS');
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', src.path, '-af', `aresample=${SR},` + af.join(','), '-ac', String(ch), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
  if (r.status) throw new Error(String(r.stderr));
  return new Float32Array(r.stdout.buffer, r.stdout.byteOffset, r.stdout.length >> 2);
}
function level(x, ch) { // RMS des passages actifs (trames de 512 à moins de 30 dB de la plus forte, et au-dessus de -65 dB) et crête
  let pk = 0, top = 0; const f = 512 * ch, E = [];
  for (let i = 0; i + f <= x.length; i += f) { let e = 0; for (let j = i; j < i + f; j++) { e += x[j] * x[j]; if (Math.abs(x[j]) > pk) pk = Math.abs(x[j]); } e /= f; E.push(e); if (e > top) top = e; }
  const th = Math.max(3.2e-7, top / 1000); let s = 0, n = 0; for (const e of E) if (e > th) { s += e; n++; }
  return { rms: n ? 10 * Math.log10(s / n) : -99, pk };
}
function trimSilence(x, ch) { // un coup : on ôte le silence avant et après (-50 dB), 5 ms gardées
  const th = 0.0032; let a = 0, b = x.length - 1;
  while (a < b && Math.abs(x[a]) < th) a++; while (b > a && Math.abs(x[b]) < th) b--;
  a = Math.max(0, a - Math.round(SR * 0.005) * ch); a -= a % ch; b = Math.min(x.length, b + Math.round(SR * 0.02) * ch); b -= b % ch;
  return x.subarray(a, b);
}
function fades(x, ch, fin, fout) { const nin = Math.round(SR * fin), no = Math.round(SR * fout), F = x.length / ch;
  for (let i = 0; i < Math.min(nin, F); i++) for (let c = 0; c < ch; c++) x[i * ch + c] *= i / nin;
  for (let i = 0; i < Math.min(no, F); i++) for (let c = 0; c < ch; c++) x[(F - 1 - i) * ch + c] *= i / no;
  return x;
}
function beatLen(x, ch) { // période de mesure (4 temps) par autocorrélation de l'enveloppe d'attaques, 70..170 BPM
  const f = 441, n = Math.floor(x.length / ch / f), e = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let j = i * f * ch; j < (i + 1) * f * ch; j++) s += x[j] * x[j]; e[i] = Math.sqrt(s / f / ch); }
  const d = new Float32Array(n); for (let i = 1; i < n; i++) d[i] = Math.max(0, e[i] - e[i - 1]);
  let best = 0, bl = 0; for (let L = Math.round(6000 / 170); L <= Math.round(6000 / 70); L++) { let s = 0; for (let i = L; i < n; i++) s += d[i] * d[i - L]; if (s > best) { best = s; bl = L; } }
  return bl * 4 * f / SR; // s par mesure
}
function makeLoop(x, ch, cf, bar) { // boucle : longueur L (multiple de mesures si bar), queue fondue dans la tête, puis pad de part et d'autre
  const F = x.length / ch, cfN = Math.round(cf * SR); let L = F - cfN;
  if (bar) { const bN = Math.round(bar * SR); L = Math.max(bN, Math.floor(L / bN) * bN); }
  const body = new Float32Array(L * ch);
  for (let i = 0; i < L; i++) for (let c = 0; c < ch; c++) {
    let v = x[i * ch + c]; if (i < cfN && L + i < F) { const k = i / cfN; v = v * Math.sqrt(k) + x[(L + i) * ch + c] * Math.sqrt(1 - k); } body[i * ch + c] = v;
  }
  const p = Math.round(PAD * SR), out = new Float32Array((L + 2 * p) * ch);
  out.set(body.subarray((L - p) * ch), 0); out.set(body, p * ch); out.set(body.subarray(0, p * ch), (L + p) * ch);
  return { out, L: L / SR };
}
function encode(x, ch, kbps, file) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(SR), '-ac', String(ch), '-i', '-', '-codec:a', 'libmp3lame', '-b:a', kbps + 'k', file], { input: Buffer.from(x.buffer, x.byteOffset, x.byteLength) });
  if (r.status) throw new Error(String(r.stderr));
  return statSync(file).size;
}

const LOOPS = {}, VO = {}; let total = 0, nfile = 0;
const LANGS = ['latin', 'greek', 'persian', 'napatan'];
for (const [cat, names] of Object.entries(VOICE_BANK)) for (const sex of ['male', 'female']) { // vo_<mimique>_<m|f> : 8 répliques au plus, langues mêlées
  const got = [];
  for (const name of names) for (const lg of LANGS) {
    const dir = join(ROOT.Z, 'voice', lg, 'civ'); if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir).sort()) if (new RegExp(`^civ_${sex}_${name}(_\\d+)?\\.ogg$`).test(f)) got.push(`Z:voice/${lg}/civ/${f.slice(0, -4)}`);
  }
  const pick = []; for (let i = 0; pick.length < Math.min(8, got.length); i++) pick.push(got[(i * 5) % got.length] === pick[pick.length - 1] ? got[i % got.length] : got[(i * 5) % got.length]);
  const uniq = [...new Set(pick)].slice(0, 8); if (!uniq.length) continue;
  const key = `vo_${cat}_${sex[0]}`; VO[key] = uniq.length; PLAN.push([key, uniq, { db: -19, tail: 0.04 }]);
}
for (const [cat, mf] of Object.entries(VOICE_EXTRA)) mf.forEach((specs, j) => { const key = `vo_${cat}_${'mf'[j]}`; VO[key] = specs.length; PLAN.push([key, specs, { db: -19, tail: 0.04 }]); });
for (const [key, specs, o = {}] of PLAN) {
  if (!ONLY.test(key)) continue;
  const ch = o.stereo ? 2 : 1, kbps = o.kbps || (o.loop ? 80 : 64);
  const files = o.loop ? [`${key}.mp3`] : specs.map((_, i) => `${key}_${i + 1}.mp3`);
  for (let i = 0; i < files.length; i++) {
    const src = parse(specs[i]); let x = decode(src, ch), L = 0;
    if (!o.loop) x = fades(trimSilence(x, ch).slice(), ch, 0.003, o.tail || 0.015);
    const lv = level(x, ch); let g = Math.pow(10, ((o.db ?? -20) - lv.rms) / 20); g = Math.min(g, 0.93 / (lv.pk || 1));
    for (let j = 0; j < x.length; j++) x[j] *= g;
    if (o.loop) { const bar = o.beat ? beatLen(x, ch) : 0, lp = makeLoop(x, ch, o.cf || 1.5, bar); x = lp.out; L = lp.L; LOOPS[key] = +L.toFixed(4); }
    const size = DRY ? 0 : encode(x, ch, kbps, join(OUT, files[i])); total += size; nfile++;
    console.log(`${files[i].padEnd(30)} ${(x.length / ch / SR).toFixed(2).padStart(6)} s  ${(lv.rms).toFixed(1).padStart(6)} -> ${(o.db ?? -20)} dB  ${(size / 1024).toFixed(0).padStart(4)} Ko  ${specs[i]}${L ? '  boucle ' + L.toFixed(2) + ' s' : ''}`);
  }
}
console.log(`${nfile} fichiers, ${(total / 1048576).toFixed(2)} Mo`);
if (Object.keys(LOOPS).length) console.log('Longueurs de boucle (audio_files.js LOOP_LEN) :', JSON.stringify(LOOPS));
if (Object.keys(VO).length) console.log('Voix (audio_files.js VOICES) :', JSON.stringify(VO));
if (process.argv.includes('--credits')) { // la table, puis la page Crédits du jeu qui en découle (tools/credits.mjs)
  writeFileSync(new URL('../docs/CREDITS_AUDIO.md', import.meta.url), CREDIT(PLAN));
  const { creditsHtml, creditsModule } = await import('./credits.mjs'), html = creditsHtml(CREDIT(PLAN));
  writeFileSync(new URL('../www/credits.html', import.meta.url), html); writeFileSync(new URL('../www/src/credits_text.js', import.meta.url), creditsModule(html));
}
