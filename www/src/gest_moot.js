// www/src/gest_moot.js — Le corps de ceux qui sont sur la place (pur : ni rendu, ni page, ni aléa). mootGestures : à chaque parole, celui qui parle
// fait son geste vers qui il s'adresse, puis la foule répond comme elle l'entend (elle acclame, hue, a un haut-le-corps, se tait, approuve),
// jamais tous ensemble ni tous pareil. mootPose : la tenue de chacun pendant qu'il écoute ; l'accusé a les mains liées, les gardes montent la
// garde, les siens pleurent au pied de la potence. Lu par gest_events.simGestures et gesture.richClip ; le rôle de chacun vient de moot_go.mootSeat.
import { hash2D } from './state.js';
import { mootSeat } from './moot_go.js';
import { personIs } from './moot.js';
import { bondOf } from './npc_bonds.js';

export const TONES = Object.freeze({ cheer: ['cheer', 'clap', 'fist_pump', 'clap', 'nod'], boo: ['fist_shake', 'shake_head', 'fist_shake', 'call_out', 'arms_crossed'], gasp: ['gasp', 'startle', 'shake_head', 'whisper', 'gasp'],
  hush: ['eyes_down', 'nod_slow', 'eyes_down', 'eyes_down'], nod: ['nod', 'nod_slow', 'whisper', 'nod'], '': ['nod', 'whisper', 'look_off'] });
const SAYS = { say: ['talk_open', 'spread_hands', 'beat_hand', 'count_fingers', 'open_hand'], charge: ['point'], plead: ['spread_hands', 'beg_mercy'], plea: ['beg_mercy', 'hand_heart'], ask: ['raise_hand', 'open_hand'], verdict: ['point'], last: ['nod_up'], cry: ['call_out'], pardon: ['calm_hands'], drop: ['nod_curt'], voice: ['raise_hand', 'talk_open', 'point'] };
const SHARE = { cheer: 0.8, boo: 0.7, gasp: 0.75, hush: 0.8, nod: 0.5, '': 0.2 };
const BOUND = new Set(['plead', 'last']); // l'accusé parle les mains liées : la tête seule

// Ordres de geste (gest_events.js) d'un événement 'moot'.
export function mootGestures(e, s) {
  const out = [], T = s._moot; if (e.idx >= 0 && e.line && SAYS[e.k]) {
    const h = hash2D(e.id * 7 + e.tick, e.idx, 0x3a1) >>> 0, tied = BOUND.has(e.k) && (T && (T.G.get(e.idx) || {}).role) === 'accused', L = SAYS[e.k];
    out.push({ i: e.idx, c: tied ? (h & 1 ? 'shake_head' : 'nod_up') : L[h % L.length] + '|talk', o: null, f: e.to >= 0 ? e.to : -1 });
  }
  const A = T && T.at.get(e.id); if (!A || !e.line || e.tone === undefined) return out;
  const pool = TONES[e.tone] || TONES[''], share = SHARE[e.tone] ?? 0.2;
  for (const i of A) {
    const q = T.G.get(i); if (!q || q.role !== 'crowd' || i === e.idx) continue; const h = hash2D(i, e.tick, e.id ^ 0x51c) >>> 0; if ((h % 100) / 100 > share) continue;
    out.push({ i, c: pool[(h >>> 8) % pool.length], o: null, f: e.k === 'voice' ? e.idx : -1, cd: 2, late: 0.5 + ((h >>> 12) % 90) / 100 + Math.min(1.6, (e.line.length | 0) * 0.02) });
  }
  return out;
}
const POSE = { speaker: ['hands_behind', 'hands_hips', 'idle', 'hands_behind'], guard: ['guard'], accused: ['bound'], post: ['bound'], led: ['bound'], crowd: ['idle', 'arms_crossed', 'idle', 'hands_behind', 'hands_hips', 'idle', 'arms_crossed'], rope: ['idle', 'hands_behind', 'arms_crossed', 'idle', 'hands_behind'] };
// Tenue de i, arrivé à sa place ; slot : change toutes les demi-minutes environ (gesture.workOf.slot).
export function mootPose(s, i, slot) {
  const q = mootSeat(s, i); if (!q) return 'idle'; let L = POSE[q.role] || POSE.crowd;
  const it = q.role === 'crowd' ? s.w.mt.L.find((x) => x.i === q.id) : null; if (it && it.k === 'rope') { const a = personIs(s, it.a); if (a >= 0 && a !== i && bondOf(s, i, a) === 'kin') return 'weep'; L = POSE.rope; }
  return L[((i * 13 + slot) >>> 0) % L.length];
}
