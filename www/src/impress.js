// www/src/impress.js — Le premier regard d'un être sur un autre (pur, 0 DOM/Three/aléa). Ce que j dégage (presence.js) est jugé selon
// qui regarde (i) : son tempérament (hero_traits), son métier, sa propre mise, sa force, son rang, son bourg, ce qui les lie déjà.
// Le fier méprise la crasse et les haillons ; le doux plaint le maigre et le blessé ; le marchand respecte l'étoffe fine et se méfie du
// va-nu-pieds ; le forgeron lit l'arme (d'un maître, du fer de chez nous, de bronze, sa propre lame !) ; le soldat respecte la carrure
// et l'agilité, le lettré le savoir ; le brigand envie le riche et hait la livrée du roi ; le pauvre envie qui a, le mendiant espère ;
// l'enfant admire la force. Plus on se connaît, moins l'apparence compte (le lien, lui, colore tout). Cinq élans : like (sympathie),
// resp (respect), fear (crainte), envy (envie), scorn (mépris) ; score -100..100 ; k = l'élan qui domine ('' si rien ne frappe) ;
// why = les raisons [code, élan, poids] des plus fortes aux plus faibles. Même règle pour le héros et pour chaque habitant.
// Peur, fierté et courage (mettle.js) se lisent aussi ; les actes et la renommée aussi (impress_deeds.js). Transitoire : s._im (par paire, à 10 minutes près), jamais sauvegardé.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { presenceOf } from './presence.js';
import { traitsOf } from './hero_traits.js';
import { opinionOf, bondOf } from './npc_bonds.js';
import { deedsLook } from './impress_deeds.js';
import { mettleOf, METTLE } from './mettle.js';

const FL = MATH_CAPS.FLAGS, N = {}, M = {};
// react : élan qui fait réagir ; strong : élan qui change l'accueil ; known : poids de l'apparence quand on se connaît ; royal : pièce aux armes du roi
export const IMP = Object.freeze({ react: 26, strong: 40, known: 0.55, kin: 0.35, royal: 11 });
export const AXES = Object.freeze(['like', 'resp', 'fear', 'envy', 'scorn']);
const FIGHT = /^(guard|watch|soldier|warlord|bandit|raider_bow|scout|hunter|prince|king)$/, LAW = /^(guard|watch|soldier|king|prince)$/, OUTLAW = /^(bandit|raider_bow|warlord|cultist)$/;
const WORK = /^(smith|miner|farmer|peasant|logger|mason|groom|fisher|carter|hunter|beggar|bandit|raider_bow|child|butcher|tanner)$/;
const FUSSY = /^(priest|merchant|mayor|king|consort|prince|dowager|scholar|innkeeper)$/, TRADER = /^(merchant|innkeeper)$/, LEARN = /^(scholar|priest|mage|herbalist|mayor|dowager)$/;

// Ce qui compte pour i quand il regarde quelqu'un.
export function tasteOf(s, i) {
  const n = getNpc(s, i, M), P = presenceOf(s, i) || {}, T = traitsOf(s, i).temper.k, r = P.role || '', t = P.trade || r, child = (n.ageLife & 7) < 3;
  const outlaw = OUTLAW.test(r) || !!(n.bitFlags & FL.HOSTILE);
  return { i, T, r, t, child, outlaw, me: !!(n.bitFlags & FL.PLAYER), law: LAW.test(r) || LAW.test(t), fight: FIGHT.test(r) || FIGHT.test(t) || T === 'bold' || T === 'hot',
    work: WORK.test(r) || WORK.test(t), fussy: FUSSY.test(r) || FUSSY.test(t) || T === 'proud', trader: TRADER.test(r) || TRADER.test(t), smith: t === 'smith' || r === 'smith',
    learned: LEARN.test(r) || LEARN.test(t) || T === 'curious' || T === 'dreamy', soft: T === 'gentle' || T === 'pious' || T === 'loyal' || r === 'priest' || t === 'herbalist',
    pious: T === 'pious' || r === 'priest', proud: T === 'proud' || (P.status || 0) >= 0.7, envious: T === 'hot' || T === 'greedy' || T === 'sly' || T === 'grim' || outlaw || (P.w || 0) <= 0.3,
    beggar: r === 'beggar' || t === 'beggar', w: P.w || 0.3, might: P.might || 0, status: P.status || 0.2, town: P.town ?? -1 };
}

// Ce que i pense de j au premier regard (objet neuf, mis en cache à 10 minutes près). null si l'un des deux est une bête.
export function impressOf(s, i, j) {
  if (i === j || i < 0 || j < 0) return null;
  const C = s._im || (s._im = new Map()), key = i * 8192 + j, hr = ((s.day | 0) * 144 + ((s.minute / 10) | 0)), c = C.get(key);
  const P = presenceOf(s, j); if (!P) return null;
  const tk = `${hr}:${s._pz && s._pz.get(j) ? s._pz.get(j).k : ''}:${(s.ext[i] && s.ext[i].op) | 0}`;
  if (c && c.tk === tk) return c.I;
  const n = getNpc(s, i, N); if (n.bitFlags & FL.BEAST) return null;
  const I = judgeLook(s, i, j, tasteOf(s, i), P);
  if (C.size > 8192) C.clear();
  C.set(key, { tk, I });
  return I;
}

function judgeLook(s, i, j, t, P) {
  const I = { like: 0, resp: 0, fear: 0, envy: 0, scorn: 0, score: 0, k: '', why: [], i, j }, R = new Map();
  const [halo, knows, kin] = bond(s, i, j), wt = kin ? IMP.kin : knows ? IMP.known : 1; I.kn = knows;
  const add = (code, ax, v, raw = false) => { if (!(v > 0)) return; const x = raw ? v : v * wt; I[ax] += x; const r = R.get(code); if (!r || r[2] < x) R.set(code, [code, ax, x]); };
  const dw = P.w - t.w;
  // La mise : richesse.
  if (P.w >= 0.6) {
    add('rich', 'resp', 22 * (P.w - 0.5) * (t.trader ? 1.6 : t.child ? 0.5 : 1));
    if (t.beggar) add('rich', 'like', 25);
    else if (t.outlaw) add('rich', 'envy', 35 * P.w);
    else if (t.envious && dw > 0.25) add('rich', 'envy', 30 * dw);
    if (t.pious && P.w >= 0.85) add('rich', 'scorn', 8);
  } else if (P.w <= 0.3) {
    const low = 0.35 - P.w;
    if (t.proud || t.trader || t.status >= 0.6) add('poor', 'scorn', 50 * low * (t.proud ? 1.3 : 1)); // le fier, le marchand, les grands
    if (t.soft) add('poor', 'like', 14); else if (t.work && t.w <= 0.4) add('poor', 'like', 6);
  }
  // Propreté, état, accord, texture.
  const d = P.dirt - 0.35 - (t.work ? 0.35 : 0) - (t.child ? 0.25 : 0);
  if (d > 0) add('dirt', 'scorn', 60 * d * (t.fussy ? 1.5 : t.soft ? 0.6 : 1)); // le cœur doux passe sur la crasse
  else if (P.dirt <= 0.12 && !t.work) { add('clean', 'like', 5); add('clean', 'resp', 5); }
  if (P.wear >= 0.4) { if (t.proud || t.trader) add('rags', 'scorn', 16 * P.wear); if (t.soft) add('rags', 'like', 8); }
  if (P.suit && P.suit === suitOf(s, i)) add('suit', 'like', 12);
  else if (P.acc >= 0.85 && P.w >= 0.4) add('acc', 'like', t.trader || t.proud || t.T === 'jovial' || t.learned ? 10 : 5);
  else if (P.acc <= 0.55) add('clash', 'scorn', 25 * (0.6 - P.acc) * (t.T === 'jovial' || t.proud || t.trader ? 1.6 : 1));
  if (P.fine >= 0.7) { add('fine', 'resp', 18 * (P.fine - 0.5) * (t.trader ? 2 : 1)); if (t.w <= 0.3 && !t.child) add('fine', 'envy', 8); }
  else if (P.fine <= 0.15 && (t.proud || t.trader)) add('coarse', 'scorn', 5);
  // L'arme et sa provenance.
  arms(t, P, add, j);
  // Le corps.
  if (P.build === 'fit') { if (t.fight || /farmer|logger|miner/.test(t.t)) add('fit', 'resp', 9); if (!t.child) add('fit', 'like', 6); }
  else if (P.build === 'fat') { if (t.T === 'jovial' || t.T === 'greedy') add('fat', 'like', 6); else if (t.proud || t.fight) add('fat', 'scorn', 6); }
  else if (P.build === 'thin') { if (t.soft) add('thin', 'like', 6); else if (t.proud) add('thin', 'scorn', 3); }
  if (P.scar) { if (t.fight || t.outlaw) add('scar', 'resp', 7); else add('scar', 'fear', 6); }
  if (P.hurt) { if (t.soft) add('hurt', 'like', 12); else if (t.outlaw) add('hurt', 'envy', 10); else add('hurt', 'fear', 3); }
  if (P.blood) { if (t.law) add('blood', 'scorn', 14); else if (!t.outlaw) add('blood', 'fear', 22); }
  if (P.age >= 4 && (t.child || t.pious)) add('old', 'resp', 5);
  if (P.unkempt >= 0.35 && (t.fussy || t.trader)) add('unkempt', 'scorn', 14 * P.unkempt);
  if (P.drunk) { if (t.pious) add('drunk', 'scorn', 14); else if (t.T === 'jovial' || t.r === 'innkeeper') add('drunk', 'like', 6); }
  // Peur, fierté, courage : ce qui se lit sur lui (mettle.js), et ce que la peur de i fait voir.
  const Mj = mettleOf(s, j, P.role), Mi = mettleOf(s, i, t.r);
  if (Mj.k === 'afraid') { if (t.outlaw) add('afraid', 'envy', 30 * Mj.fear); else if (t.proud || t.fight) add('afraid', 'scorn', 18 * Mj.fear); else if (t.soft || t.child) add('afraid', 'like', 10); }
  if (Mj.pride >= METTLE.pride) { if (t.proud || t.T === 'hot') add('proud', 'scorn', 14 * Mj.pride); else if (t.soft) add('proud', 'scorn', 5); else add('proud', 'resp', 8 * Mj.pride); }
  if (Mj.grit >= METTLE.grit) { add('brave', t.child ? 'like' : 'resp', (t.fight || t.outlaw ? 18 : 9) * Mj.grit); if (Mi.fear >= METTLE.fear) add('brave', 'like', 12); }
  else if (Mj.grit <= 0.2 && Mj.k !== 'afraid' && (t.proud || t.fight)) add('meek', 'scorn', 8);
  if (Mi.fear >= METTLE.fear && P.might > 0.35) add('might', 'fear', 16 * Mi.fear);
  // Ce qu'il dégage.
  const rel = P.might - t.might;
  if (t.fight || t.child) add('might', t.child ? 'like' : 'resp', 22 * P.might);
  if (rel > 0.2 && (t.T === 'hot' || t.T === 'proud' || t.T === 'bold')) add('might', 'envy', 14 * rel);
  else if (rel > 0.15 && !t.fight) add('might', 'fear', 22 * rel * (t.T === 'bold' ? 0.4 : t.T === 'wary' || t.T === 'gentle' ? 1.4 : 1));
  add('charm', P.charm >= 0.4 ? 'like' : 'scorn', 26 * Math.abs(P.charm - 0.4) * (P.charm >= 0.4 ? 1 : 0.5)); if (P.charm > 0.55) add('charm', 'resp', 10 * (P.charm - 0.4));
  if (t.learned) add('lore', 'resp', 22 * P.lore); else if (P.lore > 0.5) add('lore', 'resp', 7 * P.lore);
  if (P.lore > 0.5 && t.pious && /mage|cultist/.test(P.trade + P.role)) add('lore', 'fear', 12);
  if (t.fight || /hunter|scout/.test(t.t) || t.T === 'bold') add('agile', 'resp', 16 * P.agile); else if (t.child || t.T === 'jovial') add('agile', 'like', 7 * P.agile);
  const ds = P.status - t.status;
  if (t.outlaw) { if (P.status >= 0.7) add('status', 'envy', 22); }
  else if (ds > 0) add('status', 'resp', 34 * ds);
  if (ds < -0.15 && t.proud && !t.child) add('beneath', 'scorn', 22 * -ds);
  if (ds > 0.2 && t.T === 'hot') add('status', 'envy', 10 * ds);
  if (P.sh === IMP.royal) { if (t.outlaw) add('livery', 'scorn', 18); else if (!t.law) add('livery', 'resp', 8); }
  if (P.role === 'guard' && P.town >= 0 && P.town === t.town && !t.outlaw) add('ours', 'like', 8);
  else if (P.town >= 0 && P.town === t.town && !kin) add('town', 'like', 4);
  if (P.warm > 0.1) add('warm', 'like', 18 * P.warm); else if (P.warm < -0.1) add('cold', 'scorn', 10 * -P.warm);
  if (P.dread > 0.2) add('dread', t.outlaw ? 'resp' : 'fear', 28 * (P.dread - 0.1) * (t.fight ? 0.45 : 1));
  I.ap = Math.max(-100, Math.min(100, Math.round(I.like + 0.6 * I.resp - I.scorn - 0.5 * I.envy - 0.4 * I.fear))); // l'apparence seule (pour affOf : les actes et les liens y sont déjà)
  deedsLook(s, i, j, t, P, add); // renommée, surnom connu, actes vus ou entendus, main d'un connaisseur (impress_deeds.js)
  // Ce qui les lie déjà colore tout (pas pondéré par la connaissance).
  if (halo > 0) { add('kin', 'like', halo * 0.45, true); I.scorn *= 0.6; I.envy *= 0.75; } else if (halo < 0) add('kin', 'scorn', -halo * 0.3, true);
  for (const a of AXES) I[a] = Math.round(Math.min(100, I[a]));
  I.score = Math.max(-100, Math.min(100, Math.round(I.like + 0.6 * I.resp - I.scorn - 0.5 * I.envy - 0.4 * I.fear)));
  let best = ''; for (const a of AXES) if (I[a] >= IMP.react && (!best || I[a] > I[best])) best = a;
  I.k = best;
  I.why = [...R.values()].sort((a, b) => b[2] - a[2]).slice(0, 4).map((r) => [r[0], r[1], Math.round(r[2])]);
  return I;
}

// L'arme portée : crainte des gens paisibles, respect des gens d'armes ; sa provenance lue par qui s'y connaît.
function arms(t, P, add, j) {
  if (P.arm === 3) { if (t.fight) add('drawn', 'resp', 6); else add('drawn', 'fear', t.child ? 34 : 26); }
  else if (P.arm === 2) {
    if (t.fight || t.outlaw) add('armed', 'resp', 8);
    else if (t.pious || t.T === 'gentle') add('armed', 'scorn', 5);
    else add('armed', 'fear', (t.child ? 14 : 9) * (t.T === 'bold' || t.T === 'proud' ? 0.3 : t.T === 'stoic' || t.T === 'grim' ? 0.6 : 1));
    if (t.law && !(P.sh || P.suit)) add('armed', 'fear', 5); // le guet garde à l'œil l'étranger armé
  }
  if (P.arm < 2 || !P.wsrc) return;
  const eye = t.smith ? 1 : t.fight || t.outlaw ? 0.6 : 0.3;
  if (P.wmk === t.i && t.i >= 0 && P.wmk !== j) { add('mine', 'like', 28, true); add('mine', 'resp', 10, true); return; } // sa propre lame au côté d'un autre
  if (P.wsrc === 'master') add('master', 'resp', 20 * eye);
  else if (P.wsrc === 'fine') add('fine_w', 'resp', 12 * eye);
  else if (P.wsrc === 'crude') add('crude', 'scorn', 12 * eye);
  else if (P.wsrc === 'self' && t.smith) add('self', 'resp', 10);
  else if (P.wsrc === 'spoil') { if (t.law) add('spoil', 'scorn', 12); else if (t.outlaw) add('spoil', 'like', 6); else add('spoil', 'fear', 9); }
  else if (P.wsrc === 'royal' && t.outlaw) add('royal', 'scorn', 10);
  if (P.wtown >= 0 && P.wtown === t.town && P.wsrc !== 'spoil') add('home', 'like', t.smith ? 10 : 5);
}

// Ce que i sait déjà de j : [lien -100..100, se connaissent, sont du même sang].
function bond(s, i, j) {
  if (j === s.playerIdx) { const e = s.ext[i]; return [opinionOf(s, i), !!e && e.op !== undefined, !!e && !!e.follow]; }
  if (i === s.playerIdx) return [0, false, false];
  const b = bondOf(s, i, j); return [b === 'kin' ? 60 : b === 'friend' ? 40 : b === 'rival' ? -30 : 0, b !== 'stranger', b === 'kin'];
}
const suitOf = (s, i) => { const P = presenceOf(s, i); return P ? P.suit : ''; };
// Élan d'affinité pour mind_will.affOf (a pour b) : l'apparence pèse sur les inconnus seulement.
export const lookAff = (s, a, b) => { const I = impressOf(s, a, b); return I && !I.kn ? Math.round(I.ap * 0.15) : 0; }; // entre voisins, l'habitude l'emporte sur la mine
// Ce que la cour gagne au regard de b sur le prétendant a (family.courtNpc) : -2..+2.
export const lookCourt = (s, b, a) => { const I = impressOf(s, b, a); if (!I) return 0; return I.like >= 45 ? 2 : I.like >= 25 ? 1 : I.scorn >= 45 ? -2 : I.scorn >= 25 ? -1 : 0; };
