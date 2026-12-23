// www/src/voice_lines.js — Comment une réplique écrite se dit (pur, headless). On ne comprend pas leur langue, mais on entend la phrase : une
// question monte, un « non » tombe sec, un salut est bref, une longue explication fait plusieurs phrases avec leurs respirations, et la
// voix finit à peu près quand le texte finit de s'écrire (talk_show.paceOf). planOf(texte…) -> [{ kind, d, gap, bend, emo, level }].
// pickTake choisit la prise d'une banque : la plus proche en durée, jamais celle qu'on vient d'entendre.
// Sons sans mots (rire, toux, soupir…) : WORDLESS dit de quelle mimique ils viennent et par quoi on les remplace s'il n'y a pas de prise.
import { mimicFor } from './voice_mimic.js';
import { paceOf } from './talk_show.js';

// Mimique -> [genre de phrase, demi-tons en fin, émotion imposée, force mini] ; '' = garder celle du locuteur.
const SAY = Object.freeze({ greet: ['greet', 0, '', ''], ask: ['ask', 1.5, '', ''], yes: ['yes', -1, '', ''], no: ['no', -1.5, '', ''], bye: ['greet', -1.5, '', ''], alert: ['ask', 2.5, '', 'call'], surprise: ['ask', 2, 'joy', ''],
  alarm: ['alarm', 0, 'fear', 'shout'], halt: ['alarm', 0, 'anger', 'shout'], call: ['call', 0, '', 'call'], pleased: ['yes', 1, 'joy', ''], angry: ['no', -1, 'anger', 'call'], sad: ['chat', -2, 'sad', ''], think: ['yes', -2, 'calm', 'murmur'], shh: ['no', 0, 'calm', 'whisper'] });
// Mimique sans mots -> clés vo_<genre>_<m|f|c>, dans l'ordre de préférence.
export const WORDLESS = Object.freeze({ laugh: ['laugh', 'chuckle'], chuckle: ['chuckle', 'laugh'], giggle: ['laugh'], sigh: ['sigh'], yawn: ['yawn', 'sigh'], gasp: ['gasp', 'sigh'], hum: ['hum'], grunt: ['effort'], cough: ['cough'], sneeze: ['sneeze', 'cough'],
  sob: ['sob'], fear: ['fear', 'pain'], ouch: ['pain'], groan: ['groan', 'sigh'], pain: ['pain'], effort: ['effort'], work: ['effort'], attack: ['attack', 'effort'], death: ['death', 'pain'], snore: ['snore'], whistle: ['whistle'], drunk: ['drunk'], throat: ['throat', 'cough'] });
const SHORT = { greet: 0.6, ask: 0.9, yes: 0.5, no: 0.45, call: 0.9, alarm: 1, chat: 1.6, long: 3.2 };
const rank = { whisper: 0, murmur: 1, talk: 2, call: 3, shout: 4 };

// Coupe un texte en phrases : [texte, durée d'écriture (s)].
export function phrasesOf(text) {
  const t = String(text || '').replace(/[«»"]/g, ' ').trim(), out = []; let a = 0, d = 0;
  for (const [, z, w] of paceOf(t)) { d += w; if (/[.!?…:;]\s*$/.test(t.slice(a, z)) || z >= t.length) { const p = t.slice(a, z).trim(); if (/[\p{L}\d]/u.test(p)) out.push([p, d]); else if (out.length) out[out.length - 1][1] += d; a = z; d = 0; } }
  return out;
}

// Plan d'une réplique : what = clé de mimique ou texte ; o = { emo, level ('auto' : selon la phrase), most (phrases au plus), kinds (genres que
// la banque a) }. Une phrase longue prend une prise longue ; deux bouts trop courts se soudent.
export function planOf(what, o = {}) {
  const emo = o.emo || '', auto = !o.level || o.level === 'auto', base = auto ? 'talk' : o.level, out = [], most = o.most || 3;
  const one = (key, d, gap) => {
    const S = SAY[key] || ['chat', 0, '', ''], lv = S[3] && (auto || (rank[S[3]] < 2 && rank[S[3]] < rank[base])) ? S[3] : base, kind = S[0] === 'chat' && d > 2.4 ? 'long' : S[0];
    return { key: key || 'chat', kind, d: d || SHORT[kind], gap, bend: S[1], emo: S[2] && !(emo && S[2] === 'calm') ? S[2] : emo, level: lv };
  };
  if (WORDLESS[what]) return [{ key: what, kind: what, d: 0.8, gap: 0, bend: 0, emo, level: auto ? (what === 'fear' ? 'shout' : 'talk') : base }];
  if (SAY[what] || what === 'chat') return [one(what === 'chat' ? '' : what, 0, 0)];
  const P = phrasesOf(what); if (!P.length) return [one('think', 0, 0)];
  const J = []; for (const [t, d] of P) { const L = J[J.length - 1]; if (L && (d < 0.45 || L[1] < 0.45) && L[1] + d < 2.4 && !/[?!]$/.test(L[0])) { L[0] += ' ' + t; L[1] += d; } else J.push([t, d]); }
  while (J.length > most) { let k = 1; for (let i = 1; i < J.length; i++) if (J[i][1] + J[i - 1][1] < J[k][1] + J[k - 1][1]) k = i; J[k - 1] = [J[k - 1][0] + ' ' + J[k][0], J[k - 1][1] + J[k][1]]; J.splice(k, 1); }
  J.forEach(([t, d], i) => {
    let k = mimicFor(t, emo); if (WORDLESS[k] && k !== 'fear') k = i ? '' : k; // un « ha ha » en tête se rit ; au milieu, il se parle
    if (t.length > 26 && /^(greet|yes|no|bye|think|surprise|pleased|angry|sad)$/.test(k)) k = /\?$/.test(t) ? 'ask' : k === 'sad' ? 'sad' : ''; // une phrase entière : pas une interjection
    if (WORDLESS[k]) out.push({ key: k, kind: k, d: 0.8, gap: i ? 0.18 : 0, bend: 0, emo, level: k === 'fear' ? 'shout' : base });
    else out.push(one(k, d, i ? 0.16 + 0.1 * Math.min(1, J[i - 1][1] / 2) : 0));
  });
  return out;
}

// Prise d'une banque : durées D (s), d visée, passé(k) = secondes depuis la dernière écoute (Infinity : jamais), h = graine. Rend 1..n.
export function pickTake(D, d, past, h = 0) {
  let b = 1, bs = 1e9; const n = D.length;
  for (let k = 0; k < n; k++) { const p = past(k + 1), c = Math.abs(Math.log((D[k] || 1) / Math.max(0.2, d))) + (p < 60 ? 1.6 * (1 - p / 60) + (p < 6 ? 2 : 0) : 0) + (((h >>> 0) + k * 7919) % 97) / 97 * 0.35; if (c < bs) { bs = c; b = k + 1; } }
  return b;
}
