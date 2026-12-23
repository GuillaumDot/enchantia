// www/src/audio_fx.js — Sons de jeu du Bloc 5 branchés sur les événements du cœur : voix PNJ (effort / douleur / alerte, homme ou femme),
// cris de bêtes (aggro, attaque, blessure), SFX (pièces, forge, fouille, coffre, quête, pièges, sommeil). La musique de combat est dans
// music_combat.js (selon le danger). Limites : 1 voix par PNJ toutes les 2 s, 3 voix à la fois.
import { getNpc } from './state.js';
import { deriveNpcLook } from './npc_look.js';
import { beastKind } from './herd.js';
import { playThunder } from './audio_weather.js';
import { craftSound } from './audio_events.js';
import { beastKey, npcKey } from './audio_eav5.js';
import { REAL, loadAll } from './audio_files.js';
import { FAUNA, FAUNA_KINDS } from './fauna.js';

const N = {}, CRY = /^(wolf|boar|bear|stag|hound|horse|rat|crow|wyrm)$/, LAST = new Map(), LIVE = [];
export const TRAP_VARIANT = Object.freeze({ snare: 1, bear_trap: 2, spike_pit: 3, deadfall: 3, tripwire_bell: 4, oil_slick: 1 });
const SYN_CRY = { cow: 'syn_cow', sheep: 'syn_sheep', goat: 'syn_goat', chicken: 'syn_chicken', pig: 'syn_pig', eel: 'syn_eel' }; // pas de fichier : audio_synth.js
const KIN = { fox: ['beast_wolf', 1.7], lynx: ['beast_bear', 1.55], chamois: ['syn_goat', 1.25], roe: ['beast_stag', 1.8], ghoul: ['beast_wyrm', 1.45], ...Object.fromEntries(FAUNA_KINDS.filter((k) => FAUNA[k].look).map((k) => [k, FAUNA[k].look.voice])) }; // faune : la voix d'une espèce voisine, plus haut (jappement, feulement, sifflet, aboi du chevreuil, râle)
let P = null, AU = null, APP = null;

// Voix EAV-5 (refonte v22) : cris de bête par état, enfants, vieillards, attaque, mort, murmure, travail. Pas encore décodée : on la
// charge et la voix de main sert cette fois (FB : le geste voisin ; '' : rien). Sous Node (pas d'AU) : toujours les clés de main.
const FB = { attack: 'effort', death: 'pain', work: 'effort', murmur: '', greet: '' };
function fresh(k) {
  if (!AU || !AU.buf || !AU.load) return false;
  const b = k.split('@')[0], u = `./audio/${b}_1.mp3`, f = AU.buf.get(u); if (f && f.duration) return true;
  if (!AU.buf.has(u)) loadAll(AU, b, REAL[b] || 3); return false;
}
export function voiceKey(s, idx, kind) { // 'npc_f_pain', 'beast_wolf_hurt', 'syn_cow' (bétail : synthèse)… '@1.4' = voix plus aiguë (enfant, petit) ; null : espèce muette
  const n = getNpc(s, idx, N), e = s.ext[idx], age = n.ageLife & 7;
  if (n.bitFlags & 256) { const k = beastKind(n, e), K = KIN[k], cub = e && e.cub != null && s.day - e.cub < 8, nk = beastKey(k, kind);
    if (nk && fresh(nk)) { if (AU.bsp && !AU.bsp.has(k)) AU.bsp.set(k, 0); return cub ? nk + '@1.3' : nk; } // audio_v22_life rend l'espèce 60 s après
    if (K) return K[0] + '@' + (K[1] * (cub ? 1.4 : 1)).toFixed(2);
    const f = CRY.test(k) ? 'beast_' + k : SYN_CRY[k] || null; return f && cub ? (f === 'syn_chicken' ? 'syn_chick' : f + '@1.4') : f; }
  if (age < 1) return 'syn_baby'; // nourrisson : il pleure
  const sex = deriveNpcLook.sexOf(n, e), nk = npcKey(age, e && e.age > 46, sex, kind), k0 = FB[kind] ?? kind;
  if (nk && REAL[nk.split('@')[0]] && (nk.startsWith('npc_c_') || nk.startsWith('npc_o_') || FB[kind] !== undefined) && fresh(nk)) return nk;
  if (!k0) return null;
  return age < 2 ? `npc_f_${k0}@1.4` : `npc_${sex ? 'f' : 'm'}_${k0}`; // enfant : voix de femme montée d'une quinte
}

function say(app, idx, kind, mesh, vol = 1, force = false) { // voix spatialisée, limitée (force : le dernier cri passe toujours)
  const s = app.state, now = AU.ctx ? AU.ctx.currentTime : 0, key = voiceKey(s, idx, kind);
  while (LIVE.length && LIVE[0] < now) LIVE.shift();
  if (!key || (!force && (LIVE.length >= 3 || now - (LAST.get(idx) || -9) < 2))) return false;
  LAST.set(idx, now); LIVE.push(now + 1.2);
  const m = mesh || app.ctx.entityMeshes.get(getNpc(s, idx, N).entityId);
  if (m) P.playAt(key, m.position.x, 1.5, m.position.z, vol); else P.playUi(key);
  return true;
}

export function feedAudioFx(app, ev) { // événements du cœur (drainés par main -> fx_router)
  const s = app.state;
  for (const e of ev) {
    if (e.t === 'hit') {
      if (e.dmg > 0) say(app, e.d, 'pain');
      if (getNpc(s, e.a, N).bitFlags & 256 ? (s.tick + e.a) % 2 === 0 : (s.tick + e.a) % 3 === 0) say(app, e.a, (s.tick >> 1) & 1 ? 'attack' : 'effort', null, 0.8); // 1 attaque sur 3 : cri d'attaque ou souffle
    } else if (e.t === 'miss') { if ((s.tick + e.a) % 3 === 0) say(app, e.a, 'effort', null, 0.7); }
    else if (e.t === 'death' && !e.late) say(app, e.idx, 'death', null, 1, true); // le dernier cri
    else if (e.t === 'trap') { const m = app.ctx.entityMeshes.get(getNpc(s, e.idx, N).entityId); P.playVariant('trap', TRAP_VARIANT[e.trap] || 1, m ? m.position.x : undefined, 0.5, m ? m.position.z : 0); say(app, e.idx, 'pain'); }
    else if (e.t === 'quest_done') P.playVariant('quest_done', e.major ? 4 : 1 + (s.tick % 3)); // 4 = récompense majeure
    else if (e.t === 'coin') P.playUi('coin');
    else if (e.t === 'loot') P.playUi(e.got && e.got.copper ? 'coin' : 'loot_search');
    else if (e.t === 'loot_open') P.playUi('loot_search');
    else if (e.t === 'intent' && e.ok && e.type === 'chest') P.playUi('chest_open');
    else if (e.t === 'crafted' && !craftSound(e.out)) P.playVariant('forge', /ingot|sword|axe|mace|dagger|spear|mail|plate|helm|hatchet|pickaxe|sickle|hook|bolt/.test(e.out || '') ? 4 : 1 + (s.tick % 3)); // 4 = trempe (métal)
    else if (e.t === 'sleep') P.playUi('sleep');
    else if (e.t === 'guards_called') P.playUi(`npc_${s.tick & 1 ? 'f' : 'm'}_alert`);
  }
}

// Voix d'un habitant ou d'une bête pour les autres modules (travail, murmure, salut : audio_v22*).
export function sayFx(idx, kind, mesh, vol) { return !!(AU && P && APP) && say(APP, idx, kind, mesh, vol); }

export function wireAudioFx(app, A, play) { // appelé par audio.wireGameAudio
  AU = A; P = play; APP = app;
  app.onThreatVoice = (idx, mesh) => say(app, idx, 'alert', mesh);
  app.ctx.onThunder = (v) => playThunder(A, v);
  return LIVE;
}
