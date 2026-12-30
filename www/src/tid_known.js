// www/src/tid_known.js — Ce que répond un habitant à qui lui apporte une nouvelle (pur, 0 DOM/Three/aléa). Le héros ne peut pas savoir ce
// qu'on sait déjà ici : il raconte, et l'autre répond selon ce qu'il sait vraiment. « Je le savais, un roulier nous l'a dit hier », « C'est
// arrivé ici, on ne parle que de ça », « À qui le dis-tu, c'est moi qu'on a détroussé », « Moi, on ne m'avait rien dit », ou bien c'est du
// neuf : il s'en émeut selon son métier et son caractère, le méfiant demande d'où tu tiens ça (sous-menu 'src'), le bavard t'en rend une.
// Entre habitants aussi (crossKnown, par npc_cross.cross.more). Lu par interact_news.js ; takeOn (son avis sur une nouvelle) par talk_thread.js.
// État transitoire : s.wt.nvt = Map être -> Set de nouvelles qu'il a entendues du héros ; s.wt.nvq = { i, id } la nouvelle dont il doute.
import { getNpc, hash2D } from './state.js';
import { transientOf } from './climate.js';
import { npcRole } from './npc_look.js';
import { personOf } from './npc_names.js';
import { traitsOf } from './hero_traits.js';
import { tradeOf } from './livelihood.js';
import { MJ } from './mine_jobs.js';
import { addOpinion, opinionOf } from './npc_bonds.js';
import { rankOf } from './knack.js';
import { callOf } from './voice.js';
import { kinWord } from './views_people.js';
import { tidById, knownAt, learn, heroNews, heroKnows, placeNear } from './tidings.js';
import { factLine, inPl, ago, heroAs, heardHere, hearTiding } from './tid_say.js';
import { carried, give } from './tid_carry.js';
import { cross } from './npc_cross.js';

const N = {}, g = (f, m, w) => (f ? w : m), pick = (L, h) => L[(h >>> 0) % L.length];
const roleOf = (s, i) => npcRole(getNpc(s, i, N), s.ext[i]), hOf = (s, i, t) => hash2D(i, t.i * 7 + 3, s.seed | 0) >>> 0;
const placeOf = (s, i) => { const n = getNpc(s, i, N); return placeNear(n.gridX, n.gridY); };
const toneOf = (s, i) => (roleOf(s, i) === 'child' ? 'child' : traitsOf(s, i).temper.k);
// Il le savait : [deux façons de le dire], selon son caractère ; {c} : sa façon d'appeler l'autre.
const KNEW = { stoic: ['Je sais.', 'Oui. Je le savais.'], hot: ['Je le sais, figure-toi !', 'Tu arrives après la bataille : je le sais déjà.'], wary: ['Je le savais. J\'écoute, moi aussi.', 'Hm. On me l\'a déjà dit.'],
  bold: ['Ha ! Je le savais avant toi.', 'Trop tard, {c} : je le sais déjà.'], gentle: ['Oui… on me l\'a déjà dit. Merci quand même.', 'Je le savais, mais c\'est gentil de venir me le dire.'], proud: ['Je le savais, évidemment.', 'Je l\'ai su avant toi, crois-moi.'],
  sly: ['Je le savais. Je sais toujours ces choses-là.', 'Tiens, tiens… Ça, je l\'avais déjà entendu.'], dreamy: ['Ah oui… j\'en ai entendu parler.', 'Oh, ça ? Oui, on me l\'a raconté.'], thrifty: ['Vieille nouvelle. Je l\'avais déjà.', 'Bah. Je le savais déjà.'],
  hardy: ['Bah ! On me l\'a déjà dit.', 'Je sais, je sais.'], jovial: ['Ha ! Trop tard, {c}, je le savais !', 'Celle-là, je la connais déjà !'], grim: ['Je sais.', 'Hm. Je le savais déjà.'], pious: ['On me l\'a déjà confié.', 'Je le sais déjà.'],
  curious: ['Je le savais déjà ! Rien ne m\'échappe.', 'Oh, ça, je le sais !'], greedy: ['Celle-là ne vaut plus rien, {c} : je la connais.', 'Je le savais déjà.'], loyal: ['Oui, je le savais. Merci de me prévenir.', 'On me l\'a dit. Mais tu fais bien d\'en parler.'],
  child: ['Je le sais déjà !', 'Pff, tout le monde le sait !'] };
// C'est du neuf : [légère, grave].
const FRESH = { stoic: ['Je ne savais pas.', 'Mauvaise nouvelle.'], hot: ['Première nouvelle !', 'Bon sang ! Et personne ne m\'a rien dit !'], wary: ['Tiens donc. Je ne savais pas.', 'Hm… Voilà qui ne me plaît pas.'], bold: ['Ah ! On ne m\'avait rien dit.', 'Par tous les diables !'],
  gentle: ['Oh ? Je ne savais pas.', 'Oh non… C\'est affreux.'], proud: ['Voilà qui est nouveau.', 'Et c\'est maintenant qu\'on me le dit !'], sly: ['Tiens, tiens… Ça, je l\'ignorais.', 'Voilà qui va faire parler.'], dreamy: ['Oh… Première nouvelle.', 'Oh… Je n\'en savais rien.'],
  thrifty: ['Ah ? C\'est bon à savoir.', 'Misère. Il ne manquait plus que ça.'], hardy: ['Tiens ! Je ne savais pas.', 'Eh bien, en voilà une sale affaire.'], jovial: ['Ça alors ! Première nouvelle !', 'Bonne mère… Tu me coupes les jambes.'], grim: ['Ah. Je ne savais pas.', 'Ça devait arriver.'],
  pious: ['Je l\'ignorais.', 'Que les dieux nous gardent.'], curious: ['Oh ! Personne ne m\'en avait parlé !', 'Par tous les dieux… Je n\'en savais rien !'], greedy: ['Ça, c\'est du neuf !', 'Miséricorde !'], loyal: ['Je ne savais pas.', 'C\'est grave, ça.'], child: ['Oh ! Je savais pas !', 'J\'ai peur, maintenant.'] };
const DOUBT = new Set(['wary', 'sly', 'grim', 'proud', 'thrifty']), CHATTY = new Set(['jovial', 'curious', 'dreamy', 'greedy', 'gentle']);
const BAD = /^(crisis|death|missing|rob|body|ghost|fray|ban)$/, ROAD = /^(bandits|theft)$/;
// Ce que chacun en pense, par sorte de nouvelle : { métier ou rôle : phrase, '' : [phrases de tout le monde] }.
const TAKE = {
  beast: { hunter: 'Ces bêtes-là, ça se traque. J\'irai relever les traces.', guard: 'Il faudrait une battue.', farmer: 'Je rentrerai les bêtes plus tôt, ce soir.', '': ['Les bois ne sont plus sûrs.', 'Je ne m\'éloignerai pas des maisons.'] },
  crime: { guard: 'Qu\'ils viennent jusqu\'ici : on les attend.', merchant: 'Et moi qui dois prendre la route…', beggar: 'Moi, au moins, on ne me volera rien.', '': ['On n\'est plus en sûreté sur les chemins.', 'Je barrerai ma porte, cette nuit.'] },
  pest: { farmer: 'Pourvu qu\'il reste du grain au bout.', merchant: 'Le prix du grain va grimper.', '': ['Ça mange tout, ces bêtes-là.', 'Pourvu que ça ne vienne pas jusqu\'à nous.'] },
  blood: { guard: 'Celui-là, je lui souhaite de ne pas tomber sur moi.', '': ['Quelle horreur.', 'Je barrerai ma porte, cette nuit.'] },
  cheat: { guard: 'On fouillera les charrettes.', merchant: 'Et ce sont les marchands honnêtes qu\'on va fouiller.', '': ['Il y en a toujours pour s\'enrichir en douce.'] },
  ghost: { guard: 'Et c\'est moi qui suis de ronde, la nuit…', priest: 'Il faut donner le repos à ce mort. Je prierai pour lui.', child: 'Je veux plus aller dehors la nuit !', '': ['Moi, la nuit, je ne sors plus.', 'Ça me glace le sang.'] },
  gone: { guard: 'J\'ouvrirai l\'œil pendant ma ronde.', '': ['Pourvu qu\'il ne lui soit rien arrivé.', 'Je ne traînerai plus dehors, la nuit.'] },
  body: { guard: 'Celui qui a fait ça, je finirai par lui mettre la main dessus.', '': ['Et celui qui a fait ça court toujours.'] },
  sick: { priest: 'Je vais préparer des remèdes, au cas où.', herbalist: 'Il va falloir cueillir des simples, et vite.', '': ['Pourvu que ça ne vienne pas jusqu\'à nous.'] },
  sky: { farmer: 'Contre le ciel, on ne peut rien. C\'est le grain qui paie.', '': ['On aura du mal à passer l\'hiver, à ce compte-là.', 'Le ciel ne nous fait pas de cadeau.'] },
  anger: { guard: 'Tant que ça ne gagne pas ici…', merchant: 'Quand les gens se fâchent, plus personne n\'achète.', '': ['Quand les gens ont faim, ça finit toujours comme ça.', 'Je ne m\'en mêle pas.'] },
  mishap: { '': ['Un malheur est si vite arrivé.', 'Pauvres gens.'] },
  gossip: { '': ['Les gens ne savent plus vivre ensemble.', 'Il y en a qui s\'ennuient, voilà tout.'] },
  gods: { priest: 'Je ferai une prière de plus ce soir.', '': ['Je laisse ces choses-là aux prêtres.'] },
  leave: { '': ['Quand les gens s\'en vont, c\'est que la terre ne les nourrit plus.'] },
  mine: { miner: 'Une veine neuve ! J\'irais bien voir ça de près.', beggar: 'On y embauche ? J\'irais bien voir.', smith: 'Du minerai neuf ! La forge en a besoin.', '': ['Descendre sous terre ? Très peu pour moi.', 'Ça fera du travail pour les bras solides.'] },
  king: { guard: 'Le roi décide, et moi je monte la garde.', '': ['Le roi décide, et nous, on fait avec.'] },
  throne: { guard: 'Et la solde, qui va la payer ?', '': ['Un roi s\'en va, un autre vient. Et nous, on reste.'] },
  town: { merchant: 'Pour les affaires, ça change tout.', '': ['Les histoires entre bourgs nous retombent toujours dessus.'] },
  peace: { merchant: 'Tant mieux : les charrettes passeront.', '': ['Tant mieux. On a mieux à faire que se battre.'] },
  hero: { '': ['Il en faudrait d\'autres comme ça.', 'J\'aurais voulu voir ça.'] },
  dark: { guard: 'Qu\'on me montre son visage, et je m\'en charge.', '': ['Des gens comme ça, je préfère ne pas les croiser.'] },
  relief: { hunter: 'Dommage. J\'aurais voulu la voir de mes yeux.', '': ['On dormira mieux.'] },
  beastly: { hunter: 'Une bête pareille, j\'en rêve depuis des années.', child: 'C\'est gros comment ?', '': ['Une bête pareille, je ne veux pas la croiser.'] },
  land: { '': ['On verra bien ce que ça donne.'] } };
const CRISIS = { sick: 'plague fever poisoned_well', beast: 'wolves', pest: 'rats locusts', blood: 'murder kidnap arson', cheat: 'smuggling counterfeit', sky: 'drought flood hailstorm frost storm blight famine', mishap: 'fire collapse cave_in gas_blast stampede', anger: 'riot tax_revolt strike mutiny debt desertion',
  gossip: 'feud duel brawl scandal wedding_feud', gone: 'lost_child', gods: 'heresy witch_hunt pilgrims ash_king_tithe', ghost: 'ghost_rumor', leave: 'exode ville_fantôme' };
const REALM = { throne: /^(vacant|usurped|crowned|heir_crowned)$/, anger: /^(mutiny|guild|strike|defy|pretender)$/, crime: /^(treasury_robbed|tribute)$/, king: /^(tax_|aim_(grow|closed|purge|battue)|levy|works|relief|refused|aid$|grow|cull|king_road|gates|charter|crushed|conceded)/ };
const BY = ['crime', 'crime', 'beast', 'beast', 'ghost'], LAND = ['beast', 'crime', 'leave', 'peace']; // zone_tale : qui frappe ; état du pays (ZSTATE)
const zoneSort = ([k, , to, q, who, u]) => (k === 0 ? LAND[to] : k === 1 ? (q === 'pack' ? 'beast' : 'crime') : k === 4 ? BY[u] : k === 5 && q ? BY[who] : k === 6 && q ? 'sick' : k === 8 ? 'crime' : k === 10 ? 'sky' : '') || 'land';
const sortOf = (t) => { switch (t.k) {
  case 'crisis': return Object.keys(CRISIS).find((k) => CRISIS[k].split(' ').includes(t.a[0])) || (ROAD.test(t.a[0]) ? 'crime' : '');
  case 'death': return ['beast', 'crime', 'ghost', 'crime'][t.a[1]] || ''; case 'rob': return 'crime'; case 'missing': return 'gone'; case 'realm': return Object.keys(REALM).find((k) => REALM[k].test(t.a[1])) || '';
  case 'renown': if (t.a[1] >= 20) return 'dark'; case 'feat': case 'sfight': case 'prodigy': return 'hero'; case 'lgd': return t.a[1] === 3 || t.a[1] === 5 ? 'relief' : 'beastly'; case 'ban': case 'fray': return 'town'; case 'pact': return 'peace'; case 'zone': return zoneSort(t.a); case 'zfact': return 'land'; default: return TAKE[t.k] ? t.k : ''; } };

// Ce que i pense de la nouvelle t, en une phrase ('' s'il n'en pense rien de particulier).
export function takeOn(s, i, t, h = hOf(s, i, t)) {
  const k = sortOf(t), T = TAKE[k]; if (!T) return ''; if (/^(sick|anger|pest)$/.test(k) && t.at >= 0 && t.at === placeOf(s, i)) return 'On s\'en serait bien passé.'; const r = roleOf(s, i), tj = tradeOf(s, i), tr = MJ[tj] ? 'miner' : tj; if (k === 'crime' && r === 'guard' && t.at >= 0 && t.at === placeOf(s, i)) return 'On double les rondes. Ils ne s\'en tireront pas.'; const l = (tr && T[tr]) || T[r] || (r === 'child' ? '' : pick(T[''], h >>> 5));
  return l || '';
}
const kinTo = (s, i, j) => { const e = s.ext[i] || {}; return e.spouse === j || (e.children || []).includes(j) || (e.parents || []).includes(j); };

// Ce que i sait déjà de la nouvelle t que le héros lui apporte : { k, d (jour), how }.
//   him : elle parle de lui · kin : des siens · seen : c'est arrivé ici · known : on l'a apportée ici · hero : le héros l'a déjà racontée au
//   bourg · late : le bourg la sait, pas lui · road : il l'a apprise en route, le bourg l'ignore · new : personne ne la sait ici
export function stanceOf(s, i, t) {
  const p = placeOf(s, i), K = knownAt(s, t, p), v = t.a ? t.a[0] : -1, own = /^(rob|missing|death)$/.test(t.k), L = carried(s, i), has = L.includes(t.i);
  if (own && v === i) return { k: 'him' }; if (own && kinTo(s, i, v)) return { k: 'kin' };
  if (!K) return { k: has ? 'road' : 'new' };
  if (L.length && !has && K.d === s.day) return { k: 'late', ...K }; // arrivée tout à l'heure, elle n'est pas venue jusqu'à lui
  return { k: K.how === 'hero' ? 'hero' : K.how === 'seen' && t.at === p ? 'seen' : 'known', ...K };
}
// D'où il le tient, dit à qui vient le lui apprendre.
const WAY = { carter: ['Un roulier nous l\'a raconté {q}.', 'C\'est un roulier qui en a parlé, {q}.', 'Ça nous est venu par un roulier, {q}.'], rider: ['Un cavalier nous l\'a apporté {q}.', 'Un cavalier l\'a dit en passant, {q}.'],
  letter: ['C\'était dans une lettre, arrivée {q}.', 'On l\'a lu dans une lettre, {q}.'], walker: ['Un voyageur nous l\'a dit {q}.', 'Quelqu\'un de passage en a parlé, {q}.'], gazette: ['C\'est dans la Gazette.', 'La Gazette en parle.'], book: ['C\'est écrit dans la chronique.'],
  hero: ['C\'est toi qui l\'as raconté ici {q}, et on me l\'a répété.'], seen: ['Ceux qui l\'ont vu nous l\'ont raconté.'] };
const whence = (s, t, S, h = 0) => (S.k !== 'seen' ? pick(WAY[S.how === 'hero' && ((s.settings || {}).line || []).some((r) => r.d >= S.d) ? 'walker' : S.how] || WAY.walker, h >>> 13).replace('{q}', ago(s, S.d)) : s.day - t.d > 1 ? `C'est arrivé ici, ${ago(s, t.d)}. On en parle encore.` : pick(['C\'est arrivé ici, on ne parle que de ça.', 'Ça s\'est passé ici même : tout le bourg est au courant.'], h >>> 13));
// La phrase de qui savait déjà (S : stanceOf).
export function knewLine(s, i, t, S = stanceOf(s, i, t), to = s.playerIdx) {
  const h = hOf(s, i, t), f = personOf(s, i).sex, tone = toneOf(s, i), v = t.a ? t.a[0] : -1, fv = v >= 0 && v < s.npcCount && t.k !== 'crisis' ? personOf(s, v).sex : 0;
  if (S.k === 'him') return t.k === 'missing' ? `Moi ? Mais je suis là, tu vois bien. Dis-leur que je suis ${g(f, 'rentré', 'rentrée')}.` : `À qui le dis-tu ! C'est moi qu'on a ${g(f, 'détroussé', 'détroussée')}.`;
  if (S.k === 'kin') { const w = kinWord(s, i, v); return t.k === 'death' ? `Je le sais. C'était ${w}. ${pick([`Merci d'être ${g(personOf(s, to).sex, 'venu', 'venue')} me le dire en face.`, 'Laisse-moi, maintenant.', 'Je n\'ai pas le cœur à en parler.'], h)}`
    : t.k === 'missing' ? `Je le sais, c'est ${w}. Si tu ${g(fv, 'le', 'la')} croises, dis-lui de rentrer.` : `Je le sais bien, c'est ${w}. On en tremble encore, à la maison.`; }
  const say = pick(KNEW[tone] || KNEW.stoic, h).replace('{c}', callOf(s, i, to)), tk = (h >>> 9) & 1 ? takeOn(s, i, t, h) : '';
  if (S.k === 'road') return `Ça, on m'en a déjà touché un mot, en route. Mais ici, tu es ${g(personOf(s, to).sex, 'le premier', 'la première')} à en parler.`;
  if (S.k === 'hero') return whence(s, t, S);
  return `${say} ${whence(s, t, S, h)}${tk ? ' ' + tk : ''}`;
}

// --- le héros raconte ---
const heardOf = (s, i) => { const T = transientOf(s), M = T.nvt || (T.nvt = new Map()); return M.get(i) || M.set(i, new Set()).get(i); };
export const toldTo = (s, i, id) => heardOf(s, i).has(id);
toldTo.mark = (s, i, id) => { heardOf(s, i).add(id); }; // le héros vient de le lui dire (ses hauts faits : interact_news.js)
const close = (s, i, t, h) => { const r = roleOf(s, i); return r === 'guard' && /^(crime|blood)$/.test(sortOf(t)) ? 'Je préviens le poste.' : r === 'child' ? 'Je vais le dire à tout le monde !' : pick(['Merci de me l\'avoir dit.', 'J\'en parlerai autour de moi.', 'Ce soir, tout le monde le saura.'], h >>> 11); };
function spread(s, i, t, p) { // il l'apprend, le bourg aussi : la nouvelle vient du héros
  give(s, i, t.i); if (!learn(s, t, p, 'hero')) return false;
  s.events.push({ t: 'told', id: t.i, by: s.playerIdx, to: i, place: p, tick: s.tick }); return true;
}
function back(s, i, t) { // le bavard, ou qui t'aime bien, rend une nouvelle pour une nouvelle (une par jour)
  const H = heardOf(s, i), n = getNpc(s, i, N); if (H.back === s.day || !(CHATTY.has(toneOf(s, i)) || opinionOf(s, i) >= 20)) return '';
  const f = heardHere(s, n.gridX, n.gridY, 1, 6).find((x) => { const u = tidById(s, +x.id.slice(2)); return u.i !== t.i && !/^(deed|feat|named|seen)$/.test(u.k) && !heroKnows(s, u.i); }); if (!f || !hearTiding(s, f.id, i)) return '';
  H.back = s.day; const u = tidById(s, +f.id.slice(2)); return ` Tiens, à mon tour : ${factLine(s, u, placeOf(s, i))}`;
}
// Le héros dit la nouvelle t à i. -> { text, k (stanceOf), src (1 : il demande d'où tu le tiens) }
export function tellNews(s, i, t) {
  const S = stanceOf(s, i, t), p = placeOf(s, i), h = hOf(s, i, t), tone = toneOf(s, i), grave = t.lv >= 2 && BAD.test(t.k);
  if (S.k !== 'new' && S.k !== 'late') { heardOf(s, i).add(t.i); if (S.k !== 'hero') spread(s, i, t, p); return { k: S.k, text: knewLine(s, i, t, S) }; } // en route il l'avait apprise, sans rien dire encore : désormais ça se sait
  if (S.k === 'new' && DOUBT.has(tone) && opinionOf(s, i) < 30 && h % 5 < 3) { transientOf(s).nvq = { i, id: t.i }; return { k: 'new', src: 1, text: `${grave ? FRESH[tone][1] : 'Hm.'} ${pick(['Qui te l\'a dit ?', 'D\'où tu tiens ça ?', 'Et tu le tiens de qui ?'], h >>> 4)}` }; }
  heardOf(s, i).add(t.i); spread(s, i, t, p); addOpinion(s, i, t.lv >= 2 ? 2 : 1);
  return { k: S.k, text: [(FRESH[tone] || FRESH.stoic)[grave ? 1 : 0], takeOn(s, i, t, h), S.k === 'late' ? 'Merci de me l\'avoir dit.' : close(s, i, t, h)].filter(Boolean).join(' ') + back(s, i, t) };
}
// « D'où tu tiens ça ? » : la vérité (d'où le héros le tient vraiment), « j'y étais » (un mensonge, s'il n'y était pas), ou rien.
const pend = (s, i) => { const q = transientOf(s).nvq; return q && q.i === i ? tidById(s, q.id) : null; };
const mySrc = (s, t) => heroNews(s).find((x) => x.t.i === t.i) || { how: 'walker', at: -1 };
export function srcChoices(s, i) {
  const t = pend(s, i); if (!t) return []; const q = mySrc(s, t), w = q.at < 0 ? '' : q.at === placeOf(s, i) ? 'ici même' : inPl(q.at);
  const out = [{ k: 'tell:src:true', label: q.how === 'seen' ? 'J\'y étais. Je l\'ai vu.' : q.how === 'gazette' ? 'C\'est écrit dans la Gazette.' : q.how === 'letter' ? `C'était affiché ${w || 'au panneau'}.` : w ? `On me l'a dit ${w}.` : 'Des gens, sur la route.' }];
  if (q.how !== 'seen') out.push({ k: 'tell:src:eyes', label: 'J\'y étais. Je l\'ai vu.' });
  return out.concat({ k: 'tell:src:shrug', label: 'Crois-moi ou pas, ça m\'est égal.' });
}
export function srcChoose(s, i, a) {
  const t = pend(s, i); if (!t) return { text: 'De quoi tu parles ?' }; transientOf(s).nvq = null; heardOf(s, i).add(t.i);
  const q = mySrc(s, t), h = hOf(s, i, t) >>> 7, tone = toneOf(s, i), p = placeOf(s, i), tk = takeOn(s, i, t, h), end = (tk ? ' ' + tk : '') + (a === 'shrug' ? '' : ' ' + close(s, i, t, h));
  if (a === 'eyes' && q.how !== 'seen' && h % 100 < 35 + (/^(sly|wary)$/.test(tone) ? 25 : 0) - 8 * rankOf(s, s.playerIdx, 'haggle')) { addOpinion(s, i, -4); return { text: 'Tu y étais ? Alors dis-moi quel temps il faisait… Tu vois. Tu inventes.' }; } // le flair du rusé, contre la langue du héros
  if (a === 'shrug' && opinionOf(s, i) < 10 && h & 1) { addOpinion(s, i, -1); return { text: 'Alors garde tes histoires pour toi.' }; } // ni cru, ni répété
  spread(s, i, t, p); if (a !== 'shrug') addOpinion(s, i, 1);
  return { text: (a === 'shrug' ? 'Bon. J\'en aurai le cœur net bien assez tôt.' : a === 'eyes' || q.how === 'seen' ? 'De tes yeux ? Alors je te crois.' : q.how === 'gazette' ? 'Si c\'est écrit, c\'est autre chose.' : q.how === 'letter' ? 'Affiché ? Alors c\'est sérieux.' : q.at === p ? 'Ici ? Et personne ne m\'en a rien dit !' : q.at >= 0 ? 'Bon. Les gens de là-bas doivent savoir.' : 'Les gens de la route, ça parle beaucoup. Mais bon.') + end };
}
// Les hauts faits du héros qu'on sait déjà ici : « On le savait », ou « C'était donc toi ! » quand on parlait d'un étranger.
export function knewDeed(s, i, t) {
  const p = placeOf(s, i), S = stanceOf(s, i, t), me = personOf(s, s.playerIdx).first, fact = factLine(s, t, p), e = s.ext[i] || (s.ext[i] = {}), owed = ((e.affection || {})[s.playerIdx] | 0) > 0; heardOf(s, i).add(t.i);
  if (owed && t.k === 'deed') return 'Tu n\'as pas à me le raconter. Je sais ce que je te dois.';
  if (heroAs(s, p, t) !== me && S.how !== 'hero' && !e.kd) { e.kd = 1; addOpinion(s, i, 3); return `C'était donc toi ! Ici, on raconte : « ${fact} » Personne ne savait qui.`; }
  return `On le savait déjà. ${whence(s, t, S)}${s.day - t.d > 2 ? ' Et on ne l\'a pas oublié.' : ''}`;
}

// --- entre habitants ---
const said = (s) => { const T = transientOf(s); if (T.nvk && T.nvk.size > 6000) T.nvk = null; return T.nvk || (T.nvk = new Set()); }; // « être|nouvelle » : ce qu'il a déjà dit ou commenté
// a apprend à b ce que b savait : une causerie sur trois de ceux qui n'ont rien de neuf à se dire (cross.more).
export function crossKnown(s, a, b, h) {
  if (!s.w || !s.w.nv || [a, b].some((i) => s.ext[i] && s.ext[i].follow) || (h >>> 3) % 3 || (a < b) !== !!((h >>> 12) & 1)) return null; const has = new Set(carried(s, b));
  const L = carried(s, a).filter((id) => has.has(id)).map((id) => tidById(s, id)).filter((t) => t && t.lv >= 1 && !said(s).has(b + '|' + t.i) && !/^(realm|named|seen)$/.test(t.k) && s.day - t.d <= 3 && !/^(him|kin)$/.test(stanceOf(s, b, t).k)); if (!L.length) return null;
  const t = L[(h >>> 6) % L.length], S = stanceOf(s, b, t), line = factLine(s, t, placeOf(s, b)); if (!line || S.k === 'new') return null;
  const say = pick(KNEW[toneOf(s, b)] || KNEW.stoic, h >>> 4).replace('{c}', callOf(s, b, a)), src = S.k === 'hero' ? `${g(personOf(s, s.playerIdx).sex, 'L\'étranger', 'L\'étrangère')} l'a raconté ${ago(s, S.d)}.` : S.k === 'seen' ? 'Tout le bourg est au courant.' : S.k === 'road' || S.k === 'late' ? '' : whence(s, t, S, h);
  said(s).add(b + '|' + t.i); return { k: 'known', id: 'n:' + t.i, lvl: t.lv, line: `Tu connais la nouvelle ? ${line}`, reply: `${say}${src ? ' ' + src : ''}` };
}
export function installKnown() { cross.gave = (s, a, b, id) => { said(s).add(a + '|' + id); }; if (!cross.more.includes(crossKnown)) cross.more.unshift(crossKnown); }
knewLine.whence = whence; // « Un roulier nous l'a raconté hier » (talk_thread.js : « Qui te l'a dit ? »)
tellNews.pending = pend; // la nouvelle dont il vient de douter
