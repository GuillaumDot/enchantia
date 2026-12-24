// www/src/fauna_need.js — Ce que la faune de fauna.js fait demander aux habitants (pur, 0 DOM/Three/aléa), branché sur
// world_quests.needsOf comme une source de besoins : jamais une chasse « parce qu'il faut des quêtes », toujours un tort réel lu dans
// le registre des causes. Un renard qui a pris des poules cette semaine : le fermier paie qui l'abat. Un lynx qui prend les chèvres :
// le fermier, ou le chasseur. Un nid de goules qui fouille des tombes près d'un bourg ou s'en prend à son bétail : le prêtre (ou la
// garde) paie par tête. La quête s'éteint d'elle-même quand la cause disparaît (needLive relit cette source).
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { causesOf, CAUSE } from './causes.js';
import { tradeOf } from './livelihood.js';
import { FAUNA } from './fauna.js';

const FL = MATH_CAPS.FLAGS, N = {};
// rw : cuivres par tête ; near : un nid de goules à moins de near cases du bord d'un bourg l'inquiète.
export const FNEED = Object.freeze({ fox: 12, lynx: 25, ghoul: 30, near: 70, toll: 2 });
const DIR = ['à l\'est', 'au sud-est', 'au sud', 'au sud-ouest', 'à l\'ouest', 'au nord-ouest', 'au nord', 'au nord-est'];
const dirOf = (T, x, y) => DIR[(Math.round(Math.atan2(y - T.y, x - T.x) / (Math.PI / 4)) + 8) % 8];
const of = (T) => (T.name.startsWith('Les ') ? 'des ' + T.name.slice(4) : 'de ' + T.name);

function giverOf(s, town, trades) { // le premier habitant adulte du bourg qui a l'un de ces métiers, dans l'ordre voulu
  const by = {};
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || e.town !== town || i === s.playerIdx || e.follow) continue;
    const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE)) continue;
    const t = tradeOf(s, i, n, e); if (trades.includes(t) && by[t] === undefined) by[t] = i;
  }
  for (const t of trades) if (by[t] !== undefined) return by[t];
  return -1;
}

faunaNeeds.giver = giverOf;

// Besoins du jour nés de la faune (même forme que world_quests.detect). Lu une fois par jour (cache de needsOf).
export function faunaNeeds(s) {
  const out = [];
  for (const c of causesOf(s)) {
    if (c.kind === 'fox' || c.kind === 'lynx' || c.kind === 'vampire') {
      const T = SETTLEMENTS[c.town]; if (!T || (c.doing !== 'raid' && c.doing !== 'sleepers') || c.toll < FNEED.toll) continue;
      const giver = giverOf(s, T.id, c.kind === 'fox' ? ['farmer', 'peasant', 'hunter'] : ['hunter', 'farmer', 'peasant']); if (giver < 0) continue;
      const fox = c.kind === 'fox', own = FAUNA[c.sp] && FAUNA[c.sp].need, key = own ? c.sp : c.kind, n = own ? Math.min(3, c.n) : 1, rw = (own ? own[2] : FNEED[c.kind]) * n; // need : [titre, plainte, cuivres par tête] sur la fiche (rat géant, basilic, troll)
      out.push({ id: key + ':' + T.id, k: c.kind, town: T.id, giver, kind: 'hunt', key, n, x: c.x, y: c.y, rw, pay: 'town', ti: own ? own[0] : fox ? 'Le renard du poulailler' : 'Le lynx des chèvres',
        say: `${own ? own[1] : fox ? 'Un renard vient la nuit prendre nos poules' : 'Un lynx descend prendre nos chèvres'} : ${c.toll} en ${CAUSE.window} jours. ${n > 1 ? 'Leur trou' : 'Son gîte'} est ${dirOf(T, c.x, c.y)} ${of(T)}. ${n > 1 ? `Abats-en ${n}` : 'Abats-le'}, le bourg te paiera ${rw} cuivres.` });
      continue;
    }
    if (c.kind !== 'ghoul') continue;
    let T = SETTLEMENTS[c.town], bd = FNEED.near; // celui dont elles prennent le bétail, sinon le bourg le plus proche
    if (!T) for (const t of SETTLEMENTS) { if (!(t.r > 0)) continue; const d = Math.hypot(t.x - c.x, t.y - c.y) - t.r; if (d < bd) { bd = d; T = t; } }
    if (!T) continue;
    const giver = giverOf(s, T.id, ['priest', 'watch', 'soldier', 'hunter']); if (giver < 0) continue;
    const n = Math.min(2, c.n);
    out.push({ id: 'ghoul:' + T.id, k: 'ghoul', town: T.id, giver, kind: 'hunt', key: 'ghoul', n, x: c.x, y: c.y, rw: FNEED.ghoul * n, pay: 'town', ti: 'Les goules des tombes',
      say: `La nuit, des goules sortent ${dirOf(T, c.x, c.y)} ${of(T)} et fouillent les tombes. Abats-en ${n} : le bourg paie ${FNEED.ghoul} cuivres par tête. Prends une torche, le feu les tient à distance.` });
  }
  return out;
}
