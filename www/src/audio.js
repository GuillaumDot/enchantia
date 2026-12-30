// www/src/audio.js — Web Audio natif : bus Master/Ambiance/SFX/UI/Music, son 3D surround (audio_space.js), anti-répétition 4 variantes,
// musique seulement en combat, selon le danger (music_combat.js). Aucune musique d'exploration : le monde se fait entendre seul.
import { macroSource } from './audio_macro.js';
import { unlockAudio } from './native_bridge.js';
import { getCell } from './grid.js';
import { setFxHooks } from './fx_router.js';
import { ANIM_HOOKS } from './anim_blend.js';
import { getNpc, createWorldState, dispatchIntent } from './state.js';
import { spawnDecal } from './vfx3d.js';
import { stepAmbience } from './audio_amb.js';
import { stepLocAmbience } from './audio_loc.js';
import { stepWeatherAudio } from './audio_weather.js';
import { wireAudioFx, feedAudioFx } from './audio_fx.js';
import { SYNTH, playSynth } from './audio_synth.js';
import { stepLifeAudio, footstepOf } from './audio_life.js';
import { wireClipSounds } from './audio_clips.js';
import { feedSoundEvents, wireSoundEvents, stepSoundPoll } from './audio_events.js';
import { SP, spatialIn, installReverb, stepSpace } from './audio_space.js'; import { heardKind } from './heard.js';
import { sfHook } from './sf_body.js'; import { startCombatMusic, stopCombatMusic, stepCombatMusic, MUS } from './music_combat.js';
import { windOf } from './climate.js';
import { say as sayVoice, hush } from './audio_voice.js';
import { stepNature } from './audio_nature.js';
import { feedActSounds, stepRattle } from './audio_acts.js';
import { REAL, loadAll, loopIt } from './audio_files.js';
import { createEar, stepEar } from './audio_ear.js';
import { wireV22, soundV22, feedV22 } from './audio_v22.js'; import { pulseV22 } from './audio_v22_life.js'; // sons EAV-5 (refonte v22)
import { stepElemAudio, feedElemAudio, wireElemAudio, ELEM_MIX } from './audio_elem.js'; // éléments, travail, signaux (EAV-6, assets v22.2)
import { soundStore } from './audio_mem.js'; import { mixOf } from './audio_soft.js'; // sons EAV-5 ramenés dans le mélange et adoucis

const A = { ctx: null, master: null, amb: null, ambLp: null, sfx: null, ui: null, music: null, noise: null, voices: 0, buf: soundStore(), last: new Map(), ambSrc: null, ambGain: null, zone: 0, zoneAmb: null, hb: 0, tick: 0 };
const P = {};
const API = { playAt, playUi, playVariant, setCombatMusic, say: (i, what, lvl, o) => sayVoice(A, A.game, i, what, lvl, o), hush: (i) => hush(A, i) }; // say : mimique d'un habitant (audio_voice.js)
const SURF_STEP = ['grass', 'mud', 'stone', 'stone', 'water', 'mud', 'stone', 'snow', 'wood']; // GridCell Surface -> famille de pas
// Synthèse de repli : [type, fréquence, durée, volume] ; 'n' = bruit filtré (passe-bande)
const SYN = {
  step_grass: ['n', 900, 0.07, 0.18], step_mud: ['n', 380, 0.09, 0.22], step_stone: ['n', 2400, 0.05, 0.2], step_wood: ['n', 650, 0.06, 0.24], step_snow: ['n', 1500, 0.1, 0.16], step_water: ['n', 520, 0.12, 0.2],
  hit: ['n', 1900, 0.09, 0.4], crit: ['n', 1200, 0.18, 0.5], miss: ['sine', 300, 0.08, 0.12], clash: ['triangle', 1650, 0.16, 0.25],
  wood_shatter: ['n', 700, 0.22, 0.45], bow_release: ['triangle', 180, 0.12, 0.3], arrow_impact: ['n', 1100, 0.06, 0.3], ui_tap: ['triangle', 660, 0.05, 0.2], ui_open: ['sine', 440, 0.12, 0.2],
  spell_fire: ['n', 600, 0.35, 0.4], spell_frost: ['sine', 1800, 0.3, 0.22], spell_shadow: ['sine', 120, 0.45, 0.35], grisou_detonate: ['n', 180, 0.6, 0.7], door_creak: ['sawtooth', 140, 0.4, 0.12],
  hit_crit_dismember: ['n', 800, 0.3, 0.6], ui_iron_click: ['n', 3200, 0.04, 0.25], ui_parchment: ['n', 4200, 0.12, 0.12], ui_heartbeat_low: ['sine', 55, 0.18, 0.5]
};

export async function unlock() { // au premier tap iOS (WKWebView exige un geste)
  const ctx = await unlockAudio(); if (!ctx || A.ctx) return ctx;
  A.ctx = ctx;
  const g = (v, to) => { const n = ctx.createGain(); n.gain.value = v; n.connect(to); return n; };
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -10; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.25; comp.connect(ctx.destination); // plus de couches : le maître ne sature jamais
  A.master = g(0.9, comp);
  A.ambLp = ctx.createBiquadFilter(); A.ambLp.type = 'lowpass'; A.ambLp.frequency.value = 18000; A.ambLp.connect(A.master);
  const ear = createEar(A, A.master); // l'oreille du héros : ce qu'il entend, endormi, ivre (audio_ear.js)
  A.amb = g(0.5, A.ambLp); A.loc = g(0.5, ear); A.sfx = g(0.62, ear); // A.loc : boucles d'intérieur, hors du passe-bas 950 Hz ; SFX plus bas : l'oreille est sur la tête du héros
  A.ui = g(0.6, A.master); A.music = g(0.35, A.master);
  const nb = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = nb.getChannelData(0);
  for (let i = 0, h = 0x9e3779b9; i < d.length; i++) { h = Math.imul(h ^ (h >>> 15), 2246822519); d[i] = ((h >>> 0) / 4294967296) * 2 - 1; }
  A.noise = nb;
  installReverb(A, ear); startAmbience();
  A.load = load; A.voice = voice; A.shot = (k, x, z, vol) => voice(k, A.amb, x, 4, z, vol); // utilisés par audio_amb.js (boucles + one-shots fichiers)
  for (const k of ['amb_owl', 'amb_wolf_howl', 'beast_crow_idle', 'beast_rooster', 'beast_puppy', 'beast_lamb', 'beast_chick']) for (let v = 1; v <= (REAL[k] || 4); v++) { const u = `./audio/${k}_${v}.mp3`; A.buf.pin.add(u); load(u); } // préchargement : pas de bip de repli
  return ctx;
}

function load(url) { // fichiers Grok (fallback silencieux -> synthèse)
  if (A.buf.has(url)) return A.buf.get(url);
  const p = fetch(url).then((r) => (r.ok ? r.arrayBuffer() : null)).then((ab) => (ab ? A.ctx.decodeAudioData(ab) : null)).catch(() => null);
  A.buf.set(url, p); p.then((b) => A.buf.set(url, b)); return p;
}

function voice(key, dest, x, y, z, vol = 1, fv = 0, pr = 1) { // variante 1..4 non répétée (ou imposée : fv), pitch ±8 % × pr, gain ±10 %
  const c = A.ctx; if (!c || c.state !== 'running' || A.voices > 18) return;
  const at = key.indexOf('@'); if (at > 0) { pr *= +key.slice(at + 1) || 1; key = key.slice(0, at); } // 'beast_cow_idle@1.2' : hauteur imposée (chaque bête la sienne, son petit plus aigu)
  const nf = REAL[key], n = nf || 4; // vrais enregistrements (audio_files.js) : préférés à la synthèse dès qu'ils sont décodés
  let v = fv ? ((fv - 1) % n) + 1 : 1 + ((c.currentTime * 997) | 0) % n; if (!fv && n > 1 && v === A.last.get(key)) v = (v % n) + 1; A.last.set(key, v);
  const real = nf && A.buf.get(`./audio/${key}_${v}.mp3`)?.duration; if (nf && !real) loadAll(A, key, nf);
  const syn = real ? null : SYNTH[key]; // sinon synthèse (audio_synth.js), le temps du décodage
  if (!syn && !SYN[key] && !A.buf.get(`./audio/${key}_${v}.mp3`)?.duration) { if (!nf) for (let k = 1; k <= 4; k++) load(`./audio/${key}_${k}.mp3`); return; } // famille Bloc 5 pas encore décodée : on charge, sans bip de repli
  let rate = (1 + (((v * 37 + (c.currentTime * 131 | 0)) % 17) / 8 - 1) * 0.08) * pr, gain = vol * (1 + (((v * 53) % 21) / 10 - 1) * 0.1), cap = 0;
  const mx = real && mixOf(key, v, c.currentTime); if (mx) { gain *= mx[0]; rate *= mx[1]; cap = mx[2]; } // EAV-5 : niveau de main, aigus plafonnés, chaque coup un peu autre
  const out = c.createGain(); out.gain.value = gain;
  if (x !== undefined) SP.key = key, SP.cap = cap, out.connect(spatialIn(A, dest, x, y, z, 1, false, dest === A.sfx ? heardKind(key) : -1, gain)); // HRTF, distance, air, murs, vent, réverbération ; onde de ce qu'on entend (heard.js), pas pour l'ambiance
  else out.connect(dest);
  A.voices++;
  const done = () => { A.voices--; };
  if (syn) { setTimeout(done, playSynth(A, key, out, rate) * 1000); return; }
  const buf = A.buf.get(`./audio/${key}_${v}.mp3`);
  if (buf && !(buf instanceof Promise)) { const s = c.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate; s.connect(out); s.onended = done; s.start(); return; }
  if (buf === undefined) load(`./audio/${key}_${v}.mp3`);
  const def = SYN[key] || SYN.ui_tap, t = c.currentTime, env = c.createGain();
  env.gain.setValueAtTime(def[3], t); env.gain.exponentialRampToValueAtTime(0.0001, t + def[2]); env.connect(out);
  let src;
  if (def[0] === 'n') { src = c.createBufferSource(); src.buffer = A.noise; src.playbackRate.value = rate; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = def[1] * rate; f.Q.value = 1.2; src.connect(f); f.connect(env); src.start(t, (v * 0.17) % 0.8, def[2] + 0.05); }
  else { src = c.createOscillator(); src.type = def[0]; src.frequency.setValueAtTime(def[1] * rate, t); src.frequency.exponentialRampToValueAtTime(def[1] * rate * 0.6, t + def[2]); src.connect(env); src.start(t); src.stop(t + def[2] + 0.03); }
  src.onended = done;
}

export function playAt(key, x, y, z, vol = 1, pr = 1) { voice(key, A.sfx, x, y, z, vol, 0, pr); }
export function playUi(key, vol = 1, pr = 1) { voice(key, A.ui, undefined, 0, 0, vol, 0, pr); }
export function playVariant(key, v, x, y, z, vol = 1) { voice(key, x === undefined ? A.ui : A.sfx, x, y, z, vol, v); } // variante imposée (piège, tonnerre, récompense majeure)

export function playSurfaceFootstep(mesh, grid, vol, pr) {
  if (!A.ctx || !mesh) return;
  const g = grid || A.grid, x = Math.round(mesh.position.x / 2), z = Math.round(mesh.position.z / 2);
  const surf = g ? getCell(g, x, z) & 15 : 0, winter = A.winter > 0.5 && surf < 2;
  const fam = winter ? 'snow' : SURF_STEP[surf] || 'grass', wd = fam === 'water' && A.game ? stepElemAudio.wade(A.game.state, x, z) : ''; // jusqu'à mi-corps : pas lourd
  voice(wd || 'step_' + fam, A.sfx, mesh.position.x, 0.2, mesh.position.z, (vol ?? (mesh.userData.faction === 0 ? 0.8 : 0.5)) * (wd ? ELEM_MIX.step_wade : 1), 0, pr);
  return fam;
}

export function setIndoorMuffle(on) { // intérieur : passe-bas 950 Hz sur l'ambiance, dehors 18 kHz
  if (!A.ctx) return;
  A.indoor = on; const f = A.ambLp.frequency, t = A.ctx.currentTime; f.cancelScheduledValues(t); f.setValueAtTime(f.value, t); f.exponentialRampToValueAtTime(on ? 950 : 18000, t + 0.4);
}

export function setCombatMusic(on) { // entrée / sortie de combat (fx_router) : la musique naît et meurt avec le combat
  const s = A.game && A.game.state; if (!A.ctx || !s) return false;
  if (on) { startCombatMusic(A, s); A.amb.gain.setTargetAtTime(0.32, A.ctx.currentTime, 0.8); } else { stopCombatMusic(A, s); A.amb.gain.setTargetAtTime(0.5, A.ctx.currentTime, 2); } // l'ambiance s'efface un peu sous la musique
  return MUS.on;
}

setCombatMusic.hush = (sec) => { if (!A.ctx || A.hushT > A.ctx.currentTime) return; const g = A.music.gain, t = A.ctx.currentTime, v = g.value; A.hushT = t + sec + 1; g.setValueAtTime(v, t); g.linearRampToValueAtTime(v * 0.12, t + 0.25); g.setValueAtTime(v * 0.12, t + sec); g.linearRampToValueAtTime(v, t + sec + 0.9); }; // le silence juste avant un coup décisif (sf_stage.js)

function startAmbience() { // vent/pluie : bruit filtré en boucle sur le bus Ambiance (fichier amb_rain.mp3 si déposé)
  const c = A.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = A.noise; s.loop = true; f.type = 'lowpass'; f.frequency.value = 900; g.gain.value = 0.05;
  s.connect(f); f.connect(g); g.connect(A.amb); s.start(); A.ambSrc = s; A.ambGain = g;
  load('./audio/amb_rain.mp3').then((b) => { if (!b) return; A.rainFile = true; const r = c.createBufferSource(); r.start(0, loopIt(r, b, 'amb_rain')); r.connect(g); A.ambSrc.stop(); A.ambSrc = r; }); // vraie pluie (0 A.D.), boucle sans couture
}

const ZONE_AMB = ['', 'amb_z1_village', 'amb_z2_marches', 'amb_z3_swamp', 'amb_z4_ruins', 'amb_z5_peaks'];
function setZoneAmbience(z) { // amb_z1..z5 (noms Grok) : fondu enchaîné 2 s entre zones, silence si fichier absent
  if (!A.ctx || z === A.zone) return; A.zone = z;
  const c = A.ctx, t = c.currentTime, old = A.zoneAmb;
  if (old) { old.g.gain.cancelScheduledValues(t); old.g.gain.setValueAtTime(old.g.gain.value, t); old.g.gain.linearRampToValueAtTime(0, t + 2); old.s.stop(t + 2.1); A.zoneAmb = null; }
  Promise.resolve(load(`./audio/${ZONE_AMB[z]}.mp3`)).then((b) => { // load rend le tampon déjà décodé au 2e passage dans une zone (pas une promesse)
    if (!b || A.zone !== z) return;
    const s = c.createBufferSource(), g = c.createGain(), n = c.currentTime; s.buffer = b; s.loop = true; g.gain.setValueAtTime(0, n); g.gain.linearRampToValueAtTime(0.35, n + 2);
    s.connect(g); g.connect(A.amb); s.start(); A.zoneAmb = { s, g };
  });
}

const FIRE = [0, 0, 0];
function nearestFire(c, x, z) { // feu de camp le plus proche (tableau ctx.fires du rendu)
  if (!c || !c.fireCount) return null; let bd = 1e9;
  for (let j = 0; j < c.fireCount; j++) { const d = (c.fires[j * 3] - x) ** 2 + (c.fires[j * 3 + 2] - z) ** 2; if (d < bd) { bd = d; FIRE[0] = c.fires[j * 3]; FIRE[1] = c.fires[j * 3 + 1]; FIRE[2] = c.fires[j * 3 + 2]; } }
  return FIRE;
}
function playerPulse(s, dt) { // 4 Hz : zone courante (ambiance) + battement de cœur sous 25 % PV
  A.hb -= dt; A.tick -= dt; if (A.tick <= 0) { A.tick = 0.25; A.part = 1; A.buf.step(0.25); } else if (!A.part) return; // sons muets rendus (audio_mem.js)
  const k = A.part; A.part = k < 4 ? k + 1 : 0; if (!s.dv || s.playerIdx === undefined) return; // le travail d'un battement est réparti sur quatre images : d'un bloc, il faisait un à-coup quatre fois par seconde
  const p = getNpc(s, s.playerIdx, P), z = Math.min(5, Math.max(1, p.zone | 0)); if (k === 1) { setZoneAmbience(z); stepElemAudio(A, s, p, 0.25); pulseV22(s, p, z, 0.25); } // lits EAV-5 d'abord : A.bed dit aux boucles de main de se taire
  if (k === 2) stepAmbience(A, A.lx, A.lz, z, s.minute / 60, s.weather, A.elemFire ? null : nearestFire(A.app, A.lx, A.lz), 0.25); // vie sonore synthétisée (audio_amb.js)
  if (k === 3) { stepEar(A, s); stepSpace(A, s.grid, A.lx, A.lz, windOf(s), 0.25); stepNature(A, s, p.gridX, p.gridY, 0.25); stepLocAmbience(A, p.gridX, p.gridY, 0.25); stepWeatherAudio(A, s.weather, z, 0.25); } // ambiances de lieux + vent (Bloc 5)
  if (k !== 4) return; if (A.game) { stepLifeAudio(A.game, A, API, 0.25); stepSoundPoll(A.game, API, p); } // bruits de la vie proche, ruisseau, quêtes, posture
  if (p.hp > 0 && p.hp < p.maxHp * 0.25 && A.hb <= 0) { playUi('ui_heartbeat_low'); A.hb = 0.9; }
}

function face(yaw) { // l'oreille suit le regard de la caméra : ce qui est à droite de l'écran sonne à droite
  const l = A.ctx && A.ctx.listener; if (!l || Math.abs(A.yaw - yaw) < 0.0087) return; A.yaw = yaw; // un demi-degré : pas de mise à jour pour rien
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw), t = A.ctx.currentTime;
  if (l.forwardX) { l.forwardX.setTargetAtTime(fx, t, 0.03); l.forwardY.value = 0; l.forwardZ.setTargetAtTime(fz, t, 0.03); l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0; } else if (l.setOrientation) l.setOrientation(fx, 0, fz, 0, 1, 0); // glissé 30 ms : pas de clic au virage
}
// Son du jeu coupé dans les Réglages : le moteur s'endort, la musique du téléphone continue seule (session « ambient », native_bridge).
unlock.sound = (on) => { const was = unlockAudio.off; unlockAudio.off = !on; const c = A.ctx; if (on && was && !c) unlock().catch(() => {}); // partie ouverte son coupé (rien n'avait été créé, la musique du téléphone jouait seule) : il naît sur ce geste
  if (c) (on ? c.resume() : c.suspend()).catch(() => {}); return !!on; }; // coupé : les gestes ne le relancent plus
unlock.surround = (on) => { SP.hrtf = on !== false; return SP.hrtf; }; // Réglages « Son 3D » : HRTF (casque) ou panoramique simple (haut-parleur)
unlock.music = (on) => { MUS.off = on === false; if (MUS.off && MUS.on) stopCombatMusic(A, null, 'swap'); return !MUS.off; }; // Réglages « Musique de combat »

export function updateListener(x, y, z, weather, winter, dt) { // appelé chaque frame (0 allocation) : x, z = corps du héros
  const c = A.ctx; if (!c) return;
  const l = c.listener; A.lx = SP.lx = x; A.lz = SP.lz = z;
  if (l.positionX) { l.positionX.value = x; l.positionY.value = y + 1.6; l.positionZ.value = z; } else l.setPosition(x, y + 1.6, z); // l'oreille sur la tête du héros, en temps réel
  A.winter = winter;
  const target = A.bed && (A.bed.rain || A.bed.wind === 'amb_storm') ? 0 : weather === 3 ? 0.5 : weather === 2 ? 0.32 : A.rainFile ? 0 : weather === 4 ? 0.22 : 0.05; // fichier de pluie : seulement s'il pleut (le vent a sa boucle, audio_weather.js)
  A.ambGain.gain.value += (target - A.ambGain.gain.value) * Math.min(1, dt);
}

wireGameAudio.voice = (ext) => { // aperçu d'une voix pendant la création : le héros à venir (hero_start.heroExt) dit un mot, tout près (ui_dream.js)
  const V = wireGameAudio.voice, s = V.s || (V.s = createWorldState(7, 4)), at = { position: { x: A.lx || 0, y: 0, z: A.lz || 0 } }, i = s.npcCount ? 0 : dispatchIntent(s, { type: 'spawn', npc: { gridX: 0, gridY: 0, bitFlags: 3 } }); s.ext[i] = { ...ext, age: 22 }; s._vid = null; // un autre corps, une autre voix : rien de retenu (voice_id.js)
  return sayVoice(A, { state: s, ctx: { entityMeshes: new Map([[getNpc(s, i, {}).entityId, at]]) } }, i, 'greet', 'talk', { cut: 1, emo: 0 });
};
export function wireGameAudio(app) { // branche fx_router, anim (pas), toits (muffle), projectiles
  const ctx = app.ctx; A.grid = app.state.grid; A.app = ctx;
  A.game = app;
  sfHook.hush = setCombatMusic.hush; setFxHooks({ music: setCombatMusic, events: (a, ev) => { feedAudioFx(a, ev); feedV22(a, ev); feedSoundEvents(a, ev, API); feedActSounds(a, ev, API, A.winter > 0.5); feedElemAudio(a, ev); },
    sound: (k, m, e) => { if (soundV22(k, m, e)) return; if (!m) return playUi(k); playAt(k, m.position.x, 1, m.position.z); if (k === 'hit' || k === 'crit') playAt('clash', m.position.x, 1.2, m.position.z, 0.6); },
    impact: (m, a) => { if (a && Math.hypot(a.position.x - m.position.x, a.position.z - m.position.z) > 3.5) playAt('bow_release', a.position.x, 1.4, a.position.z); } });
  ANIM_HOOKS.footstep = (m) => { const f = footstepOf(m.userData), fam = f[0] > 0 ? playSurfaceFootstep(m, app.state.grid, f[0], f[1]) : ''; stepRattle(app, m, API); if (f[2]) playAt(f[2] === 2 ? 'syn_slither' : 'syn_hoof', m.position.x, 0.2, m.position.z, f[0] * 1.2, f[1]); // pas par espèce (audio_life.js)
    if (m.userData.faction === 0 && (fam === 'snow' || fam === 'mud')) spawnDecal(ctx.vfx, fam === 'snow' ? 3 : 7, m.position.x, m.position.z, 0.35, { y: m.position.y }); }; // empreintes : neige, boue
  if (typeof document !== 'undefined') document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('button'); if (b) playUi(b.closest('.win') ? 'ui_parchment' : 'ui_iron_click'); }, { passive: true });
  ctx.onIndoor = setIndoorMuffle;
  if (ctx.phys) ctx.phys.onImpact = (kind, x, y, z) => playAt(kind <= 1 ? 'arrow_impact' : 'wood_shatter', x, y, z);
  wireAudioFx(app, A, API); wireSoundEvents(app, A, API);
  wireClipSounds(app, A, API, (m, v, pr) => playSurfaceFootstep(m, app.state.grid, v, pr)); // bruitage des gestes et des bêtes (audio_clips.js)
  wireElemAudio(A, { at: playAt, ui: playUi }); wireV22(app, A, API); // gestes de travail, combat, grimpe, lits d'ambiance EAV-5 (après wireClipSounds : il reprend TOUCH.sound)
  A.macro = (key, x, z, o) => macroSource(app.state, key, x, z, o); // cloches, loups, grondements : vraies sources lointaines
  ctx.onAudioFrame = (s, dt, gx, gz) => { A.gy = ctx.focus ? Math.max(0, ctx.focus.y - 0.9) : 0; const m = s.playerIdx >= 0 && ctx.entityMeshes ? ctx.entityMeshes.get(getNpc(s, s.playerIdx, P).entityId) : null; // son corps, pas le centre de sa case
    updateListener(m ? m.position.x : gx, 0, m ? m.position.z : gz, s.weather, s.season, dt); face(ctx.rotA || 0); playerPulse(s, dt); stepCombatMusic(A, s, dt); };
  return A;
}
