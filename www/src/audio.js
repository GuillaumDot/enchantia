// www/src/audio.js — Web Audio natif : bus Master/Ambiance/SFX/UI/Music, spatialisation 3D, anti-répétition 4 variantes, musique adaptative en stems.
import { macroSource } from './audio_macro.js';
import { unlockAudio } from './native_bridge.js';
import { getCell } from './grid.js';
import { setFxHooks } from './fx_router.js';
import { ANIM_HOOKS } from './anim_blend.js';
import { getNpc } from './state.js';
import { spawnDecal } from './vfx3d.js';
import { stepAmbience } from './audio_amb.js';
import { stepLocAmbience } from './audio_loc.js';
import { stepWeatherAudio } from './audio_weather.js';
import { wireAudioFx, feedAudioFx } from './audio_fx.js';
import { SYNTH, playSynth } from './audio_synth.js';
import { stepLifeAudio, footstepOf } from './audio_life.js';
import { feedSoundEvents, wireSoundEvents, stepSoundPoll } from './audio_events.js';

const A = { ctx: null, master: null, amb: null, ambLp: null, sfx: null, ui: null, music: null, noise: null, stems: null, combat: false, voices: 0, buf: new Map(), last: new Map(), ambSrc: null, ambGain: null, zone: 0, zoneAmb: null, hb: 0, tick: 0 };
const P = {};
const API = { playAt, playUi, playVariant, setCombatMusic };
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
  A.master = g(0.9, ctx.destination);
  A.ambLp = ctx.createBiquadFilter(); A.ambLp.type = 'lowpass'; A.ambLp.frequency.value = 18000; A.ambLp.connect(A.master);
  A.amb = g(0.5, A.ambLp); A.loc = g(0.5, A.master); A.sfx = g(0.8, A.master); // A.loc : boucles d'intérieur, hors du passe-bas 950 Hz
  A.ui = g(0.6, A.master); A.music = g(0.35, A.master);
  const nb = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = nb.getChannelData(0);
  for (let i = 0, h = 0x9e3779b9; i < d.length; i++) { h = Math.imul(h ^ (h >>> 15), 2246822519); d[i] = ((h >>> 0) / 4294967296) * 2 - 1; }
  A.noise = nb;
  startAmbience(); startStems();
  A.load = load; A.voice = voice; A.shot = (k, x, z, vol) => voice(k, A.amb, x, 4, z, vol); // utilisés par audio_amb.js (boucles + one-shots fichiers)
  for (const k of ['amb_owl', 'amb_wolf_howl', 'beast_crow']) for (let v = 1; v <= 4; v++) load(`./audio/${k}_${v}.mp3`); // préchargement : pas de bip de repli
  return ctx;
}

function load(url) { // fichiers Grok (fallback silencieux -> synthèse)
  if (A.buf.has(url)) return A.buf.get(url);
  const p = fetch(url).then((r) => (r.ok ? r.arrayBuffer() : null)).then((ab) => (ab ? A.ctx.decodeAudioData(ab) : null)).catch(() => null);
  A.buf.set(url, p); p.then((b) => A.buf.set(url, b)); return p;
}

function voice(key, dest, x, y, z, vol = 1, fv = 0, pr = 1) { // variante 1..4 non répétée (ou imposée : fv), pitch ±8 % × pr, gain ±10 %
  const c = A.ctx; if (!c || c.state !== 'running' || A.voices > 18) return;
  const at = key.indexOf('@'); if (at > 0) { pr *= +key.slice(at + 1) || 1; key = key.slice(0, at); } // 'npc_f_pain@1.4' : hauteur imposée (enfant, petit d'une bête)
  const syn = SYNTH[key]; // sons sans fichier : synthèse (audio_synth.js)
  let v = fv || 1 + ((c.currentTime * 997) | 0) % 4; if (!fv && v === A.last.get(key)) v = (v % 4) + 1; A.last.set(key, v);
  if (!syn && !SYN[key] && !A.buf.get(`./audio/${key}_${v}.mp3`)?.duration) { for (let k = 1; k <= 4; k++) load(`./audio/${key}_${k}.mp3`); return; } // famille Bloc 5 pas encore décodée : on charge, sans bip de repli
  const rate = (1 + (((v * 37 + (c.currentTime * 131 | 0)) % 17) / 8 - 1) * 0.08) * pr, gain = vol * (1 + (((v * 53) % 21) / 10 - 1) * 0.1);
  const out = c.createGain(); out.gain.value = gain;
  if (x !== undefined) {
    const p = c.createPanner(); p.panningModel = 'equalpower'; p.distanceModel = 'linear'; p.refDistance = 3; p.maxDistance = 22; p.rolloffFactor = 1;
    p.positionX.value = x; p.positionY.value = Math.max(0, Math.min(8, y > A.gy + 0.05 ? y - A.gy : y)); p.positionZ.value = z; out.connect(p); p.connect(dest); // y : hauteur au-dessus du sol de l'auditeur (une altitude monde, relief.js, y est ramenée)
  } else out.connect(dest);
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
  const fam = winter ? 'snow' : SURF_STEP[surf] || 'grass';
  voice('step_' + fam, A.sfx, mesh.position.x, 0.2, mesh.position.z, vol ?? (mesh.userData.faction === 0 ? 0.8 : 0.5), 0, pr);
  return fam;
}

export function setIndoorMuffle(on) { // intérieur : passe-bas 950 Hz sur l'ambiance, dehors 18 kHz
  if (!A.ctx) return;
  A.indoor = on; const f = A.ambLp.frequency, t = A.ctx.currentTime; f.cancelScheduledValues(t); f.setValueAtTime(f.value, t); f.exponentialRampToValueAtTime(on ? 950 : 18000, t + 0.4);
}

function procStem(kind) { // stem de repli 8 s bouclable : exploration (luth/viole calme) ou combat (percussions/cordes graves)
  const c = A.ctx, sr = c.sampleRate, n = sr * 8, b = c.createBuffer(2, n, sr), L = b.getChannelData(0), R = b.getChannelData(1);
  const notes = kind === 'combat' ? [55, 55, 65.4, 49] : [146.8, 174.6, 196, 220, 174.6, 130.8, 164.8, 196];
  for (let i = 0; i < n; i++) {
    const t = i / sr; let v;
    if (kind === 'combat') {
      const beat = t % 0.5, bar = Math.floor(t / 2) % 4, f = notes[bar];
      v = Math.sin(2 * Math.PI * 60 * beat * Math.exp(-beat * 18)) * Math.exp(-beat * 9) * 0.7 + Math.sin(2 * Math.PI * f * t) * 0.18 * (0.6 + 0.4 * Math.sin(t * 3)) + (((i * 2654435761) >>> 0) / 4294967296 - 0.5) * Math.exp(-((t + 0.25) % 0.5) * 30) * 0.25;
    } else {
      const step = t % 1, f = notes[Math.floor(t) % 8];
      v = (Math.sin(2 * Math.PI * f * t) + 0.4 * Math.sin(4 * Math.PI * f * t)) * Math.exp(-step * 3.5) * 0.35 + Math.sin(2 * Math.PI * 73.4 * t) * 0.08;
    }
    const fade = Math.min(1, t * 20, (8 - t) * 20); L[i] = v * fade; R[i] = v * fade * (kind === 'combat' ? 1 : 0.85);
  }
  return b;
}

function startStems() { // lecture synchronisée des 2 stems, gains croisés
  const c = A.ctx, t0 = c.currentTime + 0.1, mk = (buf, gv) => { const s = c.createBufferSource(), g = c.createGain(); s.buffer = buf; s.loop = true; g.gain.value = gv; s.connect(g); g.connect(A.music); s.start(t0); A.t0 = Math.max(t0, c.currentTime); return { s, g }; };
  A.stems = { explore: mk(procStem('explore'), 1), combat: mk(procStem('combat'), 0) };
  Promise.all([load('./audio/music_explore_stem.mp3'), load('./audio/music_combat_stem.mp3')]).then(([e, k]) => {
    if (!e || !k) return;
    const old = A.stems; A.stems = { explore: mk(e, A.combat ? 0 : 1), combat: mk(k, A.combat ? 1 : 0) };
    old.explore.s.stop(c.currentTime + 0.12); old.combat.s.stop(c.currentTime + 0.12);
  });
}

export function setCombatMusic(on) { // crossfade 1.5 s à l'entrée / sortie de combat
  if (!A.ctx || !A.stems || A.combat === !!on) return;
  A.combat = !!on; const t = A.ctx.currentTime;
  for (const [k, target] of [['explore', on ? 0 : 1], ['combat', on ? 1 : 0]]) { const g = A.stems[k].g.gain; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(target, t + 1.5); }
}

function startAmbience() { // vent/pluie : bruit filtré en boucle sur le bus Ambiance (fichier amb_rain.mp3 si déposé)
  const c = A.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = A.noise; s.loop = true; f.type = 'lowpass'; f.frequency.value = 900; g.gain.value = 0.05;
  s.connect(f); f.connect(g); g.connect(A.amb); s.start(); A.ambSrc = s; A.ambGain = g;
  load('./audio/amb_rain.mp3').then((b) => { if (!b) return; A.rainFile = true; const r = c.createBufferSource(); r.buffer = b; r.loop = true; r.connect(g); r.start(); A.ambSrc.stop(); A.ambSrc = r; });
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
  A.hb -= dt; A.tick -= dt; if (A.tick > 0) return; A.tick = 0.25;
  if (!s.dv || s.playerIdx === undefined) return;
  const p = getNpc(s, s.playerIdx, P), z = Math.min(5, Math.max(1, p.zone | 0)); setZoneAmbience(z);
  stepAmbience(A, A.lx, A.lz, z, s.minute / 60, s.weather, nearestFire(A.app, A.lx, A.lz), 0.25); // vie sonore synthétisée (audio_amb.js)
  stepLocAmbience(A, p.gridX, p.gridY, 0.25); stepWeatherAudio(A, s.weather, z, 0.25); // ambiances de lieux + vent (Bloc 5)
  if (A.game) { stepLifeAudio(A.game, A, API, 0.25); stepSoundPoll(A.game, API, p); } // bruits de la vie proche, ruisseau, quêtes, posture
  if (p.hp > 0 && p.hp < p.maxHp * 0.25 && A.hb <= 0) { playUi('ui_heartbeat_low'); A.hb = 0.9; }
}

function face(yaw) { // l'oreille suit le regard de la caméra : ce qui est à droite de l'écran sonne à droite
  const l = A.ctx && A.ctx.listener; if (!l || A.yaw === yaw) return; A.yaw = yaw;
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  if (l.forwardX) { l.forwardX.value = fx; l.forwardY.value = 0; l.forwardZ.value = fz; l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0; } else if (l.setOrientation) l.setOrientation(fx, 0, fz, 0, 1, 0);
}
// Son du jeu coupé dans les Réglages : le moteur s'endort, la musique du téléphone continue seule (session « ambient », native_bridge).
unlock.sound = (on) => { const c = A.ctx; if (c) (on ? c.resume() : c.suspend()).catch(() => {}); return !!on; };

export function updateListener(x, y, z, weather, winter, dt) { // appelé chaque frame (0 allocation)
  const c = A.ctx; if (!c) return;
  const l = c.listener; A.lx = x; A.lz = z;
  if (l.positionX) { l.positionX.value = x; l.positionY.value = y + 12; l.positionZ.value = z; } else l.setPosition(x, y + 12, z);
  A.winter = winter;
  const target = weather === 3 ? 0.5 : weather === 2 ? 0.32 : A.rainFile ? 0 : weather === 4 ? 0.22 : 0.05; // fichier de pluie : seulement s'il pleut (le vent a sa boucle, audio_weather.js)
  A.ambGain.gain.value += (target - A.ambGain.gain.value) * Math.min(1, dt);
}

export function wireGameAudio(app) { // branche fx_router, anim (pas), toits (muffle), projectiles
  const ctx = app.ctx; A.grid = app.state.grid; A.app = ctx;
  A.game = app;
  setFxHooks({ music: setCombatMusic, events: (a, ev) => { feedAudioFx(a, ev); feedSoundEvents(a, ev, API); },
    sound: (k, m) => { if (!m) return playUi(k); playAt(k, m.position.x, 1, m.position.z); if (k === 'hit' || k === 'crit') playAt('clash', m.position.x, 1.2, m.position.z, 0.6); },
    impact: (m, a) => { if (a && Math.hypot(a.position.x - m.position.x, a.position.z - m.position.z) > 3.5) playAt('bow_release', a.position.x, 1.4, a.position.z); } });
  ANIM_HOOKS.footstep = (m) => { const f = footstepOf(m.userData), fam = f[0] > 0 ? playSurfaceFootstep(m, app.state.grid, f[0], f[1]) : ''; if (f[2]) playAt(f[2] === 2 ? 'syn_slither' : 'syn_hoof', m.position.x, 0.2, m.position.z, f[0] * 1.2, f[1]); // pas par espèce (audio_life.js)
    if (m.userData.faction === 0 && (fam === 'snow' || fam === 'mud')) spawnDecal(ctx.vfx, fam === 'snow' ? 3 : 7, m.position.x, m.position.z, 0.35, { y: m.position.y }); }; // empreintes : neige, boue
  if (typeof document !== 'undefined') document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('button'); if (b) playUi(b.closest('.win') ? 'ui_parchment' : 'ui_iron_click'); }, { passive: true });
  ctx.onIndoor = setIndoorMuffle;
  if (ctx.phys) ctx.phys.onImpact = (kind, x, y, z) => playAt(kind <= 1 ? 'arrow_impact' : 'wood_shatter', x, y, z);
  wireAudioFx(app, A, API); wireSoundEvents(app, A, API);
  A.macro = (key, x, z, o) => macroSource(app.state, key, x, z, o); // cloches, loups, grondements : vraies sources lointaines
  ctx.onAudioFrame = (s, dt, gx, gz) => { A.gy = ctx.focus ? Math.max(0, ctx.focus.y - 0.9) : 0; updateListener(gx, 0, gz, s.weather, s.season, dt); face(ctx.rotA || 0); playerPulse(s, dt); };
  return A;
}
