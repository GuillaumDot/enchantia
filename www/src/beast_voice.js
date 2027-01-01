// www/src/beast_voice.js — La voix de chaque bête (pur, headless). Deux vaches ne meuglent pas pareil : chacune a sa hauteur (son gabarit,
// son sang, son âge) et ses deux cris à elle, tirés de son identité, jamais au hasard. Le cri de repos suit l'heure et la saison : le cerf
// brame à l'automne, le renard glapit les nuits d'hiver, le chevreuil aboie aux beaux jours, le coq chante à l'aube, la poule se tait la
// nuit. Et les bêtes se répondent : un chien fait aboyer les autres, la brebis répond à l'agneau, un loup lance le chœur de la meute.
import { hash2D } from './state.js';
import { BEASTS } from './voice_banks.js';
import { FAUNA } from './fauna.js';

export const BEAST_STATES = Object.freeze(['idle', 'alert', 'attack', 'hurt', 'death']);
const BST = { pain: 'hurt', effort: 'attack', work: 'attack', fear: 'alert', howl: 'idle' }, cl = (v, a, b) => Math.max(a, Math.min(b, v));
const u = (i, k, sd) => (hash2D(i | 0, k, sd | 0) >>> 0) / 4294967296;

// Une espèce venue après les enregistrements (aurochs, tarpan, élan…) emprunte tous les cris d'une voisine, plus graves ou plus aigus : sa
// fiche le dit (fauna.js look.voice : ['beast_horse', 1.15]) ; look.call : son cri de repos, absent = elle se tait.
const lookOf = (k) => (FAUNA[k] && FAUNA[k].look) || null, kinOf = (k) => { const L = lookOf(k); return L ? (L.cry ? '' : L.voice[0].split('_')[1]) : k; }; // look.cry : pas de gosier, un son par état (la pierre du golem)

// Clé du cri : 'beast_wolf_hurt' ; null si l'espèce n'a pas cette voix (on prend le cri voisin de la même bête).
export function cryKey(species, what) {
  const kind = kinOf(species), B = BEASTS[kind], q = BST[what] || (BEAST_STATES.includes(what) ? what : 'idle'), st = kind === 'chamois' && q === 'idle' ? 'alert' : q, L = lookOf(species); if (L && L.cry) return L.cry[BEAST_STATES.indexOf(st)]; if (!B) return null; // au repos le chamois souffle et siffle : ses prises « idle » sont des bêlements de mouton et de chèvre
  for (const k of [st, st === 'death' ? 'hurt' : st === 'hurt' ? 'alert' : 'alert', 'idle', 'attack']) if (B[BEAST_STATES.indexOf(k)]) return `beast_${kind}_${k}`;
  return null;
}
cryKey.kin = kinOf; // l'espèce dont elle a les cris (audio_v22_life charge ceux-là)
const STONE = { syn_mat_stone: 4, act_climb_scrape_stone: 3, act_rock_crumble: 3 }; // prises de la pierre (audio_files, audio_eav5)
export const takesOf = (key) => { const m = /^beast_([a-z]+)_([a-z]+)$/.exec(key), B = m && BEASTS[m[1]]; return B ? B[BEAST_STATES.indexOf(m[2])] | 0 : STONE[key] | 0; };

// Hauteur d'une bête : ±12 % selon son sang, plus grave si elle est grasse, forte ou gradée, plus aiguë petite (cub : 0 né du jour … 1 adulte).
export function beastPitch(s, i, n, cub = 1) {
  const z = u(n.entityId, 0xbea, s.seed) + u(n.entityId, 0xbeb, s.seed) - 1, L = s.ext && s.ext[i] ? lookOf(s.ext[i].kind) : null, big = cl(((n.bodyFitness || 100) - 100) / 155, -0.6, 1) * 0.05 + cl(((n.bodyFat || 100) - 100) / 155, -0.6, 1) * 0.03 + cl(((n.level || 1) - 3) / 12, 0, 1) * 0.06;
  return cl(Math.pow(2, z * 0.17) * (1 - big) * (1 + (1 - cl(cub, 0, 1)) * 0.38), 0.78, 1.6) * (L ? L.voice[1] : 1);
}
// Sa prise à elle : deux façons de crier par bête, en alternance (turn), parmi les n du fichier.
export function takeOf(s, id, key, n, turn = 0) { if (n < 2) return 1; const h = hash2D(id | 0, key.length * 31 + key.charCodeAt(key.length - 1), s.seed | 0) >>> 0; return 1 + (h + (turn & 1) * (1 + (h >>> 8) % (n - 1))) % n; }

// Cri de repos : [période mini, maxi (s), volume]. Au bétail son meuglement, à la bête sauvage un souffle, un feulement, rare.
const CALL = { cow: [16, 40, 0.8], sheep: [12, 30, 0.7], goat: [12, 30, 0.65], pig: [8, 20, 0.55], chicken: [7, 16, 0.5], horse: [18, 42, 0.5], hound: [24, 60, 0.45], stag: [40, 90, 0.4], boar: [16, 36, 0.45], crow: [12, 30, 0.45], rat: [8, 20, 0.3],
  wyrm: [14, 30, 0.6], wolf: [40, 90, 0.35], bear: [18, 42, 0.45], fox: [40, 90, 0.4], lynx: [36, 80, 0.35], chamois: [30, 70, 0.4], roe: [45, 100, 0.4], ghoul: [18, 40, 0.5], eel: [30, 70, 0.3] };
// Quand elle se tait, quand elle s'en donne : facteur de fréquence selon l'heure h (0..24) et la saison ph (climate.seasonPhase : 0 belle saison,
// 1 automne, 2 hiver, 3 dégel) ; 0 = muette.
export function voiceSeason(species, h, ph) {
  const kind = kinOf(species), night = h >= 21 || h < 5, dusk = (h >= 18 && h < 21) || (h >= 4 && h < 8);
  if (kind === 'chicken') return night ? 0 : h < 11 ? 1.5 : 1;
  if (kind === 'crow') return night ? 0 : dusk ? 1.6 : 1;
  if (kind === 'stag') return ph === 1 ? (night || dusk ? 4 : 1.6) : 0.5; // le brame
  if (kind === 'fox') return night ? (ph === 2 ? 3 : 1.5) : 0.4;
  if (kind === 'lynx') return night || dusk ? (ph >= 2 ? 2.2 : 1.2) : 0.4;
  if (kind === 'roe') return dusk ? (ph === 0 ? 2.4 : 1.2) : 0.6;
  if (kind === 'wolf') return night ? 1.8 : 0.6;
  if (kind === 'ghoul') return night ? 1.6 : 1;
  return night && /^(cow|sheep|goat|pig|horse)$/.test(kind) ? 0.35 : dusk ? 1.3 : 1;
}
// Le brame, le hurlement, le glapissement : à la saison, le cri de repos devient l'appel de l'espèce.
export function restCall(kind, h, ph) {
  const K = lookOf(kind), c = K ? K.call : CALL[kind], f = voiceSeason(kind, h, ph); if (!c || !f) return null;
  const st = kind === 'fox' && ph === 2 && f > 2 ? 'alert' : kind === 'roe' && f > 1.4 ? 'alert' : 'idle', k = f > 1.4 && c[2] < 0.5 ? 1.35 : 1;
  return [st, c[0] / f, c[1] / f, c[2] * k];
}

// Qui répond à qui : « appelant>répondant » (seul : entre eux) -> [chance, délai mini, maxi (s), portée (m), réponses au plus, cri ('' : le même)].
const ANSWER = { hound: [0.75, 0.5, 2.6, 34, 3, 'alert'], 'wolf>hound': [0.9, 0.4, 2, 60, 3, 'alert'], 'fox>hound': [0.5, 0.6, 2.4, 40, 2, 'alert'], wolf: [0.7, 0.7, 3, 60, 3, 'idle'], sheep: [0.35, 0.6, 2.4, 22, 1, 'idle'], goat: [0.3, 0.5, 2.2, 22, 1, 'idle'],
  cow: [0.35, 1, 3.6, 30, 1, 'idle'], chicken: [0.3, 0.3, 1.6, 14, 1, ''], horse: [0.4, 0.8, 2.6, 34, 1, 'idle'], crow: [0.7, 0.4, 2, 40, 3, ''], ghoul: [0.3, 0.8, 3, 24, 1, 'idle'], stag: [0.5, 1.5, 5, 60, 1, 'idle'], roe: [0.4, 1, 4, 50, 1, 'alert'] };
// Réponse de la bête id (espèce kind) au cri `what` d'un `from`, à d mètres, n réponses déjà données : { t (s), what } ou null. kin : c'est son petit.
export function answerOf(s, from, kind, what, id, d, n, kin = false) {
  const A = ANSWER[from === kind ? kinOf(kind) : kinOf(from) + '>' + kinOf(kind)]; if (!A || d > A[3] || n >= A[4]) return null;
  const h = u(id, 0xa5 + ((s.tick | 0) & 1023), s.seed); if (!kin && h > A[0]) return null;
  return { t: A[1] + (A[2] - A[1]) * ((h * 7.3) % 1) + d * 0.01, what: A[5] || (what === 'attack' || what === 'hurt' || what === 'death' ? 'alert' : what) };
}
