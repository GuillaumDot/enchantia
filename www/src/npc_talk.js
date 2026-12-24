// www/src/npc_talk.js — Ce qu'un PNJ dit de lui et de ce qu'il voit (pur, 0 DOM/Three/aléa). Plus de réplique tirée d'une liste sans
// cause : chaque phrase se compose à partir de l'état (son histoire déduite, son foyer vivant ou endeuillé, son but du moment, le corps
// du héros tel qu'il se voit). « Qui es-tu ? » = talkWho, « Qu'est-ce qui t'amène ? » = talkWhy, « Parle-moi du pays » = talkPast,
// l'accueil = talkGreet, ce qui saute aux yeux sur le héros = talkNotice. Les nouvelles et les bavardages : npc_news.js.
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { npcRole } from './npc_look.js';
import { illOf, bodyState } from './body.js';
import { wielded, weaponName } from './weapon_life.js';
import { duesOf } from './justice.js';
import { LIMB_FR } from './combat_body.js';
import { personOf } from './npc_names.js';
import { storyOf, chronicle, deP, aP } from './npc_story.js';
import { goalOf } from './npc_goals.js';
import { ask } from './talk_links.js';
import { traitsOf } from './hero_traits.js';
import { jobSay, agree, sleepGreet } from './talk_sense.js';
import { hello } from './voice.js';

const FL = MATH_CAPS.FLAGS, N = {}, M = {}, P = {};
const g = (f, m, w) => (f ? w : m); // accord : homme, femme
const BEFORE_FR = { serf: 'J\'ai fui la glèbe d\'un seigneur', shepherd: 'J\'ai gardé les moutons sur la lande', fisher: 'J\'ai grandi sur la barque d\'un pêcheur',
  lumber: 'J\'ai manié la cognée en forêt', miner: 'J\'ai creusé au fond de la mine', smith: 'J\'ai été apprenti{e} à la forge', novice: 'J\'ai porté la robe de novice',
  peddler: 'J\'ai colporté du fil et des aiguilles de foire en foire', deserter: 'J\'ai porté la lance d\'un seigneur', poacher: 'J\'ai braconné le gibier du seigneur',
  sailor: 'J\'ai navigué, jusqu\'à ce que la mer me recrache ici', jester: 'J\'ai fait rire les foires', orphan: 'J\'ai grandi seul{e}, dans les ruelles',
  herbalist: 'Ma mère cueillait les simples', bastard: 'Je porte le sang d\'un seigneur qui ne m\'a jamais reconnu{e}', pilgrim: 'J\'ai marché de sanctuaire en sanctuaire' };
const CAME_FR = { master: ' pour apprendre la forge', ore: ' : il y avait du fer et de l\'ouvrage', land: ' : il y avait une terre à reprendre', wed: ' pour me marier',
  trade: ' : les affaires sont meilleures par ici', enlist: ' quand le bailli recrutait', game: ' : le gibier est plus gras par ici', sent: ' : c\'est le temple qui m\'a envoyé{e}',
  ruins: ' pour les ruines du coin', ruined: ' quand je n\'avais plus rien', road: ', et je ne suis jamais reparti{e}', outlaw: ' : là-bas, on m\'aurait pendu{e}' };
const TRADE_FR = { smith: 'je bats le fer', farmer: 'je travaille la terre', merchant: 'je fais commerce', guard: 'je porte la lance du bourg', hunter: 'je chasse',
  scout: 'je piste et je guide', priest: 'je sers le temple', scholar: 'j\'étudie', beggar: 'je tends la main', wanderer: 'je gagne mon pain', bandit: 'je vis de la route' };
const CURE = { priest: ' Viens au temple, je recouds.', merchant: ' J\'ai des bandages, si tu paies.', farmer: ' Ma femme sait poser un cataplasme.', smith: '' };
const BLOOD = { guard: ['Ce sang, c\'est le tien ? Qui t\'a fait ça ?', 'Halte. Tu saignes comme un goret : d\'où tu sors ?'], child: ['T\'as du sang partout !', 'Maman ! Il y a quelqu\'un qui saigne !'],
  '': ['Tu saignes, {a}. Serre ça avant de tomber.', 'Tu laisses du sang derrière toi, {a}.'] };
const WEAK = { guard: ['Tu tiens à peine debout. Pas d\'histoires ici.', 'On t\'a bien arrangé, toi.'], child: ['T\'as mal ?', 'Pourquoi tu marches comme ça ?'],
  merchant: ['Tu as une mine de déterré.', 'On dirait que la route ne t\'a pas fait de cadeau.'], '': ['Tu tiens à peine debout.', 'Assieds-toi avant de tomber.'] };

function markLine(m, f, short) { // un souvenir du passé commun, dit à la 1re personne ; short : l'événement vient d'être nommé
  if (short) return { fought: 'J\'y étais, lance au poing. Je n\'en parle pas.', deserted: 'J\'y ai jeté ma lance. Ne le répète pas.', lost: 'J\'y ai perdu des miens.', rebuilt: 'Après, on a tout rebâti.',
    ruined: 'J\'y ai tout perdu.', starved: 'On a mangé l\'écorce des arbres.', cold: 'Je n\'ai jamais eu aussi froid.', nursed: 'J\'ai veillé les malades.',
    saw: `J'étais ${g(f, 'gamin', 'gamine')}. Depuis, personne n'y dort.`, near: 'J\'y étais. Depuis, personne n\'y dort.' }[m.how] || '';
  const ago = `il y a ${yrs(m.ago)}`;
  return { fought: `J'ai fait ${m.fr}, ${ago}. Je n'en parle pas.`, deserted: `Pendant ${m.fr}, j'ai jeté ma lance. Ne le répète pas.`, lost: `${cap(m.fr)} m'a pris des miens.`,
    rebuilt: `On a tout rebâti après ${m.fr}.`, ruined: `${cap(m.fr)} m'a tout pris.`, starved: `Pendant ${m.fr}, on a mangé l'écorce des arbres.`,
    cold: `Je n'ai jamais eu aussi froid que pendant ${m.fr}.`, nursed: `J'ai veillé les malades pendant ${m.fr}.`, saw: `J'étais ${g(f, 'gamin', 'gamine')} lors de ${m.fr}. Depuis, personne n'y dort.`,
    near: `J'ai vu ${m.fr} de mes yeux. Depuis, personne n'y dort.` }[m.how] || '';
}
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
export const yrs = (n) => (n > 1 ? `${n} ans` : 'un an');
export const selfName = (p) => p.full.replace(/^(Messire|Dame|Maître|Roi|Reine mère|Reine|Prince|Princesse) /, ''); // on ne se donne pas soi-même du « Messire »
const alive = (s, i) => i != null && i >= 0 && i < s.npcCount && !!(getNpc(s, i, M).bitFlags & FL.ALIVE);

// Le foyer tel qu'il est aujourd'hui : conjoint vivant ou perdu, enfants, parents.
export function kinNow(s, i) {
  const e = s.ext[i] || {}, f = personOf(s, i).sex, out = [];
  if (e.parents) { const [a, b] = e.parents, la = alive(s, a), lb = alive(s, b); out.push(la && lb ? `Mes parents, c'est ${personOf(s, a).first} et ${personOf(s, b).first}.` : la || lb ? `Je n'ai plus que ${g(personOf(s, la ? a : b).sex, 'mon père', 'ma mère')}, ${personOf(s, la ? a : b).first}.` : `Je n'ai plus personne.`); return out.join(' '); }
  if (e.spouse != null) { const sp = personOf(s, e.spouse); out.push(alive(s, e.spouse) ? `${sp.sex ? 'Ma femme' : 'Mon mari'}, ${sp.first}, vit avec moi.` : `Je suis ${g(f, 'veuf', 'veuve')} : ${sp.first} repose au cimetière.`); }
  const kids = e.children || [], up = kids.filter((j) => alive(s, j)), gone = kids.length - up.length;
  if (up.length) out.push(up.length > 1 ? `Nous avons ${up.length} enfants.` : `Nous avons ${personOf(s, up[0]).sex ? 'une fille' : 'un fils'}, ${personOf(s, up[0]).first}.`);
  if (gone) out.push(gone > 1 ? `On en a enterré ${gone}.` : 'On en a enterré un.');
  return out.join(' ');
}

// Venu d'ailleurs : qui est venu se marier le dit selon son foyer d'aujourd'hui, sans date (les enfants ont leur âge).
function cameSay(s, i, st, f) {
  const j = (s.ext[i] || {}).spouse, ve = `Je suis ${g(f, 'venu', 'venue')} ${deP(st.born)}`, ago = ` il y a ${yrs(st.came)}`;
  if (st.why !== 'wed') return `${ve}${ago}${agree(CAME_FR[st.why] || '', f)}.`;
  return j == null ? `${ve}${ago} pour me marier. Ça ne s'est pas fait.` : (storyOf(s, j) || {}).came ? `${ve} : j'ai suivi ${g(personOf(s, j).sex, 'mon mari', 'ma femme')}.` : `${ve} pour me marier.`;
}

// « Qui es-tu ? » : nom, d'où l'on vient, ce qu'on faisait avant, depuis quand on fait son métier et chez qui on l'a appris, le foyer, un souvenir.
export function talkWho(s, i) { return talkWho.parts(s, i).map((p) => p[1]).join(' '); }
// Les morceaux de la réponse, chacun avec son sujet ([[sujet, texte]]) : la réserve de l'habitant (reserve_talk.js) en tait, en élude ou en travestit.
talkWho.parts = (s, i) => {
  const st = storyOf(s, i); if (!st) return [];
  const p = personOf(s, i), f = p.sex, out = [['name', `On m'appelle ${p.full}.`]];
  if (st.role === 'child') { out.push(['kin', kinNow(s, i) || 'Je vis ici.']); return out; }
  out.push(['home', st.came ? cameSay(s, i, st, f) : st.home >= 0 ? `Je suis ${g(f, 'né', 'née')} ici, ${aP(st.home)}.` : 'Je n\'ai pas de bourg à moi.']);
  if (st.before && BEFORE_FR[st.before] && st.before !== (st.role === 'smith' ? 'smith' : '')) out.push(['before', agree(BEFORE_FR[st.before], f) + '.']);
  const tr = jobSay(s, i) || TRADE_FR[st.role] || (st.fam === 'outlaw' ? TRADE_FR.bandit : TRADE_FR[st.fam]) || TRADE_FR.wanderer;
  out.push(['trade', `Voilà ${yrs(st.years)} que ${tr}${st.mentor ? `, depuis qu${/^[AEIOUÉ]/.test(st.mentor.name) ? '\'' : 'e '}${st.mentor.name}, ${deP(st.mentor.of)}, m'a ${g(f, 'pris', 'prise')} sous son aile${st.mentor.dead ? ' (que la terre lui soit légère)' : ''}` : ''}.`]);
  const w = ask('writingsBy', s, i), wt = w && w[0] && (w[0].title || (typeof w[0] === 'string' && w[0])); if (wt) out.push(['trade', `« ${wt} », c'est de ma main.`]); // fil livres et écrits
  const k = kinNow(s, i); if (k) out.push(['kin', k]);
  else if (st.marks.length) out.push(['past', markLine(st.marks[hash2D(i, s.day, s.seed | 0) % st.marks.length], f)]); // seul au monde : c'est le passé qui parle
  return out;
};

// Dans une vraie causerie, on ne récite pas sa vie : on dit son nom et son métier, le reste vient si l'autre s'y intéresse (talk_thread.js).
// known : le héros sait déjà son nom (« Parle-moi de toi »).
talkWho.brief = (s, i, known = false) => {
  const st = storyOf(s, i); if (!st) return []; const p = personOf(s, i), h = hash2D(i, 53, s.seed | 0) >>> 0, D = talkWho.detail(s, i), out = [];
  if (!known) out.push(['name', [`On m'appelle ${p.full}.`, `Je m'appelle ${selfName(p)}.`, `Moi, c'est ${selfName(p)}.`][h % 3]]);
  if (st.role === 'child') return out.concat([['', `J'ai ${yrs(st.age)}.`]]);
  const tr = jobSay(s, i) || TRADE_FR[st.role] || (st.fam === 'outlaw' ? TRADE_FR.bandit : TRADE_FR[st.fam]) || TRADE_FR.wanderer;
  out.push(['trade', `${cap(tr)} depuis ${yrs(st.years)}.`]); if (known && D.home) out.push(['home', D.home.replace(/^(Oui, |Non\. )/, '').replace(/^je/, 'Je')]);
  return out;
};
// Ce qu'il répond quand on s'intéresse à lui : { home, before, mentor, kin, past }, absent s'il n'y a rien à en dire.
talkWho.detail = (s, i) => {
  const st = storyOf(s, i), D = {}; if (!st) return D; const f = personOf(s, i).sex, e = s.ext[i] || {}; D.kin = kinNow(s, i) || 'Je n\'ai personne. On ne m\'attend nulle part.';
  if (st.role === 'child') { if (!e.parents) delete D.kin; return D; }
  D.home = st.came ? 'Non. ' + cameSay(s, i, st, f) : st.home >= 0 ? `Oui, je suis ${g(f, 'né', 'née')} ici, ${aP(st.home)}.` : 'Je n\'ai pas de bourg à moi.';
  if (st.before && BEFORE_FR[st.before] && st.before !== (st.role === 'smith' ? 'smith' : '')) D.before = agree(BEFORE_FR[st.before], f) + '.';
  if (st.mentor) D.mentor = `C'est ${st.mentor.name}, ${st.mentor.of === st.home ? 'd\'ici' : deP(st.mentor.of)}, qui m'a ${g(f, 'pris', 'prise')} sous son aile. ${st.mentor.dead ? 'Que la terre lui soit légère.' : 'Je lui dois beaucoup.'}`;
  if (st.marks.length) D.past = markLine(st.marks[hash2D(i, s.day, s.seed | 0) % st.marks.length], f);
  return D;
};
talkWho.before = (k, f) => (BEFORE_FR[k] ? agree(BEFORE_FR[k], f) + '.' : ''); // la même phrase, pour le héros à qui on retourne la question (talk_reply.js)
talkWho.works = (s, i) => { const w = ask('writingsBy', s, i), t = w && w[0] && (w[0].title || (typeof w[0] === 'string' && w[0])); return t ? ` « ${t} », c'est de ma main.` : ''; }; // fil livres et écrits

// « Qu'est-ce qui t'amène ? » : le but du moment, et ce qu'on espère de la vie quand rien ne presse.
export function talkWhy(s, i) { return talkWhy.parts(s, i).map((p) => p[1]).join(' '); }
talkWhy.parts = (s, i) => {
  const go = goalOf(s, i), st = storyOf(s, i); if (!go || !st) return [];
  const calm = /^(post|guard|live|sell|pray|site|winter|harvest|loot|best|study)$/.test(go.k);
  return calm ? [['goal', go.line], ['kin', `Un jour, j'aimerais ${st.amb.text}.`]] : [['goal', go.line]];
};

talkWhy.brief = (s, i) => talkWhy.parts(s, i).slice(0, 1); // le rêve se demande (talk_thread.js)

// « Parle-moi du pays » : ce que l'île a vécu, dit par quelqu'un qui l'a vécu (les jeunes répètent ce qu'on leur a raconté).
export function talkPast(s, i) { return talkPast.parts(s, i).map((p) => p[1]).join(' ') || 'Je ne sais pas grand-chose du pays. Demande aux anciens.'; }
talkPast.parts = (s, i) => { // ce que tout le monde sait n'a pas de sujet ; ce qu'il y a vécu, lui, c'est son passé
  const st = storyOf(s, i); if (!st) return [];
  const C = chronicle(s), saw = (ev) => st.age - ev.ago >= 6 && !(st.born === -2 && ev.ago > st.came), seen = C.filter(saw), told = C.filter((ev) => !saw(ev)); // venu du continent : il n'a vu que ce qui a suivi sa traversée
  const f = personOf(s, i).sex, h = hash2D(i, 31, s.seed | 0) >>> 0, out = [];
  if (seen.length) { const ev = seen[h % seen.length]; out.push(['', `J'ai vu ${ev.fr}, il y a ${yrs(ev.ago)}.`]); const m = st.marks.find((x) => x.k === ev.k); if (m) out.push(['past', markLine(m, f, 1), 'mark']); }
  if (told.length) { const ev = told[(h >>> 4) % told.length]; out.push(['', `${seen.length ? 'Et avant moi, ' : 'Les anciens parlent de '}${ev.fr}${seen.length ? ', à ce qu\'on dit.' : '.'}`, 'told', seen.length ? ev.ago : 0]); }
  const ru = ask('ruinLine', s, st.home); if (ru) out.push(['', ru, 'ruin']);
  return out;
};
talkPast.brief = (s, i) => talkPast.parts(s, i).slice(0, 1); // le reste se demande : « Tu y étais ? », « Et avant ça ? » (talk_thread.js)

// Ce qui saute aux yeux sur le héros : sang, membre perdu, attelle, fièvre, épuisement, ivresse, charge, arme qui a un nom, mise à prix.
export function talkNotice(s, i) {
  const me = s.playerIdx; if (me < 0) return '';
  const p = getNpc(s, me, P), e = s.ext[me] || {}, n = getNpc(s, i, N), r = npcRole(n, s.ext[i]), f = personOf(s, me).sex;
  const V = ask('seenOn', s, me) || [], ws = (k) => V.find((x) => x.k === k); // ce qui se voit sur les habits et le corps (wound_seen.js, fil Blessures)
  if (ws('other')) return woundLine(r, ws('other'), f);
  const lost = p.injuryFlags & 15, h = hash2D(i, s.day, s.seed | 0) >>> 0, sp = (s.ext[i] || {}).spouse, cure = r === 'farmer' ? (sp >= 0 && sp < s.npcCount && personOf(s, sp).sex === 1 && !personOf(s, i).sex ? CURE.farmer : sp >= 0 && sp < s.npcCount && !personOf(s, sp).sex && personOf(s, i).sex ? ' Mon mari sait poser un cataplasme.' : ' Je sais poser un cataplasme.') : CURE[r] || ''; // qui, chez lui, sait soigner
  if (p.injuryFlags & 32) return (BLOOD[r] || BLOOD[''])[h % 2].replace('{a}', g(f, 'l\'ami', 'l\'amie')) + cure;
  if (p.hp < p.maxHp * 0.35) return (WEAK[r] || WEAK[''])[h % 2] + cure;
  if (lost) { const k = [0, 1, 2, 3].find((b) => (lost >> b) & 1); return r === 'child' ? `Il est où, ton ${LIMB_FR[k].split(' ')[0]} ?` : `Ton ${LIMB_FR[k]}… La guerre, ou une bête ?`; }
  const top = V.find((x) => x.w >= 2 && WOUND[x.k]); if (top) return woundLine(r, top, f) + (/^(cut|limp|blood)$/.test(top.k) && !WOUND[top.k][r] ? cure : ''); // qui a sa propre réplique ne la double pas
  if (e.bone) return `Tu boites. Un os qui ne s'est pas ressoudé, ça.${cure}`;
  const ill = illOf(p); if (ill.sev >= 2) return r === 'priest' ? `Tu as les yeux de la ${ill.name.toLowerCase()}. Ne reste pas là, repose-toi.` : 'Tu as une sale mine. C\'est pas contagieux, au moins ?';
  const B = bodyState(p, e)[0]; if (B && B[2] >= 2) return { hunger: 'Tu as l\'air affamé. Mange quelque chose.', thirst: 'Tu as les lèvres fendues : bois.', cold: 'Tu grelottes. Approche du feu.',
    fatigue: 'Tu dors debout.', drunk: 'Tu sens la bière à dix pas.', load: 'Tu portes tout ça sur ton dos ? Tu vas te briser les reins.' }[B[0]] || '';
  const w = wielded(s, me); if (w && w.nm) return r === 'smith' ? `C'est ${weaponName(w)} que tu portes ? On en parle jusqu'à la forge.` : `On dit que ta lame a un nom. ${weaponName(w)}, c'est ça ?`;
  const d = (s.ext[i] || {}).town !== undefined ? duesOf(s, s.ext[i].town) : null; if (d && d.lvl >= 2 && r === 'guard') return 'Toi. Ta description court les postes de garde.';
  return '';
}

// Une marque vue sur le héros (fait de wound_seen.seenOn : { k, fr }), dite par un habitant de rôle r ; f = sexe du héros.
const WOUND = { other: { guard: 'Ce sang n\'est pas le tien. À qui est-il ?', child: 'T\'as le sang de quelqu\'un sur toi !', '': 'Ce sang sur toi… ce n\'est pas le tien, hein ?' },
  blood: { guard: 'Du {fr}. Tu t\'es {battu} où ?', '': 'Du {fr}… Tu t\'es {battu} ?' }, limp: { child: 'Pourquoi tu boites ?', '': 'Tu boites. Assieds-toi un moment.' },
  cut: { child: 'Beurk, t\'as une {fr} !', priest: 'Une {fr}… Viens au temple, je te recouds.', '': 'Tu as une {fr}. Il faut recoudre ça.' }, band: { priest: '{FR}. Laisse-moi voir si c\'est propre.', child: 'Tu t\'es fait mal ?', '': '{FR} : tu reviens de loin.' },
  splint: { '': '{FR} : tu reviens de loin.' }, bruise: { child: 'T\'as la figure toute bleue !', '': 'Qui t\'a abîmé le visage comme ça ?' },
  stain: { guard: 'C\'est du sang séché, sur tes habits ?', '': 'Tes habits sont tachés de sang séché.' }, torn: { merchant: 'J\'ai du drap, si tu veux te rhabiller.', child: 'T\'as déchiré tes habits !', '': 'Tes {fr}.' },
  scar: { child: 'Elle vient d\'où, ta cicatrice ?', '': 'Belle {fr}. Elle a une histoire ?' }, pros: { child: 'C\'est vrai que t\'as {fr} ?', '': 'Tu as {fr}… La guerre, ou une bête ?' } };
function woundLine(r, x, f) {
  const L = WOUND[x.k]; if (!L) return '';
  const fr = x.k === 'torn' ? x.fr.replace(/^habits /, 'habits sont ') : x.k === 'scar' ? x.fr.replace(/^vieille /, '') : x.fr;
  return (L[r] || L['']).replace('{fr}', fr).replace('{FR}', cap(fr)).replace('{battu}', g(f, 'battu', 'battue'));
}
talkNotice.wound = (s, i, k) => { const x = (ask('seenOn', s, s.playerIdx) || []).find((y) => y.k === k); return x ? woundLine(npcRole(getNpc(s, i, N), s.ext[i]), x, personOf(s, s.playerIdx).sex) : ''; };

// Qui connaît qui : même bourg ou même camp, même famille. Le héros, lui, n'est connu que de ceux à qui il a parlé (ext.op posé).
export function knows(s, a, b) {
  if (a === b) return true;
  const me = s.playerIdx; if (a === me || b === me) { const e = s.ext[a === me ? b : a]; return !!e && e.op !== undefined; }
  const ea = s.ext[a] || {}, eb = s.ext[b] || {};
  if ((ea.town !== undefined && ea.town === eb.town) || (ea.grp !== undefined && ea.grp === eb.grp)) return true;
  return ea.spouse === b || eb.spouse === a || ea.kin === b || eb.kin === a || (ea.parents || []).includes(b) || (eb.parents || []).includes(a);
}

// Un inconnu jauge un inconnu : ce qui saute aux yeux (plaie, lame, cotte, escorte), sinon la question de son métier ou de son caractère.
const ASK = { guard: 'Halte. Je ne connais pas ta tête : qu\'est-ce qui t\'amène ?', merchant: 'Un visage nouveau ! Tu cherches quelque chose ? J\'ai ce qu\'il faut.',
  child: 'T\'es qui, toi ?', beggar: 'Une pièce pour un pauvre, étranger ?', priest: 'Bienvenue, voyageur. Que cherches-tu ici ?',
  farmer: 'On ne voit pas souvent d\'étrangers par ici. Tu passes ou tu restes ?', hunter: 'Tu n\'es pas du coin. Tu chasses, toi aussi ?' };
const MOOD = { hot: 'Qu\'est-ce que t\'as à me regarder, toi ?', wary: 'On se connaît ? Qu\'est-ce que tu me veux ?', curious: 'Tu n\'es pas d\'ici ! D\'où tu viens ? Qu\'est-ce qui t\'amène ?',
  jovial: 'Un nouveau visage ! Sois le bienvenu.', proud: 'Je ne te connais pas. Tu baisses les yeux, quand on te croise ?', grim: 'Hm. Pas d\'ici, toi.', bold: 'Toi, je ne t\'ai jamais vu. Qui es-tu ?' };
const toHer = (l, f) => (f ? l.replace('étranger ?', 'étrangère ?').replace('voyageur', 'voyageuse').replace('le bienvenu', 'la bienvenue').replace('jamais vu.', 'jamais vue.') : l);
export function sizeUp(s, i, j) {
  if (j === s.playerIdx && s.ext[i] && s.ext[i].follow) return ['Oui ? Je t\'écoute.', 'Dis-moi.', 'Tu as besoin de moi ?'][(i + (s.day | 0)) % 3]; // l'un des siens ne le jauge pas comme un inconnu
  const r = npcRole(getNpc(s, i, N), s.ext[i]), tm = traitsOf(s, i).temper.k, ej = s.ext[j] || {}, gj = ej.gear || {};
  const top = (ask('seenOn', s, j) || []).find((x) => x.w >= 5 && WOUND[x.k]); if (top) return woundLine(r, top, personOf(s, j).sex);
  if (r === 'smith' && wielded(s, j)) return 'Tu n\'es pas d\'ici. Montre ta lame : qui te l\'a forgée ?';
  if (/mail|plate/.test(gj.armor || '') && r !== 'guard') return r === 'child' ? 'Waouh, une cotte de mailles ! T\'es un chevalier ?' : 'Une cotte de mailles… Tu es soldat ? Pour qui tu te bats ?';
  if (j === s.playerIdx && r !== 'child') { let k = 0; for (let q = 0; q < s.npcCount && k < 2; q++) if (q !== j && s.ext[q] && (s.ext[q].follow || s.ext[q].tamed) && getNpc(s, q, N).bitFlags & FL.ALIVE) k++; if (k >= 2) return 'C\'est ta bande, derrière toi ? On ne veut pas d\'histoires ici.'; }
  return toHer((/^(guard|child|beggar|merchant)$/.test(r) && ASK[r]) || MOOD[tm] || ASK[r] || 'Qu\'est-ce qu\'il y a ? On se connaît ?', personOf(s, j).sex);
}
// La réponse de l'inconnu j à celui qui l'aborde (by, -1 : un inconnu) : d'où il vient, ce qui l'amène. Sa réserve en décide
// (strangerReply.veil, reserve_talk.js : le brigand se tait, l'assassin ment) ; sans elle, les hors-la-loi se taisent.
export function strangerReply(s, j, by = -1) {
  const st = storyOf(s, j), go = goalOf(s, j); if (!st) return '';
  const parts = [['home', st.home >= 0 ? `Je viens ${deP(st.home)}.` : 'Je suis de passage.'], ['goal', go && go.line ? go.line.split(/(?<=[.!?])\s/)[0] : '']];
  if (strangerReply.veil) return strangerReply.veil(s, j, parts, by);
  if (st.fam === 'outlaw') return 'Ça ne te regarde pas.';
  return parts.map((p) => p[1]).filter(Boolean).join(' ');
}

// L'accueil quand on aborde quelqu'un : ce qu'il voit d'abord, sinon ce qu'il est en train de faire.
export function talkGreet(s, i) {
  const n = getNpc(s, i, N); if (n.bitFlags & FL.ASLEEP) return sleepGreet(s, npcRole(n, s.ext[i]));
  const seen = talkNotice(s, i); if (seen) return seen;
  if (!knows(s, i, s.playerIdx)) return sizeUp(s, i, s.playerIdx); // la première fois : qui es-tu, toi ?
  const rt = s.rt && s.rt[i], act = rt ? rt.act : '', go = goalOf(s, i), first = go ? go.line.split(/(?<=[.!?])\s/)[0] : '';
  if (act === 'work' && first) return `Fais vite, j'ai de l'ouvrage. ${first}`;
  if (act === 'eat') return 'Je mange un morceau. Assieds-toi, si tu veux.';
  if (act === 'social') return `La journée est finie. ${hello(s, i)}`;
  return first || hello(s, i); // son salut à lui (voice.js)
}
