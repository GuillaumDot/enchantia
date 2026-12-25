// www/src/guild_talk.js — Parler aux voleurs, et des voleurs (pur : 0 DOM/Three). Le jour, un voleur est un voisin : il ne dit rien, sauf aux siens. Au
// repaire, la nuit, il répond : qui commande, pourquoi, comment en être, l'ouvrage, la part, le butin à écouler. En ville, l'aubergiste et le
// mendiant savent où l'on descend, pour quelques pièces ; et qui connaît le repaire peut le dire au guet, contre une prime de la caisse du bourg.
import { getNpc, setNpc } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { roomAt } from './interiors.js';
import { levelOf } from './fold.js';
import { npcRole } from './npc_look.js';
import { personOf } from './npc_names.js';
import { traitsOf } from './hero_traits.js';
import { townOf } from './economy.js';
import { wardStrength } from './ward.js';
import { addRepute } from './repute.js';
import { heroBand } from './band_talk.js';
import { GUILD, guildOf, membersOf, thiefRec } from './guild.js';
import { JOB } from './guild_job.js';
import { denRoom } from './guild_den.js';
import { FIND, findDen, denKnown, denName, denounce } from './guild_find.js';
import { HEIST, heroGuild, heroRank, joinGuild, jobTalk, hush, takeShare, hotGoods, fenceGoods, quitGuild, betrayGuild } from './guild_hero.js';

const N = {}, P = {}, NO = Object.freeze({ only: false, list: [] });
export const PRICE = Object.freeze({ base: 10, head: 4, most: 40 }); // prime d'une dénonciation : le fond, par voleur, au plus (et ce que la caisse peut payer)
const first = (s, i) => personOf(s, i).first, G0 = (s, i) => { const e = s.ext[i], r = thiefRec(s, i); return r ? { gid: e.grp, r } : null; };
const below = (s, i, r) => { const n = getNpc(s, i, N), rm = denRoom(r); return !!rm && levelOf(n.gridX) !== null && roomAt(n.gridX, n.gridY) === rm; }; // est-il au repaire en ce moment ?
const law = (s, i) => { const e = s.ext[i] || {}, n = getNpc(s, i, N); return e.town !== undefined && (e.qt !== undefined || npcRole(n, e) === 'mayor'); }; // le guet, ou le maire
const tongue = (s, i) => /^(innkeeper|beggar)$/.test(npcRole(getNpc(s, i, N), s.ext[i] || {}));

// Ce qu'on peut dire à i des voleurs ou à un voleur : { only, list } comme les autres sujets d'interact_npc.
export function guildChoices(s, i, mode = 'root') {
  if (mode !== 'root') return NO; const e = s.ext[i] || {}, G = G0(s, i), H = heroGuild(s), mine = !!G && !!H && H.gid === G.gid, list = [];
  if (G && below(s, i, G.r)) {
    list.push({ k: 'gd:who', label: 'Qui commande ici ?' }, { k: 'gd:why', label: 'Pourquoi voler ?' }); if (!mine) list.push({ k: 'gd:join', label: 'Je veux être des vôtres.' });
    else { const J = s.w.hb[4]; if (e.lead === -1 || G.r.lt === i) list.unshift({ k: 'gd:job', label: J && J[3] ? 'C\'est fait.' : J && J[0] === 2 ? `Voilà mon écot (${HEIST.dues} c).` : J ? 'Rappelle-moi l\'ouvrage.' : 'Tu as de l\'ouvrage pour moi ?' }); list.push({ k: 'gd:share', label: 'Ma part.' }); if (hotGoods(s).length) list.push({ k: 'gd:fence', label: 'J\'ai de quoi écouler, sans questions.' }); list.push({ k: 'gd:leave', label: 'Je vous quitte.' }); }
    list.push({ k: 'bye', label: 'Au revoir.' }); return { only: true, list };
  }
  if (e.town === undefined) return NO; if (mine) list.push({ k: 'gd:nod', label: 'Ce soir, on se voit où ?' }); const Q = guildOf(s, e.town); if (!Q) return list.length ? { only: false, list } : NO;
  const J = H && s.w.hb[4], p = getNpc(s, s.playerIdx, P);
  if (J && J[0] === 1 && J[1] === i && !J[3]) list.push({ k: 'gd:hush', label: `Voilà pour regarder ailleurs. (${JOB.bribe} c)`, off: p.copper < JOB.bribe });
  if (law(s, i) && !G && denKnown(s, Q) && !(Q.r.sp >= 100)) list.push({ k: 'gd:tell', label: 'Je sais où se cachent les voleurs.' });
  if (tongue(s, i) && !denKnown(s, Q)) list.push({ k: 'gd:tip', label: `Où se retrouvent les voleurs, par ici ? (${FIND.tip} c)`, off: p.copper < FIND.tip });
  return { only: false, list };
}

function who(s, i, G) {
  const L = membersOf(s, G.gid), T = SETTLEMENTS[G.r.t[1]], her = personOf(s, L[0]).sex === 1, rich = GUILD.name[G.r.w | 0], n = L.length;
  const size = n < 2 ? 'Il n\'y a que moi.' : `Nous sommes ${n} : ${T.name} est ${G.r.w > 1 ? `un lieu ${rich}, il y a de quoi faire` : `un lieu ${rich}, on ne peut pas nourrir plus de monde`}.`;
  if (L[0] === i) return `C'est moi. ${size}`; return `C'est ${first(s, L[0])} qui commande${her ? ', et elle compte bien' : ', et il compte bien'}. ${size}`;
}
const WHY = { greedy: 'L\'argent dort dans des coffres. Moi, je le réveille.', grim: 'Le monde vole les pauvres le jour. Je vole les riches la nuit.', gentle: 'On ne prend qu\'à ceux qui en ont trop, et jamais tout.', loyal: 'Ceux d\'ici m\'ont tendu la main quand personne ne le faisait.', merry: 'Tu as déjà traversé un bourg endormi, une bourse à la main ? Alors tu ne demanderais pas.' };
const why = (s, i, G) => (WHY[traitsOf(s, i).temper.k] || (getNpc(s, i, N).copper < 15 ? 'Le jour je travaille, et ça ne suffit pas.' : 'Le jour je travaille comme tout le monde. La nuit, je me paie.')) + (G.r.o && G.r.o[0] === 'hunger' ? ' On a commencé un hiver où il n\'y avait plus de pain.' : '');

function tip(s, i, Q) { // une langue déliée : le repaire se marque sur la carte ; un mendiant de la bande joue les ignorants
  const p = getNpc(s, s.playerIdx, P); if (thiefRec(s, i)) return 'Des voleurs ? Ici ? Tu dois confondre avec un autre bourg.'; if (p.copper < FIND.tip) return 'Ma mémoire a un prix.';
  setNpc(s, s.playerIdx, { copper: p.copper - FIND.tip }); setNpc(s, i, { copper: (getNpc(s, i, N).copper | 0) + FIND.tip }); s.events.push({ t: 'coin', idx: i, tick: s.tick });
  if (!findDen(s, Q, 'tip')) return 'Ils viennent de bouger. Repasse demain.'; const n = membersOf(s, Q.gid).length;
  return `Va voir du côté de ${denName(Q.r)}, passé dix heures du soir. Il y a une trappe sous l'échelle. ${n > 1 ? `Ils sont ${n}, à ce qu'on dit.` : 'Il est seul, à ce qu\'on dit.'} Et je ne t'ai rien dit.`;
}
function tell(s, i, Q) {
  const id = Q.r.t[1], t = townOf(s, id), n = membersOf(s, Q.gid).length; if (wardStrength(s, id) < JOB.force) return 'Nous ne sommes pas assez pour descendre là-dedans. Mais je m\'en souviendrai.';
  const H = heroGuild(s), pay = Math.max(0, Math.min(PRICE.most, PRICE.base + PRICE.head * n, Math.floor(t.c))); denounce(s, s.playerIdx, Q, pay); t.c = Math.round((t.c - pay) * 10) / 10; setNpc(s, s.playerIdx, { copper: getNpc(s, s.playerIdx, P).copper + pay });
  addRepute(s, id, 6, 0); addRepute(s, 'g', 4, 0); addRepute(s, 'o', -8, 0); if (H && H.gid === Q.gid) betrayGuild(s); return `Sous ${denName(Q.r)} ? À deux pas de chez nous… ${pay ? `Voilà ${pay} cuivres, de la part du bourg. ` : ''}${Q.r.lay > s.day ? 'Ils se terrent, mais ils reviendront. On les attendra.' : 'On y descend cette nuit.'}`;
}

// Réponse au sujet k (ou null si ce n'en est pas un d'ici).
export function guildChoose(s, i, k) {
  if (!k.startsWith('gd:')) return null; const G = G0(s, i), H = heroGuild(s), mine = !!G && !!H && H.gid === G.gid, Q = G || (s.ext[i] && s.ext[i].town !== undefined ? guildOf(s, s.ext[i].town) : null); if (!Q) return { text: 'Je ne vois pas de quoi tu parles.' };
  if (k === 'gd:hush') return { text: hush(s, i) }; if (k === 'gd:tell') return { text: tell(s, i, Q), close: true }; if (k === 'gd:tip') return { text: tip(s, i, Q) }; if (!G) return { text: 'Je ne vois pas de quoi tu parles.' };
  if (k === 'gd:who') return { text: who(s, i, G) }; if (k === 'gd:why') return { text: why(s, i, G) };
  if (k === 'gd:join') return { text: mine ? 'Tu en es déjà.' : heroBand(s) >= 0 ? 'On ne sert pas deux maîtres. Quitte d\'abord les tiens.' : joinGuild(s, i, G) }; if (!mine) return { text: 'Tu n\'es pas des nôtres.' };
  if (k === 'gd:job') return { text: jobTalk(s, i, G) }; if (k === 'gd:share') return { text: takeShare(s, i, G) }; if (k === 'gd:fence') return { text: fenceGoods(s, i, G) }; if (k === 'gd:leave') return { text: quitGuild(s, i, G), close: true };
  if (k === 'gd:nod') return { text: G.r.lay > s.day ? 'Nulle part. On se terre, le guet nous cherche. Attends quelques jours.' : `Sous ${denName(G.r)}, passé dix heures. Et baisse la voix, ${heroRank(s).name}.` };
  return null;
}
