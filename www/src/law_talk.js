// www/src/law_talk.js — Parler des lois et de son âme (pur, 0 DOM/Three/aléa). N'importe quel habitant d'un bourg dit qui y fait la loi et
// ce qu'elle interdit, avec ce qu'il en pense : un cœur droit trouve dure la corde pour un voleur, un mauvais cœur se moque du couvre-feu,
// le cruel approuve. Au prêtre, on peut demander ce qu'il voit en soi, se confesser (le remords s'en va, soul.unburden) ou faire
// pénitence au tronc du temple (une fois par jour). Branché dans interact_npc (lawChoices / lawChoose), sujets l_*.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { npcRole } from './npc_look.js';
import { personOf } from './npc_names.js';
import { townPay } from './economy.js';
import { lawList, lordOf, lawLine, lawOf } from './laws.js';
import { soulOf, soulStand, remorseOf, unburden, sway, SOUL } from './soul.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
export const LTALK = Object.freeze({ alms: 10 });
const human = (n) => !(n.bitFlags & (FL.BEAST | FL.HOSTILE)) && n.faction === 1 && (n.ageLife & 7) >= 2;
const townOfNpc = (s, i) => { const e = s.ext[i] || {}; return e.town !== undefined && e.town >= 0 && e.town < 100 && SETTLEMENTS[e.town] && SETTLEMENTS[e.town].r > 0 ? e.town : -1; };

// Sujets pour l'habitant i (racine du dialogue).
export function lawChoices(s, i) {
  const n = getNpc(s, i, N), e = s.ext[i] || {}, out = []; if (!human(n) || s.playerIdx < 0) return out;
  if (townOfNpc(s, i) >= 0) out.push({ k: 'l_laws', label: 'Quelles sont les lois, ici ?' });
  if (npcRole(n, e) === 'priest') {
    const p = getNpc(s, s.playerIdx, P);
    out.push({ k: 'l_soul', label: 'Que voyez-vous en moi, mon père ?' });
    if (remorseOf(s, s.playerIdx)) out.push({ k: 'l_confess', label: 'Je voudrais me confesser.' });
    out.push({ k: 'l_penance', label: `Faire pénitence (${LTALK.alms} c au tronc)`, off: p.copper < LTALK.alms || (e.pn | 0) === s.day });
  }
  return lawChoices.more ? out.concat(lawChoices.more(s, i)) : out; // la place publique (moot_news.js)
}

// Ce qu'il pense de la loi de son bourg, selon son âme : une phrase.
function opinion(s, i, L) {
  const v = soulOf(s, i), harsh = L.some((x) => x.lvl > x.was), soft = L.some((x) => x.lvl < x.was), hang = L.some((x) => x.key === 'theft' && x.lvl >= 4);
  if (v <= SOUL.cruel) return hang || harsh ? 'Et c\'est bien fait pour eux.' : 'Des lois pour les faibles.';
  if (v >= SOUL.just && hang) return 'Pendre un homme pour un pain… que les saints nous pardonnent.';
  if (v >= SOUL.good && harsh) return 'C\'est dur. Trop dur, parfois.';
  if (soft) return 'On vit tranquilles, ici.';
  return harsh ? 'Faut bien que quelqu\'un tienne le bourg.' : 'Comme partout : ne pas tuer, ne pas voler, payer ce qu\'on doit.';
}

// Exécute le choix k (null si ce n'est pas un sujet d'ici).
export function lawChoose(s, i, k) {
  if (!k || !k.startsWith('l_')) return null;
  const n = getNpc(s, i, N), e = s.ext[i] || (s.ext[i] = {}), h = s.playerIdx, p = getNpc(s, h, P);
  if (k === 'l_laws') {
    const tn = townOfNpc(s, i); if (tn < 0) return { text: 'Ici ? La loi du plus fort.' };
    const lord = lordOf(s, tn), who = lord.idx < 0 ? 'Personne ne tient le bourg : on suit la coutume.' : lord.k === 'king' ? `Ici, c'est le roi, ${personOf(s, lord.idx).full}, qui fait la loi.` : `Ici, c'est le maire, ${personOf(s, lord.idx).full}, qui fait la loi.`;
    const L = lawList(s, tn), say = L.slice(0, 4).map(lawLine).join(' ');
    const blood = lawOf(s, tn, 'blood') >= 4 ? ' Qui tue est pendu.' : '';
    return { text: `${who} ${say || 'La coutume du royaume, rien de plus.'}${blood} ${opinion(s, i, L)}`.replace(/\s+/g, ' ').trim() };
  }
  if (k === 'l_soul') {
    const st = soulStand(soulOf(s, h)), r = remorseOf(s, h);
    const say = { pure: 'Une âme claire, mon enfant. Garde-la ainsi.', good: 'Un bon fond. Tu as tes fautes, comme chacun.', even: 'Ni pire ni meilleur qu\'un autre. Tout reste à faire.',
      bad: 'Je vois des ombres sur toi. Il n\'est pas trop tard.', black: 'Je ne veux pas savoir ce que tu as fait. Que les saints aient pitié de toi.' }[st];
    return { text: say + (r ? ' Et le remords te ronge, je le vois bien.' : '') };
  }
  if (k === 'l_confess') {
    const g = unburden(s, h, 'confess'); if (!g) return { text: 'Tu n\'as rien sur le cœur, mon enfant. Va.' };
    s.events.push({ t: 'confess', idx: h, by: i, g, tick: s.tick });
    return { text: g >= 3 ? 'C\'est lourd, très lourd. Prie, répare ce qui peut l\'être… et va.' : 'Je t\'entends. Va en paix, et ne recommence pas.' };
  }
  if (k === 'l_penance') {
    if ((e.pn | 0) === s.day) return { text: 'Tu as déjà donné aujourd\'hui. Reviens demain.' };
    if (p.copper < LTALK.alms) return { text: 'Garde tes sous. La prière suffit.' };
    setNpc(s, h, { copper: p.copper - LTALK.alms }); townPay(s, townOfNpc(s, i), LTALK.alms); e.pn = s.day; sway(s, h, 'penance');
    return { text: 'Pour les pauvres de la paroisse. Que ce soit compté pour toi.' };
  }
  return lawChoose.more ? lawChoose.more(s, i, k) : null;
}
