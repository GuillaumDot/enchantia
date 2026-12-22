// www/src/body_lang.js — Langage du corps (pur : ni moteur 3D ni page, 0 aléa). Comment un regard se pose (le temps de remarquer, un
// mouvement vif qui se pose puis tient, le buste qui suit quand la tête ne suffit plus) ; ce que fait celui qui parle (un geste d'ouverture
// selon la réplique et son ton, un hochement sur la ponctuation, les yeux qui se détournent un instant pour chercher ses mots) et celui qui
// écoute (il acquiesce à la fin d'une phrase, relève la tête à une question) ; ce qu'un témoin perçoit autour de lui (il se tourne vers
// le bruit d'un coup, sursaute si une mort violente tombe tout près, fait face si c'est grave).

export const GAZE = Object.freeze({
  REACT: 0.22, // temps moyen pour remarquer une nouvelle chose à regarder (s), ± 0,1 selon l'individu
  SACC: 12, // raideur d'un regard qui se pose (vif, puis tenu)
  PURSUE: 6.5, // raideur d'un regard qui suit quelqu'un qui bouge
  TORSO: 0.55, // au-delà de cet angle (rad), le buste prend sa part de la rotation
  TORSO_K: 0.45, // part du buste au-delà du seuil
  NOD: 0.12, // amplitude d'un hochement (rad)
  AVERT: 0.38 // regard détourné de celui qui parle (rad)
});

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// Un pas du regard. st = { a, v, tgt, src, wait, t } (état de l'être) ; want = angle voulu (rad, relatif au corps) ; src = ce qu'il
// regarde (change -> temps de réaction) ; seed 0..1 = propre à chacun. Ressort critique exact. Renvoie l'angle de la tête.
export function gazeStep(st, want, src, dt, seed) {
  if (st.a === undefined) { st.a = 0; st.v = 0; st.tgt = 0; st.t = 9; st.wait = 0; }
  if (src !== st.src) { st.src = src; st.wait = GAZE.REACT + ((seed || 0) - 0.5) * 0.2; st.t = 0; } // nouvelle chose : le temps de s'en apercevoir
  if (st.wait > 0) st.wait -= dt; else { st.tgt = want; st.t += dt; }
  const w = st.t < 0.45 ? GAZE.SACC : GAZE.PURSUE, e = Math.exp(-w * dt), c1 = wrap(st.a - st.tgt), c2 = st.v + w * c1;
  st.a = st.tgt + (c1 + c2 * dt) * e; st.v = (c2 - w * (c1 + c2 * dt)) * e;
  return st.a;
}

// Part du buste dans une rotation de tête de a rad (le reste va au cou et à la tête).
export function torsoOf(a) { const m = Math.abs(a) - GAZE.TORSO; return m > 0 ? Math.sign(a) * m * GAZE.TORSO_K : 0; }

// Celui qui parle détourne les yeux un instant toutes les 3 à 4 s pour chercher ses mots (0 sinon) ; t en s, seed 0..1.
export function aversion(t, seed) {
  const P = 3.1 + (seed || 0) * 1.4, k = Math.floor((t + (seed || 0) * 7) / P), ph = (t + (seed || 0) * 7) - k * P;
  return ph < 0.75 ? (k & 1 ? 1 : -1) * GAZE.AVERT * (0.6 + 0.4 * (((k * 7 + 3) % 5) / 4)) : 0;
}

// Ponctuation franchie entre les caractères from et to d'une réplique qui s'affiche : force du hochement (négatif : tête qui se relève).
export function beatAt(text, from, to) {
  let b = 0; const t = String(text || '');
  for (let i = Math.max(0, from | 0); i < Math.min(t.length, to | 0); i++) {
    const c = t[i], k = c === '!' ? 1 : c === '.' || c === '…' ? 0.75 : c === ',' || c === ';' || c === ':' ? 0.4 : c === '?' ? -0.7 : 0;
    if (Math.abs(k) > Math.abs(b)) b = k;
  }
  return b;
}

const NO = /^(non\b|jamais|hors de question|certainement pas|pas question|n'y compte pas)/i, YES = /^(oui\b|d'accord|bien sûr|volontiers|entendu|marché conclu|merci|avec plaisir)/i;
const HA = /^(ha\b|ha ha|ah ah|hé hé|haha|héhé)/i;
// Geste d'ouverture d'une réplique (ou null : le bavardage seul). tone : 'warm', '', 'cold', 'fear' (npc_bonds) ; h : hachage.
export function speechGesture(text, tone, h) {
  const t = String(text || '').trim(), k = (h >>> 0) % 6;
  if (!t) return null;
  if (NO.test(t)) return 'shake_head';
  if (YES.test(t)) return 'nod';
  if (tone === 'fear') return k < 3 ? 'shrug' : null; // il se fait petit
  if (HA.test(t)) return tone === 'cold' ? null : 'laugh';
  if (/\?\s*$/.test(t)) return k < 2 ? 'shrug' : k < 4 ? 'think' : null;
  if (/!\s*$/.test(t)) return tone === 'cold' ? 'point' : k < 2 ? 'hands_hips' : null;
  if (tone === 'cold') return k < 3 ? 'arms_crossed' : null;
  if (t.length > 110) return k < 2 ? 'think' : k < 4 ? 'shrug' : null;
  return k === 0 ? 'shrug' : null;
}

// Celui qui écoute, quand la réplique finit : hochement (> 0), tête qui se relève (< 0) ou rien. h : hachage.
export function listenBeat(text, h) {
  const t = String(text || '').trim(), k = (h >>> 0) % 4;
  if (!t) return 0;
  if (/\?\s*$/.test(t)) return -0.5; // une question : il relève la tête, il va répondre
  if (NO.test(t)) return k < 2 ? -0.3 : 0;
  return k < 3 ? 0.8 : 0;
}

const LOUD = { death: 22, behead: 22, sever: 20, down: 16, crit: 18, hit: 12, miss: 8, shout: 16, fall: 8 }, JUMP = { death: 10, behead: 10, sever: 10, down: 10, crit: 12, hit: 12, miss: 8, fall: 8 };
// Un témoin à d m d'un événement (kind) le perçoit-il ? null, ou { delay (s), look (s), flinch (sursaut), face (se tourner du corps) }.
// guard : soldat, chasseur, brigand (il ne sursaute pas).
export function noticeOf(kind, d, guard) {
  const R = LOUD[kind] || 0; if (!(d < R)) return null;
  const big = R >= 18;
  return { delay: 0.14 + d * 0.022, look: big ? 3.4 : 1.8, flinch: big && d < 7 && !guard, face: big && d < 13 };
}
// Force du sursaut (0 : rien ; 1 : plein ; jusqu'à 1,5 chez qui a peur) à d m d'un bruit (kind) : 1 - d / portée, x (1 + peur / 255) ;
// le soldat, le chasseur, le brigand : x 0,4 (react_fx.js).
noticeOf.startle = (kind, d, dread, guard) => { const R = JUMP[kind] || 0; return d < R ? Math.min(1.5, (1 - d / R) * (1 + (dread | 0) / 255) * (guard ? 0.4 : 1)) : 0; };

// Regard tenu sur ce qu'on fait (body_focus.js). LINE : durée d'une réplique dite à voix haute (s) ; TURN : un échange de deux répliques ;
// NEAR : portée (m) où le héros qui passe est remarqué par quelqu'un d'occupé ; FIRST : durée du premier coup d'œil ; EVERY / PEEK : puis un
// coup d'œil de PEEK s toutes les EVERY à EVERY + 4 s ; PITCH : part des yeux dans un regard vers le haut ou le bas (la tête fait le reste).
export const FOCUS = Object.freeze({ LINE: 2.4, TURN: 5.6, NEAR: 4, FIRST: 1.3, EVERY: 6, PEEK: 0.9, PITCH: 0.7 });

// Gestes de tâche dont les yeux restent sur l'ouvrage (la tête du clip s'incline déjà : le regard reste droit devant).
export const TASK_EYES = /^(forge_hammer|forge_strike|sharpen|tend_fire|hoe|harvest|sow|dig|sweep|knead|wash|stir|wipe_mug|write_desk|read|carry|sit_eat|pray|kneel|crouch|mend|chop|saw|chisel|lay_stone|build|gather|pitch_hay|muck_out|quench|pump_bellows|mine|pick_low|grind_mortar|hang_herbs|weigh_goods|count_coins|pour_grain|pour_ale|stack_logs|skin_hide|fletch|gut_fish|mend_net|haul_net|crank|curry_horse|check_wheel|tie_load|spin_wool|beat_rug|read_scroll|read_map|trace_rune|carry_heavy)$/;

// Quelqu'un d'occupé et le héros tout près depuis hn s (< 0 : loin) : le regarde-t-il ? Il le remarque après son temps de réaction, le
// regarde FIRST s, puis lève les yeux de temps en temps (sauf first : en pleine conversation, seul le premier coup d'œil). t : horloge de l'être.
export function peekAt(hn, t, seed, first) {
  if (!(hn >= 0)) return false;
  const r = GAZE.REACT + ((seed || 0) - 0.5) * 0.2;
  if (hn >= r && hn < r + FOCUS.FIRST) return true;
  if (first || hn < r + FOCUS.FIRST + 3) return false;
  const P = FOCUS.EVERY + (seed || 0) * 4;
  return ((t || 0) + (seed || 0) * 11) % P < FOCUS.PEEK;
}

// Absorbé par sa tâche, il lève quand même les yeux de loin en loin vers ce qui l'entoure (angle, 0 la plupart du temps).
export function taskGlance(t, seed) {
  const P = 9 + (seed || 0) * 5, x = (t || 0) + (seed || 0) * 13, k = Math.floor(x / P);
  return x - k * P < 0.7 ? (k & 1 ? 0.5 : -0.5) : 0;
}

// Tangage de la tête vers un point dy m plus bas que ses yeux (dy < 0 : plus haut) à d m (+ = tête qui s'incline), borné.
export function pitchTo(dy, d) { return Math.max(-0.3, Math.min(0.45, Math.atan2(dy, Math.max(0.4, d)) * FOCUS.PITCH)); }
