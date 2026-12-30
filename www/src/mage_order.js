// www/src/mage_order.js — La magie, 5 : les trois ordres, leurs maîtres et ce qu'il en coûte (pur, 0 DOM/Three/aléa). Personne n'apprend seul :
//   le serment   un mage prend pour élève qui a sa confiance et lui porte l'offrande de son ordre ; il donne la première rune. Prêter serment à
//                l'un ferme la porte des autres : on ne sert pas le feu et l'eau. La Nuit ne se propose pas : il faut avoir vu un sorcier caché
//                se trahir, ou qu'il vous aime assez pour l'avouer ;
//   l'épreuve    le palier de Cercle ne s'achète plus : au deuxième cercle, lâcher trois fois un sort retenu sans qu'on vous le brise ; au
//                troisième, briser celui d'un autre mage (l'ancien exploit des trois rites compte toujours) ;
//   les runes    gravées par un mage de votre ordre contre du cristal et des cuivres ; les parchemins se vendent à tous. Un charlatan vend aussi,
//                moins cher, et une fois sur deux du papier qui ne fait que fumer ; dès Cercle 15, vous voyez la contrefaçon ;
//   la marque    chaque sort de la Nuit pèse sur l'âme et noircit les veines (ext.mrq, 0 à 9). Il rend plus fort, et il se voit ; il passe en dix jours ;
//   la loi       un sort lancé en ville où la magie est punie, un sort de la Nuit partout, un sort sur un passant : qui l'a vu le dira.
// Sauvegarde : ext.ord (serment), ext.trl [palier, réussites], ext.mrq, ext.fsc { sort: faux parchemins }, ext.vis (sorcier démasqué).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { D, discLevel, gateOpen, openGate, gainXp } from './disciplines.js';
import { takeLesson, lessonOffer, LESSON } from './masters.js';
import { memoChoices } from './interact_memo.js';
import { addOpinion } from './npc_bonds.js';
import { sway } from './soul.js';
import { commit as deed, witnesses } from './repute.js';
import { lawOf } from './laws.js';
import { placeOf, isSacred } from './odd_place.js';
import { foes } from './relations.js';
import { npcRole } from './npc_look.js';
import { fall } from './combat_body.js';
import { barterTrade } from './locations.js';
import { crowdAwe } from './sf_crowd.js';
import { SPELLS, SPELL_KEYS, ORDERS, CIRCLE_FR, MAGE, circleOf, orderOf, hiddenMage, charlatan, runeKey, scrollKey, spellsOf, markOf, runeWhy } from './spells.js';
import { pay, castSpell, breakSpell } from './spell_cast.js';
import { castOut } from './spell_out.js';

const FL = MATH_CAPS.FLAGS, A = {}, B = {}, O = {};
// offrande du serment ; estime qu'il faut (la Nuit : bien davantage) ; sorts retenus de l'épreuve ; prix d'un étranger à l'ordre, d'un charlatan ; part de faux ; œil du Cercle ; marque par sort, par jour ; à partir de quand elle se voit
export const ORDER_IN = Object.freeze({ gift: { f: ['ore_coal', 4, 'charbons'], e: ['salt', 3, 'mesures de sel'], n: ['bones', 3, 'os'] }, first: { f: 'spark', e: 'ice', n: 'dead' }, op: 20, dark: 55, holds: 3, far: 1.5, fake: 0.6, eye: 15, mark: 0.34, fade: 0.9, shows: 3 });
const ext = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 }), inv = (s, i) => ext(s, i).inv || (ext(s, i).inv = {});
const take = (s, i, k, n) => { const v = inv(s, i); v[k] = (v[k] | 0) - n; if (v[k] <= 0) delete v[k]; }, give = (s, i, k, n = 1) => { const v = inv(s, i); v[k] = (v[k] | 0) + n; };
const coin = (s, a, b, c) => { setNpc(s, a, { copper: getNpc(s, a, A).copper - c }); setNpc(s, b, { copper: Math.min(65535, getNpc(s, b, A).copper + c) }); };
const trust = (s, m, op) => { const e = s.ext[m] || {}; return !!e.follow || (e.op | 0) >= op || (op < 30 && (e.qs | 0) > 0) || e.spouse === s.playerIdx; };
const isMage = (s, m) => { const n = getNpc(s, m, O); return !(n.bitFlags & (FL.HOSTILE | FL.BEAST)) && n.bitFlags & FL.ALIVE && n.faction < 2 && circleOf(s, m) > 0; };
const open = (s, m) => orderOf(s, m) !== 'n' || (s.ext[m] || {}).vis || trust(s, m, ORDER_IN.dark); // un sorcier caché ne dit rien de lui

export const rivals = (s, m) => { const a = orderOf(s, s.playerIdx), b = orderOf(s, m); return !!a && !!b && a !== b; };
// Les sorts que m peut encore graver pour le héros (de son cercle, du serment commun).
export function runesFor(s, m) { const p = s.playerIdx, c = Math.min(circleOf(s, m), 3), v = inv(s, p); return SPELL_KEYS.filter((k) => SPELLS[k].rank <= c && !v[runeKey(k)] && !runeWhy(s, p, k)); }
const stock = (s, m) => (charlatan(s, m) ? SPELL_KEYS.filter((k, j) => SPELLS[k].rank < 3 && (hash2D(m, j + 40, s.seed) >>> 0) % 3 === 0) : SPELL_KEYS.filter((k) => SPELLS[k].rank <= circleOf(s, m) && (!SPELLS[k].ord || SPELLS[k].ord === orderOf(s, m)))).slice(0, 3);
const scrollPrice = (s, m, k) => Math.round(MAGE.scroll[SPELLS[k].rank] * (charlatan(s, m) ? ORDER_IN.fake : rivals(s, m) ? ORDER_IN.far : 1));
const forged = (s, m, k) => charlatan(s, m) && (hash2D(m * 7 + s.day, SPELL_KEYS.indexOf(k), s.seed) >>> 0) % 2 === 0;

export function mageChoices(s, m) {
  const p = s.playerIdx, L = [], fake = charlatan(s, m), mage = isMage(s, m); if (p < 0 || (!mage && !fake) || !open(s, m)) return null; const o = orderOf(s, p), q = orderOf(s, m), v = inv(s, p), c = getNpc(s, p, B).copper, low = true;
  if (mage && !o) L.push((s.wt || {}).oath === m ? { k: 'mo:swear', label: `Je prête serment à ${ORDERS[q].fr}.`, off: (v[ORDER_IN.gift[q][0]] | 0) < ORDER_IN.gift[q][1] } : { k: 'mo:oath', label: q === 'n' ? 'Je sais ce que tu es. Apprends-moi.' : 'Prends-moi pour élève.' });
  if (mage && o === q && o) { const r = runesFor(s, m)[0]; if (r) { const cr = SPELLS[r].rank, cu = MAGE.rune[cr]; L.push({ k: 'mo:rune:' + r, label: `Grave-moi la rune ${SPELLS[r].fr} (${cr} cristal${cr > 1 ? 'x' : ''}, ${cu} c)`, off: (v.crystal | 0) < cr || c < cu }); } if (needs(s) >= 0 && !(ext(s, p).trl && ext(s, p).trl[0] === needs(s))) L.push({ k: 'mo:trial', label: `Je veux le ${CIRCLE_FR[needs(s) + 2]}.` }); }
  for (const k of stock(s, m)) { const cu = scrollPrice(s, m, k), sees = fake && discLevel(s, p, D.CERCLE) >= ORDER_IN.eye && forged(s, m, k); L.push({ k: 'mo:sc:' + k, label: `Un parchemin de ${SPELLS[k].fr} (${cu} c)${sees ? ' · l\'encre est fausse' : ''}`, off: c < cu, low }); }
  return L.length ? L : null;
}
// Le palier de Cercle que le héros vient chercher : 0 (deuxième cercle) ou 1 (troisième) ; -1, pas encore l'heure.
export function needs(s) { const p = s.playerIdx, l = discLevel(s, p, D.CERCLE); return !gateOpen(s, p, D.CERCLE, 0) ? (l >= 25 - LESSON.near ? 0 : -1) : !gateOpen(s, p, D.CERCLE, 1) && l >= 50 - LESSON.near ? 1 : -1; }
function setTrial(s, g) { ext(s, s.playerIdx).trl = [g, 0]; return g ? 'Le troisième cercle ne s\'apprend pas, il se prend. Trouve un mage qui te veut du mal. Laisse-le charger son sort. Et brise-le.' : 'Tout le monde sait lâcher un sort. Moi, je veux te voir le tenir. Retiens-en un, lâche-le entier. Trois fois. Si on te le brise dans les mains, tu recommences.'; }

export function mageChoose(s, m, k) {
  if (!k.startsWith('mo:')) return null; const p = s.playerIdx, q = orderOf(s, m), v = inv(s, p), [, a, x] = k.split(':');
  if (a === 'oath' || a === 'swear') { if (!isMage(s, m)) return { text: 'Moi ? Je ne suis pas de ces gens-là.' }; if (orderOf(s, p)) return { text: 'Tu as déjà prêté serment. Une fois suffit pour une vie.' }; if (!trust(s, m, q === 'n' ? ORDER_IN.dark - 15 : ORDER_IN.op) && !(s.ext[m] || {}).vis) return { text: q === 'e' ? 'La Source ne se donne pas au premier venu. Rends service ici, et reviens.' : 'Je ne prends pas d\'inconnus près de mes flammes. Rends-toi utile, on en reparlera.' }; }
  const G = ORDER_IN.gift[q];
  if (a === 'oath') { (s.wt || (s.wt = {})).oath = m; return { text: `${{ f: 'La Braise éclaire et elle dévore. Qui la sert tourne le dos à la Source, et la Nuit ne lui ouvrira plus.', e: 'La Source apaise, elle porte, elle noie aussi. Qui la sert renonce au feu, et la Nuit ne lui ouvrira plus.', n: 'La Nuit donne plus que les autres, et elle se paie sur toi. Aucun temple ne te bénira plus. Les autres ordres te chasseront.' }[q]} Apporte-moi ${G[1]} ${G[2]}, et jure.` }; }
  if (a === 'swear') { if ((v[G[0]] | 0) < G[1]) return { text: `Il manque l'offrande : ${G[1]} ${G[2]}.` }; take(s, p, G[0], G[1]); ext(s, p).ord = q; give(s, p, runeKey(ORDER_IN.first[q])); addOpinion(s, m, 10); gainXp(s, p, D.CERCLE, 40); if (s.wt) delete s.wt.oath; s.events.push({ t: 'mage_oath', idx: p, by: m, o: q, sp: ORDER_IN.first[q], tick: s.tick }); return { text: `Te voilà ${ORDERS[q].de}. Prends cette rune : ${SPELLS[ORDER_IN.first[q]].fr}. Elle te durera plus longtemps que tes dents.` }; }
  if (a === 'trial') { const g = needs(s); return g < 0 ? { text: 'Pas encore. Pratique.' } : { text: setTrial(s, g) }; }
  if (a === 'rune') { const c = SPELLS[x]; if (!c || !runesFor(s, m).includes(x)) return { text: 'Celle-là, je ne peux pas.' }; const cu = MAGE.rune[c.rank]; if ((v.crystal | 0) < c.rank || getNpc(s, p, B).copper < cu) return { text: 'Il me faut le cristal, et mon salaire. Le cristal se trouve dans les mines du fond.' }; take(s, p, 'crystal', c.rank); coin(s, p, m, cu); give(s, p, runeKey(x)); s.events.push({ t: 'rune_cut', idx: p, by: m, sp: x, tick: s.tick }); return { text: `Elle est encore chaude. ${c.does}` }; }
  if (a === 'sc') { const c = SPELLS[x], cu = c ? scrollPrice(s, m, x) : 0; if (!c || !stock(s, m).includes(x)) return { text: 'Je n\'ai plus ça.' }; if (getNpc(s, p, B).copper < cu) return { text: 'Reviens avec de quoi payer.' }; coin(s, p, m, cu); give(s, p, scrollKey(x)); if (forged(s, m, x)) { const e = ext(s, p), F = e.fsc || (e.fsc = {}); F[x] = (F[x] | 0) + 1; } return { text: charlatan(s, m) ? 'Du premier choix, mon ami. Écrit de ma main sous la lune pleine.' : 'Lis-le d\'une traite, et regarde bien où. Il ne servira qu\'une fois.' }; }
  return null;
}
barterTrade.valueOf.sp = (k) => { const c = SPELLS[k.slice(3)]; return c ? (k[0] === 'r' ? MAGE.rune : MAGE.scroll)[c.rank] : 2; };
memoChoices.more.push(mageChoices); memoChoices.more.choose.push(mageChoose);

// Le palier du Cercle passe par l'épreuve ; un ordre rival n'enseigne rien.
lessonOffer.bar = (s, m, d) => d === D.CERCLE && (rivals(s, m) || !!(s.ext[s.playerIdx] || {}).trl);
takeLesson.trial = (s, m, o) => (o.d === D.CERCLE && o.gate === 0 && orderOf(s, s.playerIdx) ? setTrial(s, 0) : ''); // sans serment, on apprend les cercles tracés comme avant
function trialUp(s, i, g, ok) {
  const e = s.ext[i], T = e && e.trl; if (i !== s.playerIdx || !T || T[0] !== g) return; if (!ok) { if (T[1]) { T[1] = 0; s.events.push({ t: 'mage_trial', idx: i, g, n: 0, k: 'lost', tick: s.tick }); } return; }
  const need = g ? 1 : ORDER_IN.holds; T[1]++; s.events.push({ t: 'mage_trial', idx: i, g, n: T[1], need, k: T[1] >= need ? 'won' : 'on', tick: s.tick }); if (T[1] >= need) { delete e.trl; openGate(s, i, D.CERCLE, g); }
}

// La marque de la Nuit : elle monte à chaque sort, passe en dix jours.
pay.mark = (s, i) => { const e = ext(s, i); e.mrq = Math.min(MAGE.mark, Math.round(((e.mrq || 0) + ORDER_IN.mark) * 100) / 100); sway(s, i, 'dark'); };
export function markDay(s) { for (const i in s.ext) { const e = s.ext[i]; if (e && e.mrq) { e.mrq = Math.round(e.mrq * ORDER_IN.fade * 100) / 100; if (e.mrq < 0.3) delete e.mrq; } } }
// Un parchemin de charlatan : les faux partent au hasard de la pile.
castSpell.dud = (s, i, k, src) => { const e = s.ext[i], F = e && e.fsc; if (src !== 'scroll' || !F || !F[k]) return false; const left = ((e.inv || {})[scrollKey(k)] | 0) + 1; if (s.rng() * left >= F[k]) return false; if (!--F[k]) { delete F[k]; if (!Object.keys(F).length) delete e.fsc; } return true; };

// Qui a vu : la loi du lieu, le sacré, la Nuit. onto : un passant qui ne vous avait rien fait.
function judged(s, i, k, onto) {
  if (i !== s.playerIdx) return 0; const n = Object.assign({}, getNpc(s, i, A)), W = witnesses(s, n.gridX, n.gridY, i); if (!W.length) return 0; const P = placeOf(s, n.gridX, n.gridY, {}), dark = SPELLS[k].ord === 'n', holy = isSacred(P.k), L = P.town >= 0 && P.town < 100 ? lawOf(s, P.town, 'magic') : 1;
  if (!(onto || holy && dark || dark && L > 0 || L >= 2 && P.town >= 0)) return 0; deed(s, holy && dark ? 'sacrilege' : 'sorcery', n.gridX, n.gridY, { wit: W, town: P.town }); return 1;
}
castSpell.seen = (s, i, k, held = 0, ok = 0) => {
  const cb = s.combat, n = getNpc(s, i, A), e = s.ext[i] || {}; if (held && ok) trialUp(s, i, 0, true); if (i !== s.playerIdx && hiddenMage(s, i) && !e.vis) { e.vis = 1; s.events.push({ t: 'mage_unmask', idx: i, x: n.gridX, y: n.gridY, tick: s.tick }); }
  if (cb && !(cb.mgs || (cb.mgs = {}))[i]) { cb.mgs[i] = 1; crowdAwe(s, i, SPELLS[k].ord === 'n'); let wild = 1; for (let q = 0; q < cb.n; q++) { const j = cb.slots[q], m = getNpc(s, j, O); if (foes(s, i, j) && !(m.bitFlags & (FL.BEAST | FL.HOSTILE)) && m.faction < 2) wild = 0; } if (!wild || SPELLS[k].ord === 'n') judged(s, i, k, false); } // contre des loups ou des brigands, on ferme les yeux
};
breakSpell.seen = (s, a, d, n) => { if (n) trialUp(s, d, 0, false); trialUp(s, a, 1, true); };
castOut.seen = (s, i, k) => judged(s, i, k, false); castOut.wrong = (s, i, t, k) => judged(s, i, k, true);

// Un mage qui tombe laisse une rune à qui le fouille, une fois sur deux ; un adepte de la Nuit, souvent du cristal.
export function mageFalls(s, ev) {
  for (const e of ev) { if (e.t !== 'death' || !(e.idx >= 0) || e.idx === s.playerIdx) continue; const n = getNpc(s, e.idx, A); if (n.bitFlags & FL.BEAST || !circleOf(s, e.idx)) continue; const h = hash2D(e.idx, s.day, s.seed ^ 0x3a9e) >>> 0, L = spellsOf(s, e.idx).filter((q) => q.src === 'rune'), v = inv(s, e.idx); if (L.length && h % 2 === 0) v[runeKey(L[h % L.length].k)] = 1; else if (L.length) v[scrollKey(L[h % L.length].k)] = 1; if (npcRole(n, s.ext[e.idx]) === 'cultist' && h % 3) v.crystal = (v.crystal | 0) + 1; }
}
