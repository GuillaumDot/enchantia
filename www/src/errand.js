// www/src/errand.js — Pourquoi est-il en ville ? (pur, 0 DOM/Three/aléa). Personne n'y est par hasard : le chasseur aguerri descend de
// son camp parce qu'il veut une lame du meilleur forgeron du royaume, ou vendre ses trophées au collectionneur de la capitale, ou
// apprendre la magie chez le maître mage ; il en a les moyens (sa bourse), il dort à l'auberge du bourg et rentre quand c'est fait.
// Ce qui attire en ville se lit dans le monde : le forgeron le plus aguerri dont la forge tourne, le marchand le plus riche de la
// capitale (il collectionne les armes), le mage le plus savant d'un bourg. drawsOf(s, bourg) le dit ; whyHere(s, i) pour les dialogues.
// État : ext.er = [genre, cible, jour de fin, travail d'avant x, y, foyer d'avant x, y] ; l'arme achetée est la vraie (ext.gear).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { townOf, townPay } from './economy.js';
import { CROWN, alive } from './crown.js';
import { tradeOf, tradeRuns } from './livelihood.js';

const FL = MATH_CAPS.FLAGS, N = {}, K = {};
export const ERRAND = Object.freeze({ buy: 28, lesson: 12, trophy: 15, days: 2, inn: 2, lvl: 6, max: 2 });
export const ERRAND_FR = Object.freeze({ buy: 'acheter une lame chez le meilleur forgeron du royaume', sell: 'vendre ses trophées au collectionneur', study: 'apprendre la magie chez le maître mage' });
const KINDS = ['buy', 'sell', 'study'];
const W = ['sword', 'axe', 'spear', 'bow'];

// Ce qui attire en ville, pour tout le royaume : { smith, collector, mage } (index d'habitant, -1 si personne) et leur bourg.
export function drawsOf(s) {
  const wt = s.wt || (s.wt = {}); if (wt.dr && wt.dr.d === s.day) return wt.dr;
  const out = { d: s.day, smith: -1, collector: -1, mage: -1 }; let bs = 0, bc = 0, bm = 0;
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || e.town === undefined || e.site !== undefined || e.er || !alive(s, i)) continue;
    const n = getNpc(s, i, N); if (n.bitFlags & (FL.HOSTILE | FL.BEAST)) continue; const k = tradeOf(s, i, n, e);
    if (k === 'smith' && n.level > bs && tradeRuns(s, k, e.town) === 1) { bs = n.level; out.smith = i; }
    if (k === 'merchant' && e.town === CROWN.seat && n.copper > bc) { bc = n.copper; out.collector = i; }
    if (k === 'mage' && n.level > bm) { bm = n.level; out.mage = i; }
  }
  return (wt.dr = out);
}
const target = (D, k) => (k === 'buy' ? D.smith : k === 'sell' ? D.collector : D.mage);
function innOf(T) { const l = (T.lots || []).find((q) => /^tavern/.test(q.loc || q.shop || '')); return l ? l.door : [Math.round(T.x), Math.round(T.y) + 2]; }

// Chaque matin (realm.js) : les retours (achat fait, leçon prise, trophées vendus), puis au plus deux départs. Retourne les départs.
export function stepErrandsDay(s) {
  let gone = 0; const D = drawsOf(s);
  for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (e && e.er && s.day >= e.er[2]) finish(s, i, e); }
  for (let i = 0; i < s.npcCount && gone < ERRAND.max; i++) {
    const e = s.ext[i]; if (!e || e.er || e.follow || e.unit !== undefined || !alive(s, i)) continue;
    const n = getNpc(s, i, N); if (n.bitFlags & (FL.HOSTILE | FL.BEAST | FL.PLAYER) || (n.ageLife & 7) < 3 || n.level < ERRAND.lvl) continue;
    const k = tradeOf(s, i, n, e); if (k !== 'hunter' && k !== 'site' && k !== 'scout') continue;
    if ((hash2D(i, s.day, 0xe44) >>> 0) % 9) continue; // chacun a sa saison pour descendre en ville
    const kind = KINDS[(hash2D(i, s.day, 0xe45) >>> 0) % 3], t = target(D, kind), cost = kind === 'buy' ? ERRAND.buy : kind === 'study' ? ERRAND.lesson * ERRAND.days : 0;
    if (t < 0 || n.copper < cost + ERRAND.inn * ERRAND.days || (kind === 'sell' && getNpc(s, t, K).copper < ERRAND.trophy * 2) || (kind === 'study' && (e.spells || {}).bolt_fire)) continue;
    const te = s.ext[t], T = SETTLEMENTS[te.town], w = te.work || [T.x, T.y], inn = innOf(T);
    e.er = [kind, t, s.day + ERRAND.days, ...(e.work || [n.gridX, n.gridY]), ...(e.home || [n.gridX, n.gridY])];
    e.work = [w[0] + 1, w[1] + 1]; e.home = inn; if (s.rt) s.rt[i] = null;
    s.events.push({ t: 'errand', idx: i, why: kind, town: T.id, to: t, tick: s.tick }); gone++;
  }
  return gone;
}

function finish(s, i, e) { // ce qu'il est venu chercher, s'il l'obtient : la bourse paie le vrai vendeur ; puis il rentre
  const [kind, t] = e.er, n = getNpc(s, i, N), ok = alive(s, t), T = SETTLEMENTS[(s.ext[t] || e).town] || SETTLEMENTS[0], te = s.ext[t];
  let paid = Math.min(n.copper, ERRAND.inn * ERRAND.days); townPay(s, T.id, paid); // l'auberge
  if (ok && kind === 'buy' && n.copper - paid >= ERRAND.buy) { const m = getNpc(s, t, K).level >= 9 ? 'steel' : 'iron', base = (String(e.gear && e.gear.weapon || '').split('_')[0]); (e.gear || (e.gear = {})).weapon = (W.includes(base) ? base : W[i % W.length]) + '_' + m; setNpc(s, t, { copper: getNpc(s, t, K).copper + ERRAND.buy }); paid += ERRAND.buy; }
  if (ok && kind === 'sell') { const c = Math.min(ERRAND.trophy, getNpc(s, t, K).copper); setNpc(s, t, { copper: getNpc(s, t, K).copper - c }); paid -= c; (te.trophies || (te.trophies = [])).push(n.entityId); if (te.trophies.length > 6) te.trophies.shift(); }
  if (ok && kind === 'study' && n.copper - paid >= ERRAND.lesson * ERRAND.days) { setNpc(s, t, { copper: getNpc(s, t, K).copper + ERRAND.lesson * ERRAND.days }); paid += ERRAND.lesson * ERRAND.days; (e.spells || (e.spells = {})).bolt_fire = { stage: 0, xp: 0 }; }
  setNpc(s, i, { copper: Math.max(0, n.copper - paid) });
  e.work = [e.er[3], e.er[4]]; e.home = [e.er[5], e.er[6]]; s.events.push({ t: 'errand_done', idx: i, why: kind, ok, town: T.id, tick: s.tick }); delete e.er; if (s.rt) s.rt[i] = null;
}

const DEEP = ['Pas de toit, et rien pour l\'auberge. En bas, au moins, il fait sec et personne ne me chasse.', 'Le bourg me paie pour curer la rigole. Il faut bien que quelqu\'un le fasse.', 'Je fais ma ronde dessous. On y trouve de tout, la nuit.', 'Je n\'ai rien fait. Tu ne m\'as pas vu, d\'accord ?', 'Je passe, c\'est tout. Oublie ma figure.', 'Le bourg paie la queue de rat. Il y en a trop, là-dessous.', 'Dehors il tombe des cordes. Ici, au moins, je suis au sec.'];
// Pourquoi l'habitant i est-il là ? { k: 'errand'|'trade'|'beg'|'post'|'home', why, town, to, line } (le fil des dialogues y met les mots).
export function whyHere(s, i) {
  const e = s.ext[i] || {}, n = getNpc(s, i, N), D = drawsOf(s);
  if (e.lg) return { k: 'inn', town: -1, line: e.cart > 0 ? 'Mon attelage attend dehors. J\'ai pris un lit à l\'auberge, on repart à l\'aube.' : e.ride ? 'Mon cheval se repose, et moi aussi. J\'ai un lit à l\'auberge jusqu\'à l\'aube.' : 'La nuit m\'a surpris loin d\'un lit à moi. J\'en ai loué un à l\'auberge jusqu\'à l\'aube.' }; // inn_stay.js
  if (e.dn && DEEP[e.dn[0]]) return { k: 'deep', town: e.town ?? -1, line: DEEP[e.dn[0]] }; // drain_crew.js
  if (e.er) { const T = SETTLEMENTS[(s.ext[e.er[1]] || {}).town] || SETTLEMENTS[0]; return { k: 'errand', why: e.er[0], town: T.id, to: e.er[1], line: `Je suis descendu à ${T.name} pour ${ERRAND_FR[e.er[0]]}.` }; }
  if (e.unit !== undefined) return { k: 'post', town: e.town, line: 'Je tiens mon poste : le roi me paie pour ça.' };
  const k = tradeOf(s, i, n, e);
  if (k === 'beggar') return { k: 'beg', town: e.town, line: e.house ? 'Je n\'ai plus rien. On donne plus volontiers sur la place.' : 'J\'ai tout perdu au village. En ville, au moins, on donne.' };
  const fame = i === D.smith ? ' On vient de loin pour mes lames.' : i === D.collector ? ' Je collectionne les belles armes, et les chasseurs m\'apportent leurs trophées.' : i === D.mage ? ' J\'enseigne : on vient de loin apprendre auprès de moi.' : '';
  return { k: k === 'home' || k === 'child' ? 'home' : 'trade', town: e.town, line: fame.trim() };
}
