// www/src/law_npc.js — La loi vaut aussi pour les habitants (pur, 0 DOM/Three/aléa). Le meurtre d'un habitant vu par un témoin qui parle,
// le couvre-feu bravé sous les yeux du guet : le coupable est jugé selon la loi du bourg (laws.js), comme le héros. Amende (sa bourse va
// à la caisse du bourg), geôle (la vraie cellule de theft_law.cellNear, il en sort à l'heure : stepTheftLawDay), la corde à l'aube. Le
// garde qui l'arrête a une âme (soul.js) : un juste laisse filer le pauvre bougre pour un interdit sans mal (couvre-feu,
// sorcellerie), un cruel se laisse acheter. Un bon cœur rongé de remords finit parfois par se dénoncer : sa peine est allégée d'un cran.
// État : ext.jl / ext.go (geôle, comme les voleurs des repaires), ext.rope (condamné à la corde ; ext.hg est la coupe de groom.js), ext.lf (jour de sa dernière amende de nuit).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { roomAt, roomSpots } from './interiors.js';
import { townPay } from './economy.js';
import { cellNear, hang } from './theft_law.js';
import { witnesses, placeAt } from './repute.js';
import { lawOf, nightNow, TOWNS_LAW } from './laws.js';
import { soulOf, SOUL, remorseOf, unburden, sway } from './soul.js';
import { traitsOf } from './hero_traits.js';
import { inParty } from './relations.js';

const FL = MATH_CAPS.FLAGS, N = {}, G = {};
export const LNPC = Object.freeze({ see: 8, jail: [0, 0, 3, 8, 2], bribe: 20, confess: 2 });
export const FINE = Object.freeze({ blood: 120, theft: 20, brawl: 8, blade: 10, curfew: 2, stock: 25, magic: 12, faith: 60 });
const MILD = { curfew: 1, magic: 1 }, OWN = /^(pious|loyal|stoic)$/;
// Acte sur la conscience (soul.ACTS) -> loi sous laquelle il se dénonce ; trahir, commanditer : on s'en confesse, aucun juge n'en connaît.
export const ACT_LAW = Object.freeze({ murder: 'blood', cruel: 'blood', kill_guard: 'blood', arson: 'blood', theft: 'theft', break_in: 'theft', rob: 'theft', extort: 'theft', assault: 'brawl', brawl: 'brawl', sacrilege: 'faith' });
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
const inside = (s, i, n) => { const rt = s.rt && s.rt[i], rm = roomAt(n.gridX, n.gridY); return !!((rt && rt.in) || (rm && rm.in)); };
export const isWatch = (s, i, n = getNpc(s, i, G)) => !(s.ext[i] || {}).peer && (n.bitFlags & (FL.ALIVE | FL.ASLEEP | FL.HOSTILE)) === FL.ALIVE && n.faction === 1 && (((s.ext[i] || {}).cls ?? n.primaryDisc) & 7) === 0 && (n.ageLife & 7) >= 3;

// Le garde du bourg tn le plus proche de i (éveillé, dehors, à LNPC.see) ; -1 si aucun ne le voit.
export function watchNear(s, i, tn, r = LNPC.see) {
  const me = getNpc(s, i, N), x = me.gridX, y = me.gridY, dv = s.dv; let best = -1, bd = r + 1;
  for (let j = 0, b = 0; j < s.npcCount; j++, b += 64) {
    const d = Math.max(Math.abs(dv.getInt16(b + 4, true) - x), Math.abs(dv.getInt16(b + 6, true) - y)); if (d >= bd || j === i || j === s.playerIdx) continue; // la portée d'abord : la ronde le demande pour chaque passant
    const g = getNpc(s, j, G); if (!isWatch(s, j, g) || inside(s, j, g)) continue;
    const e = s.ext[j] || {}; if (tn >= 0 && e.town !== undefined && e.town !== tn) continue;
    bd = d; best = j;
  }
  return best;
}

// i est jugé pour la loi key dans le bourg tn (by : le garde qui l'arrête, -1 : la garde du bourg). less : peine allégée (aveu).
// Rend la peine appliquée (0 : rien, permis, gracié ou acheté).
export function npcSentence(s, i, key, tn, by = -1, less = 0, victim = -1) {
  const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || i === s.playerIdx) return 0;
  const lvl = Math.max(0, lawOf(s, tn, key) - less); if (!lvl) return 0;
  const e = s.ext[i] || (s.ext[i] = {});
  if (by >= 0) {
    const gv = soulOf(s, by);
    if (MILD[key] && gv >= SOUL.just && !less) { s.events.push({ t: 'law_pardon', idx: i, by, law: key, town: tn, tick: s.tick }); return 0; } // « Va, et que je ne t'y reprenne pas. »
    if (gv <= SOUL.cruel && lvl < 4 && (n.copper | 0) >= LNPC.bribe) { // le garde se laisse acheter
      const c = Math.min(n.copper | 0, LNPC.bribe * lvl); setNpc(s, i, { copper: (n.copper | 0) - c }); setNpc(s, by, { copper: (getNpc(s, by, G).copper | 0) + c });
      sway(s, by, 'bribe_take'); sway(s, i, 'bribe_give'); s.events.push({ t: 'law_bribe', idx: i, by, c, law: key, town: tn, tick: s.tick }); return 0;
    }
  }
  if (lvl === 1) { const f = Math.min(n.copper | 0, FINE[key] | 0); if (f) { setNpc(s, i, { copper: (n.copper | 0) - f }); townPay(s, tn, f); } }
  else { // geôle ; la corde : une nuit en cellule, puis l'aube
    if (npcSentence.trial && npcSentence.trial(s, i, key, tn, by, lvl, victim)) return lvl; // il passera devant le bourg (trial.js) : la peine se dira sur la place
    if (lvl >= 4 && hang.square && hang.square(s, i, tn, key, victim)) return lvl; // pas de juge : la corde quand même sur une place (law_rope.js)
    const at = npcSentence.jail(s, i, tn, LNPC.jail[lvl]);
    if (!at && lvl >= 4) { hang(s, i, tn); }
    if (lvl >= 4 && at) e.rope = 1;
  }
  s.events.push({ t: 'judged', idx: i, law: key, lvl, town: tn, by, tick: s.tick });
  return lvl;
}

npcSentence.trial = null; // trial.js
// En cellule pour tant de jours ; false : pas de geôle.
npcSentence.jail = (s, i, tn, days) => {
  const r = cellNear(tn), e = s.ext[i], at = r && roomSpots.jail(r, i, !!e.peer); if (!at) return false;
  setNpc(s, i, { gridX: at[0], gridY: at[1], bitFlags: (getNpc(s, i, N).bitFlags | FL.PRISON) & ~(FL.ASLEEP | FL.COMBAT) }); e.jl = s.day + days; e.go = 1; if (s.rt) delete s.rt[i]; return true;
};

// Crochet soul_feed.feedSoul.law : une mort donnée par un habitant (act : murder, cruel, kill_guard ; jamais un brigand abattu).
// Si un témoin la voit et parle, il est jugé pour le sang versé là où elle a eu lieu.
export function deathCrime(s, e, act) {
  const k = e.by, v = e.idx; if (!(k >= 0) || k === s.playerIdx || inParty(s, k) || !/^(murder|cruel|kill_guard)$/.test(act)) return 0;
  const nv = getNpc(s, v, G); if (nv.bitFlags & FL.HOSTILE || nv.faction >= 2) return 0; // un brigand n'a pas de loi pour lui
  const nk = getNpc(s, k, N), tn = placeAt(nk.gridX, nk.gridY) >= 0 ? placeAt(nk.gridX, nk.gridY) : ((s.ext[k] || {}).town ?? -1); if (!(tn >= 0)) return 0;
  const W = Array.isArray(e.wit) ? e.wit : witnesses(s, nk.gridX, nk.gridY, k, 0, k);
  const tell = W.find((j) => j !== k && j !== v && getNpc(s, j, G).bitFlags & FL.ALIVE && soulOf(s, j) > SOUL.cruel); if (tell === undefined) return 0; // personne pour parler
  const g = isWatch(s, tell) ? tell : watchNear(s, k, tn, 24);
  (s.ext[k] || (s.ext[k] = {})).cr = s.day; // il est connu pour ça
  if (g < 0 && deathCrime.want) return deathCrime.want(s, k, 'blood', tn, v); // aucun garde à portée : il court encore, on le recherche (law_hunt.js)
  return npcSentence(s, k, 'blood', tn, g, 0, v);
}
deathCrime.want = null;

// Une fois par heure, la nuit : dans les bourgs sous couvre-feu, le guet met à l'amende qui traîne dehors sans raison.
export function curfewRound(s) {
  if (!nightNow(s)) return 0;
  const on = TOWNS_LAW.filter((T) => lawOf(s, T.id, 'curfew') > 0); if (!on.length) return 0;
  let k = 0; const dv = s.dv, OUT = FL.ALIVE | FL.ASLEEP | FL.HOSTILE | FL.BEAST | FL.PRISON;
  for (let i = 0, b = 0; i < s.npcCount; i++, b += 64) {
    if ((dv.getUint32(b + 32, true) & OUT) !== FL.ALIVE) continue; const x = dv.getInt16(b + 4, true), y = dv.getInt16(b + 6, true); // éveillé, et dans un bourg sous couvre-feu : lu brut d'abord
    const T = on.find((t) => Math.max(Math.abs(t.x - x), Math.abs(t.y - y)) <= t.r); if (!T || i === s.playerIdx || inParty(s, i)) continue;
    const n = getNpc(s, i, N), e = s.ext[i] || {}; if (n.faction !== 1 || (n.ageLife & 7) < 3) continue;
    if (isWatch(s, i, n) || e.cart !== undefined || e.guet || e.unit !== undefined || e.follow || e.lf === s.day || inside(s, i, n)) continue; // le guet, les rouliers, les soldats ont à faire dehors
    const g = watchNear(s, i, T.id); if (g < 0) continue;
    (s.ext[i] || (s.ext[i] = {})).lf = s.day; if (npcSentence(s, i, 'curfew', T.id, g)) k++;
  }
  return k;
}

// Chaque aube : les condamnés à la corde y vont ; un bon cœur rongé de remords se dénonce (peine allégée d'un cran).
export function stepLawNpcDay(s) {
  let k = 0;
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || i === s.playerIdx) continue;
    if (e.rope && e.jl !== undefined && e.jl - 1 <= s.day) { delete e.rope; if (hang.square && hang.square(s, i, e.town ?? -1, 'blood')) continue; delete e.jl; delete e.go; if (hang(s, i, e.town ?? -1)) k++; continue; }
    const g = e.rm ? remorseOf(s, i) : 0; if (g < LNPC.confess || inParty(s, i)) continue;
    if (!(OWN.test(traitsOf(s, i).temper.k) || soulOf(s, i) >= SOUL.just)) continue;
    const tn = e.rm[2] >= 0 ? e.rm[2] : e.town ?? -1, judged = getNpc(s, i, N).bitFlags & FL.PRISON || (e.cr | 0) >= e.rm[0], key = judged ? '' : ACT_LAW[e.rm[3]] || ''; unburden(s, i, 'confess'); // déjà jugé : il s'en confesse, c'est tout
    s.events.push({ t: 'confess', idx: i, town: tn, g, law: key, tick: s.tick });
    if (key && tn >= 0 && npcSentence(s, i, key, tn, -1, 1)) k++;
  }
  return k;
}
