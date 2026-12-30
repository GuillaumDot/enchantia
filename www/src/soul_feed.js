// www/src/soul_feed.js — D'où vient le bien et le mal de chacun (pur, 0 DOM/Three/aléa). Rien n'est inventé : l'âme bouge sur les
// événements du cœur (s.taps, comme memo_feed.js), pour le héros comme pour chaque habitant, que quelqu'un ait vu ou non. Une mort donnée
// est un meurtre, sauf qui se défendait (l'autre a frappé le premier), le garde qui fait respecter la loi, ou celui qui abat un brigand ;
// achever qui s'est rendu est une cruauté ; épargner qui s'est rendu, soigner, donner, faire l'aumône, rendre service, enseigner
// éclairent ; détrousser, cambrioler, trahir son suzerain, payer un assassin noircissent. Les méfaits du héros vus par repute.commit
// (vol, effraction, coups, rançon, incendie, profanation) passent par heroDeed. Un même bienfait n'est compté qu'une fois par jour et par
// personne. Transitoire : s._sf = { ag: { 'a>d': tick }, yd: { vaincu: [à qui, tick] }, cd: Set du jour }.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js'; import { foes } from './relations.js';
import { sway, soulOf, SOUL } from './soul.js';

const FL = MATH_CAPS.FLAGS, N = {}, V = {};
export const SFEED = Object.freeze({ hitKeep: 14400, yieldKeep: 14400 }); // un coup donné compte un jour pour la légitime défense ; une reddition, un jour
const DEED_ACT = { theft: 'theft', theft_grave: 'theft', theft_crime: 'theft', theft_death: 'theft', break_in: 'break_in', assault: 'assault', brawl: 'brawl',
  extort: 'extort', arson: 'arson', sacrilege: 'sacrilege', help: 'help', gift: 'gift', feast: 'feast' };
const F = (s) => s._sf || (s._sf = { ag: {}, yd: {}, cd: new Set(), d: s.day });
const human = (s, i) => i >= 0 && i < s.npcCount && !(getNpc(s, i, N).bitFlags & FL.BEAST);
const outlaw = (n) => !!(n.bitFlags & FL.HOSTILE) || n.faction >= 2;
const lawman = (s, i, n) => n.faction === 1 && !outlaw(n) && (((s.ext[i] || {}).cls ?? n.primaryDisc) & 7) === 0 && (n.ageLife & 7) >= 3;
const first = (s, f, v, k) => { const a = f.ag[v + '>' + k], b = f.ag[k + '>' + v]; return !!a && s.tick - a < SFEED.hitKeep && !(b <= a); }; // v a frappé k le premier (la riposte de k ne fait pas de v celui qui se défend)
const once = (s, k) => { const f = F(s); if (f.d !== s.day) { f.d = s.day; f.cd.clear(); } if (f.cd.has(k)) return false; f.cd.add(k); return true; };
const good = (s, a, act, d) => { if (a >= 0 && a !== d && human(s, a) && (d < 0 || human(s, d)) && once(s, act + '|' + a + '|' + d)) return sway(s, a, act, { victim: d }); return 0; };

// Le meurtre, la défense, la loi, la cruauté : ce que vaut la mort de v donnée par k.
export function deathAct(s, v, k, cause) {
  if (!(k >= 0) || k === v || !human(s, k) || !human(s, v)) return '';
  const f = F(s), nv = getNpc(s, v, V), nk = getNpc(s, k, N), y = f.yd[v];
  if (y && y[0] === k && s.tick - y[1] < SFEED.yieldKeep) return 'cruel'; // il s'était rendu
  if (foes.enemy(s, k, v)) return ''; // à la guerre
  if (cause === 'murder') return 'murder'; // coup de couteau dans l'ombre, contrat d'assassin
  if (outlaw(nv)) return soulOf(s, v) <= SOUL.bad ? 'slay_evil' : ''; // abattre un brigand
  if (outlaw(nk)) return 'murder'; // le brigand qui tue un honnête homme
  if (lawman(s, k, nk)) return (nv.ageLife & 7) < 2 ? 'murder' : ''; // le garde fait respecter la loi
  if (lawman(s, v, nv) && soulOf(s, v) > SOUL.cruel) return 'kill_guard'; // tuer un garde qui fait son office n'est jamais se défendre
  if (first(s, f, v, k)) return ''; // il s'est défendu
  return 'murder';
}

// Ce que la morale ajoute au jugement d'un coup qui fait saigner (crochet justOf.hook de blood_who.js, posé par installLaws) : -1 frapper
// qui s'est rendu, ou la garde qui frappe un enfant ; 1 frapper un scélérat ; undefined = bête, ou la règle du sang versé (agresseur, riposte,
// garde qui arrête un recherché, rendre le coup à la garde qui vous arrête), qui lit ses propres souvenirs.
export function bloodRight(s, a, v) {
  if (!(a >= 0) || a === v || !human(s, a) || !human(s, v)) return undefined;
  const k = deathAct(s, v, a);
  return k === 'cruel' ? -1 : k === 'slay_evil' ? 1 : k === 'murder' && lawman(s, a, getNpc(s, a, N)) ? -1 : undefined;
}

// Écoute des événements du cœur. Rend le nombre d'actes pesés.
export function feedSoul(s, ev) {
  let k = 0; const f = F(s);
  for (const e of ev) {
    switch (e.t) {
      case 'hit': if (e.a >= 0 && e.d >= 0 && e.a !== e.d && !f.ag[e.a + '>' + e.d]) f.ag[e.a + '>' + e.d] = s.tick; break; // qui a frappé le premier
      case 'yield': if (e.idx >= 0 && e.to >= 0) f.yd[e.idx] = [e.to, s.tick, e.no | 0]; break; // no : il lui a refusé la grâce
      case 'death': { const a = deathAct(s, e.idx, e.by ?? -1, e.cause); if (a && sway(s, e.by, a, { victim: e.idx, town: e.town })) k++; if (a && feedSoul.law) feedSoul.law(s, e, a); delete f.yd[e.idx]; break; }
      case 'care': if (good(s, e.a, 'care', e.d)) k++; break;
      case 'ally_heal': if (good(s, e.idx, 'care', e.of)) k++; break;
      case 'mate_care': if (e.idx !== e.d && good(s, e.idx, 'care', e.d)) k++; break;
      case 'alms': if (good(s, e.idx, 'alms', e.to ?? -1)) k++; break;
      case 'gift': if (e.need && good(s, e.from, 'gift', e.idx)) k++; break; // donné à qui en avait besoin (barter.js) ; un pain de trop n'est pas une vertu
      case 'skin_share': if (good(s, e.from, 'gift', e.idx)) k++; break;
      case 'npc_quest': if (e.k === 'done' && good(s, e.by, 'help', e.giver)) k++; break;
      case 'knack_lesson': case 'lesson': case 'npc_lesson': if (good(s, e.by, 'teach', e.idx)) k++; break;
      case 'robbed': if (e.by >= 0 && sway(s, e.by, 'rob', { victim: e.idx })) k++; break;
      case 'cart_rob': if (s.playerIdx >= 0 && once(s, 'cr|' + e.idx) && sway(s, s.playerIdx, 'rob', { victim: e.idx })) k++; break;
      case 'ward': if ((e.k === 'thief' || e.k === 'burgled') && e.idx >= 0 && once(s, 'wd|' + e.idx) && sway(s, e.idx, 'theft', { town: e.p })) k++; break; // cambrioleur des repaires
      case 'fealty_act': if (e.k === 'betray' && sway(s, e.idx, 'betray')) k++; break;
      case 'contract': if (e.by >= 0 && sway(s, e.by, 'order_murder', { victim: e.tg })) k++; break;
      case 'bribed': if (e.by >= 0 && sway(s, e.by, 'bribe_take')) { k++; if (s.playerIdx >= 0 && e.by !== s.playerIdx) sway(s, s.playerIdx, 'bribe_give'); } break;
      default: break;
    }
  }
  return k;
}

// Crochet repute.commit.soul : un acte du héros, vu ou non (vol, coups, rançon, incendie, profanation, service rendu, présent).
export function heroDeed(s, kind, o = {}) {
  const act = DEED_ACT[kind]; if (!act || s.playerIdx < 0) return 0;
  if (ACT_GOOD[act] && !once(s, act + '|h|' + (o.victim ?? -1))) return 0;
  return sway(s, s.playerIdx, act, { victim: o.victim ?? -1, town: o.town, value: o.value });
}
const ACT_GOOD = { help: 1, gift: 1, feast: 1 };

// Chaque aube : qui a été épargné hier l'est pour de bon (le vainqueur y gagne), les vieux coups s'oublient.
export function stepSoulDay(s) {
  const f = F(s); let n = 0;
  for (const v in f.yd) { const [to, t, no] = f.yd[v]; if (!no && getNpc(s, +v, V).bitFlags & FL.ALIVE && sway(s, to, 'spare', { victim: +v })) n++; delete f.yd[v]; }
  for (const k in f.ag) if (s.tick - f.ag[k] > SFEED.hitKeep) delete f.ag[k];
  return n;
}
