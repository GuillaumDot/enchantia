// www/src/face_mood.js — Ce que le visage d'un habitant montre (pur, 0 DOM/Three/aléa). Rien n'est tiré au sort ni sauvé : l'expression se
// lit dans l'état réel de l'être (npc_humor.humorsOf : sommeil, peur, plaies, fièvre, ivresse, faim, froid, fatigue, moral, ce qu'il pense
// du héros, son caractère), dans ce que fait son corps (le geste en cours : rire, sursaut, coup reçu, bâillement, repas) et dans ce qu'il
// vit (combat, fuite, deuil). Le rendu (face_fx.js) fait glisser le visage vers cette cible ; le shader (gfx_face.js) le dessine.
//
// Une expression = 7 nombres [sourcils, pente, yeux, sourire, mâchoire, teint, travers] :
//   sourcils  -1 froncés bas … +1 haussés          pente  -1 colère (pointes en dedans vers le bas) … +1 chagrin (pointes en dedans vers le haut)
//   yeux       0 clos … 1 ouverts … 1,5 écarquillés sourire -1 coins tombants … +1 sourire franc
//   mâchoire   0 bouche close … 1 grande ouverte    teint  -1 blême … +1 rouge          travers  -1 … +1 : un côté plus haut (moue, sourcil levé)
// API : FACE (expressions nommées), CAUSE (humeur -> expression), LIVED, TONE, GEST (geste en cours -> expression), faceOf(s, i, o) -> [{ k, w }],
//   faceMix(out, list) -> out[7], blinkAt(t, id, calm) -> 0..1 paupière fermée, speakJaw(t, id) -> 0..1 (.shape -> 0/1/2), glanceAt(t, id, out), eyeOf(look).
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { humorsOf } from './npc_humor.js';

const FL = MATH_CAPS.FLAGS, N = {};
export const FACE = Object.freeze({
  calm: [0, 0, 1, 0, 0, 0, 0],
  joy: [0.35, 0.08, 0.9, 0.92, 0.08, 0.22, 0], laugh: [0.55, 0.12, 0.55, 1, 0.78, 0.38, 0], serene: [0.18, 0.12, 0.72, 0.42, 0, 0.05, 0],
  sad: [-0.15, 1, 0.74, -0.88, 0, -0.2, 0], worry: [0.72, 0.92, 1.26, -0.45, 0.14, -0.25, 0], hungry: [-0.25, 0.55, 0.78, -0.42, 0.24, -0.42, 0],
  anger: [-0.95, -1, 0.75, -0.68, 0.05, 0.78, 0], fight: [-0.78, -0.9, 0.96, -0.45, 0.28, 0.42, 0], effort: [-0.85, -0.75, 0.48, -0.5, 0.65, 0.6, 0], stern: [-0.78, -0.82, 0.86, -0.38, 0, 0, 0],
  fear: [0.92, 0.85, 1.48, -0.65, 0.48, -0.88, 0], surprise: [1, 0.05, 1.48, 0, 0.72, 0.08, 0],
  pain: [-0.75, 0.65, 0.06, -0.72, 0.58, 0.3, 0], ache: [-0.5, 0.75, 0.62, -0.58, 0.16, -0.48, -0.35], sick: [-0.15, 0.55, 0.46, -0.35, 0.18, -0.95, 0],
  disgust: [-0.55, -0.45, 0.62, -0.78, 0.08, -0.15, 0.95], sly: [0.25, -0.25, 0.76, 0.62, 0, 0.08, 0.9], proud: [0.42, -0.3, 0.78, 0.18, 0, 0.12, 0.35], curious: [0.65, 0.05, 1.18, 0.15, 0.12, 0, 0.78],
  tired: [-0.35, 0.3, 0.38, -0.22, 0.05, -0.35, 0], yawn: [0.6, 0.35, 0.06, -0.1, 1, 0.1, 0], asleep: [0, 0.08, 0, 0.05, 0.06, 0, 0], dead: [0.1, 0.2, 0.08, -0.15, 0.35, -1, 0],
  drunk: [0.3, 0.35, 0.48, 0.68, 0.18, 0.95, 0.45], cold: [-0.45, 0.45, 0.68, -0.52, 0.08, -0.62, 0], focus: [-0.48, -0.4, 0.82, -0.05, 0, 0, 0], chew: [0.05, 0, 0.88, 0.12, 0.36, 0.08, 0.45],
});
// Humeur (npc_humor) -> [expression, force]. Ce qui ne se lit pas sur un visage (posé, économe…) reste calme.
export const CAUSE = Object.freeze({
  asleep: ['asleep', 1], hostile: ['anger', 1], terror: ['fear', 1], uneasy: ['worry', 0.9], tense: ['worry', 0.45], hurt: ['ache', 1], sore: ['ache', 0.45],
  sick: ['sick', 1], pale: ['sick', 0.45], drunk: ['drunk', 1], tipsy: ['drunk', 0.5], hungry: ['hungry', 1], peckish: ['hungry', 0.4], thirsty: ['hungry', 0.8],
  cold: ['cold', 1], chilly: ['cold', 0.45], tired: ['tired', 1], weary: ['tired', 0.5], low: ['sad', 1], glum: ['sad', 0.5], broke: ['worry', 0.6],
  warm: ['joy', 0.6], cool: ['disgust', 0.6], glad: ['joy', 0.85], cheer: ['joy', 0.45], busy: ['focus', 0.5],
  jovial: ['joy', 0.3], grim: ['stern', 0.6], sly: ['sly', 0.7], proud: ['proud', 0.7], curious: ['curious', 0.6], pious: ['serene', 0.7], gentle: ['serene', 0.6],
  dreamy: ['serene', 0.4], bold: ['proud', 0.4], wary: ['worry', 0.3], hot: ['focus', 0.5], greedy: ['joy', 0.2],
});
// Ce que vit l'être (life_anim.lifeMood : u.mood) -> [expression, force]
export const LIVED = Object.freeze({ fear: ['fear', 1], mourn: ['sad', 1], worry: ['worry', 1], engage: ['fight', 1], alert: ['surprise', 0.5], hurt: ['ache', 1], stalk: ['focus', 1] });
// Le ton qu'il prend avec le héros en dialogue (npc_bonds.toneOf, repute.toneFor) -> [expression, force]
export const TONE = Object.freeze({ fear: ['worry', 1], cold: ['stern', 0.8], warm: ['joy', 0.7] });
// Le geste en cours (nom du clip : u.anim) -> [expression, force] ; le premier motif qui prend l'emporte.
export const GEST = Object.freeze([
  [/^(die|death|down|prone)/, 'dead', 1], [/^sleep/, 'asleep', 1], [/^(hit|flinch|slip|fall|stagger|wince)/, 'pain', 1], [/^(attack|swing|cast|strike|slash|thrust|punch|kick|parry|forge|chop|dig|mine|saw|push|pull|haul)/, 'effort', 1],
  [/^(startle|gasp)/, 'surprise', 1], [/^(flee|cower|beg|tremble)/, 'fear', 1], [/^(laugh|cheer|clap|toast|dance)/, 'laugh', 1], [/^yawn/, 'yawn', 1],
  [/^(cry|mourn|weep|grieve|sob)/, 'sad', 1], [/^(cough|sneeze|retch)/, 'pain', 0.6], [/^pray/, 'serene', 1], [/^(shake_head|scold|threat|taunt|halt|point|guard)/, 'stern', 1],
  [/^(nod|greet|wave|bow|beckon)/, 'joy', 0.45], [/^(shrug|size_up|look_around)/, 'curious', 1], [/^(eat|bite|sit_eat|drink|chew)/, 'chew', 1],
]);
const gestOf = (name) => { if (!name) return null; for (const g of GEST) if (g[0].test(name)) return g; return null; };

// Les expressions de l'être i, de la plus pressante à la moins pressante : [{ k, w, r }] (w : force 0 à 1 ; r : rang). o : ce que le rendu
//   sait de lui { anim : clip en cours, mood : u.mood, toHero : il regarde le héros (dialogue, salut), tone : son ton en dialogue }. Une liste vide = visage au repos.
export function faceOf(s, i, o = {}) {
  const n = getNpc(s, i, N), f = n.bitFlags, out = [], add = (k, w, r) => { if (FACE[k] && w > 0.02) out.push({ k, w: Math.min(1, w), r }); };
  if (!(f & FL.ALIVE)) return [{ k: 'dead', w: 1, r: 9 }];
  const g = gestOf(o.anim); if (g) add(g[1], g[2], 3);
  if (f & FL.ASLEEP) { add('asleep', 1, 4); return out.sort((a, b) => b.r - a.r); }
  if (f & FL.COMBAT && !(f & FL.FLEE)) add(f & FL.HOSTILE ? 'anger' : 'fight', 1, 2.5);
  const lv = LIVED[o.mood]; if (lv) add(lv[0], lv[1], 2.2);
  const tn = TONE[o.tone]; if (tn) add(tn[0], tn[1], 1.2);
  for (const h of humorsOf(s, i)) {
    const c = CAUSE[h.k]; if (!c) continue;
    if (h.k === 'warm' || h.k === 'cool') { if (o.toHero) add(c[0], c[1] + 0.3, h.w * 3); continue; }
    add(c[0], c[1], h.k === 'busy' ? 0.05 : h.w);
  }
  return out.sort((a, b) => b.r - a.r);
}

// Le visage voulu : la première cause en plein, la suivante en demi-teinte (un homme las qui sourit en vous voyant). out : 7 nombres.
export function faceMix(out, list) {
  const C = FACE.calm, a = list[0], b = a && list.find((x, j) => j > 0 && x.k !== a.k), ka = a ? a.w : 0, kb = b ? b.w * 0.45 * (a.r > 2.4 ? 0.3 : 1) : 0;
  for (let q = 0; q < 7; q++) out[q] = C[q] + (a ? (FACE[a.k][q] - C[q]) * ka : 0) + (b ? (FACE[b.k][q] - C[q]) * kb : 0);
  out[2] = Math.max(0, Math.min(1.5, out[2])); for (const q of [0, 1, 3, 5, 6]) out[q] = Math.max(-1, Math.min(1, out[q])); out[4] = Math.max(0, Math.min(1, out[4]));
  return out;
}

// Clignement irrégulier : 0 (ouvert) à 1 (clos). Chaque cycle décale son instant ; un double de temps en temps ; calm < 1 (émotion, fatigue) accélère.
const blinkPulse = (x) => (x < 0 || x > 0.16 ? 0 : x < 0.055 ? x / 0.055 : 1 - (x - 0.055) / 0.105);
export function blinkAt(t, id, calm = 1) {
  const per = (2.6 + (hash2D(id | 0, 11, 77) % 260) / 100) * Math.max(0.4, calm), k = Math.floor(t / per);
  let best = 0;
  for (let dk = -1; dk <= 0; dk++) {
    const ck = k + dk, h = hash2D(id | 0, ck, 76);
    if (calm > 0.85 && h % 9 === 0) continue;
    const st = (ck + ((h >>> 4) % 58) / 100) * per, dt = t - st, two = hash2D(id | 0, ck, 78) % 5 === 0;
    best = Math.max(best, blinkPulse(dt), two ? blinkPulse(dt - 0.28) : 0);
  }
  return best;
}
// Bouche qui parle : syllabes à ~5 par seconde, silences entre mots, et trois formes (.shape : 0 fermée, 1 ouverte, 2 arrondie).
function sylOf(t, id) {
  const r = 4.6 + (hash2D(id | 0, 5, 79) % 100) / 70, u = t * r, k = Math.floor(u), ph = u - k, h = hash2D(id | 0, k, 80) % 100;
  return { ph, h };
}
export function speakJaw(t, id) {
  const { ph, h } = sylOf(t, id);
  return h < 16 ? 0 : (0.3 + h / 145) * Math.sin(Math.PI * ph);
}
speakJaw.shape = (t, id) => {
  const { ph, h } = sylOf(t, id);
  if (h < 16 || ph < 0.08 || ph > 0.92) return 0;
  return h % 3 === 0 ? 2 : 1;
};
// Petits déplacements du regard par saccades irrégulières : un point fixé 0,55 à 2,2 s, puis saut vers un autre (x, y : -1 à 1, faibles).
export function glanceAt(t, id, out) {
  const slot = Math.floor(t / 0.55 + (hash2D(id | 0, 3, 81) % 100) / 100);
  let k = slot;
  for (let back = 0; back < 3; back++) { if (hash2D(id | 0, k, 84) % 3 === 0) break; k--; }
  const h = hash2D(id | 0, k, 82);
  out[0] = ((h % 200) / 100 - 1) * 0.35; out[1] = (((h >>> 8) % 200) / 100 - 1) * 0.2; return out;
}

// Couleur de l'iris d'après le teint et les cheveux (pas de tirage : deux frères se ressemblent) : peau ou cheveux sombres = yeux bruns ;
// peau claire = bruns, noisette, verts, bleus ou gris selon les cheveux.
const IRIS = [[0.4, 0.27, 0.15], [0.3, 0.2, 0.11], [0.43, 0.34, 0.17], [0.3, 0.4, 0.24], [0.26, 0.38, 0.5], [0.4, 0.44, 0.47]];
const lum = (c) => ((c >> 16) * 0.3 + ((c >> 8) & 255) * 0.59 + (c & 255) * 0.11) / 255;
export function eyeOf(look) {
  const sk = (look && look.skin) | 0, hr = (look && look.hair && look.hair.color) | 0, h = hash2D(sk, hr, 83) % 100;
  if (lum(sk) < 0.42) return IRIS[h < 70 ? 1 : 0];
  if (lum(hr) < 0.2) return IRIS[h < 55 ? 0 : h < 75 ? 1 : h < 88 ? 2 : 3];
  return IRIS[h < 25 ? 0 : h < 42 ? 2 : h < 60 ? 3 : h < 85 ? 4 : 5];
}
