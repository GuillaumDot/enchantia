#!/usr/bin/env node
// tools/pw/audio.mjs — Écouter sans oreille : rend hors ligne (OfflineAudioContext, Chromium) les sons synthétisés du jeu et donne
// crête / RMS / durée, ou écrit un .wav à écouter ailleurs. Aucune dépendance au jeu lancé : la page importe les modules de www/src.
//   node tools/pw/audio.mjs --synth [regex]                 chaque recette SYNTH (audio_synth.js) : crête, RMS ; signale silence et saturation
//   node tools/pw/audio.mjs --nature [regex] [--wav x.wav] voix de la nature (audio_nature.NATURE_PLAY) : jour léger, nuit inquiétante
//   node tools/pw/audio.mjs --music 0,2,4 [--bars 8] [--heat 0.6] [--wav /tmp/m.wav]   morceaux de combat (music_score + music_inst)
//   node tools/pw/audio.mjs --voice [regex] [--emo anger] [--level shout] [--wav x.wav]  mimiques des PNJ, 4 timbres, émotion, niveau
//   node tools/pw/audio.mjs --game [--secs 40] [--at 38,132]            partie réelle : nuit, jour, combat ; voix de nature entendues, morceau, nœuds audio
//   node tools/pw/audio.mjs --foley [--secs 30]            partie réelle : instants de clip qui sonnent (bourg, gestes du héros), bêtes en forêt
//   node tools/pw/audio.mjs --voices [--secs 40] [--town brumeval] [--beasts cow,sheep]   partie réelle : voix des êtres. Au bourg puis près des bêtes : comédiens chargés,
//       phrases dites (par comédien et par genre), sons sans mots, cris de bêtes joués (fichiers), mémoire des banques, puis banques rendues loin du bourg
//   node tools/pw/audio.mjs --ir                            réponses impulsionnelles des lieux (audio_space.buildIR) : longueur, temps de calcul
//   node tools/pw/audio.mjs --mix [--keys a,b] [--root /tmp/base] [--scenes --secs 20]   partie réelle : banc du vrai moteur (chaque variante
//       jouée seule à 3 m, énergie sur le bus SFX ; familles à 8 : main 1..4 / EAV-5 5..8) ; --scenes : niveau du bus SFX et du maître au
//       bourg de jour et en combat, familles jouées ; --root : la même chose sur un autre arbre (avant/après) ; --rec x.mp3 : la sortie du
//       jeu pendant le banc, à écouter (une variante toutes les 2,2 s, dans l'ordre de --keys)
// Repères : crête 0,1-0,9 (au-delà de 1 : saturation, sous 0,02 : inaudible) ; RMS d'un morceau de musique 0,05-0,25.
import fs from 'fs';
import { spawnSync } from 'child_process';
import { launch, serve, openGame, hour, sleep, run, tp } from './lib.mjs';

const argv = process.argv.slice(2), opt = (k, d = null) => { const i = argv.indexOf(k); return i < 0 ? d : argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : true; };
const MODE = argv.find((a) => ['--synth', '--nature', '--music', '--voice', '--voices', '--ir', '--game', '--foley', '--mix'].includes(a)) || '--synth', ARG = opt(MODE), WAV = opt('--wav');
const PAGE = `<!doctype html><meta charset="utf-8"><script type="module">
const S = '/src/', st = (d) => { let p = 0, q = 0; for (let c = 0; c < d.numberOfChannels; c++) { const x = d.getChannelData(c); for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]); if (v > p) p = v; q += x[i] * x[i]; } } return { peak: +p.toFixed(3), rms: +Math.sqrt(q / (d.length * d.numberOfChannels)).toFixed(4), dur: +d.duration.toFixed(2) }; };
const noiseOf = (c) => { const b = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0); for (let i = 0, h = 0x9e3779b9; i < d.length; i++) { h = Math.imul(h ^ (h >>> 15), 2246822519); d[i] = ((h >>> 0) / 4294967296) * 2 - 1; } return b; };
const wav = (d) => { const n = d.length, ch = d.numberOfChannels, buf = new DataView(new ArrayBuffer(44 + n * ch * 2)), w = (o, s) => { for (let i = 0; i < s.length; i++) buf.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); buf.setUint32(4, 36 + n * ch * 2, true); w(8, 'WAVEfmt '); buf.setUint32(16, 16, true); buf.setUint16(20, 1, true); buf.setUint16(22, ch, true); buf.setUint32(24, d.sampleRate, true); buf.setUint32(28, d.sampleRate * ch * 2, true); buf.setUint16(32, ch * 2, true); buf.setUint16(34, 16, true); w(36, 'data'); buf.setUint32(40, n * ch * 2, true);
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) buf.setInt16(44 + (i * ch + c) * 2, Math.max(-1, Math.min(1, d.getChannelData(c)[i])) * 32767, true);
  let s = ''; const u = new Uint8Array(buf.buffer); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
window.run = async (mode, arg) => {
  const out = [];
  if (mode === '--synth') { const { SYNTH, playSynth } = await import(S + 'audio_synth.js'); const re = new RegExp(arg === true || !arg ? '.' : arg);
    for (const k of Object.keys(SYNTH).filter((k) => re.test(k))) { const c = new OfflineAudioContext(2, 44100 * 7, 44100), A = { ctx: c, noise: noiseOf(c) }; const g = c.createGain(); g.connect(c.destination); playSynth(A, k, g, 1); const d = await c.startRendering(); out.push({ k, ...st(d), wav: window.WAV ? wav(d) : '' }); } }
  if (mode === '--nature') { const { NATURE_PLAY } = await import(S + 'audio_nature.js'), { synthKit } = await import(S + 'audio_synth.js'), re = new RegExp(arg === true || !arg ? '.' : arg); let h = 7; const r = () => ((h = Math.imul(h ^ (h >>> 15), 2246822519) + 0x6d2b79f5 | 0) >>> 0) / 4294967296;
    for (const k of Object.keys(NATURE_PLAY).filter((k) => re.test(k))) { const c = new OfflineAudioContext(2, 44100 * 7, 44100), A = { ctx: c, noise: noiseOf(c) }, g = c.createGain(); g.connect(c.destination); const len = NATURE_PLAY[k](synthKit(A, g, 1), 0.05, r); const d = await c.startRendering(); out.push({ k, len: +len.toFixed(2), ...st(d), wav: window.WAV ? wav(d) : '' }); } }
  if (mode === '--music') { const { SCORES, stepNotes } = await import(S + 'music_score.js'), { INST } = await import(S + 'music_inst.js'), { buildIR } = await import(S + 'audio_space.js');
    for (const tier of String(arg === true ? '0,1,2,3,4' : arg).split(',').map(Number)) {
      const bars = +(window.BARS || 4), heat = +(window.HEAT || 0.6), sp = stepNotes.secPerStep(tier), c = new OfflineAudioContext(2, Math.ceil(44100 * (bars * 16 * sp + 3)), 44100), M = { ctx: c, noise: noiseOf(c) };
      const g = c.createGain(), comp = c.createDynamicsCompressor(), cv = c.createConvolver(), wet = c.createGain(); g.gain.value = 0.35; comp.threshold.value = -16; comp.ratio.value = 3; g.connect(comp); comp.connect(c.destination);
      cv.buffer = buildIR(c, { rt: 1.6, pre: 14, er: [[21, 0.3], [43, 0.2]], damp: 4200 }); wet.gain.value = 0.22; g.connect(wet); wet.connect(cv); cv.connect(c.destination);
      const ev = []; let n = 0; for (let b = 0; b < bars; b++) for (let s = 0; s < 16; s++) { stepNotes(tier, b, s, heat, ev); for (const e of ev) { INST[e[0]](M, g, 0.05 + (b * 16 + s + (e[4] || 0)) * sp, e[1], e[2], Math.max(0.05, e[3] * sp)); n++; } }
      const d = await c.startRendering(); out.push({ k: SCORES[tier].key, notes: n, ...st(d), wav: window.WAV ? wav(d) : '' }); } }
  if (mode === '--voice') { const V = await import(S + 'voice_mimic.js'), AV = await import(S + 'audio_voice.js'), re = new RegExp(arg === true || !arg ? '.' : arg);
    const who = [{ sex: 0, age: 3, str: 0.8 }, { sex: 1, age: 3 }, { sex: 0, age: 1 }, { sex: 1, age: 6, cha: 0.9 }];
    for (const k of Object.keys(V.MIMICS).filter((k) => re.test(k))) for (const w of who) { const c = new OfflineAudioContext(2, 44100 * 3, 44100), A = { ctx: c, noise: noiseOf(c) }, g = c.createGain(); g.connect(c.destination);
      const vo = V.voiceFrom(w.sex, w.age, w.str || 0.5, w.cha || 0.5, 7), d0 = AV.speak(A, g, vo, V.MIMICS[k], { emo: window.EMO || '', level: window.LVL || 'talk' }); const d = await c.startRendering(); out.push({ k: k + '/' + (w.sex ? 'f' : 'm') + w.age, len: +d0.toFixed(2), ...st(d), wav: window.WAV ? wav(d) : '' }); } }
  if (mode === '--ir') { const { buildIR } = await import(S + 'audio_space.js'), { SPACES } = await import(S + 'audio_env.js'), c = new OfflineAudioContext(2, 44100, 44100);
    for (const k of Object.keys(SPACES)) { const t = performance.now(), b = buildIR(c, SPACES[k]); out.push({ k, dur: +b.duration.toFixed(2), ms: +(performance.now() - t).toFixed(1), ...st(b) }); } }
  return out;
};
window.ready = true;
</script>`;

if (MODE === '--voices') { // voix des êtres en vraie partie : ce que voice_bank charge et redit, ce que les bêtes crient
  const { page, close, errors } = await openGame({ w: 422, h: 195 }), secs = +opt('--secs', 40) || 40, name = String(opt('--town', '')), rows = []; // petite fenêtre : swiftshader rend lentement, et le son du jeu avance au pas des images
  await page.mouse.click(210, 100); await page.evaluate(() => import('./src/audio.js').then((a) => a.unlock()));
  await page.evaluate(() => Promise.all([import('./src/voice_bank.js'), import('./src/audio_v22.js')]).then(([B, M]) => { const A = M.wireV22.state.A, W = (window.__vx = { said: [], files: {}, VB: B.VB }), set = B.VB.out.set.bind(B.VB.out);
    B.VB.out.set = (k, v) => { W.said.push(String(k).split('|')[0]); return set(k, v); }; // chaque phrase ou cri redit passe par ce cache (voice_bank.redite)
    const st = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...x) { if (this.buffer && !this.loop) for (const [u, b] of A.buf) if (b === this.buffer) { const k = u.replace(/^.*\/audio\//, '').replace(/_\d+\.mp3$/, ''); if (/^(beast_|vo_|amb_owl|amb_wolf)/.test(k)) W.files[k] = (W.files[k] || 0) + 1; break; } return st.apply(this, x); }; }));
  let t0 = Date.now(), g0 = 0; const gameT = () => page.evaluate(() => window.__vx.VB.t), waitG = async (g, cap) => { const a = await gameT(), r = Date.now(); while ((await gameT()) - a < g && Date.now() - r < cap * 1000) await sleep(500); }; // g secondes d'horloge du son (voice_bank), cap secondes réelles au plus
  const take = async (label) => { const g = await gameT(); rows.push([`${label} — ${(g - g0).toFixed(0)} s de jeu en ${((Date.now() - t0) / 1000).toFixed(0)} s réelles`, await page.evaluate(() => import('./src/audio_voice.js').then((V) => { const W = window.__vx, VB = W.VB, o = { said: W.said.splice(0), files: W.files, banks: [...VB.banks.keys()], tr: VB.tr.size, out: VB.out.size, sec: VB.sec, mem: 0, n: V.say.n.slice() }; W.files = {}; V.say.n[0] = V.say.n[1] = 0;
    for (const T of VB.tr.values()) for (const v of Object.values(T || {})) if (v && v.BYTES_PER_ELEMENT) o.mem += v.byteLength; return o; }))]); g0 = await gameT(); t0 = Date.now(); };
  const at = await run(page, `import('./src/settlement.js').then((T) => { const t = '${name}' ? T.SETTLEMENTS.find((x) => x.key === '${name}' || String(x.name).toLowerCase() === '${name.toLowerCase()}') : T.SETTLEMENTS[0]; return t ? [t.x, t.y, t.name] : T.SETTLEMENTS.map((x) => x.key); })`);
    if (at.length !== 3 || typeof at[2] !== 'string' || typeof at[0] !== 'number') { await close(); throw new Error('bourg inconnu : ' + name + ' (clés : ' + at.join(', ') + ')'); }
  await tp(page, at[0], at[1]); await hour(page, 10); await sleep(3000); await page.evaluate(() => window.__vx.said.splice(0)); g0 = await gameT(); t0 = Date.now();
  for (let k = 0; k < 4; k++) { // le héros va se planter près de quatre habitants, l'un après l'autre : leurs comédiens se chargent, leurs répliques sortent
    const to = await run(page, `import('./src/state.js').then((S) => { const p = S.getNpc(s, s.playerIdx, {}), L = []; for (const m of ctx.entityMeshes.values()) { const u = m.userData; if (u.beast || !(u.entityId > 0) || u.entityId - 1 === s.playerIdx) continue; const n = S.getNpc(s, u.entityId - 1, {}); if (n.bitFlags & 1) L.push([(n.gridX - p.gridX) ** 2 + (n.gridY - p.gridY) ** 2, n.gridX, n.gridY]); } L.sort((a, b) => a[0] - b[0]); const t = L[Math.min(L.length - 1, ${k} * 3)]; return t ? [t[1] + 1, t[2]] : null; })`);
    if (to) await tp(page, to[0], to[1]); await waitG(secs / 5, secs * 1.5); }
  await take(`bourg (${at[2]})`);
  const seen = []; for (const kind of String(opt('--beasts', 'cow,sheep,chicken,hound')).split(',')) { // à 3 cases d'une bête de chaque sorte, le temps d'un cri de repos
    const b = await run(page, `import('./src/state.js').then((S) => { for (const m of ctx.entityMeshes.values()) if (m.userData.beast && m.userData.kind === '${kind}') { const n = S.getNpc(s, m.userData.entityId - 1, {}); if (n.bitFlags & 1) return [n.gridX, n.gridY]; } return null; })`);
    if (b) { seen.push(kind); await tp(page, b[0] + 3, b[1]); await waitG(secs / 3, secs * 1.5); } }
  await take(`bêtes (${seen.join(', ') || 'aucune en vue'})`);
  await tp(page, at[0] + 400, at[1] + 400); await waitG(58, 200); await take('loin de tout');
  const cnt = (L, f) => { const c = {}; for (const k of L) { const g = f(k); if (g) c[g] = (c[g] || 0) + 1; } return Object.entries(c).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k}×${n}`).join(' ') || '—'; };
  let said = 0; for (const [l, o] of rows) { const vp = o.said.filter((k) => k.startsWith('vp_')); said += vp.length;
    console.log(`\n${l} : ${o.banks.length} comédien(s) en mémoire (${o.banks.join(' ') || '—'}), ${o.tr} fichiers analysés, ${(o.mem / 1048576).toFixed(1)} Mo ; cache des redites ${o.out} (${o.sec.toFixed(0)} s)`);
    console.log(`  répliques : ${o.n[0]} par un comédien, ${o.n[1]} en voix de synthèse (comédien pas encore décodé)`);
    console.log(`  phrases dites ${vp.length} : par comédien ${cnt(vp, (k) => k.split('_')[1])} · par genre ${cnt(vp, (k) => k.split('_')[2])}`);
    console.log(`  sons sans mots (redits) : ${cnt(o.said.filter((k) => k.startsWith('vo_')), (k) => k.replace(/_\d+$/, ''))}`);
    console.log(`  fichiers joués tels quels : ${Object.entries(o.files).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k}×${n}`).join(' ') || '—'}`); }
  if (!said) console.log('ÉCHEC : aucune phrase dite par une banque de comédien');
  if (errors.length) console.error(errors.join('\n'));
  await close(); process.exit(!said || errors.length ? 1 : 0);
}
if (MODE === '--foley') { // bruitage des gestes (audio_clips.js) : ce que le jeu fait vraiment entendre, clip par clip
  const { page, close, errors } = await openGame({ w: 844, h: 390 }), secs = +opt('--secs', 30) || 30, log = {};
  await page.mouse.click(420, 200); await page.evaluate(() => import('./src/audio.js').then((a) => a.unlock()));
  await page.evaluate(() => Promise.all([import('./src/anim_touch.js'), import('./src/anim_blend.js')]).then(([T, B]) => { const L = (window.__fol = []), s0 = T.TOUCH.sound, b0 = B.ANIM_HOOKS.beastFx;
    T.TOUCH.sound = (n, m, c) => { const t = m.userData.folT; s0(n, m, c); L.push((m.userData.folT !== t ? '♪ ' : '· ') + c + '.' + n); };
    B.ANIM_HOOKS.beastFx = (m, R, a, sh, th) => { const t = m.userData.folT; b0(m, R, a, sh, th); if (m.userData.folT !== t) L.push('♪ ' + m.userData.kind + '.' + a); }; }));
  const take = async (label) => { const L = await page.evaluate(() => window.__fol.splice(0)); const c = {}; for (const k of L) c[k] = (c[k] || 0) + 1; log[label] = c; };
  const mid = await run(page, "import('./src/settlement.js').then((T) => [T.SETTLEMENTS[0].x, T.SETTLEMENTS[0].y])"); await tp(page, mid[0], mid[1]); await hour(page, 10, secs); await sleep(2000); await page.evaluate(() => window.__fol.splice(0));
  for (const g of ['clap', 'sit_down', 'get_up', 'cough', 'dodge_l', 'stagger_back', 'kneel_down', 'read', 'stretch']) { // le héros joue ses gestes
    await run(page, `import('./src/anim3d.js').then((A) => A.playAction(ctx.entityMeshes.get(s.playerIdx + 1) || [...ctx.entityMeshes.values()][0], '${g}'))`); await sleep(1800); }
  await sleep(secs * 500); await take('bourg');
  for (const kind of ['cow', 'horse', 'stag', 'wolf', 'sheep']) { // à 3 cases d'une bête de chaque sorte : elle broute, boit, s'ébroue, flaire (LOD < 15 m)
    const at = await run(page, `import('./src/state.js').then((S) => { for (const m of ctx.entityMeshes.values()) if (m.userData.beast && m.userData.kind === '${kind}') { const n = S.getNpc(s, m.userData.entityId - 1, {}); if (n.bitFlags & 1) return [n.gridX, n.gridY]; } return null; })`);
    if (at) { await tp(page, at[0] + 3, at[1]); await sleep(secs * 250); } }
  await take('bêtes');
  for (const [l, c] of Object.entries(log)) console.log(`${l} : ` + (Object.entries(c).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k}×${n}`).join('  ') || '—'));
  const heard = Object.values(log).reduce((n, c) => n + Object.keys(c).filter((k) => k[0] === '♪').length, 0);
  if (!heard) console.log('ÉCHEC : aucun geste n\'a sonné');
  if (errors.length) console.error(errors.join('\n'));
  await close(); process.exit(!heard || errors.length ? 1 : 0);
}
if (MODE === '--mix') { // ce que le jeu envoie vraiment au bus SFX (avant réverbération) et au maître, fenêtres de 93 ms
  const root = opt('--root'), { page, close, errors } = await openGame({ w: 844, h: 390, secure: true, ...(root ? { root } : {}) }), secs = +opt('--secs', 20) || 20, rows = [];
  await page.mouse.click(420, 200); await page.evaluate(() => import('./src/audio.js').then((a) => a.unlock()));
  await page.evaluate(() => import('./src/audio_v22.js').then((M) => { const A = M.wireV22.state.A, W = (window.__mix = { sfx: [], all: [], fam: {} }), tap = (n) => { const a = A.ctx.createAnalyser(); a.fftSize = 4096; n.connect(a); return a; };
    const as = tap(A.sfx), am = tap(A.master), buf = new Float32Array(4096), rms = (a) => { a.getFloatTimeDomainData(buf); let q = 0; for (const x of buf) q += x * x; return q / buf.length; };
    setInterval(() => { W.sfx.push(rms(as)); W.all.push(rms(am)); }, 93);
    const st = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...x) { if (this.buffer && !this.loop) for (const [u, b] of A.buf) if (b === this.buffer) { const k = u.replace(/^.*\/audio\//, '').replace(/\.mp3$/, ''); W.fam[k] = (W.fam[k] || 0) + 1; break; } return st.apply(this, x); }; }));
  const take = async (label) => { const W = await page.evaluate(() => { const W = window.__mix, o = { sfx: W.sfx.splice(0), all: W.all.splice(0), fam: W.fam }; W.fam = {}; return o; });
    const db = (e) => (e > 1e-12 ? 10 * Math.log10(e) : -120), on = W.sfx.filter((e) => e > 1e-7), srt = [...W.sfx].sort((a, b) => a - b), q = (p) => db(srt[Math.floor(p * (srt.length - 1))] || 0);
    rows.push([label, db(on.reduce((a, b) => a + b, 0) / (on.length || 1)), q(0.95), db(srt[srt.length - 1] || 0), db(W.all.reduce((a, b) => a + b, 0) / (W.all.length || 1)), Math.round(100 * on.length / (W.sfx.length || 1)), W.fam]); };
  if (argv.includes('--scenes')) {
  const mid = await run(page, "import('./src/settlement.js').then((T) => [T.SETTLEMENTS[0].x, T.SETTLEMENTS[0].y])"); await tp(page, mid[0], mid[1]); await hour(page, 10, secs);
  await sleep(3000); await page.evaluate(() => { window.__mix.sfx.length = window.__mix.all.length = 0; window.__mix.fam = {}; }); await sleep(secs * 1000); await take('bourg');
  await run(page, "import('./src/combat.js').then((C) => import('./src/state.js').then((S) => { const p = S.getNpc(s, s.playerIdx, {}); for (let k = 0; k < 3; k++) S.dispatchIntent(s, { type: 'spawn', npc: { gridX: p.gridX + 2 + k, gridY: p.gridY + 1, faction: 2, level: 6, hp: 70, maxHp: 70, bitFlags: 4096 } }); C.enterCombat(s, s.playerIdx); }))");
  await sleep(secs * 1000); await take('combat');
  }
  // banc : chaque variante jouée seule par le vrai moteur (audio.playVariant) à 3 m du héros, sur une colline calme. Un compteur sur le
  // fil audio (AudioWorklet, sans sortie : tiré seul) somme l'énergie du bus SFX : insensible à la lenteur de swiftshader.
  const KEYS = String(opt('--keys', 'step_grass,step_stone,step_mud,hit_blade,crit,parry,hit_axe,hit_mace,swing_sword,swing_axe,guard_break,dodge_roll,beast_bite,beast_charge,act_chop,act_anvil,act_hoe_dig,act_mine,act_climb_grip_stone,act_harvest,act_forge_quench,vo_sigh_m')).split(',');
  const at = String(opt('--at', '-52,14')).split(',').map(Number); await tp(page, at[0], at[1]); await hour(page, 13, 5); await sleep(2500);
  if (opt('--rec')) await page.evaluate(() => { window.__REC = true; });
  const bench = await page.evaluate(async (KEYS) => { const M = await import('./src/audio_v22.js'), AU = await import('./src/audio.js'), F = await import('./src/audio_files.js'), A = M.wireV22.state.A;
    const code = 'class M extends AudioWorkletProcessor { constructor() { super(); this.e = 0; this.p = 0; this.port.onmessage = () => { this.port.postMessage([this.e, this.p]); this.e = 0; this.p = 0; }; } process(I) { for (const ch of I[0] || []) for (const x of ch) { this.e += x * x; if (x > this.p) this.p = x; else if (-x > this.p) this.p = -x; } return true; } } registerProcessor(\'meter\', M);';
    await A.ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
    const mt = new AudioWorkletNode(A.ctx, 'meter', { numberOfInputs: 1, numberOfOutputs: 0 }); A.sfx.connect(mt);
    const wait = (ms) => new Promise((r) => setTimeout(r, ms)), read = () => new Promise((r) => { mt.port.onmessage = (e) => r(e.data); mt.port.postMessage(0); }), out = {};
    let rec = null, chunks = []; if (window.__REC) { const dst = A.ctx.createMediaStreamDestination(); A.master.connect(dst); rec = new MediaRecorder(dst.stream); rec.ondataavailable = (e) => chunks.push(e.data); rec.start(); } // --rec : ce que sort le jeu
    await read(); await wait(1500); const floor = await read();
    for (const k of KEYS) { const n = F.REAL[k] || 4, half = n === 8 ? [[1, 2, 3, 4], [5, 6, 7, 8]] : [[...Array(n)].map((_, i) => i + 1)]; out[k] = [];
      for (let v = 1; v <= n; v++) await A.load(`./audio/${k}_${v}.mp3`);
      for (const part of half) { let e = 0, pk = 0; for (const v of part) { await read(); const t = A.ctx.currentTime; AU.playVariant(k, v, A.lx + 3, 1, A.lz, 1); while (A.ctx.currentTime - t < 2.2) await wait(100); const r = await read(); e += r[0]; pk = Math.max(pk, r[1]); } out[k].push([e / part.length, pk]); } }
    let ogg = ''; if (rec) { await new Promise((r) => { rec.onstop = r; rec.stop(); }); const b = new Uint8Array(await new Blob(chunks).arrayBuffer()); for (let i = 0; i < b.length; i += 0x8000) ogg += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); ogg = btoa(ogg); }
    return { floor: floor[0] / 1.5, sr: A.ctx.sampleRate, out, ogg }; }, KEYS);
  if (bench.ogg) { const REC = String(opt('--rec')), tmp = REC + '.webm'; fs.writeFileSync(tmp, Buffer.from(bench.ogg, 'base64')); spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', tmp, '-ac', '2', '-b:a', '128k', REC]); fs.unlinkSync(tmp); console.log('écrit', REC); }
  const dB = (e) => (e > 1e-14 ? 10 * Math.log10(e) : -140);
  console.log(`\nbanc (3 m, colline ${at}) : énergie d'un coup sur le bus SFX (dB, intégrale de 2,2 s), crête — fond ${dB(bench.floor * 2.2).toFixed(1)} dB par 2,2 s`);
  for (const [k, parts] of Object.entries(bench.out)) console.log(k.padEnd(24) + parts.map(([e, pk], i) => `${parts.length > 1 ? (i ? 'EAV-5 ' : 'main  ') : '      '}${dB(e / bench.sr).toFixed(1).padStart(6)} dB  crête ${(20 * Math.log10(pk || 1e-9)).toFixed(1).padStart(6)}`).join('   '));
  console.log('scène    SFX (actif)  95 %   crête   maître  actif  familles jouées (fichiers)');
  for (const [l, a, p95, pk, all, act, fam] of rows) console.log(`${l.padEnd(8)} ${a.toFixed(1).padStart(8)} ${p95.toFixed(1).padStart(7)} ${pk.toFixed(1).padStart(7)} ${all.toFixed(1).padStart(8)} ${String(act).padStart(4)} %  ` + Object.entries(Object.entries(fam).reduce((o, [k, n]) => { const f = k.replace(/_\d+$/, ''); o[f] = (o[f] || 0) + n; return o; }, {})).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, n]) => `${k}×${n}`).join(' '));
  if (errors.length) console.error(errors.join('\n'));
  await close(); process.exit(errors.length ? 1 : 0);
}
if (MODE === '--game') { // partie réelle : l'oreille du jeu, sans haut-parleur
  const { page, close, errors } = await openGame({ w: 844, h: 390 }), secs = +opt('--secs', 40) || 40;
  await page.evaluate(() => { const f = window.fetch, L = (window.__aud = []); window.fetch = (u, o) => f(u, o).then((r) => { if (/\/audio\//.test(String(u))) L.push([String(u).replace(/^.*\/audio\//, ''), r.ok]); return r; }); }); // fichiers son demandés
  await page.mouse.click(420, 200); await page.evaluate(() => import('./src/audio.js').then((a) => a.unlock()));
  const probe = () => page.evaluate(() => Promise.all(['audio_nature', 'music_combat', 'audio_space'].map((m) => import(`./src/${m}.js`))).then(([n, m, sp]) => ({ nature: n.stepNature.state.log.slice(), env: sp.SP.info.env, hrtf: sp.SP.hrtf, verb: !!sp.SP.verb, music: m.MUS.on, tier: m.MUS.tier, played: m.MUS.played, file: m.MUS.file ? m.MUS.file.tier : -1, ear: [Math.round(sp.SP.lx / 2), Math.round(sp.SP.lz / 2)], trees: sp.SP.info.trees })));
  const rows = [], at = String(opt('--at', '38,132')).split(',').map(Number); await tp(page, at[0], at[1]); await sleep(3000); // forêt du monde des captures (openGame, graine 7)
  // sous swiftshader le pouls sonore tourne 4 fois moins vite : on n'attend pas le premier tirage de chaque voix
  for (const [label, h] of [['nuit', 23], ['jour', 9]]) { await hour(page, h, secs / 2); await sleep(1500); await page.evaluate(() => import('./src/audio_nature.js').then((n) => { const S = n.stepNature.state; S.log.length = 0; S.next.fill(0.001); S.gap = 0; })); await sleep(secs * 500); rows.push([label, await probe()]); }
  await run(page, "import('./src/combat.js').then((C) => import('./src/state.js').then((S) => { const p = S.getNpc(s, s.playerIdx, {}); for (let k = 0; k < 3; k++) S.dispatchIntent(s, { type: 'spawn', npc: { gridX: p.gridX + 2 + k, gridY: p.gridY + 1, faction: 2, level: 6, hp: 70, maxHp: 70, bitFlags: 4096 } }); C.enterCombat(s, s.playerIdx); }))");
  await sleep(12000); rows.push(['combat', await probe()]);
  for (const [l, r] of rows) console.log(`${l.padEnd(7)} oreille ${r.ear} lieu ${String(r.env).padEnd(7)} (${r.trees} arbres) HRTF ${r.hrtf} salle ${r.verb} · nature : ${r.nature.join(' ') || '—'} · musique ${r.music ? 'palier ' + r.tier + (r.file >= 0 ? ', enregistrée' : ', ' + r.played + ' notes') : 'non'}`);
  const got = await page.evaluate(() => window.__aud), fam = {}; for (const [u, ok] of got) { const k = u.replace(/(_\d+)?\.mp3$/, ''); fam[k] = (fam[k] || '') + (ok ? '+' : '!'); }
  console.log(`fichiers son : ${got.length} demandés, ${got.filter((g) => !g[1]).length} absents · ` + Object.entries(fam).map(([k, v]) => k + (v.includes('!') ? '(absent)' : '')).join(' '));
  const bad = !rows[2][1].music || rows[0][1].music || rows[1][1].music;
  if (bad) console.log('ÉCHEC : la musique doit jouer en combat et seulement en combat');
  if (errors.length) console.error(errors.join('\n'));
  await close(); process.exit(bad || errors.length ? 1 : 0);
}
const { page, close, errors } = await launch({ w: 400, h: 300 });
await serve(page, undefined, (p) => (p === '/__audio.html' ? { body: PAGE } : null));
await page.goto('http://g/__audio.html'); await page.waitForFunction(() => window.ready === true, null, { timeout: 20000 });
await page.evaluate(([b, h, w, e, l]) => { window.BARS = b; window.HEAT = h; window.WAV = w; window.EMO = e; window.LVL = l; }, [opt('--bars', 4), opt('--heat', 0.6), !!WAV, opt('--emo', ''), opt('--level', 'talk')]);
const rows = await page.evaluate(([m, a]) => window.run(m, a), [MODE, ARG]).catch((e) => { console.error(String(e)); return []; });
let bad = 0;
for (const r of rows) {
  const flag = MODE === '--ir' ? '' : r.peak > 1 ? '  SATURE' : r.peak < 0.02 && MODE !== '--ir' ? '  MUET' : '';
  if (flag) bad++;
  console.log(`${r.k.padEnd(28)} crête ${String(r.peak).padEnd(6)} RMS ${String(r.rms).padEnd(7)} ${r.dur ?? ''} s${r.notes ? ` · ${r.notes} notes` : ''}${r.ms !== undefined ? ` · ${r.ms} ms` : ''}${r.len !== undefined ? ` · ${r.len} s` : ''}${flag}`);
}
if (WAV && rows.length) { rows.filter((r) => r.wav).forEach((r, i, all) => { const f = all.length > 1 ? String(WAV).replace(/\.wav$/, `_${r.k.replace(/\W+/g, '_')}.wav`) : WAV; fs.writeFileSync(f, Buffer.from(r.wav, 'base64')); console.log('écrit', f); }); }
if (errors.length) console.error(errors.join('\n'));
await close();
process.exit(bad || errors.length ? 1 : 0);
