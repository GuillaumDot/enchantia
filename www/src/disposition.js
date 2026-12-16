// www/src/disposition.js — Comment un être accueille celui qui vient lui parler (pur, 0 DOM/Three/aléa). Même règle pour tous :
// héros -> habitant, habitant -> habitant (by). Il dort (on peut le réveiller, il le prend plus ou moins bien) ; il est hostile (brigand,
// rancune) ; il ne l'a pas vu venir (pas de loup, accroupi, dos tourné) et sursaute ; il a peur ; il ne l'aime pas et refuse de parler ;
// il ne le connaît pas et l'ignore (tempérament froid ou fier, étranger en guenilles) jusqu'à ce qu'on insiste ; il se méfie d'un inconnu
// qui a l'air dangereux (judge.readOf) ; il est content de le revoir. L'opinion vient de npc_bonds (ext.op, ce qu'il a vu, les ragots),
// entre habitants des liens (parent, ami, rival). Le garde parle toujours (justice), le marchand vend tant qu'il n'est pas furieux.
// Transitoire : s._ign (dernier « ignoré », pour l'insistance). Seul ext.op est posé (0) quand une conversation s'ouvre : il le connaît.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { npcRole } from './npc_look.js';
import { opinionOf, addOpinion, bondOf, TONE } from './npc_bonds.js';
import { isFeud } from './relations.js';
import { traitsOf } from './hero_traits.js';
import { readOf } from './judge.js';
import { noticeR, sneaking } from './perceive.js';

const FL = MATH_CAPS.FLAGS, N = {}, B = {};
// seuils d'opinion (refus, refus du marchand), insistance (ticks), lecture d'un inconnu dangereux / effrayant, coût d'un réveil
export const DISPO = Object.freeze({ refuse: TONE.cold, shop: -40, insist: 300, wary: 0.55, fear: 0.3, wake: 4, wakeHot: 10 });
const L = {
  asleep: ['{n} dort à poings fermés.', '{n} dort, la bouche ouverte.'],
  hostile: ['Encore un pas et t\'es mort.', 'Dégage d\'ici.', 'Tu cherches les ennuis ?'],
  fear: ['Ne me fais pas de mal !', 'Reste loin de moi !', 'Je n\'ai rien, je te jure !'],
  refuse: ['Je n\'ai rien à te dire.', 'Passe ton chemin.', 'Toi ? Va-t\'en.', 'On sait ce que tu as fait. Va-t\'en.'],
  ignore: ['{n} ne lève même pas les yeux.', '{n} fait mine de ne pas vous voir.', '{n} vous tourne le dos.'],
  insist: ['Quoi encore ? Fais vite.', 'Bon. Qu\'est-ce que tu veux ?'],
  startled: ['Ah ! D\'où tu sors, toi ?', 'Par tous les saints ! Tu m\'as fait peur.', 'Hé ! On ne surprend pas les gens comme ça.'],
  wary: ['Garde tes distances, étranger.', 'Doucement. Je ne te connais pas.', 'Range ça avant de me parler.'],
  duty: ['Je t\'ai à l\'œil.', 'Fais vite, et pas d\'histoires.'],
  friendly: ['Te revoilà ! Ça fait plaisir.', 'Ah, mon ami ! Approche.', 'Content de te voir.'],
  woken: ['Hein ? Quoi ?! Tu m\'as fait une de ces peurs.', 'Mmh… Qui me réveille à cette heure ?', 'Qu\'est-ce qu\'il y a ? Le feu ?'],
  grumpy: ['Tu me réveilles pour ça ? Fiche-moi la paix.', 'Va au diable, je dormais !']
};
// geste de celui qui accueille (anim_lib) : rien = il ne se tourne même pas
export const GESTURE = Object.freeze({ asleep: '', hostile: 'taunt', fear: 'stagger_back', refuse: 'shake_head', ignore: '', startled: 'stagger_back', wary: 'arms_crossed', friendly: 'wave', neutral: 'talk', insist: 'shrug' });
const OUT = { k: 'neutral', line: '', talk: true, gesture: 'talk', startled: false, opts: null };
const pick = (a, h) => a[h % a.length];
const COLD = { grim: 1, stoic: 1, proud: 1, dreamy: 1 };

// Ce que i pense de by : -100..100 (héros : ext.op ; habitant : lien) et s'il le connaît.
function regard(s, i, by) {
  if (by === s.playerIdx) { const e = s.ext[i]; return [opinionOf(s, i), !!e && e.op !== undefined]; }
  const b = bondOf(s, i, by); return [b === 'kin' ? 60 : b === 'friend' ? 40 : b === 'rival' ? -30 : 0, b !== 'stranger'];
}

// i a-t-il vu venir by ? À deux pas, on remarque presque toujours quelqu'un, sauf s'il avance à pas de loup ou baissé, dans le dos.
function unaware(s, i, by, h) {
  const q = getNpc(s, by, B), n = getNpc(s, i, N), d = Math.max(Math.abs(q.gridX - n.gridX), Math.abs(q.gridY - n.gridY));
  if (!sneaking(s, by) && !((q.posture | 0) % 3)) return false;
  return noticeR(s, i, by) < d + 2 || h % 2 === 0;
}

// L'accueil de i quand by vient lui parler : { k, line, talk, gesture, startled } (objet réutilisé). line : {n} = son nom.
export function dispositionOf(s, i, by = s.playerIdx) {
  const n = getNpc(s, i, N), e = s.ext[i] || {}, role = npcRole(n, e), f = n.bitFlags, o = OUT, h = (hash2D(i, s.tick >> 5, s.seed ^ 0xd15) >>> 0);
  const [op, knows] = regard(s, i, by), hero = by === s.playerIdx, dayH = (hash2D(i, s.day | 0, s.seed ^ 0x16) >>> 0);
  o.startled = false; o.opts = null;
  const set = (k, talk, line) => { o.k = k; o.talk = talk; o.line = line; o.gesture = GESTURE[k]; return o; };
  if (f & FL.ASLEEP) return set('asleep', false, pick(L.asleep, h));
  if (f & FL.HOSTILE || (hero && isFeud(s, i))) return set('hostile', false, pick(L.hostile, h));
  const lead = unaware(s, i, by, h) ? pick(L.startled, h >> 3) : '', kid = role === 'child', duty = role === 'guard';
  const rd = hero && !knows ? readOf(s, i, by, 0.3) : null;
  const frail = kid || (n.ageLife & 7) >= 4 || s.minute < 360 || s.minute >= 1260; // un inconnu redoutable fait peur aux petits, aux vieux, et à tous la nuit
  if (op <= TONE.fear || (rd && rd.odds < DISPO.fear && !duty && frail)) set('fear', false, pick(L.fear, h));
  else if (!kid && !duty && op <= (role === 'merchant' ? DISPO.shop : DISPO.refuse)) set('refuse', false, pick(L.refuse, h));
  else if (duty && op <= DISPO.refuse) set('wary', true, pick(L.duty, h)); // le garde parle quand même : la justice passe par lui
  else if (!knows && !kid && !duty && !/merchant|priest|beggar|innkeeper/.test(role) && ignores(s, i, by, dayH)) {
    const ig = s._ign || (s._ign = {}), k = i + ':' + by;
    if ((ig[k] | 0) > s.tick) { delete ig[k]; set('insist', true, pick(L.insist, h)); } else { ig[k] = s.tick + DISPO.insist; set('ignore', false, pick(L.ignore, h)); }
  } else if (op >= TONE.warm) set('friendly', true, pick(L.friendly, h));
  else if (rd && rd.odds < DISPO.wary) set('wary', true, pick(L.wary, h));
  else set('neutral', true, '');
  if (lead && o.k !== 'ignore') { o.startled = true; o.line = lead + (o.line ? ' ' + o.line : ''); if (o.talk) { o.k = 'startled'; o.gesture = GESTURE.startled; } }
  return o;
}

// Étranger froid (un jour sur deux) ou fier devant un va-nu-pieds : il ignore.
function ignores(s, i, by, dayH) {
  const t = traitsOf(s, i).temper.k, q = getNpc(s, by, B), e = s.ext[by] || {};
  return (COLD[t] && dayH % 2 === 0) || (t === 'proud' && (q.copper | 0) < 10 && !(e.gear && e.gear.armor));
}

// by le réveille : i se lève en sursaut, de plus ou moins bonne humeur (tempérament, nuit). Retourne { line, talk }.
export function wakeUp(s, i, by = s.playerIdx) {
  const n = getNpc(s, i, N), t = traitsOf(s, i).temper.k, night = s.minute < 360 || s.minute >= 1260, h = hash2D(i, s.tick, s.seed) >>> 0;
  setNpc(s, i, { bitFlags: n.bitFlags & ~FL.ASLEEP }); s.events.push({ t: 'woken', idx: i, by });
  const hot = t === 'hot' || t === 'proud' || (night && t !== 'gentle');
  if (by === s.playerIdx) addOpinion(s, i, -(hot ? DISPO.wakeHot : DISPO.wake));
  return hot ? { line: pick(L.grumpy, h), talk: false } : { line: pick(L.woken, h), talk: true };
}
