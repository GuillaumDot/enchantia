// www/src/talk_reply.js — Le héros répond (pur, 0 DOM/Three/aléa). Quand un habitant l'aborde par une question (« Qu'est-ce qui
// t'amène ? », « Tu t'es battu ? », « T'es un chevalier ? », « Tu as mangé ? »), deux ou trois réponses s'offrent en tête du dialogue ;
// il réagit selon son caractère et ce qui est vrai : le travail qu'il a (ou le voisin qui en a), le danger du pays, la bourse et le
// ventre du héros. « Comment vas-tu ? » (m_chat) : son corps, son deuil, ses soucis. La question du moment est s._th.q (talk_thread.js),
// oubliée dès qu'on parle d'autre chose. Toute question de l'accueil a ses réponses : hail.kind la reconnaît (un test l'impose).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { npcRole } from './npc_look.js';
import { personOf } from './npc_names.js';
import { traitsOf } from './hero_traits.js';
import { opinionOf } from './npc_bonds.js';
import { learn, KNOW, knowOf } from './kin_know.js';
import { storyOf } from './npc_story.js';
import { talkWho, knows, selfName } from './npc_talk.js';
import { talkNews } from './npc_news.js';
import { jobNoun } from './talk_sense.js';
import { threadOf, threadOpen, dangerSay } from './talk_thread.js';
import { tellOf, rsvOf, RSV, BIT } from './reserve.js';
import { questOffer, questOf, questReady } from './quests.js';
import { offerText } from './quest_data.js';
import { whereSay } from './quest_home.js'; import { kinWord } from './views_people.js';
import { addMapPin } from './explore.js';
import { SETTLEMENTS } from './settlement.js';
import { smallTalk } from './talk_vary.js';
import { toTell } from './interact_news.js';
import { REALM_TALK } from './interact_realm.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, Q = {}, g = (f, m, w) => (f ? w : m);
const roleOf = (s, i) => npcRole(getNpc(s, i, N), s.ext[i]), tm = (s, i) => traitsOf(s, i).temper.k, hero = (s) => getNpc(s, s.playerIdx, P);
const mood = (s, i) => (/^(gentle|jovial|loyal|curious|greedy|dreamy|pious)$/.test(tm(s, i)) ? 0 : /^(hot|bold|hardy|proud)$/.test(tm(s, i)) ? 2 : 1); // 0 chaleureux, 1 réservé, 2 vif
const by = (s, i, warm, cold, hot) => [warm, cold, hot][mood(s, i)], run = (s, i, k) => (hail.run ? hail.run(s, i, k) : { text: '' });
const night = (s) => { const h = (s.minute | 0) / 60; return h >= 20 || h < 5; };

// La question posée dans la phrase t : sa sorte (clé de REPLY), '' si la phrase n'en pose pas. La première qui convient l'emporte.
const KIND = [['blood', /À qui est-il|pas le tien, hein|sang de quelqu|sang séché/], ['fight', /battue? (où )?\?|abîmé le visage|Qui t'a fait ça|d'où tu sors|T'as mal \?|Pourquoi tu marches/], ['scar', /une bête \?|une histoire \?|ta cicatrice|tu boites \?|fait mal \?|Il est où, ton|C'est vrai que t'as/],
  ['sick', /contagieux/], ['load', /tout ça sur ton dos/], ['named', /c'est ça \?|On en parle/], ['forge', /te l'a forgée/], ['knight', /chevalier \?/], ['soldier', /Tu es soldat/], ['band', /C'est ta bande/],
  ['stare', /à me regarder/], ['proud', /Tu baisses les yeux/], ['alms', /pièce|piécette/i], ['shop', /Tu cherches quelque chose/], ['hunt', /Tu chasses/], ['stay', /Tu passes ou tu restes/], ['seek', /Que cherches-tu/],
  ['ate', /Tu as mangé/], ['well', /comme tu veux \?/], ['fresh', /Quoi de neuf|Raconte\./], ['kid', /T'es qui, toi/], ['who', /Qui es-tu/], ['from', /tu viens d'où \?$/], ['want', /amène|Qu'est-ce que tu (me )?veux|Qu'est-ce qu'il y a|pour ton service|On se connaît/], ['sleep', /^Mmh/]];
const kind = (t) => (/[?]|Raconte\./.test(t) ? (KIND.find((k) => k[1].test(t)) || ['want'])[0] : '');

// Ce que le héros peut répondre : [clé, phrase, condition].
const nameSay = (s) => `Je m'appelle ${personOf(s, s.playerIdx).first}.`, hasNews = (s, i) => !!(s.w && s.w.nv && toTell(s, i).length);
const PASS = ['pass', 'Je ne fais que passer.'], WORK = ['work', 'Je cherche du travail.'], NAME = ['name', nameSay, (s, i) => !knowOf(s, i) && !threadOf.said(s, i, 'name')], MIND = ['mind', 'Ça ne te regarde pas.'];
const REPLY = {
  want: [WORK, NAME, PASS, ['visit', 'Je venais prendre de tes nouvelles.', (s, i) => knowOf(s, i) > 0 && ((s.ext[i] || {}).kw >> 2) > 1]], who: [NAME, ['nobody', 'Personne d\'important.'], ['you', 'Et toi ?', (s, i) => !knowOf(s, i)]],
  kid: [NAME, ['roam', (s) => `${g(personOf(s, s.playerIdx).sex, 'Un voyageur', 'Une voyageuse')}. Je fais le tour de l'île.`], ['you', 'Et toi, t\'es qui ?', (s, i) => !knowOf(s, i)]],
  shop: [['buy', 'Montre-moi ce que tu vends.'], ['look', 'Je regarde, c\'est tout.'], WORK], seek: [['peace', 'Un peu de paix.'], ['cure', 'Un remède.', (s) => hero(s).hp < hero(s).maxHp], WORK, PASS], stay: [PASS, ['stay', 'Je compte rester un peu.'], WORK],
  hunt: [['yes', 'Oui, quand il le faut.'], ['no', 'Non. Je laisse ça aux autres.'], WORK], stare: [['sorry', 'Rien. Je ne voulais pas te déranger.'], ['dare', 'Je regarde qui je veux.'], NAME], proud: [['bow', 'Je ne voulais pas te manquer de respect.'], ['stand', 'Je ne baisse les yeux devant personne.']],
  alms: [['give', `Tiens, prends ça. (${REALM_TALK.alms} c)`, (s, i) => hero(s).copper >= REALM_TALK.alms && roleOf(s, i) === 'beggar'], ['poor', 'Je n\'ai rien pour toi.'], ['idle', 'Trouve-toi de l\'ouvrage.']],
  ate: [['fed', 'Oui, merci.'], ['empty', 'Rien de la journée.']], well: [['fine', 'Ça va. Et toi ?'], ['soso', 'J\'ai connu mieux.'], WORK], fresh: [['tell', 'J\'en ai appris de belles.', hasNews], ['little', 'Pas grand-chose. Et toi ?'], WORK],
  blood: [['beast', 'Celui d\'une bête.'], ['foe', 'On m\'a attaqué{e}, sur la route.'], MIND], fight: [['foe', 'On m\'a attaqué{e}, sur la route.'], ['minor', 'Ce n\'est rien.'], ['worse', 'Tu devrais voir l\'autre.']], scar: [['war', 'C\'était un combat.'], ['beast2', 'Une bête.'], ['quiet', 'Je n\'aime pas en parler.']],
  sick: [['safe', 'Non, ne crains rien.'], ['away', 'Je n\'en sais rien. Garde tes distances.']], load: [['all', 'C\'est tout ce que j\'ai.'], ['strong', 'J\'ai le dos solide.']], named: [['right', 'C\'est bien elle.'], ['rumor', 'On raconte n\'importe quoi.']],
  forge: [['smith', 'Un bon forgeron. Tu ferais mieux ?'], ['dunno', 'Je ne sais pas. Elle coupe, c\'est tout.']], knight: [['aye', 'Oui, et je protège les gens.'], ['nay', 'Non. Je voyage, c\'est tout.']], soldier: [['self', 'Pour moi, et pour personne d\'autre.'], ['guardme', 'La route est dangereuse, je me protège.'], MIND],
  band: [['friends', 'Ce sont mes amis. On ne cherche pas d\'histoires.'], ['threat', 'Reste poli{e}, et tout ira bien.']], from: [['past', (s) => talkWho.before(traitsOf(s, s.playerIdx).origin.k, personOf(s, s.playerIdx).sex), (s) => !!talkWho.before(traitsOf(s, s.playerIdx).origin.k, 0)], ['far', 'De loin.'], MIND],
  wish: [['fame', 'Je veux qu\'on se souvienne de mon nom.'], ['home', 'Un toit à moi, un jour.'], ['day', 'Je vis au jour le jour.']], sleep: [['hush', 'Rien. Rendors-toi.']], back: [['good', 'Bien.'], ['soso', 'J\'ai connu mieux.']] };

// Comment va-t-il ? Son corps d'abord (talk_vary.js) ; s'il va bien, ce qui lui pèse : un deuil, le danger du pays, la bourse vide. ask : il
// retourne la question au héros (« Et toi ? »), alors il ne parle pas du temps qu'il fait.
export function fareOf(s, i, ask = false) {
  if (roleOf(s, i) === 'child' || !/^(fine|warm)$/.test(smallTalk.feel(s, i))) return smallTalk(s, i, ask);
  const m = talkNews.mourning ? talkNews.mourning(s, i) : '', pl = m ? '' : dangerSay(s, i); if (m) return m;
  if (pl && hash2D(i, s.day, 0xfa) & 1) return `Je m'inquiète. ${pl}`;
  return getNpc(s, i, N).copper < 6 ? 'On fait aller. Mais la bourse est vide.' : smallTalk(s, i, ask);
}
// Du travail : le sien, sinon celui d'un voisin qu'il connaît (le héros apprend son nom et où le trouver).
const pin = (s, x, y, l) => (s.pins || []).some((p) => p.label === String(l).slice(0, 24) && Math.hypot(p.x - x, p.y - y) < 12) || addMapPin(s, x, y, 2, l).ok; // déjà marqué, ou marqué à l'instant ; faux si la carte est pleine
function workSay(s, i) {
  const q0 = questOf(s, getNpc(s, i, N).entityId); if (q0) return { text: questReady(s, q0) ? 'Tu as fini ce que je t\'avais demandé ? Alors montre.' : 'Du travail ? Je t\'en ai déjà donné. Reviens quand ce sera fait.' };
  const o = questOffer(s, i); if (o) return { text: by(s, i, 'Tu tombes bien. ', 'Ça se peut. ', 'Ah ! Des bras ! ') + offerText(o), mode: 'quest' };
  const n = getNpc(s, i, N), x = n.gridX, y = n.gridY, L = [];
  for (let j = 0; j < s.npcCount; j++) { if (j === i || j === s.playerIdx) continue; const q = getNpc(s, j, Q), d = Math.hypot(q.gridX - x, q.gridY - y); if (d <= 45 && q.bitFlags & FL.ALIVE && !(q.bitFlags & FL.BEAST) && knows(s, i, j) && (s.ext[j] || {}).town === (s.ext[i] || {}).town) L.push([d, j]); }
  L.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  for (const [, j] of L.slice(0, 40)) {
    if (roleOf(s, j) === 'child' || !questOffer(s, j)) continue; const q = getNpc(s, j, Q), p = personOf(s, j), w = whereSay(q.gridX, q.gridY), kw = kinWord(s, i, j), kin = /^(mon|ma) /.test(kw), nn = kin ? '' : jobNoun(s, j), at = w.town === (SETTLEMENTS[(s.ext[i] || {}).town] || {}).name && /^dans les parages/.test(w.line) ? 'un peu à l\'écart du bourg' : w.line;
    learn(s, j, KNOW.name); pin(s, q.gridX, q.gridY, p.first); return { text: `Moi, je n'ai rien. Va plutôt voir ${kin ? kw + ', ' : ''}${p.first}${nn ? `, ${nn}` : ''} : ${g(p.sex, 'il', 'elle')} cherche de l'aide. Tu ${g(p.sex, 'le', 'la')} trouveras ${at}.` };
  }
  return { text: by(s, i, 'Je n\'ai rien pour toi, et je ne vois personne qui cherche. Repasse demain.', 'Pas ici. Pas aujourd\'hui.', 'Du travail ? Tout le monde en cherche !') };
}
function passSay(s, i) {
  const pl = dangerSay(s, i); if (pl) return by(s, i, `Alors sois ${g(personOf(s, s.playerIdx).sex, 'prudent', 'prudente')}. ${pl}`, `Alors passe vite. ${pl}`, `Passe, et ouvre l'œil. ${pl}`);
  return night(s) ? by(s, i, 'Ne reste pas dehors, alors. La nuit n\'est pas sûre.', 'De nuit ? Drôle d\'idée.', 'Eh bien passe, et sans bruit.') : by(s, i, 'Bonne route, alors.', 'Alors passe.', 'Eh bien passe, et sans histoires.');
}
function staySay(s, i) { // où dormir : la taverne du bourg, si elle existe
  const n = getNpc(s, i, N), T = SETTLEMENTS.find((t) => Math.hypot(t.x - n.gridX, t.y - n.gridY) <= (t.r || 10) + 12), l = T && (T.lots || []).find((x) => /^tavern/.test(x.loc || ''));
  if (!l) return 'Il n\'y a pas d\'auberge, ici. Il faudra demander un toit à quelqu\'un.';
  const ok = pin(s, l.x, l.y, 'la taverne'); return `${by(s, i, 'Tant mieux !', 'Si tu as de quoi payer.', 'Alors tiens-toi bien.')} Pour dormir, va à la taverne.${ok ? ' Je te l\'ai marquée sur ta carte.' : ''}`;
}
function nameBack(s, i) { // le héros se présente : l'autre aussi, s'il donne son nom
  const e = s.ext[i] || (s.ext[i] = {}), had = knowOf(s, i) > 0; e.hn = 1; threadOf.say(s, i, 'name'); threadOf.nice(s, i);
  if (had) return by(s, i, 'Je tâcherai de m\'en souvenir.', 'Bien. Je m\'en souviendrai.', 'Va pour ce nom-là.');
  const R = rsvOf(s, i), gave = R.tried & 1 ? 0 : RSV.give; R.tried |= 1; R.d += gave; // donner son nom délie déjà un peu la langue (comme « Moi, c'est… Et toi ? »)
  if (tellOf(s, i, 'name').v !== 'tell') { R.d -= Math.max(0, gave - 1); R.no |= BIT.name; R.ask = 'who'; return by(s, i, 'Ah. Enchanté.', 'Hm. Si tu le dis.', 'Et alors ? Je devrais le connaître ?').replace('Enchanté', g(personOf(s, i).sex, 'Enchanté', 'Enchantée')); }
  learn(s, i, KNOW.name); return `Moi, c'est ${selfName(personOf(s, i))}.${by(s, i, ' Sois le bienvenu.', '', '')}`.replace('le bienvenu', g(personOf(s, s.playerIdx).sex, 'le bienvenu', 'la bienvenue'));
}
function breadSay(s, i) { // il a du pain, et le héros a vraiment faim : il partage
  const p = hero(s), e = s.ext[i] || {}, me = s.ext[s.playerIdx]; if (p.hunger < 60) return 'Avec cette mine-là ? Tu te moques de moi.';
  if (threadOf.said(s, i, 'bread')) return 'Je t\'ai déjà donné du pain. Mange-le.';
  if (!(e.inv && e.inv.bread > 1) || opinionOf(s, i) < 0) return 'Alors va au marché. Le ventre creux, on ne fait rien de bon.';
  threadOf.say(s, i, 'bread'); e.inv.bread--; me.inv.bread = (me.inv.bread | 0) + 1; s.events.push({ t: 'hand', idx: i, from: i, to: s.playerIdx, k: 'gift', key: 'bread', pay: 0, tick: s.tick }); return 'Tiens, prends ce pain. On ne laisse personne le ventre vide.';
}
// Sa réaction : [chaleureux, réservé, vif, ce que ça change à son opinion] ; une fonction quand l'état décide.
const ACT = {
  work: workSay, pass: passSay, stay: staySay, name: nameBack, empty: breadSay, buy: (s, i) => run(s, i, 'trade'), you: (s, i) => { const r = run(s, i, 'who'); if (tellOf(s, i, 'name').v === 'tell') learn(s, i, KNOW.name); return r; }, give: (s, i) => run(s, i, 'r_alms'), tell: (s, i) => run(s, i, 'tell'), little: (s, i) => run(s, i, 'news'),
  fine: (s, i) => fareOf(s, i), visit: (s, i) => { threadOf.nice(s, i, 2); return by(s, i, 'C\'est gentil de demander. ', 'Ah bon ? ', 'Tu es bien le seul ! ').replace('le seul', g(personOf(s, s.playerIdx).sex, 'le seul', 'la seule')) + fareOf(s, i); },
  nobody: ['Tout le monde est quelqu\'un, tu sais.', 'C\'est ce que disent ceux qui se cachent.', 'Alors ne me fais pas perdre mon temps.', 0], roam: ['Waouh ! Toute l\'île ?', 'C\'est loin, ça.', 'Moi aussi, un jour, je le ferai !', 1], look: ['Prends ton temps. Regarder ne coûte rien.', 'Regarde avec les yeux, pas avec les mains.', 'Regarde, mais ne reste pas devant l\'étal.', 0],
  peace: ['Alors assieds-toi. Ici, personne ne te demandera rien.', 'Il y en a peu, de nos jours. Reste un moment.', 'La paix, ça se gagne.', 1], cure: ['Montre-moi ça. Six cuivres, et je m\'en occupe.', 'Six cuivres le bandage. Dis-moi, et je m\'y mets.', 'Encore un{e} éclopé{e}. Six cuivres, et tiens-toi tranquille.', 0],
  yes: ['Alors on se croisera dans les bois.', 'Ne vise pas trop près de mes collets.', 'Ha ! On verra lequel rapporte la plus belle bête.', 1], no: ['Dommage. Il n\'y a rien de plus beau que la forêt à l\'aube.', 'Ça fera plus de gibier pour moi.', 'Tant mieux !', 0],
  sorry: ['Il n\'y a pas de mal.', 'Mouais. Passe.', 'Bon. Ça ira pour cette fois.', 1], dare: ['Drôle de façons…', 'Alors regarde ailleurs.', 'Continue comme ça, et tu vas le regretter.', -4], bow: ['Voilà qui est bien dit.', 'Bien.', 'À la bonne heure. Toi, au moins, tu sais vivre.', 2],
  stand: (s, i) => { const ok = hero(s).level >= getNpc(s, i, N).level; threadOf.nice(s, i, ok ? 1 : -3); return ok ? 'Ha. Au moins, tu as du cran.' : 'Tu apprendras. Tout le monde finit par apprendre.'; },
  poor: (s) => (hero(s).copper > 40 ? 'Ta bourse sonne, pourtant. Enfin… passe une bonne journée.' : 'Alors on est deux.'), idle: ['Tu crois que je n\'ai pas essayé ?', 'Facile à dire.', 'Donne-m\'en, toi, de l\'ouvrage !', -4], fed: ['Tant mieux. On ne pense bien que le ventre plein.', 'Bien.', 'Tant mieux, il en reste plus pour moi !', 0],
  soso: ['Courage. Ça finit toujours par passer.', 'Comme tout le monde, en somme.', 'Alors serre les dents !', 1], good: ['Tant mieux.', 'Bien.', 'À la bonne heure !', 0], beast: (s, i) => (roleOf(s, i) === 'guard' ? 'Une bête, hein ? Va te laver, avant qu\'on te prenne pour quelqu\'un d\'autre.' : by(s, i, 'J\'aime mieux ça. Tu m\'as fait peur.', 'Si tu le dis.', 'Elle a dû passer un sale moment !')),
  foe: (s, i) => { const pl = dangerSay(s, i); return (roleOf(s, i) === 'guard' ? 'Où ça ? Je fais prévenir la ronde.' : by(s, i, 'Les dieux t\'ont gardé en vie.', 'Ça ne m\'étonne pas.', 'Les chiens !').replace('gardé', g(personOf(s, s.playerIdx).sex, 'gardé', 'gardée'))) + (pl ? ' ' + pl : ''); },
  minor: ['Rien ? Fais-toi soigner quand même.', 'C\'est toi qui vois.', 'Ha ! Voilà qui est parlé.', 0], worse: ['Je préfère ne pas savoir.', 'Hm. Et l\'autre, il respire encore ?', 'Ha ! J\'aurais voulu voir ça.', 0], mind: (s, i) => { threadOf.nice(s, i, -2); return roleOf(s, i) === 'guard' ? 'Ici, tout me regarde. Tiens-toi tranquille.' : by(s, i, 'Bon, bon. Je demandais, c\'est tout.', 'Comme tu voudras.', 'Alors garde tes airs, et passe ton chemin.'); },
  war: ['Tu t\'en es sorti{e}, c\'est ce qui compte.', 'On en a tous, des souvenirs comme ça.', 'J\'espère que l\'autre est dans un pire état.', 0], beast2: ['Pauvre de toi. Et la bête ?', 'Les bois ne pardonnent pas.', 'J\'espère que tu en as fait un tapis !', 0], quiet: ['Je comprends. Pardon.', 'Je connais ça.', 'Comme tu voudras.', 1],
  safe: ['Tant mieux. Repose-toi quand même.', 'Hm. Reste à deux pas, tout de même.', 'Bon. Mais ne tousse pas sur moi.', 0], away: ['Merci de me le dire. Va voir un prêtre, vite.', 'Au moins, tu es honnête. Recule.', 'Alors recule !', 1], all: ['Une vie entière sur le dos… Repose-toi un peu.', 'On voyage mieux léger.', 'Et tu n\'as pas de mule ?', 0], strong: ['Si tu le dis. Ménage-toi quand même.', 'On en reparlera dans dix ans.', 'Ha ! J\'aime ça.', 0],
  right: ['On m\'en avait parlé. Elle est encore plus belle de près.', 'C\'est donc vrai.', 'Je donnerais cher pour la tenir !', 1], rumor: ['On aime les histoires, par ici.', 'Si tu le dis.', 'Dommage. L\'histoire était belle.', 0], smith: ['Peut-être bien. Apporte-la-moi, un jour.', 'Mieux ? Je n\'ai jamais dit ça. Différent.', 'Mieux que ça ? Les yeux fermés !', 1], dunno: ['Entretiens-la, au moins.', 'Une lame, ça se respecte.', 'Elle coupe ! Écoutez-moi ça…', 0],
  aye: ['Waouh ! Tu me protégeras, moi aussi ?', 'Pour de vrai ?', 'Quand je serai grand{E}, je ferai pareil !', 2], nay: ['Oh. Elle brille quand même.', 'Ah.', 'Tant pis ! Elle est belle quand même.', 0], self: ['Au moins, c\'est clair.', 'Ceux-là, on s\'en méfie, par ici.', 'Voilà quelqu\'un qui me plaît !', 0], guardme: ['Tu as bien raison.', 'Ça se comprend.', 'Et tu sais t\'en servir, au moins ?', 1],
  friends: ['Alors soyez les bienvenus.', 'On verra bien.', 'Tant qu\'ils se tiennent.', 1], threat: ['Je… je n\'ai rien dit.', 'C\'est noté.', 'Des menaces ? Ici ? On s\'en souviendra.', -6], far: ['Et tu as fait tout ce chemin ?', 'Ça se voit.', 'De loin… C\'est grand, « loin ».', 0],
  past: (s, i) => { threadOf.nice(s, i, 1); const st = storyOf(s, i), k = traitsOf(s, s.playerIdx).origin.k; return st && st.before === k ? `Toi aussi ? Alors on se comprend, ${personOf(s, i).sex && personOf(s, s.playerIdx).sex ? 'toutes' : 'tous'} les deux.` : by(s, i, 'On ne dirait pas, à te voir. Merci de me l\'avoir dit.', 'Chacun son chemin.', 'Et te voilà ici ! Drôle de vie.'); },
  fame: ['On s\'en souviendra peut-être. Fais-en bon usage.', 'Un nom, ça s\'oublie vite.', 'Voilà qui est parlé !', 0], home: ['C\'est tout ce que je te souhaite.', 'Un toit, ça se mérite.', 'Alors au travail !', 1], day: ['C\'est peut-être toi qui as raison.', 'Jusqu\'au jour où il n\'y a plus de pain.', 'Moi aussi, tiens !', 0], hush: ['Mmh…', 'Mmh.', 'Alors tais-toi…', 0] };

// L'accueil t (npc_talk.talkGreet) : la question qu'il pose attend sa réponse. open : on l'aborde ; next : chaque choix du héros.
const OURS = /^(blood|fight|scar|sick|load|ate|well|fresh|sleep|back|wish)$/, own = (s, i) => !!(s.ext[i] && s.ext[i].follow); // l'un des siens : on ne lui répond pas « Je ne fais que passer »
export function hail(s, i, t) { const q = s.playerIdx >= 0 ? kind(t) : ''; threadOf(s, i).q = own(s, i) && !OURS.test(q) ? '' : q; return t; }
hail.open = (s, i) => { threadOpen(s, i); }; hail.kind = kind; hail.run = null; // les autres réponses du dialogue (interact_npc.js le pose : pas d'import croisé)
hail.next = (s, i, k) => { const t = s._th; if (t && t.i === i) { t.q = ''; t.last = ''; } }; // on parle d'autre chose : la question tombe
const told = (s, i, x) => { const L = REPLY[x] || [], f = personOf(s, i).sex, m = personOf(s, s.playerIdx).sex; return L.filter((c) => (!c[2] || c[2](s, i)) && !(own(s, i) && (c === WORK || c === PASS || c === NAME))).slice(0, 3).map((c) => ({ k: 're:' + c[0], label: (typeof c[1] === 'function' ? c[1](s, i) : c[1]).replace('attaqué{e}', g(m, 'attaqué', 'attaquée')).replace('{e}', g(f, '', 'e')), fam: 'now' })); };
export function replyChoices(s, i) { const t = s._th; return s.playerIdx >= 0 && t && t.i === i && t.q ? told(s, i, t.q) : []; }
export function replyChoose(s, i, k) {
  if (k === 'm_chat') { const op = opinionOf(s, i), pol = op >= 0 && (mood(s, i) === 0 || op >= 10), t = fareOf(s, i, pol), ask = pol && !/\?$/.test(t) && t === smallTalk(s, i, true); // un souci ou un deuil : il n'enchaîne pas
    if (ask) threadOf(s, i).q = 'back'; return { text: t + (ask ? ' Et toi ?' : '') }; }
  if (!k.startsWith('re:')) return null; const A = ACT[k.slice(3)]; if (!A) return null;
  if (typeof A === 'function') { const r = A(s, i); return typeof r === 'string' ? { text: r } : r; }
  if (A[3]) threadOf.nice(s, i, A[3]); return { text: A[mood(s, i)].replace(/\{e\}/g, g(personOf(s, s.playerIdx).sex, '', 'e')).replace('{E}', g(personOf(s, i).sex, '', 'e')) };
}
