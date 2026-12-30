// www/src/memo_say.js — Comment on raconte un souvenir (pur, 0 DOM/Three/aléa). À la première personne quand on y était (« Il m'a
// soignée »), avec le lien quand c'est un proche (« L'étranger a tué mon frère Aldric »), en tutoyant le héros quand il en est (« Tu as
// sauvé ma fille »), daté (« il y a 12 jours ») et situé (« au Gué-du-Moulin »). Le héros n'a de nom que pour qui le connaît
// (npc_talk.knows) : sinon c'est « l'étranger ». Une espèce (morsure) se dit « un loup », « l'ours ».
import { getNpc } from './state.js';
import { personOf } from './npc_names.js';
import { aP } from './npc_story.js';
import { knows } from './npc_talk.js';
import { MK, holds } from './memo.js';
import { LEGENDS, LGD_KINDS } from './lgd_data.js';
import { FAUNA, FAUNA_KINDS, faunaName } from './fauna.js';

const N = {};
// genre -> [participe, préposition de l'objet ('' : direct, 'à', 'chez')]. Ce qui ne se raconte pas n'a pas d'entrée.
const VERB = { kill: ['tué', ''], save: ['soigné', ''], help: ['rendu service', 'à'], gift: ['fait un présent', 'à'], teach: ['appris le métier', 'à'],
  rob: ['détroussé', ''], theft: ['volé', 'chez'], beat: ['frappé', ''], spare: ['épargné', ''], broke: ['manqué à sa parole', 'envers'], kept: ['tenu parole', 'envers'],
  lie: ['menti', 'à'], burn: ['mis le feu', 'chez'], wed: ['épousé', ''], avenge: ['vengé', ''], promise: ['fait une promesse', 'à'],
  wound: ['blessé', ''], fend: ['repoussé', ''] }; // sang versé sans raison, ou à bon droit (blood_who.js)
const LEG = []; LGD_KINDS.forEach((k, j) => { LEG[40 + j] = [LEGENDS[k].fr, LEGENDS[k].fr]; }); // 40 et plus : les bêtes légendaires, par leur nom (memo_feed.lgdMem)
const BLOW = { bite: 'mordu', claw: 'lacéré' }, OLD_BLOW = { fox: 'bite', lynx: 'claw', ghoul: 'claw' };
const MAUL = ['mordu', 'blessé', 'lacéré', 'blessé', 'brûlé', 'blessé', 'blessé', ...FAUNA_KINDS.map((k) => BLOW[FAUNA[k].look ? FAUNA[k].look.blow : OLD_BLOW[k]] || 'blessé')]; // ce que fait chaque espèce à qui survit (rang de memo.SPECIES)
export const BEAST_FR = Object.freeze(Object.assign(LEG, [['un loup', 'les loups'], ['un sanglier', 'les sangliers'], ['un ours', 'les ours'], ['un cerf', 'les cerfs'], ['le wyrm', 'le wyrm'], ['un brigand', 'les brigands'], ['une bête', 'les bêtes'],
  ...FAUNA_KINDS.map((k) => [faunaName.un(k), 'les ' + FAUNA[k].frs])]));
const fem = (s, i) => i >= 0 && i < s.npcCount && personOf(s, i).sex === 1;
const cap = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);
export const agoFr = (s, d) => { const k = s.day - d; return k <= 0 ? 'aujourd\'hui' : k === 1 ? 'hier' : k < 60 ? `il y a ${k} jours` : 'il y a longtemps'; };
export const atFr = (p) => (p >= 0 ? aP(p) : 'sur la route');

// Le lien de i à j, dit par i : « mon frère », « ma fille »… ou '' (pas de lien).
export function kinWord(s, i, j) {
  const e = s.ext[i] || {}, f = fem(s, j);
  if (e.spouse === j || (s.ext[j] || {}).spouse === i) return f ? 'ma femme' : 'mon mari';
  if ((e.sib && e.kin === j) || ((s.ext[j] || {}).sib && s.ext[j].kin === i)) return f ? 'ma sœur' : 'mon frère'; // retrouvés d'un rêve (dream_mem.js)
  if ((e.children || []).includes(j) || (s.ext[j] || {}).kin === i) return f ? 'ma fille' : 'mon fils';
  if ((e.parents || []).includes(j) || e.kin === j) return f ? 'ma mère' : 'mon père';
  return '';
}
// Comment i nomme j devant to : « toi » / « moi » se règlent ailleurs ; ici un nom, un lien, ou « l'étranger ».
export function nameFor(s, i, j, to = -1) {
  if (j <= -10) return BEAST_FR[-10 - j] ? BEAST_FR[-10 - j][0] : 'une bête';
  if (j < 0 || j >= s.npcCount) return 'quelqu\'un';
  if (j === s.playerIdx && !knows(s, i, j) && !(s.ext[i] && s.ext[i].follow)) return fem(s, j) ? 'l\'étrangère' : 'l\'étranger';
  const k = kinWord(s, i, j), nm = personOf(s, j).first; return k ? `${k} ${nm}` : nm;
}

// Le souvenir m dit par i à to (to = s.playerIdx : il tutoie le héros). '' si rien à en dire.
export function memLine(s, i, m, to = -1) {
  if (!(to >= 0)) to = -99; // sans auditeur : « quelqu'un » (auteur -1, meurtre sans témoin) ne devient pas « tu »
  const k = MK[m[1]][0], a = m[2], b = m[3], when = agoFr(s, m[0]), where = (memLine.place && memLine.place(s, m, to)) || atFr(m[4]); // le lieu qu'il a baptisé (toponym.js)
  let core = '';
  if (k === 'slay') { const X = BEAST_FR[m[6]] ? BEAST_FR[m[6]][0] : 'une bête', A = a === i ? 'j\'ai' : a === to ? 'tu as' : `${nameFor(s, i, a, to)} a`; core = `${A} abattu ${b >= 0 && m[6] === 5 ? nameFor(s, i, b, to) : X}`; }
  else if (k === 'maul') { const X = BEAST_FR[m[6]] ? BEAST_FR[m[6]][0] : 'une bête', dead = b >= 0 && !(getNpc(s, b, N).bitFlags & 1), v = dead ? 'tué' : MAUL[m[6]] || 'blessé'; core = b === i ? `${X} m'a ${v}${fem(s, i) && !dead ? 'e' : ''}` : b === to ? `${X} t'a ${v}${fem(s, b) ? 'e' : ''}` : `${X} a ${v} ${nameFor(s, i, b, to)}`; }
  else if (k === 'left') core = b === i ? `j'ai quitté mon métier pour suivre ${a === to ? 'toi' : nameFor(s, i, a, to)}` : `${nameFor(s, i, b, to)} a tout quitté pour suivre ${a === to ? 'toi' : a === i ? 'moi' : nameFor(s, i, a, to)}`;
  else if (k === 'quit') core = b === i ? `je suis parti${fem(s, i) ? 'e' : ''} de chez ${nameFor(s, i, a, to)}` : `${nameFor(s, i, b, to)} ${a === to ? 't\'a quitté' : 'a quitté ' + nameFor(s, i, a, to)}`;
  else if (k === 'fall') core = `${nameFor(s, i, b, to)} est tombé${fem(s, b) ? 'e' : ''} sous les coups de ${a === to ? 'toi' : nameFor(s, i, a, to)}`;
  else {
    const V = VERB[k]; if (!V) return '';
    const [pp, prep] = k === 'teach' && m[6] > 0 ? ['appris un secret', 'à'] : V, dir = !prep || k === 'theft', objF = dir && fem(s, b) ? 'e' : '';
    const S = a === i ? 'j\'ai' : a === to ? 'tu as' : `${nameFor(s, i, a, to)} a`;
    if (b === i) core = a === to ? `tu m'as ${pp}${dir && fem(s, i) ? 'e' : ''}` : `${nameFor(s, i, a, to)} m'a ${pp}${dir && fem(s, i) ? 'e' : ''}`;
    else if (b === to && b >= 0) core = a === i ? `je t'ai ${pp}${objF}` : `${nameFor(s, i, a, to)} t'a ${pp}${objF}`;
    else if (b < 0) core = `${S} ${pp}${prep === 'chez' ? ' au bourg' : ''}`;
    else core = `${S} ${pp} ${prep ? prep + ' ' : ''}${nameFor(s, i, b, to)}`;
  }
  const T = memLine.tale && memLine.tale(s, i, m, core); // de bouche en bouche, l'histoire grossit (tales.js)
  return `${T || cap(core)}, ${when}, ${where}.`;
}
memLine.place = null; memLine.tale = null;

// Ce qu'on répond à un souvenir raconté, selon ce qu'il est et ce que l'auditeur en pense (sentiment s du point de vue de l'auditeur).
const REPLY = { kill: ['Que les dieux le punissent.', 'On ne laissera pas faire ça.', 'Il faudra bien que quelqu\'un paie.'], slay: ['Il faudra lui payer à boire.', 'Un brave, celui-là.', 'Une bête de moins.'],
  save: ['Il reste des braves gens.', 'Les dieux le lui rendront.'], help: ['Ça, c\'est quelqu\'un de bien.', 'On s\'en souviendra.'], rob: ['Garde l\'œil sur ta bourse.', 'Le gredin !'],
  theft: ['On n\'est plus en sûreté chez soi.', 'Faudra fermer les volets.'], beat: ['Quelle brute.', 'Faut se méfier.'], maul: ['Les bêtes s\'enhardissent.', 'Faudrait une battue.'],
  burn: ['Le feu… Il mérite la corde.', 'Pauvres gens.'], broke: ['Une parole, ça se tient.', 'Je ne lui prêterai plus rien.'], fall: ['On n\'en verra plus des comme ça.', 'Paix à son âme.'],
  spare: ['Il aurait pu le tuer, pourtant.', 'Il a du cœur.'], teach: ['Un bon maître, ça.', 'Il sait transmettre.'], wed: ['Que leur maison soit pleine.', 'Enfin !'], avenge: ['Justice est faite.', 'Il a bien fait.'],
  gift: ['Généreux.', 'Ça fait plaisir.'], wound: ['Quelle brute.', 'Il faudra qu\'il en réponde.'], fend: ['Il l\'avait cherché.', 'Bien fait.'], kept: ['Un homme de parole.', 'Rare, de nos jours.'], left: ['Il reviendra, va.', 'Pourvu qu\'il revienne.'] };
export function replyTo(s, m, h = 0) { const R = REPLY[MK[m[1]][0]]; return R ? R[(h >>> 0) % R.length] : 'Ah oui ?'; }

// Ce que i a à raconter à j (un souvenir que j ne sait pas), le plus fort d'abord ; null sinon. 'said' ne se raconte pas.
const TELL = new Set(['kill', 'slay', 'save', 'help', 'rob', 'theft', 'beat', 'maul', 'burn', 'broke', 'fall', 'spare', 'avenge', 'wed', 'left', 'kept', 'wound']), BIG = new Set(['kill', 'maul', 'fall', 'burn']); // un petit souvenir ne se raconte pas, un drame si
export function toTell(s, i, j, L) {
  let best = null, bw = 0;
  for (const m of L) { const k = MK[m[1]][0]; if (!TELL.has(k) || (m[5] < 4 && !BIG.has(k)) || holds(s, j, m) || m[2] === j || !holds(s, i, m)) continue; const w = m[5] - (s.day - m[0]) / 20; if (w > bw) { bw = w; best = m; } }
  return best;
}
