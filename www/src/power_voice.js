// www/src/power_voice.js — Ce que les gens disent de la politique sans qu'on le leur demande (pur, 0 DOM/Three/aléa) : l'homme au barrage, le paysan
// levé, le mineur en grève et l'otage le disent quand on leur demande ce qu'ils font (mind.mindLine) ; deux passants commentent la guerre, un
// décret ou un clan en colère, une fois sur trois (npc_cross.cross.more). Chacun parle de ce que son bourg sait.
import { mindLine } from './mind.js';
import { cross } from './npc_cross.js';
import { chiefMind, chiefName } from './chief.js';
import { clanOf, gripe, sour, CLAN_FR } from './clans.js';
import { decreesOf, DEC, DEC_FR } from './decree.js';
import { foesOf, warsOf, sideOf, W } from './war.js';
import { hostageMe } from './hostage.js';
import { onStrike, patronOf, gripeOf } from './power_camp.js';
import { lackOf, chainLine } from './power_need.js';
import { campOf } from './power.js';
import { nm, of, at, vb, cap } from './power_lines.js';

export function voiceOf(s, i) { // ce que i vit de la politique, '' si rien
  const e = s.ext[i]; if (!e) return ''; const P = (s.w && s.w.pw) || {};
  if (e.hos) { const h = hostageMe(s, i); return h ? `Je suis ${at(h[2])} en otage. Tant que mon maire tient parole, on me nourrit.` : ''; }
  if (e.pik) { const b = (P.b || []).find((x) => x[6].includes(i)); return b ? `On barre la route. La moitié de ce qui va ${at(b[1])} reste ici, ordre du maire.` : ''; }
  if (e.levy) return `On m'a mis une pique dans les mains. ${e.levy[0] === 5 ? 'Mes champs, eux, n\'attendent pas.' : 'Je ne suis pas soldat, moi.'}`;
  const c = campOf.man(s, i); if (c && onStrike(s, c.id)) return `On s'est croisé les bras : ${gripeOf(s, c)[1] || 'on n\'en peut plus'}. ${nm(patronOf(s, c.id))} ${vb(patronOf(s, c.id), 'n\'aura', 'n\'auront')} rien tant qu'on ne nous paie pas.`; return '';
}
function line(s, i, m) { return voiceOf(s, i) || (line.prev ? line.prev(s, i, m) : ''); }

const LEAD = [['Les affaires vont mal', 'Les miennes aussi'], ['La terre ne ment pas, elle', 'Le maire, si'], ['Je prie pour ce bourg', 'Il en a besoin'], ['On garde des portes, et qui nous garde, nous ?', 'Personne'], ['C\'est toujours les mêmes qui trinquent', 'À qui le dis-tu']];
export function gossip(s, a, b, h) {
  const ea = s.ext[a], eb = s.ext[b]; if (!ea || !eb || !s.w || !s.w.pw || (h >>> 9) % 3 || ea.town === undefined || ea.town > 99 || ea.town !== eb.town) return null; const id = ea.town, F = foesOf(s, id), z = (h >>> 4) % 4, out = (line_, reply) => ({ k: 'towns', line: line_, reply });
  if (F.length) { const w = warsOf(s).find((x) => sideOf(x, id)), d = s.day - w[W.d], mine = w[W.sc] * sideOf(w, id); if (z < 2) return d < 6 ? out(`On va leur faire passer l'envie, à ceux ${of(F[0])}.`, chiefMind(s, id).war > 1 ? 'Le maire a raison, pour une fois.' : 'Et qui ira, hein ? Pas lui.') : out(`${d} jours que ça dure, avec ${nm(F[0])}.`, mine > 25 ? 'Ils plieront avant nous.' : mine < -25 ? 'On ferait mieux de demander la paix.' : 'Et pour quoi, au bout du compte ?'); }
  const D = decreesOf(s, id)[0]; if (D && z === 2) return out(`${cap(DEC_FR[D[0]])}, voilà ce que ${chiefName(s, id) || 'le maire'} a trouvé.`.replace(/que (?=[AEIOUYÉÈÊ])/, 'qu\''), { [DEC.bread]: 'Tant qu\'il y a du pain, je ne dis rien.', [DEC.tax]: 'Encore nos poches. Toujours nos poches.', [DEC.feast]: 'On boira à sa santé, alors.', [DEC.corvee]: 'Mon dos s\'en souviendra.', [DEC.levy]: 'Ils ont pris le fils du voisin.' }[D[0]] || 'On verra bien ce que ça donne.');
  const c = clanOf(s, a); if (c >= 0 && sour(s, id, c)) { const g = gripe(s, id, c); if (g) return out(`${LEAD[c][0]} : ${g}.`.replace(/ \? :/, ' ? Et'), LEAD[c][1] + '.'); }
  const L = z === 3 ? lackOf(s, id).filter((x) => x.sev > 1)[0] : null; return L ? out(chainLine(s, id, L.k), 'Et le maire, il fait quoi ?') : null;
}
export function installVoice() { mindLine.chain(line); if (!cross.more.includes(gossip)) cross.more.push(gossip); }
export const angryClans = (s, id) => CLAN_FR.map((n, c) => [n, c]).filter(([, c]) => sour(s, id, c)).map(([n, c]) => `${n} (${gripe(s, id, c) || 'fâchés'})`);
