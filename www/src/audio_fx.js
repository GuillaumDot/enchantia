// www/src/audio_fx.js — Sons de jeu du Bloc 5 branchés sur les événements du cœur : voix PNJ (effort / douleur / alerte, homme ou femme),
// cris de bêtes (aggro, attaque, blessure), SFX (pièces, forge, fouille, coffre, quête, pièges, sommeil). La musique de combat est dans
// music_combat.js (selon le danger). Limites : 1 voix par PNJ toutes les 2 s, 3 voix à la fois.
import { getNpc } from './state.js';
import { beastKind } from './herd.js';
import { playThunder } from './audio_weather.js';
import { craftSound } from './audio_events.js';
import { REAL } from './audio_files.js';
import { cryKey, beastPitch, takeOf, takesOf } from './beast_voice.js';
import { voiceIdOf } from './voice_id.js';
import { WORDLESS } from './voice_lines.js';
import { CRIES, BEASTS } from './voice_banks.js';
import { cry } from './audio_voice.js';
import { roomAt } from './interiors.js';

const N = {}, H = {}, LAST = new Map(), LIVE = [], TURN = new Map();
export const TRAP_VARIANT = Object.freeze({ snare: 1, bear_trap: 2, spike_pit: 3, deadfall: 3, tripwire_bell: 4, oil_slick: 1 });
let P = null, AU = null, APP = null;

// Un petit : 0 né du jour … 1 adulte (ext.cub : jour de naissance, 8 jours).
const cubOf = (s, e) => (e && e.cub != null ? Math.max(0, Math.min(1, (s.day - e.cub) / 8)) : 1);
// Clé du cri d'un être, à sa hauteur : 'beast_wolf_hurt@0.93' (son gabarit, son sang, son âge : beast_voice), 'vo_pain_f@1.12' (voice_id) ;
// null : espèce muette. L'agneau, le veau, le poussin et le chiot ont leur voix à eux quand on en a une.
const YOUNG = { sheep: 'lamb', cow: 'calf', chicken: 'chick', hound: 'puppy', wolf: 'puppy' };
export function voiceKey(s, idx, kind) {
  const n = getNpc(s, idx, N), e = s.ext[idx], age = n.ageLife & 7;
  if (n.bitFlags & 256) {
    const k = beastKind(n, e), cub = cubOf(s, e), yk = cub < 0.7 && kind !== 'attack' && kind !== 'effort' && YOUNG[k] ? 'beast_' + YOUNG[k] : '';
    if (yk && REAL[yk]) return yk + '@' + (beastPitch(s, idx, n, 1) * (0.9 + 0.2 * (1 - cub))).toFixed(2);
    if (kind === 'howl' && k === 'wolf' && REAL.amb_wolf_howl) return 'amb_wolf_howl@' + beastPitch(s, idx, n, cub).toFixed(2);
    const key = cryKey(k, kind); return key && key + '@' + beastPitch(s, idx, n, cub).toFixed(2);
  }
  if (age < 1) return 'vo_baby'; // nourrisson : il pleure
  const v = voiceIdOf(s, idx), x = v.kid ? 'c' : v.sex ? 'f' : 'm', g = kind === 'alert' ? 'attack' : kind;
  for (const q of WORDLESS[g] || ['effort']) for (const y of x === 'c' ? ['c', 'f'] : [x]) if (CRIES[`vo_${q}_${y}`]) return `vo_${q}_${y}@${Math.max(0.75, Math.min(1.5, v.f0 / (y === 'm' ? 113 : y === 'c' ? 290 : 203))).toFixed(2)}`;
  return null;
}

function say(app, idx, kind, mesh, vol = 1, force = false) { // voix spatialisée, limitée (force : le dernier cri passe toujours)
  const s = app.state, now = AU.ctx ? AU.ctx.currentTime : 0, key = voiceKey(s, idx, kind);
  while (LIVE.length && LIVE[0] < now) LIVE.shift();
  if (!key || (!force && (LIVE.length >= 3 || now - (LAST.get(idx) || -9) < 2))) return false;
  const m = mesh || app.ctx.entityMeshes.get(getNpc(s, idx, N).entityId); if (!m) return false; // pas de corps près du héros (une bête tuée à l'autre bout de l'île) : il n'entend rien, et cela ne compte pas dans les trois voix
  LAST.set(idx, now); LIVE.push(now + 1.2); if (LAST.size > 256) LAST.clear(); return cryAt(s, idx, kind, m, vol, P, key);
}
// Le cri d'un être là où il est : un habitant par son gosier (audio_voice.cry ; pas encore décodé : rien, jamais un bip), une bête par l'une de
// ses deux façons de crier. Sans moteur son (tests), la clé seule. Q : les fonctions de jeu d'audio.js.
export function cryAt(s, idx, kind, m, vol = 1, Q = P, k0 = '') {
  const key = k0 || voiceKey(s, idx, kind), base = key ? key.split('@')[0] : ''; if (!key || !m || !Q) return false;
  if (base.startsWith('vo_') && AU && AU.ctx && AU.buf) return cry(AU, s, idx, base === 'vo_baby' ? 'baby' : kind, m.position.x, 1.5, m.position.z, vol, !/^(work|idle|laugh)$/.test(kind)) > 0;
  const sp = base.split('_')[1], n = takesOf(base) || REAL[base] || 0, t = (TURN.get(idx) || 0) + 1; TURN.set(idx, t); if (TURN.size > 256) TURN.clear();
  if (AU && AU.bsp && BEASTS[sp] && !AU.bsp.has(sp)) AU.bsp.set(sp, 0); // audio_v22_life rend l'espèce 60 s après
  if (n && Q.playVariant) Q.playVariant(key, takeOf(s, getNpc(s, idx, N).entityId, base, n, t), m.position.x, 1.2, m.position.z, vol); else Q.playAt(key, m.position.x, 1.2, m.position.z, vol);
  return true;
}

function nearVoice(app) { // l'habitant le plus proche du héros (12 m), éveillé : -1 si personne
  const s = app.state, h = app.ctx.entityMeshes.get(getNpc(s, s.playerIdx, H).entityId); let b = -1, bd = 144; if (!h) return -1;
  for (const m of app.ctx.entityMeshes.values()) { const u = m.userData, i = (u.entityId | 0) - 1; if (u.beast || i < 0 || i === s.playerIdx || i >= s.npcCount) continue; const d = (m.position.x - h.position.x) ** 2 + (m.position.z - h.position.z) ** 2; if (d < bd && (getNpc(s, i, N).bitFlags & 3) === 1 && !roomAt.apart(N.gridX, N.gridY, H.gridX, H.gridY)) { bd = d; b = i; } }
  return b;
}

export function feedAudioFx(app, ev) { // événements du cœur (drainés par main -> fx_router)
  const s = app.state;
  for (const e of ev) {
    if (e.t === 'hit') {
      if (e.dmg > 0) say(app, e.d, 'pain');
      if (getNpc(s, e.a, N).bitFlags & 256 ? (s.tick + e.a) % 2 === 0 : (s.tick + e.a) % 3 === 0) say(app, e.a, (s.tick >> 1) & 1 ? 'attack' : 'effort', null, 0.8); // 1 attaque sur 3 : cri d'attaque ou souffle
    } else if (e.t === 'miss') { if ((s.tick + e.a) % 3 === 0) say(app, e.a, 'effort', null, 0.7); }
    else if (e.t === 'death' && !e.late) say(app, e.idx, 'death', null, 1, true); // le dernier cri
    else if (e.t === 'trap') { const m = app.ctx.entityMeshes.get(getNpc(s, e.idx, N).entityId); if (!m && e.idx !== s.playerIdx) continue; P.playVariant('trap', TRAP_VARIANT[e.trap] || 1, m ? m.position.x : undefined, 0.5, m ? m.position.z : 0); say(app, e.idx, 'pain'); }
    else if (e.t === 'quest_done') P.playVariant('quest_done', e.major ? 4 : 1 + (s.tick % 3)); // 4 = récompense majeure
    else if (e.t === 'coin') P.playUi('coin');
    else if (e.t === 'loot') P.playUi(e.got && e.got.copper ? 'coin' : 'loot_search');
    else if (e.t === 'loot_open') P.playUi('loot_search');
    else if (e.t === 'intent' && e.ok && e.type === 'chest') P.playUi('chest_open');
    else if (e.t === 'crafted' && e.idx !== undefined && e.idx !== s.playerIdx) { const m = craftSound(e.out) ? null : app.ctx.entityMeshes.get(getNpc(s, e.idx, N).entityId); if (m) P.playAt('forge', m.position.x, 1, m.position.z, 0.7); } // un autre à l'ouvrage : là où il est
    else if (e.t === 'crafted' && !craftSound(e.out)) P.playVariant('forge', /ingot|sword|axe|mace|dagger|spear|mail|plate|helm|hatchet|pickaxe|sickle|hook|bolt/.test(e.out || '') ? 4 : 1 + (s.tick % 3)); // 4 = trempe (métal)
    else if (e.t === 'sleep') P.playUi('sleep');
    else if (e.t === 'guards_called') { const g = nearVoice(app); if (g >= 0 && P.say) P.say(g, 'alarm', 'shout', { cut: true }); else P.playUi('fol_horn', 0.6); } // on appelle le guet : la voix du témoin le plus proche, sinon le cor
  }
}

// Voix d'un habitant ou d'une bête pour les autres modules (travail, murmure, salut : audio_v22*).
export function sayFx(idx, kind, mesh, vol) {
  if (!(AU && P && APP)) return false;
  if (kind === 'murmur' || kind === 'greet') return !!P.say && P.say(idx, kind === 'greet' ? 'greet' : 'chat', kind === 'greet' ? 'talk' : 'murmur', { most: 1 }) > 0; // des mots : une vraie phrase (audio_voice)
  return say(APP, idx, kind, mesh, vol);
}

export function wireAudioFx(app, A, play) { // appelé par audio.wireGameAudio
  AU = A; P = play; APP = app;
  app.onThreatVoice = (idx, mesh) => say(app, idx, 'alert', mesh);
  app.ctx.onThunder = (v) => playThunder(A, v);
  return LIVE;
}
