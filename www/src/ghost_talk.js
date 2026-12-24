// www/src/ghost_talk.js — Ce que l'on fait avec un mort qui ne repose pas (pur) : l'écouter (qui il était, qui l'a tué, ce qu'il
// attend), prier pour lui, l'enterrer, payer le prix du sang à sa famille ; examiner une ruine et fouiller sous ses dalles.
// gameplay.findInteraction en tire le bouton d'action ; les fiches pour le fil des causes (ghostCauses) suivent la forme de causes.js.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { heroName } from './dynasty.js';
import { npcRole, deriveNpcLook } from './npc_look.js';
import { dropAt, findCorpse } from './ground.js';
import { addMapPin } from './explore.js';
import { coinText } from './money.js';
import { passTime } from './rest.js';
import { ghostsOf, liveGhosts, ruinGhostOf, appease, lootRuin, cacheTaken, seedOf, moodOfRec, G, ST, BIT } from './ghosts.js';
import { MOOD, moodWord, faithGain } from './ghost_mind.js';
import { placeOf } from './causes.js';
import { ruinAt, pastTale, GHOST_KIND as K, NEED, GHOST_FR } from './ruin_past.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
const JOB_FR = { guard: 'garde', farmer: 'paysan', smith: 'forgeron', merchant: 'marchand', priest: 'prêtre', hunter: 'chasseur', scout: 'éclaireur', scholar: 'lettré',
  beggar: 'mendiant', wanderer: 'vagabond', bandit: 'brigand', raider_bow: 'brigand', cultist: 'sectateur', warlord: 'chef de bande', child: 'enfant' };
const town = (id) => SETTLEMENTS.find((t) => t.id === id);
const cheb = (a, x, y) => Math.max(Math.abs(a.gridX - x), Math.abs(a.gridY - y));

export function ghostName(s, rec) {
  if (rec[G.SRC] >= 0) return heroName(s, rec[G.SRC]);
  const r = ruinGhostOf(s, rec); return r && r.spec ? r.spec.n : 'Un mort sans nom';
}
function who(s, rec) { // « Berthe, paysan de Gué-du-Moulin » / « Raoul, capitaine de la Tour de Pépin »
  const nm = ghostName(s, rec);
  if (rec[G.SRC] < 0) { const r = ruinGhostOf(s, rec); return r ? `${nm}, ${r.spec.role} de ${r.past.name}` : nm; }
  const e = s.ext[rec[G.SRC]] || {}, t = e.town !== undefined ? town(e.town) : null, job = JOB_FR[e.job] || JOB_FR[npcRole(getNpc(s, rec[G.SRC], N), e)] || 'voyageur';
  return t ? `${nm}, ${job} ${placeOf(t.name)}` : `${nm}, ${job}`;
}
export const bloodPrice = (s, rec) => Math.min(400, 40 + 15 * (rec[G.SRC] >= 0 ? getNpc(s, rec[G.SRC], N).level : 1));

// Ce que dit le mort quand on l'écoute : qui il était, comment il est mort, ce qu'il attend. Rien d'inventé hors de sa fiche.
export function ghostStory(s, rec) {
  const L = [`« Je suis ${who(s, rec)}. »`], ago = Math.max(1, s.day - rec[G.DAY]), by = rec[G.BY], b = rec[G.BITS];
  if (rec[G.SRC] < 0) { const r = ruinGhostOf(s, rec); if (r) L.push(`« ${r.past.name} ${r.past.how}, il y a ${r.past.ago} ans. »`); }
  else if (by >= 0 && !(b & BIT.BEAST)) L.push(`« ${by === s.playerIdx ? 'Tu m\'as tué' : heroName(s, by) + ' m\'a tué'} ici, il y a ${ago} jour${ago > 1 ? 's' : ''}. »`);
  else L.push(b & BIT.COLD ? `« Le froid m'a pris ici, il y a ${ago} jour${ago > 1 ? 's' : ''}. »` : `« Une bête m'a égorgé ici, il y a ${ago} jour${ago > 1 ? 's' : ''}. »`);
  const nd = rec[G.NEED], m = moodOfRec(s, rec);
  L.push(['« Ne crains rien. Je veille sur ceux qui passent. »', 'Son regard te traverse. Ses mots vont à quelqu\'un qui n\'est plus là.', '« Encore un vivant… Tu n\'aurais pas dû venir. »', '« Tous ceux qui s\'arrêtent ici y restent. »'][m]);
  if (nd === NEED.BURY) L.push(rec[G.KIND] === K.WARDEN ? '« Nos os sont restés sans tombe. Tant qu\'on ne nous aura pas enterrés, nul n\'entrera ici la nuit. »' : '« Mes os pourrissent sans tombe. Enterre-moi, et je partirai. »');
  else if (nd === NEED.PRAY) L.push('« Personne n\'a prié pour nous. Prie, et nous dormirons. »');
  else if (nd === NEED.AVENGE) { const e = s.ext[by] || {}, t = e.town !== undefined ? town(e.town) : null; L.push(`« ${heroName(s, by)} respire encore${t ? ', du côté de ' + t.name : ''}. Tant qu'il vit, je reste. »`); if (b & BIT.LINE) L.push('« Je suis de ton sang. Venge-moi. »'); }
  else if (nd === NEED.ATONE) L.push(`« Paie aux miens le prix du sang, ${coinText(bloodPrice(s, rec))}, ou je ne te lâcherai pas. »`);
  return L;
}

function act(s, rec, label, menu, d, at) { // at : où il se tient (son corps errant), sinon ses os
  return { kind: 'ghost', gid: rec[G.ID], label, x: at ? at.gridX : rec[G.X], y: at ? at.gridY : rec[G.Y], dist: d, menu, text: `${GHOST_FR[rec[G.KIND]]} ${moodWord(moodOfRec(s, rec), rec[G.KIND] === K.WAILING || rec[G.KIND] === K.LOST)} : ${ghostName(s, rec)}` };
}
// Action de proximité : un mort apparu à 2 cases, des restes à enterrer sous les pieds, une cache sous les dalles. null sinon.
export function findGhostAction(s, p) {
  let rec = null, d = 3, at = null;
  for (const [i, r] of liveGhosts(s)) { const n = getNpc(s, i, N), e = cheb(p, n.gridX, n.gridY); if (e < d && !(n.bitFlags & FL.ALIVE) && (s.ext[i] || {}).gv) { d = e; rec = r; at = { gridX: n.gridX, gridY: n.gridY }; } } // le plus proche que tu discernes, s'il ne se dresse pas contre toi
  if (rec) {
    const m = [{ k: 'listen', label: 'Écouter' }], nd = rec[G.NEED];
    if (nd === NEED.PRAY) { const i = rec[G.SLOT]; m.push({ k: 'pray', label: deriveNpcLook.sexOf(getNpc(s, i, N), s.ext[i]) ? 'Prier pour elle' : 'Prier pour lui' }); }
    if (nd === NEED.BURY && cheb(p, rec[G.X], rec[G.Y]) <= 3) m.push({ k: 'bury', label: 'Enterrer ses restes' });
    if (nd === NEED.ATONE) m.push({ k: 'pay', label: `Payer le prix du sang (${coinText(bloodPrice(s, rec))})` });
    return act(s, rec, ghostName(s, rec), m, d, at);
  }
  for (const rec of ghostsOf(s).g) {
    if (rec[G.NEED] !== NEED.BURY || cheb(p, rec[G.X], rec[G.Y]) > 1) continue;
    if (rec[G.ST] === ST.CORPSE && (rec[G.SRC] < 0 || findCorpse(s, p))) continue; // on le fouille d'abord, on l'enterre ensuite
    return act(s, rec, rec[G.ST] === ST.CORPSE ? 'Enterrer le corps' : 'Enterrer les restes', [{ k: 'bury', label: 'Enterrer' }], cheb(p, rec[G.X], rec[G.Y]));
  }
  const r = ruinAt(seedOf(s), p.gridX, p.gridY);
  if (r && !cacheTaken(s, r.id) && cheb(p, r.cache.x, r.cache.y) <= 1) return { kind: 'ghost', ruin: r.id, label: 'Fouiller sous les dalles', x: r.cache.x, y: r.cache.y, dist: 1, menu: [{ k: 'dig', label: 'Desceller la dalle' }] };
  return null;
}
findGhostAction.ruin = (s, p) => { const r = ruinAt(seedOf(s), p.gridX, p.gridY); return r ? { kind: 'ghost', ruin: r.id, label: 'Examiner les ruines', x: r.x, y: r.y, dist: 2, menu: [{ k: 'look', label: 'Examiner' }] } : null; };

const done = (s, i, rec, how, text) => { s.events.push({ t: 'ghost_act', how, idx: i, x: rec ? rec[G.X] : 0, y: rec ? rec[G.Y] : 0, tick: s.tick }); return { ok: true, text }; };
// Exécute le geste choisi (opt) ; retourne { ok, text } pour le toast.
export function useGhost(s, i, it, opt) {
  opt = opt || (it.menu && it.menu[0] && it.menu[0].k) || 'listen';
  const p = getNpc(s, i, P);
  if (opt === 'look' || opt === 'dig') {
    const r = ruinAt(seedOf(s), p.gridX, p.gridY); if (!r) return { ok: false, text: 'Rien que des pierres.' };
    if (opt === 'look') { if (!(s.pins || []).some((q) => q.x === r.x && q.y === r.y)) addMapPin(s, r.x, r.y, r.ghosts.length ? 1 : 0, r.name); return done(s, i, null, 'look', pastTale(r).join(' ')); }
    const items = lootRuin(s, r); if (!items) return { ok: false, text: 'La dalle a déjà été descellée.' };
    dropAt(s, r.cache.x, r.cache.y, items, { title: 'Cache de ' + r.name });
    const angry = ghostsOf(s).g.some((q) => q[G.KEY].startsWith(r.id + ':') && q[G.KIND] === K.REVENANT && moodOfRec(s, q) !== MOOD.KIND);
    return done(s, i, null, 'dig', 'Sous une dalle descellée, un coffret.' + (angry ? ' Derrière toi, quelque chose a vu ton geste.' : ''));
  }
  const rec = it.gid !== undefined ? ghostsOf(s).g.find((q) => q[G.ID] === it.gid) : null; if (!rec) return { ok: false, text: 'Il n\'y a plus personne.' };
  const nm = ghostName(s, rec);
  if (opt === 'listen') {
    const first = !(rec[G.BITS] & BIT.KNOWN), rg = ruinGhostOf(s, rec), L = ghostStory(s, rec); rec[G.BITS] |= BIT.KNOWN; addMapPin(s, rec[G.X], rec[G.Y], 1, nm);
    if (first && moodOfRec(s, rec) === MOOD.KIND) { // un mort bienveillant donne ce qu'il sait : la cache de son lieu, un peu de courage
      setNpc(s, i, { moral: Math.min(255, p.moral + 6) });
      if (rg && !cacheTaken(s, rg.past.id)) { addMapPin(s, rg.past.cache.x, rg.past.cache.y, 0, 'Cache de ' + rg.past.name); L.push('« Sous une dalle, il reste ce que nous avions caché. Prends-le, ça ne sert plus à personne. »'); }
    }
    return done(s, i, rec, 'listen', L.join(' '));
  }
  if (opt === 'pray') {
    passTime(s, 15); faithGain(s, i, 2); // prier pour les morts ouvre les yeux sur eux
    if (rec[G.NEED] !== NEED.PRAY) { rec[G.WRATH] = Math.max(0, rec[G.WRATH] - 10); return done(s, i, rec, 'pray', `Ta prière ne suffit pas à ${nm}. ${ghostStory(s, rec).slice(-1)[0]}`); }
    appease(s, rec, 'pray'); return done(s, i, rec, 'pray', `Tu pries longtemps pour ${nm}. La silhouette se courbe, puis s'efface. Elle repose.`);
  }
  if (opt === 'bury') {
    if (rec[G.NEED] !== NEED.BURY) return { ok: false, text: ghostStory(s, rec).slice(-1)[0] };
    passTime(s, rec[G.ST] === ST.CORPSE ? 40 : 30); appease(s, rec, 'bury'); faithGain(s, i, 3);
    return done(s, i, rec, 'bury', rec[G.ST] === ST.CORPSE ? `Tu creuses une fosse et y couches ${nm}. Il ne reviendra pas.` : `Tu rassembles les os de ${nm} et les mets en terre, sous un tas de pierres. Il repose.`);
  }
  if (opt === 'pay') {
    const price = bloodPrice(s, rec); if (p.copper < price) return { ok: false, text: `Il te faut ${coinText(price)} pour le prix du sang.` };
    setNpc(s, i, { copper: p.copper - price });
    const e = s.ext[rec[G.SRC]] || {}; let kin = -1;
    for (let j = 0; j < s.npcCount && kin < 0; j++) { const x = s.ext[j]; if (j !== rec[G.SRC] && x && e.fam && x.fam === e.fam && x.town === e.town && getNpc(s, j, N).bitFlags & FL.ALIVE) kin = j; }
    if (kin >= 0) setNpc(s, kin, { copper: getNpc(s, kin, N).copper + price });
    appease(s, rec, 'atone'); return done(s, i, rec, 'pay', `Tu laisses ${coinText(price)} ${kin >= 0 ? 'à ' + heroName(s, kin) + ', des siens' : 'au tronc des pauvres'}. ${nm} baisse la tête et s'efface.`);
  }
  return { ok: false, text: '' };
}

// Fiches au format du fil des causes (causes.js : { id, kind, sp, n, x, y, where, since, why, doing, harm, origin, line }).
export function ghostCauses(s) {
  return ghostsOf(s).g.map((rec) => {
    const nm = ghostName(s, rec), rg = rec[G.SRC] < 0 ? ruinGhostOf(s, rec) : null, hot = rec[G.SLOT] >= 0 && getNpc(s, rec[G.SLOT], N).bitFlags & FL.ALIVE;
    const why = rg ? `mort quand ${rg.past.name} ${rg.past.how}` : rec[G.BY] >= 0 && !(rec[G.BITS] & BIT.BEAST) ? `tué par ${heroName(s, rec[G.BY])}` : rec[G.BITS] & BIT.COLD ? 'mort de froid' : 'tué par une bête';
    const m = moodOfRec(s, rec), doing = m === MOOD.MURDER ? 'tue qui entre dans son périmètre' : ['attend une tombe', 'attend une prière', 'attend d\'être vengé', 'attend le prix du sang'][rec[G.NEED]];
    return { id: 'g' + rec[G.ID], kind: 'ghost', sp: 'ghost', n: 1, x: rec[G.X], y: rec[G.Y], where: rg ? rg.past.name : '', since: rec[G.DAY], why, doing,
      harm: hot || m === MOOD.MURDER ? 3 : m === MOOD.MEAN || rec[G.KIND] === K.WARDEN || rec[G.NEED] === NEED.ATONE ? 2 : 0, mood: m, origin: rg ? 'ruine' : 'mort de la partie', line: `${GHOST_FR[rec[G.KIND]]} : ${nm}, ${why} ; il ${doing}.` };
  });
}
