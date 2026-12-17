// www/src/acclaim.js — Les gens réagissent sur le moment aux actes et aux progrès (pur, 0 DOM/Three/aléa). Un souvenir naît (memo.remember) :
// les témoins acclament l'exploit (une bête, un brigand abattus, une vengeance), saluent le geste de bonté (aide, présent, leçon, grâce,
// parole tenue), crient « vive les mariés », et celui qu'on a sauvé ou aidé remercie. Quelqu'un progresse (rang de maîtrise, palier d'une
// discipline, renommée, prodige révélé) : ses proches, ses amis et les voisins qui le voient le félicitent, l'envieux grommelle, l'enfant
// s'émerveille. Ce qui change : le moral de celui qu'on acclame (la fierté), et pour le héros l'opinion de qui le connaît déjà. Le
// souvenir lui-même nourrit déjà l'affinité, la renommée et le regard (memo, renown, impress_deeds). Seulement près du héros (là où ça se
// voit) ; le reste du monde s'en souvient sans geste. Journal : s.rgs.log, comme regards.js (lu par regards_fx.js).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { kindOf } from './memo.js';
import { witnesses } from './repute.js';
import { bondOf, addOpinion } from './npc_bonds.js';
import { traitsOf } from './hero_traits.js';
import { personOf } from './npc_names.js';

const FL = MATH_CAPS.FLAGS, N = {}, H = {}, W = {};
// near : distance au héros où l'on voit la scène ; see : témoins d'un progrès ; max : réactions par acte ; ranks : rangs de maîtrise qui se fêtent
export const ACCLAIM = Object.freeze({ near: 18, see: 6, max: 3, rank: 2, mood: 3 });
const CHEER = { slay: ['Quel coup !', 'Bien envoyé !', 'Il ne fera plus de mal à personne !'], avenge: ['Justice est faite !', 'Bien fait pour lui.'], save: ['Bravo !', 'Quel courage !'],
  wed: ['Vive les mariés !', 'Que votre maison soit pleine !'] };
const NOD = { help: ['Ça, c\'est bien.', 'Il y a encore des braves gens.'], gift: ['Quelle bonté.'], teach: ['Un bon maître, ça.'], spare: ['Grâce accordée… Noble geste.'], kept: ['Parole tenue. C\'est rare.'] };
const THANK = { save: ['Tu m\'as sauvé la vie !', 'Je te dois la vie. Je ne l\'oublierai jamais.'], help: ['Merci, du fond du cœur.', 'Merci. Je ne l\'oublierai pas.'], gift: ['Pour moi ? Merci !'],
  teach: ['Merci, maître.'], spare: ['Merci… Merci de m\'avoir laissé la vie.'], kept: ['Tu as tenu parole. Merci.'] };
const UP = { 2: ['Tu t\'y fais, dis donc !', 'Te voilà habile.'], 3: ['Te voilà doué{e} ! Bravo !', 'Quelle main, maintenant !'], 4: ['Un génie ! On en parlera longtemps.', 'Jamais vu une main pareille !'] };
const ENVY = ['Pff. La chance.', 'Il y en a qui ont tout.', 'Il se croit quelqu\'un, maintenant.'], AWE = ['Waouh !', 'Moi aussi, je ferai pareil !'];
const RENOWN = ['On parle de toi jusqu\'aux bourgs voisins !', 'Te voilà célèbre !'], DARK = ['Ton nom fait peur, maintenant…'];
const S0 = (s) => s.rgs || (s.rgs = { cd: new Map(), log: [] });
const pick = (a, h) => a[(h >>> 0) % a.length];
const human = (s, j) => { if (j < 0 || j >= s.npcCount) return false; const q = getNpc(s, j, W); return !!(q.bitFlags & FL.ALIVE) && !(q.bitFlags & (FL.BEAST | FL.ASLEEP | FL.HOSTILE)); };
function near(s, i) {
  if (s.playerIdx < 0 || i < 0 || i >= s.npcCount) return false;
  const p = getNpc(s, s.playerIdx, H), n = getNpc(s, i, N); return Math.max(Math.abs(p.gridX - n.gridX), Math.abs(p.gridY - n.gridY)) <= ACCLAIM.near;
}
function push(s, w, i, k, why, line) { const L = S0(s).log; L.push([s.tick, w, i, k, why, line]); if (L.length > 24) L.splice(0, L.length - 24); }

// Écoute de memo.remember (remember.after) : l'acte m de a envers b, vu par m[7..].
export function acclaimSeen(s, m) {
  const kd = kindOf(m), a = m[2], b = m[3]; if (s.combat && kd !== 'slay') return 0;
  if (!CHEER[kd] && !NOD[kd]) return 0;
  if (!near(s, a >= 0 ? a : b)) return 0;
  let k = 0; const h = hash2D(a, b, (s.tick | 0) ^ m[1]) >>> 0;
  if (THANK[kd] && human(s, b) && b !== s.playerIdx) { push(s, b, a, 'thank', kd, pick(THANK[kd], h)); k++; }
  for (let z = 7; z < m.length && k < ACCLAIM.max; z++) {
    const w = m[z]; if (!human(s, w) || w === s.playerIdx) continue;
    const T = traitsOf(s, w).temper.k, envious = (T === 'hot' || T === 'greedy') && kd === 'slay' && (h >>> z) % 3 === 0;
    push(s, w, a, envious ? 'envy' : CHEER[kd] ? 'cheer' : 'nod', kd, envious ? pick(ENVY, h >>> 4) : pick(CHEER[kd] || NOD[kd], h >>> z)); k++;
  }
  if (k) cheered(s, a, k);
  return k;
}

// Écoute des événements (s.taps) : rangs de maîtrise, paliers de discipline, renommée, prodige.
export function feedAcclaim(s, ev) {
  for (const e of ev) {
    const t = e.t, i = e.idx;
    if (t === 'knack_up' && e.r >= ACCLAIM.rank) rise(s, i, UP[Math.min(4, e.r)], 'rank');
    else if (t === 'disc_up' && e.tier) rise(s, i, ['Tu progresses, dis donc !', 'Ça se voit que tu t\'exerces.'], 'disc');
    else if (t === 'renown' && e.rank >= 1) rise(s, i, e.dark ? DARK : RENOWN, e.dark ? 'dark' : 'renown');
    else if (t === 'prodigy') rise(s, i, ['Tu as un don ! Les dieux t\'ont touché.'], 'gift');
  }
}

// i a progressé : ceux qui le voient et le connaissent réagissent (deux au plus).
function rise(s, i, lines, why) {
  if (!(i >= 0 && i < s.npcCount) || !near(s, i) || s.combat) return 0;
  const n = getNpc(s, i, N), hero = i === s.playerIdx, h = hash2D(i, s.tick | 0, 0xfea7) >>> 0; let k = 0;
  for (const w of witnesses(s, n.gridX, n.gridY, i, ACCLAIM.see)) {
    if (k >= 2) break;
    const q = getNpc(s, w, W), e = s.ext[w] || {}, known = hero ? e.op !== undefined : bondOf(s, w, i) !== 'stranger', kid = (q.ageLife & 7) < 3;
    if (!known && !kid) continue;
    const T = traitsOf(s, w).temper.k, envy = why !== 'dark' && (T === 'hot' || T === 'greedy' || T === 'grim') && (h >>> w % 7) % 3 === 0;
    const line = kid && why !== 'dark' ? pick(AWE, h >>> k) : envy ? pick(ENVY, h >>> k) : pick(lines, h >>> k).replace(/\{e\}/g, personOf(s, i).sex === 1 ? 'e' : '');
    push(s, w, i, kid && why !== 'dark' ? 'cheer' : why === 'dark' ? 'back' : envy ? 'envy' : 'praise', why, line);
    if (hero && known && !envy && why !== 'dark') addOpinion(s, w, 1);
    k++;
  }
  if (k) cheered(s, i, k);
  return k;
}

// Celui qu'on acclame se redresse (moral, fierté du moment).
function cheered(s, i, k) {
  if (!(i >= 0 && i < s.npcCount) || i === s.playerIdx) return;
  const n = getNpc(s, i, N); setNpc(s, i, { moral: Math.min(255, (n.moral | 0) + ACCLAIM.mood * Math.min(2, k)) });
}
