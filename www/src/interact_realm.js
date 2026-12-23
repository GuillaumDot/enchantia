// www/src/interact_realm.js — Ce qu'on dit du royaume, et ce que le héros peut y faire (pur, 0 DOM/Three/aléa). Chaque habitant parle
// de son gagne-pain et de ce qui fâche son bourg ; on peut faire l'aumône au mendiant (les sans-abri voient tout : à force, ils disent
// qui parle la nuit aux hommes des bois), dénoncer un agent des Écorcheurs à un soldat (le trésor paie la prime), avancer la solde
// d'une troupe impayée (la couronne rembourse avec un cinquième en plus quand son trésor le permet) et demander audience au roi.
// Branché dans interact_npc (realmChoices / realmChoose). Ce que le héros sait : s.w.rk.kn (agents repérés), s.w.rk.dt (dette du roi),
// et ce qu'on lui a dit (realm_news.hearRealm) : chacun ne parle que de ce qui est arrivé jusqu'à lui.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { CROWN, realmOf, alive, kingOf, crownPay, chronicle } from './crown.js';
import { unitOf } from './army.js';
import { unrestOf, expose, GRIEF_FR } from './unrest.js';
import { tradeOf, tradeLine } from './livelihood.js';
import { whyHere } from './errand.js';
import { realmNews, hearRealm, hearAll } from './realm_news.js';
import { gradeOf, barracksLine } from './barracks.js';
import { royalLine, isRoyal } from './royals.js';
import { mayorLine } from './mayor.js';
import { ruleLine } from './crown_rule.js';
import { chainUp } from './kingdom.js';
import { personOf } from './npc_names.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
export const REALM_TALK = Object.freeze({ alms: 2, tell: 3, bounty: 30, lend: 1.2 });
const human = (n) => !(n.bitFlags & (FL.BEAST | FL.HOSTILE)) && n.faction === 1 && (n.ageLife & 7) >= 3;
const known = (s, R) => (R.kn || []).filter((j) => alive(s, j) && s.ext[j] && s.ext[j].plot === 'ec');

// Sujets du royaume pour l'habitant i (dialogue racine).
export function realmChoices(s, i) {
  const R = s.w && s.w.rk, n = getNpc(s, i, N), e = s.ext[i] || {}, out = []; if (!R || !human(n)) return out;
  const p = getNpc(s, s.playerIdx, P), king = kingOf(s) === i, u = unitOf(s, i), k = tradeOf(s, i, n, e);
  if (king) return [{ k: 'r_audience', label: 'Sire, comment va le royaume ?' }].concat(realmChoices.more ? realmChoices.more(s, i, true) : []);
  if (e.town !== undefined) out.push({ k: 'r_life', label: 'De quoi vis-tu ?' }, { k: 'r_king', label: 'Que dit-on du roi ?' });
  if (gradeOf(s, i) >= 0 || e.job === 'mayor' || isRoyal(s, i)) out.push({ k: 'r_rank', label: e.job === 'mayor' ? 'Quelle est ta charge ?' : isRoyal(s, i) ? 'Qui êtes-vous ?' : 'Qui commande ici ?' }); // caserne, mairie, cour (kingdom.js)
  if (k === 'beggar') out.push({ k: 'r_alms', label: `Tiens, pour toi (${REALM_TALK.alms} c)`, off: p.copper < REALM_TALK.alms });
  if (u && known(s, R).length) out.push({ k: 'r_denounce', label: 'J\'ai repéré un homme des Écorcheurs.' });
  if (u && u.captain && u.unpaid && u.owed) out.push({ k: 'r_lend', label: `Avancer la solde de la troupe (${u.owed} c)`, off: p.copper < u.owed });
  return realmChoices.more ? out.concat(realmChoices.more(s, i, false)) : out; // l'entente entre bourgs : maire, habitants (amity_talk.js)
}

// Réponse au sujet k (null si ce n'est pas un sujet du royaume).
export function realmChoose(s, i, k) {
  if (!k.startsWith('r_')) return null;
  const R = realmOf(s), n = getNpc(s, i, N), e = s.ext[i] || {}, p = getNpc(s, s.playerIdx, P);
  if (k === 'r_life') {
    const w = whyHere(s, i), t = tradeLine(s, i), g = e.unit !== undefined ? realmNews(s, n.gridX, n.gridY).find((x) => x.kind === 'g') : null; if (g) hearRealm(s, g.id, i);
    return { text: [t, w.line, g && g.line].filter(Boolean).join(' ') || 'Je fais ce que je peux, comme tout le monde.' };
  }
  if (k === 'r_rank') { // sa place dans l'ordre du royaume : soldat, sergent, capitaine, maire, cour ; et à qui il répond
    const nm = (j) => personOf(s, j).full, up = chainUp(s, i).filter((c) => c.what !== 'roi' || e.job !== 'mayor');
    const own = e.job === 'mayor' ? mayorLine(s, i, nm) : isRoyal(s, i) ? royalLine(s, i, nm) : barracksLine(s, i, nm);
    return { text: own + (gradeOf(s, i) >= 0 && up.length ? ` Au-dessus : ${up.map((c) => `${c.what} ${nm(c.idx)}`).join(', ')}.` : '') };
  }
  if (k === 'r_king') { // ce qui est arrivé jusqu'à lui : le roi, ce qui fâche ici, la dernière grosse nouvelle
    const L = realmNews(s, n.gridX, n.gridY), say = [L.find((x) => x.kind === 'k'), L.find((x) => x.kind === 'm'), L.find((x) => x.kind === 'c' && x.lvl === 2) || L.find((x) => x.kind === 't')].filter(Boolean);
    for (const x of say) hearRealm(s, x.id, i);
    return { text: say.map((x) => x.line).join(' ') + (say.some((x) => x.kind === 'm') ? '' : ' Ici, on n\'a pas trop à se plaindre.') };
  }
  if (k === 'r_alms') {
    if (p.copper < REALM_TALK.alms) return { text: 'Garde-le, tu n\'as pas plus que moi.' };
    setNpc(s, s.playerIdx, { copper: p.copper - REALM_TALK.alms }); setNpc(s, i, { copper: n.copper + REALM_TALK.alms, moral: Math.min(255, n.moral + 20) }); s.events.push({ t: 'alms', idx: s.playerIdx, to: i, n: 1, c: REALM_TALK.alms, tick: s.tick });
    const a = e.affection || (e.affection = {}); a[s.playerIdx] = Math.min(100, (a[s.playerIdx] | 0) + 6); e.al = (e.al | 0) + 1;
    const spy = e.plot === 'ec' ? i : (R.ec || []).slice(1).find((j) => alive(s, j) && j !== i && s.ext[j].town === e.town);
    if (e.al >= REALM_TALK.tell && spy !== undefined && !(R.kn || []).includes(spy)) {
      (R.kn || (R.kn = [])).push(spy);
      return { text: spy === i ? 'Tu es bon avec moi… Les hommes des bois me paient pour compter les gardes du manoir. Je n\'avais plus rien, tu comprends ?'
        : 'Tu es bon avec moi, alors écoute : l\'autre, là-bas, ne mendie pas vraiment. La nuit, il parle aux hommes des bois. Les Écorcheurs.' };
    }
    return { text: e.al > 1 ? 'Encore toi. Que les saints te gardent.' : 'Que les saints te gardent. Ça fait deux jours que je n\'ai rien mangé.' };
  }
  if (k === 'r_denounce') {
    const list = known(s, R); let paid = 0;
    for (const j of list) { expose(s, R, j); paid += crownPay(s, R, REALM_TALK.bounty); }
    R.kn = []; if (list.length) chronicle(s, R, 'plot_bared', CROWN.seat);
    setNpc(s, s.playerIdx, { copper: p.copper + paid });
    return { text: list.length ? `Un espion des Écorcheurs ? On s'en occupe. Il a déjà filé vers les bois, mais le complot recule.${paid ? ` Voilà ${paid} cuivres de la couronne pour ta peine.` : ' Le trésor est vide, hélas : tu n\'auras que ma gratitude.'}` : 'Ton homme a filé. Trop tard.' };
  }
  if (k === 'r_lend') {
    const u = unitOf(s, i), U = u && R.u[u.id]; if (!U || !U.o) return { text: 'La troupe est payée, merci.' };
    if (p.copper < U.o) return { text: `Il faudrait ${U.o} cuivres. Tu ne les as pas.` };
    const each = Math.floor(U.o / Math.max(1, u.n)), lent = U.o;
    for (let j = 0; j < s.npcCount; j++) if (s.ext[j] && s.ext[j].unit === u.id && alive(s, j)) setNpc(s, j, { copper: getNpc(s, j, N).copper + each });
    setNpc(s, s.playerIdx, { copper: p.copper - lent }); R.dt = (R.dt | 0) + Math.round(lent * REALM_TALK.lend); U.o = 0; U.n = 0;
    return { text: `Les gars vont pouvoir manger. La couronne te rendra ${Math.round(lent * REALM_TALK.lend)} cuivres dès que son trésor le pourra, j'en réponds.` };
  }
  if (k === 'r_audience') { // le roi sait tout ce qui est arrivé jusqu'à sa cour
    hearAll(s, n.gridX, n.gridY, i);
    const ec = R.ec[0] | 0, worst = SETTLEMENTS.filter((T) => T.r > 0).map((T) => [T, unrestOf(s, T.id)]).sort((a, b) => b[1].a - a[1].a)[0];
    if (worst) { const m = realmNews(s, worst[0].x, worst[0].y).find((x) => x.kind === 'm'); if (m) hearRealm(s, m.id, i); }
    return { text: `Mon trésor compte ${Math.floor(R.c)} cuivres, et chaque matin la solde en emporte une part.` + (worst && worst[1].a >= 30 ? ` ${worst[0].name} gronde : ${worst[1].why.slice(0, 2).map((g) => GRIEF_FR[g]).join(', ') || 'je ne sais quoi'}.` : '')
      + (ec >= 30 ? ' Les Écorcheurs ont des yeux dans ma ville. Trouve-les : mes capitaines paieront.' : '') + ((R.dt | 0) ? ` La couronne te doit ${R.dt} cuivres ; tu les auras.` : '') + ' ' + ruleLine(s, R) }; // son humeur, ses requêtes (crown_rule.js)
  }
  return realmChoose.more ? realmChoose.more(s, i, k) : null;
}
