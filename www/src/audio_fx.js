// www/src/audio_fx.js — Sons de jeu du Bloc 5 branchés sur les événements du cœur : voix PNJ (effort / douleur / alerte, homme ou femme),
// cris de bêtes (aggro, attaque, blessure), SFX (pièces, forge, fouille, coffre, quête, pièges, sommeil), musique de boss chargée à la
// demande et variante de combat une fois sur deux. Limites : 1 voix par PNJ toutes les 2 s, 3 voix à la fois.
import { getNpc } from './state.js';
import { deriveNpcLook } from './npc_look.js';
import { beastKind, isBoss } from './herd.js';
import { playThunder } from './audio_weather.js';
import { craftSound } from './audio_events.js';

const N = {}, CRY = /^(wolf|boar|bear|stag|hound|horse|rat|crow|wyrm)$/, LAST = new Map(), LIVE = [];
export const TRAP_VARIANT = Object.freeze({ snare: 1, bear_trap: 2, spike_pit: 3, deadfall: 3, tripwire_bell: 4, oil_slick: 1 });
const SYN_CRY = { cow: 'syn_cow', sheep: 'syn_sheep', goat: 'syn_goat', chicken: 'syn_chicken', pig: 'syn_pig', eel: 'syn_eel' }; // pas de fichier : audio_synth.js
const M = { n: 0, mode: 'explore', extra: {} }; // stems supplémentaires : { var, boss } -> { s, g, url }
let P = null, AU = null;

export function voiceKey(s, idx, kind) { // 'npc_f_pain', 'beast_wolf', 'syn_cow' (bétail : synthèse)… '@1.4' = voix plus aiguë (enfant, petit) ; null : espèce muette
  const n = getNpc(s, idx, N), e = s.ext[idx], age = n.ageLife & 7;
  if (n.bitFlags & 256) { const k = beastKind(n, e), f = CRY.test(k) ? 'beast_' + k : SYN_CRY[k] || null; return f && e && e.cub != null && s.day - e.cub < 8 ? (f === 'syn_chicken' ? 'syn_chick' : f + '@1.4') : f; }
  if (age < 1) return 'syn_baby'; // nourrisson : il pleure
  return age < 2 ? `npc_f_${kind}@1.4` : `npc_${deriveNpcLook.sexOf(n, e) ? 'f' : 'm'}_${kind}`; // enfant : voix de femme montée d'une quinte
}

function say(app, idx, kind, mesh, vol = 1) { // voix spatialisée, limitée
  const s = app.state, now = AU.ctx ? AU.ctx.currentTime : 0, key = voiceKey(s, idx, kind);
  while (LIVE.length && LIVE[0] < now) LIVE.shift();
  if (!key || LIVE.length >= 3 || now - (LAST.get(idx) || -9) < 2) return false;
  LAST.set(idx, now); LIVE.push(now + 1.2);
  const m = mesh || app.ctx.entityMeshes.get(getNpc(s, idx, N).entityId);
  if (m) P.playAt(key, m.position.x, 1.5, m.position.z, vol); else P.playUi(key);
  return true;
}

function fade(g, v, t, d = 1.5) { g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(v, t + d); }

function extraStem(key, then) { // stem calé sur la même grille que explore / combat (offset = temps écoulé % 24 s)
  const A = AU, url = `./audio/music_${key === 'boss' ? 'boss' : 'combat_var'}_stem.mp3`;
  if (M.extra[key]) return then(M.extra[key]);
  Promise.resolve(A.load(url)).then((b) => {
    if (!b || !b.duration || M.extra[key]) return;
    const c = A.ctx, s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.loop = true; g.gain.value = 0;
    s.connect(g); g.connect(A.music); s.start(0, Math.max(0, c.currentTime - (A.t0 || 0)) % b.duration);
    then(M.extra[key] = { s, g, url });
  });
}

export function setMusicMode(mode) { // 'explore' | 'combat' | 'var' | 'boss' ; fondu 1,5 s comme setCombatMusic
  const A = AU; if (!A || !A.ctx || !A.stems) return M.mode;
  M.mode = mode; const t = A.ctx.currentTime, on = mode !== 'explore';
  P.setCombatMusic(on); // explore <-> combat (stems de base)
  if (on) fade(A.stems.combat.g.gain, mode === 'combat' ? 1 : mode === 'boss' ? 0.4 : 0, t);
  for (const k in M.extra) fade(M.extra[k].g.gain, k === mode ? 1 : 0, t);
  if (mode === 'var' || mode === 'boss') extraStem(mode, (x) => { if (M.mode === mode) { const n = A.ctx.currentTime; fade(x.g.gain, 1, n); fade(A.stems.combat.g.gain, mode === 'boss' ? 0.4 : 0, n); } });
  const boss = M.extra.boss;
  if (boss && mode !== 'boss') { boss.s.stop(t + 1.6); A.buf.delete(boss.url); delete M.extra.boss; } // ≈ 8,5 Mo décodés rendus après le combat
  return mode;
}

function onCombat(app, start) {
  if (!start) return setMusicMode('explore');
  const s = app.state, cb = s.combat; let boss = false;
  if (cb) for (let i = 0; i < cb.n; i++) boss = boss || isBoss(s, cb.slots[i]);
  return setMusicMode(boss ? 'boss' : ++M.n % 2 ? 'combat' : 'var'); // variante un combat sur deux
}

export function feedAudioFx(app, ev) { // événements du cœur (drainés par main -> fx_router)
  const s = app.state;
  for (const e of ev) {
    if (e.t === 'hit') {
      if (e.dmg > 0) say(app, e.d, 'pain');
      if (getNpc(s, e.a, N).bitFlags & 256 ? (s.tick + e.a) % 2 === 0 : (s.tick + e.a) % 3 === 0) say(app, e.a, 'effort', null, 0.8); // 1 attaque sur 3
    } else if (e.t === 'miss') { if ((s.tick + e.a) % 3 === 0) say(app, e.a, 'effort', null, 0.7); }
    else if (e.t === 'trap') { const m = app.ctx.entityMeshes.get(getNpc(s, e.idx, N).entityId); P.playVariant('trap', TRAP_VARIANT[e.trap] || 1, m ? m.position.x : undefined, 0.5, m ? m.position.z : 0); say(app, e.idx, 'pain'); }
    else if (e.t === 'quest_done') P.playVariant('quest_done', e.major ? 4 : 1 + (s.tick % 3)); // 4 = récompense majeure
    else if (e.t === 'coin') P.playUi('coin');
    else if (e.t === 'loot') P.playUi(e.got && e.got.copper ? 'coin' : 'loot_search');
    else if (e.t === 'loot_open') P.playUi('loot_search');
    else if (e.t === 'intent' && e.ok && e.type === 'chest') P.playUi('chest_open');
    else if (e.t === 'crafted' && !craftSound(e.out)) P.playVariant('forge', /ingot|sword|axe|mace|dagger|spear|mail|plate|helm|hatchet|pickaxe|sickle|hook|bolt/.test(e.out || '') ? 4 : 1 + (s.tick % 3)); // 4 = trempe (métal)
    else if (e.t === 'sleep') P.playUi('sleep');
    else if (e.t === 'guards_called') P.playUi(`npc_${s.tick & 1 ? 'f' : 'm'}_alert`);
    else if (e.t === 'combat_start' || e.t === 'combat_end') onCombat(app, e.t === 'combat_start');
  }
}

export function wireAudioFx(app, A, play) { // appelé par audio.wireGameAudio
  AU = A; P = play;
  app.onThreatVoice = (idx, mesh) => say(app, idx, 'alert', mesh);
  app.ctx.onThunder = (v) => playThunder(A, v);
  return M;
}
feedAudioFx.music = M;
