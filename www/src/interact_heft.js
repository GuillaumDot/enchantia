// www/src/interact_heft.js — Les gestes du héros sur un objet déplaçable (pur, 0 DOM/Three/aléa). En marchant contre un objet on le
// pousse déjà (movables.bumpPush) ; ici le bouton contextuel : jauger (poids, force qu'il faut, la sienne), pousser d'un cran, l'empoigner
// pour le tirer derrière soi, le lâcher ; le soulever dans ses bras s'il n'est pas trop lourd, le poser (tote.js). findHeftAction propose
// (gameplay.findInteraction, après tout le reste), useHeft exécute.
// stuckText / reactText : les phrases du bandeau et des bulles (heft_fx.js les affiche ; les tests les lisent sans écran).
import { getNpc } from './state.js';
import { objInfo, forceOf, forceWord } from './heft.js';
import { objAt, objById, kgOf, crew, tryPush, pushObj, grab, grabbed } from './movables.js';
import { keeperOf, canHaul } from './haul.js';
import { TOTE_FR, toteOf, canLift, liftObj, putDown } from './tote.js'; import { aimAt } from './act_rank.js';

const N = {};
const WHY = { blocked: 'Ça bute : pas la place.', being: 'Quelqu\'un est dans le passage.', room: 'Ça ne passe pas la porte.', gate: 'Pas sous la porte de la ville.',
  leash: 'Trop loin de son lieu : plus personne ne viendrait le chercher.' };
const le = (k) => objInfo(k).le;

// Ce qu'il manque pour le bouger : « Trop lourd : il faut 59 de force, tu en as 34. »
export function stuckText(r, n = 1) {
  if (r.why !== 'heavy') return WHY[r.why] || '';
  return `Trop lourd (${Math.round(r.kg)} kg) : il faut ${r.need} de force, ${n > 1 ? 'à vous ' + n + ' vous en avez' : 'tu en as'} ${r.have}.`;
}
// La bulle d'un habitant (événement obj_react de haul.js) : k = clé de l'objet, v = variante (hachage).
export function reactText(kind, k, v = 0) {
  const o = le(k), L = {
    mine: [`Hé ! Touche pas à ça, c'est à moi !`, `Laisse ${o} où je l'ai mis !`, `Ça t'amuse, de tout déranger ?`],
    public: [`On ne déplace pas ${o} comme ça !`, `Hé, c'est au bourg, ça !`, `Remets ça en place, étranger.`],
    mess: [`Garde ! Il met tout sens dessus dessous !`, `Regardez-moi ce chantier… Garde !`],
    haul: [`Qui a bougé ${o} ?`, `Chaque chose à sa place.`, `Allons bon… Faut tout ranger derrière eux.`],
    help: [`Viens m'aider, c'est trop lourd !`, `Un coup de main par ici !`],
    heavy: [`Trop lourd pour moi… Tu m'aides à pousser ?`, `Je n'y arriverai pas seul. Un coup de main ?`],
    blocked: [`Pas moyen de passer avec ça.`, `Ça ne rentrera jamais par là.`],
    move: [`Pousse-toi, que je passe !`, `Laisse passer !`],
    done: [`Voilà. Et qu'on n'y touche plus.`, `Là. C'est mieux.`, `Ouf.`],
    thanks: [`Merci, l'ami. Seul, je n'y arrivais pas.`, `Ah, merci ! J'ai une dette.`]
  }[kind];
  return L ? L[(v >>> 0) % L.length] : '';
}

// Geste proposé près d'un objet : { kind: 'heft', sub, label, x, y, id, text, menu } ou null. held : seulement « Lâcher » (objet tenu) ; rien s'il porte à bras.
export function findHeftAction(s, p, held = false) {
  const g = grabbed(s, s.playerIdx), a = toteOf(s, s.playerIdx);
  if (a) return null; // porté à bras : le bouton Action le pose (ui_grip.js), le bouton du contexte reste aux autres gestes
  if (g) return { kind: 'heft', sub: 'drop', label: 'Lâcher', x: g.x, y: g.y, id: g.id };
  if (held) return null;
  let o = null, bd = 9; const B = s.wt && s.wt.mv && s.wt.mv.bump, last = B && s.tick - B.tk < 30 ? B.id : null;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const q = objAt(s, p.gridX + dx, p.gridY + dy), d = aimAt(p, p.gridX + dx, p.gridY + dy) - (q && q.id === last ? 0.5 : 0); if (q && d < bd) { o = q; bd = d; } // celui qu'il regarde (act_rank.js), celui qu'il vient de heurter
  }
  if (!o) return null;
  const f = objInfo(o.k), kg = kgOf(s, o), who = crew(s, s.playerIdx, o), e = canHaul(s, who, o), k = keeperOf(s, o);
  const whose = k.kind === 'self' ? ' À toi.' : k.kind === 'person' ? ' Quelqu\'un y tient.' : k.kind === 'town' ? ' Au bourg.' : '';
  const text = `${f.fr} : ${Math.round(kg)} kg.${whose} Il faut ${e.need} de force${f.roll < 1 ? ' (ça roule)' : ''} ; ${who.length > 1 ? 'à vous ' + who.length + ', ' : 'tu en as '}${e.have}${who.length > 1 ? '' : ' (' + forceWord(forceOf(s, s.playerIdx)).toLowerCase() + ')'}.`;
  const menu = [{ k: 'push', label: 'Pousser' }, { k: 'pull', label: 'Tirer derrière moi' }, { k: 'leave', label: 'Laisser' }]; if (!e.ok && useHeft.aid) menu.unshift({ k: 'aid', label: 'Demander un coup de main' }); if (canLift(s, s.playerIdx, o).ok) menu.unshift({ k: 'lift', label: 'Soulever' });
  return { kind: 'heft', sub: 'obj', label: f.fr + ' …', x: o.x, y: o.y, id: o.id, text, menu };
}

// Exécute (opt : lift | push | pull | leave ; sub drop : lâcher ; sub put : poser devant, face [dx, dy] facultatif). Retourne { ok, text }.
export function useHeft(s, idx, it, opt, face) {
  if (it.sub === 'drop') { grab(s, idx, null); return { ok: true, text: 'Tu lâches prise.' }; }
  if (it.sub === 'put') { const r = putDown(s, idx, face); return { ok: r.ok, text: r.ok ? (r.home ? 'Remis à sa place.' : '') : TOTE_FR[r.why] || '' }; }
  if (opt === 'leave') return { ok: true, text: '' };
  const o = objById(s, it.id), p = getNpc(s, idx, N);
  if (!o || Math.max(Math.abs(o.x - p.gridX), Math.abs(o.y - p.gridY)) > 1) return { ok: false, text: 'Trop loin.' };
  const who = crew(s, idx, o), fr = le(o.k);
  if (opt === 'aid') return useHeft.aid(s, idx, o, kgOf(s, o)); // les voisins répondent (bar_hero.js)
  if (opt === 'lift') { const c = liftObj(s, idx, o); return { ok: c.ok, text: liftText(c, fr) }; }
  if (opt === 'pull') {
    const e = canHaul(s, who, o); if (!e.ok) return { ok: false, text: stuckText({ why: 'heavy', kg: kgOf(s, o), need: e.need, have: e.have }, who.length) };
    grab(s, idx, o); return { ok: true, text: `Tu empoignes ${fr}. Marche : ça suit.` };
  }
  const dx = Math.sign(o.x - p.gridX), dy = Math.sign(o.y - p.gridY); if (!dx && !dy) return { ok: false, text: 'Recule d\'un pas : tu es dessus.' };
  const r = pushObj(s, who, o, dx, dy);
  return r.ok ? { ok: true, text: '' } : { ok: false, text: stuckText(r, who.length) };
}
// Ce que dit un essai de soulever (tote.canLift / liftObj) : '' s'il est dans les bras. Aussi useHeft.liftText (bouton Action).
function liftText(c, fr = 'ça') {
  if (c.ok) return '';
  if (c.why === 'heavy') return `${TOTE_FR.heavy} (${Math.round(c.kg)} kg, tu soulèves ${c.max} kg) : saisis ${fr} pour le pousser ou le tirer.`;
  return c.why === 'fixed' ? 'Ça ne se soulève pas.' : TOTE_FR[c.why] || TOTE_FR.busy;
}
useHeft.liftText = liftText;
