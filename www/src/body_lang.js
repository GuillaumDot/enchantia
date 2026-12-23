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

// Le SENS d'une phrase, lu sans accents ni majuscules, du plus tranché au plus vague ; IN : en tête de phrase, même après un juron
// (« Ma foi ! J'irai pas »). Chaque sens a ses gestes, le premier d'abord ; rien que des clips qui finissent (une tenue resterait collée).
const IN = '(?:^|[.!…:] ?)', NUM = '(?:\\d+|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|douze|quinze|vingt|trente|cent)', re = (x) => new RegExp(x);
const SENSE = [
  [re(IN + "(non\\b(?! ?\\?)|jamais\\b|hors de question|certainement pas|pas question|n'y compte pas|j'irai pas|dans tes reves)|tu te trompes|je dis le contraire|c'est faux|pas d'accord|je refuse"), ['shake_head']],
  [/\bmerci\b|je (te|vous) remercie|je (te|lui) dois (beaucoup|la vie)|que (les dieux|la flamme)|je prie|benis|la flamme (veille|est tout|m'a)/, ['hand_heart']],
  [re(IN + "(oui\\b|d'accord|bien sur|volontiers|entendu\\b|marche conclu|avec plaisir)|bien vrai|tu l'as dit|pas tort|^(je sais|si tu le dis)"), ['nod', 'nod', 'nod_slow']],
  [/entre nous|moins fort|pas si fort|un secret|en secret|voix basse|a personne\b|tu n'as rien entendu|\bchut\b/, ['whisper']],
  [/\bpitie\b|prends garde|\battention\b|mefie-toi|mefiez-vous|sois prudent|doucement|tout doux|calme-toi|du calme|pas peur|ne crains rien|\bgare a\b|pas de mal/, ['calm_hands']],
  [re(IN + '(halte|arrete|pas un pas)\\b'), ['raise_hand']],
  [/dehors\b|hors d'ici|file d'ici|va-t'en|pousse-toi|decampe|ote-toi/, ['point']],
  [/est morte?\b|sont morts|\bmorts? (de|cet|cette|au|a la)\b|\bdeuil|malheur|\bhelas|pleure|orphelin|enterre|disette|famine|hiver a pris|on manque|\bperdu/, ['eyes_down', 'eyes_down', 'hand_heart']],
  [/nous saignent|maudit|je vais te (tuer|saigner|casser|crever|montrer)|tu (vas )?(le )?(payer|regretter)|voleur|menteur|canaille|ordure|crapule|vaurien|gredin|maison du vice/, ['fist_shake', 'beat_hand']],
  [/\b(au|vers le|plein) (nord|sud)(-(est|ouest))?\b|\b(a|vers) l'(est|ouest)\b|par la\b(?! flamme)|la-bas|de ce cote|derriere (le|la|les|l')\b|pres (de|du|d')\b ?[a-z]|sur la route|tout droit|a (gauche|droite)\b|(prends|suis) (le|la) (chemin|route|sentier)|je (viens de|descends a|monte a)\b/, ['point_way']],
  [re('\\b' + NUM + ' [a-z]{4,}|\\bcuivres?\\b|combien|le prix\\b|la paie\\b'), ['count_fingers']],
  [/voyons\b|\bhmm|reflechi|je me demande|j'y pense/, ['chin_stroke']],
  [/tu te souviens|si je me souviens/, ['chin_stroke', 'open_hand']],
  [/sais pas|je ne sais|peut-etre|faut voir|on verra|qui sait|va savoir|tant pis|aucune idee|\bbah\b|personne[.,]|m'en parle pas/, ['shrug']],
  [re(IN + '(le |bien le )?(bonjour|bonsoir|salut|ohe)|bienvenu|te voila|bonne (route|nuit|journee)|adieu|au revoir|a bientot|porte-toi bien'), ['wave', 'open_hand', 'nod_slow']],
  [/quelle joie|quel bonheur|on y (rit|chante|danse|boit)|longue vie|\bvive\b|sante !|magnifique|formidable|merveill|la fete/, ['spread_hands', 'laugh', 'hand_heart']],
  [/j'aime bien|heureusement|on est bien|me plait|un ami\b|mon ami|l'ami\b/, ['spread_hands', 'hand_heart', 'open_hand']]
];
const LIGHT = ['open_hand', 'beat_hand', 'open_hand', 'shrug', 'beat_hand'], fold = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/’/g, "'");
const HA = /^(ha\b|ha ha|ah ah|he he|haha|hehe)/;
function pickG(L, x, last) { for (let k = 0; k < L.length; k++) { const g = L[(x + k) % L.length]; if (g !== last) return g; } return LIGHT[x & 1] === last ? LIGHT[1 - (x & 1)] : LIGHT[x & 1]; } // jamais deux fois de suite le même
// Geste d'ouverture d'une réplique (ou null : le bavardage seul). tone : 'warm', '', 'cold', 'fear' (npc_bonds) ; h : hachage (l'être et sa
// phrase) ; last : le geste de sa phrase d'avant. Une phrase simple : une ponctuation légère de la main, une fois sur deux.
export function speechGesture(text, tone, h, last) {
  const raw = String(text || '').trim(); if (!raw) return null;
  const t = fold(raw); let x = Math.imul((h >>> 0) ^ 0x9e3779b9, 2654435761) >>> 0; x = (x ^ (x >>> 15)) >>> 0;
  const ask = /\?\s*$/.test(t), cry = /!\s*$/.test(t), y = x >>> 3;
  if (tone === 'cold' && cry) return pickG(['point'], y, last);
  if (tone === 'fear' && !re(IN + 'non\\b').test(t)) return x & 1 ? pickG(/pitie|pas de mal/.test(t) ? ['calm_hands'] : ['eyes_down', 'shrug'], y, last) : null; // il se fait petit
  if (HA.test(t)) return tone === 'cold' ? null : pickG(['laugh'], y, last);
  for (const [r, L] of SENSE) if (r.test(t)) return tone === 'cold' && /^(hand_heart|spread_hands|wave|laugh)$/.test(L[0]) ? (x & 1 ? pickG(['look_off'], y, last) : null) : pickG(L, L.length > 2 && x % 3 ? 0 : y, last);
  if (tone === 'cold') return x & 1 ? pickG(['look_off', 'shrug'], y, last) : null;
  if (ask) return x % 5 < 3 ? pickG(['shrug', 'open_hand'], y, last) : null;
  if (cry) return x % 5 < 3 ? pickG(['beat_hand', 'spread_hands'], y, last) : null;
  return x % 100 < (t.length > 110 ? 75 : 52) ? pickG(LIGHT, y, last) : null;
}

// Celui qui écoute, quand la réplique finit : hochement (> 0), tête qui se relève (< 0) ou rien. h : hachage.
export function listenBeat(text, h) {
  const t = String(text || '').trim(), k = (h >>> 0) % 4;
  if (!t) return 0;
  if (/\?\s*$/.test(t)) return -0.5; // une question : il relève la tête, il va répondre
  if (SENSE[0][0].test(fold(t))) return k < 2 ? -0.3 : 0;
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
export const TASK_EYES = /^(sew|weave|stir_vat|fold_cloth|forge_hammer|forge_strike|sharpen|tend_fire|hoe|harvest|sow|dig|sweep|knead|wash|stir|wipe_mug|write_desk|read|carry|sit_eat|pray|kneel|crouch|mend|chop|saw|chisel|lay_stone|build|gather|pitch_hay|muck_out|quench|pump_bellows|mine|pick_low|grind_mortar|hang_herbs|weigh_goods|count_coins|pour_grain|pour_ale|stack_logs|skin_hide|fletch|gut_fish|mend_net|haul_net|crank|curry_horse|check_wheel|tie_load|spin_wool|beat_rug|read_scroll|read_map|trace_rune|carry_heavy)$/;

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
