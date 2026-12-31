// www/src/hands_calm.js — Les mains au repos (pur : 0 Three, 0 DOM, 0 aléa). Règle de Guigui (31/12/2026) : en temps normal, un habitant a
// les bras le long du corps ; un geste ne se joue que si sa raison se VOIT. gesture.richClip passe ici chaque geste d'ouvrage ou de garde :
//  - l'outil ou la charge est en main (grip.WORK_TOOL : balai, marteau, étoffe ; hand_item : caisse, sac), ou la chose du geste est devant
//    lui (gest_trade.NEED, déjà trié par fitList) : le geste reste ;
//  - un geste mimé, sans objet (compter, écrire, affûter, filer, essuyer une chope) : seulement devant une chose (établi, étal, table) ;
//  - un geste adressé à quelqu'un (mendier, tendre sa sébile) : seulement s'il y a quelqu'un ;
//  - bras croisés, poings aux hanches, main au menton, bénédiction tenue, causerie sans paroles : bras le long du corps (les vraies paroles ont leurs gestes,
//    hands_free.talkHold ; une émotion forte, un attroupement, un face-à-face gardent les leurs : ils ne passent pas par ici).
// Pas d'import : gesture.js et affords.js le lisent, il ne dépend de personne.
// Sans place connue (o absent : à l'intérieur, de garde), seules les poses tombent : on ne sait pas ce qu'il a devant lui.
export const HCALM = Object.freeze({ rest: 'idle_breath', idle: 'idle' }); // au poste, il respire ; sans rien à faire, il regarde autour de lui (anim_live.idle)
const POSE = /^(arms_crossed|hands_hips|think|talk|bless)$/, FOLK = /^(beg|rattle_cup)$/, AT = { spin_wool: /^prop_loom/ }; // bénir en boucle : une main levée vingt secondes ; filer : au métier à tisser
const MIME = /^(count_coins|wipe_mug|sharpen|spin_wool|mend_net|write_desk|read|read_scroll|read_map|trace_rune)$/;
const bare = (g) => { const i = g.indexOf('@'); return i > 0 ? g.slice(0, i) : g; };

// Le geste g a-t-il une raison visible ? o : la place (npc_life.workSpot : { th la chose devant lui, near quelqu'un à portée de voix }), ou rien.
export function seenWhy(g, o) {
  const b = bare(g || ''); if (!b || POSE.test(b)) return false;
  if (FOLK.test(b)) return !!(o && o.near);
  if (!o) return true;
  return !MIME.test(b) || !!(o.th && o.th.k && (!AT[b] || AT[b].test(o.th.k))); // le reste a son outil ou sa charge en main (grip.WORK_TOOL, hand_item), ou sa chose devant lui (NEED, trié par fitList)
}

// Les petits gestes d'attente du profil (gest_vary : se frotter les mains, tâter sa bourse, faire craquer ses doigts) : une fois sur huit au lieu d'une sur deux,
// le tempérament une fois sur seize. k : compteur de l'être. Rend 1 (profil), 2 (tempérament) ou 0 (le geste simple : il regarde autour de lui).
export const quirkAt = (k) => { const p = (k >>> 0) % 16; return p === 5 ? 1 : p === 11 ? 2 : p === 13 ? 1 : 0; };
// Laisser traîner la main sur un mur, une barrière : l'enfant ; l'adulte seulement sur ce qui est doux sous la main (blé, foin), et rarement.
export const trailWant = (w, a) => (w.child ? 0.5 : a.soft ? (w.easy ? 0.3 : w.stiff ? 0.04 : 0.12) : 0) + (w.child && a.soft ? 0.25 : 0);

// Le geste à jouer : g s'il se comprend, sinon le repos (rest : 'guard' pour qui monte la garde).
export function calmWork(g, o, rest = HCALM.rest) { return !g || seenWhy(g, o) ? g : rest; }
