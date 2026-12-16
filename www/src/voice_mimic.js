// www/src/voice_mimic.js — Voix des PNJ en mimiques (pur, headless) : pas de mots, des « hm ? », « mm-hm », « hé ! », « hein ?! »,
// « ha-ha », des soupirs et un babil court, dans l'esprit des gardes d'infiltration ou des villageois des jeux de cubes, mais à nous.
// Chaque habitant a son timbre (sexe, âge, carrure, prestance, hachage de son identité) et chaque phrase sa couleur : l'émotion
// (joie, colère, peur, tristesse, ivresse), la force de la voix (chuchotement, murmure, parole, appel, cri) et la discrétion.
// Syllabe : [attaque, voyelle, ms, hauteur début, hauteur fin, force] ; attaque '' h m n b p t d k g l s ch f r ; voyelle a e è i o u y eu
// on an in m n (bouche fermée) - (soufflée, sans voix).
import { getNpc, hash2D } from './state.js';
import { deriveNpcLook } from './npc_look.js';

const N = {};
// Formants F1 F2 F3 (Hz, voix d'homme) ; nasale : part du son qui passe par le nez.
export const VOWELS = Object.freeze({ a: [730, 1090, 2440], e: [390, 2300, 2900], 'è': [530, 1840, 2480], i: [270, 2290, 3010], o: [430, 800, 2380], u: [300, 870, 2240],
  y: [300, 1750, 2200], eu: [420, 1450, 2350], on: [450, 830, 2380, 0.5], an: [650, 1050, 2500, 0.5], in: [530, 1840, 2480, 0.5], m: [250, 1000, 2300, 1], n: [260, 1500, 2500, 1], '-': [600, 1500, 2500] });
export const LEVELS = Object.freeze({ whisper: 0.32, murmur: 0.5, talk: 0.75, call: 1, shout: 1.3 });
export const MIMICS = Object.freeze({
  greet: [['h', 'è', 150, 1.15, 1.25, 1], ['', 'o', 190, 1.3, 1.05, 0.9]],
  ask: [['h', 'm', 130, 1, 1, 0.7], ['', 'm', 240, 1.05, 1.4, 0.85]],
  yes: [['', 'm', 140, 1.05, 1, 0.75], ['h', 'm', 200, 1.2, 1.1, 0.85]],
  no: [['', 'n', 150, 1.15, 1.05, 0.8], ['', 'n', 190, 1.1, 0.85, 0.8]],
  think: [['', 'm', 650, 1, 0.88, 0.6]],
  surprise: [['', 'o', 260, 1.35, 1.1, 1]],
  alert: [['h', 'in', 230, 1.1, 1.6, 1.1]],
  alarm: [['h', 'è', 260, 1.4, 1.2, 1.3], ['', 'o', 320, 1.35, 1, 1.2]],
  halt: [['h', 'a', 170, 1.2, 1.3, 1.2], ['l', 'e', 210, 1.35, 1.05, 1.2]],
  call: [['', 'a', 140, 1.2, 1.25, 1.1], ['m', 'a', 260, 1.35, 1.2, 1.2]],
  laugh: [['h', 'a', 100, 1.3, 1.2, 0.9], ['h', 'a', 100, 1.2, 1.1, 0.85], ['h', 'a', 120, 1.1, 0.95, 0.75]],
  chuckle: [['h', 'eu', 90, 1.1, 1, 0.6], ['h', 'eu', 110, 1.05, 0.95, 0.5]],
  pleased: [['h', 'è', 110, 1.2, 1.25, 0.8], ['h', 'è', 140, 1.3, 1.15, 0.8]],
  angry: [['h', 'm', 110, 0.95, 0.9, 1], ['p', '-', 170, 0.9, 0.85, 0.8]],
  sad: [['', 'o', 520, 1, 0.78, 0.6]],
  sigh: [['h', 'a', 620, 0.95, 0.78, 0.5]],
  fear: [['', 'a', 380, 1.65, 1.35, 1.2]],
  ouch: [['', 'a', 110, 1.3, 1.5, 1], ['', 'i', 200, 1.5, 1.1, 0.9]],
  bye: [['', 'm', 130, 1.1, 1.05, 0.7], ['h', 'm', 200, 1.05, 0.85, 0.7]],
  shh: [['ch', '-', 420, 1, 1, 0.7]],
  yawn: [['h', 'a', 700, 1.05, 0.7, 0.6], ['', 'o', 260, 0.75, 0.7, 0.4]],
  gasp: [['h', '-', 280, 1.2, 1.3, 0.9]],
  hum: [['', 'm', 260, 1, 1, 0.5], ['', 'm', 260, 1.12, 1.12, 0.5], ['', 'm', 380, 1.26, 1.19, 0.5], ['', 'm', 300, 1.12, 1, 0.45]],
  grunt: [['', 'eu', 130, 0.9, 0.82, 0.9]],
  cough: [['k', 'eu', 90, 1, 0.8, 0.9], ['h', '-', 110, 0.95, 0.7, 0.6]]
});
const CONS = ['b', 'd', 'm', 'n', 'l', 'p', 't', 'k', 'g', 's', 'h', '', '', 'r'], VOW = ['a', 'e', 'è', 'i', 'o', 'u', 'eu', 'on', 'an', 'a', 'o', 'è'];
const RE = [[/^(au (loup|voleur|feu|secours)|à l'aide|alerte|aux armes|sauve qui peut)/i, 'alarm'], [/^(halte|stop|arrête|on ne passe)/i, 'halt'],
  [/^(non\b|jamais|hors de|pas question|certainement pas|n'y compte)/i, 'no'], [/^(oui\b|d'accord|marché conclu|entendu|volontiers|bien sûr|merci|c'est dit)/i, 'yes'],
  [/\b(bonjour|salut|bienvenue|holà|bonsoir|le bonjour)\b/i, 'greet'], [/\b(ha ha|haha|hé hé|hi hi)\b/i, 'laugh'], [/(hélas|pleur|deuil|triste|chagrin|pauvre)/i, 'sad'],
  [/^(adieu|au revoir|à plus|bonne route|que les dieux)/i, 'bye'], [/(chut|tais-toi|silence)/i, 'shh'], [/^(quoi|hein|qui va là)/i, 'alert']];

// Mimique d'une réplique : mots d'ouverture, ponctuation finale, émotion du locuteur. '' = babil (phrase ordinaire).
export function mimicFor(text, emo = '') {
  const t = String(text || '').trim(); if (!t) return 'think';
  for (const [re, k] of RE) if (re.test(t)) return k === 'yes' && emo === 'anger' ? 'grunt' : k;
  if (/\?\s*$/.test(t)) return 'ask';
  if (/(…|\.\.\.)\s*$/.test(t)) return 'think';
  if (/!\s*$/.test(t)) return emo === 'anger' ? 'angry' : emo === 'fear' ? 'fear' : emo === 'joy' ? 'pleased' : 'surprise';
  return '';
}

// Babil d'une phrase : 2 à 7 syllabes tirées des mots (même phrase, même babil), intonation qui descend, finale selon la ponctuation.
export function babbleOf(text, seed = 1) {
  const t = String(text || ''), n = Math.max(2, Math.min(7, Math.round(t.length / 10))), q = /\?\s*$/.test(t), ex = /!\s*$/.test(t), out = [];
  for (let i = 0; i < n; i++) {
    const h = hash2D(t.charCodeAt((i * 7) % Math.max(1, t.length)) | 0, i, seed) >>> 0, last = i === n - 1, f = 1.08 - 0.16 * i / n;
    out.push([CONS[h % CONS.length], VOW[(h >>> 5) % VOW.length], 85 + ((h >>> 9) % 70) + (last ? 60 : 0), f * (ex && !i ? 1.15 : 1), last && q ? f * 1.3 : last ? f * 0.88 : f * (0.95 + ((h >>> 13) % 10) / 100), ex ? 1 : 0.8]);
  }
  return out;
}

// Timbre d'une voix : sexe (1 femme), âge (0 nourrisson … 6 vieillard), force 0..1, prestance 0..1, graine.
export function voiceFrom(sex, age, str = 0.5, cha = 0.5, seed = 1) {
  const h = (hash2D(seed | 0, 0x70ce, 0x5a1) >>> 0) / 4294967296, child = age < 2, old = age >= 5 ? 1 : 0;
  const f0 = (child ? 290 : sex ? 205 : age === 2 ? 150 : 112) * (1 + (h - 0.5) * 0.18) * (old ? (sex ? 0.88 : 0.93) : 1) * (child ? 1 : 1.08 - 0.16 * str);
  return { f0, fs: (child ? 1.32 : sex ? 1.15 : 1) * (str > 0.75 && !sex ? 0.96 : 1), rate: (1 + (h - 0.5) * 0.2) * (0.94 + 0.14 * cha), jit: 0.008 + (1 - cha) * 0.03 + old * 0.03,
    breath: 0.06 + old * 0.1 + sex * 0.05 + (child ? 0.04 : 0), rasp: old * 0.3 + (str > 0.7 && !sex ? 0.12 : 0), gain: 0.75 + 0.4 * str, cha, str, sex, old };
}

// Timbre et humeur d'un habitant : ext.sex / ext.age, carrure (bodyFitness), prestance (estime, niveau), émotion (moral, effroi, ivresse,
// opinion du héros). out = { v (timbre), emo }.
export function voiceOf(s, i, out = {}) {
  const n = getNpc(s, i, N), e = s.ext[i] || {}, st = n.ageLife & 7, age = e.age ? (e.age < 3 ? 0 : e.age < 13 ? 1 : e.age < 18 ? 2 : e.age < 55 ? 3 : 5) : st;
  const str = Math.min(1, (n.bodyFitness || 120) / 220 + n.level / 120), cha = Math.min(1, (n.esteem || 100) / 220 + n.level / 150);
  out.v = voiceFrom(deriveNpcLook.sexOf(n, e), age, str, cha, n.entityId || i + 1);
  out.emo = n.intox > 140 ? 'drunk' : n.dread > 150 ? 'fear' : e.op !== undefined && e.op < 22 ? 'anger' : n.moral && n.moral < 60 ? 'sad' : e.op > 78 || n.moral > 200 ? 'joy' : '';
  return out;
}

// Couleur d'une émotion sur la voix : hauteur, étendue de l'intonation, durée, force, souffle, vibrato (Hz d'excursion relative).
export const EMOTE = Object.freeze({ '': [1, 1, 1, 1, 0, 0], joy: [1.08, 1.3, 0.92, 1.05, 0, 0.01], anger: [0.95, 0.7, 0.88, 1.25, 0.05, 0], fear: [1.18, 1.2, 0.85, 1, 0.15, 0.035],
  sad: [0.9, 0.8, 1.25, 0.75, 0.15, 0.01], drunk: [0.96, 1.4, 1.3, 1, 0.1, 0.02], calm: [1, 0.85, 1.08, 0.9, 0.05, 0] });
