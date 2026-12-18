// www/src/views_talk.js — Les avis dans la bouche des gens (pur, 0 DOM/Three/aléa). Entre passants (npc_cross.cross.more) : celui qui
// aime l'autre partage son pain quand l'autre a faim, prête quelques cuivres à qui n'a plus rien ; celui qui ne peut pas le voir lui
// lance une pique (et le sanguin répond) ; sinon chacun dit ce qu'il pense (views_say.js) et l'autre est d'accord, proteste ou se laisse
// gagner (l'indécis retient l'avis : views.learnView 'heard'), ou bien on parle d'un tiers qu'on a vu faire quelque chose
// (views_people.js). Au coin du feu (npc_news.chatOf.more) et dans les bulles (barkOf.more), les mêmes avis, sans rien changer.
// Avec le héros : « Que penses-tu de… ? » (le roi, le guet, son bourg, son ouvrage, un voisin qu'on connaît, toi) et « Où habites-tu ? ».
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { traitsOf } from './hero_traits.js';
import { personOf } from './npc_names.js';
import { tellOf } from './reserve.js';
import { affOf, favor } from './mind_will.js';
import { heldBy } from './memo.js';
import { VT, viewsOf, viewOf, learnView, personView } from './views.js';
import { sayView, replyView, wordsOf } from './views_say.js';
import { personLine, heroLine, kinWord } from './views_people.js';
import { voiced, oathOf } from './voice.js';
import { cross } from './npc_cross.js';
import { barkOf, chatOf } from './npc_news.js';
import { knowOf } from './kin_know.js';
import { addMapPin } from './explore.js';
import { homeAt, homeLine, installQuestHome } from './quest_home.js';

const FL = MATH_CAPS.FLAGS, N = {}, M = {};
export const VTALK = Object.freeze({ share: 35, hungry: 150, lend: 45, broke: 2, purse: 40, loan: 5, jab: -35, strong: 3, people: 3 });
const FOOD = ['bread', 'cheese', 'roast', 'fish', 'stew', 'pie', 'meat', 'jerky', 'porridge'];
const HOT = /^(hot|proud|bold)$/;
const LEAD = ['Tu veux mon avis ?', 'Je vais te dire une chose.', 'Écoute.', 'Entre nous.', ''];
const JAB = ['Encore toi. Passe ton chemin.', 'Tiens, voilà l\'autre.', 'Ne me regarde pas comme ça.', 'Tu n\'as rien de mieux à faire ?'];
const SNAP = ['Répète un peu, pour voir ?', 'Toujours aussi aimable.', 'Garde ta langue, ou je te la coupe.'], MEEK = ['…', 'Je ne te cherche pas.', 'Comme tu voudras.'];
const pick = (L, h) => L[(h >>> 0) % L.length];
const knownBy = (s, a, b) => { const ea = s.ext[a] || {}, eb = s.ext[b] || {}; return ea.town !== undefined && ea.town === eb.town; };
const free = (s, a, b, topic) => tellOf(s, a, topic, b).v === 'tell';

// a et b se croisent (npc_cross.cross.more) : ce qu'ils ont, ce qu'ils pensent, ce qu'ils savent des autres. { k, line, reply } ou null.
export function crossView(s, a, b, h) {
  const na = getNpc(s, a, N), nb = getNpc(s, b, M), ea = s.ext[a] || {}, ia = ea.inv || {}, aff = affOf(s, a, b), V = VTALK;
  const f = FOOD.find((k) => ia[k] > 0);
  if (aff >= V.share && nb.hunger > V.hungry && na.hunger < 120 && f) { // il partage son pain
    ia[f]--; const eb = s.ext[b] || (s.ext[b] = {}), ib = eb.inv || (eb.inv = {}); ib[f] = (ib[f] | 0) + 1; favor(s, b, a, 6);
    s.events.push({ t: 'share', a, b, key: f, tick: s.tick });
    return { k: 'share', line: 'Tiens, prends ça. Tu as une mine de carême.', reply: 'Merci. Je te revaudrai ça.' };
  }
  if (aff >= V.lend && nb.copper <= V.broke && na.copper >= V.purse) { // il prête quelques cuivres
    setNpc(s, a, { copper: na.copper - V.loan }); setNpc(s, b, { copper: nb.copper + V.loan }); favor(s, b, a, 8);
    s.events.push({ t: 'share', a, b, key: 'copper', n: V.loan, tick: s.tick });
    return { k: 'lend', line: `Tiens, ${V.loan} cuivres. Tu me les rendras quand tu pourras.`, reply: 'Tu es un vrai ami.' };
  }
  if (aff <= V.jab) { // une pique, et le sanguin ne se laisse pas faire
    const hot = HOT.test(traitsOf(s, b).temper.k); if (hot) { favor(s, b, a, -3); s.events.push({ t: 'quarrel', a, b, tick: s.tick }); }
    return { k: 'jab', line: pick(JAB, h), reply: hot ? `${oathOf(s, b)} ! ${pick(SNAP, h >>> 3)}` : pick(MEEK, h >>> 3) };
  }
  if ((h >>> 11) % 3 === 0) { const x = gossip(s, a, b, h); if (x) return x; }
  return opinion(s, a, b, h);
}
// a dit ce qu'il pense d'un sujet qui lui tient à cœur ; b répond selon le sien. L'indécis se laisse gagner.
function opinion(s, a, b, h, still = false) {
  const pk = Math.min(a, b) * 1024 + Math.max(a, b); if (!still && s._vx && s._vx[0] === s.tick && s._vx[1] === pk) return null; // un avis par rencontre : l'autre répond, il ne renchérit pas
  const L = viewsOf(s, a).filter((x) => Math.abs(x.v) >= VTALK.strong && (x.v > 0 || (x.t !== VT.king && x.t !== VT.guard) || free(s, a, b, 'others')) && (x.t !== VT.town || x.v < 0 || (h >>> 15) % 4 === 0)); // on ne crache sur le roi qu'entre gens de confiance ; « j'aime mon bourg » se dit moins que ce qui fâche
  if (!L.length) return null; if (!still) s._vx = [s.tick, pk];
  const vb = new Map(viewsOf(s, b).map((y) => [y.t, y.v])), D = L.filter((y) => Math.abs(y.v - (vb.get(y.t) | 0)) >= 5); // là où ils ne pensent pas pareil, la causerie s'anime
  const P = D.length && (h >>> 14) & 1 ? D : L.slice(0, 4), x = P[((h >>> 4) + a * 5) % P.length], say = sayView(s, a, x.t, h), r = replyView(s, b, x.t, x.v, h >>> 6, say.line), lead = pick(LEAD, (h >>> 9) + a);
  if (!say.line) return null;
  if (!still && r.k === 'sway' && (h >>> 12) % 3 === 0) learnView(s, b, x.t, Math.sign(x.v), 'heard'); // il retient l'avis de l'autre, une fois sur trois
  if (!still && r.k === 'clash' && (HOT.test(traitsOf(s, a).temper.k) || HOT.test(traitsOf(s, b).temper.k)) && Math.abs(r.vb) >= 6) { favor(s, b, a, -2); s.events.push({ t: 'quarrel', a, b, t2: x.t, tick: s.tick }); }
  return { k: 'view', t: x.t, line: lead ? `${lead} ${say.line}` : say.line, reply: r.line, agree: r.k };
}
// a parle d'un tiers qu'il a vu (ou qu'on lui a dit) faire quelque chose de marquant ; b dit ce qu'il en pense, lui.
function gossip(s, a, b, h) {
  if (!free(s, a, b, 'others')) return null;
  const m = heldBy(s, a, (x) => x[2] >= 0 && x[2] !== a && x[2] !== b && x[2] !== s.playerIdx && x[2] < s.npcCount && knownBy(s, b, x[2]))[0]; if (!m) return null;
  const c = m[2]; if (!(getNpc(s, c, N).bitFlags & FL.ALIVE)) return null;
  const pa = personView(s, a, c), pb = personView(s, b, c), name = personOf(s, c).first;
  if (!pa.why.startsWith('saw:')) return null;
  const same = Math.sign(pa.v) === Math.sign(pb.v) || Math.abs(pb.v) < 15;
  return { k: 'gossip', c, line: personLine(s, a, c, pa, h), reply: same ? (pa.v >= 0 ? `${name} ? Oui, on dit du bien ${personOf(s, c).sex ? 'd\'elle' : 'de lui'}.` : `Je me disais bien, aussi.`) : `${name} ? Tu exagères. ${personLine(s, b, c, pb, h >>> 3)}` };
}

// Au coin du feu (chatOf.more, rendu) : un avis et sa réponse, sans rien changer à l'état. [[réplique, réponse], …]
export function chatViews(s, a, b, h = 0) {
  const x = opinion(s, a, b, h, true); return x ? [[x.line, x.reply]] : [];
}
// Une bulle au passage du héros (barkOf.more) : une fois sur trois, ce qu'il pense le plus fort (sa position seule), ou ''.
export function barkView(s, i, c = {}) {
  const h = (c.h >>> 0) || 0; if ((h >>> 6) % 3 || c.hostile || c.act === 'sleep') return '';
  const x = viewsOf(s, i).find((y) => Math.abs(y.v) >= 5 && (y.v > 0 || y.t > VT.guard)); return x ? sayView(s, i, x.t, h).short : ''; // on ne crie pas contre le roi ou le guet en pleine rue
}

// Les voisins dont il peut parler au héros : les siens, et ceux du bourg dont le héros sait le nom (2 ou 3, les plus tranchés).
function peopleOf(s, i) {
  const e = s.ext[i] || {}, me = s.playerIdx, L = [];
  for (const j of [e.spouse, ...(e.children || []), ...(e.parents || [])]) if (j != null && j >= 0 && j !== me && getNpc(s, j, N).bitFlags & FL.ALIVE) L.push([j, 999]);
  if (e.town !== undefined) for (let j = 0; j < s.npcCount; j++) {
    if (j === i || j === me || L.some((x) => x[0] === j) || (s.ext[j] || {}).town !== e.town || knowOf(s, j) < 1 || !(getNpc(s, j, N).bitFlags & FL.ALIVE)) continue;
    L.push([j, Math.abs(personView(s, i, j).v)]);
  }
  return L.sort((x, y) => y[1] - x[1]).slice(0, VTALK.people).map((x) => x[0]);
}
const you = (s, i, j) => { const w = kinWord(s, i, j); return /^(mon|ma) /.test(w) && knowOf(s, j) < 1 ? w.replace(/^mon /, 'ton ').replace(/^ma /, 'ta ') : personOf(s, j).first; };

// Dialogue avec le héros : { only, list, top } comme les autres sujets d'interact_npc.
export function viewChoices(s, i, mode = 'root') {
  const e = s.ext[i] || {}, kid = (getNpc(s, i, N).ageLife & 7) < 3;
  if (mode === 'views') { // après « Que penses-tu de… ? » : des sujets courts, 7 au plus (le dialogue en montre 8 sans « Autres… »)
    const W = wordsOf(s, i), ex = viewsOf(s, i).filter((x) => x.t >= VT.trade && x.t <= VT.strange), pp = kid ? [] : peopleOf(s, i).slice(0, ex.length ? 1 : 2);
    const T = kid ? [VT.strange, VT.town, VT.hero] : [VT.king, VT.guard, VT.town, VT.work, ...ex.slice(0, pp.length ? 1 : 2).map((x) => x.t), VT.hero];
    const out = T.filter((t) => t !== VT.town || e.town !== undefined).map((t) => ({ k: 'vw:' + t, label: t === VT.king ? W.Kc + ' ?' : SHORT[t] }));
    for (const j of pp) { const w = you(s, i, j); out.push({ k: 'vp:' + j, label: w.charAt(0).toUpperCase() + w.slice(1) + ' ?' }); }
    return { only: true, list: out.concat({ k: 'back', label: 'Parlons d\'autre chose.' }), top: [] };
  }
  if (mode !== 'root') return { only: false, list: [], top: [] };
  const list = [{ k: 'vw', label: 'Que penses-tu de… ?' }]; if (homeAt(s, i)) list.push({ k: 'home', label: 'Où habites-tu ?' });
  return { only: false, list, top: [] };
}
const SHORT = ['', 'Le guet ?', 'Les marchands ?', 'Le temple ?', 'La taverne ?', 'Les étrangers ?', 'Ton ouvrage ?', 'Ton bourg ?', 'Et moi ?']; // sujets après « Que penses-tu de… ? »
const INTRO = { wary: 'Ce que j\'en pense ? Ça dépend de quoi.', jovial: 'Demande ! Je ne me gêne jamais pour dire ce que je pense.', grim: 'Hm. De quoi ?',
  curious: 'Mon avis ? Volontiers. Et toi, tu me diras le tien.', proud: 'J\'ai un avis sur tout. Demande.', gentle: 'Je te dirai ce que j\'en pense, si ça peut t\'aider.' };
export function viewChoose(s, i, k) {
  if (k !== 'vw' && k !== 'home' && !/^v[wp]:\d+$/.test(k)) return null;
  const h = hash2D(i, s.day, k.length * 7 + (+k.slice(3) || 0)) >>> 0, tm = traitsOf(s, i).temper.k, V = (t) => voiced(s, i, t, h);
  if (k === 'vw') return { text: V(INTRO[tm] || 'De quoi veux-tu parler ?'), mode: 'views' };
  if (k === 'home') {
    const r = tellOf(s, i, 'home'); if (r.v !== 'tell') return { text: V(r.v === 'lie' ? 'Par là-bas, du côté des champs.' : 'Ça ne te regarde pas.') };
    const at = homeAt(s, i), t = homeLine(s, i), nm = 'Chez ' + personOf(s, i).first;
    if (at && !(s.pins || []).some((p) => p.x === at[0] && p.y === at[1])) addMapPin(s, at[0], at[1], 0, nm);
    return { text: V(t) + ' (marqué sur ta carte)' };
  }
  if (k.startsWith('vp:')) { const j = +k.slice(3); if (!free(s, i, s.playerIdx, 'others')) return { text: V('Je ne parle pas des gens dans leur dos.'), mode: 'views' }; return { text: V(personLine(s, i, j, undefined, h)), mode: 'views' }; }
  const t = +k.slice(3); if (t === VT.hero) return { text: V(heroLine(s, i, h)), mode: 'views' };
  const x = viewOf(s, i, t); if ((t === VT.king || t === VT.guard) && x.v < 0 && !free(s, i, s.playerIdx, 'others')) return { text: V(t === VT.king ? `Ce que je pense ${wordsOf(s, i).dK}, je le garde pour moi.` : 'Le guet ? Je n\'ai rien à en dire.'), mode: 'views' }; // on ne critique pas le pouvoir devant un inconnu
  return { text: V(sayView(s, i, t, h).line), mode: 'views' };
}

// Une fois par monde (sim_core.installSim, après installMemory et installReserve) : les crochets, idempotents.
export function installViews() {
  if (!cross.more.includes(crossView)) cross.more.push(crossView);
  barkOf.more = barkView;
  const prev = chatOf.more; if (!prev || !prev.vw) { const f = (s, a, b, h) => (prev ? prev(s, a, b, h) || [] : []).concat(chatViews(s, a, b, h)); f.vw = 1; chatOf.more = f; }
  installQuestHome();
  return true;
}
